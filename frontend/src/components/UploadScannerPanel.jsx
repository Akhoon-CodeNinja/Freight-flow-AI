import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  Sparkles,
  Loader2,
  Database,
  Plus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

export default function UploadScannerPanel({
  onUploadFiles,
  uploadQueue,
  onRetryFailedUpload,
  onLoadSampleDCs,
  onAddManualRow,
  onClearLedger,
  hasRows,
  isLoadingDemo,
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) onUploadFiles(files);
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) onUploadFiles(files);
    e.target.value = '';
  };

  const activeScans = uploadQueue.filter((item) => item.status === 'scanning').length;

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Drag & Drop Gemini 2.5 Flash Vision Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`lg:col-span-8 cursor-pointer rounded-2xl border-2 border-dashed p-5 transition ${
          isDragging
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-300 bg-white hover:border-blue-500 hover:bg-slate-50/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,application/pdf"
          onChange={handleFileSelect}
          className="hidden"
        />
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
              {activeScans > 0 ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <UploadCloud className="h-6 w-6" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Drop Delivery Challan (DC) Slips Here or Click to Browse
                </h3>
                <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-800">
                  Batch OCR
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Supports single or batch PNG, JPG, WEBP &amp; PDF challans. Gemini 2.5 Flash Vision extracts{' '}
                <span className="font-medium text-slate-700">
                  Date, Truck #, Location, D.C#, Item Size, Qty &amp; Weight
                </span>{' '}
                into the live ledger.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className="shrink-0 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
          >
            Select DC Images
          </button>
        </div>

        {/* Live Batch Upload Activity Feed */}
        {uploadQueue.length > 0 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3"
          >
            {uploadQueue.slice(-6).map((item) => (
              <div
                key={item.uid}
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  item.status === 'scanning'
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : item.status === 'done'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {item.status === 'scanning' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {item.status === 'done' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                {item.status === 'error' && <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />}
                <span className="max-w-[140px] truncate">{item.name}</span>
                {item.dcNo && <span className="font-mono font-bold">#{item.dcNo}</span>}
                {item.status === 'error' && item.file && (
                  <button
                    type="button"
                    onClick={() => onRetryFailedUpload(item)}
                    className="ml-1 inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-rose-700"
                  >
                    <RotateCcw className="h-2.5 w-2.5" /> Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Instant Demo Mode & Quick Ledger Actions Card */}
      <div className="lg:col-span-4 flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-700">
              <Sparkles className="h-3.5 w-3.5" /> Instant Demo &amp; Controls
            </span>
            <span className="text-[11px] font-medium text-slate-400">Offline-Safe</span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Populate 8 realistic anonymized DCs across 3 trucks (<code className="font-mono text-slate-800">KSS-1544</code>,{' '}
            <code className="font-mono text-slate-800">AACT-012</code>,{' '}
            <code className="font-mono text-slate-800">JV-6643</code>) with fuel advances.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoadingDemo}
            onClick={onLoadSampleDCs}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
          >
            {isLoadingDemo ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Database className="h-4 w-4" />
            )}
            <span>Load Sample DCs</span>
          </button>

          <button
            type="button"
            onClick={onAddManualRow}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            title="Append a blank editable row"
          >
            <Plus className="h-4 w-4" /> Row
          </button>

          {hasRows && (
            <button
              type="button"
              onClick={onClearLedger}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              title="Clear all rows"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
