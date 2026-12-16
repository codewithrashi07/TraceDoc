import hashlib
import logging
import os
import re
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
try:
    import torch  # noqa: F401 - must load before numpy/sklearn/faiss on Windows
except Exception:
    pass

import numpy as np
from rank_bm25 import BM25Okapi
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

try:
    import faiss as _faiss_mod
except Exception:
    _faiss_mod = None

from app.core.config import settings
from app.core.database import get_conn
from app.models.schemas import PassageMatch

logger = logging.getLogger("tracedoc.retrieval")

TOKEN_PATTERN = re.compile(r"[a-zA-Z0-9$%.-]+")


def tokenize(text: str) -> List[str]:
    return [t.lower() for t in TOKEN_PATTERN.findall(text)]


class HybridRetrievalEngine:
    """
    Combines independent BM25 keyword retrieval and dense semantic vector retrieval (FAISS)
    with min-max score normalization, hybrid linear fusion, and metadata-aware reranking.
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._passages: List[Dict[str, Any]] = []
        self._bm25: Optional[BM25Okapi] = None
        self._faiss_index = None
        self._embeddings: Optional[np.ndarray] = None
        self._embedder = None
        self._embedder_type: str = "uninitialized"
        self._tfidf: Optional[TfidfVectorizer] = None
        self._svd: Optional[TruncatedSVD] = None
        self._dirty: bool = True

    def mark_dirty(self) -> None:
        with self._lock:
            self._dirty = True

    def _init_semantic_backend(self) -> None:
        if self._embedder_type != "uninitialized":
            return
        try:
            import socket
            from sentence_transformers import SentenceTransformer

            # Try local cache first; only attempt hub download if reachable within 1.5s
            try:
                self._embedder = SentenceTransformer(settings.EMBEDDING_MODEL, local_files_only=True)
                self._embedder_type = "sentence_transformers"
                logger.info("Loaded cached SentenceTransformer model: %s", settings.EMBEDDING_MODEL)
                return
            except Exception:
                pass

            with socket.create_connection(("huggingface.co", 443), timeout=1.5):
                pass
            self._embedder = SentenceTransformer(settings.EMBEDDING_MODEL)
            self._embedder_type = "sentence_transformers"
            logger.info("Downloaded and loaded SentenceTransformer model: %s", settings.EMBEDDING_MODEL)
        except Exception as exc:
            logger.warning(
                "SentenceTransformer unavailable (%s); using dense LSA + FAISS semantic vectors.",
                exc,
            )
            self._embedder_type = "tfidf_svd"

    def _encode_texts(self, texts: List[str], fit: bool = False) -> np.ndarray:
        self._init_semantic_backend()
        if self._embedder_type == "sentence_transformers" and self._embedder is not None:
            vecs = self._embedder.encode(
                texts,
                batch_size=128,
                normalize_embeddings=True,
                show_progress_bar=False,
            )
            return np.asarray(vecs, dtype=np.float32)

        # Dense semantic fallback via TF-IDF + TruncatedSVD (LSA) + L2 normalization
        if fit or self._tfidf is None:
            self._tfidf = TfidfVectorizer(max_features=8000, ngram_range=(1, 2), stop_words="english")
            mat = self._tfidf.fit_transform(texts)
            n_components = min(192, max(2, min(mat.shape[0] - 1, mat.shape[1] - 1)))
            if mat.shape[0] >= 3 and mat.shape[1] >= 3:
                self._svd = TruncatedSVD(n_components=n_components, random_state=42)
                dense = self._svd.fit_transform(mat)
            else:
                self._svd = None
                dense = mat.toarray()
            return normalize(dense.astype(np.float32))
        else:
            mat = self._tfidf.transform(texts)
            dense = self._svd.transform(mat) if self._svd is not None else mat.toarray()
            return normalize(dense.astype(np.float32))

    def rebuild_index(self) -> Dict[str, Any]:
        t0 = time.perf_counter()
        with self._lock:
            with get_conn() as conn:
                rows = conn.execute(
                    """
                    SELECT id, document_id, document_name, page_number, passage_index,
                           text, has_table, ocr_sourced, has_exception
                    FROM passages
                    ORDER BY document_id, page_number, passage_index
                    """
                ).fetchall()

            self._passages = [dict(r) for r in rows]
            if not self._passages:
                self._bm25 = None
                self._faiss_index = None
                self._embeddings = None
                self._dirty = False
                return {"passages": 0, "index_time_ms": 0.0, "semantic_backend": self._embedder_type}

            corpus_tokens = [tokenize(p["text"]) for p in self._passages]
            self._bm25 = BM25Okapi(corpus_tokens)

            texts = [p["text"] for p in self._passages]
            corpus_sig = hashlib.sha256(
                "\n".join(f"{p['id']}:{len(p['text'])}" for p in self._passages).encode("utf-8")
            ).hexdigest()
            cache_file = settings.storage_path / "indexes" / f"emb_{corpus_sig[:16]}.npy"

            if cache_file.exists():
                self._init_semantic_backend()
                vecs = np.load(str(cache_file)).astype(np.float32)
            else:
                vecs = self._encode_texts(texts, fit=True)
                if self._embedder_type == "sentence_transformers":
                    try:
                        np.save(str(cache_file), vecs)
                    except Exception:
                        pass
            self._embeddings = vecs

            try:
                if _faiss_mod is None:
                    raise ImportError("faiss not available")
                dim = vecs.shape[1]
                index = _faiss_mod.IndexFlatIP(dim)
                index.add(vecs)
                self._faiss_index = index
                self._vector_backend = f"faiss_{self._embedder_type}"
            except Exception as exc:
                logger.warning("FAISS unavailable (%s); using NumPy cosine index.", exc)
                self._faiss_index = None
                self._vector_backend = f"numpy_{self._embedder_type}"

            self._dirty = False
            elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
            return {
                "passages": len(self._passages),
                "index_time_ms": elapsed,
                "semantic_backend": getattr(self, "_vector_backend", self._embedder_type),
            }

    def ensure_ready(self) -> None:
        with self._lock:
            if self._dirty:
                self.rebuild_index()

    def search_bm25_only(
        self,
        query: str,
        top_k: int = 8,
        document_ids: Optional[List[str]] = None,
    ) -> Tuple[List[PassageMatch], float]:
        t0 = time.perf_counter()
        self.ensure_ready()
        with self._lock:
            if not self._passages or self._bm25 is None:
                return [], 0.0
            q_tokens = tokenize(query)
            raw_scores = self._bm25.get_scores(q_tokens) if q_tokens else np.zeros(len(self._passages))
            norm_scores = _min_max_norm(raw_scores)
            allowed = set(document_ids) if document_ids else None

            scored: List[Tuple[int, float]] = []
            for idx, p in enumerate(self._passages):
                if allowed and p["document_id"] not in allowed:
                    continue
                scored.append((idx, float(norm_scores[idx])))

            scored.sort(key=lambda x: x[1], reverse=True)
            matches = [
                self._to_match(self._passages[idx], bm25=sc, semantic=0.0, combined=sc)
                for idx, sc in scored[:top_k]
                if sc > 0
            ]
            return matches, round((time.perf_counter() - t0) * 1000.0, 2)

    def search_semantic_only(
        self,
        query: str,
        top_k: int = 8,
        document_ids: Optional[List[str]] = None,
    ) -> Tuple[List[PassageMatch], float]:
        t0 = time.perf_counter()
        self.ensure_ready()
        with self._lock:
            if not self._passages or self._embeddings is None:
                return [], 0.0
            q_vec = self._encode_texts([query], fit=False)
            raw_scores = self._get_semantic_scores(q_vec)
            norm_scores = _min_max_norm(raw_scores)
            allowed = set(document_ids) if document_ids else None

            scored: List[Tuple[int, float]] = []
            for idx, p in enumerate(self._passages):
                if allowed and p["document_id"] not in allowed:
                    continue
                scored.append((idx, float(norm_scores[idx])))

            scored.sort(key=lambda x: x[1], reverse=True)
            matches = [
                self._to_match(self._passages[idx], bm25=0.0, semantic=sc, combined=sc)
                for idx, sc in scored[:top_k]
            ]
            return matches, round((time.perf_counter() - t0) * 1000.0, 2)

    def search_hybrid(
        self,
        query: str,
        top_k: int = 8,
        document_ids: Optional[List[str]] = None,
        alpha: Optional[float] = None,
    ) -> Tuple[List[PassageMatch], float]:
        """
        Hybrid search combining BM25 + Semantic FAISS scores with exception/numeric reranking boost.
        alpha = weight for semantic score; (1 - alpha) = weight for BM25 keyword score.
        """
        t0 = time.perf_counter()
        self.ensure_ready()
        sem_weight = settings.HYBRID_ALPHA if alpha is None else alpha
        kw_weight = 1.0 - sem_weight

        with self._lock:
            if not self._passages or self._bm25 is None or self._embeddings is None:
                return [], 0.0

            q_tokens = tokenize(query)
            bm25_raw = self._bm25.get_scores(q_tokens) if q_tokens else np.zeros(len(self._passages))
            bm25_norm = _min_max_norm(bm25_raw)

            q_vec = self._encode_texts([query], fit=False)
            sem_raw = self._get_semantic_scores(q_vec)
            sem_norm = _min_max_norm(sem_raw)

            query_lower = query.lower()
            asks_exception = any(
                w in query_lower for w in ("exception", "exempt", "condition", "unless", "caveat", "waiv", "limit", "conflict")
            )
            asks_numbers = any(
                w in query_lower for w in ("how much", "cost", "expenditure", "budget", "percent", "rate", "total", "highest", "amount", "number")
            )

            allowed = set(document_ids) if document_ids else None
            candidates: List[Tuple[int, float, float, float]] = []

            for idx, p in enumerate(self._passages):
                if allowed and p["document_id"] not in allowed:
                    continue
                b_sc = float(bm25_norm[idx])
                s_sc = float(sem_norm[idx])
                combined = kw_weight * b_sc + sem_weight * s_sc

                # Lightweight reranking boosts for evidence fidelity
                if asks_exception and p["has_exception"]:
                    combined += 0.08
                if asks_numbers and p["has_table"]:
                    combined += 0.05
                if b_sc > 0.25 and s_sc > 0.25:
                    combined += 0.06  # Consensus bonus when both keyword and semantic agree

                candidates.append((idx, b_sc, s_sc, min(1.0, combined)))

            candidates.sort(key=lambda x: x[3], reverse=True)
            top = [
                self._to_match(self._passages[idx], bm25=b, semantic=s, combined=c)
                for idx, b, s, c in candidates[:top_k]
            ]
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            return top, elapsed_ms

    def _get_semantic_scores(self, q_vec: np.ndarray) -> np.ndarray:
        n = len(self._passages)
        if self._faiss_index is not None:
            scores, indices = self._faiss_index.search(q_vec, n)
            out = np.zeros(n, dtype=np.float32)
            for pos, idx in enumerate(indices[0]):
                if 0 <= idx < n:
                    out[idx] = max(0.0, float(scores[0][pos]))
            return out
        sims = np.dot(self._embeddings, q_vec[0])
        return np.maximum(0.0, sims)

    @staticmethod
    def _to_match(p: Dict[str, Any], bm25: float, semantic: float, combined: float) -> PassageMatch:
        return PassageMatch(
            passage_id=p["id"],
            document_id=p["document_id"],
            document_name=p["document_name"],
            page_number=p["page_number"],
            text=p["text"],
            bm25_score=round(bm25, 4),
            semantic_score=round(semantic, 4),
            combined_score=round(combined, 4),
            has_table=bool(p["has_table"]),
            ocr_sourced=bool(p["ocr_sourced"]),
            has_exception=bool(p["has_exception"]),
        )


def _min_max_norm(arr: np.ndarray) -> np.ndarray:
    if len(arr) == 0:
        return arr
    mn = float(np.min(arr))
    mx = float(np.max(arr))
    if mx - mn < 1e-9:
        return np.zeros_like(arr, dtype=np.float32)
    return ((arr - mn) / (mx - mn)).astype(np.float32)


retrieval_engine = HybridRetrievalEngine()
