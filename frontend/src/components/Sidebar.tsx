import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSearch,
  FileText,
  Home,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import type { NavTab } from '../types';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onBackHome: () => void;
  onLoadDemo: () => void;
  loadingDemo: boolean;
  conflictCount: number;
  docCount: number;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<any> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'documents', label: 'Document Library', icon: FileText },
  { id: 'upload', label: 'Upload Center', icon: UploadCloud },
  { id: 'summary', label: 'AI Summary', icon: Sparkles },
  { id: 'ask', label: 'Ask TraceDoc', icon: MessageSquareText },
  { id: 'evidence', label: 'Evidence Explorer', icon: FileSearch },
  { id: 'conflicts', label: 'Conflict Detection', icon: AlertTriangle },
  { id: 'benchmarks', label: 'Analytics & Benchmarks', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onBackHome,
  onLoadDemo,
  loadingDemo,
  conflictCount,
  docCount,
}) => {
  const content = (
    <div className="flex h-full flex-col justify-between border-r border-white/10 bg-[#060B18] p-3">
      <div>
        <div className="mb-5 flex items-center justify-between px-2 pt-1">
          <button
            onClick={onBackHome}
            className="flex items-center gap-2.5 text-left hover:opacity-90 transition cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 shadow-lg shadow-blue-500/20">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            {!collapsed && (
              <div>
                <div className="text-sm font-bold text-white">TraceDoc</div>
                <div className="text-[10px] text-slate-400">Evidence-First AI</div>
              </div>
            )}
          </button>
          <button
            onClick={onToggleCollapse}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:block cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-blue-600/25 to-violet-600/20 text-white border border-blue-500/35'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200 border border-transparent'
                }`}
                title={collapsed ? item.label : undefined}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-400' : ''}`} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!collapsed && item.id === 'conflicts' && conflictCount > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                    {conflictCount}
                  </span>
                )}
                {!collapsed && item.id === 'documents' && docCount > 0 && (
                  <span className="rounded-full bg-blue-500/15 px-2 py-0.5 font-mono text-[11px] text-blue-300">
                    {docCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-white/10 pt-3">
        {!collapsed && (
          <button
            onClick={onLoadDemo}
            disabled={loadingDemo}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-500/35 bg-violet-600/15 px-3 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-600/25 disabled:opacity-50 transition cursor-pointer"
          >
            <Database className="h-3.5 w-3.5" />
            {loadingDemo ? 'Indexing 1,024 Pages...' : 'Load 1,024-Page Demo'}
          </button>
        )}
        <button
          onClick={onBackHome}
          className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs text-slate-400 hover:bg-white/5 hover:text-white transition cursor-pointer"
        >
          <Home className="h-3.5 w-3.5" />
          {!collapsed && <span>Landing Page</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-[72px]' : 'w-64'}`}>
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onCloseMobile} />
          <div className="relative z-10 w-64 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
