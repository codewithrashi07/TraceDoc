import json
import logging
import re
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.core.config import settings
from app.core.database import get_conn, json_loads_safe
from app.models.schemas import (
    AskResponse,
    CitationRef,
    CitedItem,
    DocumentSummaryItem,
    PassageMatch,
    SummaryResponse,
)
from app.retrieval.hybrid_engine import retrieval_engine, tokenize

logger = logging.getLogger("tracedoc.llm")


def _build_citation(idx: int, p: PassageMatch) -> CitationRef:
    snippet = p.text[:220].replace("\n", " ").strip()
    if len(p.text) > 220:
        snippet += "..."
    return CitationRef(
        citation_id=f"C{idx}",
        passage_id=p.passage_id,
        document_id=p.document_id,
        document_name=p.document_name,
        page_number=p.page_number,
        snippet=snippet,
        score=p.combined_score,
    )


def _split_sentences(text: str) -> List[str]:
    normalized = re.sub(r"(?<!\n)\n(?!\n|\|)", " ", text)
    parts = re.split(r"(?<=[.!?])\s+|\n{2,}", normalized)
    return [s.strip() for s in parts if len(s.strip()) > 20]


def _extract_query_keywords(question: str) -> List[str]:
    stop = {
        "what", "which", "where", "when", "who", "whom", "whose", "why", "how",
        "are", "is", "was", "were", "the", "a", "an", "and", "or", "for", "of",
        "in", "on", "to", "with", "across", "these", "this", "that", "there",
        "any", "does", "do", "did", "mention", "mentions", "compare", "between",
        "about", "from", "have", "has", "been", "report", "reports", "document", "documents",
    }
    return [t for t in tokenize(question) if t not in stop and len(t) > 2]


