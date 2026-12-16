import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Database,
  FileCheck2,
  FileText,
  Layers,
  MessageSquareText,
  ScanText,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ConflictItem, DashboardStats, NavTab } from '../types';

interface OverviewViewProps {
  stats: DashboardStats | null;
  conflicts: ConflictItem[];
  onNavigate: (tab: NavTab) => void;
  onLoadDemo: () => void;
  loadingDemo: boolean;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  stats,
  conflicts,
  onNavigate,
  onLoadDemo,
  loadingDemo,
}) => {
  const hasData = (stats?.total_documents ?? 0) > 0;

  const chartData = (stats?.recent_documents || []).map((d) => ({
    name: d.filename.length > 18 ? d.filename.slice(0, 16) + '...' : d.filename,
    pages: d.page_count,
    passages: d.passage_count,
  }));

  const kpis = [
    {
      label: 'Indexed Documents',
      value: stats?.indexed_documents ?? 0,
      sub: `${stats?.total_documents ?? 0} total uploaded`,
      icon: FileText,
      color: 'text-blue-400 bg-blue-500/10',
    },
    {
      label: 'Total Indexed Pages',
      value: (stats?.total_pages ?? 0).toLocaleString(),
      sub: `${stats?.total_ocr_pages ?? 0} OCR scanned • ${stats?.total_tables ?? 0} tables`,
      icon: Layers,
      color: 'text-sky-400 bg-sky-500/10',
    },
    {
      label: 'Extracted Passages',
      value: (stats?.total_passages ?? 0).toLocaleString(),
      sub: `${stats?.avg_retrieval_ms ?? 0} ms avg retrieval`,
      icon: FileCheck2,
      color: 'text-violet-400 bg-violet-500/10',
    },
    {
      label: 'Conflicts Flagged',
      value: stats?.conflict_count ?? 0,
      sub: `${stats?.citation_coverage_pct ?? 0}% citation coverage`,
      icon: AlertTriangle,
      color: 'text-amber-400 bg-amber-500/10',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
            <ShieldCheck className="h-4 w-4" />
            Command Overview • {stats?.ai_mode === 'llm_api' ? 'LLM API Connected' : 'Local Evidence-Retrieval Mode'}
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white">TraceDoc Document Intelligence Workspace</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every summary, answer, and contradiction is backed by exact document and page-level proof.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {!hasData && (
            <button
              onClick={onLoadDemo}
              disabled={loadingDemo}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
            >
              <Database className="h-4 w-4" />
              {loadingDemo ? 'Generating & Indexing 1,024 Pages...' : 'Load 1,024-Page Demo Corpus'}
            </button>
          )}
          <button
            onClick={() => onNavigate('ask')}
            className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition cursor-pointer"
          >
            <MessageSquareText className="h-4 w-4 text-blue-400" />
            Ask TraceDoc
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{k.label}</span>
              <div className={`rounded-lg p-2 ${k.color}`}>
                <k.icon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 text-3xl font-bold text-white font-mono">{k.value}</div>
            <div className="mt-1 text-xs text-slate-400">{k.sub}</div>
          </div>
        ))}
      </div>

      {!hasData ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <Database className="mx-auto h-12 w-12 text-blue-400/80" />
          <h3 className="mt-4 text-lg font-semibold text-white">No Documents Indexed Yet</h3>
          <p className="mt-2 max-w-md mx-auto text-sm text-slate-400">
            Upload your own multi-page PDFs or load our reproducible 1,024-page benchmark corpus (includes tables,
            a scanned OCR PDF, and deliberate cross-document contradictions).
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              onClick={onLoadDemo}
              disabled={loadingDemo}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition cursor-pointer"
            >
              {loadingDemo ? 'Indexing Demo...' : 'Load 1,024-Page Demo'}
            </button>
            <button
              onClick={() => onNavigate('upload')}
              className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10 transition cursor-pointer"
            >
              Upload PDFs
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Chart */}
          <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-white">Indexed Pages & Passages by Document</h3>
                <p className="text-xs text-slate-400">Live corpus distribution across uploaded PDFs</p>
              </div>
              <button
                onClick={() => onNavigate('documents')}
                className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer"
              >
                View Library <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '10px',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="pages" name="Pages" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="passages" name="Passages" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Pipeline & Conflict Highlights */}
          <div className="space-y-6 lg:col-span-5">
            <div className="glass-panel rounded-2xl p-6">
              <h3 className="text-base font-semibold text-white mb-4">Quick Intelligence Actions</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => onNavigate('summary')}
                  className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 text-left hover:border-blue-500/40 transition cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-violet-400 mb-2" />
                  <div className="text-sm font-medium text-white">AI Summary</div>
                  <div className="text-[11px] text-slate-400">Facts, numbers & exceptions</div>
                </button>
                <button
                  onClick={() => onNavigate('conflicts')}
                  className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 text-left hover:border-amber-500/40 transition cursor-pointer"
                >
                  <AlertTriangle className="h-4 w-4 text-amber-400 mb-2" />
                  <div className="text-sm font-medium text-white">Conflicts ({conflicts.length})</div>
                  <div className="text-[11px] text-slate-400">Cross-doc contradictions</div>
                </button>
                <button
                  onClick={() => onNavigate('benchmarks')}
                  className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 text-left hover:border-sky-500/40 transition cursor-pointer"
                >
                  <Clock className="h-4 w-4 text-sky-400 mb-2" />
                  <div className="text-sm font-medium text-white">Run Benchmark</div>
                  <div className="text-[11px] text-slate-400">Compare vs basic chunking</div>
                </button>
                <button
                  onClick={() => onNavigate('evidence')}
                  className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 text-left hover:border-emerald-500/40 transition cursor-pointer"
                >
                  <Table2 className="h-4 w-4 text-emerald-400 mb-2" />
                  <div className="text-sm font-medium text-white">Evidence Explorer</div>
                  <div className="text-[11px] text-slate-400">Page scans & tables</div>
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-white">Top Detected Contradictions</h3>
                <button
                  onClick={() => onNavigate('conflicts')}
                  className="text-xs text-amber-300 hover:underline cursor-pointer"
                >
                  Inspect All
                </button>
              </div>
              {conflicts.length === 0 ? (
                <p className="text-xs text-slate-400">No conflicts scanned yet. Open Conflict Detection to scan.</p>
              ) : (
                <div className="space-y-2.5">
                  {conflicts.slice(0, 2).map((c) => (
                    <div key={c.id} className="rounded-xl border border-amber-500/20 bg-amber-950/15 p-3">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold uppercase text-amber-300">
                          {c.conflict_type.replace(/_/g, ' ')}
                        </span>
                        <span className="font-mono text-slate-400">{Math.round(c.confidence * 100)}% conf</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300 line-clamp-2">{c.explanation}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
