import concurrent.futures
import io
import json
import logging
import re
import time
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

import pymupdf as fitz
from PIL import Image

from app.core.config import settings
from app.core.database import get_conn

logger = logging.getLogger("tracedoc.processor")

EXCEPTION_PATTERN = re.compile(
    r"\b(except|exception|unless|however|subject to|excluding|notwithstanding|"
    r"provided that|waived|exemption|exempt|caveat|qualification|only if|limitation|"
    r"capped at|does not apply|contingent upon)\b",
    re.IGNORECASE,
)

NUMBER_PATTERN = re.compile(
    r"(?:[$€£¥]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:billion|million|thousand|B|M|K))?"
    r"|\b\d+(?:\.\d+)?%"
    r"|\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b"
    r"|\b\d+(?:\.\d+)?\s?(?:days|months|years|hours|MW|GW|GB|TB|USD|EUR)\b)",
    re.IGNORECASE,
)

DATE_PATTERN = re.compile(
    r"\b(?:January|February|March|April|May|June|July|August|September|October|November|December|"
    r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+\d{1,2}(?:,\s+\d{4})?"
    r"|\b\d{4}-\d{2}-\d{2}\b"
    r"|\bQ[1-4]\s+20\d{2}\b"
    r"|\bFY\s?20\d{2}\b"
    r"|\b20\d{2}\b",
    re.IGNORECASE,
)

ENTITY_PATTERN = re.compile(
    r"\b(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}|[A-Z]{2,6})\b"
)


def _try_ocr_image(img: Image.Image, tesseract_cmd: str = "") -> Tuple[str, Optional[str]]:
    """Run Tesseract OCR on a PIL Image with graceful handling if binary is absent."""
    try:
        import pytesseract

        cmd = tesseract_cmd or settings.TESSERACT_CMD
        if cmd:
            pytesseract.pytesseract.tesseract_cmd = cmd
        text = pytesseract.image_to_string(img)
        return text.strip(), None
    except Exception as exc:
        return "", f"OCR unavailable ({type(exc).__name__}: {exc})"


def extract_tables_from_page(page: fitz.Page) -> List[Dict[str, Any]]:
    """Extract structured tables from a PDF page using PyMuPDF when table grid/drawings exist."""
    tables_out: List[Dict[str, Any]] = []
    try:
        # Fast pre-check: avoid expensive layout analysis on pure-prose pages
        if len(page.get_drawings()) < 4 and page.number >= 5:
            return []
        finder = page.find_tables(strategy="lines")
        for idx, tbl in enumerate(finder.tables):
            rows = tbl.extract()
            if not rows:
                continue
            cleaned_rows = [
                [str(cell or "").replace("\n", " ").strip() for cell in row]
                for row in rows
            ]
            # Filter completely empty rows
            cleaned_rows = [r for r in cleaned_rows if any(c for c in r)]
            if len(cleaned_rows) < 2:
                continue
            headers = cleaned_rows[0]
            body = cleaned_rows[1:]
            md_lines = [
                "| " + " | ".join(headers) + " |",
                "| " + " | ".join(["---"] * len(headers)) + " |",
            ]
            for row in body:
                padded = row + [""] * max(0, len(headers) - len(row))
                md_lines.append("| " + " | ".join(padded[: len(headers)]) + " |")
            tables_out.append(
                {
                    "table_index": idx,
                    "headers": headers,
                    "rows": body,
                    "markdown": "\n".join(md_lines),
                }
            )
    except Exception as exc:
        logger.debug("Table extraction warning on page %s: %s", page.number + 1, exc)
    return tables_out


def chunk_page_text(
    text: str,
    chunk_size: int = 750,
    overlap: int = 120,
) -> List[Tuple[str, int, int]]:
    """Split page text into coherent passages while preserving character offsets."""
    cleaned = re.sub(r"[ \t]+", " ", text).strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [(cleaned, 0, len(cleaned))]

    passages: List[Tuple[str, int, int]] = []
    start = 0
    n = len(cleaned)
    while start < n:
        end = min(start + chunk_size, n)
        if end < n:
            # Prefer breaking on paragraph or sentence boundary
            break_pos = cleaned.rfind("\n\n", start + int(chunk_size * 0.45), end)
            if break_pos == -1:
                break_pos = cleaned.rfind(". ", start + int(chunk_size * 0.45), end)
                if break_pos != -1:
                    break_pos += 1
            if break_pos == -1:
                break_pos = cleaned.rfind(" ", start + int(chunk_size * 0.6), end)
            if break_pos != -1 and break_pos > start:
                end = break_pos
        snippet = cleaned[start:end].strip()
        if snippet:
            passages.append((snippet, start, end))
        if end >= n:
            break
        start = max(start + 1, end - overlap)
    return passages


