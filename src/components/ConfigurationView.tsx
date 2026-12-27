import React, { useEffect, useState } from 'react';
import {
  Building2,
  CreditCard,
  Plus,
  Trash2,
  Save,
  Copy,
  Check,
  ShieldCheck,
  Lock,
  Landmark,
} from 'lucide-react';
import type { AppConfiguration, BankAccount, PaymentGatewayProvider } from '../lib/types';
import {
  PageHeading,
  StatusText,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLASS,
  LABEL_CLASS,
} from './ui';

export type SaveAppConfigInput = Omit<AppConfiguration, 'id' | 'updatedBy' | 'updatedAt'>;

interface ConfigurationViewProps {
  config: AppConfiguration | null;
  canManage: boolean;
  onSaveConfig: (payload: SaveAppConfigInput) => Promise<void>;
}

const DEFAULT_CONFIG: SaveAppConfigInput = {
  companyName: 'NusaNet Billing',
  tagline: 'Layanan Internet Broadband & FTTH',
  npwp: '',
  email: '',
  phone: '',
  whatsapp: '',
  website: '',
  address: '',
  city: '',
  invoicePrefix: 'INV',
  invoiceFooter: 'Terima kasih atas kepercayaan Anda menggunakan layanan kami.',
  defaultBillingDay: 15,
  bankAccounts: [
    { bankName: 'BCA', accountNumber: '123-456-7890', accountHolder: 'PT NusaNet Jaringan Indonesia' },
    { bankName: 'Mandiri', accountNumber: '124-000-987654-3', accountHolder: 'PT NusaNet Jaringan Indonesia' },
  ],
  paymentGatewayProvider: 'midtrans',
  paymentGatewayMode: 'sandbox',
  paymentGatewayEnabled: false,
  paymentMerchantCode: '',
  paymentServerKeyEnv: 'MIDTRANS_SERVER_KEY',
  paymentClientKeyRef: 'VITE_MIDTRANS_CLIENT_KEY',
  paymentCallbackUrl: '',
  paymentAutoVerify: true,
  paymentFeeBearer: 'customer',
  paymentChannels: ['QRIS', 'VA BCA', 'VA Mandiri', 'VA BRI'],
};

const PROVIDER_META: Record<
  PaymentGatewayProvider,
  { label: string; serverEnv: string; clientEnv: string; desc: string }
> = {
  midtrans: {
    label: 'Midtrans',
    serverEnv: 'MIDTRANS_SERVER_KEY',
    clientEnv: 'VITE_MIDTRANS_CLIENT_KEY',
    desc: 'Populer di Indonesia (QRIS, GoPay, ShopeePay, VA BCA/Mandiri/BRI/BNI, Alfamart).',
  },
  xendit: {
    label: 'Xendit',
    serverEnv: 'XENDIT_SECRET_KEY',
    clientEnv: 'VITE_XENDIT_PUBLIC_KEY',
    desc: 'Mendukung Virtual Account otomatis, e-wallet, QRIS dinamis, dan invoice link.',
  },
  tripay: {
    label: 'Tripay',
    serverEnv: 'TRIPAY_PRIVATE_KEY',
    clientEnv: 'TRIPAY_API_KEY',
    desc: 'Biaya transaksi kompetitif untuk ISP & RT/RW Net dengan banyak kanal lokal.',
  },
  duitku: {
    label: 'Duitku',
    serverEnv: 'DUITKU_API_KEY',
    clientEnv: 'DUITKU_MERCHANT_CODE',
    desc: 'Integrasi VA, QRIS, retail, dan e-wallet dengan proses aktivasi cepat.',
  },
  qris_static: {
    label: 'QRIS Statis',
    serverEnv: 'QRIS_STATIC_REF',
    clientEnv: 'QRIS_MERCHANT_NAME',
    desc: 'Pelanggan memindai QRIS statis dan mengirimkan bukti transfer untuk verifikasi.',
  },
  manual: {
    label: 'Transfer Manual',
    serverEnv: 'MANUAL_TRANSFER',
    clientEnv: 'MANUAL_TRANSFER',
    desc: 'Pembayaran langsung ke daftar rekening bank perusahaan tanpa gateway pihak ketiga.',
  },
};

