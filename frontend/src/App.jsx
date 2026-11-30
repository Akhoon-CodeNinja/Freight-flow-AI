import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Upload,
  FileSpreadsheet,
  FileText,
  Trash2,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Truck,
  ShieldCheck,
  LogOut,
  LayoutDashboard,
  FilePlus2,
  Building2,
  Settings,
  Eye,
  EyeOff,
  Menu,
  X,
  Scale,
  Receipt,
  Fuel,
  Wallet,
  RefreshCw,
  UserCheck,
  Save,
  CalendarRange,
  Users,
} from 'lucide-react';
import { PLAN_TIERS } from './constants/demoData';
import {
  checkBackendHealth,
  downloadExportFile,
  extractDCFromFile,
  fetchSampleDCs,
} from './services/api';

function formatMoney(value) {
  return Number(value || 0).toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getCurrentMonthBounds() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const pad = (n) => String(n).padStart(2, '0');
  const lastDay = new Date(year, month + 1, 0).getDate();
  const monthLabel = now.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  return {
    start: `${year}-${pad(month + 1)}-01`,
    end: `${year}-${pad(month + 1)}-${pad(lastDay)}`,
    monthLabel,
  };
}

function formatMonthYearFromIso(isoDate, fallbackLabel) {
  const match = String(isoDate || '').match(/^(\d{4})-(\d{2})/);
  if (!match) return fallbackLabel;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  if (Number.isNaN(d.getTime())) return fallbackLabel;
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function normalizeIsoDate(rawDate) {
  const str = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return str;
}

/**
 * Matches a DC date (`YYYY-MM-DD`) against the manager's Date-Wise Rate Schedule.
 * Checks later-added periods first if ranges overlap, and falls back to Period 1's rate if out of range.
 */
function matchRateFromPeriods(dcDateRaw, ratePeriods, fallbackRate = 1.939) {
  const firstPeriodRate = Number(ratePeriods?.[0]?.rate);
  const safeFallback =
    Number.isFinite(firstPeriodRate) && firstPeriodRate > 0
      ? firstPeriodRate
      : Number(fallbackRate) || 1.939;

  const dcDate = normalizeIsoDate(dcDateRaw);
  if (!dcDate || !Array.isArray(ratePeriods) || ratePeriods.length === 0) {
    return safeFallback;
  }

  for (let i = ratePeriods.length - 1; i >= 0; i -= 1) {
    const p = ratePeriods[i];
    const from = normalizeIsoDate(p.from_date);
    const to = normalizeIsoDate(p.to_date);
    const pRate = Number(p.rate);
    if (!Number.isFinite(pRate) || pRate <= 0) continue;

    const afterStart = !from || dcDate >= from;
    const beforeEnd = !to || dcDate <= to;
    if (afterStart && beforeEnd) {
      return pRate;
    }
  }

  return safeFallback;
}

function computeTierRate(weight, tiers, fallbackRate) {
  const wt = Number(weight) || 0;
  for (const t of tiers) {
    const minOk = wt >= (Number(t.min_weight) || 0);
    const maxOk = t.max_weight === null || wt <= Number(t.max_weight);
    if (minOk && maxOk && Number(t.rate) > 0) return Number(t.rate);
  }
  return Number(fallbackRate) || 1.939;
}

const CARD_28 = 'rounded-[28px] bg-white shadow-[0_2px_10px_rgba(16,40,64,0.06)]';
const CARD_24 = 'rounded-[24px] bg-white shadow-[0_2px_10px_rgba(16,40,64,0.06)]';
const INPUT_FIELD =
  'h-[54px] w-full rounded-[16px] border-2 border-[#DCE1E7] bg-white px-4 text-[18px] text-[#10141A] placeholder:text-[#3D4651]/45 transition focus:border-[#2EA8E6] focus:outline-none';

const TIER_OPTIONS = [
  {
    id: 'starter',
    title: 'Starter',
    priceLabel: 'Free',
    quotaLabel: '30 DCs',
    recommended: false,
    perks: [
      'Up to 30 Delivery Challan scans / month',
      'Consolidated monthly bill ledger',
      'Branded PDF Invoice download',
    ],
  },
  {
    id: 'pro',
    title: 'Pro Fleet',
    priceLabel: 'PKR 5,000/mo',
    quotaLabel: '500 DCs',
    recommended: true,
    perks: [
      'Up to 500 Delivery Challan scans / month',
      'Multi-sheet Excel (.xlsx) with live formulas',
      'Automatic Truck-wise tabs & duplicate D.C # alert',
      'Advance Fuel + SRB sales tax deduction',
    ],
  },
  {
    id: 'enterprise',
    title: 'Enterprise',
    priceLabel: 'PKR 15,000/mo',
    quotaLabel: 'Unlimited',
    recommended: false,
    perks: [
      'Unlimited monthly Delivery Challan scans',
      'Multi-Client directory & contracted rate profiles',
      'Automated Weight-Based Freight Rate Tiers',
    ],
  },
];

const MANAGER_NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'builder', label: 'Create / Edit Bill', icon: FilePlus2 },
  { id: 'fleet', label: 'Fleet & Trucks', icon: Truck },
  { id: 'clients', label: 'Clients & Rates', icon: Building2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const CLERK_NAV_ITEMS = [{ id: 'builder', label: 'Upload DCs', icon: Upload }];

const INITIAL_BOUNDS = getCurrentMonthBounds();

const EMPTY_CONFIG = {
  transporter_name: '',
  transporter_subtitle: '',
  client_name: '',
  start_date: INITIAL_BOUNDS.start,
  end_date: INITIAL_BOUNDS.end,
  default_rate: 1.939,
  tax_percentage: 15,
  advance_fuel: '',
  logo_base64: null,
};

export default function App() {
  // Entry Flow: 'login' -> 'tier' (Manager only) -> 'app'
  const [auth, setAuth] = useState('login');
  const [role, setRole] = useState('manager'); // 'manager' | 'clerk'
  const [planTier, setPlanTier] = useState('pro');

  // Login State (pre-fills based on selected Role Pill)
  const [loginEmail, setLoginEmail] = useState('manager@abasinlogistics.pk');
  const [loginPassword, setLoginPassword] = useState('••••••••••••');
  const [showPassword, setShowPassword] = useState(false);

  // Main SaaS App Navigation
  const [activeNav, setActiveNav] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [billStep, setBillStep] = useState(1);

  // Clerk -> Manager Approval State
  const [clerkSubmittedBanner, setClerkSubmittedBanner] = useState(false);
  const [pendingManagerApprovalCount, setPendingManagerApprovalCount] = useState(0);

  // Core Bill & Company Configuration
  const [config, setConfig] = useState(EMPTY_CONFIG);
  const [officeAddress, setOfficeAddress] = useState('');
  const [currencyCode, setCurrencyCode] = useState('PKR');
  const [duplicateWarningEnabled, setDuplicateWarningEnabled] = useState(true);

  // Step 1: Multiple Date-Based Freight Rate Periods
  const [ratePeriods, setRatePeriods] = useState([
    {
      id: 'rp-initial',
      from_date: INITIAL_BOUNDS.start,
      to_date: INITIAL_BOUNDS.end,
      rate: 1.939,
    },
  ]);

  const [rows, setRows] = useState([]);
  const [scansUsed, setScansUsed] = useState(0);
  const [activeTruckTab, setActiveTruckTab] = useState('ALL');
  const [savedInvoices, setSavedInvoices] = useState([]);

  // Fleet & Client Directories
  const [fleet, setFleet] = useState([]);
  const [showAddTruck, setShowAddTruck] = useState(false);
  const [newTruckForm, setNewTruckForm] = useState({
    truck_no: '',
    driver_name: '',
    capacity: '',
  });

  const [clients, setClients] = useState([]);
  const [showAddClient, setShowAddClient] = useState(false);
  const [newClientForm, setNewClientForm] = useState({
    client_name: '',
    srb_reg: '',
    route: '',
    default_rate: '',
    advance_fuel: '',
  });

  // Optional Weight-Based Rate Tiers
  const [weightTiersEnabled, setWeightTiersEnabled] = useState(false);
  const [weightTiers, setWeightTiers] = useState([
    { id: 'wt-1', label: '0 – 5,000 kg', min_weight: 0, max_weight: 5000, rate: '' },
    { id: 'wt-2', label: '5,001 – 12,000 kg', min_weight: 5001, max_weight: 12000, rate: '' },
    { id: 'wt-3', label: '12,000+ kg', min_weight: 12001, max_weight: null, rate: '' },
  ]);

  // Upload, Export & System Health States
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [scanProgress, setScanProgress] = useState(null);
  const [lastFailedFile, setLastFailedFile] = useState(null);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [toast, setToast] = useState(null);
  const [healthInfo, setHealthInfo] = useState({
    checking: false,
    online: false,
    geminiReady: false,
    model: '',
    latencyMs: null,
  });

  const logoInputRef = useRef(null);
  const settingsLogoRef = useRef(null);
  const slipInputRef = useRef(null);

  const isClerk = role === 'clerk';
  const navItems = isClerk ? CLERK_NAV_ITEMS : MANAGER_NAV_ITEMS;

  const notify = useCallback((type, text, retryFile = null) => {
    setToast({ type, text });
    setLastFailedFile(retryFile);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const runHealthCheck = useCallback(
    async (showFeedback = false) => {
      setHealthInfo((prev) => ({ ...prev, checking: true }));
      const t0 = performance.now();
      try {
        const res = await checkBackendHealth();
        const ms = Math.round(performance.now() - t0);
        setHealthInfo({
          checking: false,
          online: true,
          geminiReady: Boolean(res?.gemini_configured),
          model: res?.model || '',
          latencyMs: ms,
        });
        if (showFeedback) {
          notify(
            'success',
            res?.gemini_configured
              ? `Connected to FastAPI & Gemini Vision (${ms} ms).`
              : `FastAPI online (${ms} ms). Configure GEMINI_API_KEY in backend/.env for AI scanning.`
          );
        }
      } catch {
        setHealthInfo({
          checking: false,
          online: false,
          geminiReady: false,
          model: '',
          latencyMs: null,
        });
        if (showFeedback) {
          notify('error', 'Cannot reach FastAPI backend on port 8000.');
        }
      }
    },
    [notify]
  );

  useEffect(() => {
    runHealthCheck(false);
  }, [runHealthCheck]);

  const currentPlan = PLAN_TIERS[planTier];
  const isStarter = planTier === 'starter';
  const limitLabel = Number.isFinite(currentPlan.scanLimit)
    ? currentPlan.scanLimit
    : '∞';

  const managerGreetingName = useMemo(() => {
    if ((config.transporter_name || '').trim()) {
      return config.transporter_name.trim();
    }
    const mailPrefix = (loginEmail || '').split('@')[0].trim();
    if (mailPrefix) {
      return mailPrefix.charAt(0).toUpperCase() + mailPrefix.slice(1);
    }
    return 'Manager';
  }, [config.transporter_name, loginEmail]);

  const activeLedgerMonthLabel = useMemo(() => {
    const sampleDate = rows[0]?.date || config.start_date;
    return formatMonthYearFromIso(sampleDate, INITIAL_BOUNDS.monthLabel);
  }, [rows, config.start_date]);

  const updateConfig = (patch) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      setRatePeriods((curr) => {
        if (curr.length !== 1) return curr;
        return [
          {
            ...curr[0],
            from_date: patch.start_date !== undefined ? patch.start_date : curr[0].from_date,
            to_date: patch.end_date !== undefined ? patch.end_date : curr[0].to_date,
          },
        ];
      });
      return next;
    });
  };

  // Select Role Pill on Login Screen
  const handleSelectLoginRole = (nextRole) => {
    setRole(nextRole);
    setLoginEmail(
      nextRole === 'clerk'
        ? 'clerk@abasinlogistics.pk'
        : 'manager@abasinlogistics.pk'
    );
    if (!loginPassword) {
      setLoginPassword('••••••••••••');
    }
  };

  // Switch from Clerk Workspace -> Manager Login (preserving uploaded slips!)
  const handleSwitchToManager = () => {
    setRole('manager');
    setLoginEmail('manager@abasinlogistics.pk');
    setLoginPassword('••••••••••••');
    setMobileMenuOpen(false);
    setToast(null);
    setAuth('login');
  };

  // Date-Wise Rate Period Handlers
  const handleUpdateRatePeriod = (id, field, value) => {
    setRatePeriods((prev) =>
      prev.map((p, idx) => {
        if (p.id !== id) return p;
        const updated = { ...p, [field]: value };
        if (idx === 0 && field === 'rate') {
          setConfig((c) => ({ ...c, default_rate: value }));
        }
        return updated;
      })
    );
  };

  const handleAddRatePeriod = () => {
    setRatePeriods((prev) => {
      const last = prev[prev.length - 1];
      const baseRate = last?.rate ?? config.default_rate ?? 1.939;
      return [
        ...prev,
        {
          id: `rp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          from_date: last?.to_date || config.start_date,
          to_date: config.end_date,
          rate: baseRate,
        },
      ];
    });
  };

  const handleDeleteRatePeriod = (id) => {
    setRatePeriods((prev) => (prev.length <= 1 ? prev : prev.filter((p) => p.id !== id)));
  };

  const resolveRateForDC = useCallback(
    (dcDate, dcWeight = 0) => {
      const dateMatchedRate = matchRateFromPeriods(
        dcDate,
        ratePeriods,
        config.default_rate
      );
      if (weightTiersEnabled) {
        const tierRate = computeTierRate(dcWeight, weightTiers, dateMatchedRate);
        if (tierRate > 0) return tierRate;
      }
      return dateMatchedRate;
    },
    [ratePeriods, config.default_rate, weightTiersEnabled, weightTiers]
  );

  const handleApplyScheduleToExistingDCs = () => {
    if (rows.length === 0) {
      notify(
        'info',
        'Date-wise rate schedule saved. Rates will apply automatically when DCs are added.'
      );
      return;
    }
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        rate: resolveRateForDC(r.date, r.weight),
      }))
    );
    notify(
      'success',
      `Applied date-wise freight rates across ${rows.length} Delivery Challans.`
    );
  };

  // Unique trucks in active ledger
  const truckTabs = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      const key = (r.truck_no || '').trim().toUpperCase();
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map.entries()).map(([truckNo, count]) => ({ truckNo, count }));
  }, [rows]);

  // Duplicate D.C # detection
  const duplicateDcNumbers = useMemo(() => {
    const counts = new Map();
    const dups = new Set();
    for (const r of rows) {
      const dc = String(r.dc_no || '').trim();
      if (!dc) continue;
      counts.set(dc, (counts.get(dc) || 0) + 1);
      if (counts.get(dc) > 1) dups.add(dc);
    }
    return dups;
  }, [rows]);

  const visibleRows = useMemo(() => {
    if (activeTruckTab === 'ALL' || (!isClerk && isStarter)) return rows;
    return rows.filter(
      (r) => (r.truck_no || '').trim().toUpperCase() === activeTruckTab
    );
  }, [rows, activeTruckTab, isStarter, isClerk]);

  // Live Bill Calculations (Manager only)
  const totals = useMemo(() => {
    const taxPct = Number(config.tax_percentage) || 0;
    let totalWeight = 0;
    let totalFreight = 0;
    let totalTax = 0;

    for (const r of rows) {
      const wt = Number(r.weight) || 0;
      const rt = Number(r.rate) || 0;
      const freight = wt * rt;
      const tax = freight * (taxPct / 100);
      totalWeight += wt;
      totalFreight += freight;
      totalTax += tax;
    }

    const subTotal = totalFreight + totalTax;
    const fuelPrincipal = isStarter ? 0 : Number(config.advance_fuel) || 0;
    const fuelTax = fuelPrincipal * (taxPct / 100);
    const totalFuelDeduction = fuelPrincipal + fuelTax;
    const grandTotal = subTotal - totalFuelDeduction;

    return {
      totalWeight,
      totalFreight,
      totalTax,
      subTotal,
      fuelPrincipal,
      fuelTax,
      totalFuelDeduction,
      grandTotal,
    };
  }, [rows, config.tax_percentage, config.advance_fuel, isStarter]);

  // Live Per-Truck Performance
  const fleetPerformance = useMemo(() => {
    const knownMap = new Map();
    for (const f of fleet) {
      knownMap.set(f.truck_no, {
        id: f.id,
        truck_no: f.truck_no,
        driver_name: f.driver_name || 'Unassigned Driver',
        capacity: f.capacity || 'Standard Carrier',
        trips: 0,
        weight: 0,
        revenue: 0,
      });
    }

    for (const r of rows) {
      const reg = (r.truck_no || '').trim().toUpperCase();
      if (!reg) continue;
      if (!knownMap.has(reg)) {
        knownMap.set(reg, {
          id: `auto-${reg}`,
          truck_no: reg,
          driver_name: 'Unassigned Driver',
          capacity: 'Standard Carrier',
          trips: 0,
          weight: 0,
          revenue: 0,
        });
      }
      const entry = knownMap.get(reg);
      const wt = Number(r.weight) || 0;
      const rt = Number(r.rate) || 0;
      entry.trips += 1;
      entry.weight += wt;
      entry.revenue += wt * rt;
    }

    const list = Array.from(knownMap.values());
    const maxWeight = Math.max(1, ...list.map((i) => i.weight));
    return list.map((item) => ({
      ...item,
      weightPct:
        item.weight > 0 ? Math.max(6, Math.round((item.weight / maxWeight) * 100)) : 0,
    }));
  }, [fleet, rows]);

  const handlePlanChange = (nextPlan) => {
    setPlanTier(nextPlan);
    if (nextPlan === 'starter') {
      setActiveTruckTab('ALL');
    }
  };

  // Login Submit with RBAC Routing
  const handleLoginSubmit = (e) => {
    e.preventDefault();
    if (!(loginEmail || '').trim() || !loginPassword) {
      notify('error', 'Please enter your email and password.');
      return;
    }
    setToast(null);

    if (role === 'clerk') {
      // Data Entry Clerk skips Plan Selection and opens directly into Slip Upload Workspace
      setClerkSubmittedBanner(false);
      setActiveNav('builder');
      setBillStep(2);
      setAuth('app');
    } else {
      // Manager proceeds to Plan Selection -> Full SaaS Workspace
      setAuth('tier');
    }
  };

  const navigateTo = (navId) => {
    if (isClerk && navId !== 'builder') return;
    setActiveNav(navId);
    setMobileMenuOpen(false);
  };

  const handleStartFreshBill = () => {
    setRows([]);
    setClerkSubmittedBanner(false);
    setPendingManagerApprovalCount(0);
    setActiveTruckTab('ALL');
    setBillStep(1);
    navigateTo('builder');
  };

  const handleClerkSubmitForApproval = () => {
    if (rows.length === 0) {
      notify('error', 'Please upload or enter at least one Delivery Challan slip first.');
      return;
    }
    setClerkSubmittedBanner(true);
    setPendingManagerApprovalCount(rows.length);
    notify(
      'success',
      `Submitted ${rows.length} slips for Manager approval.`
    );
  };

  const buildExportPayload = (targetConfig = config, targetRows = rows) => ({
    config: {
      transporter_name:
        (targetConfig.transporter_name || '').trim() || 'Freight Transport Company',
      transporter_subtitle:
        (targetConfig.transporter_subtitle || '').trim() ||
        (officeAddress || '').trim() ||
        'Freight & Logistics Billing Statement',
      client_name: (targetConfig.client_name || '').trim() || 'Client Account',
      start_date: targetConfig.start_date || INITIAL_BOUNDS.start,
      end_date: targetConfig.end_date || INITIAL_BOUNDS.end,
      default_rate: Number(ratePeriods[0]?.rate ?? targetConfig.default_rate) || 1.939,
      tax_percentage: Number(targetConfig.tax_percentage) || 0,
      advance_fuel: Number(targetConfig.advance_fuel) || 0,
      logo_base64: targetConfig.logo_base64 || null,
      plan_tier: planTier,
    },
    rows: targetRows.map((r) => ({
      id: r.id,
      date: r.date || INITIAL_BOUNDS.start,
      truck_no: (r.truck_no || 'UNASSIGNED').trim().toUpperCase(),
      location: (r.location || '-').trim().toUpperCase(),
      dc_no: String(r.dc_no || ''),
      item_size: (r.item_size || '-').trim().toUpperCase(),
      pkg_qty: parseInt(r.pkg_qty, 10) || 0,
      weight: parseFloat(r.weight) || 0,
      rate: parseFloat(r.rate) || 0,
    })),
  });

  const handleSaveInvoiceSnapshot = () => {
    if (isClerk) return;
    if (rows.length === 0) {
      notify('error', 'Add at least one Delivery Challan row before saving.');
      return;
    }
    const snapshot = {
      id: `inv-${Date.now()}`,
      client_name: (config.client_name || '').trim() || 'Unnamed Client',
      start_date: config.start_date,
      end_date: config.end_date,
      dcs: rows.length,
      totalWeight: totals.totalWeight,
      grandTotal: totals.grandTotal,
      savedConfig: { ...config },
      savedRatePeriods: ratePeriods.map((p) => ({ ...p })),
      savedRows: rows.map((r) => ({ ...r })),
    };
    setSavedInvoices((prev) => [snapshot, ...prev]);
    setPendingManagerApprovalCount(0);
    notify('success', `Saved bill for ${snapshot.client_name} to Dashboard.`);
  };

  // Logo Upload
  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateConfig({ logo_base64: reader.result });
      notify('success', 'Company logo uploaded.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Upload & Extract DC Slips via `/api/extract-dc` with strict try/catch/finally cleanup
  const handleSlipUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0 || uploading) return;

    if (!isClerk && scansUsed + files.length > currentPlan.scanLimit) {
      notify(
        'error',
        `Monthly limit of ${currentPlan.scanLimit} DCs reached on ${currentPlan.name}. Upgrade in Settings to scan more.`
      );
      return;
    }

    setUploading(true);
    setClerkSubmittedBanner(false);
    setLastFailedFile(null);

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setScanProgress({ current: i + 1, total: files.length, name: file.name });

        // eslint-disable-next-line no-await-in-loop
        const extracted = await extractDCFromFile(file);

        const normalizedDate = normalizeIsoDate(extracted?.date) || config.start_date;
        const wt = Number(extracted?.weight) || 0;
        const truckNormalized = String(extracted?.truck_no || '')
          .trim()
          .toUpperCase();
        const matchedRate = resolveRateForDC(normalizedDate, wt);

        const newRow = {
          id: `dc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: normalizedDate,
          truck_no: truckNormalized,
          location: String(extracted?.location || '')
            .trim()
            .toUpperCase(),
          dc_no: String(extracted?.dc_no || '').trim(),
          item_size: String(extracted?.item_size || '')
            .trim()
            .toUpperCase(),
          pkg_qty: parseInt(extracted?.pkg_qty, 10) || 0,
          weight: wt,
          rate: matchedRate,
        };

        setRows((prev) => [...prev, newRow]);
        setScansUsed((prev) => prev + 1);

        if (truckNormalized) {
          setFleet((prev) => {
            if (prev.some((t) => t.truck_no === truckNormalized)) return prev;
            return [
              ...prev,
              {
                id: `trk-${Date.now()}`,
                truck_no: truckNormalized,
                driver_name: '',
                capacity: '',
              },
            ];
          });
        }

        notify(
          'success',
          isClerk
            ? `Extracted D.C #${newRow.dc_no || 'Slip'} (${newRow.truck_no || 'Truck'} • ${wt.toLocaleString()} kg)`
            : `Added D.C #${newRow.dc_no || 'Slip'} (${newRow.truck_no || 'Truck'} • Rate ${matchedRate})`
        );
      }
    } catch (err) {
      const failed = files[0] || null;
      notify(
        'error',
        err?.message || 'Could not extract Delivery Challan photo. Please try again.',
        failed
      );
    } finally {
      setUploading(false);
      setScanProgress(null);
    }
  };

  // Load 8 Sample DCs & match each DC date against defined Date-Wise Rate Periods
  const handleLoadSampleClick = async () => {
    if (isLoadingSample) return;
    setIsLoadingSample(true);
    setClerkSubmittedBanner(false);
    try {
      const res = await fetchSampleDCs();
      if (res?.rows?.length) {
        updateConfig({
          transporter_name: config.transporter_name || res.config.transporter_name,
          transporter_subtitle:
            config.transporter_subtitle || res.config.transporter_subtitle,
          client_name: config.client_name || res.config.client_name,
          start_date: res.config.start_date,
          end_date: res.config.end_date,
          tax_percentage: res.config.tax_percentage,
          advance_fuel:
            config.advance_fuel !== '' ? config.advance_fuel : res.config.advance_fuel,
        });

        const populated = res.rows.map((r, idx) => {
          const cleanDate = normalizeIsoDate(r.date);
          const wt = Number(r.weight) || 0;
          return {
            ...r,
            id: `sample-${Date.now()}-${idx}`,
            date: cleanDate,
            rate: resolveRateForDC(cleanDate, wt),
          };
        });

        setRows(populated);
        setScansUsed((prev) => prev + populated.length);
        setActiveTruckTab('ALL');
        notify(
          'success',
          isClerk
            ? `Loaded ${populated.length} sample Delivery Challan slips.`
            : `Loaded ${populated.length} sample DCs and applied your Date-Wise Rate Schedule.`
        );
      }
    } catch (err) {
      notify('error', err?.message || 'Could not load sample DCs from backend.');
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleOpenSavedInvoice = (inv) => {
    if (isClerk) return;
    setConfig(inv.savedConfig);
    if (inv.savedRatePeriods?.length) {
      setRatePeriods(inv.savedRatePeriods.map((p) => ({ ...p })));
    }
    setRows(inv.savedRows.map((r) => ({ ...r })));
    setActiveTruckTab('ALL');
    setBillStep(2);
    navigateTo('builder');
  };

  const handleExportSavedInvoiceExcel = async (inv) => {
    if (isClerk) return;
    if (isStarter) {
      notify('info', 'Multi-sheet Excel export requires Pro Fleet or Enterprise.');
      return;
    }
    setExportingFormat(inv.id);
    try {
      const filename = await downloadExportFile(
        'excel',
        buildExportPayload(inv.savedConfig, inv.savedRows)
      );
      notify('success', `Downloaded ${filename}`);
    } catch (err) {
      notify('error', err?.message || 'Excel export failed.');
    } finally {
      setExportingFormat(null);
    }
  };

  const handleAddManualRow = () => {
    if (!isClerk && scansUsed >= currentPlan.scanLimit) {
      notify('error', `Monthly limit of ${currentPlan.scanLimit} DCs reached.`);
      return;
    }
    setClerkSubmittedBanner(false);
    const defaultTruck =
      activeTruckTab !== 'ALL' ? activeTruckTab : fleet[0]?.truck_no || '';
    const rowDate = config.start_date;
    setRows((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        date: rowDate,
        truck_no: defaultTruck,
        location: '',
        dc_no: '',
        item_size: '',
        pkg_qty: '',
        weight: '',
        rate: resolveRateForDC(rowDate, 0),
      },
    ]);
  };

  const handleEditCell = (id, field, value) => {
    if (isClerk && field === 'rate') return;
    setClerkSubmittedBanner(false);
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const updated = { ...row, [field]: value };
        if (field === 'date') {
          updated.rate = resolveRateForDC(value, updated.weight);
        } else if (field === 'weight' && weightTiersEnabled) {
          const nextRate = computeTierRate(value, weightTiers, updated.rate);
          if (nextRate > 0) updated.rate = nextRate;
        }
        return updated;
      })
    );
  };

  const handleDeleteRow = (id) => {
    setClerkSubmittedBanner(false);
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  // Export Guard: strictly disabled for Data Entry Clerk
  const handleDownloadActiveBill = async (format) => {
    if (isClerk) {
      notify('error', 'Exporting invoices is restricted to the Manager role.');
      return;
    }
    if (rows.length === 0) {
      notify('error', 'Please add at least one Delivery Challan row before exporting.');
      setBillStep(2);
      return;
    }
    if (format === 'excel' && isStarter) {
      notify(
        'info',
        'Multi-sheet Excel (.xlsx) requires Pro Fleet. Upgrade your plan in Settings to unlock.'
      );
      return;
    }

    setExportingFormat(format);
    try {
      const filename = await downloadExportFile(format, buildExportPayload());
      setPendingManagerApprovalCount(0);
      notify('success', `Downloaded ${filename}`);
    } catch (err) {
      notify('error', err?.message || 'Could not generate file. Please try again.');
    } finally {
      setExportingFormat(null);
    }
  };

  // Fleet Management
  const handleCreateTruck = (e) => {
    e.preventDefault();
    const reg = (newTruckForm.truck_no || '').trim().toUpperCase();
    if (!reg) {
      notify('error', 'Please enter a truck registration number.');
      return;
    }
    if (fleet.some((t) => t.truck_no === reg)) {
      notify('error', `Truck ${reg} is already registered.`);
      return;
    }
    setFleet((prev) => [
      ...prev,
      {
        id: `trk-${Date.now()}`,
        truck_no: reg,
        driver_name: (newTruckForm.driver_name || '').trim(),
        capacity: (newTruckForm.capacity || '').trim(),
      },
    ]);
    setNewTruckForm({ truck_no: '', driver_name: '', capacity: '' });
    setShowAddTruck(false);
    notify('success', `Registered truck ${reg}.`);
  };

  const handleRemoveTruck = (id) => {
    setFleet((prev) => prev.filter((t) => t.id !== id));
  };

  // Client Directory
  const handleCreateClient = (e) => {
    e.preventDefault();
    const name = (newClientForm.client_name || '').trim();
    if (!name) {
      notify('error', 'Please enter a client company name.');
      return;
    }
    setClients((prev) => [
      ...prev,
      {
        id: `cli-${Date.now()}`,
        client_name: name,
        srb_reg: (newClientForm.srb_reg || '').trim(),
        route: (newClientForm.route || '').trim(),
        default_rate: parseFloat(newClientForm.default_rate) || 1.939,
        tax_percentage: Number(config.tax_percentage) || 15,
        advance_fuel: parseFloat(newClientForm.advance_fuel) || 0,
      },
    ]);
    setNewClientForm({
      client_name: '',
      srb_reg: '',
      route: '',
      default_rate: '',
      advance_fuel: '',
    });
    setShowAddClient(false);
    notify('success', `Added client ${name}.`);
  };

  const handleRemoveClient = (id) => {
    setClients((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSelectClientForBill = (client) => {
    updateConfig({
      client_name: client.client_name,
      default_rate: client.default_rate || 1.939,
      tax_percentage: client.tax_percentage ?? config.tax_percentage,
      advance_fuel: client.advance_fuel || '',
    });
    if (client.default_rate) {
      setRatePeriods((prev) =>
        prev.map((p, idx) => (idx === 0 ? { ...p, rate: client.default_rate } : p))
      );
    }
    setBillStep(1);
    navigateTo('builder');
    notify('success', `Selected ${client.client_name} for active bill.`);
  };

  const handleApplyWeightTiersToRows = () => {
    if (rows.length === 0) {
      notify('info', 'Weight tiers will apply automatically when DCs are added.');
      return;
    }
    setRows((prev) =>
      prev.map((r) => {
        const nextRate = computeTierRate(r.weight, weightTiers, r.rate);
        return nextRate > 0 ? { ...r, rate: nextRate } : r;
      })
    );
    notify('success', `Applied weight rate tiers to ${rows.length} rows.`);
  };

  // Usage Ring Math
  const numericLimit = Number.isFinite(currentPlan.scanLimit)
    ? currentPlan.scanLimit
    : Math.max(100, scansUsed || 100);
  const usageRatio = Number.isFinite(currentPlan.scanLimit)
    ? Math.min(1, scansUsed / numericLimit)
    : scansUsed > 0
    ? 0.25
    : 0;
  const ringRadius = 42;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - usageRatio);

  const showDupBanner =
    (isClerk || (!isStarter && duplicateWarningEnabled)) &&
    duplicateDcNumbers.size > 0;

  // ============================================================================
  // ENTRY SCREEN 1: LOGIN WITH ROLE SELECTOR PILLS (`auth === 'login'`)
  // ============================================================================
  if (auth === 'login') {
    return (
      <div className="min-h-screen bg-[#F2F4F7] px-4 py-10 text-[#10141A] font-body sm:px-6">
        <div className="mx-auto max-w-[580px] space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#DFF1FB] text-[#2EA8E6]">
                <Truck className="h-6 w-6" strokeWidth={2.4} />
              </div>
              <span className="font-display text-[24px] font-extrabold tracking-tight text-[#10141A]">
                FreightFlow AI
              </span>
            </div>
            <span className="rounded-full border-2 border-[#DCE1E7] bg-white px-4 py-1.5 font-display text-[13px] font-bold text-[#3D4651]">
              Role-Based Access
            </span>
          </div>

          <div className="rounded-[32px] bg-[#DFF1FB] p-7 sm:p-8">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#2EA8E6] ring-4 ring-[#2EA8E6]/25">
              <ShieldCheck className="h-7 w-7" strokeWidth={2.4} />
            </div>
            <h1 className="mt-4 font-display text-[28px] font-extrabold leading-tight text-[#10141A]">
              Workspace Sign In
            </h1>
            <p className="mt-1.5 text-[18px] text-[#3D4651]">
              Choose your role below—Data Entry Clerks upload slips without seeing rates, while
              Managers control pricing and invoices.
            </p>
          </div>

          {toast && (
            <div className="rounded-[20px] bg-[#991B1B] px-5 py-3 text-[16px] font-bold text-white">
              {toast.text}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-6">
            <section className={`${CARD_28} space-y-6 p-6 sm:p-8`}>
              {/* Role Selector Pills */}
              <div>
                <label className="mb-2.5 block text-[16px] font-bold text-[#3D4651]">
                  Select Access Role
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleSelectLoginRole('manager')}
                    className={`flex flex-col items-start rounded-[20px] border-2 px-4 py-3 text-left transition ${
                      role === 'manager'
                        ? 'border-[#10141A] bg-[#10141A] text-white shadow-[0_4px_12px_rgba(16,20,26,0.16)]'
                        : 'border-[#DCE1E7] bg-[#F2F4F7]/60 text-[#10141A] hover:border-[#2EA8E6]'
                    }`}
                  >
                    <span className="font-display text-[16px] font-extrabold">
                      Manager (Full Access)
                    </span>
                    <span
                      className={`text-[13px] ${
                        role === 'manager' ? 'text-[#2EA8E6] font-bold' : 'text-[#3D4651]'
                      }`}
                    >
                      Rates, SRB Tax &amp; Exports
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectLoginRole('clerk')}
                    className={`flex flex-col items-start rounded-[20px] border-2 px-4 py-3 text-left transition ${
                      role === 'clerk'
                        ? 'border-[#10141A] bg-[#10141A] text-white shadow-[0_4px_12px_rgba(16,20,26,0.16)]'
                        : 'border-[#DCE1E7] bg-[#F2F4F7]/60 text-[#10141A] hover:border-[#2EA8E6]'
                    }`}
                  >
                    <span className="font-display text-[16px] font-extrabold">
                      Data Entry Clerk
                    </span>
                    <span
                      className={`text-[13px] ${
                        role === 'clerk' ? 'text-[#2EA8E6] font-bold' : 'text-[#3D4651]'
                      }`}
                    >
                      Slip Upload Only
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-[18px] font-bold text-[#10141A]">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="manager@abasinlogistics.pk"
                  className={INPUT_FIELD}
                />
              </div>

              <div>
                <label className="mb-2 block text-[18px] font-bold text-[#10141A]">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`${INPUT_FIELD} pr-14`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-[#3D4651] hover:bg-[#F2F4F7] hover:text-[#10141A]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" />
                    ) : (
                      <Eye className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>
            </section>

            <button
              type="submit"
              className="flex h-[60px] w-full items-center justify-center gap-3 rounded-full bg-[#10141A] px-8 font-display text-[19px] font-bold text-white shadow-[0_4px_14px_rgba(16,20,26,0.18)] transition hover:opacity-95"
            >
              <span>Log In</span>
              <ArrowRight className="h-5 w-5" strokeWidth={2.6} />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ============================================================================
  // ENTRY SCREEN 2: PLAN SELECTION (`auth === 'tier'`, Manager Only)
  // ============================================================================
  if (auth === 'tier') {
    return (
      <div className="min-h-screen bg-[#F2F4F7] px-4 py-8 text-[#10141A] font-body sm:px-6">
        <div className="mx-auto max-w-[960px] space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setAuth('login')}
                aria-label="Back to login"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#10141A] shadow-[0_2px_10px_rgba(16,40,64,0.06)] hover:bg-[#DFF1FB]"
              >
                <ArrowLeft className="h-5 w-5" strokeWidth={2.5} />
              </button>
              <span className="font-display text-[23px] font-extrabold text-[#10141A]">
                FreightFlow AI
              </span>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14653E] px-4 py-1.5 font-display text-[13px] font-bold text-white">
              <CheckCircle2 className="h-4 w-4" />
              <span>Role: Manager &bull; {loginEmail}</span>
            </span>
          </div>

          <div className="rounded-[32px] bg-[#DFF1FB] p-7 sm:p-8">
            <h1 className="font-display text-[28px] font-extrabold leading-tight text-[#10141A] sm:text-[32px]">
              Choose Your SaaS Plan
            </h1>
            <p className="mt-1 text-[18px] text-[#3D4651]">
              Select your monthly billing plan. You can switch plans anytime from Settings.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3" role="radiogroup">
            {TIER_OPTIONS.map((option) => {
              const selected = planTier === option.id;
              return (
                <div
                  key={option.id}
                  role="radio"
                  aria-checked={selected}
                  tabIndex={0}
                  onClick={() => handlePlanChange(option.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handlePlanChange(option.id);
                    }
                  }}
                  className={`flex cursor-pointer flex-col justify-between rounded-[28px] bg-white p-6 sm:p-7 transition ${
                    selected
                      ? 'ring-4 ring-[#2EA8E6] shadow-[0_6px_20px_rgba(46,168,230,0.18)]'
                      : 'shadow-[0_2px_10px_rgba(16,40,64,0.06)] hover:ring-2 hover:ring-[#2EA8E6]/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-[22px] font-extrabold text-[#10141A]">
                        {option.title}
                      </span>
                      {option.recommended && (
                        <span className="rounded-full bg-[#14653E] px-3 py-1 font-display text-[12px] font-bold text-white">
                          Recommended
                        </span>
                      )}
                    </div>

                    <p className="mt-3 font-display text-[28px] font-extrabold text-[#10141A]">
                      {option.priceLabel}
                    </p>
                    <span className="mt-1 inline-block rounded-full bg-[#F2F4F7] px-3.5 py-1 font-display text-[14px] font-bold text-[#3D4651]">
                      Quota: {option.quotaLabel}
                    </span>

                    <ul className="mt-5 space-y-2.5 border-t border-[#F2F4F7] pt-5 text-[16px]">
                      {option.perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-2.5 text-[#10141A]">
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#14653E]" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className={`mt-6 flex h-[48px] items-center justify-center rounded-full font-display text-[16px] font-bold ${
                      selected
                        ? 'bg-[#10141A] text-white'
                        : 'border-2 border-[#DCE1E7] bg-white text-[#10141A]'
                    }`}
                  >
                    {selected ? 'Selected Plan' : `Select ${option.title}`}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mx-auto max-w-[540px] pt-2">
            <button
              type="button"
              onClick={() => {
                setAuth('app');
                setActiveNav('dashboard');
              }}
              className="flex h-[60px] w-full items-center justify-center gap-3 rounded-full bg-[#10141A] px-8 font-display text-[19px] font-bold text-white shadow-[0_4px_14px_rgba(16,20,26,0.18)] transition hover:opacity-95"
            >
              <span>Continue to Workspace</span>
              <ArrowRight className="h-5 w-5" strokeWidth={2.6} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // MAIN SAAS APP SHELL (`auth === 'app'`, RBAC-gated for Manager vs Clerk)
  // ============================================================================
  return (
    <div className="flex min-h-screen bg-[#F2F4F7] text-[#10141A] font-body">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-[#10141A]/40 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] shrink-0 flex-col justify-between bg-white p-5 shadow-[2px_0_16px_rgba(16,40,64,0.06)] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex items-center justify-between px-1 pb-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#DFF1FB] text-[#2EA8E6]">
                <Truck className="h-6 w-6" strokeWidth={2.4} />
              </div>
              <div>
                <span className="block font-display text-[20px] font-extrabold leading-none text-[#10141A]">
                  FreightFlow AI
                </span>
                <span className="text-[13px] font-bold text-[#3D4651]">
                  {isClerk ? 'Slip Entry Desk' : 'Fleet Billing SaaS'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-full p-1.5 text-[#3D4651] hover:bg-[#F2F4F7] lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Role Badge Pill inside Sidebar */}
          <div className="mb-4 px-1">
            <span
              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3.5 py-2 font-display text-[13px] font-extrabold ${
                isClerk
                  ? 'bg-[#DFF1FB] text-[#10141A] ring-1 ring-[#2EA8E6]'
                  : 'bg-[#14653E] text-white'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Role: {isClerk ? 'Data Entry Clerk' : 'Manager'}</span>
            </span>
          </div>

          <nav className="space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`flex h-[50px] w-full items-center justify-between rounded-full px-4 font-display text-[16px] font-bold transition ${
                    active
                      ? 'bg-[#10141A] text-white shadow-[0_4px_12px_rgba(16,20,26,0.15)]'
                      : 'text-[#3D4651] hover:bg-[#DFF1FB]/60 hover:text-[#10141A]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-5 w-5 ${active ? 'text-[#2EA8E6]' : 'text-[#3D4651]'}`}
                      strokeWidth={2.2}
                    />
                    <span>{item.label}</span>
                  </span>

                  {item.id === 'builder' && rows.length > 0 && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold tabular-nums ${
                        active ? 'bg-[#2EA8E6] text-[#10141A]' : 'bg-[#DFF1FB] text-[#10141A]'
                      }`}
                    >
                      {rows.length}
                    </span>
                  )}
                  {item.id === 'fleet' && fleetPerformance.length > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums ${
                        active ? 'bg-white/15 text-white' : 'bg-[#F2F4F7] text-[#3D4651]'
                      }`}
                    >
                      {fleetPerformance.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Section: Plan Card (Manager Only) + Switch Role / Log Out */}
        <div className="space-y-2.5 pt-6">
          {!isClerk ? (
            <div className="rounded-[24px] bg-[#F2F4F7] p-4">
              <div className="flex items-center justify-between">
                <span className="font-display text-[15px] font-extrabold text-[#10141A]">
                  {currentPlan.name}
                </span>
                <button
                  type="button"
                  onClick={() => navigateTo('settings')}
                  className="font-display text-[12px] font-bold text-[#2EA8E6] hover:underline"
                >
                  Switch
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between font-display text-[13px] font-bold text-[#3D4651] tabular-nums">
                <span>DCs Scanned</span>
                <span>
                  {scansUsed} / {limitLabel}
                </span>
              </div>

              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#DCE1E7]">
                <div
                  className="h-full rounded-full bg-[#2EA8E6] transition-all duration-300"
                  style={{ width: `${Math.round(usageRatio * 100)}%` }}
                />
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSwitchToManager}
              className="flex h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#DFF1FB] px-4 font-display text-[15px] font-bold text-[#10141A] transition hover:bg-[#2EA8E6] hover:text-white"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Switch to Manager</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setAuth('login');
              setMobileMenuOpen(false);
            }}
            className="flex h-[48px] w-full items-center justify-center gap-2 rounded-full border-2 border-[#DCE1E7] bg-white font-display text-[15px] font-bold text-[#3D4651] transition hover:border-[#10141A] hover:text-[#10141A]"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(16,40,64,0.04)] sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F2F4F7] text-[#10141A] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <span className="font-display text-[19px] font-extrabold text-[#10141A] lg:hidden">
              FreightFlow AI
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-display text-[13px] font-extrabold ${
                isClerk
                  ? 'bg-[#DFF1FB] text-[#10141A] ring-1 ring-[#2EA8E6]'
                  : 'bg-[#14653E] text-white'
              }`}
            >
              <span>Role: {isClerk ? 'Data Entry Clerk' : 'Manager'}</span>
            </span>

            {healthInfo.geminiReady && (
              <span className="hidden rounded-full bg-[#F2F4F7] px-3 py-1 font-display text-[12px] font-bold text-[#14653E] sm:inline-block">
                &bull; AI Vision Connected
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {isClerk ? (
              <>
                <button
                  type="button"
                  onClick={handleSwitchToManager}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#10141A] px-4 font-display text-[13px] font-bold text-white hover:opacity-90"
                >
                  <ShieldCheck className="h-4 w-4 text-[#2EA8E6]" />
                  <span>Switch to Manager</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAuth('login')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-[#DCE1E7] bg-white px-4 font-display text-[13px] font-bold text-[#3D4651] hover:border-[#10141A] hover:text-[#10141A]"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Log Out</span>
                </button>
              </>
            ) : (
              <span className="rounded-full border-2 border-[#DCE1E7] bg-[#F2F4F7] px-4 py-1.5 font-display text-[13px] font-bold text-[#10141A]">
                {currentPlan.name} &bull; {scansUsed}/{limitLabel} DCs
              </span>
            )}
          </div>
        </header>

        {/* Global Toast Notification */}
        {toast && (
          <div className="mx-auto mt-4 w-full max-w-[1120px] px-4 sm:px-8">
            <div
              className={`flex items-center justify-between gap-3 rounded-[22px] px-5 py-3.5 text-[16px] font-bold shadow-[0_2px_10px_rgba(16,40,64,0.08)] ${
                toast.type === 'error'
                  ? 'bg-[#991B1B] text-white'
                  : toast.type === 'success'
                  ? 'bg-[#14653E] text-white'
                  : 'bg-[#10141A] text-white'
              }`}
            >
              <span>{toast.text}</span>
              <div className="flex items-center gap-2">
                {lastFailedFile && toast.type === 'error' && (
                  <button
                    type="button"
                    onClick={() => handleSlipUpload([lastFailedFile])}
                    className="rounded-full bg-white px-3.5 py-1 font-display text-[13px] font-bold text-[#991B1B]"
                  >
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="rounded-full p-1 text-white/80 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Workspace View Container */}
        <main className="mx-auto w-full max-w-[1120px] flex-1 space-y-6 px-4 py-6 sm:px-8 sm:py-8">
          {/* ================================================================ */}
          {/* VIEW 1: MANAGER DASHBOARD (`!isClerk`)                           */}
          {/* ================================================================ */}
          {!isClerk && activeNav === 'dashboard' && (
            <>
              {pendingManagerApprovalCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[#14653E] px-6 py-4 text-white shadow-[0_4px_14px_rgba(20,101,62,0.2)]">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-6 w-6 shrink-0" />
                    <span className="font-display text-[17px] font-bold">
                      Data Entry Clerk submitted {pendingManagerApprovalCount} Delivery Challan
                      slips for {activeLedgerMonthLabel} approval.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBillStep(2);
                      navigateTo('builder');
                    }}
                    className="rounded-full bg-white px-5 py-2 font-display text-[14px] font-extrabold text-[#14653E] hover:bg-[#DFF1FB] hover:text-[#10141A]"
                  >
                    Review Rates &amp; Approve &rarr;
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-[26px] font-extrabold text-[#10141A] sm:text-[30px]">
                    Welcome, {managerGreetingName}
                  </h1>
                  <p className="mt-0.5 text-[17px] text-[#3D4651]">
                    Live summary of your active billing ledger, fleet tonnage, and saved invoices.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex h-[48px] items-center rounded-full border-2 border-[#DCE1E7] bg-white px-5 font-display text-[15px] font-bold text-[#10141A]">
                    {activeLedgerMonthLabel}
                  </span>

                  <button
                    type="button"
                    onClick={handleStartFreshBill}
                    className="inline-flex h-[52px] items-center gap-2 rounded-full bg-[#10141A] px-6 font-display text-[16px] font-bold text-white shadow-[0_4px_12px_rgba(16,20,26,0.16)] transition hover:opacity-95"
                  >
                    <Plus className="h-5 w-5 text-[#2EA8E6]" strokeWidth={2.6} />
                    <span>New Monthly Bill</span>
                  </button>
                </div>
              </div>

              {/* Sky-Blue Hero Banner */}
              <section className="flex flex-col justify-between gap-6 rounded-[32px] bg-[#DFF1FB] p-7 sm:flex-row sm:items-center sm:p-9">
                <div className="space-y-1.5">
                  <span className="inline-block rounded-full bg-white/90 px-4 py-1 font-display text-[13px] font-bold text-[#3D4651]">
                    {config.client_name
                      ? `Active Client • ${config.client_name}`
                      : 'No Active Client Selected'}
                  </span>
                  <p className="pt-2 text-[18px] font-bold text-[#3D4651]">
                    Current Bill Net Payable
                  </p>
                  <p className="font-display text-[36px] font-extrabold leading-tight tabular-nums text-[#10141A] sm:text-[42px]">
                    {currencyCode} {formatMoney(totals.grandTotal)}
                  </p>
                  <p className="text-[17px] text-[#3D4651]">
                    {rows.length > 0
                      ? `${rows.length} Delivery Challans across ${truckTabs.length} ${
                          truckTabs.length === 1 ? 'truck' : 'trucks'
                        }`
                      : 'Start a new bill or upload Delivery Challan slips to calculate totals.'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-4 self-start rounded-[26px] bg-white/95 px-6 py-4 shadow-[0_2px_10px_rgba(16,40,64,0.05)] sm:self-center">
                  <div className="relative flex h-[96px] w-[96px] items-center justify-center">
                    <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r={ringRadius}
                        fill="none"
                        stroke="#DCE1E7"
                        strokeWidth="9"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={ringRadius}
                        fill="none"
                        stroke="#2EA8E6"
                        strokeWidth="9"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <span className="absolute font-display text-[17px] font-extrabold tabular-nums text-[#10141A]">
                      {scansUsed}
                    </span>
                  </div>
                  <div>
                    <p className="font-display text-[13px] font-bold uppercase tracking-wide text-[#3D4651]">
                      DCs Scanned
                    </p>
                    <p className="font-display text-[21px] font-extrabold tabular-nums text-[#10141A]">
                      {scansUsed} / {limitLabel}
                    </p>
                    <p className="text-[14px] text-[#3D4651]">{currentPlan.name} Plan</p>
                  </div>
                </div>
              </section>

              {/* 4 Live KPI Cards */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className={`${CARD_24} p-5`}>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DFF1FB] text-[#2EA8E6]">
                    <Wallet className="h-5 w-5" strokeWidth={2.3} />
                  </div>
                  <p className="mt-3 text-[15px] font-bold text-[#3D4651]">
                    Total Freight Revenue
                  </p>
                  <p className="mt-0.5 font-display text-[22px] font-extrabold tabular-nums text-[#10141A]">
                    {currencyCode} {formatMoney(totals.totalFreight)}
                  </p>
                </div>

                <div className={`${CARD_24} p-5`}>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DFF1FB] text-[#2EA8E6]">
                    <Scale className="h-5 w-5" strokeWidth={2.3} />
                  </div>
                  <p className="mt-3 text-[15px] font-bold text-[#3D4651]">
                    Total Weight Billed
                  </p>
                  <p className="mt-0.5 font-display text-[22px] font-extrabold tabular-nums text-[#10141A]">
                    {totals.totalWeight.toLocaleString()} kg
                  </p>
                </div>

                <div className={`${CARD_24} p-5`}>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DFF1FB] text-[#2EA8E6]">
                    <Receipt className="h-5 w-5" strokeWidth={2.3} />
                  </div>
                  <p className="mt-3 text-[15px] font-bold text-[#3D4651]">
                    SRB Sales Tax ({config.tax_percentage || 0}%)
                  </p>
                  <p className="mt-0.5 font-display text-[22px] font-extrabold tabular-nums text-[#10141A]">
                    {currencyCode} {formatMoney(totals.totalTax)}
                  </p>
                </div>

                <div className={`${CARD_24} p-5`}>
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FEE2E2] text-[#991B1B]">
                    <Fuel className="h-5 w-5" strokeWidth={2.3} />
                  </div>
                  <p className="mt-3 text-[15px] font-bold text-[#3D4651]">
                    Advance Fuel Deducted
                  </p>
                  <p className="mt-0.5 font-display text-[22px] font-extrabold tabular-nums text-[#10141A]">
                    {currencyCode} {formatMoney(totals.totalFuelDeduction)}
                  </p>
                </div>
              </section>

              {/* Truck Performance Breakdown */}
              <section className={`${CARD_28} p-6 sm:p-7`}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-5">
                  <div>
                    <h2 className="font-display text-[21px] font-extrabold text-[#10141A]">
                      Truck Performance Breakdown
                    </h2>
                    <p className="text-[16px] text-[#3D4651]">
                      Live tonnage and freight distribution by vehicle registration
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('fleet')}
                    className="rounded-full border-2 border-[#DCE1E7] bg-white px-4 py-1.5 font-display text-[14px] font-bold text-[#10141A] hover:border-[#2EA8E6]"
                  >
                    Manage Fleet
                  </button>
                </div>

                {fleetPerformance.length === 0 ? (
                  <div className="rounded-[20px] bg-[#F2F4F7] px-6 py-8 text-center text-[16px] text-[#3D4651]">
                    No vehicles or trips recorded yet. Upload Delivery Challans or register trucks
                    in{' '}
                    <button
                      type="button"
                      onClick={() => navigateTo('fleet')}
                      className="font-display font-bold text-[#10141A] underline"
                    >
                      Fleet &amp; Trucks
                    </button>
                    .
                  </div>
                ) : (
                  <div className="space-y-5">
                    {fleetPerformance.map((trk) => (
                      <div key={trk.id} className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="rounded-full bg-[#DFF1FB] px-3.5 py-1 font-display text-[15px] font-extrabold text-[#10141A]">
                              {trk.truck_no}
                            </span>
                            <span className="text-[16px] text-[#3D4651]">
                              {trk.trips} {trk.trips === 1 ? 'trip' : 'trips'}
                            </span>
                          </div>
                          <div className="font-display text-[16px] font-bold tabular-nums text-[#10141A]">
                            {trk.weight.toLocaleString()} kg &nbsp;|&nbsp; {currencyCode}{' '}
                            {formatMoney(trk.revenue)}
                          </div>
                        </div>

                        <div className="h-3.5 w-full overflow-hidden rounded-full bg-[#F2F4F7]">
                          <div
                            className="h-full rounded-full bg-[#2EA8E6] transition-all duration-500"
                            style={{ width: `${trk.weightPct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Saved Invoices Table */}
              <section className={`${CARD_28} overflow-hidden p-6 sm:p-7`}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                  <h2 className="font-display text-[21px] font-extrabold text-[#10141A]">
                    Saved Monthly Bills
                  </h2>
                  {rows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => navigateTo('builder')}
                      className="font-display text-[14px] font-bold text-[#2EA8E6] hover:underline"
                    >
                      Continue Editing Current Bill ({rows.length} DCs) &rarr;
                    </button>
                  )}
                </div>

                {savedInvoices.length === 0 ? (
                  <div className="rounded-[20px] bg-[#F2F4F7] px-6 py-8 text-center text-[16px] text-[#3D4651]">
                    No saved bills yet. Create and save a bill in{' '}
                    <button
                      type="button"
                      onClick={() => navigateTo('builder')}
                      className="font-display font-bold text-[#10141A] underline"
                    >
                      Create / Edit Bill
                    </button>{' '}
                    to access it here anytime.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b-2 border-[#F2F4F7] font-display text-[13px] font-bold uppercase tracking-wide text-[#3D4651]">
                          <th className="py-3 pr-3">Client &amp; Period</th>
                          <th className="px-3 py-3">Slips</th>
                          <th className="px-3 py-3">Weight</th>
                          <th className="px-3 py-3">Net Payable</th>
                          <th className="py-3 pl-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2F4F7] text-[16px]">
                        {savedInvoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-[#F2F4F7]/50">
                            <td className="py-4 pr-3">
                              <p className="font-display font-bold text-[#10141A]">
                                {inv.client_name}
                              </p>
                              <p className="text-[14px] tabular-nums text-[#3D4651]">
                                {inv.start_date} to {inv.end_date}
                              </p>
                            </td>
                            <td className="px-3 py-4 font-display font-semibold tabular-nums">
                              {inv.dcs} DCs
                            </td>
                            <td className="px-3 py-4 font-display tabular-nums text-[#3D4651]">
                              {inv.totalWeight.toLocaleString()} kg
                            </td>
                            <td className="px-3 py-4 font-display font-extrabold tabular-nums text-[#10141A]">
                              {currencyCode} {formatMoney(inv.grandTotal)}
                            </td>
                            <td className="py-4 pl-3 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleOpenSavedInvoice(inv)}
                                  className="rounded-full border-2 border-[#DCE1E7] bg-white px-4 py-1.5 font-display text-[14px] font-bold text-[#10141A] hover:border-[#2EA8E6]"
                                >
                                  Open in Editor
                                </button>
                                <button
                                  type="button"
                                  disabled={exportingFormat === inv.id}
                                  onClick={() => handleExportSavedInvoiceExcel(inv)}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-[#10141A] px-4 py-1.5 font-display text-[14px] font-bold text-white hover:opacity-90 disabled:opacity-50"
                                >
                                  {exportingFormat === inv.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <FileSpreadsheet className="h-4 w-4 text-[#2EA8E6]" />
                                  )}
                                  <span>Download Excel</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* ================================================================ */}
          {/* VIEW 2: CREATE / EDIT BILL (Manager 3-Step OR Clerk Upload View) */}
          {/* ================================================================ */}
          {activeNav === 'builder' && (
            <>
              {/* Horizontal Stepper shown ONLY to Manager */}
              {!isClerk && (
                <div className={`${CARD_24} p-4 sm:px-7`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {[
                      { num: 1, title: '1. Bill Header' },
                      { num: 2, title: '2. Upload DCs & Ledger' },
                      { num: 3, title: '3. Finalize & Export' },
                    ].map((s) => {
                      const active = billStep === s.num;
                      const done = billStep > s.num;
                      return (
                        <button
                          key={s.num}
                          type="button"
                          onClick={() => setBillStep(s.num)}
                          className={`flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 font-display text-[15px] font-bold transition ${
                            active
                              ? 'bg-[#10141A] text-white'
                              : done
                              ? 'bg-[#DFF1FB] text-[#10141A]'
                              : 'bg-[#F2F4F7] text-[#3D4651] hover:text-[#10141A]'
                          }`}
                        >
                          {done && <CheckCircle2 className="h-4 w-4 text-[#14653E]" />}
                          <span>{s.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* STEP 1: BILL HEADER + DATE-WISE RATE SCHEDULE (Manager Only) */}
              {!isClerk && billStep === 1 && (
                <div className="mx-auto max-w-[780px] space-y-6">
                  <div className="rounded-[28px] bg-[#DFF1FB] p-6 sm:p-7">
                    <h1 className="font-display text-[24px] font-extrabold text-[#10141A]">
                      Monthly Bill Header &amp; Rate Schedule
                    </h1>
                    <p className="mt-1 text-[18px] text-[#3D4651]">
                      Set company details, billing dates, and date-wise per-kg freight rates for
                      mid-month diesel changes.
                    </p>
                  </div>

                  <section className={`${CARD_28} space-y-6 p-6 sm:p-8`}>
                    <div>
                      <label className="mb-2 block text-[18px] font-bold text-[#10141A]">
                        Transporter Company Name
                      </label>
                      <input
                        type="text"
                        value={config.transporter_name}
                        onChange={(e) => updateConfig({ transporter_name: e.target.value })}
                        placeholder="Enter your transport company name"
                        className={INPUT_FIELD}
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-[18px] font-bold text-[#10141A]">
                        Company Logo
                      </label>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                      <div className="flex flex-wrap items-center gap-4">
                        {config.logo_base64 ? (
                          <>
                            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#2EA8E6] bg-[#DFF1FB] p-1.5">
                              <img
                                src={config.logo_base64}
                                alt="Logo"
                                className="h-full w-full rounded-full object-contain"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => logoInputRef.current?.click()}
                              className="h-[48px] rounded-full border-2 border-[#DCE1E7] bg-white px-5 font-display text-[16px] font-bold text-[#10141A]"
                            >
                              Change Logo
                            </button>
                            <button
                              type="button"
                              onClick={() => updateConfig({ logo_base64: null })}
                              className="font-display text-[16px] font-bold text-[#991B1B] hover:underline"
                            >
                              Remove
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className="inline-flex h-[52px] items-center gap-2.5 rounded-full border-2 border-[#DCE1E7] bg-white px-6 font-display text-[17px] font-bold text-[#10141A] hover:border-[#2EA8E6]"
                          >
                            <Upload className="h-5 w-5 text-[#2EA8E6]" />
                            <span>Upload Company Logo (Optional)</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[18px] font-bold text-[#10141A]">
                          Client Name
                        </label>
                        {clients.length > 0 && (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const found = clients.find((c) => c.id === e.target.value);
                              if (found) {
                                updateConfig({
                                  client_name: found.client_name,
                                  default_rate: found.default_rate || config.default_rate,
                                  tax_percentage: found.tax_percentage ?? config.tax_percentage,
                                  advance_fuel: found.advance_fuel || config.advance_fuel,
                                });
                                if (found.default_rate) {
                                  setRatePeriods((prev) =>
                                    prev.map((p, idx) =>
                                      idx === 0 ? { ...p, rate: found.default_rate } : p
                                    )
                                  );
                                }
                              }
                            }}
                            className="rounded-full border-2 border-[#DCE1E7] bg-[#F2F4F7] px-3.5 py-1 font-display text-[14px] font-bold text-[#10141A]"
                          >
                            <option value="" disabled>
                              Select Saved Client...
                            </option>
                            {clients.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.client_name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <input
                        type="text"
                        value={config.client_name}
                        onChange={(e) => updateConfig({ client_name: e.target.value })}
                        placeholder="Enter client or manufacturer name"
                        className={INPUT_FIELD}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-[15px] font-bold text-[#3D4651]">
                          Bill Start Date
                        </label>
                        <input
                          type="date"
                          value={config.start_date}
                          onChange={(e) => updateConfig({ start_date: e.target.value })}
                          className={`${INPUT_FIELD} font-display font-semibold tabular-nums`}
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-[15px] font-bold text-[#3D4651]">
                          Bill End Date
                        </label>
                        <input
                          type="date"
                          value={config.end_date}
                          onChange={(e) => updateConfig({ end_date: e.target.value })}
                          className={`${INPUT_FIELD} font-display font-semibold tabular-nums`}
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-[15px] font-bold text-[#3D4651]">
                          SRB Sales Tax (%)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          value={config.tax_percentage}
                          onChange={(e) => updateConfig({ tax_percentage: e.target.value })}
                          placeholder="15"
                          className={`${INPUT_FIELD} font-display font-bold tabular-nums`}
                        />
                      </div>
                    </div>
                  </section>

                  {/* Date-Wise Freight Rate Schedule Card */}
                  <section className={`${CARD_28} space-y-5 p-6 sm:p-8`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#DFF1FB] text-[#2EA8E6]">
                          <CalendarRange className="h-5 w-5" strokeWidth={2.4} />
                        </div>
                        <div>
                          <h2 className="font-display text-[21px] font-extrabold text-[#10141A]">
                            Freight Rate Schedule (Per kg)
                          </h2>
                          <p className="text-[16px] text-[#3D4651]">
                            Define one or more date ranges when diesel prices change mid-month.
                          </p>
                        </div>
                      </div>

                      {rows.length > 0 && (
                        <button
                          type="button"
                          onClick={handleApplyScheduleToExistingDCs}
                          className="inline-flex h-[44px] items-center gap-2 rounded-full bg-[#14653E] px-4 font-display text-[14px] font-bold text-white shadow-xs hover:opacity-95"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span>Apply Rates to Existing DCs ({rows.length})</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {ratePeriods.map((period, idx) => (
                        <div
                          key={period.id}
                          className="grid grid-cols-1 items-end gap-3 rounded-[22px] bg-[#F2F4F7] p-4 sm:grid-cols-12"
                        >
                          <div className="sm:col-span-4">
                            <span className="mb-1 block font-display text-[13px] font-bold text-[#3D4651]">
                              Period {idx + 1} &bull; From Date
                            </span>
                            <input
                              type="date"
                              value={period.from_date}
                              onChange={(e) =>
                                handleUpdateRatePeriod(period.id, 'from_date', e.target.value)
                              }
                              className="h-[50px] w-full rounded-[14px] border-2 border-[#DCE1E7] bg-white px-3 font-display text-[16px] font-semibold tabular-nums text-[#10141A] focus:border-[#2EA8E6] focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-4">
                            <span className="mb-1 block font-display text-[13px] font-bold text-[#3D4651]">
                              To Date
                            </span>
                            <input
                              type="date"
                              value={period.to_date}
                              onChange={(e) =>
                                handleUpdateRatePeriod(period.id, 'to_date', e.target.value)
                              }
                              className="h-[50px] w-full rounded-[14px] border-2 border-[#DCE1E7] bg-white px-3 font-display text-[16px] font-semibold tabular-nums text-[#10141A] focus:border-[#2EA8E6] focus:outline-none"
                            />
                          </div>

                          <div
                            className={
                              ratePeriods.length > 1 ? 'sm:col-span-3' : 'sm:col-span-4'
                            }
                          >
                            <span className="mb-1 block font-display text-[13px] font-bold text-[#3D4651]">
                              Rate ({currencyCode} / kg)
                            </span>
                            <input
                              type="number"
                              step="0.001"
                              value={period.rate}
                              placeholder="1.939"
                              onChange={(e) =>
                                handleUpdateRatePeriod(period.id, 'rate', e.target.value)
                              }
                              className="h-[50px] w-full rounded-[14px] border-2 border-[#DCE1E7] bg-white px-3 text-right font-display text-[18px] font-extrabold tabular-nums text-[#10141A] focus:border-[#2EA8E6] focus:outline-none"
                            />
                          </div>

                          {ratePeriods.length > 1 && (
                            <div className="flex justify-end sm:col-span-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteRatePeriod(period.id)}
                                aria-label={`Remove Period ${idx + 1}`}
                                className="flex h-[50px] w-[50px] items-center justify-center rounded-full bg-white text-[#3D4651] hover:bg-[#FEE2E2] hover:text-[#991B1B]"
                                title="Remove rate period"
                              >
                                <Trash2 className="h-5 w-5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleAddRatePeriod}
                        className="inline-flex h-[48px] items-center gap-2 rounded-full border-2 border-[#DCE1E7] bg-white px-5 font-display text-[15px] font-bold text-[#10141A] transition hover:border-[#2EA8E6] hover:bg-[#DFF1FB]/40"
                      >
                        <Plus className="h-5 w-5 text-[#2EA8E6]" strokeWidth={2.5} />
                        <span>Add Rate Change</span>
                      </button>

                      <span className="text-[14px] text-[#3D4651]">
                        Out-of-range dates fall back to Period 1 ({currencyCode}{' '}
                        {Number(ratePeriods[0]?.rate || 1.939).toFixed(3)}/kg)
                      </span>
                    </div>
                  </section>

                  <button
                    type="button"
                    onClick={() => setBillStep(2)}
                    className="flex h-[60px] w-full items-center justify-center gap-3 rounded-full bg-[#10141A] px-8 font-display text-[19px] font-bold text-white shadow-[0_4px_14px_rgba(16,20,26,0.18)] transition hover:opacity-95"
                  >
                    <span>Continue to Upload DCs</span>
                    <ArrowRight className="h-5 w-5" strokeWidth={2.6} />
                  </button>
                </div>
              )}

              {/* STEP 2: UPLOAD DCs & LEDGER (Shown to BOTH Manager & Clerk, with financial columns gated!) */}
              {(isClerk || billStep === 2) && (
                <div className="space-y-6">
                  {isClerk && (
                    <div>
                      <h1 className="font-display text-[28px] font-extrabold text-[#10141A]">
                        Delivery Challan Slip Upload
                      </h1>
                      <p className="text-[17px] text-[#3D4651]">
                        Scan or enter Delivery Challan dispatch details. Financial rates, taxes, and
                        invoice exports are managed separately by the Fleet Manager.
                      </p>
                    </div>
                  )}

                  {/* Clerk Approval Confirmation Banner */}
                  {isClerk && clerkSubmittedBanner && (
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-[#14653E] p-6 text-white shadow-[0_6px_20px_rgba(20,101,62,0.22)]">
                      <div className="flex items-start gap-3.5">
                        <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-white" />
                        <div>
                          <p className="font-display text-[19px] font-extrabold">
                            Slips Submitted for Manager Approval
                          </p>
                          <p className="mt-0.5 text-[16px] text-white/90">
                            Slips saved to {activeLedgerMonthLabel} ledger. Manager can now review
                            rates and generate the final invoice.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleSwitchToManager}
                        className="rounded-full bg-white px-5 py-2.5 font-display text-[14px] font-extrabold text-[#14653E] hover:bg-[#DFF1FB] hover:text-[#10141A]"
                      >
                        Switch to Manager &rarr;
                      </button>
                    </div>
                  )}

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      handleSlipUpload(e.dataTransfer.files);
                    }}
                    onClick={() => {
                      if (!uploading) slipInputRef.current?.click();
                    }}
                    className={`cursor-pointer rounded-[32px] bg-[#DFF1FB] p-8 text-center transition ${
                      isDragging
                        ? 'ring-4 ring-[#2EA8E6]'
                        : 'hover:ring-2 hover:ring-[#2EA8E6]/60'
                    }`}
                  >
                    <input
                      ref={slipInputRef}
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={(e) => {
                        const selected = e.target.files;
                        handleSlipUpload(selected);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />

                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#2EA8E6] ring-4 ring-[#2EA8E6]/25">
                      {uploading ? (
                        <Loader2 className="h-8 w-8 animate-spin" strokeWidth={2.5} />
                      ) : (
                        <Upload className="h-8 w-8" strokeWidth={2.5} />
                      )}
                    </div>

                    <h2 className="mt-4 font-display text-[24px] font-extrabold text-[#10141A]">
                      {uploading && scanProgress
                        ? `Reading Slip ${scanProgress.current} of ${scanProgress.total}...`
                        : 'Tap or Drop DC Slip Photos'}
                    </h2>
                    <p className="mx-auto mt-1 max-w-lg text-[18px] text-[#3D4651]">
                      {uploading && scanProgress
                        ? scanProgress.name
                        : isClerk
                        ? 'Upload Delivery Challan photos or PDFs to extract truck, item, quantity, and weight.'
                        : `Each scanned slip automatically receives its matching rate from your ${ratePeriods.length}-period schedule.`}
                    </p>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-6 flex flex-wrap items-center justify-center gap-3"
                    >
                      <button
                        type="button"
                        disabled={isLoadingSample || uploading}
                        onClick={handleLoadSampleClick}
                        className="inline-flex h-[50px] items-center gap-2 rounded-full border-2 border-[#DCE1E7] bg-white px-6 font-display text-[16px] font-bold text-[#10141A] hover:border-[#2EA8E6] disabled:opacity-60"
                      >
                        {isLoadingSample && <Loader2 className="h-4 w-4 animate-spin" />}
                        <span>Load 8 Sample DCs</span>
                      </button>

                      <button
                        type="button"
                        disabled={uploading}
                        onClick={handleAddManualRow}
                        className="inline-flex h-[50px] items-center gap-1.5 rounded-full border-2 border-[#DCE1E7] bg-white px-5 font-display text-[15px] font-bold text-[#3D4651] hover:border-[#10141A] hover:text-[#10141A] disabled:opacity-60"
                      >
                        <Plus className="h-5 w-5" />
                        <span>Add Row Manually</span>
                      </button>
                    </div>
                  </div>

                  {/* Editable Ledger Card */}
                  <section className={`${CARD_28} overflow-hidden p-5 sm:p-7`}>
                    {showDupBanner && (
                      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-full bg-[#991B1B] px-5 py-3 text-[16px] font-bold text-white">
                        <AlertTriangle className="h-5 w-5 shrink-0" />
                        <span>
                          Duplicate D.C # detected: {Array.from(duplicateDcNumbers).join(', ')} —
                          please verify highlighted rows.
                        </span>
                      </div>
                    )}

                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveTruckTab('ALL')}
                          className={`h-[44px] rounded-full px-5 font-display text-[15px] font-bold transition ${
                            activeTruckTab === 'ALL' || (!isClerk && isStarter)
                              ? 'bg-[#10141A] text-white'
                              : 'border-2 border-[#DCE1E7] bg-white text-[#3D4651] hover:border-[#10141A]'
                          }`}
                        >
                          All Trucks ({rows.length})
                        </button>

                        {truckTabs.map(({ truckNo, count }) => {
                          const lockedForStarter = !isClerk && isStarter;
                          const active = !lockedForStarter && activeTruckTab === truckNo;
                          return (
                            <button
                              key={truckNo}
                              type="button"
                              onClick={() => {
                                if (lockedForStarter) {
                                  notify(
                                    'info',
                                    'Truck-wise sheet tabs require Pro Fleet. Upgrade in Settings to unlock.'
                                  );
                                } else {
                                  setActiveTruckTab(truckNo);
                                }
                              }}
                              className={`h-[44px] rounded-full px-4 font-display text-[15px] font-bold transition ${
                                active
                                  ? 'bg-[#2EA8E6] text-white'
                                  : lockedForStarter
                                  ? 'border-2 border-[#DCE1E7] bg-[#F2F4F7] text-[#3D4651]/60'
                                  : 'border-2 border-[#DCE1E7] bg-white text-[#10141A] hover:border-[#2EA8E6]'
                              }`}
                            >
                              {truckNo} ({count})
                            </button>
                          );
                        })}
                      </div>

                      {rows.length > 0 && (
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14653E] px-4 py-1.5 font-display text-[13px] font-bold text-white">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Click any cell to edit</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRows([]);
                              setClerkSubmittedBanner(false);
                              setActiveTruckTab('ALL');
                            }}
                            className="font-display text-[14px] font-bold text-[#991B1B] hover:underline"
                          >
                            Clear All
                          </button>
                        </div>
                      )}
                    </div>

                    {rows.length === 0 ? (
                      <div className="py-12 text-center text-[18px] text-[#3D4651]">
                        No Delivery Challan slips added yet. Drop slip photos above or click{' '}
                        <button
                          type="button"
                          onClick={handleLoadSampleClick}
                          className="font-display font-bold text-[#2EA8E6] hover:underline"
                        >
                          Load 8 Sample DCs
                        </button>
                        .
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <datalist id="fleet-truck-list">
                          {fleet.map((f) => (
                            <option key={f.id} value={f.truck_no} />
                          ))}
                        </datalist>

                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b-2 border-[#DCE1E7] font-display text-[13px] font-bold uppercase tracking-wide text-[#3D4651]">
                              <th className="py-3.5 pl-2 pr-2">Date</th>
                              <th className="px-2 py-3.5">Truck #</th>
                              <th className="px-2 py-3.5">Location</th>
                              <th className="px-2 py-3.5">D.C #</th>
                              <th className="px-2 py-3.5">Item Size</th>
                              <th className="px-2 py-3.5 text-right">Pakg Qty</th>
                              <th className="px-2 py-3.5 text-right">Weight (kg)</th>
                              {/* Sensitive Financial Columns Hidden from Clerk */}
                              {!isClerk && (
                                <>
                                  <th className="px-2 py-3.5 text-right">Rate</th>
                                  <th className="px-2 py-3.5 text-right">Freight in Rs</th>
                                  <th className="px-2 py-3.5 text-right">
                                    SRB Tax {config.tax_percentage || 0}%
                                  </th>
                                  <th className="px-2 py-3.5 text-right">
                                    Total ({currencyCode})
                                  </th>
                                </>
                              )}
                              <th className="py-3.5 pl-1 pr-1 text-center" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F2F4F7] text-[16px]">
                            {visibleRows.map((row) => {
                              const dcClean = String(row.dc_no || '').trim();
                              const isDup =
                                (isClerk || (!isStarter && duplicateWarningEnabled)) &&
                                dcClean &&
                                duplicateDcNumbers.has(dcClean);
                              const wt = Number(row.weight) || 0;
                              const rt = Number(row.rate) || 0;
                              const freight = wt * rt;
                              const tax =
                                freight * ((Number(config.tax_percentage) || 0) / 100);
                              const rowTotal = freight + tax;

                              return (
                                <tr
                                  key={row.id}
                                  className={
                                    isDup
                                      ? 'bg-[#FEE2E2]/70'
                                      : 'transition hover:bg-[#DFF1FB]/35'
                                  }
                                >
                                  <td className="py-3 pl-2 pr-1">
                                    <input
                                      type="date"
                                      value={row.date}
                                      onChange={(e) =>
                                        handleEditCell(row.id, 'date', e.target.value)
                                      }
                                      className="w-[140px] rounded-[12px] border border-transparent bg-transparent px-2 py-1.5 font-display text-[15px] font-semibold tabular-nums hover:border-[#DCE1E7] focus:border-[#2EA8E6] focus:bg-white focus:outline-none"
                                    />
                                  </td>
                                  <td className="px-1 py-3">
                                    <input
                                      type="text"
                                      list="fleet-truck-list"
                                      value={row.truck_no}
                                      placeholder="TRUCK #"
                                      onChange={(e) =>
                                        handleEditCell(
                                          row.id,
                                          'truck_no',
                                          e.target.value.toUpperCase()
                                        )
                                      }
                                      className="w-[104px] rounded-[12px] border border-transparent bg-transparent px-2 py-1.5 font-display text-[15px] font-extrabold uppercase hover:border-[#DCE1E7] focus:border-[#2EA8E6] focus:bg-white focus:outline-none"
                                    />
                                  </td>
                                  <td className="px-1 py-3">
                                    <input
                                      type="text"
                                      value={row.location}
                                      placeholder="CITY"
                                      onChange={(e) =>
                                        handleEditCell(
                                          row.id,
                                          'location',
                                          e.target.value.toUpperCase()
                                        )
                                      }
                                      className="w-[114px] rounded-[12px] border border-transparent bg-transparent px-2 py-1.5 text-[15px] uppercase text-[#3D4651] hover:border-[#DCE1E7] focus:border-[#2EA8E6] focus:bg-white focus:outline-none"
                                    />
                                  </td>
                                  <td className="px-1 py-3">
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="text"
                                        value={row.dc_no}
                                        placeholder="D.C #"
                                        onChange={(e) =>
                                          handleEditCell(row.id, 'dc_no', e.target.value)
                                        }
                                        className={`w-[104px] rounded-[12px] border px-2 py-1.5 font-display text-[15px] font-bold tabular-nums focus:bg-white focus:outline-none ${
                                          isDup
                                            ? 'border-[#991B1B] bg-white text-[#991B1B]'
                                            : 'border-transparent bg-transparent hover:border-[#DCE1E7] focus:border-[#2EA8E6]'
                                        }`}
                                      />
                                      {isDup && (
                                        <span className="rounded-full bg-[#991B1B] px-2 py-0.5 font-display text-[10px] font-extrabold text-white">
                                          DUP
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-1 py-3">
                                    <input
                                      type="text"
                                      value={row.item_size}
                                      placeholder="ITEM"
                                      onChange={(e) =>
                                        handleEditCell(
                                          row.id,
                                          'item_size',
                                          e.target.value.toUpperCase()
                                        )
                                      }
                                      className="w-[104px] rounded-[12px] border border-transparent bg-transparent px-2 py-1.5 text-[15px] font-bold uppercase hover:border-[#DCE1E7] focus:border-[#2EA8E6] focus:bg-white focus:outline-none"
                                    />
                                  </td>
                                  <td className="px-1 py-3">
                                    <input
                                      type="number"
                                      value={row.pkg_qty}
                                      placeholder="0"
                                      onChange={(e) =>
                                        handleEditCell(row.id, 'pkg_qty', e.target.value)
                                      }
                                      className="w-[82px] rounded-[12px] border border-transparent bg-transparent px-2 py-1.5 text-right font-display text-[15px] font-semibold tabular-nums hover:border-[#DCE1E7] focus:border-[#2EA8E6] focus:bg-white focus:outline-none"
                                    />
                                  </td>
                                  <td className="px-1 py-3">
                                    <input
                                      type="number"
                                      step="10"
                                      value={row.weight}
                                      placeholder="0"
                                      onChange={(e) =>
                                        handleEditCell(row.id, 'weight', e.target.value)
                                      }
                                      className="w-[106px] rounded-[12px] border border-transparent bg-transparent px-2 py-1.5 text-right font-display text-[15px] font-bold tabular-nums hover:border-[#DCE1E7] focus:border-[#2EA8E6] focus:bg-white focus:outline-none"
                                    />
                                  </td>

                                  {/* Manager-Only Financial Columns */}
                                  {!isClerk && (
                                    <>
                                      <td className="px-1 py-3">
                                        <input
                                          type="number"
                                          step="0.001"
                                          value={row.rate}
                                          placeholder="1.939"
                                          onChange={(e) =>
                                            handleEditCell(row.id, 'rate', e.target.value)
                                          }
                                          className="w-[84px] rounded-[12px] border-2 border-[#DCE1E7] bg-[#DFF1FB]/50 px-2 py-1 text-right font-display text-[15px] font-extrabold tabular-nums focus:border-[#2EA8E6] focus:bg-white focus:outline-none"
                                        />
                                      </td>
                                      <td className="px-2 py-3 text-right font-display text-[15px] tabular-nums text-[#3D4651]">
                                        {formatMoney(freight)}
                                      </td>
                                      <td className="px-2 py-3 text-right font-display text-[15px] tabular-nums text-[#3D4651]">
                                        {formatMoney(tax)}
                                      </td>
                                      <td className="px-2 py-3 text-right font-display text-[16px] font-extrabold tabular-nums text-[#10141A]">
                                        {formatMoney(rowTotal)}
                                      </td>
                                    </>
                                  )}

                                  <td className="py-3 pl-1 pr-1 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteRow(row.id)}
                                      className="rounded-full p-2 text-[#3D4651] hover:bg-[#FEE2E2] hover:text-[#991B1B]"
                                      aria-label="Delete row"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Bottom CTA: Clerk Submit vs Manager Finalize */}
                  <div className="mx-auto max-w-[720px]">
                    {isClerk ? (
                      <button
                        type="button"
                        onClick={handleClerkSubmitForApproval}
                        className="flex h-[60px] w-full items-center justify-center gap-3 rounded-full bg-[#14653E] px-8 font-display text-[19px] font-bold text-white shadow-[0_4px_14px_rgba(20,101,62,0.22)] transition hover:opacity-95"
                      >
                        <span>Submit Slips for Manager Approval &#10003;</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setBillStep(3)}
                        className="flex h-[60px] w-full items-center justify-center gap-3 rounded-full bg-[#10141A] px-8 font-display text-[19px] font-bold text-white shadow-[0_4px_14px_rgba(16,20,26,0.18)] transition hover:opacity-95"
                      >
                        <span>Review &amp; Finalize Bill</span>
                        <ArrowRight className="h-5 w-5" strokeWidth={2.6} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 3: FINALIZE & EXPORT (Manager Only) */}
              {!isClerk && billStep === 3 && (
                <div className="mx-auto max-w-[720px] space-y-6">
                  <section className="rounded-[32px] bg-[#DFF1FB] p-7 sm:p-9">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14653E] px-4 py-1.5 font-display text-[14px] font-bold text-white">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {rows.length} {rows.length === 1 ? 'Challan' : 'Challans'} &bull;{' '}
                          {truckTabs.length} {truckTabs.length === 1 ? 'Truck' : 'Trucks'}
                        </span>
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSaveInvoiceSnapshot}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 font-display text-[13px] font-bold text-[#10141A] shadow-xs hover:bg-[#10141A] hover:text-white"
                        >
                          <Save className="h-4 w-4" />
                          <span>Save Bill</span>
                        </button>
                        {config.logo_base64 && (
                          <img
                            src={config.logo_base64}
                            alt="Logo"
                            className="h-11 w-11 rounded-full border-2 border-white bg-white object-contain p-1"
                          />
                        )}
                      </div>
                    </div>

                    <div className="mt-5">
                      <p className="text-[18px] font-bold text-[#3D4651]">Grand Total Payable</p>
                      <p className="mt-1 font-display text-[36px] font-extrabold leading-tight tabular-nums text-[#10141A] sm:text-[42px]">
                        {currencyCode} {formatMoney(totals.grandTotal)}
                      </p>
                      <p className="mt-1 text-[17px] text-[#3D4651]">
                        {config.client_name || 'Client Account'} ({config.start_date} to{' '}
                        {config.end_date})
                      </p>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-3 rounded-[24px] bg-white/90 p-5 sm:grid-cols-3">
                      <div>
                        <span className="block text-[15px] font-bold text-[#3D4651]">
                          Total Weight
                        </span>
                        <span className="font-display text-[20px] font-extrabold tabular-nums text-[#10141A]">
                          {totals.totalWeight.toLocaleString()} kg
                        </span>
                      </div>
                      <div>
                        <span className="block text-[15px] font-bold text-[#3D4651]">
                          Total Freight
                        </span>
                        <span className="font-display text-[20px] font-extrabold tabular-nums text-[#10141A]">
                          {currencyCode} {formatMoney(totals.totalFreight)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[15px] font-bold text-[#3D4651]">
                          {config.tax_percentage || 0}% SRB Tax
                        </span>
                        <span className="font-display text-[20px] font-extrabold tabular-nums text-[#10141A]">
                          {currencyCode} {formatMoney(totals.totalTax)}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section className={`${CARD_28} p-6 sm:p-8`}>
                    <div className="flex items-center justify-between border-b border-[#F2F4F7] pb-4">
                      <span className="text-[18px] font-bold text-[#3D4651]">
                        Sub-Total (Freight + SRB Tax)
                      </span>
                      <span className="font-display text-[21px] font-extrabold tabular-nums text-[#10141A]">
                        {currencyCode} {formatMoney(totals.subTotal)}
                      </span>
                    </div>

                    <div className="mt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[19px] font-bold text-[#10141A]">
                          Advance Fuel Amount ({currencyCode})
                        </label>
                        {isStarter && (
                          <button
                            type="button"
                            onClick={() => handlePlanChange('pro')}
                            className="rounded-full bg-[#DFF1FB] px-4 py-1 font-display text-[13px] font-bold text-[#10141A]"
                          >
                            Switch to Pro Fleet
                          </button>
                        )}
                      </div>

                      <p className="mt-1 text-[16px] text-[#3D4651]">
                        {isStarter
                          ? 'Advance fuel deduction is enabled on Pro Fleet and Enterprise.'
                          : `Plus ${config.tax_percentage || 0}% fuel tax (${currencyCode} ${formatMoney(
                              totals.fuelTax
                            )}) = Total Deduction: ${currencyCode} ${formatMoney(
                              totals.totalFuelDeduction
                            )}`}
                      </p>

                      <input
                        type="number"
                        step="1000"
                        disabled={isStarter}
                        value={isStarter ? '' : config.advance_fuel}
                        placeholder="0"
                        onChange={(e) => updateConfig({ advance_fuel: e.target.value })}
                        className={`${INPUT_FIELD} mt-3 font-display text-[22px] font-extrabold tabular-nums disabled:bg-[#F2F4F7]`}
                      />
                    </div>
                  </section>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={Boolean(exportingFormat)}
                      onClick={() => handleDownloadActiveBill('excel')}
                      className="flex h-[60px] items-center justify-center gap-2.5 rounded-full bg-[#10141A] px-6 font-display text-[17px] font-bold text-white shadow-[0_4px_14px_rgba(16,20,26,0.18)] hover:opacity-95 disabled:opacity-60"
                    >
                      {exportingFormat === 'excel' ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="h-5 w-5 text-[#2EA8E6]" />
                      )}
                      <span>Download Excel (.xlsx)</span>
                      {isStarter && (
                        <span className="rounded-full bg-[#2EA8E6] px-2 py-0.5 text-[11px] font-extrabold text-[#10141A]">
                          PRO
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(exportingFormat)}
                      onClick={() => handleDownloadActiveBill('pdf')}
                      className="flex h-[60px] items-center justify-center gap-2.5 rounded-full border-2 border-[#DCE1E7] bg-white px-6 font-display text-[17px] font-bold text-[#10141A] hover:border-[#10141A] disabled:opacity-60"
                    >
                      {exportingFormat === 'pdf' ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <FileText className="h-5 w-5" />
                      )}
                      <span>Download PDF Invoice</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ================================================================ */}
          {/* VIEW 3: FLEET & TRUCKS (Manager Only)                            */}
          {/* ================================================================ */}
          {!isClerk && activeNav === 'fleet' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-[28px] font-extrabold text-[#10141A]">
                    Fleet &amp; Trucks
                  </h1>
                  <p className="text-[17px] text-[#3D4651]">
                    Register fleet vehicles or upload Delivery Challans to track per-truck weight
                    and revenue.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddTruck((v) => !v)}
                  className="inline-flex h-[52px] items-center gap-2 rounded-full bg-[#10141A] px-6 font-display text-[16px] font-bold text-white"
                >
                  <Plus className="h-5 w-5 text-[#2EA8E6]" />
                  <span>Add Truck</span>
                </button>
              </div>

              {showAddTruck && (
                <form onSubmit={handleCreateTruck} className={`${CARD_28} space-y-5 p-6 sm:p-7`}>
                  <h2 className="font-display text-[20px] font-extrabold text-[#10141A]">
                    Register Vehicle
                  </h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-[16px] font-bold">
                        Registration #
                      </label>
                      <input
                        type="text"
                        required
                        value={newTruckForm.truck_no}
                        onChange={(e) =>
                          setNewTruckForm((p) => ({
                            ...p,
                            truck_no: e.target.value.toUpperCase(),
                          }))
                        }
                        placeholder="e.g. KSS-1544"
                        className={INPUT_FIELD}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[16px] font-bold">
                        Driver Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={newTruckForm.driver_name}
                        onChange={(e) =>
                          setNewTruckForm((p) => ({ ...p, driver_name: e.target.value }))
                        }
                        placeholder="Enter driver name"
                        className={INPUT_FIELD}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[16px] font-bold">
                        Vehicle Type / Capacity
                      </label>
                      <input
                        type="text"
                        value={newTruckForm.capacity}
                        onChange={(e) =>
                          setNewTruckForm((p) => ({ ...p, capacity: e.target.value }))
                        }
                        placeholder="e.g. 32 Tons Trailer"
                        className={INPUT_FIELD}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      className="h-[50px] rounded-full bg-[#10141A] px-6 font-display text-[16px] font-bold text-white"
                    >
                      Save Vehicle
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddTruck(false)}
                      className="h-[50px] rounded-full border-2 border-[#DCE1E7] bg-white px-6 font-display text-[16px] font-bold text-[#3D4651]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {fleetPerformance.length === 0 ? (
                <div className={`${CARD_28} p-10 text-center text-[18px] text-[#3D4651]`}>
                  No trucks added yet. Click <strong>Add Truck</strong> above or upload Delivery
                  Challans to populate your fleet automatically.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {fleetPerformance.map((trk) => (
                    <div
                      key={trk.id}
                      className={`${CARD_28} flex flex-col justify-between p-6`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-[#DFF1FB] px-4 py-1.5 font-display text-[18px] font-extrabold text-[#10141A]">
                            {trk.truck_no}
                          </span>
                          {!String(trk.id).startsWith('auto-') && (
                            <button
                              type="button"
                              onClick={() => handleRemoveTruck(trk.id)}
                              className="rounded-full p-1.5 text-[#3D4651] hover:bg-[#FEE2E2] hover:text-[#991B1B]"
                              title="Remove truck"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        <div className="mt-4 space-y-1">
                          <p className="flex items-center gap-2 text-[17px] font-bold text-[#10141A]">
                            <UserCheck className="h-4 w-4 text-[#2EA8E6]" />
                            <span>{trk.driver_name || 'No driver assigned'}</span>
                          </p>
                          {trk.capacity && (
                            <p className="text-[15px] text-[#3D4651]">{trk.capacity}</p>
                          )}
                        </div>

                        <div className="mt-5 grid grid-cols-2 gap-3 rounded-[20px] bg-[#F2F4F7] p-4">
                          <div>
                            <span className="block text-[13px] font-bold text-[#3D4651]">
                              Weight Carried
                            </span>
                            <span className="font-display text-[17px] font-extrabold tabular-nums text-[#10141A]">
                              {trk.weight.toLocaleString()} kg
                            </span>
                          </div>
                          <div>
                            <span className="block text-[13px] font-bold text-[#3D4651]">
                              Gross Freight
                            </span>
                            <span className="font-display text-[17px] font-extrabold tabular-nums text-[#10141A]">
                              {currencyCode} {formatMoney(trk.revenue)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (!isStarter) setActiveTruckTab(trk.truck_no);
                          setBillStep(2);
                          navigateTo('builder');
                        }}
                        className="mt-5 h-[48px] w-full rounded-full border-2 border-[#DCE1E7] bg-white font-display text-[15px] font-bold text-[#10141A] hover:border-[#2EA8E6]"
                      >
                        View Trips in Ledger ({trk.trips})
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ================================================================ */}
          {/* VIEW 4: CLIENTS & RATES (Manager Only)                           */}
          {/* ================================================================ */}
          {!isClerk && activeNav === 'clients' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-[28px] font-extrabold text-[#10141A]">
                    Clients &amp; Rates
                  </h1>
                  <p className="text-[17px] text-[#3D4651]">
                    Save client profiles with contracted per-kg freight rates and configure weight
                    brackets.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddClient((v) => !v)}
                  className="inline-flex h-[52px] items-center gap-2 rounded-full bg-[#10141A] px-6 font-display text-[16px] font-bold text-white"
                >
                  <Plus className="h-5 w-5 text-[#2EA8E6]" />
                  <span>Add Client</span>
                </button>
              </div>

              {showAddClient && (
                <form onSubmit={handleCreateClient} className={`${CARD_28} space-y-5 p-6 sm:p-7`}>
                  <h2 className="font-display text-[20px] font-extrabold text-[#10141A]">
                    Save Client Profile
                  </h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="lg:col-span-2">
                      <label className="mb-1.5 block text-[16px] font-bold">Client Name</label>
                      <input
                        type="text"
                        required
                        value={newClientForm.client_name}
                        onChange={(e) =>
                          setNewClientForm((p) => ({ ...p, client_name: e.target.value }))
                        }
                        placeholder="Enter client company name"
                        className={INPUT_FIELD}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[16px] font-bold">
                        Tax / SRB Reg #
                      </label>
                      <input
                        type="text"
                        value={newClientForm.srb_reg}
                        onChange={(e) =>
                          setNewClientForm((p) => ({ ...p, srb_reg: e.target.value }))
                        }
                        placeholder="Optional"
                        className={INPUT_FIELD}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[16px] font-bold">
                        Rate per kg ({currencyCode})
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        value={newClientForm.default_rate}
                        onChange={(e) =>
                          setNewClientForm((p) => ({ ...p, default_rate: e.target.value }))
                        }
                        placeholder="e.g. 1.939"
                        className={INPUT_FIELD}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      className="h-[50px] rounded-full bg-[#10141A] px-6 font-display text-[16px] font-bold text-white"
                    >
                      Save Client
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddClient(false)}
                      className="h-[50px] rounded-full border-2 border-[#DCE1E7] bg-white px-6 font-display text-[16px] font-bold text-[#3D4651]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {clients.length === 0 ? (
                <div className={`${CARD_28} p-10 text-center text-[18px] text-[#3D4651]`}>
                  No saved clients yet. Click <strong>Add Client</strong> above to save contracted
                  rates for quick selection.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  {clients.map((cli) => {
                    const isActiveClient =
                      config.client_name && config.client_name === cli.client_name;
                    return (
                      <div
                        key={cli.id}
                        className={`${CARD_28} flex flex-col justify-between p-6 ${
                          isActiveClient ? 'ring-2 ring-[#2EA8E6]' : ''
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="font-display text-[21px] font-extrabold text-[#10141A]">
                              {cli.client_name}
                            </h2>
                            <button
                              type="button"
                              onClick={() => handleRemoveClient(cli.id)}
                              className="rounded-full p-1.5 text-[#3D4651] hover:bg-[#FEE2E2] hover:text-[#991B1B]"
                              title="Remove client"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          {cli.srb_reg && (
                            <p className="mt-1 font-display text-[13px] font-bold text-[#3D4651]">
                              {cli.srb_reg}
                            </p>
                          )}

                          <div className="mt-4 rounded-[18px] bg-[#DFF1FB] px-4 py-3">
                            <span className="block text-[13px] font-bold text-[#3D4651]">
                              Contracted Freight Rate
                            </span>
                            <span className="font-display text-[22px] font-extrabold tabular-nums text-[#10141A]">
                              {currencyCode} {Number(cli.default_rate || 0).toFixed(3)} / kg
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectClientForBill(cli)}
                          className="mt-5 h-[50px] w-full rounded-full bg-[#10141A] font-display text-[15px] font-bold text-white hover:opacity-95"
                        >
                          Select for Active Bill
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Weight-Based Rate Tiers Table */}
              <section className={`${CARD_28} p-6 sm:p-8`}>
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5">
                  <div>
                    <h2 className="font-display text-[22px] font-extrabold text-[#10141A]">
                      Weight-Based Rate Tiers
                    </h2>
                    <p className="text-[16px] text-[#3D4651]">
                      Optional per-kg freight rates assigned automatically by shipment weight.
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setWeightTiersEnabled((v) => !v)}
                      className={`h-[44px] rounded-full px-5 font-display text-[14px] font-bold transition ${
                        weightTiersEnabled
                          ? 'bg-[#14653E] text-white'
                          : 'border-2 border-[#DCE1E7] bg-white text-[#10141A]'
                      }`}
                    >
                      {weightTiersEnabled ? 'Auto Tiers: ON' : 'Auto Tiers: OFF'}
                    </button>

                    <button
                      type="button"
                      onClick={handleApplyWeightTiersToRows}
                      className="h-[44px] rounded-full bg-[#10141A] px-5 font-display text-[14px] font-bold text-white"
                    >
                      Apply to Ledger
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b-2 border-[#F2F4F7] font-display text-[14px] font-bold uppercase text-[#3D4651]">
                        <th className="py-3">Weight Bracket</th>
                        <th className="py-3">Min Weight (kg)</th>
                        <th className="py-3">Max Weight (kg)</th>
                        <th className="py-3 text-right">Rate per kg ({currencyCode})</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F4F7] text-[17px]">
                      {weightTiers.map((tier, idx) => (
                        <tr key={tier.id}>
                          <td className="py-4 font-display font-bold text-[#10141A]">
                            {tier.label}
                          </td>
                          <td className="py-4 font-display tabular-nums text-[#3D4651]">
                            {tier.min_weight.toLocaleString()} kg
                          </td>
                          <td className="py-4 font-display tabular-nums text-[#3D4651]">
                            {tier.max_weight
                              ? `${tier.max_weight.toLocaleString()} kg`
                              : 'Unlimited'}
                          </td>
                          <td className="py-4 text-right">
                            <input
                              type="number"
                              step="0.001"
                              value={tier.rate}
                              placeholder="0.000"
                              onChange={(e) => {
                                const val = e.target.value;
                                setWeightTiers((prev) =>
                                  prev.map((t, i) => (i === idx ? { ...t, rate: val } : t))
                                );
                              }}
                              className="h-[46px] w-32 rounded-[14px] border-2 border-[#DCE1E7] bg-[#DFF1FB]/40 px-3 text-right font-display text-[17px] font-extrabold tabular-nums text-[#10141A] focus:border-[#2EA8E6] focus:bg-white focus:outline-none"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {/* ================================================================ */}
          {/* VIEW 5: SETTINGS MENU (Manager Only)                             */}
          {/* ================================================================ */}
          {!isClerk && activeNav === 'settings' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-[28px] font-extrabold text-[#10141A]">
                  Workspace Settings
                </h1>
                <p className="text-[17px] text-[#3D4651]">
                  Manage company profile, invoice defaults, subscription plan, and API connection.
                </p>
              </div>

              {/* 1. Company Identity */}
              <section className={`${CARD_24} space-y-5 p-6 sm:p-8`}>
                <h2 className="font-display text-[21px] font-extrabold text-[#10141A]">
                  Company Identity
                </h2>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-[17px] font-bold">
                      Transporter Company Name
                    </label>
                    <input
                      type="text"
                      value={config.transporter_name}
                      onChange={(e) => updateConfig({ transporter_name: e.target.value })}
                      placeholder="Enter your company name"
                      className={INPUT_FIELD}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-[17px] font-bold">
                      Registration / Invoice Subtitle
                    </label>
                    <input
                      type="text"
                      value={config.transporter_subtitle}
                      onChange={(e) => updateConfig({ transporter_subtitle: e.target.value })}
                      placeholder="NTN / SRB Registration #"
                      className={INPUT_FIELD}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-[17px] font-bold">
                      Office Address
                    </label>
                    <input
                      type="text"
                      value={officeAddress}
                      onChange={(e) => setOfficeAddress(e.target.value)}
                      placeholder="Enter office address"
                      className={INPUT_FIELD}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-[17px] font-bold">
                    Company Logo
                  </label>
                  <input
                    ref={settingsLogoRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-4">
                    {config.logo_base64 && (
                      <img
                        src={config.logo_base64}
                        alt="Brand Logo"
                        className="h-16 w-16 rounded-full border-2 border-[#2EA8E6] bg-[#DFF1FB] object-contain p-1.5"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => settingsLogoRef.current?.click()}
                      className="inline-flex h-[50px] items-center gap-2 rounded-full border-2 border-[#DCE1E7] bg-white px-6 font-display text-[16px] font-bold text-[#10141A] hover:border-[#2EA8E6]"
                    >
                      <Upload className="h-5 w-5 text-[#2EA8E6]" />
                      <span>{config.logo_base64 ? 'Replace Logo' : 'Upload Logo'}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* 2. Billing & Tax Defaults */}
              <section className={`${CARD_24} space-y-5 p-6 sm:p-8`}>
                <h2 className="font-display text-[21px] font-extrabold text-[#10141A]">
                  Billing &amp; Tax Defaults
                </h2>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                  <div>
                    <label className="mb-2 block text-[17px] font-bold">
                      Base Freight Rate ({currencyCode}/kg)
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      value={ratePeriods[0]?.rate ?? config.default_rate}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateConfig({ default_rate: val });
                        setRatePeriods((prev) =>
                          prev.map((p, idx) => (idx === 0 ? { ...p, rate: val } : p))
                        );
                      }}
                      placeholder="1.939"
                      className={`${INPUT_FIELD} font-display font-bold tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-[17px] font-bold">
                      Default SRB Tax (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={config.tax_percentage}
                      onChange={(e) => updateConfig({ tax_percentage: e.target.value })}
                      placeholder="15"
                      className={`${INPUT_FIELD} font-display font-bold tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-[17px] font-bold">Currency</label>
                    <select
                      value={currencyCode}
                      onChange={(e) => setCurrencyCode(e.target.value)}
                      className={`${INPUT_FIELD} font-display font-bold`}
                    >
                      <option value="PKR">PKR (Rs.)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>
                </div>

                <div className="divide-y divide-[#F2F4F7] pt-2">
                  <div className="flex items-center justify-between gap-4 py-4">
                    <div>
                      <p className="font-display text-[18px] font-bold text-[#10141A]">
                        Duplicate D.C # Red Alert
                      </p>
                      <p className="text-[15px] text-[#3D4651]">
                        Highlight duplicate Delivery Challan numbers automatically in the ledger
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={duplicateWarningEnabled}
                      onClick={() => setDuplicateWarningEnabled((v) => !v)}
                      className={`relative h-8 w-14 shrink-0 rounded-full transition ${
                        duplicateWarningEnabled ? 'bg-[#14653E]' : 'bg-[#DCE1E7]'
                      }`}
                    >
                      <span
                        className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                          duplicateWarningEnabled ? 'translate-x-7' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-4">
                    <div>
                      <p className="font-display text-[18px] font-bold text-[#10141A]">
                        Auto Weight-Tier Pricing
                      </p>
                      <p className="text-[15px] text-[#3D4651]">
                        Assign per-kg rate automatically from weight brackets on scanned slips
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={weightTiersEnabled}
                      onClick={() => setWeightTiersEnabled((v) => !v)}
                      className={`relative h-8 w-14 shrink-0 rounded-full transition ${
                        weightTiersEnabled ? 'bg-[#14653E]' : 'bg-[#DCE1E7]'
                      }`}
                    >
                      <span
                        className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                          weightTiersEnabled ? 'translate-x-7' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </section>

              {/* 3. Subscription & Usage */}
              <section className={`${CARD_24} space-y-5 p-6 sm:p-8`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-[21px] font-extrabold text-[#10141A]">
                    Subscription &amp; Usage
                  </h2>
                  <span className="rounded-full bg-[#DFF1FB] px-4 py-1 font-display text-[14px] font-bold text-[#10141A]">
                    Scanned: {scansUsed} / {limitLabel} DCs
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {TIER_OPTIONS.map((t) => {
                    const active = planTier === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          handlePlanChange(t.id);
                          notify('info', `Switched active subscription to ${t.title}.`);
                        }}
                        className={`flex flex-col justify-between rounded-[22px] p-5 text-left transition ${
                          active
                            ? 'bg-[#DFF1FB] ring-3 ring-[#2EA8E6]'
                            : 'border-2 border-[#DCE1E7] bg-white hover:border-[#2EA8E6]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-display text-[19px] font-extrabold text-[#10141A]">
                              {t.title}
                            </span>
                            {active && (
                              <span className="rounded-full bg-[#14653E] px-2.5 py-0.5 font-display text-[11px] font-bold text-white">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="mt-1 font-display text-[21px] font-extrabold text-[#10141A]">
                            {t.priceLabel}
                          </p>
                          <p className="text-[14px] font-bold text-[#3D4651]">{t.quotaLabel}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 4. System Health */}
              <section className={`${CARD_24} flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8`}>
                <div className="space-y-1">
                  <h2 className="font-display text-[21px] font-extrabold text-[#10141A]">
                    System &amp; Gemini Vision API Health
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 text-[16px] text-[#3D4651]">
                    <span className="inline-flex items-center gap-2 font-bold text-[#10141A]">
                      <span
                        className={`h-3 w-3 rounded-full ${
                          healthInfo.online && healthInfo.geminiReady
                            ? 'bg-[#14653E]'
                            : healthInfo.online
                            ? 'bg-amber-500'
                            : 'bg-[#991B1B]'
                        }`}
                      />
                      {healthInfo.online && healthInfo.geminiReady
                        ? 'FastAPI & Gemini Vision Connected'
                        : healthInfo.online
                        ? 'FastAPI Online • API Key Missing'
                        : 'Backend Server Offline'}
                    </span>
                    {healthInfo.online && healthInfo.model && (
                      <span>
                        &bull; Model: <strong>{healthInfo.model}</strong>
                        {healthInfo.latencyMs !== null && ` (${healthInfo.latencyMs} ms)`}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={healthInfo.checking}
                  onClick={() => runHealthCheck(true)}
                  className="inline-flex h-[50px] items-center gap-2 rounded-full bg-[#10141A] px-6 font-display text-[16px] font-bold text-white hover:opacity-95 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-4 w-4 text-[#2EA8E6] ${
                      healthInfo.checking ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Test Connection</span>
                </button>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
