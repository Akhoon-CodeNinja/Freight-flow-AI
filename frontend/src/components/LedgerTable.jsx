import React from 'react';
import {
  AlertOctagon,
  Lock,
  Truck,
  Layers,
  Copy,
  Trash2,
  FileSpreadsheet,
} from 'lucide-react';

function fmtCurrency(val) {
  return Number(val || 0).toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function LedgerTable({
  rows,
  activeTruckTab,
  onSelectTruckTab,
  uniqueTrucks,
  duplicateDcSet,
  taxPercentage,
  planTier,
  onRequireUpgrade,
  onUpdateRow,
  onDuplicateRow,
  onDeleteRow,
  onLoadSampleDCs,
}) {
  const isStarter = planTier === 'starter';
  const showDuplicateAlerts = !isStarter && duplicateDcSet.size > 0;

  const visibleRows =
    activeTruckTab === 'TOTAL' || isStarter
      ? rows
      : rows.filter(
          (r) => (r.truck_no || '').trim().toUpperCase() === activeTruckTab
        );

  const viewTotals = visibleRows.reduce(
    (acc, r) => {
      const wt = Number(r.weight) || 0;
      const rt = Number(r.rate) || 0;
      const qty = Number(r.pkg_qty) || 0;
      const freight = wt * rt;
      const tax = freight * ((Number(taxPercentage) || 0) / 100);
      acc.qty += qty;
      acc.weight += wt;
      acc.freight += freight;
      acc.tax += tax;
      acc.total += freight + tax;
      return acc;
    },
    { qty: 0, weight: 0, freight: 0, tax: 0, total: 0 }
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Duplicate DC# Red Alert Callout (Pro Fleet & Enterprise) */}
      {showDuplicateAlerts && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-5 py-3 text-rose-900">
          <div className="flex items-center gap-2.5 text-xs font-semibold">
            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              Duplicate Delivery Challan Warning: D.C #{' '}
              <strong className="font-mono underline">
                {Array.from(duplicateDcSet).join(', ')}
              </strong>{' '}
              appears multiple times in this billing cycle. Please verify before exporting.
            </span>
          </div>
          <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
            Audit Guard Active
          </span>
        </div>
      )}

      {/* Starter Plan Duplicate Guard Upsell Note if duplicates exist */}
      {isStarter && duplicateDcSet.size > 0 && (
        <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50/70 px-5 py-2.5 text-xs text-amber-900">
          <span className="flex items-center gap-2 font-medium">
            <Lock className="h-3.5 w-3.5 text-amber-700" />
            Duplicate D.C # audit warnings are locked on the Starter plan.
          </span>
          <button
            type="button"
            onClick={() => onRequireUpgrade('pro', 'Duplicate D.C # Red Warning Alerts')}
            className="font-bold text-blue-700 hover:underline"
          >
            Unlock with Pro Fleet &rarr;
          </button>
        </div>
      )}

      {/* Sheet Grouping Tabs (TOTAL + Dynamic Per-Truck Worksheets) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectTruckTab('TOTAL')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              activeTruckTab === 'TOTAL' || isStarter
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-blue-400" />
            <span>TOTAL Sheet</span>
            <span className="rounded bg-white/20 px-1.5 py-0.2 text-[10px] tabular-nums">
              {rows.length}
            </span>
          </button>

          {uniqueTrucks.map(({ truckNo, count }) => {
            const active = !isStarter && activeTruckTab === truckNo;
            return (
              <button
                key={truckNo}
                type="button"
                onClick={() => {
                  if (isStarter) {
                    onRequireUpgrade('pro', 'Automatic Truck-Wise Sheet Grouping');
                  } else {
                    onSelectTruckTab(truckNo);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : isStarter
                    ? 'border border-dashed border-slate-300 bg-slate-100/70 text-slate-400 hover:border-blue-300 hover:text-slate-600'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700'
                }`}
              >
                {isStarter ? (
                  <Lock className="h-3 w-3 text-slate-400" />
                ) : (
                  <Truck className="h-3.5 w-3.5 opacity-80" />
                )}
                <span className="font-mono">{truckNo}</span>
                <span
                  className={`rounded px-1.5 text-[10px] tabular-nums ${
                    active ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
                {isStarter && (
                  <span className="rounded bg-blue-100 px-1 text-[9px] font-bold text-blue-700">
                    PRO
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="text-xs text-slate-500">
          <span className="font-medium text-slate-700">Human-in-the-Loop:</span> Click any cell to edit OCR values or mid-month diesel rates inline
        </div>
      </div>

      {/* Empty State */}
      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <FileSpreadsheet className="h-7 w-7" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-800">
            No Delivery Challans in Current Monthly Ledger
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Drag and drop DC slip images above to extract fields via Gemini 2.5 Flash Vision, or load 8 anonymized sample DCs to test Truck-wise Excel &amp; PDF billing immediately.
          </p>
          <button
            type="button"
            onClick={onLoadSampleDCs}
            className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700"
          >
            Load 8 Sample DCs Now
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-900 text-[11px] font-bold uppercase tracking-wider text-slate-100">
                <th className="py-3 pl-4 pr-2 text-center w-10">S.#</th>
                <th className="px-2 py-3 w-32">Date</th>
                <th className="px-2 py-3 w-28">Truck #</th>
                <th className="px-2 py-3 w-32">Location</th>
                <th className="px-2 py-3 w-32">D.C #</th>
                <th className="px-2 py-3 w-28">Item / Size</th>
                <th className="px-2 py-3 text-right w-24">Pakg Qty</th>
                <th className="px-2 py-3 text-right w-28">Weight (kg)</th>
                <th className="px-2 py-3 text-right w-24">Rate / kg</th>
                <th className="px-2 py-3 text-right w-32">Freight in Rs</th>
                <th className="px-2 py-3 text-right w-28">
                  SRB Tax {taxPercentage}%
                </th>
                <th className="px-3 py-3 text-right w-36">TOTAL (Rs)</th>
                <th className="py-3 pl-2 pr-4 text-center w-20">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleRows.map((row, idx) => {
                const dcClean = String(row.dc_no || '').trim();
                const isDup = !isStarter && dcClean && duplicateDcSet.has(dcClean);
                const weight = Number(row.weight) || 0;
                const rate = Number(row.rate) || 0;
                const freight = weight * rate;
                const tax = freight * ((Number(taxPercentage) || 0) / 100);
                const rowTotal = freight + tax;

                return (
                  <tr
                    key={row.id}
                    className={`transition ${
                      isDup
                        ? 'bg-rose-50/90 hover:bg-rose-100/70'
                        : idx % 2 === 1
                        ? 'bg-slate-50/50 hover:bg-blue-50/30'
                        : 'bg-white hover:bg-blue-50/30'
                    }`}
                  >
                    <td className="py-2 pl-4 pr-2 text-center font-mono text-slate-400 tabular-nums">
                      {idx + 1}
                    </td>

                    {/* Date */}
                    <td className="px-1.5 py-1.5">
                      <input
                        type="date"
                        value={row.date}
                        onChange={(e) => onUpdateRow(row.id, 'date', e.target.value)}
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 font-mono text-xs tabular-nums text-slate-800 hover:border-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Truck # */}
                    <td className="px-1.5 py-1.5">
                      <input
                        type="text"
                        value={row.truck_no}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'truck_no', e.target.value.toUpperCase())
                        }
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 font-mono text-xs font-bold uppercase text-slate-900 hover:border-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Location */}
                    <td className="px-1.5 py-1.5">
                      <input
                        type="text"
                        value={row.location}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'location', e.target.value.toUpperCase())
                        }
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium uppercase text-slate-700 hover:border-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* D.C # with Duplicate Alert Badge */}
                    <td className="px-1.5 py-1.5">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={row.dc_no}
                          onChange={(e) => onUpdateRow(row.id, 'dc_no', e.target.value)}
                          className={`w-full rounded border px-1.5 py-1 font-mono text-xs font-semibold tabular-nums focus:bg-white focus:outline-none ${
                            isDup
                              ? 'border-rose-400 bg-white text-rose-700 focus:border-rose-600'
                              : 'border-transparent bg-transparent text-slate-800 hover:border-slate-300 focus:border-blue-600'
                          }`}
                        />
                        {isDup && (
                          <span
                            className="shrink-0 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white"
                            title="Duplicate D.C # detected"
                          >
                            DUP
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Item Type / Size */}
                    <td className="px-1.5 py-1.5">
                      <input
                        type="text"
                        value={row.item_size}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'item_size', e.target.value.toUpperCase())
                        }
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold uppercase text-slate-700 hover:border-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Pakg Qty */}
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        value={row.pkg_qty}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'pkg_qty', parseInt(e.target.value, 10) || 0)
                        }
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-right font-mono text-xs tabular-nums text-slate-800 hover:border-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Weight (kg) */}
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        step="10"
                        value={row.weight}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'weight', parseFloat(e.target.value) || 0)
                        }
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 hover:border-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Editable Per-Row Rate / kg */}
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        step="0.001"
                        value={row.rate}
                        onChange={(e) =>
                          onUpdateRow(row.id, 'rate', parseFloat(e.target.value) || 0)
                        }
                        className="w-full rounded border border-slate-200 bg-blue-50/40 px-1.5 py-1 text-right font-mono text-xs font-bold tabular-nums text-blue-900 hover:border-blue-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </td>

                    {/* Freight in Rs (Calculated) */}
                    <td className="px-2 py-2 text-right font-mono text-xs tabular-nums text-slate-700">
                      {fmtCurrency(freight)}
                    </td>

                    {/* SRB TAX 15% (Calculated) */}
                    <td className="px-2 py-2 text-right font-mono text-xs tabular-nums text-slate-600">
                      {fmtCurrency(tax)}
                    </td>

                    {/* Row TOTAL (Calculated) */}
                    <td className="px-3 py-2 text-right font-mono text-xs font-bold tabular-nums text-slate-950">
                      {fmtCurrency(rowTotal)}
                    </td>

                    {/* Row Actions */}
                    <td className="py-1.5 pl-2 pr-4 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onDuplicateRow(row)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-600"
                          title="Clone row (also useful to test Duplicate DC warning)"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRow(row.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* Sheet-Level Sub-Total Footer Row inside Table */}
              <tr className="border-t-2 border-slate-300 bg-slate-100 font-bold text-slate-900">
                <td colSpan={6} className="px-4 py-3 text-right text-xs uppercase tracking-wider">
                  {activeTruckTab === 'TOTAL' || isStarter
                    ? `Consolidated TOTAL (${visibleRows.length} DCs)`
                    : `Truck ${activeTruckTab} Sub-Total (${visibleRows.length} DCs)`}
                </td>
                <td className="px-2 py-3 text-right font-mono tabular-nums">
                  {viewTotals.qty.toLocaleString()}
                </td>
                <td className="px-2 py-3 text-right font-mono tabular-nums">
                  {fmtCurrency(viewTotals.weight)}
                </td>
                <td className="px-2 py-3 text-right font-mono text-slate-400">—</td>
                <td className="px-2 py-3 text-right font-mono tabular-nums">
                  {fmtCurrency(viewTotals.freight)}
                </td>
                <td className="px-2 py-3 text-right font-mono tabular-nums">
                  {fmtCurrency(viewTotals.tax)}
                </td>
                <td className="px-3 py-3 text-right font-mono text-sm tabular-nums text-slate-950">
                  {fmtCurrency(viewTotals.total)}
                </td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
