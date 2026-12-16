# TraceDoc — Evidence-First AI Document Intelligence

> **"Don't just summarize the documents — show me why I should trust the summary."**

TraceDoc is a full-stack AI document intelligence platform engineered to process large multi-document PDF collections (1,000+ pages), preserve critical facts, numbers, dates, tables, and exceptions, detect cross-document contradictions, and link every generated claim to its exact source document and page number.

---

## Key Capabilities

- **Parallel Multi-PDF Ingestion**: Drag-and-drop batch PDF upload with signature/corruption validation, PyMuPDF text & structured table extraction, and parallel worker processing.
- **Scanned PDF & OCR Support**: Automatically detects image-only scanned pages and applies Tesseract OCR (with graceful handling when local Tesseract binaries are absent).
- **Dual Hybrid Retrieval Engine**: Combines independent **BM25 keyword search** (`rank-bm25`) and **FAISS semantic vector search** (`sentence-transformers` + `faiss-cpu`, with automatic dense LSA fallback if offline) using score normalization and exception-aware reranking.
- **Evidence-Grounded AI Summary**: Produces structured Executive Summaries, Important Facts, Numbers & Statistics, Dates & Timelines, Key Findings, Exceptions & Conditions, Entities, and Document-Wise Summaries—never silently dropping caveats.
- **Ask TraceDoc (Multi-Document Q&A)**: Conversational Q&A displaying BM25/Semantic/Hybrid scores, clickable inline `[C1]` citations, and transparent insufficient-evidence warnings. Works both with OpenAI-compatible LLM APIs and in **Local Evidence-Retrieval Mode** without an API key.
- **Interactive Evidence Explorer**: Clicking any citation opens the exact source document, navigates to the exact page, highlights the supporting text, displays extracted tables, and renders the original PDF page image.
- **Cross-Document Conflict Detection**: Compares claims across documents to identify numerical discrepancies, conflicting dates, changed policy conditions, and contradictory statements with confidence scores.
- **Live Analytics & Benchmarks**: Measures real latency, keyword recall, citation coverage, and exception preservation comparing **Basic Chunk-and-Summarize** against **TraceDoc Hybrid Evidence-First**.

---

## Project Structure

```
TraceDoc/
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI REST endpoints
│   │   ├── core/           # Config & SQLite WAL database
│   │   ├── evaluation/     # Live benchmark engine
│   │   ├── models/         # Pydantic schemas
│   │   ├── processing/     # PyMuPDF, OCR, table extraction & chunking
│   │   ├── retrieval/      # BM25 + FAISS hybrid retrieval engine
│   │   └── services/       # LLM/local synthesis, conflict engine, demo generator
│   ├── tests/              # Pytest end-to-end API & processing tests
│   ├── evaluate.py         # Reproducible 1,024-page evaluation script
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/     # Landing page, Dashboard views, Evidence Explorer
│   │   ├── services/       # Typed API client
│   │   └── types/          # TypeScript interfaces
│   ├── vercel.json         # Vercel SPA routing config
│   └── package.json
├── demo_data/              # Generated reproducible 1,024-page demo corpus
├── docs/
│   └── ARCHITECTURE.md
├── render.yaml             # Render backend deployment blueprint
└── .env.example
```

---

## Local Setup Instructions

### 1. Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
If `LLM_API_KEY` is left blank, TraceDoc runs in **Local Evidence-Retrieval Mode** with full hybrid search, citations, summaries, and conflict detection.

### 2. Backend Setup (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
API docs available at `http://localhost:8000/docs`.

### 3. Frontend Setup (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## 3-Minute Live Demo Flow

