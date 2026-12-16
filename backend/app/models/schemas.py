from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class DocumentOut(BaseModel):
    id: str
    filename: str
    file_size: int
    page_count: int
    ocr_pages: int
    table_count: int
    passage_count: int
    status: str
    processing_time_ms: float
    error_message: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: str


class DocumentDetailOut(DocumentOut):
    sample_pages: List[Dict[str, Any]] = Field(default_factory=list)


class ProcessDocumentsRequest(BaseModel):
    document_ids: Optional[List[str]] = None
    reprocess: bool = False


class PassageMatch(BaseModel):
    passage_id: str
    document_id: str
    document_name: str
    page_number: int
    text: str
    bm25_score: float
    semantic_score: float
    combined_score: float
    has_table: bool = False
    ocr_sourced: bool = False
    has_exception: bool = False


class CitationRef(BaseModel):
    citation_id: str
    passage_id: str
    document_id: str
    document_name: str
    page_number: int
    snippet: str
    score: float


class AskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)
    document_ids: Optional[List[str]] = None
    top_k: int = Field(default=8, ge=1, le=25)
    alpha: Optional[float] = Field(default=None, ge=0.0, le=1.0)


class AskResponse(BaseModel):
    id: str
    question: str
    answer: str
    mode: str
    confidence: float
    citation_coverage: float
    insufficient_evidence: bool
    retrieval_time_ms: float
    total_time_ms: float
    citations: List[CitationRef]
    retrieved_passages: List[PassageMatch]
    created_at: str


class SummaryGenerateRequest(BaseModel):
    document_ids: Optional[List[str]] = None


class CitedItem(BaseModel):
    text: str
    citations: List[CitationRef] = Field(default_factory=list)


class DocumentSummaryItem(BaseModel):
    document_id: str
    document_name: str
    page_count: int
    summary: str
    key_numbers: List[str] = Field(default_factory=list)
    exceptions: List[str] = Field(default_factory=list)
    citations: List[CitationRef] = Field(default_factory=list)


class SummaryResponse(BaseModel):
    id: str
    scope: str
    mode: str
    generation_time_ms: float
    executive_summary: List[CitedItem]
    important_facts: List[CitedItem]
    numbers_and_statistics: List[CitedItem]
    dates_and_timelines: List[CitedItem]
    key_findings: List[CitedItem]
    exceptions_and_conditions: List[CitedItem]
    important_entities: List[str]
    document_summaries: List[DocumentSummaryItem]
    created_at: str


class ConflictOut(BaseModel):
    id: str
    conflict_type: str
    severity: str
    confidence: float
    topic: str
    claim_a: str
    source_a_doc_id: str
    source_a_doc_name: str
    source_a_page: int
    source_a_passage_id: str
    claim_b: str
    source_b_doc_id: str
    source_b_doc_name: str
    source_b_page: int
    source_b_passage_id: str
    explanation: str
    created_at: str


class ConflictDetectRequest(BaseModel):
    document_ids: Optional[List[str]] = None


class BenchmarkRequest(BaseModel):
    queries: Optional[List[str]] = None


class SystemSettingsUpdate(BaseModel):
    hybrid_alpha: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    chunk_size: Optional[int] = Field(default=None, ge=200, le=2000)
    enable_ocr: Optional[bool] = None
