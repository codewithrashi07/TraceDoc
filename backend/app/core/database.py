import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from app.core.config import settings


def init_db(db_path: Path | None = None) -> None:
    target = db_path or settings.db_path
    target.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(str(target)) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                stored_path TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                page_count INTEGER NOT NULL DEFAULT 0,
                ocr_pages INTEGER NOT NULL DEFAULT 0,
                table_count INTEGER NOT NULL DEFAULT 0,
                passage_count INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'uploaded',
                processing_time_ms REAL NOT NULL DEFAULT 0.0,
                error_message TEXT,
                metadata_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS pages (
                id TEXT PRIMARY KEY,
                document_id TEXT NOT NULL,
                page_number INTEGER NOT NULL,
                text TEXT NOT NULL,
                is_scanned INTEGER NOT NULL DEFAULT 0,
                ocr_applied INTEGER NOT NULL DEFAULT 0,
                table_count INTEGER NOT NULL DEFAULT 0,
                tables_json TEXT NOT NULL DEFAULT '[]',
                FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_pages_doc_page ON pages(document_id, page_number);

            CREATE TABLE IF NOT EXISTS passages (
                id TEXT PRIMARY KEY,
                document_id TEXT NOT NULL,
                document_name TEXT NOT NULL,
                page_number INTEGER NOT NULL,
                passage_index INTEGER NOT NULL,
                text TEXT NOT NULL,
                char_start INTEGER NOT NULL DEFAULT 0,
                char_end INTEGER NOT NULL DEFAULT 0,
                has_table INTEGER NOT NULL DEFAULT 0,
                ocr_sourced INTEGER NOT NULL DEFAULT 0,
                entities_json TEXT NOT NULL DEFAULT '[]',
                numbers_json TEXT NOT NULL DEFAULT '[]',
                dates_json TEXT NOT NULL DEFAULT '[]',
                has_exception INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_passages_doc ON passages(document_id);

            CREATE TABLE IF NOT EXISTS conflicts (
                id TEXT PRIMARY KEY,
                conflict_type TEXT NOT NULL,
                severity TEXT NOT NULL,
                confidence REAL NOT NULL,
                topic TEXT NOT NULL,
                claim_a TEXT NOT NULL,
                source_a_doc_id TEXT NOT NULL,
                source_a_doc_name TEXT NOT NULL,
                source_a_page INTEGER NOT NULL,
                source_a_passage_id TEXT NOT NULL,
                claim_b TEXT NOT NULL,
                source_b_doc_id TEXT NOT NULL,
                source_b_doc_name TEXT NOT NULL,
                source_b_page INTEGER NOT NULL,
                source_b_passage_id TEXT NOT NULL,
                explanation TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS qa_history (
                id TEXT PRIMARY KEY,
                question TEXT NOT NULL,
                answer TEXT NOT NULL,
                mode TEXT NOT NULL,
                confidence REAL NOT NULL,
                citation_coverage REAL NOT NULL,
                retrieval_time_ms REAL NOT NULL,
                total_time_ms REAL NOT NULL,
                citations_json TEXT NOT NULL,
                retrieved_passages_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS summaries (
                id TEXT PRIMARY KEY,
                scope TEXT NOT NULL,
                mode TEXT NOT NULL,
                generation_time_ms REAL NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS benchmarks (
                id TEXT PRIMARY KEY,
                dataset_pages INTEGER NOT NULL,
                dataset_documents INTEGER NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        conn.commit()


@contextmanager
def get_conn(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    target = db_path or settings.db_path
    conn = sqlite3.connect(str(target), timeout=60.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=60000;")
    conn.execute("PRAGMA foreign_keys=ON;")
    try:
        yield conn
    finally:
        conn.close()


def json_loads_safe(value: str | None, default):
    if not value:
        return default
    try:
        return json.loads(value)
    except Exception:
        return default
