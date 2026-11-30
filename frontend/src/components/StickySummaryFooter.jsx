import React from 'react';
import {
  FileSpreadsheet,
  FileText,
  Fuel,
  Lock,
  Loader2,
} from 'lucide-react';

function fmtPKR(val) {
  return Number(val || 0).toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function StickySummaryFooter({
  summary,
  taxPercentage,
  advanceFuel,
  onChangeAdvanceFuel,
  planTier,
  onRequireUpgrade,
  onExportExcel,
  onExportPdf,
  exportingFormat,
  rowCount,
}) {
  const isStarter = planTier === 'starter';

  return (
    <footer className="sticky bottom-0 z-20 mt-6 border-t border-slate-300 bg-white/95 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.18)] backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Core Ledger Totals + Advance Fuel Deduction */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Weight
            </p>
            <p className="font-mono text-sm font-bold tabular-nums text-slate-800">
              {Number(summary.totalWeight || 0).toLocaleString()} <span className="text-xs font-normal text-slate-500">kg</span>
            </p>
          </div>

          <div className="h-7 w-px bg-slate-200 hidden sm:block" />

          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Sub-Total (Freight + {taxPercentage}% SRB)
            </p>
            <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
              Rs {fmtPKR(summary.subTotal)}
            </p>
          </div>

          <div className="h-7 w-px bg-slate-200 hidden sm:block" />

          {/* Advance Fuel Input + Tax Deduction Block */}
          {isStarter ? (
            <button
              type="button"
              onClick={() => onRequireUpgrade('pro', 'Advance Fuel + SRB Tax Deduction')}
              className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-left hover:border-blue-400"
            >
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Advance Fuel Deduction{' '}
                  <span className="rounded bg-blue-100 px-1 py-0.2 text-[9px] text-blue-700">
                    PRO
                  </span>
                </p>
                <p className="text-[11px] text-slate-400">Unlock fuel + {taxPercentage}% tax offset</p>
              </div>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-1.5">
              <div className="flex items-center gap-1.5">
                <Fuel className="h-4 w-4 text-rose-600" />
                <div>
                  <label className="block text-[10px] font-bold uppercase text-rose-800">
                    Advance Fuel (Rs)
                  </label>
                  <input
                    type="number"
                    step="1000"
                    value={advanceFuel}
                    onChange={(e) => onChangeAdvanceFuel(parseFloat(e.target.value) || 0)}
                    className="w-28 rounded border border-rose-300 bg-white px-2 py-0.5 text-right font-mono text-xs font-bold tabular-nums text-rose-900 focus:border-rose-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="text-right">
                <p className="text-[10px] font-semibold text-rose-700">
                  + {taxPercentage}% Tax: Rs {fmtPKR(summary.advanceFuelTax)}
                </p>
                <p className="font-mono text-xs font-extrabold tabular-nums text-rose-800">
                  Deduction: - Rs {fmtPKR(summary.totalFuelDeduction)}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Grand Total Payable + Excel & PDF Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
          <div className="rounded-xl bg-emerald-950 px-4 py-2 text-white shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              Grand Total Payable
            </p>
            <p className="font-mono text-base font-extrabold tabular-nums">
              PKR {fmtPKR(summary.grandTotal)}
            </p>
          </div>

          {/* Multi-Sheet Excel Export Button (Gated on Starter Plan) */}
          {isStarter ? (
            <button
              type="button"
              onClick={() =>
                onRequireUpgrade(
                  'pro',
                  'Multi-Sheet Excel (.xlsx) Export with Live Formulas'
                )
              }
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-600 hover:border-blue-400 hover:text-slate-900"
            >
              <Lock className="h-4 w-4 text-slate-500" />
              <span>Download Excel</span>
              <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                PRO
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={rowCount === 0 || Boolean(exportingFormat)}
              onClick={onExportExcel}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
            >
              {exportingFormat === 'excel' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              <span>Download Excel (.xlsx)</span>
            </button>
          )}

          {/* Branded PDF Invoice Export Button (Available on All Plans) */}
          <button
            type="button"
            disabled={rowCount === 0 || Boolean(exportingFormat)}
            onClick={onExportPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
          >
            {exportingFormat === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            <span>Download PDF Invoice</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
