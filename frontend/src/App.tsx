import { useCallback, useEffect, useState } from 'react';
import { Loader2, Menu, ShieldCheck } from 'lucide-react';
import { AskView } from './components/AskView';
import { BenchmarksView } from './components/BenchmarksView';
import { ConflictsView } from './components/ConflictsView';
import { DocumentsView } from './components/DocumentsView';
import { EvidenceExplorerView } from './components/EvidenceExplorerView';
import { LandingPage } from './components/LandingPage';
import { OverviewView } from './components/OverviewView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SummaryView } from './components/SummaryView';
import { api } from './services/api';
import type {
  AskResponse,
  BenchmarkData,
  ConflictItem,
  DashboardStats,
  DocumentItem,
  EvidenceTarget,
  NavTab,
  SummaryResponse,
  SystemSettings,
} from './types';

export function App() {
  const [showLanding, setShowLanding] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [askHistory, setAskHistory] = useState<AskResponse[]>([]);
  const [benchmark, setBenchmark] = useState<BenchmarkData | null>(null);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<EvidenceTarget | null>(null);

  const [loadingDemo, setLoadingDemo] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  const refreshAll = useCallback(async () => {
    try {
      const [st, docs, confs, sumRes, hist, benchRes, sett] = await Promise.all([
        api.getStats(),
        api.listDocuments(),
        api.getConflicts(),
        api.getLatestSummary(),
        api.getAskHistory(),
        api.getLatestBenchmark(),
        api.getSettings(),
      ]);
      setStats(st);
      setDocuments(docs);
      setConflicts(confs);
      setSummary(sumRes.summary);
      setAskHistory(hist);
      setBenchmark(benchRes.benchmark);
      setSettings(sett);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    if (!showLanding) {
      refreshAll();
    }
  }, [showLanding, refreshAll]);

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      await api.loadDemoDataset();
      await refreshAll();
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleLaunchApp = async (withDemo = false) => {
    setShowLanding(false);
    if (withDemo) {
      await handleLoadDemo();
    }
  };

  const handleOpenEvidence = (target: EvidenceTarget) => {
    setEvidenceTarget(target);
    setActiveTab('evidence');
  };

  if (showLanding) {
    return <LandingPage onLaunchApp={handleLaunchApp} />;
  }

  return (
    <div className="flex min-h-screen bg-[#030712] text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onBackHome={() => setShowLanding(true)}
        onLoadDemo={handleLoadDemo}
        loadingDemo={loadingDemo}
        conflictCount={conflicts.length}
        docCount={documents.length}
      />

      <div className="flex flex-1 flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#030712]/85 px-4 py-3 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="h-4 w-4 text-blue-400" />
              <span className="font-semibold text-slate-200">TraceDoc</span>
              <span>/</span>
              <span className="capitalize text-blue-300">{activeTab}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {loadingDemo && (
              <div className="flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/15 px-3 py-1 text-xs text-violet-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Indexing 1,024-Page Corpus...
              </div>
            )}
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline === true
                    ? 'bg-emerald-400'
                    : backendOnline === false
                    ? 'bg-rose-400'
                    : 'bg-slate-400'
                }`}
              />
              <span className="text-slate-300">
                {backendOnline === true
                  ? settings?.ai_mode === 'llm_api'
                    ? 'API Connected • LLM Mode'
                    : 'API Connected • Local Mode'
                  : backendOnline === false
                  ? 'Backend Offline'
                  : 'Connecting...'}
              </span>
            </div>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              stats={stats}
              conflicts={conflicts}
              onNavigate={setActiveTab}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
            />
          )}

          {(activeTab === 'documents' || activeTab === 'upload') && (
            <DocumentsView
              mode={activeTab === 'upload' ? 'upload' : 'library'}
              documents={documents}
              onRefresh={refreshAll}
              onOpenEvidence={handleOpenEvidence}
              onLoadDemo={handleLoadDemo}
              loadingDemo={loadingDemo}
            />
          )}

          {activeTab === 'summary' && (
            <SummaryView
              summary={summary}
              onSummaryUpdated={(s) => {
                setSummary(s);
                refreshAll();
              }}
              onOpenEvidence={handleOpenEvidence}
              hasDocuments={documents.some((d) => d.status === 'indexed')}
            />
          )}

          {activeTab === 'ask' && (
            <AskView
              history={askHistory}
              onNewAnswer={(ans) => {
                setAskHistory((prev) => [ans, ...prev]);
                refreshAll();
              }}
              onOpenEvidence={handleOpenEvidence}
              hasDocuments={documents.some((d) => d.status === 'indexed')}
            />
          )}

          {activeTab === 'evidence' && (
            <EvidenceExplorerView target={evidenceTarget} documents={documents} />
          )}

          {activeTab === 'conflicts' && (
            <ConflictsView
              conflicts={conflicts}
              onConflictsUpdated={(items) => {
                setConflicts(items);
                refreshAll();
              }}
              onOpenEvidence={handleOpenEvidence}
              hasDocuments={documents.some((d) => d.status === 'indexed')}
            />
          )}

          {activeTab === 'benchmarks' && (
            <BenchmarksView
              benchmark={benchmark}
              stats={stats}
              onBenchmarkUpdated={(b) => {
                setBenchmark(b);
                refreshAll();
              }}
              hasDocuments={documents.some((d) => d.status === 'indexed')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView settings={settings} onSettingsUpdated={setSettings} />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
