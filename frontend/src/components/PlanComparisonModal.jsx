import React from 'react';
import { X, CheckCircle2, Sparkles } from 'lucide-react';
import { PLAN_TIERS } from '../constants/demoData';

export default function PlanComparisonModal({
  isOpen,
  onClose,
  currentPlan,
  highlightFeature,
  onSelectPlan,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-900 px-6 py-4 text-white">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-400" />
              <h3 className="text-base font-bold">FreightFlow AI — B2B SaaS Subscription Plans</h3>
            </div>
            {highlightFeature ? (
              <p className="mt-0.5 text-xs text-blue-300">
                Upgrade your plan to unlock <strong>{highlightFeature}</strong>
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-slate-400">
                Built for Pakistani fleet contractors &amp; industrial transport enterprises
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-3">
          {Object.values(PLAN_TIERS).map((tier) => {
            const isActive = currentPlan === tier.id;
            const isRecommended = tier.id === 'pro';
            return (
              <div
                key={tier.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  isRecommended
                    ? 'border-blue-500 bg-blue-50/30 ring-1 ring-blue-500'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900">{tier.name}</h4>
                    {isRecommended && (
                      <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        POPULAR
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xl font-extrabold text-slate-900">{tier.priceLabel}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {Number.isFinite(tier.scanLimit)
                      ? `Up to ${tier.scanLimit} DCs / month`
                      : 'Unlimited fleet DCs'}
                  </p>

                  <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectPlan(tier.id);
                    onClose();
                  }}
                  className={`mt-6 w-full rounded-xl py-2 text-xs font-bold transition ${
                    isActive
                      ? 'bg-slate-200 text-slate-700'
                      : tier.id === 'enterprise'
                      ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isActive ? 'Current Active Plan' : `Switch to ${tier.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
