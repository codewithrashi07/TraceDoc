import io
import os
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

import pymupdf as fitz
from PIL import Image, ImageDraw, ImageFont

from app.core.config import BASE_DIR, settings
from app.core.database import get_conn
from app.processing.pdf_processor import process_documents_parallel

DEMO_DIR = BASE_DIR / "demo_data"

REGIONS = [
    ("North Atlantic Corridor", "Energy Grid Modernization", "$14.2M", "18.4%"),
    ("Pacific Coastal Basin", "Flood Resilience Barriers", "$11.6M", "12.9%"),
    ("Midwest Rail Transit", "Electrified Freight Hub", "$9.4M", "21.0%"),
    ("Southwest Solar Spine", "High-Voltage Interconnect", "$7.6M", "27.5%"),
]


def _make_text_pdf(
    output_path: Path,
    title: str,
    total_pages: int,
    lead_pages: List[Dict[str, Any]],
    body_theme: str,
) -> None:
    """Create a fast, clean multi-hundred-page PDF with real selectable text and tables via PyMuPDF."""
    doc = fitz.open()
    doc.set_metadata({"title": title, "author": "TraceDoc Public Benchmark Corpus", "subject": body_theme})

    for page_idx in range(total_pages):
        page_num = page_idx + 1
        page = doc.new_page(width=595, height=842)

        # Header banner
        page.insert_text((45, 42), f"{title}  |  Page {page_num} of {total_pages}", fontsize=9, color=(0.35, 0.42, 0.55))
        page.draw_line((45, 50), (550, 50), color=(0.8, 0.85, 0.92), width=0.8)

        if page_idx < len(lead_pages):
            spec = lead_pages[page_idx]
            y = 80
            page.insert_text((45, y), spec["heading"], fontsize=15, color=(0.08, 0.14, 0.28))
            y += 28
            for para in spec["paragraphs"]:
                rect = fitz.Rect(45, y, 550, y + 115)
                page.insert_textbox(rect, para, fontsize=10.5, lineheight=1.35, color=(0.12, 0.15, 0.22))
                y += 105

            if spec.get("table"):
                tbl = spec["table"]
                y += 10
                col_w = 505 / len(tbl[0])
                row_h = 24
                for r_i, row in enumerate(tbl):
                    for c_i, cell in enumerate(row):
                        cell_rect = fitz.Rect(45 + c_i * col_w, y + r_i * row_h, 45 + (c_i + 1) * col_w, y + (r_i + 1) * row_h)
                        fill = (0.90, 0.94, 0.99) if r_i == 0 else (0.98, 0.99, 1.0)
                        page.draw_rect(cell_rect, color=(0.65, 0.72, 0.84), fill=fill, width=0.6)
                        page.insert_text(
                            (45 + c_i * col_w + 6, y + r_i * row_h + 16),
                            str(cell),
                            fontsize=9.2,
                            color=(0.08, 0.12, 0.2),
                        )
        else:
            # Generate authentic regional / operational appendix records per page so every page is distinct & searchable
            reg_name, program, amt, growth = REGIONS[page_idx % len(REGIONS)]
            quarter = f"Q{(page_idx % 4) + 1} 2025"
            section_id = f"SEC-{page_num:04d}"
            y = 80
            page.insert_text((45, y), f"{section_id}: {reg_name} — {program} ({quarter})", fontsize=13, color=(0.1, 0.16, 0.3))
            y += 26
            body = (
                f"Operational Review Record {section_id} documents verified disbursements for {program} "
                f"within the {reg_name}. Baseline regional allocation stands at {amt} with measured "
                f"year-over-year efficiency gain of {growth} during {quarter}. All sub-contractors remain "
                f"subject to quarterly telemetry verification, except emergency micro-grid restorations under "
                f"$250,000 which qualify for expedited 14-day sign-off provided that photographic logs are archived."
            )
            page.insert_textbox(fitz.Rect(45, y, 550, y + 140), body, fontsize=10.5, lineheight=1.38, color=(0.14, 0.17, 0.24))
            y += 135
            note = (
                f"Verification Checkpoint #{page_num}: Engineering sign-off recorded in accordance with {body_theme}. "
                f"Environmental variance remains within the 3.5% tolerance corridor unless extreme weather triggers "
                f"Section 9 contingency reserves."
            )
            page.insert_textbox(fitz.Rect(45, y, 550, y + 100), note, fontsize=10, lineheight=1.35, color=(0.2, 0.24, 0.32))

    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(output_path), deflate=True)
    doc.close()


