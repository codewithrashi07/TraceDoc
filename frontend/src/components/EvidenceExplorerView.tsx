import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileSearch,
  Loader2,
  ScanText,
  Table2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../services/api';
import type { DocumentItem, EvidenceTarget } from '../types';

interface EvidenceExplorerViewProps {
  target: EvidenceTarget | null;
  documents: DocumentItem[];
}

export const EvidenceExplorerView: React.FC<EvidenceExplorerViewProps> = ({
  target,
  documents,
}) => {
  const [docId, setDocId] = useState<string>(target?.documentId || documents[0]?.id || '');
  const [pageNum, setPageNum] = useState<number>(target?.pageNumber || 1);
  const [pageData, setPageData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (target?.documentId) {
      setDocId(target.documentId);
      setPageNum(target.pageNumber || 1);
    } else if (!docId && documents.length > 0) {
      setDocId(documents[0].id);
      setPageNum(1);
    }
  }, [target, documents]);

  useEffect(() => {
    if (!docId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getDocumentPage(docId, pageNum)
      .then((res) => {
        if (!cancelled) setPageData(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Failed to load page evidence');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [docId, pageNum]);

  const highlightText = target?.highlightText?.replace(/\.\.\.$/, '').trim() || '';

  const renderHighlightedPageText = (text: string) => {
    if (!highlightText || highlightText.length < 12) {
      return <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-300">{text}</pre>;
    }
    const probe = highlightText.slice(0, 55);
    const idx = text.toLowerCase().indexOf(probe.toLowerCase());
    if (idx === -1) {
      return <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-300">{text}</pre>;
    }
    const matchEnd = Math.min(text.length, idx + highlightText.length);
    return (
      <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-300">
        {text.slice(0, idx)}
        <mark className="rounded bg-blue-500/35 px-1 py-0.5 text-white ring-1 ring-blue-400/50">
          {text.slice(idx, matchEnd)}
        </mark>
        {text.slice(matchEnd)}
      </pre>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Evidence Explorer</h1>
          <p className="text-sm text-slate-400">
            Inspect original rendered PDF pages, extracted tables, OCR flags, and highlighted source passages.
          </p>
        </div>

        {documents.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={docId}
              onChange={(e) => {
                setDocId(e.target.value);
                setPageNum(1);
              }}
              className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename} ({d.page_count}p)
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950 px-2 py-1">
              <button
                onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                disabled={pageNum <= 1}
                className="p-1 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 font-mono text-xs text-slate-200">
                Page {pageNum} / {pageData?.total_pages || '—'}
              </span>
              <button
                onClick={() => setPageNum((p) => Math.min(pageData?.total_pages || p + 1, p + 1))}
                disabled={pageData && pageNum >= pageData.total_pages}
                className="p-1 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {!docId ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <FileSearch className="mx-auto h-10 w-10 text-blue-400" />
          <h3 className="mt-3 text-base font-semibold text-white">No Document Selected</h3>
          <p className="mt-1 text-xs text-slate-400">
            Click any citation in Ask TraceDoc, AI Summary, or Conflict Detection to inspect its source page.
          </p>
        </div>
      ) : loading ? (
        <div className="glass-panel rounded-2xl p-16 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-400" />
          <p className="mt-3 text-xs text-slate-400">Rendering PDF page & source metadata...</p>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-4 text-xs text-rose-200">{error}</div>
      ) : pageData ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Extracted text, highlighted passage, metadata, tables */}
          <div className="space-y-4 lg:col-span-6">
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <div className="text-xs font-semibold text-blue-300">{pageData.document_name}</div>
                  <div className="text-[11px] text-slate-400">
                    Exact Page {pageData.page_number} of {pageData.total_pages}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {pageData.is_scanned && (
                    <span className="inline-flex items-center gap-1 rounded bg-violet-500/20 px-2 py-0.5 text-[11px] text-violet-300">
                      <ScanText className="h-3 w-3" /> {pageData.ocr_applied ? 'OCR Extracted' : 'Scanned Page'}
                    </span>
                  )}
                  {pageData.tables?.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-2 py-0.5 text-[11px] text-sky-300">
                      <Table2 className="h-3 w-3" /> {pageData.tables.length} Table(s)
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-[420px] overflow-y-auto rounded-xl bg-slate-950/70 p-4 border border-white/5">
                {renderHighlightedPageText(pageData.text || '')}
              </div>
            </div>

            {pageData.tables?.length > 0 && (
              <div className="glass-panel rounded-2xl p-5">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-sky-300">
                  <Table2 className="h-4 w-4" /> Extracted Structured Tables
                </div>
                <div className="space-y-4 overflow-x-auto">
                  {pageData.tables.map((t: any) => (
                    <table key={t.table_index} className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/15 bg-slate-950/70 text-slate-300">
                          {t.headers.map((h: string, i: number) => (
                            <th key={i} className="px-3 py-2 font-semibold">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {t.rows.map((row: string[], rIdx: number) => (
                          <tr key={rIdx} className="hover:bg-white/[0.02]">
                            {row.map((cell: string, cIdx: number) => (
                              <td key={cIdx} className="px-3 py-2 text-slate-300">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Rendered PDF Page Image */}
          <div className="glass-panel rounded-2xl p-5 lg:col-span-6 flex flex-col">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
              <span className="text-xs font-semibold text-slate-200">Original PDF Page Render</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-[11px] text-slate-400">{Math.round(zoom * 100)}%</span>
                <button
                  onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto rounded-xl bg-slate-950 p-4 flex justify-center">
              <img
                src={api.pageImageUrl(docId, pageNum)}
                alt={`Page ${pageNum}`}
                style={{ width: `${zoom * 100}%`, maxWidth: 'none' }}
                className="rounded-lg shadow-2xl border border-white/10 object-contain"
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
