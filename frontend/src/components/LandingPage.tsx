import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  FileSearch,
  FileText,
  Layers,
  Lock,
  ScanText,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

interface LandingPageProps {
  onLaunchApp: (loadDemo?: boolean) => void;
}

const DEMO_PREVIEW_TABS = [
  {
    id: 'citation',
    label: 'Page-Level Citations',
    claim:
      'North Atlantic Corridor recorded the highest single-program capital expenditure at $14.2 million (33.2% of total FY2025 spending), subject to coastal permitting exceptions in Zone 4.',
    source: 'Global_Climate_Infrastructure_Audit_2025.pdf',
    page: 1,
    bm25: 0.91,
    semantic: 0.88,
  },
  {
    id: 'conflict',
    label: 'Conflict Detection',
    claim:
      'Policy v1 enforces a March 31, 2025 filing deadline & 15% reserve cap; Policy v2 Amendment extends the deadline to June 30, 2025 and raises the reserve cap to 22%.',
    source: 'Policy_v1.pdf (p.1) vs. Policy_v2_Amendment.pdf (p.1)',
    page: 1,
    bm25: 0.89,
    semantic: 0.93,
  },
  {
    id: 'exception',
    label: 'Exception Preservation',
    claim:
      'Third-party financial audits are mandatory for all participating entities — EXCEPT under Policy v2 Amendment where entities under $10M annual revenue are waived.',
    source: 'Federal_Procurement_Compliance_Policy_v2_Amendment.pdf',
    page: 1,
    bm25: 0.86,
    semantic: 0.90,
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onLaunchApp }) => {
  const [activePreview, setActivePreview] = useState(0);
  const current = DEMO_PREVIEW_TABS[activePreview];

  return (
    <div className="min-h-screen bg-[#030712] text-slate-100 overflow-x-hidden">
      {/* Ambient background glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-48 left-1/4 h-[520px] w-[520px] rounded-full bg-blue-600/15 blur-[130px]" />
        <div className="absolute top-1/3 -right-32 h-[460px] w-[460px] rounded-full bg-violet-600/15 blur-[130px]" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#030712]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 shadow-lg shadow-blue-500/25">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white">TraceDoc</span>
              <span className="ml-2 hidden rounded-full border border-blue-400/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-300 sm:inline-block">
                Evidence-First AI
              </span>
            </div>
          </div>

          <nav className="hidden items-center gap-8 text-sm text-slate-300 md:flex">
            <a href="#problem" className="hover:text-white transition">Problem & Solution</a>
            <a href="#features" className="hover:text-white transition">Capabilities</a>
            <a href="#how-it-works" className="hover:text-white transition">How It Works</a>
            <a href="#architecture" className="hover:text-white transition">Architecture</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => onLaunchApp(false)}
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 transition cursor-pointer"
            >
              Open Workspace
            </button>
            <button
              onClick={() => onLaunchApp(true)}
              className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:brightness-110 transition cursor-pointer"
            >
              Launch 1,024-Page Demo
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative grid-bg border-b border-white/5 pt-20 pb-24">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="lg:col-span-7"
            >
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-medium text-blue-300">
                <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                Hybrid BM25 + FAISS Semantic Retrieval • Cross-Document Conflict Engine
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl leading-[1.08]">
                Don&apos;t just summarize documents —{' '}
                <span className="bg-gradient-to-r from-blue-400 via-sky-300 to-violet-400 bg-clip-text text-transparent">
                  prove why every answer is true.
                </span>
              </h1>

              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-300">
                TraceDoc ingests thousands of PDF pages—including scanned documents and structured tables—combines
                keyword and semantic vector retrieval, preserves critical exceptions, flags cross-document
                contradictions, and links every claim to its exact source document and page number.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  onClick={() => onLaunchApp(true)}
                  className="flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3.5 text-base font-semibold text-white shadow-xl shadow-blue-600/30 hover:brightness-110 transition cursor-pointer"
                >
                  <Zap className="h-5 w-5" />
                  Run Live 1,024-Page Demo
                </button>
                <button
                  onClick={() => onLaunchApp(false)}
                  className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900/70 px-6 py-3.5 text-base font-medium text-slate-200 hover:bg-slate-800/80 transition cursor-pointer"
                >
                  Upload Your PDFs
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-8 sm:max-w-lg">
                <div>
                  <div className="text-2xl font-bold text-white">100%</div>
                  <div className="text-xs text-slate-400">Page-Level Citations</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-sky-400">BM25 + FAISS</div>
                  <div className="text-xs text-slate-400">Dual Hybrid Engine</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-violet-400">Zero</div>
                  <div className="text-xs text-slate-400">Fabricated Sources</div>
                </div>
              </div>
            </motion.div>

            {/* Animated Product Introduction Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.15 }}
              className="lg:col-span-5"
            >
              <div className="glass-panel rounded-2xl p-5 shadow-2xl shadow-blue-950/50">
                <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Live Evidence Verification Preview
                    </span>
                  </div>
                  <span className="rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[11px] text-blue-300">
                    VERIFIED
                  </span>
                </div>

                <div className="mb-4 flex gap-1.5 rounded-lg bg-slate-950/70 p-1">
                  {DEMO_PREVIEW_TABS.map((tab, idx) => (
                    <button
                      key={tab.id}
                      onClick={() => setActivePreview(idx)}
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        activePreview === idx
                          ? 'bg-blue-600/30 text-blue-200 border border-blue-500/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <motion.div
                  key={current.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                      Grounded AI Output
                    </div>
                    <p className="text-sm leading-relaxed text-slate-200">{current.claim}</p>
                  </div>

                  <div className="rounded-xl border border-blue-500/25 bg-blue-950/25 p-4">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-blue-300">
                        <FileText className="h-3.5 w-3.5" />
                        {current.source}
                      </span>
                      <span className="rounded bg-blue-500/20 px-2 py-0.5 font-mono text-xs text-blue-200">
                        Page {current.page}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div className="rounded-lg bg-slate-950/60 p-2">
                        <div className="text-[10px] text-slate-400">BM25 Keyword</div>
                        <div className="font-mono text-sm font-semibold text-sky-300">
                          {(current.bm25 * 100).toFixed(0)}%
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-950/60 p-2">
                        <div className="text-[10px] text-slate-400">FAISS Semantic</div>
                        <div className="font-mono text-sm font-semibold text-violet-300">
                          {(current.semantic * 100).toFixed(0)}%
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Problem & Solution */}
      <section id="problem" className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold text-white sm:text-4xl">Why Generic AI Summarizers Fail Audit Standards</h2>
          <p className="mt-3 text-slate-400 max-w-2xl mx-auto">
            In regulatory, legal, climate, and financial collections, dropping one exception or missing a contradictory
            amendment invalidates the entire analysis.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-rose-500/20 bg-rose-950/10 p-7">
            <div className="mb-4 inline-flex items-center gap-2 rounded-lg bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-300">
              <AlertTriangle className="h-4 w-4" />
              Traditional Chunk-and-Summarize
            </div>
            <ul className="space-y-3.5 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />
                Silently compresses away conditional clauses like &ldquo;except entities under $10M&rdquo;.
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />
                Blends outdated v1 numbers with v2 amendments without flagging contradictions.
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />
                Produces fluent answers with zero page verification or fabricated references.
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />
                Misses scanned image-only addenda and structured PDF tables.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/10 p-7">
            <div className="mb-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              TraceDoc Evidence-First Platform
            </div>
            <ul className="space-y-3.5 text-sm text-slate-200">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                Preserves exact page numbers, tables, numerical facts, dates, and exception flags.
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                Automatically detects numerical, date, and policy contradictions across files.
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                Fuses BM25 keyword precision with FAISS semantic recall and clickable Evidence Explorer.
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                Applies OCR on scanned pages and transparently states when evidence is insufficient.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Feature Showcase */}
      <section id="features" className="border-t border-white/5 bg-slate-950/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12">
            <h2 className="text-3xl font-bold text-white sm:text-4xl">Built for High-Stakes Document Intelligence</h2>
            <p className="mt-2 text-slate-400">Every layer engineered for auditability, speed, and factual fidelity.</p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: ScanText,
                title: 'Parallel PDF + OCR + Table Ingestion',
                desc: 'PyMuPDF extracts exact text & structured tables across 1,000+ pages in seconds, with automatic scanned-page OCR detection.',
                accent: 'text-sky-400 bg-sky-500/10',
              },
              {
                icon: Search,
                title: 'Dual BM25 + FAISS Hybrid Search',
                desc: 'Independent keyword and dense vector indexes fused with exception-aware reranking so exact codes and concepts both surface.',
                accent: 'text-blue-400 bg-blue-500/10',
              },
              {
                icon: FileSearch,
                title: 'Interactive Evidence Explorer',
                desc: 'Click any [C1] citation to inspect the rendered PDF page image, extracted tables, and highlighted source passage side-by-side.',
                accent: 'text-violet-400 bg-violet-500/10',
              },
              {
                icon: AlertTriangle,
                title: 'Cross-Document Conflict Engine',
                desc: 'Compares claims across document versions to pinpoint conflicting expenditure caps, shifted deadlines, and waived mandates.',
                accent: 'text-amber-400 bg-amber-500/10',
              },
              {
                icon: Layers,
                title: 'Structured Exception-Safe Summaries',
                desc: 'Separates executive summaries, numbers, timelines, entities, and exceptions—never silently dropping caveats.',
                accent: 'text-emerald-400 bg-emerald-500/10',
              },
              {
                icon: BarChart3,
                title: 'Live Retrieval & Quality Benchmarks',
                desc: 'Measures real latency, keyword recall, citation coverage, and exception preservation against basic chunk-and-summarize.',
                accent: 'text-pink-400 bg-pink-500/10',
              },
            ].map((feat) => (
              <div key={feat.title} className="glass-panel rounded-2xl p-6 hover:border-blue-500/30 transition">
                <div className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl ${feat.accent}`}>
                  <feat.icon className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-white">{feat.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How TraceDoc Works & Architecture */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold text-white sm:text-4xl">How TraceDoc Works</h2>
          <p className="mt-2 text-slate-400">Four verifiable stages from raw PDF upload to cited intelligence.</p>
        </div>

        <div className="grid gap-5 md:grid-cols-4">
          {[
            { step: '01', title: 'Ingest & OCR', desc: 'Parallel PyMuPDF parsing, scanned-page detection, Tesseract OCR, and table extraction.' },
            { step: '02', title: 'Dual Indexing', desc: 'Passages indexed into BM25Okapi keyword trees and FAISS dense vector space with metadata tags.' },
            { step: '03', title: 'Conflict & Rerank', desc: 'Hybrid fusion ranks passages while cross-document claim matching flags factual contradictions.' },
            { step: '04', title: 'Cited Synthesis', desc: 'LLM API or Local Evidence-Retrieval Mode produces grounded answers with clickable page proofs.' },
          ].map((item) => (
            <div key={item.step} className="relative rounded-2xl border border-white/10 bg-slate-900/50 p-6">
              <div className="mb-3 font-mono text-xs font-bold text-blue-400">STEP {item.step}</div>
              <h3 className="text-lg font-semibold text-white">{item.title}</h3>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Architecture Overview */}
        <div id="architecture" className="mt-16 glass-panel rounded-2xl p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-2xl font-bold text-white">Production System Architecture</h3>
              <p className="text-sm text-slate-400">
                Clean modular separation between React/Vite frontend, FastAPI async ingestion, SQLite/FAISS persistence, and Evidence Synthesis.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              Works Offline in Local Retrieval Mode or with OpenAI-Compatible APIs
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-5">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-sky-300">
                <Cpu className="h-4 w-4" /> Frontend Layer
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                React 18, TypeScript, Tailwind CSS, Framer Motion, Recharts, Lucide Icons. Deployed cleanly on Vercel.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-5">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-300">
                <Zap className="h-4 w-4" /> FastAPI Intelligence Core
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                PyMuPDF + Tesseract OCR, parallel ThreadPoolExecutor ingestion, BM25 + SentenceTransformer/FAISS hybrid search, Conflict Engine.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-5">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-violet-300">
                <Database className="h-4 w-4" /> Persistent Evidence Store
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                SQLite WAL database storing document metadata, page texts, extracted tables, passages, conflict pairs, and live benchmark runs.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Demo CTA & Footer */}
      <section className="border-t border-white/10 bg-gradient-to-b from-blue-950/20 to-[#030712] py-20">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <h2 className="text-3xl font-bold text-white sm:text-4xl">
            Inspect 1,024 Pages, Tables, OCR, and Contradictions in One Click
          </h2>
          <p className="mt-4 text-slate-300">
            Load the built-in multi-document climate & procurement corpus or upload your own PDFs immediately.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <button
              onClick={() => onLaunchApp(true)}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-7 py-3.5 font-semibold text-white shadow-xl shadow-blue-600/30 hover:brightness-110 transition cursor-pointer"
            >
              Load Demo & Enter Dashboard
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 py-8 text-center text-xs text-slate-500">
        TraceDoc — Evidence-First AI Document Intelligence Platform • Built with FastAPI, PyMuPDF, FAISS, BM25 & React
      </footer>
    </div>
  );
};
