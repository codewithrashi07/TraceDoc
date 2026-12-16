import json
import logging
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.responses import Response

from app.core.config import settings
from app.core.database import get_conn, json_loads_safe
from app.evaluation.benchmark import run_benchmark
from app.models.schemas import (
    AskRequest,
    AskResponse,
    ConflictDetectRequest,
    ConflictOut,
    DocumentDetailOut,
    DocumentOut,
    ProcessDocumentsRequest,
    SummaryGenerateRequest,
    SummaryResponse,
    SystemSettingsUpdate,
)
from app.processing.pdf_processor import (
    process_documents_parallel,
    render_page_png,
    validate_pdf_bytes,
)
from app.retrieval.hybrid_engine import retrieval_engine
from app.services.conflict_engine import detect_conflicts
from app.services.demo_generator import load_demo_into_workspace
from app.services.llm_service import answer_question, generate_structured_summary

logger = logging.getLogger("tracedoc.api")
router = APIRouter(prefix="/api")

SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


def _sanitize_filename(name: str) -> str:
    base = Path(name).name
    cleaned = SAFE_NAME_RE.sub("_", base).strip("._")
    if not cleaned:
        cleaned = "document.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned += ".pdf"
    return cleaned[:140]


def _row_to_doc(row: Any) -> DocumentOut:
    return DocumentOut(
        id=row["id"],
        filename=row["filename"],
        file_size=row["file_size"],
        page_count=row["page_count"],
        ocr_pages=row["ocr_pages"],
        table_count=row["table_count"],
        passage_count=row["passage_count"],
        status=row["status"],
        processing_time_ms=row["processing_time_ms"],
        error_message=row["error_message"],
        metadata=json_loads_safe(row["metadata_json"], {}),
        created_at=row["created_at"],
    )


@router.get("/health")
def health_check() -> Dict[str, Any]:
    with get_conn() as conn:
        doc_count = conn.execute("SELECT COUNT(*) AS c FROM documents").fetchone()["c"]
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "mode": "llm_api" if settings.LLM_API_KEY else "local_retrieval",
        "documents_count": doc_count,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/documents/upload")
async def upload_documents(files: List[UploadFile] = File(...)) -> Dict[str, Any]:
    if not files:
        raise HTTPException(status_code=400, detail="No files provided.")
    if len(files) > settings.MAX_FILES_PER_UPLOAD:
        raise HTTPException(
            status_code=400,
            detail=f"Maximum {settings.MAX_FILES_PER_UPLOAD} files allowed per batch.",
        )

    max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    uploaded: List[DocumentOut] = []
    rejected: List[Dict[str, str]] = []
    now_iso = datetime.now(timezone.utc).isoformat()

    with get_conn() as conn:
        for f in files:
            orig_name = f.filename or "untitled.pdf"
            if not orig_name.lower().endswith(".pdf"):
                rejected.append({"filename": orig_name, "reason": "Only PDF files are supported."})
                continue

            data = await f.read()
            if len(data) > max_bytes:
                rejected.append(
                    {"filename": orig_name, "reason": f"Exceeds max file size ({settings.MAX_FILE_SIZE_MB} MB)."}
                )
                continue

            valid, err_msg = validate_pdf_bytes(data)
            if not valid:
                rejected.append({"filename": orig_name, "reason": err_msg})
                continue

            doc_id = str(uuid.uuid4())
            safe_name = _sanitize_filename(orig_name)
            dest = settings.storage_path / "uploads" / f"{doc_id}_{safe_name}"
            dest.write_bytes(data)

            conn.execute(
                """
                INSERT INTO documents (id, filename, stored_path, file_size, status, metadata_json, created_at)
                VALUES (?, ?, ?, ?, 'uploaded', '{}', ?)
                """,
                (doc_id, safe_name, str(dest), len(data), now_iso),
            )
            row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
            uploaded.append(_row_to_doc(row))
        conn.commit()

    return {
        "uploaded": [d.model_dump() for d in uploaded],
        "rejected": rejected,
    }


