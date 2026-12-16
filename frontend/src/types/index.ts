export type NavTab =
  | 'overview'
  | 'documents'
  | 'upload'
  | 'summary'
  | 'ask'
  | 'evidence'
  | 'conflicts'
  | 'benchmarks'
  | 'settings';

export interface DocumentItem {
  id: string;
  filename: string;
  file_size: number;
  page_count: number;
  ocr_pages: number;
  table_count: number;
  passage_count: number;
  status: string;
  processing_time_ms: number;
  error_message?: string | null;
  metadata: Record<string, any>;
  created_at: string;
}

export interface CitationRef {
  citation_id: string;
  passage_id: string;
  document_id: string;
  document_name: string;
  page_number: number;
  snippet: string;
  score: number;
}

export interface PassageMatch {
  passage_id: string;
  document_id: string;
  document_name: string;
  page_number: number;
  text: string;
  bm25_score: number;
  semantic_score: number;
  combined_score: number;
  has_table: boolean;
  ocr_sourced: boolean;
  has_exception: boolean;
}

export interface AskResponse {
  id: string;
  question: string;
  answer: string;
  mode: string;
  confidence: number;
  citation_coverage: number;
  insufficient_evidence: boolean;
  retrieval_time_ms: number;
  total_time_ms: number;
  citations: CitationRef[];
  retrieved_passages: PassageMatch[];
  created_at: string;
}

export interface CitedItem {
  text: string;
  citations: CitationRef[];
}

export interface DocumentSummaryItem {
  document_id: string;
  document_name: string;
  page_count: number;
  summary: string;
  key_numbers: string[];
  exceptions: string[];
  citations: CitationRef[];
}

export interface SummaryResponse {
  id: string;
  scope: string;
  mode: string;
  generation_time_ms: number;
  executive_summary: CitedItem[];
  important_facts: CitedItem[];
  numbers_and_statistics: CitedItem[];
  dates_and_timelines: CitedItem[];
  key_findings: CitedItem[];
  exceptions_and_conditions: CitedItem[];
  important_entities: string[];
  document_summaries: DocumentSummaryItem[];
  created_at: string;
}

export interface ConflictItem {
  id: string;
  conflict_type: string;
  severity: string;
  confidence: number;
  topic: string;
  claim_a: string;
  source_a_doc_id: string;
  source_a_doc_name: string;
  source_a_page: number;
  source_a_passage_id: string;
  claim_b: string;
  source_b_doc_id: string;
  source_b_doc_name: string;
  source_b_page: number;
  source_b_passage_id: string;
  explanation: string;
  created_at: string;
}

export interface DashboardStats {
  total_documents: number;
  indexed_documents: number;
  total_pages: number;
  total_passages: number;
  total_ocr_pages: number;
  total_tables: number;
  total_processing_ms: number;
  questions_answered: number;
  avg_retrieval_ms: number;
  avg_response_ms: number;
  citation_coverage_pct: number;
  conflict_count: number;
  ai_mode: string;
  recent_documents: Array<{
    id: string;
    filename: string;
    page_count: number;
    passage_count: number;
    table_count: number;
    ocr_pages: number;
    status: string;
    processing_time_ms: number;
  }>;
}

export interface SourceDetail {
  passage_id: string;
  document_id: string;
  document_name: string;
  page_number: number;
  total_pages: number;
  highlighted_text: string;
  page_text: string;
  is_scanned: boolean;
  ocr_applied: boolean;
  tables: Array<{
    table_index: number;
    headers: string[];
    rows: string[][];
    markdown: string;
  }>;
  entities: string[];
  numbers: string[];
  dates: string[];
  has_exception: boolean;
  render_url: string;
}

export interface EvidenceTarget {
  passageId?: string;
  documentId: string;
  documentName?: string;
  pageNumber: number;
  highlightText?: string;
}

export interface BenchmarkData {
  id: string;
  dataset_documents: number;
  dataset_pages: number;
  dataset_passages: number;
  conflicts_detected: number;
  comparison: Array<{
    system: string;
    avg_latency_ms: number;
    keyword_recall_pct: number;
    citation_coverage_pct: number;
    exception_preservation_pct: number;
    conflict_detection_enabled: boolean;
  }>;
  retrieval_breakdown: {
    bm25_avg_ms: number;
    semantic_avg_ms: number;
    hybrid_avg_ms: number;
  };
  queries: Array<{
    query: string;
    basic_latency_ms: number;
    tracedoc_latency_ms: number;
    bm25_latency_ms: number;
    semantic_latency_ms: number;
    basic_keyword_recall: number;
    tracedoc_keyword_recall: number;
    tracedoc_top_score: number;
    citations_found: number;
    top_source: string;
  }>;
  created_at: string;
}

export interface SystemSettings {
  app_name: string;
  ai_mode: string;
  llm_provider: string;
  llm_model: string;
  embedding_model: string;
  hybrid_alpha: number;
  chunk_size: number;
  chunk_overlap: number;
  enable_ocr: boolean;
  max_file_size_mb: number;
}