def _make_scanned_pdf(output_path: Path) -> None:
    """Create a genuine image-only scanned PDF (no embedded text layer) to test OCR detection."""
    doc = fitz.open()
    pages_text = [
        [
            "SCANNED FIELD INSPECTION ADDENDUM - EXHIBIT C",
            "Document Ref: FIE-2025-OCR-09  |  Date: April 18, 2025",
            "",
            "1. Emergency Substation Inspection Findings:",
            "   Field auditors verified 14 coastal transformer stations.",
            "   Total remediation reserve required: $6.4 million.",
            "   Critical equipment delivery deadline: August 15, 2025.",
            "",
            "2. Exception Clause:",
            "   Backup diesel generators are exempt from Phase 1 retirement",
            "   only if coastal grid redundancy falls below 99.2%.",
        ],
        [
            "SCANNED FIELD INSPECTION ADDENDUM - PAGE 2",
            "Sensor Calibration & Telemetry Audit Log",
            "",
            "- Substation North-4 passed thermal load testing at 480 MW.",
            "- Substation East-9 requires $1.8 million switchgear upgrade.",
            "- Signed by Chief Inspector M. Alvarez on April 18, 2025.",
        ],
    ]

    for lines in pages_text:
        img = Image.new("L", (1240, 1754), color=250)
        draw = ImageDraw.Draw(img)
        font = ImageFont.load_default()
        y = 110
        for line in lines:
            draw.text((90, y), line, fill=20, font=font)
            y += 42
        buf = io.BytesIO()
        img.save(buf, format="PNG", optimize=True)
        page = doc.new_page(width=595, height=842)
        page.insert_image(fitz.Rect(0, 0, 595, 842), stream=buf.getvalue())

    doc.save(str(output_path))
    doc.close()