@router.post("/documents/process")
def process_documents(req: ProcessDocumentsRequest) -> Dict[str, Any]:
    with get_conn() as conn:
        if req.document_ids:
            placeholders = ",".join("?" for _ in req.document_ids)
            rows = conn.execute(
                f"SELECT id FROM documents WHERE id IN ({placeholders})",
                tuple(req.document_ids),
            ).fetchall()
        elif req.reprocess:
            rows = conn.execute("SELECT id FROM documents").fetchall()
        else:
            rows = conn.execute(
                "SELECT id FROM documents WHERE status IN ('uploaded', 'failed')"
            ).fetchall()

    doc_ids = [r["id"] for r in rows]
    if not doc_ids:
        return {"processed": 0, "results": []}

    results = process_documents_parallel(doc_ids, max_workers=4)
    retrieval_engine.mark_dirty()
    index_stats = retrieval_engine.rebuild_index()
    return {
        "processed": len(results),
        "results": results,
        "index_stats": index_stats,
    }


@router.post("/demo/load")
def load_demo_dataset() -> Dict[str, Any]:
    """Generate and index the 1,024-page multi-document demo corpus with tables, OCR, and deliberate conflicts."""
    load_res = load_demo_into_workspace()
    retrieval_engine.mark_dirty()
    index_stats = retrieval_engine.rebuild_index()
    conflicts = detect_conflicts()
    return {
        **load_res,
        "index_stats": index_stats,
        "conflicts_detected": len(conflicts),
    }


@router.get("/documents", response_model=List[DocumentOut])
def list_documents() -> List[DocumentOut]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM documents ORDER BY created_at DESC").fetchall()
    return [_row_to_doc(r) for r in rows]


@router.get("/documents/{doc_id}", response_model=DocumentDetailOut)
def get_document(doc_id: str) -> DocumentDetailOut:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Document not found")
        pages = conn.execute(
            "SELECT page_number, text, is_scanned, ocr_applied, table_count, tables_json FROM pages WHERE document_id = ? ORDER BY page_number LIMIT 15",
            (doc_id,),
        ).fetchall()

    base = _row_to_doc(row).model_dump()
    base["sample_pages"] = [
        {
            "page_number": p["page_number"],
            "text": p["text"],
            "is_scanned": bool(p["is_scanned"]),
            "ocr_applied": bool(p["ocr_applied"]),
            "table_count": p["table_count"],
            "tables": json_loads_safe(p["tables_json"], []),
        }
        for p in pages
    ]
    return DocumentDetailOut(**base)


@router.get("/documents/{doc_id}/page/{page_number}")
def get_document_page(doc_id: str, page_number: int) -> Dict[str, Any]:
    with get_conn() as conn:
        doc = conn.execute("SELECT id, filename, page_count FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")
        page = conn.execute(
            "SELECT * FROM pages WHERE document_id = ? AND page_number = ?",
            (doc_id, page_number),
        ).fetchone()
        if not page:
            raise HTTPException(status_code=404, detail=f"Page {page_number} not found")
        passages = conn.execute(
            "SELECT id, passage_index, text, has_exception, has_table FROM passages WHERE document_id = ? AND page_number = ? ORDER BY passage_index",
            (doc_id, page_number),
        ).fetchall()

    return {
        "document_id": doc["id"],
        "document_name": doc["filename"],
        "total_pages": doc["page_count"],
        "page_number": page["page_number"],
        "text": page["text"],
        "is_scanned": bool(page["is_scanned"]),
        "ocr_applied": bool(page["ocr_applied"]),
        "tables": json_loads_safe(page["tables_json"], []),
        "passages": [dict(p) for p in passages],
        "render_url": f"/api/documents/{doc_id}/page/{page_number}/image",
    }


@router.get("/documents/{doc_id}/page/{page_number}/image")
def get_document_page_image(doc_id: str, page_number: int) -> Response:
    with get_conn() as conn:
        doc = conn.execute("SELECT stored_path FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")
    try:
        png_bytes = render_page_png(Path(doc["stored_path"]), page_number)
        return Response(content=png_bytes, media_type="image/png")
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to render page: {exc}")


@router.delete("/documents/{doc_id}")
def delete_document(doc_id: str) -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT stored_path FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Document not found")
        stored_path = Path(row["stored_path"])
        conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
        conn.commit()

    if stored_path.exists():
        try:
            stored_path.unlink()
        except OSError:
            pass

    retrieval_engine.mark_dirty()
    retrieval_engine.rebuild_index()
    return {"deleted": True, "document_id": doc_id}


