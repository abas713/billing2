import React, { useMemo, useState } from 'react';
import { Plus, Search, Receipt, CheckCircle2, MessageSquare, Trash2, Eye, FileText, FilePlus2, FileDown } from 'lucide-react';
import type { AppConfiguration, Branch, Customer, Invoice } from '../lib/types';
import { formatRupiah, formatShortDate, getCurrentPeriod } from '../lib/format';
import { downloadInvoicePdf } from '../lib/invoicePdf';
import {
  PageHeading,
  StatusText,
  Modal,
  EmptyState,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLASS,
  LABEL_CLASS,
} from './ui';
import {
  InvoicePreviewModal,
  buildInvoicePreviewFromRecord,
  buildSampleInvoicePreview,
  type InvoicePreviewData,
} from './InvoicePreviewModal';

interface InvoicesViewProps {
  invoices: Invoice[];
  customers: Customer[];
  branches: Branch[];
  canManage: boolean;
  canPay: boolean;
  canSendWa: boolean;
  isSuperAdmin: boolean;
  activeLogoUrl?: string;
  appConfig?: AppConfiguration | null;
  onCreateInvoice: (payload: Omit<Invoice, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onSeedSampleInvoices: () => Promise<void>;
  onMarkPaid: (invoice: Invoice, method: string) => Promise<void>;
  onSendWhatsAppReminder: (invoice: Invoice) => Promise<void>;
  onDeleteInvoice: (id: string) => Promise<void>;
}

export function InvoicesView({
  invoices,
  customers,
  branches,
  canManage,
  canPay,
  canSendWa,
  isSuperAdmin,
  activeLogoUrl,
  appConfig,
  onCreateInvoice,
  onSeedSampleInvoices,
  onMarkPaid,
  onSendWhatsAppReminder,
  onDeleteInvoice,
}: InvoicesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'overdue' | 'paid'>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<Invoice | null>(null);
  const [previewData, setPreviewData] = useState<InvoicePreviewData | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('Transfer BCA');
  const [customerId, setCustomerId] = useState('');
  const [period, setPeriod] = useState(getCurrentPeriod());
  const [dueDate, setDueDate] = useState(`${getCurrentPeriod()}-15`);
  const [amount, setAmount] = useState(0);
  const [saving, setSaving] = useState(false);

  async function handleSeedSamples() {
    setSeeding(true);
    try {
      await onSeedSampleInvoices();
    } finally {
      setSeeding(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return inv.invoiceNo.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q);
    });
  }, [invoices, search, statusFilter]);

  function openCreate() {
    const first = customers[0];
    setCustomerId(first?.id || '');
    setAmount(first?.monthlyFee || 0);
    setPeriod(getCurrentPeriod());
    setDueDate(`${getCurrentPeriod()}-${String(first?.billingDay || appConfig?.defaultBillingDay || 15).padStart(2, '0')}`);
    setCreateOpen(true);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;
    setSaving(true);
    try {
      const brCode = branches.find((b) => b.id === cust.branchId)?.code.replace(/[^A-Z0-9]/g, '') || 'ISP';
      const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
      const prefix = (appConfig?.invoicePrefix || 'INV').replace(/[^A-Z0-9_-]/gi, '').toUpperCase() || 'INV';
      await onCreateInvoice({
        branchId: cust.branchId,
        customerId: cust.id,
        customerName: cust.fullName,
        invoiceNo: `${prefix}-${brCode}-${period.replace('-', '')}-${suffix}`,
        period,
        amount: Number(amount) || 0,
        dueDate,
        status: 'unpaid',
        paymentMethod: '',
        whatsappSent: false,
        paidAt: '',
      });
      setCreateOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmPay(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    try {
      await onMarkPaid(payTarget, paymentMethod);
      setPayTarget(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="Tagihan & Invoice"
        description="Kelola penerbitan tagihan bulanan, pencatatan pembayaran lunas, dan pengiriman pengingat melalui WhatsApp Gateway."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewData(buildSampleInvoicePreview(branches, customers, activeLogoUrl, appConfig))}
              className={BTN_SECONDARY}
            >
              <FileText className="w-4 h-4" />
              Contoh Invoice
            </button>
            {canManage && customers.length > 0 && (
              <button
                type="button"
                onClick={handleSeedSamples}
                disabled={seeding}
                className={BTN_SECONDARY}
              >
                <FilePlus2 className="w-4 h-4" />
                {seeding ? 'Membuat...' : 'Muat Contoh'}
              </button>
            )}
            {canManage && (
              <button type="button" onClick={openCreate} disabled={customers.length === 0} className={BTN_PRIMARY}>
                <Plus className="w-4 h-4" />
                Buat Invoice
              </button>
            )}
          </div>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg w-fit">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'unpaid', label: 'Belum Bayar' },
            { key: 'overdue', label: 'Terlambat' },
            { key: 'paid', label: 'Lunas' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key as typeof statusFilter)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.key ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs' : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no invoice atau pelanggan..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Belum ada invoice"
          description="Terbitkan tagihan bulanan untuk pelanggan agar dapat dilacak, dicetak, dan dikirimkan notifikasi WhatsApp."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewData(buildSampleInvoicePreview(branches, customers, activeLogoUrl, appConfig))}
                className={BTN_SECONDARY}
              >
                <FileText className="w-4 h-4" />
                Lihat Contoh Invoice
              </button>
              {canManage && customers.length > 0 && (
                <button
                  type="button"
                  onClick={handleSeedSamples}
                  disabled={seeding}
                  className={BTN_PRIMARY}
                >
                  <FilePlus2 className="w-4 h-4" />
                  {seeding ? 'Membuat...' : 'Buat 3 Contoh Invoice'}
                </button>
              )}
            </div>
          }
        />
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left font-medium px-5 py-3">No Invoice</th>
                  <th className="text-left font-medium px-4 py-3">Pelanggan</th>
                  <th className="text-left font-medium px-4 py-3">Periode / Jatuh Tempo</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-left font-medium px-4 py-3">Notifikasi WA</th>
                  <th className="text-right font-medium px-4 py-3">Nominal</th>
                  <th className="text-right font-medium px-5 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <td className="px-5 py-3 font-mono text-xs text-zinc-800 dark:text-zinc-100 whitespace-nowrap">{inv.invoiceNo}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-900 dark:text-zinc-50">{inv.customerName}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {inv.paymentMethod ? `${inv.paymentMethod} · ${inv.paidAt}` : 'Menunggu pembayaran'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      <div className="font-mono">{inv.period}</div>
                      <div>Jatuh tempo {formatShortDate(inv.dueDate)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusText
                        tone={
                          inv.status === 'paid'
                            ? 'success'
                            : inv.status === 'overdue'
                              ? 'danger'
                              : inv.status === 'unpaid'
                                ? 'warning'
                                : 'neutral'
                        }
                        label={
                          inv.status === 'paid'
                            ? 'Lunas'
                            : inv.status === 'overdue'
                              ? 'Terlambat'
                              : inv.status === 'unpaid'
                                ? 'Belum Bayar'
                                : 'Dibatalkan'
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                      {inv.whatsappSent ? 'Terkirim' : 'Belum dikirim'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums whitespace-nowrap">
                      {formatRupiah(inv.amount)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewData(buildInvoicePreviewFromRecord(inv, customers, branches, activeLogoUrl, appConfig))}
                          title="Lihat & Cetak (A4 / Termal)"
                          className="p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadInvoicePdf(buildInvoicePreviewFromRecord(inv, customers, branches, activeLogoUrl, appConfig), {
                              mode: 'a4',
                              includePpn: false,
                            })
                          }
                          title="Unduh PDF (A4)"
                          className="p-1.5 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md cursor-pointer"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        {canPay && (inv.status === 'unpaid' || inv.status === 'overdue') && (
                          <button
                            type="button"
                            onClick={() => setPayTarget(inv)}
                            title="Konfirmasi Lunas"
                            className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-md cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {canSendWa && (
                          <button
                            type="button"
                            onClick={() => onSendWhatsAppReminder(inv)}
                            title="Kirim Notifikasi WhatsApp"
                            className="p-1.5 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                        )}
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => onDeleteInvoice(inv.id)}
                            title="Hapus Invoice"
                            className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={createOpen} title="Terbitkan Invoice Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className={LABEL_CLASS}>Pelanggan</label>
            <select
              value={customerId}
              onChange={(e) => {
                const c = customers.find((item) => item.id === e.target.value);
                setCustomerId(e.target.value);
                if (c) setAmount(c.monthlyFee);
              }}
              className={INPUT_CLASS}
              required
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} — {c.packageName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Periode (YYYY-MM)</label>
              <input type="text" value={period} onChange={(e) => setPeriod(e.target.value)} className={`${INPUT_CLASS} font-mono`} required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Jatuh Tempo</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={INPUT_CLASS} required />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Nominal Tagihan (Rp)</label>
            <input type="number" min={0} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={`${INPUT_CLASS} font-mono`} required />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setCreateOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Menyimpan...' : 'Terbitkan Invoice'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(payTarget)} title="Konfirmasi Pembayaran Lunas" onClose={() => setPayTarget(null)}>
        {payTarget && (
          <form onSubmit={handleConfirmPay} className="space-y-4">
            <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-800 text-sm">
              <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{payTarget.invoiceNo}</div>
              <div className="font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5">{payTarget.customerName}</div>
              <div className="font-mono font-bold text-teal-700 dark:text-teal-400 mt-1">{formatRupiah(payTarget.amount)}</div>
            </div>
            <div>
              <label className={LABEL_CLASS}>Metode Pembayaran</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={INPUT_CLASS}>
                <option value="QRIS">QRIS</option>
                <option value="Transfer BCA">Transfer BCA</option>
                <option value="Transfer Mandiri">Transfer Mandiri</option>
                <option value="Transfer BRI">Transfer BRI</option>
                <option value="Tunai Kantor Cabang">Tunai Kantor Cabang</option>
                <option value="Virtual Account">Virtual Account</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button type="button" onClick={() => setPayTarget(null)} className={BTN_SECONDARY}>Batal</button>
              <button type="submit" disabled={saving} className={BTN_PRIMARY}>
                {saving ? 'Memproses...' : 'Tandai Lunas'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <InvoicePreviewModal
        open={Boolean(previewData)}
        data={previewData}
        onClose={() => setPreviewData(null)}
        canPublishSample={canManage && customers.length > 0}
        onPublishSample={async () => {
          await handleSeedSamples();
          setPreviewData(null);
        }}
      />
    </div>
  );
}
