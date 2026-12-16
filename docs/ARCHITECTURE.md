# TraceDoc Architecture Overview

## 1. System Layers

```
+-------------------------------------------------------------------+
|                     Frontend (React + Vite + TS)                  |
|  Landing Page | Dashboard | Upload | AI Summary | Ask TraceDoc    |
|  Evidence Explorer | Conflict Detection | Benchmarks | Settings   |
+---------------------------------+---------------------------------+
                                  | REST / JSON + PNG Page Renders
                                  v
+-------------------------------------------------------------------+
|                     Backend (FastAPI + Pydantic)                  |
|  /api/documents/*  | /api/ask | /api/summary/* | /api/conflicts/* |
+---------+-----------------+--------------------+------------------+
          |                 |                    |
          v                 v                    v
+-----------------+ +---------------+ +-----------------------------+
| Ingestion Core  | | Hybrid Engine | | Reasoning & Conflict Engine |
| PyMuPDF + OCR   | | BM25Okapi +   | | OpenAI-compatible LLM API   |
| Table Extractor | | FAISS / LSA   | | OR Local Evidence Synthesis |
+--------+--------+ +-------+-------+ +--------------+--------------+
         |                  |                        |
         +------------------+------------------------+
                            v
+-------------------------------------------------------------------+
|           SQLite (WAL) + Local File Storage (PDFs/Renders)        |
+-------------------------------------------------------------------+
```

## 2. Evidence-First Guarantees

1. **Page-Level Provenance**: Every extracted passage retains `document_id`, `document_name`, `page_number`, character offsets, `has_table`, `ocr_sourced`, and `has_exception`.
2. **Exception Preservation**: Conditional clauses (`except`, `unless`, `subject to`, `waived`, `capped at`) are explicitly flagged during ingestion, boosted during hybrid reranking when relevant, and isolated in AI Summaries.
3. **Zero Fabricated Citations**: Any LLM output is post-verified against retrieved passage IDs (`C1..Cn`). In Local Retrieval Mode (no API key required), answers are deterministically synthesized directly from verified passages.
4. **Cross-Document Conflict Detection**: Claims across documents are indexed by content terms and compared for numerical discrepancies, date shifts, policy condition changes, and polarity contradictions.
