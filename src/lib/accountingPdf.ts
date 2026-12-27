import { jsPDF } from 'jspdf';
import type { LedgerCategory, LedgerEntry } from './types';
import { formatRupiah, formatShortDate } from './format';

export const LEDGER_CATEGORY_LABEL: Record<LedgerCategory, string> = {
  internet_billing: 'Tagihan Internet',
  hotspot_voucher: 'Voucher Hotspot',
  installation_fee: 'Biaya Pemasangan',
  upstream_bandwidth: 'Bandwidth Upstream',
  equipment: 'Perangkat & Material FTTH',
  salary: 'Gaji & Honor Teknisi',
  operational: 'Operasional Cabang',
  tax_payment: 'Setoran Pajak',
  other: 'Lainnya',
};

function pdfText(value: string): string {
  return String(value || '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, '');
}

function pdfRp(amount: number): string {
  return pdfText(formatRupiah(amount));
}

function csvCell(v: string | number): string {
  const s = String(v ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildLedgerCsv(entries: LedgerEntry[], branchMap: Map<string, string>): string {
  const header = [
    'Tanggal',
    'Periode',
    'Cabang',
    'Tipe',
    'Kategori',
    'No Referensi',
    'Deskripsi',
    'Metode Bayar',
    'Nominal (Rp)',
    'PPN / Pajak (Rp)',
    'DPP (Rp)',
    'Sumber',
    'Catatan',
  ];
  const rows = entries.map((e) => {
    const dpp = Math.max(0, e.amount - (e.taxAmount || 0));
    return [
      e.entryDate,
      e.period,
      branchMap.get(e.branchId) || e.branchId,
      e.entryType === 'income' ? 'Pemasukan' : 'Pengeluaran',
      LEDGER_CATEGORY_LABEL[e.category] || e.category,
      e.referenceNo,
      e.description,
      e.paymentMethod,
      e.amount,
      e.taxAmount || 0,
      dpp,
      e.sourceInvoiceId ? `Invoice (${e.sourceInvoiceId})` : 'Manual',
      e.notes,
    ].map(csvCell);
  });
  return [header.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export interface TaxReportPdfParams {
  branchLabel: string;
  periodLabel: string;
  taxScheme: 'ppn' | 'pph_final';
  ppnRatePercent: number;
  logoDataUrl?: string;
  companyName?: string;
  npwp?: string;
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  ppnOutput: number;
  ppnInput: number;
  ppnNet: number;
  dppOutput: number;
  pphFinalEstimate: number;
  entries: LedgerEntry[];
}

export function downloadAccountingTaxPdf(params: TaxReportPdfParams): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 15;
  const rightX = pageW - margin;
  const contentW = pageW - margin * 2;

  // Top teal bar
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageW, 5, 'F');

  let titleX = margin;
  if (params.logoDataUrl && params.logoDataUrl.startsWith('data:image/')) {
    try {
      const fmt = params.logoDataUrl.includes('image/png') ? 'PNG' : params.logoDataUrl.includes('image/webp') ? 'WEBP' : 'JPEG';
      doc.addImage(params.logoDataUrl, fmt, margin, 12, 11, 11, undefined, 'FAST');
      titleX = margin + 14;
    } catch {
      titleX = margin;
    }
  }

  doc.setTextColor(17, 94, 89);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(pdfText(params.companyName?.trim() || 'NusaNet Billing'), titleX, 16.5);
  doc.setTextColor(82, 82, 91);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    pdfText(`Cabang: ${params.branchLabel}${params.npwp?.trim() ? `  |  NPWP: ${params.npwp.trim()}` : ''}`),
    titleX,
    21.8,
  );

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('LAPORAN PEMBUKUAN & PAJAK', rightX, 16.5, { align: 'right' });
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(pdfText(`Periode: ${params.periodLabel}`), rightX, 21.5, { align: 'right' });

  doc.setDrawColor(15, 118, 110);
  doc.setLineWidth(0.7);
  doc.line(margin, 27, rightX, 27);

  // Summary Cards
  let y = 33;
  const cardW = (contentW - 9) / 4;
  const cards = [
    { label: 'Total Pemasukan', value: pdfRp(params.totalIncome), color: [4, 120, 87] as [number, number, number] },
    { label: 'Total Pengeluaran', value: pdfRp(params.totalExpense), color: [185, 28, 28] as [number, number, number] },
    { label: 'Laba / Rugi Bersih', value: pdfRp(params.netProfit), color: [15, 118, 110] as [number, number, number] },
    params.taxScheme === 'ppn'
      ? { label: `PPN Kurang Bayar (${params.ppnRatePercent}%)`, value: pdfRp(params.ppnNet), color: [180, 83, 9] as [number, number, number] }
      : { label: 'Est. PPh Final 0,5%', value: pdfRp(params.pphFinalEstimate), color: [180, 83, 9] as [number, number, number] },
  ];

  cards.forEach((c, idx) => {
    const x = margin + idx * (cardW + 3);
    doc.setFillColor(244, 244, 245);
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardW, 17, 1.5, 1.5, 'FD');
    doc.setTextColor(82, 82, 91);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(pdfText(c.label), x + 3, y + 5.5);
    doc.setTextColor(c.color[0], c.color[1], c.color[2]);
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.8);
    doc.text(c.value, x + 3, y + 12.2);
  });

  y += 23;

  // Tax summary box
  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(153, 246, 228);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, params.taxScheme === 'ppn' ? 22 : 17, 1.5, 1.5, 'FD');
  doc.setTextColor(15, 118, 110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    params.taxScheme === 'ppn'
      ? `Ringkasan Pajak PKP (PPN ${params.ppnRatePercent}%)`
      : 'Ringkasan Pajak UMKM (PPh Final 0,5% - PP 55/2022)',
    margin + 4,
    y + 5.5,
  );
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(39, 39, 42);
  if (params.taxScheme === 'ppn') {
    doc.text(pdfText(`DPP Pemasukan: ${pdfRp(params.dppOutput)}   |   PPN Keluaran: ${pdfRp(params.ppnOutput)}`), margin + 4, y + 11.2);
    doc.text(pdfText(`PPN Masukan:   ${pdfRp(params.ppnInput)}   |   PPN Kurang/(Lebih) Bayar: ${pdfRp(params.ppnNet)}`), margin + 4, y + 16.8);
    y += 28;
  } else {
    doc.text(pdfText(`Omzet Bruto Periode: ${pdfRp(params.totalIncome)}   |   Estimasi PPh Final 0,5%: ${pdfRp(params.pphFinalEstimate)}`), margin + 4, y + 11.5);
    y += 23;
  }

  // Entries table header
  const drawTableHeader = (startY: number) => {
    doc.setFillColor(244, 244, 245);
    doc.setDrawColor(212, 212, 216);
    doc.setLineWidth(0.3);
    doc.rect(margin, startY, contentW, 7.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(63, 63, 70);
    doc.text('TANGGAL', margin + 2, startY + 5);
    doc.text('KATEGORI / DESKRIPSI', margin + 24, startY + 5);
    doc.text('TIPE', margin + 106, startY + 5);
    doc.text('PAJAK', rightX - 30, startY + 5, { align: 'right' });
    doc.text('NOMINAL', rightX - 2, startY + 5, { align: 'right' });
    return startY + 7.5;
  };

  y = drawTableHeader(y);

  doc.setFontSize(7.2);
  const rows = params.entries.slice(0, 120);
  if (rows.length === 0) {
    doc.setTextColor(113, 113, 122);
    doc.setFont('helvetica', 'normal');
    doc.text('Belum ada transaksi pada periode terpilih.', margin + 2, y + 6);
    y += 10;
  } else {
    for (const e of rows) {
      if (y > 272) {
        doc.addPage();
        y = drawTableHeader(16);
      }
      doc.setFont('courier', 'normal');
      doc.setTextColor(82, 82, 91);
      doc.text(pdfText(formatShortDate(e.entryDate)), margin + 2, y + 4.8);

      const label = pdfText(`${LEDGER_CATEGORY_LABEL[e.category] || e.category} - ${e.description}`).slice(0, 56);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(24, 24, 27);
      doc.text(label, margin + 24, y + 4.8);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(e.entryType === 'income' ? 4 : 185, e.entryType === 'income' ? 120 : 28, e.entryType === 'income' ? 87 : 28);
      doc.text(e.entryType === 'income' ? 'MASUK' : 'KELUAR', margin + 106, y + 4.8);

      doc.setFont('courier', 'normal');
      doc.setTextColor(82, 82, 91);
      doc.text(e.taxAmount > 0 ? pdfRp(e.taxAmount) : '-', rightX - 30, y + 4.8, { align: 'right' });

      doc.setFont('courier', 'bold');
      doc.setTextColor(24, 24, 27);
      doc.text(pdfRp(e.amount), rightX - 2, y + 4.8, { align: 'right' });

      y += 6.2;
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.2);
      doc.line(margin, y, rightX, y);
    }
  }

  // Footer disclaimer
  const footY = 285;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(113, 113, 122);
  doc.text(
    'Catatan: Rekap pajak ini bersifat estimasi pembukuan internal; verifikasi kembali sebelum pelaporan resmi DJP Online / Coretax.',
    margin,
    footY,
  );
  doc.text(`Dicetak ${new Date().toISOString().slice(0, 10)}`, rightX, footY, { align: 'right' });

  const safePeriod = (params.periodLabel || 'semua').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Laporan-Pembukuan-Pajak-${safePeriod}.pdf`;
  doc.save(filename);
  return filename;
}
