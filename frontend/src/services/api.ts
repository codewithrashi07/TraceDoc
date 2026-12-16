import type {
  AskResponse,
  BenchmarkData,
  ConflictItem,
  DashboardStats,
  DocumentItem,
  SourceDetail,
  SummaryResponse,
  SystemSettings,
} from '../types';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, init);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || JSON.stringify(body);
    } catch {
      detail = (await res.text()) || detail;
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string; mode: string; documents_count: number }>('/api/health'),
  getStats: () => request<DashboardStats>('/api/dashboard/stats'),
  listDocuments: () => request<DocumentItem[]>('/api/documents'),

  uploadDocuments: async (files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    return request<{ uploaded: DocumentItem[]; rejected: Array<{ filename: string; reason: string }> }>(
      '/api/documents/upload',
      { method: 'POST', body: form }
    );
  },

  processDocuments: (documentIds?: string[], reprocess = false) =>
    request<{ processed: number; results: any[]; index_stats: any }>('/api/documents/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_ids: documentIds ?? null, reprocess }),
    }),

  deleteDocument: (id: string) =>
    request<{ deleted: boolean }>(`/api/documents/${id}`, { method: 'DELETE' }),

  loadDemoDataset: () =>
    request<{ loaded_documents: number; index_stats: any; conflicts_detected: number }>('/api/demo/load', {
      method: 'POST',
    }),

  getDocumentPage: (docId: string, pageNumber: number) =>
    request<{
      document_id: string;
      document_name: string;
      total_pages: number;
      page_number: number;
      text: string;
      is_scanned: boolean;
      ocr_applied: boolean;
      tables: Array<{ table_index: number; headers: string[]; rows: string[][]; markdown: string }>;
      passages: Array<{ id: string; text: string; has_exception: boolean }>;
      render_url: string;
    }>(`/api/documents/${docId}/page/${pageNumber}`),

  getSource: (sourceId: string) => request<SourceDetail>(`/api/sources/${sourceId}`),

  ask: (question: string, documentIds?: string[], topK = 8, alpha?: number) =>
    request<AskResponse>('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        document_ids: documentIds?.length ? documentIds : null,
        top_k: topK,
        alpha: alpha ?? null,
      }),
    }),

  getAskHistory: () => request<AskResponse[]>('/api/ask/history'),

  compareSearch: (query: string) =>
    request<{ query: string; bm25: any; semantic: any; hybrid: any }>(
      `/api/search/compare?query=${encodeURIComponent(query)}`
    ),

  generateSummary: (documentIds?: string[]) =>
    request<SummaryResponse>('/api/summary/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_ids: documentIds?.length ? documentIds : null }),
    }),

  getLatestSummary: () => request<{ summary: SummaryResponse | null }>('/api/summary/latest'),

  detectConflicts: (documentIds?: string[]) =>
    request<ConflictItem[]>('/api/conflicts/detect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_ids: documentIds?.length ? documentIds : null }),
    }),

  getConflicts: () => request<ConflictItem[]>('/api/conflicts'),

  runBenchmark: (queries?: string[]) =>
    request<BenchmarkData>('/api/benchmark/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ queries: queries ?? null }),
    }),

  getLatestBenchmark: () => request<{ benchmark: BenchmarkData | null }>('/api/benchmark/latest'),

  getSettings: () => request<SystemSettings>('/api/settings'),

  updateSettings: (payload: { hybrid_alpha?: number; chunk_size?: number; enable_ocr?: boolean }) =>
    request<SystemSettings>('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  pageImageUrl: (docId: string, pageNumber: number) =>
    `${API_BASE_URL}/api/documents/${docId}/page/${pageNumber}/image`,
};