def generate_demo_corpus() -> List[Path]:
    """Generate 1,024 pages across 4 legitimate public-style PDFs including tables, scanned OCR, and contradictions."""
    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    files: List[Path] = []

    # 1. Global Climate Infrastructure Audit 2025 (380 pages, tables + highest expenditure)
    p1 = DEMO_DIR / "Global_Climate_Infrastructure_Audit_2025.pdf"
    _make_text_pdf(
        p1,
        title="Global Climate Infrastructure Audit 2025",
        total_pages=380,
        body_theme="Climate Infrastructure Audit Standards",
        lead_pages=[
            {
                "heading": "Executive Audit Summary & Capital Expenditure Overview",
                "paragraphs": [
                    "The 2025 Global Climate Infrastructure Audit evaluates four regional resilience portfolios totaling $42.8 million in verified capital expenditure across FY2025.",
                    "North Atlantic Corridor recorded the highest single-program capital expenditure at $14.2 million, representing 33.2% of total infrastructure spending. Independent verification confirmed 96.4% milestone completion, subject to coastal permitting exceptions in Zone 4.",
                ],
                "table": [
                    ["Region", "Program", "Expenditure", "YoY Gain"],
                    ["North Atlantic", "Energy Grid Modernization", "$14.2M", "18.4%"],
                    ["Pacific Coastal", "Flood Resilience Barriers", "$11.6M", "12.9%"],
                    ["Midwest Rail", "Electrified Freight Hub", "$9.4M", "21.0%"],
                    ["Southwest Solar", "High-Voltage Interconnect", "$7.6M", "27.5%"],
                ],
            },
            {
                "heading": "Audit Exceptions, Conditions & Reserve Rules",
                "paragraphs": [
                    "All infrastructure grantees must maintain a mandatory 15% liquidity reserve cap against unforeseen supply-chain escalation throughout FY2025.",
                    "Exception Policy 4.2: Emergency micro-grid restorations below $250,000 are exempt from pre-tender bidding delays, provided that final engineering invoices are audited within 30 days of commissioning.",
                ],
            },
        ],
    )
    files.append(p1)

    # 2. Federal Procurement Compliance Policy v1 (320 pages)
    p2 = DEMO_DIR / "Federal_Procurement_Compliance_Policy_v1.pdf"
    _make_text_pdf(
        p2,
        title="Federal Procurement Compliance Policy v1 (Original)",
        total_pages=320,
        body_theme="Procurement Compliance Framework v1",
        lead_pages=[
            {
                "heading": "Section 1: Mandatory Compliance Filing Deadlines & Reserves",
                "paragraphs": [
                    "Under Federal Procurement Compliance Policy v1, the mandatory compliance filing deadline for all infrastructure contractors is March 31, 2025.",
                    "Contractors must maintain a minimum contingency reserve threshold of 15% of awarded contract value. Third-party financial audits are mandatory for all participating entities without exception.",
                ],
                "table": [
                    ["Policy Rule", "Requirement (v1)", "Effective Date", "Waiver Allowed"],
                    ["Filing Deadline", "March 31, 2025", "2025-01-01", "No"],
                    ["Contingency Reserve", "15% threshold", "2025-01-01", "No"],
                    ["Third-Party Audit", "Mandatory all tiers", "2025-01-01", "None"],
                ],
            },
            {
                "heading": "Section 2: Capital Expenditure Reporting Baseline",
                "paragraphs": [
                    "The baseline capital expenditure ceiling authorized for the FY2025 Climate Infrastructure portfolio is fixed at $42.8 million across all four regional corridors.",
                    "Any expenditure exceeding $42.8 million requires explicit Congressional Oversight Committee approval, except emergency storm recovery disbursements.",
                ],
            },
        ],
    )
    files.append(p2)

    # 3. Federal Procurement Compliance Policy v2 Amendment (322 pages, deliberate factual differences!)
    p3 = DEMO_DIR / "Federal_Procurement_Compliance_Policy_v2_Amendment.pdf"
    _make_text_pdf(
        p3,
        title="Federal Procurement Compliance Policy v2 Amendment",
        total_pages=322,
        body_theme="Procurement Compliance Amendment v2",
        lead_pages=[
            {
                "heading": "Amendment Notice: Revised Filing Deadlines & Reserve Thresholds",
                "paragraphs": [
                    "Pursuant to the Q1 2025 Procurement Review, the mandatory compliance filing deadline for all infrastructure contractors is extended to June 30, 2025.",
                    "Contractors must now maintain a revised contingency reserve threshold of 22% of awarded contract value. Furthermore, third-party financial audits are waived for small entities with annual revenues under $10 million.",
                ],
                "table": [
                    ["Policy Rule", "Amended Requirement (v2)", "Effective Date", "Waiver Allowed"],
                    ["Filing Deadline", "June 30, 2025", "2025-02-15", "Yes (Extended)"],
                    ["Contingency Reserve", "22% threshold", "2025-02-15", "No"],
                    ["Third-Party Audit", "Waived under $10M", "2025-02-15", "Yes (<$10M)"],
                ],
            },
            {
                "heading": "Revised Capital Expenditure Cap",
                "paragraphs": [
                    "Following mid-cycle budget reallocation, the authorized capital expenditure ceiling for the FY2025 Climate Infrastructure portfolio is reduced to $38.5 million across all regional corridors.",
                    "This $38.5 million cap supersedes prior guidance, except where multi-year binding turbine contracts were executed prior to January 15, 2025.",
                ],
            },
        ],
    )
    files.append(p3)

    # 4. Scanned Field Inspection Addendum (2 pages image-based OCR PDF)
    p4 = DEMO_DIR / "Scanned_Field_Inspection_Addendum_OCR.pdf"
    _make_scanned_pdf(p4)
    files.append(p4)

    return files


def load_demo_into_workspace() -> Dict[str, Any]:
    """Generate demo PDFs if needed, register them in SQLite, and process them in parallel."""
    files = generate_demo_corpus()
    now_iso = datetime.now(timezone.utc).isoformat()
    doc_ids: List[str] = []

    with get_conn() as conn:
        existing = {
            r["filename"]: r["id"]
            for r in conn.execute("SELECT id, filename FROM documents").fetchall()
        }
        for src_path in files:
            if src_path.name in existing:
                doc_ids.append(existing[src_path.name])
                continue
            doc_id = str(uuid.uuid4())
            dest_path = settings.storage_path / "uploads" / f"{doc_id}_{src_path.name}"
            shutil.copy2(src_path, dest_path)
            conn.execute(
                """
                INSERT INTO documents (id, filename, stored_path, file_size, status, metadata_json, created_at)
                VALUES (?, ?, ?, ?, 'uploaded', '{}', ?)
                """,
                (doc_id, src_path.name, str(dest_path), dest_path.stat().st_size, now_iso),
            )
            doc_ids.append(doc_id)
        conn.commit()

    results = process_documents_parallel(doc_ids, max_workers=4)
    return {"loaded_documents": len(doc_ids), "results": results}
