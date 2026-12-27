import React, { useMemo, useState } from 'react';
import {
  Printer,
  Download,
  FileDown,
  X,
  FilePlus2,
  Wifi,
  Building2,
  CheckCircle2,
  FileText,
  ReceiptText,
} from 'lucide-react';
import type { AppConfiguration, Branch, Customer, Invoice } from '../lib/types';
import { downloadTextFile, formatRupiah, formatShortDate, getCurrentPeriod } from '../lib/format';
import {
  downloadInvoicePdf,
  formatPeriodLabel,
  type InvoicePreviewData,
  type InvoicePrintMode,
} from '../lib/invoicePdf';
import { BTN_PRIMARY, BTN_SECONDARY } from './ui';

export type { InvoicePreviewData, InvoicePrintMode };

interface InvoicePreviewModalProps {
  open: boolean;
  data: InvoicePreviewData | null;
  onClose: () => void;
  canPublishSample?: boolean;
  onPublishSample?: () => Promise<void>;
}

const STATUS_META: Record<
  Invoice['status'],
  { label: string; textClass: string; borderClass: string; bgClass: string; hex: string }
> = {
  paid: {
    label: 'LUNAS',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-600',
    bgClass: 'bg-emerald-50',
    hex: '#047857',
  },
  unpaid: {
    label: 'BELUM BAYAR',
    textClass: 'text-amber-700',
    borderClass: 'border-amber-600',
    bgClass: 'bg-amber-50',
    hex: '#b45309',
  },
  overdue: {
    label: 'TERLAMBAT',
    textClass: 'text-red-700',
    borderClass: 'border-red-600',
    bgClass: 'bg-red-50',
    hex: '#b91c1c',
  },
  cancelled: {
    label: 'DIBATALKAN',
    textClass: 'text-zinc-600',
    borderClass: 'border-zinc-500',
    bgClass: 'bg-zinc-100',
    hex: '#52525b',
  },
};

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildSampleInvoicePreview(
  branches: Branch[],
  customers: Customer[],
  logoDataUrl?: string,
  appConfig?: AppConfiguration | null,
): InvoicePreviewData {
  const period = getCurrentPeriod();
  const branch = branches[0];
  const customer = customers[0];
  const today = new Date().toISOString().slice(0, 10);
  const dueDay = String(customer?.billingDay || appConfig?.defaultBillingDay || 15).padStart(2, '0');
  const prefix = (appConfig?.invoicePrefix || 'INV').replace(/[^A-Z0-9_-]/gi, '').toUpperCase() || 'INV';

  return {
    invoiceNo: `${prefix}-${(branch?.code || 'JKT').replace(/[^A-Z0-9]/g, '')}-${period.replace('-', '')}-EX01`,
    period,
    dueDate: `${period}-${dueDay}`,
    amount: customer?.monthlyFee || 275000,
    status: 'unpaid',
    paymentMethod: '',
    paidAt: '',
    issuedAt: today,
    customerName: customer?.fullName || 'Budi Santoso',
    customerPhone: customer?.phone || '0812-3456-7890',
    customerAddress: customer?.address || 'Jl. Merdeka Raya No. 24, RT 03/RW 05, Jakarta Selatan',
    pppoeUser: customer?.pppoeUser || 'budi.santoso@nusanet',
    packageName: customer?.packageName || 'Home Fiber 50 Mbps',
    serviceType: (customer?.serviceType || 'pppoe').toUpperCase(),
    branchName: branch?.name || appConfig?.companyName || 'NusaNet Cabang Pusat',
    branchCode: branch?.code || 'JKT-01',
    branchCity: branch?.city || appConfig?.city || 'Jakarta Selatan',
    branchAddress: branch?.address || appConfig?.address || 'Jl. Sudirman Kav. 10, Jakarta Selatan',
    branchPhone: branch?.phone || appConfig?.phone || '(021) 555-0192',
    isSample: true,
    logoDataUrl: logoDataUrl || undefined,
    companyName: appConfig?.companyName || undefined,
    companyTagline: appConfig?.tagline || undefined,
    npwp: appConfig?.npwp || undefined,
    bankAccounts: appConfig?.bankAccounts?.length ? appConfig.bankAccounts : undefined,
    invoiceFooter: appConfig?.invoiceFooter || undefined,
  };
}

