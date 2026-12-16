import React, { useState } from 'react';
import { BarChart3, Loader2, Play, ShieldCheck, Zap } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import type { BenchmarkData, DashboardStats } from '../types';

interface BenchmarksViewProps {
  benchmark: BenchmarkData | null;
  stats: DashboardStats | null;
  onBenchmarkUpdated: (b: BenchmarkData) => void;
  hasDocuments: boolean;
}

export const BenchmarksView: React.FC<BenchmarksViewProps> = ({
  benchmark,
  stats,
  onBenchmarkUpdated,
  hasDocuments,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runBenchmark();
      onBenchmarkUpdated(res);
    } catch (err: any) {
      setError(err?.message || 'Benchmark execution failed');
    } finally {
      setRunning(false);
    }
  };

  const qualityChartData = benchmark
    ? [
        {
          metric: 'Keyword Recall %',
          Basic: benchmark.comparison[0].keyword_recall_pct,
          TraceDoc: benchmark.comparison[1].keyword_recall_pct,
        },
        {
          metric: 'Citation Coverage %',
          Basic: benchmark.comparison[0].citation_coverage_pct,
          TraceDoc: benchmark.comparison[1].citation_coverage_pct,
        },
        {
          metric: 'Exception Preservation %',
          Basic: benchmark.comparison[0].exception_preservation_pct,
          TraceDoc: benchmark.comparison[1].exception_preservation_pct,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Analytics &amp; Live System Benchmarks</h1>
          <p className="text-sm text-slate-400">
            Real measured evaluation comparing Basic Chunk-and-Summarize vs. TraceDoc Evidence-First Hybrid Retrieval.
          </p>
        </div>

        <button
          onClick={handleRun}
          disabled={running || !hasDocuments}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
        >
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {running ? 'Running Live Benchmark...' : 'Run Benchmark Suite'}
        </button>
      </div>

      {/* Live Workspace Telemetry */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Total Processing Time</div>
          <div className="mt-1 font-mono text-2xl font-bold text-white">
            {stats?.total_processing_ms ?? 0} ms
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Avg Retrieval Latency</div>
          <div className="mt-1 font-mono text-2xl font-bold text-sky-300">
            {stats?.avg_retrieval_ms ?? 0} ms
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Questions Answered</div>
          <div className="mt-1 font-mono text-2xl font-bold text-violet-300">
            {stats?.questions_answered ?? 0}
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Citation Coverage</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
            {stats?.citation_coverage_pct ?? 0}%
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!benchmark ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <BarChart3 className="mx-auto h-10 w-10 text-blue-400" />
          <h3 className="mt-3 text-base font-semibold text-white">Run Live Evaluation Benchmark</h3>
          <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
            Executes 5 multi-document evaluation queries against your actual indexed pages and measures real latency,
            recall, citation coverage, and exception preservation.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Comparison Chart */}
            <div className="glass-panel rounded-2xl p-6 lg:col-span-7">
              <h3 className="text-base font-semibold text-white mb-1">
                Basic Chunk-and-Summarize vs. TraceDoc Hybrid
              </h3>
              <p className="text-xs text-slate-400 mb-4">
                Evaluated on {benchmark.dataset_documents} docs ({benchmark.dataset_pages.toLocaleString()} pages,{' '}
                {benchmark.dataset_passages.toLocaleString()} passages)
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={qualityChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="metric" stroke="#94a3b8" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid rgba(148,163,184,0.2)',
                        borderRadius: '10px',
                      }}
                    />
                    <Legend />
                    <Bar dataKey="Basic" name="Basic Chunk-and-Summarize" fill="#64748b" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="TraceDoc" name="TraceDoc Evidence-First" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Latency & System Summary */}
            <div className="glass-panel rounded-2xl p-6 lg:col-span-5 space-y-4">
              <h3 className="text-base font-semibold text-white">Measured Retrieval Timings</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-slate-950/60 p-3.5">
                  <span className="text-xs text-slate-300">BM25 Keyword Retrieval</span>
                  <span className="font-mono text-sm font-bold text-sky-300">
                    {benchmark.retrieval_breakdown.bm25_avg_ms} ms
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-slate-950/60 p-3.5">
                  <span className="text-xs text-slate-300">FAISS Semantic Vector Retrieval</span>
                  <span className="font-mono text-sm font-bold text-violet-300">
                    {benchmark.retrieval_breakdown.semantic_avg_ms} ms
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-blue-500/30 bg-blue-950/20 p-3.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-blue-200">
                    <Zap className="h-3.5 w-3.5" /> TraceDoc Hybrid + Rerank
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-300">
                    {benchmark.retrieval_breakdown.hybrid_avg_ms} ms
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-slate-950/60 p-3.5">
                  <span className="flex items-center gap-1.5 text-xs text-slate-300">
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-400" /> Conflicts Verified
                  </span>
                  <span className="font-mono text-sm font-bold text-amber-300">
                    {benchmark.conflicts_detected}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Per-query evaluation table */}
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="border-b border-white/10 px-6 py-4">
              <h3 className="text-sm font-semibold text-white">Per-Query Evaluation Breakdown</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-slate-950/60 text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Evaluation Query</th>
                    <th className="px-4 py-3">Basic Recall</th>
                    <th className="px-4 py-3">TraceDoc Recall</th>
                    <th className="px-4 py-3">TraceDoc Latency</th>
                    <th className="px-5 py-3">Top Cited Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {benchmark.queries.map((q, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3 text-slate-200 max-w-md">{q.query}</td>
                      <td className="px-4 py-3 font-mono text-slate-400">
                        {Math.round(q.basic_keyword_recall * 100)}%
                      </td>
                      <td className="px-4 py-3 font-mono text-emerald-300 font-semibold">
                        {Math.round(q.tracedoc_keyword_recall * 100)}%
                      </td>
                      <td className="px-4 py-3 font-mono text-sky-300">{q.tracedoc_latency_ms} ms</td>
                      <td className="px-5 py-3 font-mono text-blue-300">{q.top_source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
