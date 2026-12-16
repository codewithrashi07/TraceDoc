import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Eye,
  FileText,
  Loader2,
  Play,
  ScanText,
  Table2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api } from '../services/api';
import type { DocumentItem, EvidenceTarget } from '../types';

interface DocumentsViewProps {
  mode: 'library' | 'upload';
  documents: DocumentItem[];
  onRefresh: () => Promise<void>;
  onOpenEvidence: (target: EvidenceTarget) => void;
  onLoadDemo: () => void;
  loadingDemo: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  mode,
  documents,
  onRefresh,
  onOpenEvidence,
  onLoadDemo,
  loadingDemo,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rejectedFiles, setRejectedFiles] = useState<Array<{ filename: string; reason: string }>>([]);

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList) return;
    const arr = Array.from(fileList);
    setSelectedFiles((prev) => [...prev, ...arr]);
    setErrorMsg(null);
    setRejectedFiles([]);
  };

  const handleUploadAndProcess = async () => {
    if (selectedFiles.length === 0) return;
    setUploading(true);
    setErrorMsg(null);
    setStatusMsg(`Uploading ${selectedFiles.length} file(s)...`);
    setRejectedFiles([]);

    try {
      const upRes = await api.uploadDocuments(selectedFiles);
      if (upRes.rejected.length > 0) {
        setRejectedFiles(upRes.rejected);
      }
      if (upRes.uploaded.length > 0) {
        setStatusMsg(`Processing ${upRes.uploaded.length} PDF(s) in parallel (text, OCR & tables)...`);
        setProcessing(true);
        const ids = upRes.uploaded.map((d) => d.id);
        const procRes = await api.processDocuments(ids);
        setStatusMsg(
          `Indexed ${procRes.processed} document(s) successfully (${procRes.index_stats?.passages ?? 0} total passages).`
        );
        setSelectedFiles([]);
      } else {
        setStatusMsg(null);
      }
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Upload or processing failed');
      setStatusMsg(null);
    } finally {
      setUploading(false);
      setProcessing(false);
    }
  };

  const handleReprocessPending = async () => {
    setProcessing(true);
    setErrorMsg(null);
    setStatusMsg('Running parallel document ingestion & hybrid index rebuild...');
    try {
      const res = await api.processDocuments(undefined, false);
      setStatusMsg(`Processed ${res.processed} document(s).`);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Processing failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await api.deleteDocument(docId);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete document');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            {mode === 'upload' ? 'Upload & Parallel Ingestion Center' : 'Document Library'}
          </h1>
          <p className="text-sm text-slate-400">
            Multi-PDF drag-and-drop upload, corrupted file validation, PyMuPDF text/table extraction & OCR.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onLoadDemo}
            disabled={loadingDemo}
            className="flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-600/15 px-4 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-600/25 disabled:opacity-50 transition cursor-pointer"
          >
            <Database className="h-4 w-4" />
            {loadingDemo ? 'Indexing 1,024 Pages...' : 'Load 1,024-Page Demo'}
          </button>
          {documents.some((d) => d.status !== 'indexed') && (
            <button
              onClick={handleReprocessPending}
              disabled={processing}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              Process Pending
            </button>
          )}
        </div>
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFilesAdded(e.dataTransfer.files);
        }}
        className={`glass-panel rounded-2xl border-2 border-dashed p-8 text-center transition ${
          dragging ? 'border-blue-400 bg-blue-500/10' : 'border-white/15 hover:border-blue-500/40'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => handleFilesAdded(e.target.files)}
        />
        <UploadCloud className="mx-auto h-10 w-10 text-blue-400" />
        <h3 className="mt-3 text-base font-semibold text-white">Drop multiple PDF files here</h3>
        <p className="mt-1 text-xs text-slate-400">
          Supports large multi-hundred-page PDFs, scanned image PDFs (OCR), and embedded tables (max 100 MB/file)
        </p>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition cursor-pointer"
        >
          Browse PDF Files
        </button>

        {selectedFiles.length > 0 && (
          <div className="mt-6 text-left border-t border-white/10 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                Queued Files ({selectedFiles.length})
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setSelectedFiles([])}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
                <button
                  onClick={handleUploadAndProcess}
                  disabled={uploading || processing}
                  className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {(uploading || processing) && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Upload & Index Now
                </button>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {selectedFiles.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  className="flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <span className="truncate text-slate-200">{f.name}</span>
                  <span className="ml-2 font-mono text-slate-400 shrink-0">{formatBytes(f.size)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Feedback alerts */}
      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-950/30 px-4 py-3 text-xs text-blue-200">
          {(uploading || processing) ? (
            <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {rejectedFiles.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
          <div className="text-xs font-semibold text-amber-300 mb-2">Rejected Files (Validation Guard)</div>
          <ul className="space-y-1 text-xs text-amber-200/90">
            {rejectedFiles.map((r, i) => (
              <li key={i}>
                <strong>{r.filename}:</strong> {r.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Documents Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="border-b border-white/10 px-6 py-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Indexed Corpus ({documents.length} document{documents.length === 1 ? '' : 's'})
          </h3>
          <span className="font-mono text-xs text-slate-400">
            {documents.reduce((acc, d) => acc + d.page_count, 0).toLocaleString()} total pages
          </span>
        </div>

        {documents.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No documents uploaded yet. Upload PDFs above or load the 1,024-page demo corpus.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 bg-slate-950/50 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Document</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Pages</th>
                  <th className="px-4 py-3">Passages</th>
                  <th className="px-4 py-3">OCR / Tables</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-white/[0.02] transition">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-blue-400 shrink-0" />
                        <span className="font-medium text-slate-100">{doc.filename}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-400">{formatBytes(doc.file_size)}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-200">{doc.page_count}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-300">{doc.passage_count}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        {doc.ocr_pages > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-2 py-0.5 text-[11px] text-violet-300">
                            <ScanText className="h-3 w-3" /> {doc.ocr_pages} OCR
                          </span>
                        )}
                        {doc.table_count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-300">
                            <Table2 className="h-3 w-3" /> {doc.table_count}
                          </span>
                        )}
                        {doc.ocr_pages === 0 && doc.table_count === 0 && (
                          <span className="text-slate-500">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-400">
                      {doc.processing_time_ms ? `${Math.round(doc.processing_time_ms)} ms` : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          doc.status === 'indexed'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : doc.status === 'failed'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {doc.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {doc.page_count > 0 && (
                          <button
                            onClick={() =>
                              onOpenEvidence({
                                documentId: doc.id,
                                documentName: doc.filename,
                                pageNumber: 1,
                              })
                            }
                            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:text-white cursor-pointer"
                            title="Inspect Page 1"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(doc.id)}
                          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                          title="Delete document"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
