import React, { useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  MessageSquareText,
  ScanText,
  Search,
  Send,
  ShieldCheck,
  Table2,
} from 'lucide-react';
import { api } from '../services/api';
import type { AskResponse, CitationRef, EvidenceTarget } from '../types';

interface AskViewProps {
  history: AskResponse[];
  onNewAnswer: (ans: AskResponse) => void;
  onOpenEvidence: (target: EvidenceTarget) => void;
  hasDocuments: boolean;
}

const SAMPLE_QUESTIONS = [
  'Which document mentions the highest expenditure and what is the amount?',
  'Compare the compliance policies and deadlines between v1 and v2 Amendment.',
  'What exceptions or waivers apply to small entities or emergency restorations?',
  'What did the scanned field inspection addendum find?',
  'Are there any contradictions across the uploaded documents?',
];

export const AskView: React.FC<AskViewProps> = ({
  history,
  onNewAnswer,
  onOpenEvidence,
  hasDocuments,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedResponse, setSelectedResponse] = useState<AskResponse | null>(history[0] || null);

  const active = selectedResponse || history[0] || null;

  const handleAsk = async (qText?: string) => {
    const query = (qText ?? question).trim();
    if (!query || loading) return;
    setLoading(true);
    setError(null);
    if (!qText) setQuestion('');

    try {
      const res = await api.ask(query);
      onNewAnswer(res);
      setSelectedResponse(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to answer question');
    } finally {
      setLoading(false);
    }
  };

  const renderAnswerWithInlineCitations = (text: string, citations: CitationRef[]) => {
    const citMap = new Map(citations.map((c) => [c.citation_id, c]));
    const parts = text.split(/(\[C\d+\])/g);
    return (
      <div className="whitespace-pre-line text-sm leading-relaxed text-slate-200">
        {parts.map((part, idx) => {
          const match = part.match(/^\[(C\d+)\]$/);
          if (match) {
            const cit = citMap.get(match[1]);
            if (cit) {
              return (
                <button
                  key={idx}
                  onClick={() =>
                    onOpenEvidence({
                      passageId: cit.passage_id,
                      documentId: cit.document_id,
                      documentName: cit.document_name,
                      pageNumber: cit.page_number,
                      highlightText: cit.snippet,
                    })
                  }
                  className="mx-1 inline-flex items-center gap-1 rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-xs font-semibold text-blue-300 hover:bg-blue-500/35 transition cursor-pointer"
                  title={`${cit.document_name} (p.${cit.page_number})`}
                >
                  {match[1]}
                </button>
              );
            }
          }
          return <span key={idx}>{part}</span>;
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Ask TraceDoc — Grounded Multi-Document Q&amp;A</h1>
        <p className="text-sm text-slate-400">
          Every answer fuses BM25 keyword + FAISS semantic retrieval and links directly to source documents and pages.
        </p>
      </div>

      {/* Prompt Input */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="flex gap-3"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                hasDocuments
                  ? 'Ask across all indexed PDFs (numbers, deadlines, exceptions, contradictions)...'
                  : 'Upload documents or load the 1,024-page demo first...'
              }
              className="w-full rounded-xl border border-white/15 bg-slate-950/70 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-3 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Ask
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((sq) => (
            <button
              key={sq}
              onClick={() => handleAsk(sq)}
              disabled={loading}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300 hover:border-blue-500/40 hover:text-white transition cursor-pointer"
            >
              {sq}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!active ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <MessageSquareText className="mx-auto h-10 w-10 text-blue-400" />
          <h3 className="mt-3 text-base font-semibold text-white">Ask Your First Evidence-Backed Question</h3>
          <p className="mt-1 text-xs text-slate-400">
            Click one of the sample questions above or type your own query.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Answer & Citations */}
          <div className="space-y-4 lg:col-span-7">
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="text-xs font-semibold text-blue-300">{active.question}</div>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                    {Math.round(active.citation_coverage * 100)}% cited
                  </span>
                  <span className="rounded bg-blue-500/15 px-2 py-0.5 text-blue-300">
                    {active.retrieval_time_ms} ms retrieval
                  </span>
                  <span className="rounded bg-white/5 px-2 py-0.5 text-slate-400">{active.mode}</span>
                </div>
              </div>

              {active.insufficient_evidence && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>Insufficient verified evidence found in the corpus for full confirmation.</span>
                </div>
              )}

              {renderAnswerWithInlineCitations(active.answer, active.citations)}

              {/* Clickable Source Pills */}
              {active.citations.length > 0 && (
                <div className="border-t border-white/10 pt-4">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Verified Source Citations (Click to inspect exact page)
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {active.citations.map((c) => (
                      <button
                        key={c.citation_id}
                        onClick={() =>
                          onOpenEvidence({
                            passageId: c.passage_id,
                            documentId: c.document_id,
                            documentName: c.document_name,
                            pageNumber: c.page_number,
                            highlightText: c.snippet,
                          })
                        }
                        className="flex items-start justify-between gap-2 rounded-xl border border-blue-500/25 bg-blue-950/20 p-3 text-left hover:border-blue-400 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-blue-300">[{c.citation_id}]</span>
                            <span className="truncate text-xs font-medium text-white">{c.document_name}</span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400 line-clamp-2">{c.snippet}</div>
                        </div>
                        <span className="flex items-center gap-1 rounded bg-blue-500/20 px-2 py-0.5 font-mono text-[11px] text-blue-200 shrink-0">
                          p.{c.page_number}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* History Selector */}
            {history.length > 1 && (
              <div className="glass-panel rounded-2xl p-4">
                <div className="mb-2 text-xs font-semibold text-slate-400">Recent Questions</div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {history.slice(0, 8).map((h) => (
                    <button
                      key={h.id}
                      onClick={() => setSelectedResponse(h)}
                      className={`w-full rounded-lg px-3 py-2 text-left text-xs transition cursor-pointer ${
                        active.id === h.id
                          ? 'bg-blue-600/20 text-white border border-blue-500/30'
                          : 'bg-slate-950/50 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="truncate">{h.question}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Hybrid Search Breakdown */}
          <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
            <h3 className="text-sm font-semibold text-white mb-1">Hybrid Retrieval Ranking Breakdown</h3>
            <p className="text-xs text-slate-400 mb-4">
              Shows independent BM25 keyword score, FAISS semantic score, and combined reranked evidence.
            </p>
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {active.retrieved_passages.map((p, idx) => (
                <div
                  key={p.passage_id}
                  onClick={() =>
                    onOpenEvidence({
                      passageId: p.passage_id,
                      documentId: p.document_id,
                      documentName: p.document_name,
                      pageNumber: p.page_number,
                      highlightText: p.text.slice(0, 140),
                    })
                  }
                  className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 hover:border-blue-500/40 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200 truncate">
                      #{idx + 1} • {p.document_name}
                    </span>
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-blue-300 shrink-0">
                      p.{p.page_number}
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
                    <div className="rounded bg-slate-900 p-1.5">
                      <div className="text-[10px] text-slate-500">BM25</div>
                      <div className="text-sky-300">{(p.bm25_score * 100).toFixed(0)}%</div>
                    </div>
                    <div className="rounded bg-slate-900 p-1.5">
                      <div className="text-[10px] text-slate-500">Semantic</div>
                      <div className="text-violet-300">{(p.semantic_score * 100).toFixed(0)}%</div>
                    </div>
                    <div className="rounded bg-slate-900 p-1.5">
                      <div className="text-[10px] text-slate-500">Hybrid</div>
                      <div className="text-emerald-300 font-bold">{(p.combined_score * 100).toFixed(0)}%</div>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {p.has_exception && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                        Exception Clause
                      </span>
                    )}
                    {p.has_table && (
                      <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                        <Table2 className="h-2.5 w-2.5" /> Table
                      </span>
                    )}
                    {p.ocr_sourced && (
                      <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-300">
                        <ScanText className="h-2.5 w-2.5" /> OCR
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-xs text-slate-400 line-clamp-3">{p.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