@router.get("/dashboard/stats")
def get_dashboard_stats() -> Dict[str, Any]:
    with get_conn() as conn:
        doc_agg = conn.execute(
            """
            SELECT
                COUNT(*) AS total_documents,
                SUM(CASE WHEN status = 'indexed' THEN 1 ELSE 0 END) AS indexed_documents,
                COALESCE(SUM(page_count), 0) AS total_pages,
                COALESCE(SUM(passage_count), 0) AS total_passages,
                COALESCE(SUM(ocr_pages), 0) AS total_ocr_pages,
                COALESCE(SUM(table_count), 0) AS total_tables,
                COALESCE(SUM(processing_time_ms), 0.0) AS total_processing_ms
            FROM documents
            """
        ).fetchone()
        qa_agg = conn.execute(
            """
            SELECT
                COUNT(*) AS questions_answered,
                COALESCE(AVG(retrieval_time_ms), 0.0) AS avg_retrieval_ms,
                COALESCE(AVG(total_time_ms), 0.0) AS avg_response_ms,
                COALESCE(AVG(citation_coverage), 0.0) AS avg_citation_coverage
            FROM qa_history
            """
        ).fetchone()
        conflict_count = conn.execute("SELECT COUNT(*) AS c FROM conflicts").fetchone()["c"]
        recent_docs = conn.execute(
            "SELECT id, filename, page_count, passage_count, table_count, ocr_pages, status, processing_time_ms FROM documents ORDER BY created_at DESC LIMIT 8"
        ).fetchall()

    return {
        "total_documents": int(doc_agg["total_documents"] or 0),
        "indexed_documents": int(doc_agg["indexed_documents"] or 0),
        "total_pages": int(doc_agg["total_pages"] or 0),
        "total_passages": int(doc_agg["total_passages"] or 0),
        "total_ocr_pages": int(doc_agg["total_ocr_pages"] or 0),
        "total_tables": int(doc_agg["total_tables"] or 0),
        "total_processing_ms": round(float(doc_agg["total_processing_ms"] or 0.0), 2),
        "questions_answered": int(qa_agg["questions_answered"] or 0),
        "avg_retrieval_ms": round(float(qa_agg["avg_retrieval_ms"] or 0.0), 2),
        "avg_response_ms": round(float(qa_agg["avg_response_ms"] or 0.0), 2),
        "citation_coverage_pct": round(float(qa_agg["avg_citation_coverage"] or 0.0) * 100.0, 1),
        "conflict_count": int(conflict_count),
        "ai_mode": "llm_api" if settings.LLM_API_KEY else "local_retrieval",
        "recent_documents": [dict(r) for r in recent_docs],
    }


@router.post("/summary/generate", response_model=SummaryResponse)
def api_generate_summary(req: SummaryGenerateRequest) -> SummaryResponse:
    try:
        return generate_structured_summary(req.document_ids)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/summary/latest")
def api_latest_summary() -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT payload_json FROM summaries ORDER BY created_at DESC LIMIT 1").fetchone()
    if not row:
        return {"summary": None}
    return {"summary": json_loads_safe(row["payload_json"], None)}


@router.post("/ask", response_model=AskResponse)
def api_ask(req: AskRequest) -> AskResponse:
    return answer_question(
        question=req.question.strip(),
        document_ids=req.document_ids,
        top_k=req.top_k,
        alpha=req.alpha,
    )


@router.get("/ask/history")
def api_ask_history(limit: int = Query(default=20, ge=1, le=100)) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM qa_history ORDER BY created_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [
        {
            "id": r["id"],
            "question": r["question"],
            "answer": r["answer"],
            "mode": r["mode"],
            "confidence": r["confidence"],
            "citation_coverage": r["citation_coverage"],
            "retrieval_time_ms": r["retrieval_time_ms"],
            "total_time_ms": r["total_time_ms"],
            "citations": json_loads_safe(r["citations_json"], []),
            "retrieved_passages": json_loads_safe(r["retrieved_passages_json"], []),
            "created_at": r["created_at"],
        }
        for r in rows
    ]