def extract_metadata_tags(text: str) -> Dict[str, Any]:
    numbers = list(dict.fromkeys(m.group(0).strip() for m in NUMBER_PATTERN.finditer(text)))[:12]
    dates = list(dict.fromkeys(m.group(0).strip() for m in DATE_PATTERN.finditer(text)))[:10]
    raw_entities = [m.group(0).strip() for m in ENTITY_PATTERN.finditer(text)]
    stopwords = {"The", "This", "That", "These", "However", "Section", "Table", "Figure", "Page", "Note"}
    entities = list(
        dict.fromkeys(e for e in raw_entities if e not in stopwords and len(e) > 2)
    )[:10]
    has_exception = bool(EXCEPTION_PATTERN.search(text))
    return {
        "numbers": numbers,
        "dates": dates,
        "entities": entities,
        "has_exception": has_exception,
    }


def _extract_document_worker(job: Tuple[str, str, str, int, int, bool, str]) -> Dict[str, Any]:
    """Pure CPU worker that extracts pages, OCR, tables, and passages without touching SQLite."""
    doc_id, filename, stored_path_str, chunk_size, overlap, enable_ocr, tesseract_cmd = job
    stored_path = Path(stored_path_str)
    t0 = time.perf_counter()

    if not stored_path.exists():
        return {"document_id": doc_id, "status": "failed", "error": f"Stored file missing: {stored_path}"}

    try:
        pdf_doc = fitz.open(str(stored_path))
    except Exception as exc:
        return {"document_id": doc_id, "status": "failed", "error": f"Corrupted or unreadable PDF: {exc}"}

    page_records: List[Tuple[Any, ...]] = []
    passage_records: List[Tuple[Any, ...]] = []
    ocr_pages = 0
    total_tables = 0
    ocr_warnings: List[str] = []
    page_count = len(pdf_doc)

    try:
        raw_meta = pdf_doc.metadata or {}
        doc_meta = {
            "title": raw_meta.get("title") or Path(filename).stem,
            "author": raw_meta.get("author") or "Unknown",
            "subject": raw_meta.get("subject") or "",
            "creator": raw_meta.get("creator") or "",
        }

        for page_idx in range(page_count):
            page_num = page_idx + 1
            page = pdf_doc[page_idx]
            text = page.get_text("text") or ""
            images = page.get_images()
            is_scanned = len(text.strip()) < 35 and len(images) > 0
            ocr_applied = False

            if is_scanned and enable_ocr:
                pix = page.get_pixmap(dpi=180)
                img = Image.open(io.BytesIO(pix.tobytes("png")))
                ocr_text, ocr_err = _try_ocr_image(img, tesseract_cmd)
                if ocr_text:
                    text = ocr_text
                    ocr_applied = True
                    ocr_pages += 1
                elif ocr_err:
                    ocr_warnings.append(f"p.{page_num}: {ocr_err}")
                    fallback_blocks = page.get_text("blocks")
                    block_text = "\n".join(
                        b[4].strip() for b in fallback_blocks if len(b) > 4 and isinstance(b[4], str)
                    )
                    if block_text.strip():
                        text = block_text.strip()
                    else:
                        text = (
                            f"[Scanned Page {page_num} - OCR image detected; "
                            f"install Tesseract OCR binary for full optical character extraction]"
                        )
                        ocr_pages += 1

            tables = extract_tables_from_page(page)
            total_tables += len(tables)

            combined_page_text = text.strip()
            if tables:
                table_md = "\n\n".join(t["markdown"] for t in tables)
                if table_md not in combined_page_text:
                    combined_page_text = f"{combined_page_text}\n\n[Extracted Tables]\n{table_md}".strip()

            page_id = f"{doc_id}_p{page_num}"
            page_records.append(
                (
                    page_id,
                    doc_id,
                    page_num,
                    combined_page_text,
                    1 if is_scanned else 0,
                    1 if ocr_applied else 0,
                    len(tables),
                    json.dumps(tables),
                )
            )

            chunks = chunk_page_text(combined_page_text, chunk_size=chunk_size, overlap=overlap)
            for p_idx, (chunk_text, c_start, c_end) in enumerate(chunks):
                tags = extract_metadata_tags(chunk_text)
                passage_id = f"{doc_id}_p{page_num}_c{p_idx}"
                passage_records.append(
                    (
                        passage_id,
                        doc_id,
                        filename,
                        page_num,
                        p_idx,
                        chunk_text,
                        c_start,
                        c_end,
                        1 if tables else 0,
                        1 if (is_scanned or ocr_applied) else 0,
                        json.dumps(tags["entities"]),
                        json.dumps(tags["numbers"]),
                        json.dumps(tags["dates"]),
                        1 if tags["has_exception"] else 0,
                    )
                )

        if ocr_warnings:
            doc_meta["ocr_warnings"] = ocr_warnings[:5]
    finally:
        pdf_doc.close()

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return {
        "document_id": doc_id,
        "filename": filename,
        "status": "indexed",
        "page_count": page_count,
        "ocr_pages": ocr_pages,
        "table_count": total_tables,
        "passage_count": len(passage_records),
        "processing_time_ms": elapsed_ms,
        "doc_meta": doc_meta,
        "page_records": page_records,
        "passage_records": passage_records,
    }


