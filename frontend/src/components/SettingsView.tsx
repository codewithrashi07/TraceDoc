import React, { useState } from 'react';
import { CheckCircle2, Cpu, Save, Sliders } from 'lucide-react';
import { API_BASE_URL, api } from '../services/api';
import type { SystemSettings } from '../types';

interface SettingsViewProps {
  settings: SystemSettings | null;
  onSettingsUpdated: (s: SystemSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onSettingsUpdated }) => {
  const [alpha, setAlpha] = useState<number>(settings?.hybrid_alpha ?? 0.55);
  const [chunkSize, setChunkSize] = useState<number>(settings?.chunk_size ?? 750);
  const [enableOcr, setEnableOcr] = useState<boolean>(settings?.enable_ocr ?? true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg(null);
    try {
      const updated = await api.updateSettings({
        hybrid_alpha: alpha,
        chunk_size: chunkSize,
        enable_ocr: enableOcr,
      });
      onSettingsUpdated(updated);
      setSavedMsg('Runtime settings updated.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-white">System &amp; Retrieval Settings</h1>
        <p className="text-sm text-slate-400">
          Configure hybrid retrieval weighting, ingestion chunking, OCR behavior, and inspect AI backend mode.
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Cpu className="h-4 w-4 text-blue-400" />
          Backend Connection &amp; AI Mode
        </div>

        <div className="grid gap-4 sm:grid-cols-2 text-xs">
          <div className="rounded-xl bg-slate-950/60 p-4 border border-white/10">
            <div className="text-slate-400">API Base URL</div>
            <div className="mt-1 font-mono text-slate-200">{API_BASE_URL}</div>
          </div>
          <div className="rounded-xl bg-slate-950/60 p-4 border border-white/10">
            <div className="text-slate-400">Active Synthesis Engine</div>
            <div className="mt-1 font-mono text-blue-300">
              {settings?.ai_mode === 'llm_api'
                ? `External LLM (${settings.llm_model})`
                : 'Local Evidence-First Retrieval Mode (No API Key Required)'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-950/60 p-4 border border-white/10">
            <div className="text-slate-400">Embedding Model</div>
            <div className="mt-1 font-mono text-violet-300">{settings?.embedding_model || 'all-MiniLM-L6-v2'}</div>
          </div>
          <div className="rounded-xl bg-slate-950/60 p-4 border border-white/10">
            <div className="text-slate-400">Max Upload File Size</div>
            <div className="mt-1 font-mono text-slate-200">{settings?.max_file_size_mb ?? 100} MB</div>
          </div>
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Sliders className="h-4 w-4 text-violet-400" />
          Hybrid Ranking &amp; Ingestion Parameters
        </div>

        <div>
          <div className="flex justify-between text-xs mb-2">
            <span className="text-slate-300">Hybrid Retrieval Balance (BM25 Keyword vs. FAISS Semantic)</span>
            <span className="font-mono text-blue-300">
              {Math.round((1 - alpha) * 100)}% BM25 / {Math.round(alpha * 100)}% Semantic
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={alpha}
            onChange={(e) => setAlpha(parseFloat(e.target.value))}
            className="w-full accent-blue-500"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Passage Chunk Size (chars)</label>
            <input
              type="number"
              min={250}
              max={1800}
              value={chunkSize}
              onChange={(e) => setChunkSize(parseInt(e.target.value || '750', 10))}
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white font-mono"
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3">
            <div>
              <div className="text-xs font-medium text-white">Enable OCR on Scanned PDFs</div>
              <div className="text-[11px] text-slate-400">Uses Tesseract when text layer is absent</div>
            </div>
            <input
              type="checkbox"
              checked={enableOcr}
              onChange={(e) => setEnableOcr(e.target.checked)}
              className="h-4 w-4 accent-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
          {savedMsg && (
            <span className="flex items-center gap-1.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