export function buildInvoicePreviewFromRecord(
  inv: Invoice,
  customers: Customer[],
  branches: Branch[],
  logoDataUrl?: string,
  appConfig?: AppConfiguration | null,
): InvoicePreviewData {
  const cust = customers.find((c) => c.id === inv.customerId);
  const br = branches.find((b) => b.id === inv.branchId);
  return {
    invoiceNo: inv.invoiceNo,
    period: inv.period,
    dueDate: inv.dueDate,
    amount: inv.amount,
    status: inv.status,
    paymentMethod: inv.paymentMethod,
    paidAt: inv.paidAt,
    issuedAt: `${inv.period}-01`,
    customerName: inv.customerName,
    customerPhone: cust?.phone || '-',
    customerAddress: cust?.address || '-',
    pppoeUser: cust?.pppoeUser || '-',
    packageName: cust?.packageName || `Layanan Internet Periode ${inv.period}`,
    serviceType: (cust?.serviceType || 'pppoe').toUpperCase(),
    branchName: br?.name || appConfig?.companyName || 'NusaNet Cabang Utama',
    branchCode: br?.code || 'ISP',
    branchCity: br?.city || appConfig?.city || '-',
    branchAddress: br?.address || appConfig?.address || '-',
    branchPhone: br?.phone || appConfig?.phone || '-',
    isSample: false,
    logoDataUrl: logoDataUrl || undefined,
    companyName: appConfig?.companyName || undefined,
    companyTagline: appConfig?.tagline || undefined,
    npwp: appConfig?.npwp || undefined,
    bankAccounts: appConfig?.bankAccounts?.length ? appConfig.bankAccounts : undefined,
    invoiceFooter: appConfig?.invoiceFooter || undefined,
  };
}