def _persist_extracted_result(res: Dict[str, Any]) -> Dict[str, Any]:
    doc_id = res["document_id"]
    if res["status"] != "indexed":
        _mark_failed(doc_id, res.get("error", "Processing failed"))
        return {"document_id": doc_id, "status": "failed", "error": res.get("error")}

    with get_conn() as conn:
        conn.execute("DELETE FROM pages WHERE document_id = ?", (doc_id,))
        conn.execute("DELETE FROM passages WHERE document_id = ?", (doc_id,))
        conn.executemany(
            """
            INSERT INTO pages (id, document_id, page_number, text, is_scanned, ocr_applied, table_count, tables_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            res["page_records"],
        )
        conn.executemany(
            """
            INSERT INTO passages (
                id, document_id, document_name, page_number, passage_index,
                text, char_start, char_end, has_table, ocr_sourced,
                entities_json, numbers_json, dates_json, has_exception
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            res["passage_records"],
        )
        conn.execute(
            """
            UPDATE documents
            SET page_count = ?, ocr_pages = ?, table_count = ?, passage_count = ?,
                status = 'indexed', processing_time_ms = ?, metadata_json = ?, error_message = NULL
            WHERE id = ?
            """,
            (
                res["page_count"],
                res["ocr_pages"],
                res["table_count"],
                res["passage_count"],
                res["processing_time_ms"],
                json.dumps(res["doc_meta"]),
                doc_id,
            ),
        )
        conn.commit()

    return {
        "document_id": doc_id,
        "filename": res["filename"],
        "status": "indexed",
        "page_count": res["page_count"],
        "ocr_pages": res["ocr_pages"],
        "table_count": res["table_count"],
        "passage_count": res["passage_count"],
        "processing_time_ms": res["processing_time_ms"],
    }


def process_single_document(doc_id: str) -> Dict[str, Any]:
    """Extract pages, run OCR if scanned, extract tables, chunk passages, and persist to SQLite."""
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not row:
            raise ValueError(f"Document {doc_id} not found")
        job = (
            doc_id,
            row["filename"],
            row["stored_path"],
            settings.CHUNK_SIZE,
            settings.CHUNK_OVERLAP,
            settings.ENABLE_OCR,
            settings.TESSERACT_CMD,
        )
        conn.execute(
            "UPDATE documents SET status = 'processing', error_message = NULL WHERE id = ?",
            (doc_id,),
        )
        conn.commit()
    res = _extract_document_worker(job)
    return _persist_extracted_result(res)


def _mark_failed(doc_id: str, error_msg: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "UPDATE documents SET status = 'failed', error_message = ? WHERE id = ?",
            (error_msg, doc_id),
        )
        conn.commit()


def process_documents_parallel(doc_ids: List[str], max_workers: int = 4) -> List[Dict[str, Any]]:
    """Process multiple PDF documents in parallel using ProcessPoolExecutor, then persist sequentially."""
    if not doc_ids:
        return []
    jobs = []
    with get_conn() as conn:
        for did in doc_ids:
            row = conn.execute("SELECT filename, stored_path FROM documents WHERE id = ?", (did,)).fetchone()
            if row:
                conn.execute(
                    "UPDATE documents SET status = 'processing', error_message = NULL WHERE id = ?",
                    (did,),
                )
                jobs.append(
                    (
                        did,
                        row["filename"],
                        row["stored_path"],
                        settings.CHUNK_SIZE,
                        settings.CHUNK_OVERLAP,
                        settings.ENABLE_OCR,
                        settings.TESSERACT_CMD,
                    )
                )
        conn.commit()

    if not jobs:
        return []

    results: List[Dict[str, Any]] = []
    workers = min(max_workers, len(jobs))
    try:
        with concurrent.futures.ProcessPoolExecutor(max_workers=workers) as executor:
            for extracted in executor.map(_extract_document_worker, jobs):
                results.append(_persist_extracted_result(extracted))
    except Exception as exc:
        logger.warning("ProcessPoolExecutor fallback to sequential (%s)", exc)
        for job in jobs:
            results.append(_persist_extracted_result(_extract_document_worker(job)))
    return results


def render_page_png(stored_path: Path, page_number: int, dpi: int = 140) -> bytes:
    """Render a specific 1-indexed PDF page to PNG bytes for the Evidence Explorer."""
    doc = fitz.open(str(stored_path))
    try:
        if page_number < 1 or page_number > len(doc):
            raise ValueError(f"Page {page_number} out of range (1..{len(doc)})")
        page = doc[page_number - 1]
        pix = page.get_pixmap(dpi=dpi)
        return pix.tobytes("png")
    finally:
        doc.close()


def validate_pdf_bytes(data: bytes) -> Tuple[bool, str]:
    """Check PDF magic header and openability with PyMuPDF."""
    if not data or len(data) < 8:
        return False, "File is empty or too small to be a valid PDF."
    if not data[:1024].lstrip().startswith(b"%PDF-"):
        return False, "Invalid PDF signature (%PDF- header missing)."
    try:
        doc = fitz.open(stream=data, filetype="pdf")
        count = len(doc)
        doc.close()
        if count == 0:
            return False, "PDF contains 0 pages."
        return True, ""
    except Exception as exc:
        return False, f"Corrupted PDF file: {exc}"
