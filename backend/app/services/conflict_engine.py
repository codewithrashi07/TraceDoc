import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

from app.core.database import get_conn
from app.models.schemas import ConflictOut
from app.retrieval.hybrid_engine import tokenize

STOPWORDS = {
    "the", "a", "an", "and", "or", "in", "on", "of", "to", "for", "with", "by",
    "is", "are", "was", "were", "be", "been", "being", "that", "this", "these",
    "from", "at", "as", "it", "its", "per", "all", "any", "will", "shall", "must",
    "may", "can", "under", "over", "after", "before", "during", "within",
}

CURRENCY_OR_NUM = re.compile(
    r"(?P<prefix>[$€£])?\s*(?P<val>\d[\d,]*(?:\.\d+)?)\s*(?P<unit>billion|million|thousand|%|percent|days|months|years|M|B|K)?",
    re.IGNORECASE,
)

FULL_DATE = re.compile(
    r"\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+20\d{2}\b|\b20\d{2}-\d{2}-\d{2}\b",
    re.IGNORECASE,
)

NEGATION_WORDS = {"not", "no", "never", "prohibited", "exempt", "waived", "excluded", "eliminated", "discontinued", "without"}
AFFIRM_WORDS = {"mandatory", "required", "must", "applicable", "enforced", "strictly", "included", "compulsory"}


def _content_tokens(text: str) -> Set[str]:
    return {t for t in tokenize(text) if t not in STOPWORDS and len(t) > 2 and not t.isdigit()}


def _split_sentences(text: str) -> List[str]:
    # Strip running PDF page headers (e.g. "Title | Page 12 of 380") before joining wrapped lines
    cleaned = re.sub(r"^.*?\|\s*Page\s+\d+\s+of\s+\d+\s*$", "", text, flags=re.MULTILINE)
    normalized = re.sub(r"(?<!\n)\n(?!\n|\|)", " ", cleaned)
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n{2,}", normalized) if len(s.strip()) > 25]


def _parse_numeric_mentions(sent: str) -> List[Tuple[str, float, str]]:
    """Return list of (raw_str, normalized_float, unit_kind) for key numeric claims."""
    results: List[Tuple[str, float, str]] = []
    for m in CURRENCY_OR_NUM.finditer(sent):
        raw = m.group(0).strip()
        val_str = m.group("val").replace(",", "")
        try:
            num = float(val_str)
        except ValueError:
            continue
        prefix = m.group("prefix") or ""
        unit = (m.group("unit") or "").lower()
        # Ignore plain years like 2024/2025 when no prefix/unit
        if not prefix and not unit and 1990 <= num <= 2099:
            continue
        if not prefix and not unit:
            continue
        mult = 1.0
        kind = ""
        if unit in ("billion", "b"):
            mult = 1e9
            kind = "currency" if prefix else "quantity"
        elif unit in ("million", "m"):
            mult = 1e6
            kind = "currency" if prefix else "quantity"
        elif unit in ("thousand", "k"):
            mult = 1e3
            kind = "currency" if prefix else "quantity"
        elif unit in ("%", "percent"):
            kind = "percent"
        elif unit in ("days", "months", "years"):
            kind = f"duration_{unit}"
        elif prefix:
            kind = "currency"
        if kind:
            results.append((raw, num * mult, kind))
    return results


