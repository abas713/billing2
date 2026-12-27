import { jsPDF } from 'jspdf';
import type { BankAccount, Invoice } from './types';
import { formatRupiah, formatShortDate } from './format';

export type InvoicePrintMode = 'a4' | 'thermal80' | 'thermal58';

export interface InvoicePreviewData {
  invoiceNo: string;
  period: string;
  dueDate: string;
  amount: number;
  status: Invoice['status'];
  paymentMethod: string;
  paidAt: string;
  issuedAt: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  pppoeUser: string;
  packageName: string;
  serviceType: string;
  branchName: string;
  branchCode: string;
  branchCity: string;
  branchAddress: string;
  branchPhone: string;
  isSample: boolean;
  logoDataUrl?: string;
  companyName?: string;
  companyTagline?: string;
  npwp?: string;
  bankAccounts?: BankAccount[];
  invoiceFooter?: string;
}

export function formatPeriodLabel(period: string): string {
  const [y, m] = (period || '').split('-').map(Number);
  if (!y || !m) return period || '-';
  const d = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(d);
}

/** Normalize non-breaking spaces produced by Intl.NumberFormat('id-ID') for jsPDF built-in fonts. */
function pdfText(value: string): string {
  return String(value || '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, '');
}

function pdfRupiah(amount: number): string {
  return pdfText(formatRupiah(amount));
}

const STATUS_STYLE: Record<
  Invoice['status'],
  { label: string; rgb: [number, number, number]; bg: [number, number, number] }
> = {
  paid: { label: 'LUNAS', rgb: [4, 120, 87], bg: [236, 253, 245] },
  unpaid: { label: 'BELUM BAYAR', rgb: [180, 83, 9], bg: [255, 251, 235] },
  overdue: { label: 'TERLAMBAT', rgb: [185, 28, 28], bg: [254, 242, 242] },
  cancelled: { label: 'DIBATALKAN', rgb: [82, 82, 91], bg: [244, 244, 245] },
};

function sanitizeFilename(name: string): string {
  return (name || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function generateA4Pdf(data: InvoicePreviewData, includePpn: boolean): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 16;
  const contentW = pageW - margin * 2;
  const rightX = pageW - margin;

  const subtotal = includePpn ? Math.round(data.amount / 1.11) : data.amount;
  const tax = includePpn ? data.amount - subtotal : 0;
  const st = STATUS_STYLE[data.status];
  const periodLabel = pdfText(formatPeriodLabel(data.period));

  // Top teal accent bar
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageW, 5, 'F');

  // Brand logo box (or custom uploaded logo from File Manager)
  let brandTextX = margin + 14.5;
  if (data.logoDataUrl && data.logoDataUrl.startsWith('data:image/')) {
    try {
      const fmt = data.logoDataUrl.includes('image/png') ? 'PNG' : data.logoDataUrl.includes('image/webp') ? 'WEBP' : 'JPEG';
      doc.addImage(data.logoDataUrl, fmt, margin, 14.5, 12, 12, undefined, 'FAST');
      brandTextX = margin + 15.5;
    } catch {
      doc.setFillColor(15, 118, 110);
      doc.roundedRect(margin, 15, 11, 11, 2, 2, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('N', margin + 5.5, 22.4, { align: 'center' });
    }
  } else {
    doc.setFillColor(15, 118, 110);
    doc.roundedRect(margin, 15, 11, 11, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('N', margin + 5.5, 22.4, { align: 'center' });
  }

  // Brand & Branch info
  const companyName = pdfText(data.companyName?.trim() || 'NusaNet Billing');
  const companyTagline = pdfText(data.companyTagline?.trim() || 'Layanan Internet Broadband & FTTH');
  const npwpText = data.npwp?.trim() ? pdfText(`NPWP: ${data.npwp.trim()}`) : '';

  doc.setTextColor(17, 94, 89);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(companyName, brandTextX, 20.5);

  doc.setTextColor(113, 113, 122);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(companyTagline, brandTextX, 25.2);

  let yLeft = 33;
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(pdfText(`${data.branchName} (${data.branchCode})`), margin, yLeft);
  yLeft += 4.6;

  doc.setTextColor(82, 82, 91);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const branchAddrLines = doc.splitTextToSize(pdfText(data.branchAddress), 95);
  doc.text(branchAddrLines, margin, yLeft);
  yLeft += branchAddrLines.length * 4;
  doc.text(pdfText(`${data.branchCity} | Telp ${data.branchPhone}`), margin, yLeft);
  if (npwpText) {
    yLeft += 4;
    doc.text(npwpText, margin, yLeft);
  }

  // Invoice Title & Status right side
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('INVOICE', rightX, 22, { align: 'right' });

  doc.setTextColor(63, 63, 70);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.text(pdfText(data.invoiceNo), rightX, 28.5, { align: 'right' });

  // Status badge box
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const stW = Math.max(28, doc.getTextWidth(st.label) + 8);
  doc.setFillColor(st.bg[0], st.bg[1], st.bg[2]);
  doc.setDrawColor(st.rgb[0], st.rgb[1], st.rgb[2]);
  doc.setLineWidth(0.45);
  doc.roundedRect(rightX - stW, 31.5, stW, 7.2, 1.2, 1.2, 'FD');
  doc.setTextColor(st.rgb[0], st.rgb[1], st.rgb[2]);
  doc.text(st.label, rightX - stW / 2, 36.3, { align: 'center' });

  // Header divider
  let y = Math.max(yLeft + 8, 48);
  doc.setDrawColor(15, 118, 110);
  doc.setLineWidth(0.8);
  doc.line(margin, y, rightX, y);
  y += 9;

  // Bill-to column (left)
  doc.setTextColor(113, 113, 122);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('DITAGIHKAN KEPADA', margin, y);

  let yBill = y + 5.5;
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(pdfText(data.customerName), margin, yBill);
  yBill += 5;

  doc.setTextColor(82, 82, 91);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const custAddrLines = doc.splitTextToSize(pdfText(data.customerAddress), 88);
  doc.text(custAddrLines, margin, yBill);
  yBill += custAddrLines.length * 4.3;
  doc.text(pdfText(`Telp / WA: ${data.customerPhone}`), margin, yBill);
  yBill += 4.3;
  doc.text(pdfText(`ID Layanan: ${data.pppoeUser}`), margin, yBill);

  // Detail Tagihan column (right)
  doc.setTextColor(113, 113, 122);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('DETAIL TAGIHAN', rightX, y, { align: 'right' });

  let yDet = y + 5.5;
  const drawDetailRow = (label: string, val: string, bold = false, rgb: [number, number, number] = [24, 24, 27]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 82, 91);
    doc.text(label, rightX - 46, yDet, { align: 'right' });
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    doc.text(pdfText(val), rightX, yDet, { align: 'right' });
    yDet += 5;
  };
  drawDetailRow('Periode Layanan:', periodLabel, true);
  drawDetailRow('Tanggal Terbit:', formatShortDate(data.issuedAt));
  drawDetailRow('Jatuh Tempo:', formatShortDate(data.dueDate), true);
  if (data.status === 'paid' && data.paymentMethod) {
    drawDetailRow('Metode Bayar:', data.paymentMethod, true, [4, 120, 87]);
  }
  if (data.status === 'paid' && data.paidAt) {
    drawDetailRow('Tanggal Lunas:', data.paidAt, false, [4, 120, 87]);
  }

  y = Math.max(yBill, yDet) + 10;

  // Table Header
  doc.setFillColor(244, 244, 245);
  doc.setDrawColor(212, 212, 216);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, contentW, 9, 'FD');

  doc.setTextColor(82, 82, 91);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const colNo = margin + 3;
  const colDesc = margin + 13;
  const colPeriod = margin + 112;
  const colQty = margin + 138;
  const colSub = rightX - 3;

  doc.text('NO', colNo, y + 6);
  doc.text('DESKRIPSI LAYANAN', colDesc, y + 6);
  doc.text('PERIODE', colPeriod, y + 6);
  doc.text('QTY', colQty, y + 6, { align: 'right' });
  doc.text('SUBTOTAL', colSub, y + 6, { align: 'right' });
  y += 9;

  // Table Row
  const rowStart = y;
  y += 6.5;
  doc.setTextColor(113, 113, 122);
  doc.setFont('courier', 'normal');
  doc.setFontSize(9);
  doc.text('1', colNo, y);

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  const pkgLines = doc.splitTextToSize(pdfText(data.packageName), 92);
  doc.text(pkgLines, colDesc, y);
  const subDescY = y + pkgLines.length * 4.5;
  doc.setTextColor(113, 113, 122);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const descLines = doc.splitTextToSize(
    pdfText(`Langganan Internet Broadband (${data.serviceType}) - Akun ${data.pppoeUser}`),
    92,
  );
  doc.text(descLines, colDesc, subDescY);

  doc.setTextColor(63, 63, 70);
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.8);
  doc.text(pdfText(data.period), colPeriod, y);
  doc.setFont('helvetica', 'normal');
  doc.text('1 bln', colQty, y, { align: 'right' });
  doc.setTextColor(24, 24, 27);
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.text(pdfRupiah(subtotal), colSub, y, { align: 'right' });

  const rowEnd = Math.max(rowStart + 20, subDescY + descLines.length * 3.8 + 5);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(margin, rowEnd, rightX, rowEnd);
  y = rowEnd + 8;

  // Totals block
  const totalsX = rightX - 74;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(82, 82, 91);
  doc.text('Subtotal', totalsX, y);
  doc.setFont('courier', 'normal');
  doc.text(pdfRupiah(subtotal), rightX, y, { align: 'right' });
  y += 6;

  if (includePpn) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(82, 82, 91);
    doc.text('PPN 11% (termasuk)', totalsX, y);
    doc.setFont('courier', 'normal');
    doc.text(pdfRupiah(tax), rightX, y, { align: 'right' });
    y += 6;
  }

  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.6);
  doc.line(totalsX, y - 1, rightX, y - 1);
  y += 5.5;

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Total Tagihan', totalsX, y);
  doc.setTextColor(17, 94, 89);
  doc.setFont('courier', 'bold');
  doc.setFontSize(12.5);
  doc.text(pdfRupiah(data.amount), rightX, y, { align: 'right' });
  y += 14;

  // Payment Instructions Box
  const accounts =
    data.bankAccounts && data.bankAccounts.length > 0
      ? data.bankAccounts.slice(0, 5)
      : [
          { bankName: 'BCA', accountNumber: '123-456-7890', accountHolder: 'PT NusaNet Jaringan Indonesia' },
          { bankName: 'Mandiri', accountNumber: '124-000-987654-3', accountHolder: 'PT NusaNet Jaringan Indonesia' },
        ];
  const hasCustomBanks = Boolean(data.bankAccounts && data.bankAccounts.length > 0);
  const payBoxH = 19 + accounts.length * 4.8;

  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(153, 246, 228);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, payBoxH, 2, 2, 'FD');

  doc.setTextColor(15, 118, 110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    hasCustomBanks ? 'Petunjuk Pembayaran' : 'Petunjuk Pembayaran (Contoh Rekening)',
    margin + 5,
    y + 6.5,
  );

  doc.setTextColor(63, 63, 70);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  let py = y + 12.2;
  for (const acc of accounts) {
    doc.text(
      pdfText(`Transfer Bank ${acc.bankName}: ${acc.accountNumber} a.n. ${acc.accountHolder}`),
      margin + 5,
      py,
    );
    py += 4.8;
  }
  doc.text(pdfText(`QRIS / Tunai: Tersedia di kantor cabang ${data.branchName}.`), margin + 5, py);
  doc.setTextColor(113, 113, 122);
  doc.setFontSize(8);
  doc.text(pdfText(`Cantumkan no invoice ${data.invoiceNo} pada berita transfer.`), margin + 5, py + 4.4);

  // Signature area
  const sigY = Math.max(y + payBoxH + 14, 232);
  doc.setTextColor(113, 113, 122);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Hormat kami,', rightX - 24, sigY, { align: 'center' });
  doc.setDrawColor(161, 161, 170);
  doc.setLineWidth(0.25);
  doc.line(rightX - 46, sigY + 18, rightX - 2, sigY + 18);
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(pdfText(data.branchName), rightX - 24, sigY + 23, { align: 'center' });

  // Footer
  const footerY = 281;
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(margin, footerY - 5, rightX, footerY - 5);
  doc.setTextColor(113, 113, 122);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const footerNote = data.isSample
    ? pdfText(`Dokumen ini adalah contoh template invoice ${data.companyName?.trim() || 'NusaNet Billing'}.`)
    : pdfText(data.invoiceFooter?.trim() || 'Terima kasih atas kepercayaan Anda menggunakan layanan NusaNet.');
  doc.text(footerNote.slice(0, 110), margin, footerY);
  doc.setFont('courier', 'normal');
  doc.text(pdfText(`${companyName} - ${data.branchCode}`), rightX, footerY, { align: 'right' });

  return doc;
}