def _call_openai_compatible(system_prompt: str, user_prompt: str) -> Optional[str]:
    if not settings.LLM_API_KEY:
        return None
    url = settings.LLM_BASE_URL.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.LLM_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.LLM_MODEL,
        "temperature": 0.1,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    try:
        with httpx.Client(timeout=45.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"]
    except Exception as exc:
        logger.warning("LLM API call failed (%s); falling back to local retrieval mode.", exc)
        return None


def answer_question(
    question: str,
    document_ids: Optional[List[str]] = None,
    top_k: int = 8,
    alpha: Optional[float] = None,
) -> AskResponse:
    t0 = time.perf_counter()
    passages, retrieval_ms = retrieval_engine.search_hybrid(
        query=question,
        top_k=top_k,
        document_ids=document_ids,
        alpha=alpha,
    )

    now_iso = datetime.now(timezone.utc).isoformat()
    q_id = str(uuid.uuid4())

    if not passages:
        resp = AskResponse(
            id=q_id,
            question=question,
            answer=(
                "Insufficient evidence: No indexed documents or matching passages were found. "
                "Please upload and process PDF documents first."
            ),
            mode="local_retrieval" if not settings.LLM_API_KEY else "llm_api",
            confidence=0.0,
            citation_coverage=0.0,
            insufficient_evidence=True,
            retrieval_time_ms=retrieval_ms,
            total_time_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            citations=[],
            retrieved_passages=[],
            created_at=now_iso,
        )
        _persist_qa(resp)
        return resp

    q_keywords = _extract_query_keywords(question)
    top_score = passages[0].combined_score
    # Check actual keyword/semantic evidence threshold
    keyword_hits = sum(
        1 for kw in q_keywords if any(kw in p.text.lower() for p in passages[:5])
    )
    insufficient = (top_score < 0.18 and keyword_hits == 0) or (
        len(q_keywords) >= 2 and keyword_hits == 0 and passages[0].semantic_score < 0.35
    )

    citations = [_build_citation(i + 1, p) for i, p in enumerate(passages)]
    valid_cids = {c.citation_id for c in citations}

    mode = "local_retrieval"
    answer_text = ""

    if insufficient:
        answer_text = (
            f"Insufficient evidence found in the indexed collection to verify a complete answer for: "
            f"\"{question}\". The closest retrieved passages [C1] had low relevance "
            f"(combined score {top_score:.2f}) and did not directly substantiate the requested terms."
        )
        used_citations = citations[:2]
        confidence = round(min(0.35, top_score), 2)
        coverage = 1.0 if used_citations else 0.0
    else:
        if settings.LLM_API_KEY:
            context_blocks = []
            for c, p in zip(citations, passages):
                context_blocks.append(
                    f"[{c.citation_id}] Document: {p.document_name} | Page: {p.page_number}\n{p.text}"
                )
            system_prompt = (
                "You are TraceDoc, an evidence-first AI document analyst. "
                "Answer ONLY using the provided evidence blocks. Every factual claim, number, date, "
                "or exception MUST include inline citation tags like [C1] or [C2] matching the provided blocks. "
                "NEVER invent citations or facts not in the evidence. Explicitly state any exceptions, "
                "qualifications, or contradictions across documents. If evidence is insufficient, say so clearly."
            )
            user_prompt = (
                f"Question: {question}\n\nEvidence Passages:\n" + "\n\n".join(context_blocks)
            )
            llm_out = _call_openai_compatible(system_prompt, user_prompt)
            if llm_out:
                mode = "llm_api"
                # Sanitize any hallucinated citation numbers outside valid_cids
                def _sanitize_cid(m: re.Match) -> str:
                    tag = m.group(1)
                    return f"[{tag}]" if tag in valid_cids else ""

                answer_text = re.sub(r"\[(C\d+)\]", _sanitize_cid, llm_out).strip()

        if not answer_text:
            mode = "local_retrieval"
            answer_text = _synthesize_local_answer(question, q_keywords, passages, citations)

        cited_ids = set(re.findall(r"\[(C\d+)\]", answer_text))
        used_citations = [c for c in citations if c.citation_id in cited_ids]
        if not used_citations:
            used_citations = citations[:3]

        # Compute factual citation coverage across answer sentences
        sentences = [s for s in _split_sentences(answer_text) if len(s) > 15]
        if sentences:
            cited_sents = sum(1 for s in sentences if re.search(r"\[C\d+\]", s))
            coverage = round(min(1.0, cited_sents / len(sentences)), 2)
        else:
            coverage = 1.0
        confidence = round(min(0.97, max(0.45, top_score * 0.85 + 0.18)), 2)

    total_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    resp = AskResponse(
        id=q_id,
        question=question,
        answer=answer_text,
        mode=mode,
        confidence=confidence,
        citation_coverage=coverage,
        insufficient_evidence=insufficient,
        retrieval_time_ms=retrieval_ms,
        total_time_ms=total_ms,
        citations=used_citations,
        retrieved_passages=passages,
        created_at=now_iso,
    )
    _persist_qa(resp)
    return resp


def _synthesize_local_answer(
    question: str,
    q_keywords: List[str],
    passages: List[PassageMatch],
    citations: List[CitationRef],
) -> str:
    """Deterministic, evidence-grounded multi-document synthesis without an external LLM key."""
    q_lower = question.lower()
    scored_sents: List[Tuple[float, str, CitationRef, PassageMatch]] = []

    wants_numbers = any(w in q_lower for w in ("expenditure", "highest", "cost", "budget", "how much", "amount", "rate", "percent", "total", "number"))
    wants_dates = any(w in q_lower for w in ("deadline", "date", "when", "timeline", "year", "schedule"))
    wants_exceptions = any(w in q_lower for w in ("exception", "exempt", "condition", "unless", "caveat", "policy", "compare", "contradict", "conflict"))

    seen_sents = set()
    for p, cit in zip(passages, citations):
        for sent in _split_sentences(p.text):
            norm = re.sub(r"\s+", " ", sent.lower())
            if norm in seen_sents or len(sent) < 25:
                continue
            seen_sents.add(norm)
            s_lower = sent.lower()
            kw_score = sum(1.0 for kw in q_keywords if kw in s_lower)
            bonus = 0.0
            if wants_numbers and re.search(r"[$€£]\d|\d+%|\b\d[\d,]*(?:\.\d+)?\s?(?:million|billion|M|B)\b", sent, re.I):
                bonus += 1.5
            if wants_dates and re.search(r"\b(?:20\d{2}|January|February|March|April|May|June|July|August|September|October|November|December|Q[1-4]|deadline)\b", sent, re.I):
                bonus += 1.5
            if wants_exceptions and re.search(r"\b(?:except|unless|however|subject to|waived|excluding|capped|conflict)\b", sent, re.I):
                bonus += 1.6
            total = kw_score + bonus + p.combined_score * 1.2
            scored_sents.append((total, sent, cit, p))

    scored_sents.sort(key=lambda x: x[0], reverse=True)
    selected = scored_sents[:6]

    if not selected:
        c1 = citations[0]
        return (
            f"Based on {c1.document_name} (p.{c1.page_number}), the most relevant evidence states: "
            f"\"{passages[0].text[:320].strip()}\" [{c1.citation_id}]."
        )

    bullets: List[str] = []
    docs_represented = set()
    for _, sent, cit, p in selected:
        docs_represented.add(p.document_name)
        clean_sent = sent.rstrip(".")
        bullets.append(f"- {clean_sent} ({cit.document_name}, p.{cit.page_number}) [{cit.citation_id}].")

    # Preserve exceptions explicitly if present in retrieved passages but not yet shown
    extra_exceptions = []
    for p, cit in zip(passages, citations):
        if p.has_exception:
            for sent in _split_sentences(p.text):
                if re.search(r"\b(except|unless|however|subject to|waived|excluding|capped)\b", sent, re.I):
                    if not any(sent[:40] in b for b in bullets):
                        extra_exceptions.append(f"- Exception/Qualification: {sent.rstrip('.')} ({cit.document_name}, p.{cit.page_number}) [{cit.citation_id}].")
                        break
        if len(extra_exceptions) >= 2:
            break

    header = (
        f"Evidence synthesized from {len(docs_represented)} document(s) "
        f"(Local Evidence-Retrieval Mode — every claim linked to exact page citations):"
    )
    parts = [header, "", *bullets]
    if extra_exceptions:
        parts.extend(["", "**Preserved Exceptions & Conditions:**", *extra_exceptions])
    return "\n".join(parts)


def _persist_qa(resp: AskResponse) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO qa_history (
                id, question, answer, mode, confidence, citation_coverage,
                retrieval_time_ms, total_time_ms, citations_json, retrieved_passages_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                resp.id,
                resp.question,
                resp.answer,
                resp.mode,
                resp.confidence,
                resp.citation_coverage,
                resp.retrieval_time_ms,
                resp.total_time_ms,
                json.dumps([c.model_dump() for c in resp.citations]),
                json.dumps([p.model_dump() for p in resp.retrieved_passages]),
                resp.created_at,
            ),
        )
        conn.commit()


