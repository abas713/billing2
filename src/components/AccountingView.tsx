import React, { useMemo, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Download,
  FileDown,
  Search,
  Pencil,
  Trash2,
  BookOpen,
  TrendingUp,
  TrendingDown,
  Wallet,
  Percent,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { AppConfiguration, Branch, Invoice, LedgerCategory, LedgerEntry, LedgerEntryType } from '../lib/types';
import { downloadTextFile, formatRupiah, formatShortDate, getCurrentPeriod } from '../lib/format';
import {
  LEDGER_CATEGORY_LABEL,
  buildLedgerCsv,
  downloadAccountingTaxPdf,
} from '../lib/accountingPdf';
import { useIsDark } from './ThemeToggle';
import {
  PageHeading,
  StatusText,
  Modal,
  EmptyState,
  BTN_PRIMARY,
  BTN_SECONDARY,
  BTN_DANGER,
  INPUT_CLASS,
  LABEL_CLASS,
} from './ui';

export interface SaveLedgerEntryInput {
  id?: string;
  branchId: string;
  entryDate: string;
  period: string;
  entryType: LedgerEntryType;
  category: LedgerCategory;
  description: string;
  referenceNo: string;
  amount: number;
  taxAmount: number;
  paymentMethod: string;
  sourceInvoiceId: string;
  notes: string;
}

interface AccountingViewProps {
  entries: LedgerEntry[];
  invoices: Invoice[];
  branches: Branch[];
  selectedBranchId: string;
  canManage: boolean;
  activeLogoUrl?: string;
  appConfig?: AppConfiguration | null;
  onSaveEntry: (payload: SaveLedgerEntryInput) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onSyncPaidInvoices: (includePpn11: boolean) => Promise<void>;
}

const INCOME_CATEGORIES: LedgerCategory[] = [
  'internet_billing',
  'hotspot_voucher',
  'installation_fee',
  'other',
];

const EXPENSE_CATEGORIES: LedgerCategory[] = [
  'upstream_bandwidth',
  'equipment',
  'salary',
  'operational',
  'tax_payment',
  'other',
];

function formatCompactRp(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}jt`;
  if (Math.abs(v) >= 1_000) return `${Math.round(v / 1_000)}rb`;
  return String(v);
}

export function AccountingView({
  entries,
  invoices,
  branches,
  selectedBranchId,
  canManage,
  activeLogoUrl,
  appConfig,
  onSaveEntry,
  onDeleteEntry,
  onSyncPaidInvoices,
}: AccountingViewProps) {
  const isDark = useIsDark();
  const [tab, setTab] = useState<'ledger' | 'pnl' | 'tax'>('ledger');
  const [periodFilter, setPeriodFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | LedgerEntryType>('all');
  const [search, setSearch] = useState('');
  const [taxScheme, setTaxScheme] = useState<'ppn' | 'pph_final'>('ppn');
  const [ppnRate, setPpnRate] = useState<11 | 12>(11);
  const [autoEstimateTax, setAutoEstimateTax] = useState(true);
  const [syncWithPpn, setSyncWithPpn] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LedgerEntry | null>(null);
  const [includeTaxInForm, setIncludeTaxInForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState<SaveLedgerEntryInput>({
    branchId: '',
    entryDate: new Date().toISOString().slice(0, 10),
    period: getCurrentPeriod(),
    entryType: 'expense',
    category: 'operational',
    description: '',
    referenceNo: '',
    amount: 0,
    taxAmount: 0,
    paymentMethod: 'Transfer BCA',
    sourceInvoiceId: '',
    notes: '',
  });

  const branchNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.name);
    return map;
  }, [branches]);

  const unsyncedPaidInvoices = useMemo(() => {
    const syncedSet = new Set(entries.map((e) => e.sourceInvoiceId).filter(Boolean));
    return invoices.filter((inv) => inv.status === 'paid' && !syncedSet.has(inv.id));
  }, [entries, invoices]);

  const availablePeriods = useMemo(() => {
    const set = new Set<string>([getCurrentPeriod()]);
    for (const e of entries) if (e.period) set.add(e.period);
    return Array.from(set).sort().reverse();
  }, [entries]);

  const periodEntries = useMemo(() => {
    return entries.filter((e) => (periodFilter === 'all' ? true : e.period === periodFilter));
  }, [entries, periodFilter]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodEntries.filter((e) => {
      if (typeFilter !== 'all' && e.entryType !== typeFilter) return false;
      if (!q) return true;
      return (
        e.description.toLowerCase().includes(q) ||
        e.referenceNo.toLowerCase().includes(q) ||
        LEDGER_CATEGORY_LABEL[e.category].toLowerCase().includes(q) ||
        e.notes.toLowerCase().includes(q)
      );
    });
  }, [periodEntries, typeFilter, search]);

  const summary = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let recordedPpnOutput = 0;
    let recordedPpnInput = 0;
    let estPpnOutput = 0;

    const factor = ppnRate / (100 + ppnRate);
    for (const e of periodEntries) {
      if (e.entryType === 'income') {
        totalIncome += e.amount;
        recordedPpnOutput += e.taxAmount || 0;
        estPpnOutput += e.taxAmount > 0 ? e.taxAmount : autoEstimateTax ? Math.round(e.amount * factor) : 0;
      } else {
        totalExpense += e.amount;
        recordedPpnInput += e.taxAmount || 0;
      }
    }

    const netProfit = totalIncome - totalExpense;
    const ppnOutput = taxScheme === 'ppn' ? estPpnOutput : recordedPpnOutput;
    const ppnInput = recordedPpnInput;
    const ppnNet = ppnOutput - ppnInput;
    const dppOutput = Math.max(0, totalIncome - ppnOutput);
    const pphFinalEstimate = Math.round(totalIncome * 0.005);

    return {
      totalIncome,
      totalExpense,
      netProfit,
      ppnOutput,
      ppnInput,
      ppnNet,
      dppOutput,
      pphFinalEstimate,
      recordedPpnOutput,
    };
  }, [periodEntries, ppnRate, autoEstimateTax, taxScheme]);

  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { period: string; pemasukan: number; pengeluaran: number; ppnKeluaran: number; ppnMasukan: number }>();
    const factor = ppnRate / (100 + ppnRate);
    for (const e of entries) {
      const p = e.period || getCurrentPeriod();
      const row = map.get(p) || { period: p, pemasukan: 0, pengeluaran: 0, ppnKeluaran: 0, ppnMasukan: 0 };
      if (e.entryType === 'income') {
        row.pemasukan += e.amount;
        row.ppnKeluaran += e.taxAmount > 0 ? e.taxAmount : autoEstimateTax ? Math.round(e.amount * factor) : 0;
      } else {
        row.pengeluaran += e.amount;
        row.ppnMasukan += e.taxAmount || 0;
      }
      map.set(p, row);
    }
    return Array.from(map.values()).sort((a, b) => a.period.localeCompare(b.period)).slice(-6);
  }, [entries, ppnRate, autoEstimateTax]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { category: LedgerCategory; entryType: LedgerEntryType; total: number; count: number }>();
    for (const e of periodEntries) {
      const key = `${e.entryType}:${e.category}`;
      const row = map.get(key) || { category: e.category, entryType: e.entryType, total: 0, count: 0 };
      row.total += e.amount;
      row.count += 1;
      map.set(key, row);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [periodEntries]);

  function openCreate(defaultType: LedgerEntryType = 'expense') {
    setEditingEntry(null);
    setFormError('');
    setIncludeTaxInForm(false);
    const today = new Date().toISOString().slice(0, 10);
    setForm({
      branchId: selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '',
      entryDate: today,
      period: today.slice(0, 7),
      entryType: defaultType,
      category: defaultType === 'income' ? 'internet_billing' : 'operational',
      description: '',
      referenceNo: '',
      amount: 0,
      taxAmount: 0,
      paymentMethod: 'Transfer BCA',
      sourceInvoiceId: '',
      notes: '',
    });
    setModalOpen(true);
  }

  function openEdit(e: LedgerEntry) {
    setEditingEntry(e);
    setFormError('');
    setIncludeTaxInForm(e.taxAmount > 0);
    setForm({
      id: e.id,
      branchId: e.branchId,
      entryDate: e.entryDate,
      period: e.period,
      entryType: e.entryType,
      category: e.category,
      description: e.description,
      referenceNo: e.referenceNo,
      amount: e.amount,
      taxAmount: e.taxAmount,
      paymentMethod: e.paymentMethod,
      sourceInvoiceId: e.sourceInvoiceId,
      notes: e.notes,
    });
    setModalOpen(true);
  }

  function recalcTax(amountVal: number, checked: boolean) {
    if (!checked || amountVal <= 0) return 0;
    return Math.round((amountVal * ppnRate) / (100 + ppnRate));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!form.branchId) {
      setFormError('Pilih kantor cabang terlebih dahulu.');
      return;
    }
    if (form.description.trim().length < 2) {
      setFormError('Deskripsi transaksi minimal 2 karakter.');
      return;
    }
    const amt = Math.max(0, Math.round(Number(form.amount) || 0));
    const tax = Math.min(amt, Math.max(0, Math.round(Number(form.taxAmount) || 0)));
    setSaving(true);
    try {
      await onSaveEntry({
        ...form,
        period: form.entryDate.slice(0, 7) || form.period,
        description: form.description.trim().slice(0, 200),
        referenceNo: form.referenceNo.trim().slice(0, 64),
        amount: amt,
        taxAmount: tax,
        paymentMethod: form.paymentMethod.trim().slice(0, 48),
        notes: form.notes.trim().slice(0, 300),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncClick() {
    setSyncing(true);
    try {
      await onSyncPaidInvoices(syncWithPpn);
    } finally {
      setSyncing(false);
    }
  }

  function handleExportCsv() {
    const csv = buildLedgerCsv(periodEntries, branchNameMap);
    const label = periodFilter === 'all' ? 'semua-periode' : periodFilter;
    downloadTextFile(`pembukuan-pajak-${label}.csv`, csv, 'text/csv;charset=utf-8');
  }

  function handleExportPdf() {
    const brLabel =
      selectedBranchId === 'all'
        ? 'Semua Cabang'
        : branchNameMap.get(selectedBranchId) || selectedBranchId;
    downloadAccountingTaxPdf({
      branchLabel: brLabel,
      periodLabel: periodFilter === 'all' ? 'Semua Periode' : periodFilter,
      taxScheme,
      ppnRatePercent: ppnRate,
      logoDataUrl: activeLogoUrl,
      companyName: appConfig?.companyName,
      npwp: appConfig?.npwp,
      totalIncome: summary.totalIncome,
      totalExpense: summary.totalExpense,
      netProfit: summary.netProfit,
      ppnOutput: summary.ppnOutput,
      ppnInput: summary.ppnInput,
      ppnNet: summary.ppnNet,
      dppOutput: summary.dppOutput,
      pphFinalEstimate: summary.pphFinalEstimate,
      entries: periodEntries,
    });
  }

  const categoryChoices = form.entryType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-5">
      <PageHeading
        title="Pembukuan & Laporan Pajak"
        description="Catat pemasukan & pengeluaran operasional, sinkronkan invoice lunas otomatis ke database buku kas, serta rekap laporan PPN / PPh Final."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleExportCsv} className={BTN_SECONDARY}>
              <Download className="w-4 h-4" />
              CSV
            </button>
            <button type="button" onClick={handleExportPdf} className={BTN_SECONDARY}>
              <FileDown className="w-4 h-4" />
              Unduh PDF
            </button>
            {canManage && (
              <button type="button" onClick={() => openCreate('expense')} className={BTN_PRIMARY}>
                <Plus className="w-4 h-4" />
                Catat Transaksi
              </button>
            )}
          </div>
        }
      />

      {/* Sync Banner for Unsynced Paid Invoices */}
      {canManage && unsyncedPaidInvoices.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 text-xs text-teal-900 dark:text-teal-200">
          <div className="flex flex-col gap-1">
            <div className="font-semibold">
              Ditemukan {unsyncedPaidInvoices.length} invoice lunas yang belum masuk buku kas.
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={syncWithPpn}
                onChange={(e) => setSyncWithPpn(e.target.checked)}
                className="rounded border-teal-400 text-teal-700"
              />
              Pisahkan PPN {ppnRate}% (termasuk) saat sinkronisasi
            </label>
          </div>
          <button
            type="button"
            onClick={handleSyncClick}
            disabled={syncing}
            className={BTN_PRIMARY}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Menyinkronkan...' : 'Sinkronkan Invoice Lunas'}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Total Pemasukan</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="font-mono text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums truncate">
            {formatRupiah(summary.totalIncome)}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Total Pengeluaran</span>
            <TrendingDown className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
          </div>
          <div className="font-mono text-xl sm:text-2xl font-bold text-red-700 dark:text-red-400 mt-1 tabular-nums truncate">
            {formatRupiah(summary.totalExpense)}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Laba / Rugi Bersih</span>
            <Wallet className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          </div>
          <div
            className={`font-mono text-xl sm:text-2xl font-bold mt-1 tabular-nums truncate ${
              summary.netProfit >= 0 ? 'text-teal-700 dark:text-teal-400' : 'text-red-700 dark:text-red-400'
            }`}
          >
            {formatRupiah(summary.netProfit)}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>{taxScheme === 'ppn' ? `Est. PPN Kurang Bayar (${ppnRate}%)` : 'Est. PPh Final 0,5%'}</span>
            <Percent className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="font-mono text-xl sm:text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums truncate">
            {formatRupiah(taxScheme === 'ppn' ? summary.ppnNet : summary.pphFinalEstimate)}
          </div>
        </div>
      </div>

      {/* Tabs & Period Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg overflow-x-auto w-fit">
          {[
            { key: 'ledger', label: `Buku Kas (${periodEntries.length})` },
            { key: 'pnl', label: 'Laba Rugi & Grafik' },
            { key: 'tax', label: 'Laporan Pajak' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.key
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className={`${INPUT_CLASS} sm:w-44 font-mono`}
          >
            <option value="all">Semua Periode</option>
            {availablePeriods.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          {tab === 'ledger' && (
            <>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                className={`${INPUT_CLASS} sm:w-36`}
              >
                <option value="all">Semua Tipe</option>
                <option value="income">Pemasukan</option>
                <option value="expense">Pengeluaran</option>
              </select>
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari transaksi..."
                  className={`${INPUT_CLASS} pl-9`}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: BUKU KAS */}
      {tab === 'ledger' && (
        filteredEntries.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Belum ada catatan buku kas"
            description="Catat pemasukan/pengeluaran operasional secara manual atau sinkronkan invoice yang sudah lunas langsung ke database pembukuan."
            action={
              canManage ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {unsyncedPaidInvoices.length > 0 && (
                    <button type="button" onClick={handleSyncClick} disabled={syncing} className={BTN_SECONDARY}>
                      <RefreshCw className="w-4 h-4" />
                      Sinkronkan {unsyncedPaidInvoices.length} Invoice Lunas
                    </button>
                  )}
                  <button type="button" onClick={() => openCreate('income')} className={BTN_PRIMARY}>
                    <Plus className="w-4 h-4" />
                    Catat Transaksi Pertama
                  </button>
                </div>
              ) : undefined
            }
          />
        ) : (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Tanggal</th>
                    <th className="text-left font-medium px-4 py-3">Deskripsi &amp; Kategori</th>
                    <th className="text-left font-medium px-4 py-3">Referensi / Metode</th>
                    <th className="text-left font-medium px-4 py-3">Tipe</th>
                    <th className="text-right font-medium px-4 py-3">Pajak</th>
                    <th className="text-right font-medium px-4 py-3">Nominal</th>
                    {canManage && <th className="text-right font-medium px-5 py-3">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredEntries.map((e) => (
                    <tr key={e.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <td className="px-5 py-3 text-xs font-mono text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {formatShortDate(e.entryDate)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900 dark:text-zinc-50">{e.description}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          {LEDGER_CATEGORY_LABEL[e.category]}
                          {e.sourceInvoiceId && ' · Sinkron Invoice'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        <div className="font-mono">{e.referenceNo || '-'}</div>
                        <div>{e.paymentMethod || '-'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusText
                          tone={e.entryType === 'income' ? 'success' : 'danger'}
                          label={e.entryType === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        {e.taxAmount > 0 ? formatRupiah(e.taxAmount) : '-'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          e.entryType === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {e.entryType === 'income' ? '+' : '-'} {formatRupiah(e.amount)}
                      </td>
                      {canManage && (
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(e)}
                              title="Edit Transaksi"
                              className="p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(e)}
                              title="Hapus Transaksi"
                              className="p-1.5 text-zinc-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* TAB 2: LABA RUGI & GRAFIK */}
      {tab === 'pnl' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
            <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50 mb-4">
              Arus Kas Bulanan (Pemasukan vs Pengeluaran)
            </h3>
            {monthlyChartData.length === 0 ? (
              <div className="py-14 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Belum ada data transaksi untuk ditampilkan dalam grafik.
              </div>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#27272a' : '#e4e4e7'} />
                    <XAxis dataKey="period" tick={{ fill: isDark ? '#a1a1aa' : '#52525b', fontSize: 11 }} />
                    <YAxis tickFormatter={formatCompactRp} tick={{ fill: isDark ? '#a1a1aa' : '#52525b', fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: unknown) => formatRupiah(Number(val) || 0)}
                      contentStyle={{
                        backgroundColor: isDark ? '#18181b' : '#ffffff',
                        borderColor: isDark ? '#3f3f46' : '#e4e4e7',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="pemasukan" name="Pemasukan" fill={isDark ? '#14b8a6' : '#0f766e'} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="pengeluaran" name="Pengeluaran" fill={isDark ? '#f87171' : '#dc2626'} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
            <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50 mb-3">
              Rincian per Kategori
            </h3>
            {categoryBreakdown.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Belum ada transaksi pada periode ini.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {categoryBreakdown.map((item) => (
                  <div key={`${item.entryType}:${item.category}`} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {LEDGER_CATEGORY_LABEL[item.category]}
                      </div>
                      <div className="text-zinc-500 dark:text-zinc-400">
                        {item.entryType === 'income' ? 'Pemasukan' : 'Pengeluaran'} · {item.count} transaksi
                      </div>
                    </div>
                    <div
                      className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                        item.entryType === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {formatRupiah(item.total)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LAPORAN PAJAK */}
      {tab === 'tax' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setTaxScheme('ppn')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    taxScheme === 'ppn'
                      ? 'bg-white dark:bg-zinc-900 text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  PKP — PPN ({ppnRate}%)
                </button>
                <button
                  type="button"
                  onClick={() => setTaxScheme('pph_final')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    taxScheme === 'pph_final'
                      ? 'bg-white dark:bg-zinc-900 text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  UMKM — PPh Final 0,5%
                </button>
              </div>

              {taxScheme === 'ppn' && (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoEstimateTax}
                      onChange={(e) => setAutoEstimateTax(e.target.checked)}
                    />
                    Estimasi PPN otomatis jika kolom pajak kosong
                  </label>
                  <select
                    value={ppnRate}
                    onChange={(e) => setPpnRate(Number(e.target.value) as 11 | 12)}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-xs"
                  >
                    <option value={11}>Tarif 11%</option>
                    <option value={12}>Tarif 12%</option>
                  </select>
                </div>
              )}
            </div>

            {taxScheme === 'ppn' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">DPP Pemasukan</div>
                  <div className="font-mono text-lg font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
                    {formatRupiah(summary.dppOutput)}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">PPN Keluaran ({ppnRate}%)</div>
                  <div className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                    {formatRupiah(summary.ppnOutput)}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">PPN Masukan</div>
                  <div className="font-mono text-lg font-bold text-sky-700 dark:text-sky-400 mt-1 tabular-nums">
                    {formatRupiah(summary.ppnInput)}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                  <div className="text-xs text-amber-800 dark:text-amber-300 font-medium">
                    PPN Kurang / (Lebih) Bayar
                  </div>
                  <div className="font-mono text-lg font-bold text-amber-800 dark:text-amber-300 mt-1 tabular-nums">
                    {formatRupiah(summary.ppnNet)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">Omzet Bruto ({periodFilter === 'all' ? 'Semua Periode' : periodFilter})</div>
                  <div className="font-mono text-xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
                    {formatRupiah(summary.totalIncome)}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                  <div className="text-xs text-amber-800 dark:text-amber-300 font-medium">
                    Estimasi PPh Final 0,5% (PP 55/2022)
                  </div>
                  <div className="font-mono text-xl font-bold text-amber-800 dark:text-amber-300 mt-1 tabular-nums">
                    {formatRupiah(summary.pphFinalEstimate)}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-zinc-400" />
              <span>
                Perhitungan di atas adalah estimasi pembukuan internal berdasarkan catatan buku kas. Verifikasi kembali faktur pajak serta aturan PTKP/omzet bersama konsultan pajak sebelum pelaporan resmi melalui DJP Online / Coretax.
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                Rekap Pajak per Bulan
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Periode</th>
                    <th className="text-right font-medium px-4 py-3">Omzet Bruto</th>
                    <th className="text-right font-medium px-4 py-3">Pengeluaran</th>
                    <th className="text-right font-medium px-4 py-3">
                      {taxScheme === 'ppn' ? `PPN Keluaran (${ppnRate}%)` : 'Dasar PPh'}
                    </th>
                    <th className="text-right font-medium px-4 py-3">
                      {taxScheme === 'ppn' ? 'PPN Masukan' : 'Tarif'}
                    </th>
                    <th className="text-right font-medium px-5 py-3">
                      {taxScheme === 'ppn' ? 'PPN Terutang' : 'Est. PPh 0,5%'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {monthlyChartData.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                        Belum ada data pembukuan untuk direkap.
                      </td>
                    </tr>
                  ) : (
                    monthlyChartData.map((row) => {
                      const ppnDiff = row.ppnKeluaran - row.ppnMasukan;
                      const pph = Math.round(row.pemasukan * 0.005);
                      return (
                        <tr key={row.period} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                            {row.period}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                            {formatRupiah(row.pemasukan)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                            {formatRupiah(row.pengeluaran)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(taxScheme === 'ppn' ? row.ppnKeluaran : row.pemasukan)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                            {taxScheme === 'ppn' ? formatRupiah(row.ppnMasukan) : '0,5%'}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs font-bold tabular-nums text-amber-700 dark:text-amber-400">
                            {formatRupiah(taxScheme === 'ppn' ? ppnDiff : pph)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editingEntry ? 'Edit Transaksi Buku Kas' : 'Catat Transaksi Buku Kas'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Tipe Transaksi</label>
              <select
                value={form.entryType}
                onChange={(e) => {
                  const nextType = e.target.value as LedgerEntryType;
                  setForm({
                    ...form,
                    entryType: nextType,
                    category: nextType === 'income' ? 'internet_billing' : 'operational',
                  });
                }}
                className={INPUT_CLASS}
              >
                <option value="income">Pemasukan</option>
                <option value="expense">Pengeluaran</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Kategori</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as LedgerCategory })}
                className={INPUT_CLASS}
              >
                {categoryChoices.map((c) => (
                  <option key={c} value={c}>
                    {LEDGER_CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Tanggal</label>
              <input
                type="date"
                value={form.entryDate}
                onChange={(e) => setForm({ ...form, entryDate: e.target.value, period: e.target.value.slice(0, 7) })}
                className={INPUT_CLASS}
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Kantor Cabang</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                disabled={Boolean(editingEntry)}
                className={INPUT_CLASS}
                required
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Deskripsi</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Contoh: Bayar bandwidth upstream bulan ini / Penjualan voucher..."
              className={INPUT_CLASS}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Nominal Total (Rp)</label>
              <input
                type="number"
                min={0}
                value={form.amount}
                onChange={(e) => {
                  const val = Number(e.target.value) || 0;
                  setForm({
                    ...form,
                    amount: val,
                    taxAmount: includeTaxInForm ? recalcTax(val, true) : form.taxAmount,
                  });
                }}
                className={`${INPUT_CLASS} font-mono`}
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Komponen PPN / Pajak (Rp)</label>
              <input
                type="number"
                min={0}
                max={form.amount || undefined}
                value={form.taxAmount}
                onChange={(e) => setForm({ ...form, taxAmount: Number(e.target.value) || 0 })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeTaxInForm}
              onChange={(e) => {
                const checked = e.target.checked;
                setIncludeTaxInForm(checked);
                setForm({ ...form, taxAmount: recalcTax(form.amount, checked) });
              }}
            />
            Hitung otomatis PPN {ppnRate}% (sudah termasuk dalam nominal total)
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>No Referensi / Kwitansi</label>
              <input
                type="text"
                value={form.referenceNo}
                onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
                placeholder="INV / FP / Kwitansi"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Metode Pembayaran</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className={INPUT_CLASS}
              >
                <option value="Transfer BCA">Transfer BCA</option>
                <option value="Transfer Mandiri">Transfer Mandiri</option>
                <option value="Transfer BRI">Transfer BRI</option>
                <option value="QRIS">QRIS</option>
                <option value="Tunai">Tunai</option>
                <option value="Virtual Account">Virtual Account</option>
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Catatan (Opsional)</label>
            <textarea
              rows={2}
              maxLength={300}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : editingEntry ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Hapus Catatan Buku Kas?"
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Transaksi <strong className="text-zinc-900 dark:text-zinc-50">{deleteTarget.description}</strong> sebesar{' '}
              <span className="font-mono font-semibold">{formatRupiah(deleteTarget.amount)}</span> akan dihapus permanen.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button type="button" onClick={() => setDeleteTarget(null)} className={BTN_SECONDARY}>
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  await onDeleteEntry(id);
                }}
                className={BTN_DANGER}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
