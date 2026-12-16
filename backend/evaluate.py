"""Reproducible TraceDoc 1,024-page ingestion, conflict detection, and benchmark runner."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.core.database import init_db
from app.core.config import settings
from app.evaluation.benchmark import run_benchmark
from app.retrieval.hybrid_engine import retrieval_engine
from app.services.conflict_engine import detect_conflicts
from app.services.demo_generator import load_demo_into_workspace
from app.services.llm_service import answer_question, generate_structured_summary


def main() -> None:
    settings.storage_path
    init_db()
    print("[1/5] Generating & indexing 1,024-page demo corpus...")
    load_res = load_demo_into_workspace()
    print(json.dumps(load_res, indent=2))

    print("[2/5] Rebuilding hybrid BM25 + semantic index...")
    idx_stats = retrieval_engine.rebuild_index()
    print(json.dumps(idx_stats, indent=2))

    print("[3/5] Running cross-document conflict detection...")
    conflicts = detect_conflicts()
    print(f"Detected {len(conflicts)} conflict(s).")
    for c in conflicts[:3]:
        print(f" - [{c.conflict_type}] {c.explanation}")

    print("[4/5] Generating evidence-grounded summary & sample Q&A...")
    summary = generate_structured_summary()
    print(f"Summary scope: {summary.scope} | Exceptions preserved: {len(summary.exceptions_and_conditions)}")
    qa = answer_question("Which document mentions the highest expenditure?")
    print(f"Q&A citation coverage: {qa.citation_coverage * 100:.0f}% | Retrieval: {qa.retrieval_time_ms} ms")

    print("[5/5] Running benchmark (Basic Chunk-and-Summarize vs TraceDoc Hybrid)...")
    bench = run_benchmark()
    print(json.dumps(bench["comparison"], indent=2))


if __name__ == "__main__":
    main()
