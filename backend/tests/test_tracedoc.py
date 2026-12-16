import io
from pathlib import Path

import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.core.config import settings
from app.core.database import init_db
from app.main import app


@pytest.fixture()
def client(tmp_path: Path):
    settings.STORAGE_DIR = str(tmp_path / "storage")
    settings.DATABASE_URL = str(tmp_path / "storage" / "test.db")
    settings.storage_path
    init_db(settings.db_path)
    with TestClient(app) as c:
        yield c


def _make_pdf_bytes(pages: list[str], with_table: bool = False) -> bytes:
    doc = fitz.open()
    for i, text in enumerate(pages):
        page = doc.new_page(width=595, height=842)
        page.insert_textbox(fitz.Rect(45, 50, 550, 300), text, fontsize=11)
        if with_table and i == 0:
            rows = [
                ["Program", "Budget", "Status"],
                ["Grid Modernization", "$14.2M", "Active"],
                ["Coastal Flood Wall", "$11.6M", "Verified"],
            ]
            y = 320
            for r_idx, row in enumerate(rows):
                for c_idx, cell in enumerate(row):
                    rect = fitz.Rect(45 + c_idx * 160, y + r_idx * 24, 45 + (c_idx + 1) * 160, y + (r_idx + 1) * 24)
                    page.draw_rect(rect, color=(0.2, 0.2, 0.2), width=0.6)
                    page.insert_text((rect.x0 + 6, rect.y0 + 16), cell, fontsize=10)
    data = doc.tobytes()
    doc.close()
    return data


def _make_scanned_pdf_bytes() -> bytes:
    doc = fitz.open()
    img = Image.new("RGB", (800, 1000), color=(250, 250, 250))
    draw = ImageDraw.Draw(img)
    draw.text((50, 80), "SCANNED ADDENDUM: Emergency reserve $6.4M", fill=(10, 10, 10))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    page = doc.new_page(width=595, height=842)
    page.insert_image(fitz.Rect(0, 0, 595, 842), stream=buf.getvalue())
    data = doc.tobytes()
    doc.close()
    return data


def test_health(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_upload_validation_and_parallel_ingestion(client: TestClient):
    pdf1 = _make_pdf_bytes(
        [
            "Policy v1 sets the mandatory compliance filing deadline to March 31, 2025 with a 15% reserve cap. Third-party audit is mandatory for all entities.",
            "Page two covers North Atlantic Grid Modernization expenditure of $14.2 million.",
        ],
        with_table=True,
    )
    pdf2 = _make_pdf_bytes(
        [
            "Policy v2 Amendment extends the mandatory compliance filing deadline to June 30, 2025 with a 22% reserve cap. Third-party audit is waived for entities under $10 million.",
            "Exception: Emergency micro-grid repairs under $250,000 are exempt from pre-tender delays.",
        ]
    )
    scanned = _make_scanned_pdf_bytes()

    files = [
        ("files", ("policy_v1.pdf", pdf1, "application/pdf")),
        ("files", ("policy_v2.pdf", pdf2, "application/pdf")),
        ("files", ("scanned_addendum.pdf", scanned, "application/pdf")),
        ("files", ("invalid.txt", b"not a pdf", "text/plain")),
        ("files", ("corrupt.pdf", b"%PDF-1.4 broken bytes", "application/pdf")),
    ]
    up = client.post("/api/documents/upload", files=files)
    assert up.status_code == 200
    body = up.json()
    assert len(body["uploaded"]) == 3
    assert len(body["rejected"]) == 2

    proc = client.post("/api/documents/process", json={})
    assert proc.status_code == 200
    assert proc.json()["processed"] == 3

    docs = client.get("/api/documents").json()
    assert len(docs) == 3
    assert all(d["status"] == "indexed" for d in docs)

    # Check table extraction on policy_v1
    p1_doc = next(d for d in docs if d["filename"] == "policy_v1.pdf")
    assert p1_doc["table_count"] >= 1
    assert p1_doc["page_count"] == 2

    # Check scanned OCR flag detection on scanned_addendum
    sc_doc = next(d for d in docs if d["filename"] == "scanned_addendum.pdf")
    assert sc_doc["ocr_pages"] >= 1

    # Test hybrid ask & page citations
    ask_res = client.post("/api/ask", json={"question": "What is the compliance filing deadline and reserve cap?"})
    assert ask_res.status_code == 200
    ask_json = ask_res.json()
    assert len(ask_json["citations"]) >= 1
    assert ask_json["citation_coverage"] > 0
    assert ask_json["retrieved_passages"][0]["page_number"] >= 1

    # Test source detail & page image render
    first_cid = ask_json["citations"][0]["passage_id"]
    src = client.get(f"/api/sources/{first_cid}")
    assert src.status_code == 200
    img_res = client.get(src.json()["render_url"])
    assert img_res.status_code == 200
    assert img_res.headers["content-type"] == "image/png"

    # Test conflict detection between v1 and v2
    confs = client.post("/api/conflicts/detect", json={})
    assert confs.status_code == 200
    assert len(confs.json()) >= 1

    # Test structured summary with exceptions preserved
    summ = client.post("/api/summary/generate", json={})
    assert summ.status_code == 200
    assert len(summ.json()["exceptions_and_conditions"]) >= 1

    # Test benchmark execution
    bench = client.post("/api/benchmark/run", json={})
    assert bench.status_code == 200
    assert len(bench.json()["comparison"]) == 2
