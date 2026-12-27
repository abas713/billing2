import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Database, ArrowUpRight, AlertCircle } from 'lucide-react';
import type {
  Branch,
  Customer,
  Invoice,
  MikrotikRouter,
  GenieAcsDevice,
  OltDevice,
  HotspotBatch,
  NavSection,
} from '../lib/types';
import { formatRupiah, formatShortDate } from '../lib/format';
import { PageHeading, StatusText, BTN_PRIMARY, BTN_SECONDARY } from './ui';
import { useIsDark } from './ThemeToggle';

interface DashboardViewProps {
  branches: Branch[];
  customers: Customer[];
  invoices: Invoice[];
  routers: MikrotikRouter[];
  cpes: GenieAcsDevice[];
  olts: OltDevice[];
  hotspotBatches: HotspotBatch[];
  selectedBranchId: string;
  isSuperAdmin: boolean;
  seeding: boolean;
  onSeedDemo: () => void;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  branches,
  customers,
  invoices,
  routers,
  cpes,
  olts,
  hotspotBatches,
  selectedBranchId,
  isSuperAdmin,
  seeding,
  onSeedDemo,
  onNavigate,
}: DashboardViewProps) {
  const isDark = useIsDark();
  const stats = useMemo(() => {
    const activeCustomers = customers.filter((c) => c.status === 'active').length;
    const isolatedCustomers = customers.filter((c) => c.status === 'isolated').length;
    const paidTotal = invoices
      .filter((i) => i.status === 'paid')
      .reduce((acc, i) => acc + i.amount, 0);
    const unpaidTotal = invoices
      .filter((i) => i.status === 'unpaid' || i.status === 'overdue')
      .reduce((acc, i) => acc + i.amount, 0);
    const activePppoe = routers.reduce((acc, r) => acc + (r.activePppoe || 0), 0);
    const activeHotspot = routers.reduce((acc, r) => acc + (r.activeHotspot || 0), 0);
    const losDevices = cpes.filter((d) => d.status === 'los' || d.status === 'offline').length;
    const totalOnus = olts.reduce((acc, o) => acc + (o.activeOnus || 0), 0);
    const voucherQty = hotspotBatches.reduce((acc, b) => acc + (b.quantity || 0), 0);

    return {
      activeCustomers,
      isolatedCustomers,
      paidTotal,
      unpaidTotal,
      activePppoe,
      activeHotspot,
      losDevices,
      totalOnus,
      voucherQty,
    };
  }, [customers, invoices, routers, cpes, olts, hotspotBatches]);

  const branchChartData = useMemo(() => {
    const scopeBranches =
      selectedBranchId === 'all'
        ? branches
        : branches.filter((b) => b.id === selectedBranchId);
    return scopeBranches.map((b) => {
      const paid = invoices
        .filter((i) => i.branchId === b.id && i.status === 'paid')
        .reduce((sum, i) => sum + i.amount, 0);
      const pending = invoices
        .filter((i) => i.branchId === b.id && (i.status === 'unpaid' || i.status === 'overdue'))
        .reduce((sum, i) => sum + i.amount, 0);
      return {
        name: b.code,
        fullName: b.name,
        Lunas: Math.round(paid / 1000),
        Tunggakan: Math.round(pending / 1000),
      };
    });
  }, [branches, invoices, selectedBranchId]);

  const attentionInvoices = useMemo(
    () =>
      invoices
        .filter((i) => i.status === 'overdue' || i.status === 'unpaid')
        .slice(0, 6),
    [invoices],
  );

  const hasData = branches.length > 0 || customers.length > 0 || routers.length > 0;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Ringkasan Operasional"
        description={
          selectedBranchId === 'all'
            ? 'Ikhtisar pendapatan, pelanggan aktif, serta status perangkat lintas seluruh kantor cabang.'
            : 'Ikhtisar operasional untuk kantor cabang yang sedang dipilih.'
        }
        action={
          isSuperAdmin && !hasData ? (
            <button type="button" onClick={onSeedDemo} disabled={seeding} className={BTN_PRIMARY}>
              <Database className="w-4 h-4" />
              {seeding ? 'Mengisi Data...' : 'Muat Data Contoh'}
            </button>
          ) : (
            <button type="button" onClick={() => onNavigate('invoices')} className={BTN_SECONDARY}>
              Kelola Tagihan
              <ArrowUpRight className="w-4 h-4" />
            </button>
          )
        }
      />

      {!hasData && isSuperAdmin && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Database Siap Digunakan</h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Tambahkan kantor cabang secara manual atau muat dataset awal (3 cabang, role kustom, pelanggan, invoice, MikroTik, GenieACS, OLT, dan template WhatsApp).
            </p>
          </div>
          <button type="button" onClick={onSeedDemo} disabled={seeding} className={BTN_PRIMARY}>
            <Database className="w-4 h-4" />
            {seeding ? 'Mengisi Data...' : 'Inisialisasi Data Awal'}
          </button>
        </div>
      )}

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800">
        <div className="p-5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Pendapatan Lunas</div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1.5 font-mono tabular-nums">
            {formatRupiah(stats.paidTotal)}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            Tunggakan: {formatRupiah(stats.unpaidTotal)}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Pelanggan Aktif</div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1.5 font-mono tabular-nums">
            {stats.activeCustomers}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            Terisolir: {stats.isolatedCustomers} pelanggan
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Sesi MikroTik</div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1.5 font-mono tabular-nums">
            {stats.activePppoe}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            PPPoE aktif · {stats.activeHotspot} Hotspot
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">ONU &amp; Perangkat Optik</div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1.5 font-mono tabular-nums">
            {stats.totalOnus}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            {stats.losDevices} perangkat LOS/Offline · {stats.voucherQty} voucher
          </div>
        </div>
      </div>

      {/* Main Split: Revenue Chart + Network Summary */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Tagihan per Cabang</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Nilai lunas dan tunggakan (dalam ribuan Rupiah)</p>
            </div>
          </div>

          <div className="h-64 w-full">
            {branchChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={branchChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#27272a' : '#e4e4e7'} vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: isDark ? '#a1a1aa' : '#52525b', fontSize: 12 }}
                    axisLine={{ stroke: isDark ? '#3f3f46' : '#d4d4d8' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: isDark ? '#a1a1aa' : '#71717a', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,118,110,0.05)' }}
                    formatter={(val) => [`Rp ${Number(val).toLocaleString('id-ID')} rb`, '']}
                    contentStyle={{
                      backgroundColor: isDark ? '#18181b' : '#ffffff',
                      borderColor: isDark ? '#3f3f46' : '#d4d4d8',
                      color: isDark ? '#f4f4f5' : '#18181b',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: isDark ? '#fafafa' : '#18181b', fontWeight: 600 }}
                  />
                  <Bar dataKey="Lunas" fill={isDark ? '#14b8a6' : '#0f766e'} radius={[5, 5, 0, 0]} maxBarSize={42} />
                  <Bar dataKey="Tunggakan" fill={isDark ? '#f59e0b' : '#d97706'} radius={[5, 5, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-zinc-400 dark:text-zinc-500">
                Belum ada data cabang untuk ditampilkan.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 flex flex-col">
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Ringkasan Infrastruktur</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 mb-5">Akses cepat ke seluruh modul integrasi jaringan</p>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 flex-1">
            {[
              { label: 'Router MikroTik', value: `${routers.length} unit`, target: 'mikrotik' as NavSection, note: `${routers.filter((r) => r.status === 'online').length} online` },
              { label: 'Perangkat GenieACS (TR-069)', value: `${cpes.length} ONT`, target: 'genieacs' as NavSection, note: `${stats.losDevices} perlu cek redaman` },
              { label: 'OLT GPON / EPON', value: `${olts.length} chassis`, target: 'olt' as NavSection, note: `${stats.totalOnus} ONU terhubung` },
              { label: 'Batch Voucher Hotspot', value: `${hotspotBatches.length} batch`, target: 'hotspot' as NavSection, note: `${stats.voucherQty} total voucher` },
              { label: 'Paket Struktur PHP & MySQL', value: '10 file', target: 'phpkit' as NavSection, note: 'PDO, schema.sql, service API' },
            ].map((row) => (
              <button
                key={row.label}
                type="button"
                onClick={() => onNavigate(row.target)}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/60 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-zinc-900 dark:text-zinc-50">{row.label}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">{row.note}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-mono font-semibold text-zinc-800 dark:text-zinc-100 tabular-nums">{row.value}</span>
                  <ArrowUpRight className="w-4 h-4 text-zinc-400 dark:text-zinc-500" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Attention Invoices Table */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">Tagihan Menunggu Pembayaran</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            Lihat semua
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="text-left font-medium px-6 py-2.5">No Invoice</th>
                <th className="text-left font-medium px-4 py-2.5">Pelanggan</th>
                <th className="text-left font-medium px-4 py-2.5">Jatuh Tempo</th>
                <th className="text-left font-medium px-4 py-2.5">Status</th>
                <th className="text-right font-medium px-6 py-2.5">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {attentionInvoices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Seluruh tagihan pada cakupan ini sudah lunas atau belum ada invoice yang dibuat.
                  </td>
                </tr>
              ) : (
                attentionInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <td className="px-6 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">{inv.invoiceNo}</td>
                    <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-50">{inv.customerName}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400 whitespace-nowrap">{formatShortDate(inv.dueDate)}</td>
                    <td className="px-4 py-3">
                      <StatusText
                        tone={inv.status === 'overdue' ? 'danger' : 'warning'}
                        label={inv.status === 'overdue' ? 'Terlambat' : 'Belum Bayar'}
                      />
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-medium text-zinc-900 dark:text-zinc-50 tabular-nums whitespace-nowrap">
                      {formatRupiah(inv.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
