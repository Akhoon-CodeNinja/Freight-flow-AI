import React, { useRef } from 'react';
import {
  Building2,
  Upload,
  X,
  Lock,
  Sliders,
  Check,
  Calendar,
  Briefcase,
} from 'lucide-react';
import { CLIENT_PROFILES } from '../constants/demoData';

export default function BillSetupPanel({
  config,
  onChangeConfig,
  planTier,
  onRequireUpgrade,
  weightTiersEnabled,
  onToggleWeightTiers,
  weightTiers,
  onChangeWeightTier,
  onApplyWeightTiersToRows,
  onApplyDefaultRateToAll,
}) {
  const logoInputRef = useRef(null);
  const isEnterprise = planTier === 'enterprise';

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onChangeConfig({ logo_base64: reader.result });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSelectClientProfile = (e) => {
    const profileId = e.target.value;
    const found = CLIENT_PROFILES.find((p) => p.id === profileId);
    if (found) {
      onChangeConfig({
        client_name: found.client_name,
        default_rate: found.default_rate,
        tax_percentage: found.tax_percentage,
        advance_fuel: found.advance_fuel,
      });
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Top Invoice Preview & Brand Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-4 rounded-t-2xl">
        <div className="flex items-center gap-4">
          {/* Company Logo Preview / Upload Box */}
          <div className="relative group">
            {config.logo_base64 ? (
              <div className="relative flex h-14 w-24 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                <img
                  src={config.logo_base64}
                  alt="Company Logo"
                  className="max-h-full max-w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => onChangeConfig({ logo_base64: null })}
                  className="absolute -right-1 -top-1 rounded-full bg-rose-600 p-0.5 text-white shadow hover:bg-rose-700"
                  title="Remove logo"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="flex h-14 w-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white text-[11px] font-medium text-slate-500 transition hover:border-blue-500 hover:text-blue-600"
              >
                <Upload className="h-4 w-4" />
                <span>Add Logo</span>
              </button>
            )}
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleLogoUpload}
              className="hidden"
            />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-slate-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Monthly Freight Invoice Header
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900">
              {config.transporter_name || 'Transporter Company Name'}
            </h2>
            <p className="text-xs text-slate-500">
              Bill To: <span className="font-semibold text-slate-700">{config.client_name}</span>{' '}
              &bull; Period: <span className="tabular-nums">{config.start_date}</span> to{' '}
              <span className="tabular-nums">{config.end_date}</span>
            </p>
          </div>
        </div>

        {/* Enterprise Multi-Client Profile Quick Switcher */}
        <div className="flex items-center gap-2">
          {isEnterprise ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5">
              <Briefcase className="h-4 w-4 text-emerald-700" />
              <label className="text-xs font-semibold text-emerald-900">Client Profile:</label>
              <select
                onChange={handleSelectClientProfile}
                defaultValue=""
                className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                <option value="" disabled>
                  Switch Saved Client...
                </option>
                {CLIENT_PROFILES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.client_name} (Rs {p.default_rate}/kg)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onRequireUpgrade('enterprise', 'Multi-Client Corporate Profiles')}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/40"
            >
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <span>Saved Client Profiles</span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                ENTERPRISE
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Form Inputs Grid */}
      <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Transporter Company Name
          </label>
          <input
            type="text"
            value={config.transporter_name}
            onChange={(e) => onChangeConfig({ transporter_name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            placeholder="e.g. Abasin Fleet & Logistics"
          />
        </div>

        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Manufacturer / Client Name
          </label>
          <input
            type="text"
            value={config.client_name}
            onChange={(e) => onChangeConfig({ client_name: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            placeholder="e.g. Indus Porcelain & Tiles Ltd."
          />
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-slate-400" /> Bill Start Date
          </label>
          <input
            type="date"
            value={config.start_date}
            onChange={(e) => onChangeConfig({ start_date: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-slate-400" /> Bill End Date
          </label>
          <input
            type="date"
            value={config.end_date}
            onChange={(e) => onChangeConfig({ end_date: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Company Registration / SRB Subtitle
          </label>
          <input
            type="text"
            value={config.transporter_subtitle}
            onChange={(e) => onChangeConfig({ transporter_subtitle: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
            placeholder="NTN / SRB Registration & Head Office"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-600">Default Rate / kg (Rs)</label>
            <button
              type="button"
              onClick={onApplyDefaultRateToAll}
              className="text-[11px] font-semibold text-blue-600 hover:underline"
              title="Apply this rate to all current ledger rows"
            >
              Apply All
            </button>
          </div>
          <input
            type="number"
            step="0.001"
            value={config.default_rate}
            onChange={(e) => onChangeConfig({ default_rate: parseFloat(e.target.value) || 0 })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            SRB Sales Tax (%)
          </label>
          <input
            type="number"
            step="0.5"
            value={config.tax_percentage}
            onChange={(e) => onChangeConfig({ tax_percentage: parseFloat(e.target.value) || 0 })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        {/* Weight-Based Rate Tiers Control (Enterprise Gated) */}
        <div className="lg:col-span-2 flex flex-col justify-end">
          {isEnterprise ? (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-emerald-700" />
                <div>
                  <p className="text-xs font-bold text-emerald-950">Weight-Based Rate Tiers</p>
                  <p className="text-[11px] text-emerald-700">Auto-assigns Rs/kg bracket by shipment weight</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleWeightTiers}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  weightTiersEnabled
                    ? 'bg-emerald-700 text-white'
                    : 'border border-emerald-300 bg-white text-emerald-800'
                }`}
              >
                {weightTiersEnabled ? 'Enabled' : 'Enable'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onRequireUpgrade('enterprise', 'Automated Weight-Based Rate Tiers')}
              className="flex h-[42px] w-full items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 text-left transition hover:border-emerald-400 hover:bg-emerald-50/30"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Lock className="h-3.5 w-3.5 text-slate-400" />
                Weight-Based Rate Tiers (0–5t / 5–12t / 12t+)
              </span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                ENTERPRISE
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Expanded Weight-Based Rate Tiers Editor when Enterprise + Enabled */}
      {isEnterprise && weightTiersEnabled && (
        <div className="border-t border-emerald-100 bg-emerald-50/40 px-5 py-3.5 rounded-b-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {weightTiers.map((tier, idx) => (
                <div
                  key={tier.id}
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs"
                >
                  <span className="font-semibold text-slate-600 tabular-nums">
                    {tier.min_weight.toLocaleString()}–
                    {tier.max_weight ? `${tier.max_weight.toLocaleString()} kg:` : '∞ kg:'}
                  </span>
                  <span className="text-slate-400">Rs</span>
                  <input
                    type="number"
                    step="0.001"
                    value={tier.rate}
                    onChange={(e) =>
                      onChangeWeightTier(idx, parseFloat(e.target.value) || 0)
                    }
                    className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-right font-mono font-bold tabular-nums text-emerald-800 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onApplyWeightTiersToRows}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-800"
            >
              <Check className="h-3.5 w-3.5" /> Recalculate Existing Rows
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