function generateThermalPdf(data: InvoicePreviewData, includePpn: boolean, widthMm: 58 | 80): jsPDF {
  const is58 = widthMm === 58;
  const padX = is58 ? 3 : 4;
  const contentW = widthMm - padX * 2;
  const centerX = widthMm / 2;
  const rightX = widthMm - padX;
  const baseFont = is58 ? 6.8 : 7.8;
  const smallFont = is58 ? 6.0 : 6.9;
  const lineH = is58 ? 3.2 : 3.7;
  const subtotal = includePpn ? Math.round(data.amount / 1.11) : data.amount;
  const tax = includePpn ? data.amount - subtotal : 0;
  const st = STATUS_STYLE[data.status];

  // Use a temporary jsPDF doc to measure dynamic height cleanly before rendering.
  const measureDoc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [widthMm, 220] });
  measureDoc.setFont('courier', 'normal');
  measureDoc.setFontSize(smallFont);

  const branchAddrLines = measureDoc.splitTextToSize(pdfText(data.branchAddress), contentW);
  const custAddrLines = measureDoc.splitTextToSize(pdfText(data.customerAddress), contentW);
  const pkgLines = measureDoc.splitTextToSize(pdfText(data.packageName), contentW);

  const thermalAccounts =
    data.bankAccounts && data.bankAccounts.length > 0
      ? data.bankAccounts.slice(0, 4)
      : [
          { bankName: 'BCA', accountNumber: '123-456-7890', accountHolder: '' },
          { bankName: 'Mandiri', accountNumber: '124-000-987654-3', accountHolder: '' },
        ];
  const hasCustomBanks = Boolean(data.bankAccounts && data.bankAccounts.length > 0);
  const thermalCompanyName = pdfText(data.companyName?.trim() || 'NUSANET BILLING').toUpperCase();

  const estHeight = Math.max(
    118,
    30 +
      branchAddrLines.length * (lineH - 0.3) +
      custAddrLines.length * (lineH - 0.3) +
      pkgLines.length * lineH +
      82 +
      thermalAccounts.length * (lineH - 0.2) +
      (includePpn ? 6 : 0) +
      (data.status === 'paid' ? 8 : 0),
  );

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [widthMm, estHeight] });
  let y = is58 ? 6 : 7;

  const dashedLine = () => {
    doc.setDrawColor(113, 113, 122);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([0.9, 0.9], 0);
    doc.line(padX, y, rightX, y);
    doc.setLineDashPattern([], 0);
    y += lineH;
  };

  const kv = (label: string, val: string, bold = false) => {
    doc.setFont('courier', 'normal');
    doc.setFontSize(smallFont);
    doc.setTextColor(63, 63, 70);
    doc.text(label, padX, y);
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setTextColor(24, 24, 27);
    const maxValW = contentW * 0.62;
    const wrapped = doc.splitTextToSize(pdfText(val), maxValW);
    doc.text(wrapped, rightX, y, { align: 'right' });
    y += Math.max(1, wrapped.length) * (lineH - 0.2);
  };

  // Header
  if (data.logoDataUrl && data.logoDataUrl.startsWith('data:image/')) {
    try {
      const fmt = data.logoDataUrl.includes('image/png') ? 'PNG' : data.logoDataUrl.includes('image/webp') ? 'WEBP' : 'JPEG';
      const logoSize = is58 ? 9 : 11;
      doc.addImage(data.logoDataUrl, fmt, centerX - logoSize / 2, y - 2, logoSize, logoSize, undefined, 'FAST');
      y += logoSize + 1.5;
    } catch {
      // Ignore invalid logo format and continue with text header
    }
  }
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(is58 ? 10.5 : 12.5);
  doc.text(thermalCompanyName.slice(0, 26), centerX, y, { align: 'center' });
  y += is58 ? 3.8 : 4.4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(smallFont + 0.3);
  doc.text(pdfText(data.branchName), centerX, y, { align: 'center' });
  y += lineH - 0.2;

  doc.setFont('courier', 'normal');
  doc.setFontSize(smallFont - 0.2);
  doc.setTextColor(63, 63, 70);
  doc.text(branchAddrLines, centerX, y, { align: 'center' });
  y += branchAddrLines.length * (lineH - 0.35);
  doc.text(pdfText(`Telp: ${data.branchPhone}`), centerX, y, { align: 'center' });
  y += lineH;

  dashedLine();

  // Receipt title
  doc.setTextColor(24, 24, 27);
  doc.setFont('courier', 'bold');
  doc.setFontSize(baseFont + 0.5);
  doc.text('STRUK TAGIHAN INTERNET', centerX, y, { align: 'center' });
  y += lineH + 0.6;

  kv('No Inv', data.invoiceNo, true);
  kv('Periode', formatPeriodLabel(data.period));
  kv('Terbit', formatShortDate(data.issuedAt));
  kv('J.Tempo', formatShortDate(data.dueDate), true);
  kv('Status', st.label, true);

  y += 0.8;
  dashedLine();

  // Customer info
  kv('Pelanggan', data.customerName, true);
  kv('ID PPPoE', data.pppoeUser);
  kv('Telp/WA', data.customerPhone);
  doc.setFont('courier', 'normal');
  doc.setFontSize(smallFont - 0.2);
  doc.setTextColor(82, 82, 91);
  doc.text(custAddrLines, padX, y);
  y += custAddrLines.length * (lineH - 0.35) + 1;

  dashedLine();

  // Item line
  doc.setTextColor(24, 24, 27);
  doc.setFont('courier', 'bold');
  doc.setFontSize(baseFont);
  doc.text(pkgLines, padX, y);
  y += pkgLines.length * lineH;

  doc.setFont('courier', 'normal');
  doc.setFontSize(smallFont);
  doc.setTextColor(63, 63, 70);
  doc.text(pdfText(`1 bln x ${pdfRupiah(subtotal)} (${data.serviceType})`), padX, y);
  doc.setTextColor(24, 24, 27);
  doc.setFont('courier', 'bold');
  doc.text(pdfRupiah(subtotal), rightX, y, { align: 'right' });
  y += lineH + 0.6;

  dashedLine();

  // Totals
  kv('Subtotal', pdfRupiah(subtotal));
  if (includePpn) {
    kv('PPN 11%', pdfRupiah(tax));
  }
  y += 0.6;
  doc.setFont('courier', 'bold');
  doc.setFontSize(is58 ? 8.8 : 10.2);
  doc.setTextColor(24, 24, 27);
  doc.text('TOTAL', padX, y);
  doc.text(pdfRupiah(data.amount), rightX, y, { align: 'right' });
  y += lineH + 0.8;

  if (data.status === 'paid' && data.paymentMethod) {
    kv('Bayar Via', data.paymentMethod, true);
  }
  if (data.status === 'paid' && data.paidAt) {
    kv('Tgl Lunas', data.paidAt);
  }

  dashedLine();

  // Status Box
  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.35);
  doc.rect(padX + 4, y - 0.5, contentW - 8, is58 ? 5.6 : 6.4);
  doc.setFont('courier', 'bold');
  doc.setFontSize(is58 ? 7.6 : 8.8);
  doc.text(`*** ${st.label} ***`, centerX, y + (is58 ? 3.4 : 3.9), { align: 'center' });
  y += is58 ? 8.5 : 9.8;

  // Payment short note
  doc.setFont('courier', 'normal');
  doc.setFontSize(smallFont - 0.3);
  doc.setTextColor(63, 63, 70);
  if (data.status !== 'paid') {
    doc.text(hasCustomBanks ? 'Pembayaran:' : 'Pembayaran (Contoh):', centerX, y, { align: 'center' });
    y += lineH - 0.4;
    for (const acc of thermalAccounts) {
      doc.text(pdfText(`${acc.bankName}: ${acc.accountNumber}`), centerX, y, { align: 'center' });
      y += lineH - 0.4;
    }
    y += 0.4;
  }

  doc.text('Terima kasih atas', centerX, y, { align: 'center' });
  y += lineH - 0.4;
  doc.text('kepercayaan Anda!', centerX, y, { align: 'center' });
  y += lineH + 0.4;
  if (data.isSample) {
    doc.text('[CONTOH STRUK INVOICE]', centerX, y, { align: 'center' });
  }

  return doc;
}

export function downloadInvoicePdf(
  data: InvoicePreviewData,
  options: { mode: InvoicePrintMode; includePpn: boolean },
): string {
  const doc =
    options.mode === 'a4'
      ? generateA4Pdf(data, options.includePpn)
      : generateThermalPdf(data, options.includePpn, options.mode === 'thermal58' ? 58 : 80);

  const suffix = options.mode === 'a4' ? 'A4' : options.mode === 'thermal58' ? '58mm' : '80mm';
  const filename = `${sanitizeFilename(data.invoiceNo)}-${suffix}.pdf`;
  doc.save(filename);
  return filename;
}
