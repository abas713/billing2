import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  AlertTriangle,
  Pencil,
  Trash2,
  MapPin,
  MessageSquare,
  CheckCircle2,
  Play,
  Database,
} from 'lucide-react';
import type {
  Branch,
  Customer,
  OutageTicket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../lib/types';
import {
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  PageHeading,
  StatusText,
} from './ui';

interface TicketsViewProps {
  tickets: OutageTicket[];
  customers: Customer[];
  branches: Branch[];
  selectedBranchId: string;
  canManage: boolean;
  canSendWa: boolean;
  onSaveTicket: (
    payload: Omit<OutageTicket, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onUpdateTicketStatus: (
    ticket: OutageTicket,
    status: TicketStatus,
    resolutionNote?: string,
  ) => Promise<void>;
  onDeleteTicket: (id: string) => Promise<void>;
  onSendWhatsAppUpdate: (ticket: OutageTicket) => Promise<void>;
  onLocateCustomer?: (customerId: string) => void;
  onSeedSampleTickets: (branchId: string) => Promise<void>;
}

const CATEGORY_LABELS: Record<TicketCategory, string> = {
  los: 'LOS / Kabel Putus',
  slow: 'Koneksi Lambat',
  disconnect: 'Putus-Putus (RTO)',
  router: 'Perangkat / ONT',
  billing: 'Kendala Billing / Isolir',
  other: 'Lainnya',
};

const PRIORITY_META: Record<
  TicketPriority,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'danger' }
> = {
  low: { label: 'Rendah', tone: 'neutral' },
  medium: { label: 'Sedang', tone: 'info' },
  high: { label: 'Tinggi', tone: 'warning' },
  critical: { label: 'Kritis', tone: 'danger' },
};

const STATUS_META: Record<
  TicketStatus,
  { label: string; tone: 'danger' | 'warning' | 'success' | 'neutral' }
> = {
  open: { label: 'Terbuka', tone: 'danger' },
  in_progress: { label: 'Ditangani', tone: 'warning' },
  resolved: { label: 'Selesai', tone: 'success' },
  closed: { label: 'Ditutup', tone: 'neutral' },
};

function generateTicketNo(branchCode: string): string {
  const clean = (branchCode || 'ISP').replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const ym = new Date().toISOString().slice(2, 7).replace('-', '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TIK-${clean}-${ym}-${rand}`;
}

export function TicketsView({
  tickets,
  customers,
  branches,
  selectedBranchId,
  canManage,
  canSendWa,
  onSaveTicket,
  onUpdateTicketStatus,
  onDeleteTicket,
  onSendWhatsAppUpdate,
  onLocateCustomer,
  onSeedSampleTickets,
}: TicketsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<OutageTicket | null>(null);

  const [form, setForm] = useState({
    branchId: '',
    ticketNo: '',
    customerId: '',
    customerName: '',
    pppoeUser: '',
    phone: '',
    category: 'los' as TicketCategory,
    priority: 'high' as TicketPriority,
    status: 'open' as TicketStatus,
    description: '',
    assignedTo: '',
    resolutionNote: '',
  });

  const defaultBranchId =
    selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.ticketNo.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.pppoeUser.toLowerCase().includes(q) ||
        CATEGORY_LABELS[t.category].toLowerCase().includes(q) ||
        t.assignedTo.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, statusFilter]);

  const kpis = useMemo(() => {
    const open = tickets.filter((t) => t.status === 'open').length;
    const inProgress = tickets.filter((t) => t.status === 'in_progress').length;
    const critical = tickets.filter(
      (t) =>
        (t.priority === 'critical' || t.category === 'los') &&
        (t.status === 'open' || t.status === 'in_progress'),
    ).length;
    const done = tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length;
    return { total: tickets.length, open, inProgress, critical, done };
  }, [tickets]);

  const branchCode = (id: string) => branches.find((b) => b.id === id)?.code || id;

  function openCreate() {
    const br = branches.find((b) => b.id === defaultBranchId);
    setEditingId(undefined);
    setFormError('');
    setForm({
      branchId: defaultBranchId,
      ticketNo: generateTicketNo(br?.code || 'ISP'),
      customerId: '',
      customerName: '',
      pppoeUser: '',
      phone: '',
      category: 'los',
      priority: 'high',
      status: 'open',
      description: '',
      assignedTo: '',
      resolutionNote: '',
    });
    setModalOpen(true);
  }

  function openEdit(t: OutageTicket) {
    setEditingId(t.id);
    setFormError('');
    setForm({
      branchId: t.branchId,
      ticketNo: t.ticketNo,
      customerId: t.customerId,
      customerName: t.customerName,
      pppoeUser: t.pppoeUser,
      phone: t.phone,
      category: t.category,
      priority: t.priority,
      status: t.status,
      description: t.description,
      assignedTo: t.assignedTo,
      resolutionNote: t.resolutionNote,
    });
    setModalOpen(true);
  }

  function handlePickCustomer(custId: string) {
    const c = customers.find((item) => item.id === custId);
    if (!c) {
      setForm((prev) => ({ ...prev, customerId: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      branchId: editingId ? prev.branchId : c.branchId,
      customerId: c.id,
      customerName: c.fullName,
      pppoeUser: c.pppoeUser,
      phone: c.phone,
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const customerName = form.customerName.trim();
    const description = form.description.trim();
    if (!form.branchId) {
      setFormError('Pilih kantor cabang.');
      return;
    }
    if (customerName.length < 2) {
      setFormError('Nama pelanggan minimal 2 karakter.');
      return;
    }
    if (description.length < 3) {
      setFormError('Deskripsi gangguan minimal 3 karakter.');
      return;
    }

    setSaving(true);
    try {
      await onSaveTicket(
        {
          branchId: form.branchId,
          ticketNo: form.ticketNo.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 48),
          customerId: form.customerId,
          customerName: customerName.slice(0, 120),
          pppoeUser: form.pppoeUser.trim().slice(0, 80),
          phone: form.phone.trim().slice(0, 32),
          category: form.category,
          priority: form.priority,
          status: form.status,
          description: description.slice(0, 600),
          assignedTo: form.assignedTo.trim().slice(0, 100),
          resolutionNote: form.resolutionNote.trim().slice(0, 400),
        },
        editingId,
      );
      setModalOpen(false);
    } catch {
      setFormError('Gagal menyimpan tiket gangguan. Periksa hak akses dan data.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSeedClick() {
    if (!defaultBranchId) return;
    setSeeding(true);
    try {
      await onSeedSampleTickets(defaultBranchId);
    } finally {
      setSeeding(false);
    }
  }

  const branchCustomers = customers.filter((c) => !form.branchId || c.branchId === form.branchId);

  return (
    <div className="space-y-5">
      <PageHeading
        title="Gangguan Pelanggan"
        description="Catat laporan kendala koneksi (LOS, putus-putus, lambat, atau ONT), tugaskan teknisi lapangan, dan kirim pembaruan via WhatsApp."
        action={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              {tickets.length === 0 && (
                <button
                  type="button"
                  onClick={() => void handleSeedClick()}
                  disabled={seeding || branches.length === 0}
                  className={BTN_SECONDARY}
                >
                  <Database className="w-4 h-4" />
                  {seeding ? 'Memuat...' : 'Muat Contoh Tiket'}
                </button>
              )}
              <button
                type="button"
                onClick={openCreate}
                disabled={branches.length === 0}
                className={BTN_PRIMARY}
              >
                <Plus className="w-4 h-4" />
                Buat Tiket Gangguan
              </button>
            </div>
          ) : undefined
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Tiket Terbuka</div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
              kpis.open > 0 ? 'text-red-700 dark:text-red-400' : 'text-zinc-900 dark:text-zinc-50'
            }`}
          >
            {kpis.open}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            Total {kpis.total} tiket
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Sedang Ditangani</div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {kpis.inProgress}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">Menunggu selesai</div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Aktif LOS / Kritis</div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
              kpis.critical > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {kpis.critical}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">Prioritas utama</div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Terselesaikan</div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {kpis.done}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">Selesai &amp; ditutup</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg w-fit overflow-x-auto">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'open', label: 'Terbuka' },
            { key: 'in_progress', label: 'Ditangani' },
            { key: 'resolved', label: 'Selesai' },
            { key: 'closed', label: 'Ditutup' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key as typeof statusFilter)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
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
            placeholder="Cari tiket, nama, PPPoE, teknisi..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Belum ada tiket gangguan"
          description="Buat tiket laporan kendala baru untuk memantau penanganan gangguan pelanggan oleh teknisi lapangan."
          action={
            canManage && branches.length > 0 ? (
              <div className="flex flex-wrap justify-center gap-2">
                {tickets.length === 0 && (
                  <button
                    type="button"
                    onClick={() => void handleSeedClick()}
                    disabled={seeding}
                    className={BTN_SECONDARY}
                  >
                    <Database className="w-4 h-4" />
                    Muat Contoh Tiket
                  </button>
                )}
                <button type="button" onClick={openCreate} className={BTN_PRIMARY}>
                  <Plus className="w-4 h-4" />
                  Buat Tiket Pertama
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
                  <th className="text-left font-medium px-5 py-3">No. Tiket &amp; Cabang</th>
                  <th className="text-left font-medium px-4 py-3">Pelanggan</th>
                  <th className="text-left font-medium px-4 py-3">Kendala</th>
                  <th className="text-left font-medium px-4 py-3">Prioritas</th>
                  <th className="text-left font-medium px-4 py-3">Teknisi</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-5 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filtered.map((t) => {
                  const pMeta = PRIORITY_META[t.priority];
                  const sMeta = STATUS_META[t.status];
                  return (
                    <tr key={t.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50 align-top">
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                          {t.ticketNo}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{branchCode(t.branchId)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900 dark:text-zinc-50">{t.customerName}</div>
                        <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                          {t.pppoeUser || t.phone || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-[280px]">
                        <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                          {CATEGORY_LABELS[t.category]}
                        </div>
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 mt-0.5">
                          {t.description}
                        </div>
                        {t.resolutionNote && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
                            Solusi: {t.resolutionNote}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusText tone={pMeta.tone} label={pMeta.label} />
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {t.assignedTo || <span className="text-zinc-400 dark:text-zinc-500">Belum ditugaskan</span>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusText tone={sMeta.tone} label={sMeta.label} />
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {onLocateCustomer && t.customerId && (
                            <button
                              type="button"
                              onClick={() => onLocateCustomer(t.customerId)}
                              title="Pantau Lokasi di Peta"
                              className="p-1.5 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 rounded-md cursor-pointer"
                            >
                              <MapPin className="w-4 h-4" />
                            </button>
                          )}
                          {canSendWa && t.phone && (
                            <button
                              type="button"
                              onClick={() => void onSendWhatsAppUpdate(t)}
                              title="Kirim Update WA ke Pelanggan"
                              className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-md cursor-pointer"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && t.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => void onUpdateTicketStatus(t, 'in_progress')}
                              title="Mulai Penanganan"
                              className="p-1.5 text-amber-700 dark:text-amber-400 hover:bg-amber-50 rounded-md cursor-pointer"
                            >
                              <Play className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && (t.status === 'open' || t.status === 'in_progress') && (
                            <button
                              type="button"
                              onClick={() => void onUpdateTicketStatus(t, 'resolved')}
                              title="Tandai Selesai"
                              className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-md cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(t)}
                                title="Edit Tiket"
                                className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(t)}
                                title="Hapus Tiket"
                                className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editingId ? 'Ubah Tiket Gangguan' : 'Buat Tiket Gangguan Baru'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div className="p-3 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg">
              {formError}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kantor Cabang</label>
              <select
                value={form.branchId}
                disabled={Boolean(editingId)}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className={INPUT_CLASS}
                required
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>No. Tiket</label>
              <input
                type="text"
                value={form.ticketNo}
                disabled={Boolean(editingId)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    ticketNo: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                  })
                }
                className={`${INPUT_CLASS} font-mono`}
                required
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Pilih Pelanggan Terdaftar (Opsional)</label>
            <select
              value={form.customerId}
              onChange={(e) => handlePickCustomer(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">-- Input Manual / Pilih Pelanggan --</option>
              {branchCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.pppoeUser || c.phone || c.status})
                </option>
              ))}
            </select>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className={LABEL_CLASS}>Nama Pelanggan</label>
              <input
                type="text"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className={INPUT_CLASS}
                placeholder="Budi Santoso"
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Username PPPoE</label>
              <input
                type="text"
                value={form.pppoeUser}
                onChange={(e) => setForm({ ...form, pppoeUser: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
                placeholder="jkt_budi01"
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>No. WhatsApp</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
                placeholder="0812xxxxxxxx"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kategori Gangguan</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as TicketCategory })}
                className={INPUT_CLASS}
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Prioritas</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as TicketPriority })}
                className={INPUT_CLASS}
              >
                <option value="low">Rendah</option>
                <option value="medium">Sedang</option>
                <option value="high">Tinggi</option>
                <option value="critical">Kritis</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as TicketStatus })}
                className={INPUT_CLASS}
              >
                <option value="open">Terbuka</option>
                <option value="in_progress">Ditangani</option>
                <option value="resolved">Selesai</option>
                <option value="closed">Ditutup</option>
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Teknisi Penanggung Jawab</label>
            <input
              type="text"
              value={form.assignedTo}
              onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
              className={INPUT_CLASS}
              placeholder="Contoh: Tim Teknisi A — Andi"
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Deskripsi Gangguan</label>
            <textarea
              rows={3}
              maxLength={600}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={INPUT_CLASS}
              placeholder="Contoh: Lampu LOS merah berkedip pada modem ONT, kabel drop diduga tertarik truk."
              required
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Catatan Penanganan / Solusi</label>
            <textarea
              rows={2}
              maxLength={400}
              value={form.resolutionNote}
              onChange={(e) => setForm({ ...form, resolutionNote: e.target.value })}
              className={INPUT_CLASS}
              placeholder="Isi setelah teknisi melakukan pengecekan atau penyambungan ulang."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Tiket'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete */}
      <Modal
        open={Boolean(confirmDelete)}
        title="Hapus Tiket Gangguan"
        onClose={() => setConfirmDelete(null)}
        maxWidth="max-w-md"
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Hapus tiket <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-50">{confirmDelete?.ticketNo}</span> milik{' '}
          <span className="font-semibold text-zinc-900 dark:text-zinc-50">{confirmDelete?.customerName}</span>?
        </p>
        <div className="flex justify-end gap-2 mt-5">
          <button type="button" onClick={() => setConfirmDelete(null)} className={BTN_SECONDARY}>
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              if (!confirmDelete) return;
              void onDeleteTicket(confirmDelete.id);
              setConfirmDelete(null);
            }}
            className={BTN_DANGER}
          >
            Hapus Permanen
          </button>
        </div>
      </Modal>
    </div>
  );
}