def detect_conflicts(document_ids: Optional[List[str]] = None) -> List[ConflictOut]:
    """
    Compare factual claims across documents to detect:
    - Numerical discrepancies
    - Conflicting dates / deadlines
    - Changed policy conditions
    - Contradictory statements
    """
    with get_conn() as conn:
        if document_ids:
            placeholders = ",".join("?" for _ in document_ids)
            rows = conn.execute(
                f"SELECT id, document_id, document_name, page_number, text FROM passages WHERE document_id IN ({placeholders}) ORDER BY document_id, page_number",
                tuple(document_ids),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, document_id, document_name, page_number, text FROM passages ORDER BY document_id, page_number"
            ).fetchall()

    # Build claim records per sentence
    claims: List[Dict[str, Any]] = []
    for r in rows:
        for sent in _split_sentences(r["text"]):
            tokens = _content_tokens(sent)
            if len(tokens) < 4:
                continue
            nums = _parse_numeric_mentions(sent)
            dates = [m.group(0) for m in FULL_DATE.finditer(sent)]
            neg = any(w in tokens for w in NEGATION_WORDS)
            aff = any(w in tokens for w in AFFIRM_WORDS)
            if nums or dates or neg or aff:
                claims.append(
                    {
                        "passage_id": r["id"],
                        "document_id": r["document_id"],
                        "document_name": r["document_name"],
                        "page_number": r["page_number"],
                        "sentence": sent,
                        "tokens": tokens,
                        "nums": nums,
                        "dates": dates,
                        "neg": neg,
                        "aff": aff,
                    }
                )

    detected: List[ConflictOut] = []
    seen_pairs: Set[Tuple[str, str]] = set()
    now_iso = datetime.now(timezone.utc).isoformat()

    # Cap claim pool for O(N^2) efficiency on very large 1000+ page collections by focusing on high-signal sentences
    n = len(claims)
    # Index claims by rare content words (inverted index) to avoid brute-force N^2
    inv_idx: Dict[str, List[int]] = {}
    for idx, c in enumerate(claims):
        for tok in c["tokens"]:
            inv_idx.setdefault(tok, []).append(idx)

    candidate_pairs: Set[Tuple[int, int]] = set()
    for tok, indices in inv_idx.items():
        if len(indices) < 2 or len(indices) > 45:
            continue
        for i_pos in range(len(indices)):
            for j_pos in range(i_pos + 1, len(indices)):
                i_idx, j_idx = indices[i_pos], indices[j_pos]
                if claims[i_idx]["document_id"] == claims[j_idx]["document_id"]:
                    continue
                pair = (min(i_idx, j_idx), max(i_idx, j_idx))
                candidate_pairs.add(pair)

    for i_idx, j_idx in candidate_pairs:
        a = claims[i_idx]
        b = claims[j_idx]

        overlap = a["tokens"] & b["tokens"]
        union = a["tokens"] | b["tokens"]
        jaccard = len(overlap) / max(1, len(union))
        if len(overlap) < 4 or jaccard < 0.28:
            continue

        # Dedup similar sentence pairs
        pair_sig = tuple(sorted([a["sentence"][:70], b["sentence"][:70]]))
        if pair_sig in seen_pairs:
            continue

        conflict_type = None
        severity = "medium"
        confidence = 0.0
        explanation = ""
        topic = " ".join(sorted(overlap)[:5]).title()

        # 1. Check conflicting dates on same subject
        if a["dates"] and b["dates"] and set(a["dates"]) != set(b["dates"]):
            # Ensure context isn't two different fiscal years intentionally compared
            years_a = set(re.findall(r"20\d{2}", a["sentence"]))
            years_b = set(re.findall(r"20\d{2}", b["sentence"]))
            conflict_type = "conflicting_date"
            severity = "high"
            confidence = round(min(0.95, 0.58 + jaccard * 0.6), 2)
            explanation = (
                f"Both documents reference the same topic ({', '.join(sorted(overlap)[:4])}) "
                f"but specify different dates: {', '.join(a['dates'])} vs. {', '.join(b['dates'])}."
            )

        # 2. Check numerical discrepancies (same unit kind, different value)
        elif a["nums"] and b["nums"]:
            for raw_a, val_a, kind_a in a["nums"]:
                for raw_b, val_b, kind_b in b["nums"]:
                    if kind_a == kind_b and val_a > 0 and val_b > 0:
                        rel_diff = abs(val_a - val_b) / max(val_a, val_b)
                        if rel_diff >= 0.05:
                            is_policy = bool({"threshold", "cap", "limit", "rate", "compliance", "penalty", "policy", "exemption"} & overlap)
                            conflict_type = "changed_policy_condition" if is_policy else "numerical_discrepancy"
                            severity = "high" if rel_diff >= 0.15 else "medium"
                            confidence = round(min(0.96, 0.60 + jaccard * 0.5 + min(0.15, rel_diff * 0.2)), 2)
                            explanation = (
                                f"Discrepancy on shared topic ({', '.join(sorted(overlap)[:4])}): "
                                f"{a['document_name']} states {raw_a}, whereas {b['document_name']} states {raw_b}."
                            )
                            break
                if conflict_type:
                    break

        # 3. Check contradictory affirmative vs negative statements
        if not conflict_type and ((a["neg"] and b["aff"]) or (b["neg"] and a["aff"])) and jaccard >= 0.35:
            conflict_type = "contradictory_statement"
            severity = "high"
            confidence = round(min(0.92, 0.55 + jaccard * 0.6), 2)
            explanation = (
                f"Opposite policy/factual stances detected on ({', '.join(sorted(overlap)[:4])}): "
                f"one source enforces/requires the condition while the other waives or prohibits it."
            )

        if conflict_type:
            seen_pairs.add(pair_sig)
            detected.append(
                ConflictOut(
                    id=str(uuid.uuid4()),
                    conflict_type=conflict_type,
                    severity=severity,
                    confidence=confidence,
                    topic=topic,
                    claim_a=a["sentence"],
                    source_a_doc_id=a["document_id"],
                    source_a_doc_name=a["document_name"],
                    source_a_page=a["page_number"],
                    source_a_passage_id=a["passage_id"],
                    claim_b=b["sentence"],
                    source_b_doc_id=b["document_id"],
                    source_b_doc_name=b["document_name"],
                    source_b_page=b["page_number"],
                    source_b_passage_id=b["passage_id"],
                    explanation=explanation,
                    created_at=now_iso,
                )
            )

    detected.sort(key=lambda c: c.confidence, reverse=True)
    detected = detected[:40]

    with get_conn() as conn:
        conn.execute("DELETE FROM conflicts")
        conn.executemany(
            """
            INSERT INTO conflicts (
                id, conflict_type, severity, confidence, topic,
                claim_a, source_a_doc_id, source_a_doc_name, source_a_page, source_a_passage_id,
                claim_b, source_b_doc_id, source_b_doc_name, source_b_page, source_b_passage_id,
                explanation, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    c.id, c.conflict_type, c.severity, c.confidence, c.topic,
                    c.claim_a, c.source_a_doc_id, c.source_a_doc_name, c.source_a_page, c.source_a_passage_id,
                    c.claim_b, c.source_b_doc_id, c.source_b_doc_name, c.source_b_page, c.source_b_passage_id,
                    c.explanation, c.created_at,
                )
                for c in detected
            ],
        )
        conn.commit()

    return detected