const ALL_CHANNELS = [
  'QRIS',
  'VA BCA',
  'VA Mandiri',
  'VA BRI',
  'VA BNI',
  'VA BSI',
  'VA Permata',
  'GoPay',
  'OVO',
  'DANA',
  'ShopeePay',
  'Alfamart',
  'Indomaret',
];

export function ConfigurationView({ config, canManage, onSaveConfig }: ConfigurationViewProps) {
  const [tab, setTab] = useState<'company' | 'gateway'>('company');
  const [form, setForm] = useState<SaveAppConfigInput>(DEFAULT_CONFIG);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [copiedEnv, setCopiedEnv] = useState(false);

  useEffect(() => {
    if (!config) return;
    setForm({
      companyName: config.companyName || DEFAULT_CONFIG.companyName,
      tagline: config.tagline || '',
      npwp: config.npwp || '',
      email: config.email || '',
      phone: config.phone || '',
      whatsapp: config.whatsapp || '',
      website: config.website || '',
      address: config.address || '',
      city: config.city || '',
      invoicePrefix: config.invoicePrefix || 'INV',
      invoiceFooter: config.invoiceFooter || '',
      defaultBillingDay: config.defaultBillingDay || 15,
      bankAccounts: Array.isArray(config.bankAccounts) ? config.bankAccounts.map((b) => ({ ...b })) : [],
      paymentGatewayProvider: config.paymentGatewayProvider || 'midtrans',
      paymentGatewayMode: config.paymentGatewayMode || 'sandbox',
      paymentGatewayEnabled: Boolean(config.paymentGatewayEnabled),
      paymentMerchantCode: config.paymentMerchantCode || '',
      paymentServerKeyEnv: config.paymentServerKeyEnv || 'MIDTRANS_SERVER_KEY',
      paymentClientKeyRef: config.paymentClientKeyRef || 'VITE_MIDTRANS_CLIENT_KEY',
      paymentCallbackUrl: config.paymentCallbackUrl || '',
      paymentAutoVerify: Boolean(config.paymentAutoVerify),
      paymentFeeBearer: config.paymentFeeBearer || 'customer',
      paymentChannels: Array.isArray(config.paymentChannels) ? [...config.paymentChannels] : [],
    });
  }, [config]);

  function updateBank(index: number, patch: Partial<BankAccount>) {
    setForm((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.map((b, i) => (i === index ? { ...b, ...patch } : b)),
    }));
  }

  function addBank() {
    if (form.bankAccounts.length >= 10) return;
    setForm((prev) => ({
      ...prev,
      bankAccounts: [...prev.bankAccounts, { bankName: '', accountNumber: '', accountHolder: prev.companyName }],
    }));
  }

  function removeBank(index: number) {
    setForm((prev) => ({
      ...prev,
      bankAccounts: prev.bankAccounts.filter((_, i) => i !== index),
    }));
  }

  function toggleChannel(ch: string) {
    setForm((prev) => ({
      ...prev,
      paymentChannels: prev.paymentChannels.includes(ch)
        ? prev.paymentChannels.filter((x) => x !== ch)
        : [...prev.paymentChannels, ch],
    }));
  }

  function selectProvider(provider: PaymentGatewayProvider) {
    const meta = PROVIDER_META[provider];
    setForm((prev) => ({
      ...prev,
      paymentGatewayProvider: provider,
      paymentServerKeyEnv: meta.serverEnv,
      paymentClientKeyRef: meta.clientEnv,
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!canManage) return;
    if (form.companyName.trim().length < 2) {
      setFormError('Nama perusahaan minimal 2 karakter.');
      return;
    }
    const prefix = (form.invoicePrefix || 'INV').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12);
    if (prefix.length < 2) {
      setFormError('Prefix invoice minimal 2 karakter huruf/angka.');
      return;
    }
    const callback = form.paymentCallbackUrl.trim();
    if (callback && !/^https?:\/\/.+/i.test(callback)) {
      setFormError('URL Callback / Webhook harus diawali https:// atau http://.');
      return;
    }

    const cleanBanks = form.bankAccounts
      .map((b) => ({
        bankName: b.bankName.trim().slice(0, 40),
        accountNumber: b.accountNumber.trim().slice(0, 48),
        accountHolder: b.accountHolder.trim().slice(0, 100),
      }))
      .filter((b) => b.bankName || b.accountNumber)
      .slice(0, 10);

    setSaving(true);
    try {
      await onSaveConfig({
        ...form,
        companyName: form.companyName.trim().slice(0, 120),
        tagline: form.tagline.trim().slice(0, 140),
        npwp: form.npwp.trim().slice(0, 40),
        email: form.email.trim().slice(0, 120),
        phone: form.phone.trim().slice(0, 32),
        whatsapp: form.whatsapp.trim().slice(0, 32),
        website: form.website.trim().slice(0, 140),
        address: form.address.trim().slice(0, 240),
        city: form.city.trim().slice(0, 80),
        invoicePrefix: prefix,
        invoiceFooter: form.invoiceFooter.trim().slice(0, 240),
        defaultBillingDay: Math.max(1, Math.min(28, Math.round(Number(form.defaultBillingDay) || 15))),
        bankAccounts: cleanBanks,
        paymentMerchantCode: form.paymentMerchantCode.trim().slice(0, 80),
        paymentServerKeyEnv: form.paymentServerKeyEnv.trim().slice(0, 80),
        paymentClientKeyRef: form.paymentClientKeyRef.trim().slice(0, 80),
        paymentCallbackUrl: callback.slice(0, 300),
        paymentChannels: form.paymentChannels.slice(0, 15),
      });
    } finally {
      setSaving(false);
    }
  }

  const envSnippet = [
    `# Konfigurasi Payment Gateway (${PROVIDER_META[form.paymentGatewayProvider].label})`,
    `PAYMENT_PROVIDER=${form.paymentGatewayProvider}`,
    `PAYMENT_MODE=${form.paymentGatewayMode}`,
    `PAYMENT_MERCHANT_CODE=${form.paymentMerchantCode || 'ISI_KODE_MERCHANT'}`,
    `${form.paymentServerKeyEnv || 'PAYMENT_SERVER_KEY'}=ISI_SECRET_KEY_DARI_DASHBOARD_PROVIDER`,
    `${form.paymentClientKeyRef || 'VITE_PAYMENT_CLIENT_KEY'}=ISI_CLIENT_KEY_PUBLIK`,
  ].join('\n');

  async function handleCopyEnv() {
    try {
      await navigator.clipboard.writeText(envSnippet);
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  }

  const activeProviderMeta = PROVIDER_META[form.paymentGatewayProvider];

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <PageHeading
        title="Configuration"
        description="Atur identitas profil perusahaan, nomor rekening bank untuk invoice & PDF, serta integrasi Payment Gateway pembayaran pelanggan."
        action={
          canManage ? (
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
            </button>
          ) : (
            <StatusText tone="neutral" label="Hanya Super Admin yang dapat mengubah" />
          )
        }
      />

      {formError && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {formError}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('company')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'company'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          Profil Perusahaan &amp; Rekening
        </button>
        <button
          type="button"
          onClick={() => setTab('gateway')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'gateway'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          Payment Gateway
        </button>
      </div>

      {/* TAB 1: PROFIL PERUSAHAAN & REKENING */}
      {tab === 'company' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 space-y-5">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <Building2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                  Identitas Perusahaan
                </h3>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Nama Perusahaan / Brand</label>
                  <input
                    type="text"
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    disabled={!canManage}
                    placeholder="PT NusaNet Jaringan Indonesia"
                    className={INPUT_CLASS}
                    required
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Tagline Layanan</label>
                  <input
                    type="text"
                    value={form.tagline}
                    onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                    disabled={!canManage}
                    placeholder="Layanan Internet Broadband & FTTH"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className={LABEL_CLASS}>NPWP Perusahaan</label>
                  <input
                    type="text"
                    value={form.npwp}
                    onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                    disabled={!canManage}
                    placeholder="01.234.567.8-901.000"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Telepon Kantor</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    disabled={!canManage}
                    placeholder="(021) 555-0192"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Nomor WhatsApp CS</label>
                  <input
                    type="text"
                    value={form.whatsapp}
                    onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                    disabled={!canManage}
                    placeholder="0812-3456-7890"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Email Resmi</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    disabled={!canManage}
                    placeholder="billing@perusahaan.id"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Website</label>
                  <input
                    type="text"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    disabled={!canManage}
                    placeholder="https://perusahaan.id"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>Alamat Kantor Pusat</label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    disabled={!canManage}
                    placeholder="Jl. Sudirman No. 10"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Kota / Kabupaten</label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    disabled={!canManage}
                    placeholder="Jakarta Selatan"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>

            {/* Bank Accounts */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    Daftar Nomor Rekening Bank ({form.bankAccounts.length}/10)
                  </h3>
                </div>
                {canManage && form.bankAccounts.length < 10 && (
                  <button type="button" onClick={addBank} className={BTN_SECONDARY}>
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Rekening
                  </button>
                )}
              </div>

              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Daftar rekening ini otomatis ditampilkan pada petunjuk pembayaran pratinjau Invoice (A4 &amp; Termal) serta hasil unduhan PDF.
              </p>

              {form.bankAccounts.length === 0 ? (
                <div className="p-6 text-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500 dark:text-zinc-400">
                  Belum ada rekening bank. Klik <strong>Tambah Rekening</strong> untuk menambahkan.
                </div>
              ) : (
                <div className="space-y-3">
                  {form.bankAccounts.map((bank, idx) => (
                    <div
                      key={idx}
                      className="grid sm:grid-cols-12 gap-2.5 items-end p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800"
                    >
                      <div className="sm:col-span-3">
                        <label className={LABEL_CLASS}>Bank</label>
                        <input
                          type="text"
                          value={bank.bankName}
                          onChange={(e) => updateBank(idx, { bankName: e.target.value })}
                          disabled={!canManage}
                          placeholder="BCA / Mandiri / BRI"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className={LABEL_CLASS}>Nomor Rekening</label>
                        <input
                          type="text"
                          value={bank.accountNumber}
                          onChange={(e) => updateBank(idx, { accountNumber: e.target.value })}
                          disabled={!canManage}
                          placeholder="123-456-7890"
                          className={`${INPUT_CLASS} font-mono`}
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className={LABEL_CLASS}>Atas Nama</label>
                        <input
                          type="text"
                          value={bank.accountHolder}
                          onChange={(e) => updateBank(idx, { accountHolder: e.target.value })}
                          disabled={!canManage}
                          placeholder="PT NusaNet"
                          className={INPUT_CLASS}
                        />
                      </div>
                      {canManage && (
                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => removeBank(idx)}
                            title="Hapus Rekening"
                            className="p-2 text-zinc-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Invoice Defaults */}
          <div className="space-y-5">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                Pengaturan Invoice
              </h3>
              <div>
                <label className={LABEL_CLASS}>Prefix Nomor Invoice</label>
                <input
                  type="text"
                  value={form.invoicePrefix}
                  onChange={(e) =>
                    setForm({ ...form, invoicePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })
                  }
                  disabled={!canManage}
                  maxLength={12}
                  className={`${INPUT_CLASS} font-mono`}
                  required
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Jatuh Tempo Default (Tanggal 1–28)</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={form.defaultBillingDay}
                  onChange={(e) => setForm({ ...form, defaultBillingDay: Number(e.target.value) || 15 })}
                  disabled={!canManage}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Catatan Footer Invoice</label>
                <textarea
                  rows={3}
                  maxLength={240}
                  value={form.invoiceFooter}
                  onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })}
                  disabled={!canManage}
                  placeholder="Terima kasih atas kepercayaan Anda..."
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/70 rounded-xl p-4 text-xs text-teal-900 dark:text-teal-200 leading-relaxed space-y-1">
              <div className="font-semibold">Sinkronisasi Otomatis</div>
              <div>
                Perubahan nama perusahaan, NPWP, kontak, rekening bank, dan catatan footer langsung digunakan oleh menu <strong>Tagihan &amp; Invoice</strong> (A4/Termal/PDF) serta <strong>Laporan Pembukuan &amp; Pajak</strong>.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PAYMENT GATEWAY */}
      {tab === 'gateway' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 space-y-5">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    Penyedia Payment Gateway
                  </h3>
                </div>
                <StatusText
                  tone={form.paymentGatewayEnabled ? 'success' : 'neutral'}
                  label={
                    form.paymentGatewayEnabled
                      ? `Aktif (${form.paymentGatewayMode === 'production' ? 'Production' : 'Sandbox'})`
                      : 'Nonaktif'
                  }
                />
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {(Object.keys(PROVIDER_META) as PaymentGatewayProvider[]).map((key) => {
                  const meta = PROVIDER_META[key];
                  const active = form.paymentGatewayProvider === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!canManage}
                      onClick={() => selectProvider(key)}
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 dark:border-teal-500'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <div className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-snug">
                        {meta.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-2">
                <label className="flex items-center gap-2.5 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.paymentGatewayEnabled}
                    onChange={(e) => setForm({ ...form, paymentGatewayEnabled: e.target.checked })}
                    disabled={!canManage}
                  />
                  Aktifkan integrasi {activeProviderMeta.label}
                </label>

                <label className="flex items-center gap-2.5 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.paymentAutoVerify}
                    onChange={(e) => setForm({ ...form, paymentAutoVerify: e.target.checked })}
                    disabled={!canManage}
                  />
                  Otomatis tandai lunas saat webhook sukses
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Environment / Mode</label>
                  <select
                    value={form.paymentGatewayMode}
                    onChange={(e) =>
                      setForm({ ...form, paymentGatewayMode: e.target.value as 'sandbox' | 'production' })
                    }
                    disabled={!canManage}
                    className={INPUT_CLASS}
                  >
                    <option value="sandbox">Sandbox (Uji Coba)</option>
                    <option value="production">Production (Transaksi Nyata)</option>
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLASS}>Penanggung Biaya Admin</label>
                  <select
                    value={form.paymentFeeBearer}
                    onChange={(e) =>
                      setForm({ ...form, paymentFeeBearer: e.target.value as 'customer' | 'company' })
                    }
                    disabled={!canManage}
                    className={INPUT_CLASS}
                  >
                    <option value="customer">Dibebankan ke Pelanggan</option>
                    <option value="company">Ditanggung Perusahaan</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Kode Merchant / Store ID</label>
                  <input
                    type="text"
                    value={form.paymentMerchantCode}
                    onChange={(e) => setForm({ ...form, paymentMerchantCode: e.target.value })}
                    disabled={!canManage}
                    placeholder="Contoh: G123456789"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>URL Callback / Webhook (https://)</label>
                  <input
                    type="url"
                    value={form.paymentCallbackUrl}
                    onChange={(e) => setForm({ ...form, paymentCallbackUrl: e.target.value })}
                    disabled={!canManage}
                    placeholder="https://billing.domainanda.id/api/payment/webhook"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Nama Variabel Env Server Key</label>
                  <input
                    type="text"
                    value={form.paymentServerKeyEnv}
                    onChange={(e) => setForm({ ...form, paymentServerKeyEnv: e.target.value })}
                    disabled={!canManage}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Nama Variabel Env Client / Public Key</label>
                  <input
                    type="text"
                    value={form.paymentClientKeyRef}
                    onChange={(e) => setForm({ ...form, paymentClientKeyRef: e.target.value })}
                    disabled={!canManage}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
              </div>
            </div>

            {/* Payment Channels */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                Kanal Pembayaran Aktif ({form.paymentChannels.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {ALL_CHANNELS.map((ch) => {
                  const checked = form.paymentChannels.includes(ch);
                  return (
                    <label
                      key={ch}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChannel(ch)}
                        disabled={!canManage}
                      />
                      {ch}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Security Notice & .env Snippet */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-display font-bold text-zinc-900 dark:text-zinc-50">
                <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                Keamanan Secret Key
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Demi keamanan, aplikasi <strong>tidak menyimpan Server Key atau Private Key asli di database browser</strong>. Simpan nilai rahasia tersebut pada environment server backend (`.env`).
              </p>
              <div className="flex items-center gap-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Hanya Super Admin yang dapat mengubah konfigurasi ini.
              </div>
            </div>

            <div className="bg-zinc-900 text-zinc-100 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-zinc-400">Contoh .env Server Backend</span>
                <button
                  type="button"
                  onClick={handleCopyEnv}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-zinc-800 hover:bg-zinc-700 rounded cursor-pointer"
                >
                  {copiedEnv ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copiedEnv ? 'Disalin' : 'Salin'}
                </button>
              </div>
              <pre className="font-mono text-[11px] leading-relaxed overflow-x-auto text-teal-300 whitespace-pre-wrap break-all">
                {envSnippet}
              </pre>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
