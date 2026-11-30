import React from 'react';
import {
  Truck,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Crown,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { PLAN_TIERS } from '../constants/demoData';

export default function TopNavBar({
  planTier,
  onSelectPlan,
  scansUsed,
  backendStatus,
  onOpenPlanModal,
}) {
  const currentPlan = PLAN_TIERS[planTier];
  const isUnlimited = !Number.isFinite(currentPlan.scanLimit);
  const usagePct = isUnlimited
    ? 18
    : Math.min(100, Math.round((scansUsed / currentPlan.scanLimit) * 100));
  const nearLimit = !isUnlimited && scansUsed >= currentPlan.scanLimit;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <Truck className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                FreightFlow <span className="text-blue-600">AI</span>
              </h1>
              <span className="hidden rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 sm:inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Gemini 2.5 Flash Vision
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Automated Delivery Challan OCR, Fleet Grouping &amp; SRB Tax Billing SaaS
            </p>
          </div>
        </div>

        {/* Right Controls: API Status + Usage Meter + SaaS Plan Switcher */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Backend & Gemini API Health Pill */}
          <div
            className={`hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              backendStatus.online && backendStatus.geminiConfigured
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : backendStatus.online
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
            title={
              backendStatus.geminiConfigured
                ? 'FastAPI connected & GEMINI_API_KEY configured in backend/.env'
                : 'Set GEMINI_API_KEY in backend/.env for live OCR, or use Load Sample DCs'
            }
          >
            {backendStatus.online && backendStatus.geminiConfigured ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Gemini Vision Ready</span>
              </>
            ) : backendStatus.online ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                <span>API Online • Add Key in .env</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                <span>Demo Offline Fallback</span>
              </>
            )}
          </div>

          {/* Live SaaS Usage Counter */}
          <div className="flex flex-col rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 min-w-[155px]">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
              <span>DCs Used</span>
              <span className={`tabular-nums ${nearLimit ? 'text-rose-600 font-bold' : 'text-slate-900'}`}>
                {scansUsed} / {isUnlimited ? '∞' : currentPlan.scanLimit}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all duration-300 ${
                  nearLimit ? 'bg-rose-600' : planTier === 'enterprise' ? 'bg-emerald-600' : 'bg-blue-600'
                }`}
                style={{ width: `${usagePct}%` }}
              />
            </div>
          </div>

          {/* SaaS Tier Switcher */}
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
            {Object.values(PLAN_TIERS).map((tier) => {
              const active = planTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => onSelectPlan(tier.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tier.id === 'enterprise' && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                  {tier.id === 'pro' && <Layers className="h-3.5 w-3.5 text-blue-400" />}
                  <span>{tier.name}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenPlanModal}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Pricing
          </button>
        </div>
      </div>
    </header>
  );
}