1. Open the Landing Page and click **Launch 1,024-Page Demo** (or **Load 1,024-Page Demo** inside the dashboard).
2. TraceDoc generates and indexes 4 reproducible documents totaling **1,024 pages**:
   - `Global_Climate_Infrastructure_Audit_2025.pdf` (380 pages, structured tables, expenditure metrics)
   - `Federal_Procurement_Compliance_Policy_v1.pdf` (320 pages, March 31, 2025 deadline, 15% reserve, mandatory audit)
   - `Federal_Procurement_Compliance_Policy_v2_Amendment.pdf` (322 pages, June 30, 2025 deadline, 22% reserve, audit waiver under $10M, $38.5M cap)
   - `Scanned_Field_Inspection_Addendum_OCR.pdf` (2 scanned image pages for OCR detection)
3. Navigate to **Ask TraceDoc** and ask: *"Which document mentions the highest expenditure?"* -> Click any `[C1]` citation to jump straight into the **Evidence Explorer**.
4. Open **Conflict Detection** to inspect the automatically detected contradictions between Policy v1 and Policy v2 Amendment.
5. Open **AI Summary** to inspect preserved exceptions and numerical facts.
6. Open **Analytics & Benchmarks** and click **Run Benchmark Suite** to see live measured comparison vs. Basic Chunk-and-Summarize.

---

## Testing & Evaluation

Run automated backend tests:
```bash
cd backend
pytest -v
```

Run the reproducible 1,024-page evaluation benchmark script:
```bash
cd backend
python evaluate.py
```

---

## API Documentation

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check and active AI mode |
| `POST` | `/api/documents/upload` | Multi-PDF upload with validation |
| `POST` | `/api/documents/process` | Parallel PDF extraction, OCR & indexing |
| `GET` | `/api/documents` | List all uploaded documents |
| `GET` | `/api/documents/{id}` | Document details & sample pages |
| `GET` | `/api/documents/{id}/page/{page}` | Exact page text, tables, OCR flags |
| `GET` | `/api/documents/{id}/page/{page}/image` | Rendered PNG of PDF page |
| `DELETE` | `/api/documents/{id}` | Remove document & rebuild index |
| `POST` | `/api/demo/load` | Generate & index 1,024-page demo corpus |
| `GET` | `/api/dashboard/stats` | Corpus & QA telemetry |
| `POST` | `/api/summary/generate` | Generate structured cited summary |
| `POST` | `/api/ask` | Hybrid retrieval & grounded Q&A |
| `GET` | `/api/sources/{id}` | Full source passage & page metadata |
| `POST` | `/api/conflicts/detect` | Scan cross-document contradictions |
| `GET` | `/api/conflicts` | List detected conflicts |
| `POST` | `/api/benchmark/run` | Run live evaluation benchmark |

---

## Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8000` | FastAPI server port |
| `CORS_ORIGINS` | `http://localhost:5173` | Allowed frontend origins |
| `LLM_API_KEY` | *(empty)* | Optional OpenAI-compatible API key |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | LLM API base URL |
| `LLM_MODEL` | `gpt-4o-mini` | LLM model name |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | SentenceTransformers model |
| `HYBRID_ALPHA` | `0.55` | Semantic vs. BM25 fusion weight |
| `ENABLE_OCR` | `true` | Enable Tesseract OCR on scanned pages |
| `VITE_API_BASE_URL` | `http://localhost:8000` | Backend URL for Vite frontend |

---

## Screenshots

*(Add screenshots of the Landing Page, Ask TraceDoc with Citations, Evidence Explorer, Conflict Detection, and Benchmarks after running locally.)*

---

## Production Deployment Guide

### Backend on Render
1. Push repository to GitHub.
2. Create a new **Web Service** on Render pointing to `backend/` (or use the included `render.yaml` Blueprint).
3. Build command: `pip install -r requirements.txt`
4. Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. Health check path: `/api/health`
6. Set `CORS_ORIGINS` to your Vercel production URL (and optionally `LLM_API_KEY`).

### Frontend on Vercel
1. Import repository in Vercel with Root Directory set to `frontend`.
2. Build command: `npm run build` | Output directory: `dist`.
3. Set `VITE_API_BASE_URL` to your Render backend URL.
4. `frontend/vercel.json` handles SPA route rewrites automatically.
