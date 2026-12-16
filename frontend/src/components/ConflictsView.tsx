import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import type { ConflictItem, EvidenceTarget } from '../types';

interface ConflictsViewProps {
  conflicts: ConflictItem[];
  onConflictsUpdated: (items: ConflictItem[]) => void;
  onOpenEvidence: (target: EvidenceTarget) => void;
  hasDocuments: boolean;
}

export const ConflictsView: React.FC<ConflictsViewProps> = ({
  conflicts,
  onConflictsUpdated,
  onOpenEvidence,
  hasDocuments,
}) => {
  const [scanning, setScanning] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  const [error, setError] = useState<string | null>(null);

  const handleScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const items = await api.detectConflicts();
      onConflictsUpdated(items);
    } catch (err: any) {
      setError(err?.message || 'Conflict scan failed');
    } finally {
      setScanning(false);
    }
  };

  const types = ['all', ...Array.from(new Set(conflicts.map((c) => c.conflict_type)))];
  const visible = filterType === 'all' ? conflicts : conflicts.filter((c) => c.conflict_type === filterType);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Cross-Document Conflict Detection</h1>
          <p className="text-sm text-slate-400">
            Compares numerical claims, compliance deadlines, policy conditions, and stance contradictions across files.
          </p>
        </div>

        <button
          onClick={handleScan}
          disabled={scanning || !hasDocuments}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-amber-600/20 hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
        >
          {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {scanning ? 'Scanning Cross-Document Claims...' : 'Run Conflict Scan'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {types.map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                filterType === t
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'bg-white/5 text-slate-400 border border-white/10 hover:text-white'
              }`}
            >
              {t === 'all' ? `All (${conflicts.length})` : t.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
          <h3 className="mt-3 text-base font-semibold text-white">
            {hasDocuments ? 'No Conflicts Loaded Yet' : 'Upload Documents to Scan'}
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Click &ldquo;Run Conflict Scan&rdquo; to compare numerical caps, dates, and policy conditions across documents.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((c) => (
            <div key={c.id} className="glass-panel rounded-2xl p-5 border border-amber-500/20 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold uppercase text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {c.conflict_type.replace(/_/g, ' ')}
                  </span>
                  <span className="text-sm font-semibold text-white">{c.topic}</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span
                    className={`rounded px-2 py-0.5 uppercase ${
                      c.severity === 'high' ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {c.severity} severity
                  </span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-slate-200">
                    {Math.round(c.confidence * 100)}% confidence
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-300 bg-slate-950/60 rounded-xl p-3 border border-white/5">
                {c.explanation}
              </p>

              <div className="grid gap-4 md:grid-cols-2">
                {/* Claim A */}
                <div className="rounded-xl border border-sky-500/25 bg-sky-950/15 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase text-sky-300">Claim A</span>
                    <button
                      onClick={() =>
                        onOpenEvidence({
                          passageId: c.source_a_passage_id,
                          documentId: c.source_a_doc_id,
                          documentName: c.source_a_doc_name,
                          pageNumber: c.source_a_page,
                          highlightText: c.claim_a,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-2 py-0.5 font-mono text-[11px] text-sky-200 hover:bg-sky-500/35 cursor-pointer"
                    >
                      {c.source_a_doc_name} • p.{c.source_a_page}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200">{c.claim_a}</p>
                </div>

                {/* Claim B */}
                <div className="rounded-xl border border-violet-500/25 bg-violet-950/15 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase text-violet-300">Claim B</span>
                    <button
                      onClick={() =>
                        onOpenEvidence({
                          passageId: c.source_b_passage_id,
                          documentId: c.source_b_doc_id,
                          documentName: c.source_b_doc_name,
                          pageNumber: c.source_b_page,
                          highlightText: c.claim_b,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded bg-violet-500/20 px-2 py-0.5 font-mono text-[11px] text-violet-200 hover:bg-violet-500/35 cursor-pointer"
                    >
                      {c.source_b_doc_name} • p.{c.source_b_page}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200">{c.claim_b}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