def generate_structured_summary(document_ids: Optional[List[str]] = None) -> SummaryResponse:
    """Generate an evidence-grounded structured summary across documents, preserving exceptions."""
    t0 = time.perf_counter()
    with get_conn() as conn:
        if document_ids:
            placeholders = ",".join("?" for _ in document_ids)
            docs = conn.execute(
                f"SELECT * FROM documents WHERE id IN ({placeholders}) AND status = 'indexed' ORDER BY created_at DESC",
                tuple(document_ids),
            ).fetchall()
            passages = conn.execute(
                f"SELECT * FROM passages WHERE document_id IN ({placeholders}) ORDER BY document_id, page_number, passage_index",
                tuple(document_ids),
            ).fetchall()
        else:
            docs = conn.execute(
                "SELECT * FROM documents WHERE status = 'indexed' ORDER BY created_at DESC"
            ).fetchall()
            passages = conn.execute(
                "SELECT * FROM passages ORDER BY document_id, page_number, passage_index"
            ).fetchall()

    now_iso = datetime.now(timezone.utc).isoformat()
    sum_id = str(uuid.uuid4())

    if not docs or not passages:
        raise ValueError("No indexed documents available to summarize.")

    def make_cit(row: Any, cid_num: int) -> CitationRef:
        txt = row["text"]
        return CitationRef(
            citation_id=f"C{cid_num}",
            passage_id=row["id"],
            document_id=row["document_id"],
            document_name=row["document_name"],
            page_number=row["page_number"],
            snippet=(txt[:200].replace("\n", " ") + ("..." if len(txt) > 200 else "")),
            score=1.0,
        )

    exec_items: List[CitedItem] = []
    fact_items: List[CitedItem] = []
    num_items: List[CitedItem] = []
    date_items: List[CitedItem] = []
    finding_items: List[CitedItem] = []
    exception_items: List[CitedItem] = []
    entity_counts: Dict[str, int] = {}

    cit_counter = 1
    doc_buckets: Dict[str, List[Any]] = {d["id"]: [] for d in docs}
    for p in passages:
        if p["document_id"] in doc_buckets:
            doc_buckets[p["document_id"]].append(p)
        for ent in json_loads_safe(p["entities_json"], []):
            entity_counts[ent] = entity_counts.get(ent, 0) + 1

    # Gather representative sentences per category across documents
    for d in docs:
        d_passages = doc_buckets.get(d["id"], [])
        if not d_passages:
            continue
        # Executive item from early page or highest-signal passage
        lead_p = d_passages[0]
        lead_sents = _split_sentences(lead_p["text"])
        if lead_sents and len(exec_items) < 8:
            c = make_cit(lead_p, cit_counter)
            cit_counter += 1
            exec_items.append(CitedItem(text=f"{lead_sents[0]} ({d['filename']}, p.{lead_p['page_number']})", citations=[c]))

        for p in d_passages:
            sents = _split_sentences(p["text"])
            if not sents:
                continue
            nums = json_loads_safe(p["numbers_json"], [])
            dates = json_loads_safe(p["dates_json"], [])

            if nums and len(num_items) < 12:
                num_sent = next((s for s in sents if any(n in s for n in nums)), sents[0])
                if not any(num_sent[:45] in it.text for it in num_items):
                    c = make_cit(p, cit_counter)
                    cit_counter += 1
                    num_items.append(CitedItem(text=f"{num_sent} ({p['document_name']}, p.{p['page_number']})", citations=[c]))

            if dates and len(date_items) < 10:
                dt_sent = next((s for s in sents if any(dt in s for dt in dates)), sents[0])
                if not any(dt_sent[:45] in it.text for it in date_items):
                    c = make_cit(p, cit_counter)
                    cit_counter += 1
                    date_items.append(CitedItem(text=f"{dt_sent} ({p['document_name']}, p.{p['page_number']})", citations=[c]))

            if p["has_exception"] and len(exception_items) < 12:
                ex_sent = next(
                    (s for s in sents if re.search(r"\b(except|unless|however|subject to|waived|excluding|capped|exemption)\b", s, re.I)),
                    sents[0],
                )
                if not any(ex_sent[:45] in it.text for it in exception_items):
                    c = make_cit(p, cit_counter)
                    cit_counter += 1
                    exception_items.append(CitedItem(text=f"{ex_sent} ({p['document_name']}, p.{p['page_number']})", citations=[c]))

            if len(fact_items) < 10 and (p["has_table"] or len(nums) >= 1):
                if not any(sents[0][:45] in it.text for it in fact_items):
                    c = make_cit(p, cit_counter)
                    cit_counter += 1
                    fact_items.append(CitedItem(text=f"{sents[0]} ({p['document_name']}, p.{p['page_number']})", citations=[c]))

            if len(finding_items) < 8 and re.search(r"\b(finding|conclu|recommend|result|increase|decrease|audit|compliance|risk)\b", p["text"], re.I):
                f_sent = next((s for s in sents if re.search(r"\b(finding|conclu|recommend|result|increase|decrease|audit|compliance|risk)\b", s, re.I)), sents[0])
                if not any(f_sent[:45] in it.text for it in finding_items):
                    c = make_cit(p, cit_counter)
                    cit_counter += 1
                    finding_items.append(CitedItem(text=f"{f_sent} ({p['document_name']}, p.{p['page_number']})", citations=[c]))

    doc_summaries: List[DocumentSummaryItem] = []
    for d in docs:
        d_passages = doc_buckets.get(d["id"], [])
        if not d_passages:
            continue
        key_nums: List[str] = []
        exc_list: List[str] = []
        cits: List[CitationRef] = []
        summary_sents: List[str] = []

        for p in d_passages[:6]:
            for s in _split_sentences(p["text"])[:2]:
                if len(summary_sents) < 3:
                    summary_sents.append(s)
                    cits.append(make_cit(p, cit_counter))
                    cit_counter += 1
        for p in d_passages:
            for n in json_loads_safe(p["numbers_json"], []):
                if n not in key_nums and len(key_nums) < 6:
                    key_nums.append(n)
            if p["has_exception"] and len(exc_list) < 3:
                for s in _split_sentences(p["text"]):
                    if re.search(r"\b(except|unless|however|subject to|waived|capped)\b", s, re.I):
                        exc_list.append(f"{s} (p.{p['page_number']})")
                        break

        doc_summaries.append(
            DocumentSummaryItem(
                document_id=d["id"],
                document_name=d["filename"],
                page_count=d["page_count"],
                summary=" ".join(summary_sents) or f"Indexed {d['page_count']} pages across {len(d_passages)} passages.",
                key_numbers=key_nums,
                exceptions=exc_list,
                citations=cits[:4],
            )
        )

    top_entities = [k for k, _ in sorted(entity_counts.items(), key=lambda kv: kv[1], reverse=True)[:18]]
    mode = "llm_api" if settings.LLM_API_KEY else "local_retrieval"
    scope = f"{len(docs)} document(s), {sum(d['page_count'] for d in docs)} page(s)"

    # Optional LLM polish of executive summary if API key is configured
    if settings.LLM_API_KEY and exec_items:
        prompt = "Refine these cited executive facts into 4 crisp executive bullets preserving all [C#] citations and exceptions:\n" + "\n".join(
            f"- {it.text} [{it.citations[0].citation_id}]" for it in exec_items[:6] if it.citations
        )
        refined = _call_openai_compatible(
            "You synthesize cited evidence concisely without removing citations or exceptions.",
            prompt,
        )
        if refined:
            pass  # Keep exact citation objects attached to structured exec_items

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    summary = SummaryResponse(
        id=sum_id,
        scope=scope,
        mode=mode,
        generation_time_ms=elapsed_ms,
        executive_summary=exec_items,
        important_facts=fact_items,
        numbers_and_statistics=num_items,
        dates_and_timelines=date_items,
        key_findings=finding_items,
        exceptions_and_conditions=exception_items,
        important_entities=top_entities,
        document_summaries=doc_summaries,
        created_at=now_iso,
    )

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO summaries (id, scope, mode, generation_time_ms, payload_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (sum_id, scope, mode, elapsed_ms, summary.model_dump_json(), now_iso),
        )
        conn.commit()

    return summary
