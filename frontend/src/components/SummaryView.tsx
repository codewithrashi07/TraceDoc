import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileText,
  Hash,
  Loader2,
  Sparkles,
  Tag,
} from 'lucide-react';
import { api } from '../services/api';
import type { CitedItem, EvidenceTarget, SummaryResponse } from '../types';

interface SummaryViewProps {
  summary: SummaryResponse | null;
  onSummaryUpdated: (s: SummaryResponse) => void;
  onOpenEvidence: (target: EvidenceTarget) => void;
  hasDocuments: boolean;
}

export const SummaryView: React.FC<SummaryViewProps> = ({
  summary,
  onSummaryUpdated,
  onOpenEvidence,
  hasDocuments,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateSummary();
      onSummaryUpdated(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate summary');
    } finally {
      setLoading(false);
    }
  };

  const renderCitedSection = (
    title: string,
    items: CitedItem[],
    icon: React.ReactNode,
    highlightBorder = 'border-white/10'
  ) => (
    <div className={`glass-panel rounded-2xl p-5 border ${highlightBorder}`}>
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
        {icon}
        <span>{title}</span>
        <span className="ml-auto rounded-full bg-white/5 px-2 py-0.5 font-mono text-[11px] text-slate-400">
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500">No items extracted for this category.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((it, idx) => (
            <li key={idx} className="rounded-xl bg-slate-950/60 p-3 text-xs leading-relaxed text-slate-200">
              <p>{it.text}</p>
              {it.citations.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {it.citations.map((c) => (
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
                      className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-mono text-[11px] text-blue-300 hover:bg-blue-500/20 transition cursor-pointer"
                    >
                      <span>
                        {c.document_name} • p.{c.page_number}
                      </span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Evidence-Grounded AI Summary</h1>
          <p className="text-sm text-slate-400">
            Preserves exact numbers, dates, entities, document-wise briefs, and critical exceptions with clickable citations.
          </p>
        </div>

        <button
          onClick={handleGenerate}
          disabled={loading || !hasDocuments}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {loading ? 'Synthesizing...' : summary ? 'Regenerate Summary' : 'Generate AI Summary'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!summary ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <Sparkles className="mx-auto h-10 w-10 text-violet-400" />
          <h3 className="mt-3 text-base font-semibold text-white">Ready to Synthesize Structured Intelligence</h3>
          <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
            Click &ldquo;Generate AI Summary&rdquo; to extract executive findings, numerical statistics, timelines,
            and preserved exceptions linked to source pages.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1">
              Scope: <strong className="text-slate-200">{summary.scope}</strong>
            </span>
            <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1">
              Mode: <strong className="text-blue-300">{summary.mode}</strong>
            </span>
            <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1 font-mono">
              Generated in {summary.generation_time_ms} ms
            </span>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {renderCitedSection(
              'Executive Summary',
              summary.executive_summary,
              <Sparkles className="h-4 w-4 text-blue-400" />
            )}
            {renderCitedSection(
              'Exceptions & Conditions (Never Dropped)',
              summary.exceptions_and_conditions,
              <AlertTriangle className="h-4 w-4 text-amber-400" />,
              'border-amber-500/30'
            )}
            {renderCitedSection(
              'Numbers & Statistics',
              summary.numbers_and_statistics,
              <Hash className="h-4 w-4 text-sky-400" />
            )}
            {renderCitedSection(
              'Dates & Timelines',
              summary.dates_and_timelines,
              <Calendar className="h-4 w-4 text-violet-400" />
            )}
            {renderCitedSection(
              'Important Facts',
              summary.important_facts,
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            )}
            {renderCitedSection(
              'Key Findings',
              summary.key_findings,
              <FileText className="h-4 w-4 text-pink-400" />
            )}
          </div>

          {/* Entities */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Tag className="h-4 w-4 text-sky-400" />
              Important Entities
            </div>
            <div className="flex flex-wrap gap-2">
              {summary.important_entities.map((ent) => (
                <span
                  key={ent}
                  className="rounded-lg border border-white/10 bg-slate-950/60 px-3 py-1 text-xs text-slate-300"
                >
                  {ent}
                </span>
              ))}
            </div>
          </div>

          {/* Document-Wise Summaries */}
          <div className="glass-panel rounded-2xl p-5">
            <h3 className="mb-4 text-sm font-semibold text-white">Document-Wise Breakdown</h3>
            <div className="grid gap-4 md:grid-cols-2">
              {summary.document_summaries.map((ds) => (
                <div key={ds.document_id} className="rounded-xl border border-white/10 bg-slate-950/60 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-blue-300 truncate">{ds.document_name}</span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">{ds.page_count} pages</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{ds.summary}</p>
                  {ds.key_numbers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {ds.key_numbers.map((n, i) => (
                        <span key={i} className="rounded bg-sky-500/15 px-2 py-0.5 font-mono text-[11px] text-sky-300">
                          {n}
                        </span>
                      ))}
                    </div>
                  )}
                  {ds.exceptions.length > 0 && (
                    <div className="rounded-lg border border-amber-500/20 bg-amber-950/15 p-2 text-[11px] text-amber-200">
                      <strong>Exception:</strong> {ds.exceptions[0]}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