function buildStandaloneInvoiceHtml(
  data: InvoicePreviewData,
  includePpn: boolean,
  mode: InvoicePrintMode,
): string {
  const subtotal = includePpn ? Math.round(data.amount / 1.11) : data.amount;
  const tax = includePpn ? data.amount - subtotal : 0;
  const meta = STATUS_META[data.status];
  const periodLabel = formatPeriodLabel(data.period);

  const companyName = data.companyName?.trim() || 'NusaNet Billing';
  const companyTagline = data.companyTagline?.trim() || 'Layanan Internet Broadband & FTTH';
  const hasCustomBanks = Boolean(data.bankAccounts && data.bankAccounts.length > 0);
  const bankAccounts = hasCustomBanks
    ? data.bankAccounts!
    : [
        { bankName: 'BCA', accountNumber: '123-456-7890', accountHolder: 'PT NusaNet Jaringan Indonesia' },
        { bankName: 'Mandiri', accountNumber: '124-000-987654-3', accountHolder: 'PT NusaNet Jaringan Indonesia' },
      ];
  const footerText = data.isSample
    ? `Dokumen ini adalah contoh template invoice ${companyName}.`
    : data.invoiceFooter?.trim() || 'Terima kasih atas kepercayaan Anda menggunakan layanan NusaNet.';

  if (mode !== 'a4') {
    const widthMm = mode === 'thermal58' ? 58 : 80;
    const fontPx = mode === 'thermal58' ? 10 : 11;
    const thermalBanksHtml = bankAccounts
      .slice(0, 4)
      .map((a) => `${escapeHtml(a.bankName)}: ${escapeHtml(a.accountNumber)}`)
      .join('<br/>');
    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Struk ${escapeHtml(data.invoiceNo)} (${widthMm}mm)</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 16px; background: #f4f4f5; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #18181b; }
    .receipt { width: ${widthMm}mm; margin: 0 auto; background: #fff; padding: 4mm; font-size: ${fontPx}px; line-height: 1.45; border: 1px solid #d4d4d8; }
    .center { text-align: center; }
    .hr { border-top: 1px dashed #71717a; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; }
    .row > span:last-child { text-align: right; word-break: break-word; }
    .bold { font-weight: 700; }
    .total { font-size: ${fontPx + 3}px; font-weight: 800; }
    .stamp { border: 1.5px solid #18181b; text-align: center; font-weight: 800; padding: 4px; margin: 8px 0; letter-spacing: 0.08em; }
    @page { size: ${widthMm}mm auto; margin: 0; }
    @media print { body { padding: 0; background: #fff; } .receipt { border: none; width: ${widthMm}mm; } }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="center">
      <div class="bold" style="font-size:${fontPx + 3}px;">${escapeHtml(companyName.toUpperCase())}</div>
      <div class="bold">${escapeHtml(data.branchName)}</div>
      <div style="color:#52525b;">${escapeHtml(data.branchAddress)}<br/>Telp: ${escapeHtml(data.branchPhone)}</div>
    </div>
    <div class="hr"></div>
    <div class="center bold" style="margin-bottom:4px;">STRUK TAGIHAN INTERNET</div>
    <div class="row"><span>No Inv</span><span class="bold">${escapeHtml(data.invoiceNo)}</span></div>
    <div class="row"><span>Periode</span><span>${escapeHtml(periodLabel)}</span></div>
    <div class="row"><span>Terbit</span><span>${escapeHtml(formatShortDate(data.issuedAt))}</span></div>
    <div class="row"><span>J.Tempo</span><span class="bold">${escapeHtml(formatShortDate(data.dueDate))}</span></div>
    <div class="row"><span>Status</span><span class="bold">${escapeHtml(meta.label)}</span></div>
    <div class="hr"></div>
    <div class="row"><span>Pelanggan</span><span class="bold">${escapeHtml(data.customerName)}</span></div>
    <div class="row"><span>ID PPPoE</span><span>${escapeHtml(data.pppoeUser)}</span></div>
    <div class="row"><span>Telp/WA</span><span>${escapeHtml(data.customerPhone)}</span></div>
    <div style="color:#52525b;margin-top:2px;">${escapeHtml(data.customerAddress)}</div>
    <div class="hr"></div>
    <div class="bold">${escapeHtml(data.packageName)}</div>
    <div class="row"><span>1 bln (${escapeHtml(data.serviceType)})</span><span class="bold">${escapeHtml(formatRupiah(subtotal))}</span></div>
    <div class="hr"></div>
    <div class="row"><span>Subtotal</span><span>${escapeHtml(formatRupiah(subtotal))}</span></div>
    ${includePpn ? `<div class="row"><span>PPN 11%</span><span>${escapeHtml(formatRupiah(tax))}</span></div>` : ''}
    <div class="row total" style="margin-top:4px;"><span>TOTAL</span><span>${escapeHtml(formatRupiah(data.amount))}</span></div>
    ${data.status === 'paid' && data.paymentMethod ? `<div class="row" style="margin-top:4px;"><span>Bayar Via</span><span class="bold">${escapeHtml(data.paymentMethod)}</span></div>` : ''}
    ${data.status === 'paid' && data.paidAt ? `<div class="row"><span>Tgl Lunas</span><span>${escapeHtml(data.paidAt)}</span></div>` : ''}
    <div class="stamp">*** ${escapeHtml(meta.label)} ***</div>
    ${data.status !== 'paid' ? `<div class="center" style="color:#52525b;">${hasCustomBanks ? 'Pembayaran:' : 'Pembayaran (Contoh):'}<br/>${thermalBanksHtml}</div><div class="hr"></div>` : ''}
    <div class="center" style="color:#52525b;">Terima kasih atas kepercayaan Anda!${data.isSample ? '<br/>[CONTOH STRUK INVOICE]' : ''}</div>
  </div>
</body>
</html>`;
  }

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${escapeHtml(data.invoiceNo)} - NusaNet Billing</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px; background: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18181b; }
    .sheet { max-width: 780px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 12px; padding: 40px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 24px; border-bottom: 2px solid #0f766e; }
    .brand { font-size: 20px; font-weight: 800; color: #0f766e; margin: 0; }
    .muted { color: #71717a; font-size: 12px; line-height: 1.5; }
    .title { font-size: 28px; font-weight: 800; letter-spacing: 0.04em; margin: 0; text-align: right; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .stamp { display: inline-block; margin-top: 8px; padding: 4px 10px; border: 1.5px solid ${meta.hex}; color: ${meta.hex}; border-radius: 4px; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin: 24px 0; font-size: 13px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #71717a; font-weight: 700; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th { background: #f4f4f5; text-align: left; padding: 10px 12px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #52525b; border-bottom: 1px solid #d4d4d8; }
    td { padding: 12px; border-bottom: 1px solid #e4e4e7; vertical-align: top; }
    .right { text-align: right; }
    .totals { margin-left: auto; width: 290px; margin-top: 16px; font-size: 13px; }
    .totals .row { display: flex; justify-content: space-between; padding: 6px 0; color: #52525b; }
    .totals .total { border-top: 2px solid #18181b; margin-top: 6px; padding-top: 10px; font-size: 16px; font-weight: 800; color: #0f766e; }
    .payment { margin-top: 28px; padding: 16px; background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 8px; font-size: 12px; line-height: 1.6; }
    .footer { margin-top: 28px; padding-top: 16px; border-top: 1px solid #e4e4e7; display: flex; justify-content: space-between; font-size: 11px; color: #71717a; }
    @page { size: A4 portrait; margin: 12mm; }
    @media print { body { padding: 0; background: #fff; } .sheet { border: none; border-radius: 0; padding: 24px; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <p class="brand">${escapeHtml(companyName)}</p>
        <div class="muted" style="margin-bottom:4px;">${escapeHtml(companyTagline)}</div>
        <div style="font-weight:700;font-size:13px;margin-top:4px;">${escapeHtml(data.branchName)} (${escapeHtml(data.branchCode)})</div>
        <div class="muted">${escapeHtml(data.branchAddress)}<br/>${escapeHtml(data.branchCity)} · Telp ${escapeHtml(data.branchPhone)}${data.npwp ? `<br/>NPWP: ${escapeHtml(data.npwp)}` : ''}</div>
      </div>
      <div style="text-align:right;">
        <h1 class="title">INVOICE</h1>
        <div class="mono" style="font-size:13px;font-weight:600;margin-top:4px;">${escapeHtml(data.invoiceNo)}</div>
        <div class="stamp">${escapeHtml(meta.label)}</div>
      </div>
    </div>

    <div class="grid">
      <div>
        <div class="label">Ditagihkan Kepada</div>
        <div style="font-weight:700;font-size:15px;">${escapeHtml(data.customerName)}</div>
        <div class="muted" style="margin-top:4px;">
          ${escapeHtml(data.customerAddress)}<br/>
          Telp/WA: ${escapeHtml(data.customerPhone)}<br/>
          ID Layanan: <span class="mono">${escapeHtml(data.pppoeUser)}</span>
        </div>
      </div>
      <div style="text-align:right;">
        <div class="label">Informasi Tagihan</div>
        <div style="line-height:1.7;">
          <div>Periode: <strong>${escapeHtml(periodLabel)}</strong></div>
          <div>Tanggal Terbit: <span class="mono">${escapeHtml(formatShortDate(data.issuedAt))}</span></div>
          <div>Jatuh Tempo: <strong class="mono">${escapeHtml(formatShortDate(data.dueDate))}</strong></div>
          ${data.status === 'paid' && data.paymentMethod ? `<div>Metode Bayar: <strong>${escapeHtml(data.paymentMethod)}</strong></div>` : ''}
          ${data.status === 'paid' && data.paidAt ? `<div>Lunas Pada: <span class="mono">${escapeHtml(data.paidAt)}</span></div>` : ''}
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:40px;">No</th>
          <th>Deskripsi Layanan</th>
          <th style="width:90px;">Periode</th>
          <th style="width:70px;" class="right">Qty</th>
          <th style="width:140px;" class="right">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="mono">1</td>
          <td>
            <div style="font-weight:700;">${escapeHtml(data.packageName)}</div>
            <div class="muted">Layanan Internet Broadband (${escapeHtml(data.serviceType)}) · Akun ${escapeHtml(data.pppoeUser)}</div>
          </td>
          <td class="mono">${escapeHtml(data.period)}</td>
          <td class="right">1 bln</td>
          <td class="right mono"><strong>${escapeHtml(formatRupiah(subtotal))}</strong></td>
        </tr>
      </tbody>
    </table>

    <div class="totals">
      <div class="row"><span>Subtotal</span><span class="mono">${escapeHtml(formatRupiah(subtotal))}</span></div>
      ${includePpn ? `<div class="row"><span>PPN 11% (termasuk)</span><span class="mono">${escapeHtml(formatRupiah(tax))}</span></div>` : ''}
      <div class="row total"><span>Total Tagihan</span><span class="mono">${escapeHtml(formatRupiah(data.amount))}</span></div>
    </div>

    <div class="payment">
      <div style="font-weight:700;color:#0f766e;margin-bottom:4px;">${hasCustomBanks ? 'Petunjuk Pembayaran' : 'Petunjuk Pembayaran (Contoh)'}</div>
      ${bankAccounts.map((acc) => `<div>Transfer Bank ${escapeHtml(acc.bankName)}: <strong class="mono">${escapeHtml(acc.accountNumber)}</strong> a.n. ${escapeHtml(acc.accountHolder)}</div>`).join('\n      ')}
      <div>QRIS / Pembayaran Tunai: Tersedia di kantor cabang ${escapeHtml(data.branchName)}.</div>
      <div class="muted" style="margin-top:4px;">Mohon cantumkan nomor invoice <strong class="mono">${escapeHtml(data.invoiceNo)}</strong> pada berita transfer.</div>
    </div>

    <div class="footer">
      <div>${escapeHtml(footerText)}</div>
      <div class="mono">Dicetak dari ${escapeHtml(companyName)}</div>
    </div>
  </div>
</body>
</html>`;
}

export function InvoicePreviewModal({
  open,
  data,
  onClose,
  canPublishSample = false,
  onPublishSample,
}: InvoicePreviewModalProps) {
  const [printMode, setPrintMode] = useState<InvoicePrintMode>('a4');
  const [includePpn, setIncludePpn] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const amounts = useMemo(() => {
    if (!data) return { subtotal: 0, tax: 0, total: 0 };
    const subtotal = includePpn ? Math.round(data.amount / 1.11) : data.amount;
    const tax = includePpn ? data.amount - subtotal : 0;
    return { subtotal, tax, total: data.amount };
  }, [data, includePpn]);

  if (!open || !data) return null;

  const meta = STATUS_META[data.status];
  const periodLabel = formatPeriodLabel(data.period);
  const isThermal = printMode !== 'a4';
  const is58 = printMode === 'thermal58';
  const displayCompanyName = data.companyName?.trim() || 'NusaNet Billing';
  const displayTagline = data.companyTagline?.trim() || 'Layanan Internet Broadband & FTTH';
  const hasCustomBanks = Boolean(data.bankAccounts && data.bankAccounts.length > 0);
  const displayBankAccounts = hasCustomBanks
    ? data.bankAccounts!
    : [
        { bankName: 'BCA', accountNumber: '123-456-7890', accountHolder: 'PT NusaNet Jaringan Indonesia' },
        { bankName: 'Mandiri', accountNumber: '124-000-987654-3', accountHolder: 'PT NusaNet Jaringan Indonesia' },
      ];
  const displayFooterNote = data.isSample
    ? `Ini adalah contoh tampilan invoice ${displayCompanyName} — data asli akan terisi otomatis dari setiap tagihan.`
    : data.invoiceFooter?.trim() || 'Terima kasih atas kepercayaan Anda menggunakan layanan NusaNet.';

  function handlePrint() {
    const existing = document.getElementById('dynamic-print-page');
    if (existing) existing.remove();
    const styleEl = document.createElement('style');
    styleEl.id = 'dynamic-print-page';
    styleEl.textContent =
      printMode === 'a4'
        ? '@page { size: A4 portrait; margin: 10mm; }'
        : printMode === 'thermal58'
          ? '@page { size: 58mm auto; margin: 0; }'
          : '@page { size: 80mm auto; margin: 0; }';
    document.head.appendChild(styleEl);

    const cleanup = () => {
      styleEl.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // Fallback cleanup in case afterprint doesn't fire in embedded iframes
    setTimeout(() => styleEl.remove(), 2000);
  }

  function handleDownloadPdf() {
    if (!data) return;
    setExportingPdf(true);
    try {
      downloadInvoicePdf(data, { mode: printMode, includePpn });
    } finally {
      setTimeout(() => setExportingPdf(false), 200);
    }
  }

  function handleDownloadHtml() {
    if (!data) return;
    const html = buildStandaloneInvoiceHtml(data, includePpn, printMode);
    const suffix = printMode === 'a4' ? 'A4' : printMode === 'thermal58' ? '58mm' : '80mm';
    downloadTextFile(`${data.invoiceNo}-${suffix}.html`, html, 'text/html;charset=utf-8');
  }

  async function handlePublish() {
    if (!onPublishSample) return;
    setPublishing(true);
    try {
      await onPublishSample();
    } finally {
      setPublishing(false);
    }
  }

  const modeButtons: { key: InvoicePrintMode; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'a4', label: 'A4', icon: FileText },
    { key: 'thermal80', label: 'Termal 80mm', icon: ReceiptText },
    { key: 'thermal58', label: 'Termal 58mm', icon: ReceiptText },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 backdrop-blur-[2px] p-4 invoice-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau Invoice ${data.invoiceNo}`}
    >
      <div className="w-full max-w-4xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden invoice-modal-shell">
        {/* Toolbar */}
        <div className="no-print px-5 py-3.5 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50 truncate">
                  {data.isSample ? 'Contoh Template Invoice' : `Invoice ${data.invoiceNo}`}
                </h3>
                {data.isSample && (
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                    Contoh
                  </span>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePpn}
                  onChange={(e) => setIncludePpn(e.target.checked)}
                  className="rounded border-zinc-300 dark:border-zinc-600 text-teal-700 focus:ring-teal-600"
                />
                Tampilkan rincian PPN 11% (termasuk)
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {data.isSample && canPublishSample && onPublishSample && (
                <button type="button" onClick={handlePublish} disabled={publishing} className={BTN_SECONDARY}>
                  <FilePlus2 className="w-4 h-4" />
                  {publishing ? 'Memuat...' : 'Buat 3 Contoh'}
                </button>
              )}
              <button type="button" onClick={handleDownloadHtml} className={BTN_SECONDARY} title="Unduh sebagai file HTML">
                <Download className="w-4 h-4" />
                HTML
              </button>
              <button type="button" onClick={handlePrint} className={BTN_SECONDARY}>
                <Printer className="w-4 h-4" />
                Cetak {printMode === 'a4' ? 'A4' : is58 ? '58mm' : '80mm'}
              </button>
              <button type="button" onClick={handleDownloadPdf} disabled={exportingPdf} className={BTN_PRIMARY}>
                <FileDown className="w-4 h-4" />
                {exportingPdf ? 'Menyiapkan...' : 'Unduh PDF'}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup pratinjau invoice"
                className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Paper Size Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
            <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800/80 rounded-lg w-fit">
              {modeButtons.map((btn) => {
                const Icon = btn.icon;
                const active = printMode === btn.key;
                return (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => setPrintMode(btn.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-zinc-900 text-teal-700 dark:text-teal-300 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {btn.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {printMode === 'a4'
                ? 'Ukuran cetak & PDF: A4 (210 × 297 mm)'
                : is58
                  ? 'Ukuran struk termal & PDF: 58 mm (roll kasir kecil)'
                  : 'Ukuran struk termal & PDF: 80 mm (roll kasir standar)'}
            </span>
          </div>
        </div>

        {/* Printable Paper Preview */}
        <div className="p-4 sm:p-6 overflow-y-auto invoice-modal-scroll">
          {isThermal ? (
            <div
              className={`print-invoice-sheet ${is58 ? 'is-thermal-58 max-w-[248px] text-[10.5px]' : 'is-thermal-80 max-w-[330px] text-[11.5px]'} bg-white text-zinc-900 border border-zinc-300 rounded-md shadow-xs mx-auto font-mono leading-snug ${is58 ? 'p-3.5' : 'p-5'}`}
            >
              {/* Thermal Header */}
              <div className="text-center space-y-0.5">
                {data.logoDataUrl && data.logoDataUrl.startsWith('data:image/') && (
                  <img
                    src={data.logoDataUrl}
                    alt="Logo"
                    className={`mx-auto object-contain mb-1 ${is58 ? 'h-9 max-w-[100px]' : 'h-11 max-w-[140px]'}`}
                  />
                )}
                <div className={`font-display font-extrabold tracking-tight text-zinc-900 ${is58 ? 'text-sm' : 'text-base'}`}>
                  {displayCompanyName.toUpperCase()}
                </div>
                <div className="font-bold text-zinc-800">{data.branchName}</div>
                <div className="text-[10px] text-zinc-600 leading-tight">{data.branchAddress}</div>
                <div className="text-[10px] text-zinc-600">Telp: {data.branchPhone}</div>
              </div>

              <div className="border-t border-dashed border-zinc-400 my-2.5" />

              <div className="text-center font-bold tracking-wide text-zinc-900 mb-2">
                STRUK TAGIHAN INTERNET
              </div>

              <div className="space-y-1 text-[10.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 shrink-0">No Inv</span>
                  <span className="font-bold text-right break-all">{data.invoiceNo}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 shrink-0">Periode</span>
                  <span className="text-right">{periodLabel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 shrink-0">Terbit</span>
                  <span className="text-right">{formatShortDate(data.issuedAt)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 shrink-0">J.Tempo</span>
                  <span className="font-bold text-right">{formatShortDate(data.dueDate)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 shrink-0">Status</span>
                  <span className="font-bold text-right">{meta.label}</span>
                </div>
              </div>

              <div className="border-t border-dashed border-zinc-400 my-2.5" />

              <div className="space-y-1 text-[10.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 shrink-0">Pelanggan</span>
                  <span className="font-bold text-right">{data.customerName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 shrink-0">ID PPPoE</span>
                  <span className="text-right break-all">{data.pppoeUser}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 shrink-0">Telp/WA</span>
                  <span className="text-right">{data.customerPhone}</span>
                </div>
                <div className="text-[10px] text-zinc-500 leading-tight pt-0.5">
                  {data.customerAddress}
                </div>
              </div>

              <div className="border-t border-dashed border-zinc-400 my-2.5" />

              <div>
                <div className="font-bold text-zinc-900">{data.packageName}</div>
                <div className="flex justify-between gap-2 mt-1 text-[10.5px]">
                  <span className="text-zinc-600">1 bln ({data.serviceType})</span>
                  <span className="font-bold tabular-nums">{formatRupiah(amounts.subtotal)}</span>
                </div>
              </div>

              <div className="border-t border-dashed border-zinc-400 my-2.5" />

              <div className="space-y-1">
                <div className="flex justify-between gap-2 text-[10.5px]">
                  <span className="text-zinc-600">Subtotal</span>
                  <span className="tabular-nums">{formatRupiah(amounts.subtotal)}</span>
                </div>
                {includePpn && (
                  <div className="flex justify-between gap-2 text-[10.5px]">
                    <span className="text-zinc-600">PPN 11%</span>
                    <span className="tabular-nums">{formatRupiah(amounts.tax)}</span>
                  </div>
                )}
                <div className={`flex justify-between gap-2 font-extrabold text-zinc-900 pt-1 ${is58 ? 'text-xs' : 'text-sm'}`}>
                  <span>TOTAL</span>
                  <span className="tabular-nums">{formatRupiah(amounts.total)}</span>
                </div>
                {data.status === 'paid' && data.paymentMethod && (
                  <div className="flex justify-between gap-2 text-[10.5px] pt-1">
                    <span className="text-zinc-600">Bayar Via</span>
                    <span className="font-bold">{data.paymentMethod}</span>
                  </div>
                )}
                {data.status === 'paid' && data.paidAt && (
                  <div className="flex justify-between gap-2 text-[10.5px]">
                    <span className="text-zinc-600">Tgl Lunas</span>
                    <span>{data.paidAt}</span>
                  </div>
                )}
              </div>

              <div className="my-3 py-1.5 border-[1.5px] border-zinc-900 text-center font-extrabold tracking-widest text-[10.5px]">
                *** {meta.label} ***
              </div>

              {data.status !== 'paid' && (
                <>
                  <div className="text-center text-[10px] text-zinc-600 leading-tight space-y-0.5">
                    <div className="font-bold text-zinc-800">
                      {hasCustomBanks ? 'Pembayaran:' : 'Pembayaran (Contoh):'}
                    </div>
                    {displayBankAccounts.slice(0, 4).map((acc, idx) => (
                      <div key={`${acc.bankName}-${acc.accountNumber}-${idx}`}>
                        {acc.bankName}: {acc.accountNumber}
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-dashed border-zinc-400 my-2.5" />
                </>
              )}

              <div className="text-center text-[10px] text-zinc-500 space-y-0.5">
                <div>Terima kasih atas</div>
                <div>kepercayaan Anda!</div>
                {data.isSample && (
                  <div className="font-bold text-zinc-700 pt-1">[CONTOH STRUK INVOICE]</div>
                )}
              </div>
            </div>
          ) : (
            <div className="print-invoice-sheet is-a4 bg-white text-zinc-900 border border-zinc-200 rounded-xl shadow-xs p-6 sm:p-9 mx-auto max-w-[780px]">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b-2 border-teal-700">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    {data.logoDataUrl && data.logoDataUrl.startsWith('data:image/') ? (
                      <img
                        src={data.logoDataUrl}
                        alt="Logo NusaNet"
                        className="h-11 w-11 rounded-lg object-contain bg-white border border-zinc-200 p-0.5 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
                        <Wifi className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <div className="font-display text-xl font-bold tracking-tight text-teal-800 leading-none">
                        {displayCompanyName}
                      </div>
                      <div className="text-[11px] font-medium text-zinc-500 mt-0.5">
                        {displayTagline}
                      </div>
                    </div>
                  </div>
                  <div className="pt-2 text-xs text-zinc-600 leading-relaxed">
                    <div className="font-semibold text-zinc-800 inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-teal-700" />
                      {data.branchName} ({data.branchCode})
                    </div>
                    <div>{data.branchAddress}</div>
                    <div>
                      {data.branchCity} · Telp {data.branchPhone}
                    </div>
                    {data.npwp && (
                      <div className="font-mono text-[11px] text-zinc-500">NPWP: {data.npwp}</div>
                    )}
                  </div>
                </div>

                <div className="sm:text-right">
                  <div className="font-display text-3xl font-extrabold tracking-wider text-zinc-900 leading-none">
                    INVOICE
                  </div>
                  <div className="font-mono text-sm font-semibold text-zinc-700 mt-2">
                    {data.invoiceNo}
                  </div>
                  <div className="mt-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-extrabold tracking-widest border-[1.5px] rounded ${meta.textClass} ${meta.borderClass} ${meta.bgClass}`}
                    >
                      {data.status === 'paid' && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {meta.label}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bill to & Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 text-sm">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                    Ditagihkan Kepada
                  </div>
                  <div className="font-display text-base font-bold text-zinc-900">
                    {data.customerName}
                  </div>
                  <div className="text-xs text-zinc-600 leading-relaxed mt-1 space-y-0.5">
                    <div>{data.customerAddress}</div>
                    <div>Telp / WA: {data.customerPhone}</div>
                    <div>
                      ID Layanan:{' '}
                      <span className="font-mono font-medium text-zinc-800">{data.pppoeUser}</span>
                    </div>
                  </div>
                </div>

                <div className="sm:text-right">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                    Detail Tagihan
                  </div>
                  <dl className="text-xs text-zinc-600 space-y-1">
                    <div className="flex sm:justify-end gap-2">
                      <dt>Periode Layanan:</dt>
                      <dd className="font-semibold text-zinc-900">{periodLabel}</dd>
                    </div>
                    <div className="flex sm:justify-end gap-2">
                      <dt>Tanggal Terbit:</dt>
                      <dd className="font-mono text-zinc-800">{formatShortDate(data.issuedAt)}</dd>
                    </div>
                    <div className="flex sm:justify-end gap-2">
                      <dt>Jatuh Tempo:</dt>
                      <dd className="font-mono font-bold text-zinc-900">
                        {formatShortDate(data.dueDate)}
                      </dd>
                    </div>
                    {data.status === 'paid' && data.paymentMethod && (
                      <div className="flex sm:justify-end gap-2">
                        <dt>Metode Pembayaran:</dt>
                        <dd className="font-semibold text-emerald-700">{data.paymentMethod}</dd>
                      </div>
                    )}
                    {data.status === 'paid' && data.paidAt && (
                      <div className="flex sm:justify-end gap-2">
                        <dt>Tanggal Lunas:</dt>
                        <dd className="font-mono text-emerald-700">{data.paidAt}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>

              {/* Items Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-zinc-100 text-[11px] uppercase tracking-wider text-zinc-600 border-y border-zinc-300">
                      <th className="py-2.5 px-3 text-left font-bold w-10">No</th>
                      <th className="py-2.5 px-3 text-left font-bold">Deskripsi Layanan</th>
                      <th className="py-2.5 px-3 text-left font-bold whitespace-nowrap">Periode</th>
                      <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">Qty</th>
                      <th className="py-2.5 px-3 text-right font-bold whitespace-nowrap">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 border-b border-zinc-200">
                    <tr>
                      <td className="py-3.5 px-3 font-mono text-xs text-zinc-500 align-top">1</td>
                      <td className="py-3.5 px-3 align-top">
                        <div className="font-semibold text-zinc-900">{data.packageName}</div>
                        <div className="text-xs text-zinc-500 mt-0.5">
                          Langganan Internet Broadband ({data.serviceType}) · Akun{' '}
                          <span className="font-mono text-zinc-700">{data.pppoeUser}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-zinc-700 align-top whitespace-nowrap">
                        {data.period}
                      </td>
                      <td className="py-3.5 px-3 text-right text-xs text-zinc-700 align-top whitespace-nowrap">
                        1 bln
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-semibold text-zinc-900 tabular-nums align-top whitespace-nowrap">
                        {formatRupiah(amounts.subtotal)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="flex justify-end mt-5">
                <div className="w-full sm:w-72 space-y-1.5 text-sm">
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatRupiah(amounts.subtotal)}</span>
                  </div>
                  {includePpn && (
                    <div className="flex justify-between text-zinc-600">
                      <span>PPN 11% (termasuk)</span>
                      <span className="font-mono tabular-nums">{formatRupiah(amounts.tax)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline pt-2.5 mt-2 border-t-2 border-zinc-900">
                    <span className="font-display font-bold text-zinc-900">Total Tagihan</span>
                    <span className="font-mono text-lg font-bold text-teal-800 tabular-nums">
                      {formatRupiah(amounts.total)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Instructions */}
              <div className="mt-7 p-4 rounded-lg bg-teal-50 border border-teal-200 text-xs text-zinc-700 leading-relaxed space-y-1">
                <div className="font-bold text-teal-800 mb-1">
                  {hasCustomBanks ? 'Petunjuk Pembayaran' : 'Petunjuk Pembayaran (Contoh Rekening)'}
                </div>
                {displayBankAccounts.map((acc, idx) => (
                  <div key={`${acc.bankName}-${acc.accountNumber}-${idx}`}>
                    Transfer Bank {acc.bankName}:{' '}
                    <span className="font-mono font-semibold text-zinc-900">{acc.accountNumber}</span>{' '}
                    a.n. {acc.accountHolder}
                  </div>
                ))}
                <div>
                  QRIS / Tunai: Dapat dibayarkan langsung di kantor cabang {data.branchName}.
                </div>
                <div className="text-[11px] text-zinc-500 pt-1">
                  Cantumkan nomor invoice{' '}
                  <span className="font-mono font-semibold">{data.invoiceNo}</span> pada berita
                  transfer agar konfirmasi pembayaran lebih cepat.
                </div>
              </div>

              {/* Footer */}
              <div className="mt-7 pt-4 border-t border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span>{displayFooterNote}</span>
                <span className="font-mono whitespace-nowrap">
                  {displayCompanyName} · {data.branchCode}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