@router.get("/search/compare")
def api_compare_retrieval(query: str = Query(..., min_length=2), top_k: int = Query(default=6, ge=1, le=20)) -> Dict[str, Any]:
    bm25_res, bm25_ms = retrieval_engine.search_bm25_only(query, top_k=top_k)
    sem_res, sem_ms = retrieval_engine.search_semantic_only(query, top_k=top_k)
    hyb_res, hyb_ms = retrieval_engine.search_hybrid(query, top_k=top_k)
    return {
        "query": query,
        "bm25": {"latency_ms": bm25_ms, "results": [m.model_dump() for m in bm25_res]},
        "semantic": {"latency_ms": sem_ms, "results": [m.model_dump() for m in sem_res]},
        "hybrid": {"latency_ms": hyb_ms, "results": [m.model_dump() for m in hyb_res]},
    }


@router.get("/sources/{source_id}")
def get_source_detail(source_id: str) -> Dict[str, Any]:
    """Fetch exact passage, surrounding page text, tables, and render link for a citation."""
    with get_conn() as conn:
        passage = conn.execute("SELECT * FROM passages WHERE id = ?", (source_id,)).fetchone()
        if not passage:
            raise HTTPException(status_code=404, detail="Source passage not found")
        doc = conn.execute("SELECT * FROM documents WHERE id = ?", (passage["document_id"],)).fetchone()
        page = conn.execute(
            "SELECT * FROM pages WHERE document_id = ? AND page_number = ?",
            (passage["document_id"], passage["page_number"]),
        ).fetchone()

    return {
        "passage_id": passage["id"],
        "document_id": passage["document_id"],
        "document_name": passage["document_name"],
        "page_number": passage["page_number"],
        "total_pages": doc["page_count"] if doc else passage["page_number"],
        "highlighted_text": passage["text"],
        "page_text": page["text"] if page else passage["text"],
        "is_scanned": bool(page["is_scanned"]) if page else False,
        "ocr_applied": bool(page["ocr_applied"]) if page else False,
        "tables": json_loads_safe(page["tables_json"], []) if page else [],
        "entities": json_loads_safe(passage["entities_json"], []),
        "numbers": json_loads_safe(passage["numbers_json"], []),
        "dates": json_loads_safe(passage["dates_json"], []),
        "has_exception": bool(passage["has_exception"]),
        "render_url": f"/api/documents/{passage['document_id']}/page/{passage['page_number']}/image",
    }


@router.post("/conflicts/detect", response_model=List[ConflictOut])
def api_detect_conflicts(req: ConflictDetectRequest) -> List[ConflictOut]:
    return detect_conflicts(req.document_ids)


@router.get("/conflicts", response_model=List[ConflictOut])
def api_list_conflicts() -> List[ConflictOut]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM conflicts ORDER BY confidence DESC").fetchall()
    return [ConflictOut(**dict(r)) for r in rows]


@router.post("/benchmark/run")
def api_run_benchmark(req: Optional[BenchmarkRequest] = None) -> Dict[str, Any]:
    try:
        return run_benchmark(req.queries if req else None)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/benchmark/latest")
def api_latest_benchmark() -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT payload_json FROM benchmarks ORDER BY created_at DESC LIMIT 1").fetchone()
    if not row:
        return {"benchmark": None}
    return {"benchmark": json_loads_safe(row["payload_json"], None)}


@router.get("/settings")
def get_settings_info() -> Dict[str, Any]:
    return {
        "app_name": settings.APP_NAME,
        "ai_mode": "llm_api" if settings.LLM_API_KEY else "local_retrieval",
        "llm_provider": settings.LLM_PROVIDER,
        "llm_model": settings.LLM_MODEL if settings.LLM_API_KEY else "Local Evidence-First Engine",
        "embedding_model": settings.EMBEDDING_MODEL,
        "hybrid_alpha": settings.HYBRID_ALPHA,
        "chunk_size": settings.CHUNK_SIZE,
        "chunk_overlap": settings.CHUNK_OVERLAP,
        "enable_ocr": settings.ENABLE_OCR,
        "max_file_size_mb": settings.MAX_FILE_SIZE_MB,
    }


@router.post("/settings")
def update_settings(req: SystemSettingsUpdate) -> Dict[str, Any]:
    if req.hybrid_alpha is not None:
        settings.HYBRID_ALPHA = req.hybrid_alpha
    if req.chunk_size is not None:
        settings.CHUNK_SIZE = req.chunk_size
    if req.enable_ocr is not None:
        settings.ENABLE_OCR = req.enable_ocr
    return get_settings_info()
