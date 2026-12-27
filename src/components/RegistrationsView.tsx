import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Plus,
  CheckCircle2,
  XCircle,
  MapPin,
  Eye,
  EyeOff,
  Trash2,
  MessageSquare,
  RefreshCw,
  Compass,
  ClipboardCheck,
} from 'lucide-react';
import type {
  Branch,
  CustomerRegistration,
  RegistrationSource,
  RegistrationStatus,
  ServicePackage,
} from '../lib/types';
import { formatRupiah } from '../lib/format';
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
import { CustomerLocationPicker } from './CustomerLocationPicker';
import { CustomerPhotoInput } from './CustomerPhotoInput';

export interface ApproveRegistrationInput {
  pppoeUser: string;
  ipAddress: string;
  oltName: string;
  ponPort: string;
  billingDay: number;
  initialCustomerStatus: 'active' | 'pending';
  reviewNote: string;
}

interface RegistrationsViewProps {
  registrations: CustomerRegistration[];
  branches: Branch[];
  packages: ServicePackage[];
  selectedBranchId: string;
  canManage: boolean;
  canSendWa: boolean;
  onCreateRegistration: (
    payload: Omit<
      CustomerRegistration,
      'id' | 'regCode' | 'status' | 'reviewNote' | 'reviewedBy' | 'reviewedAt' | 'convertedCustomerId' | 'createdBy' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<void>;
  onMarkSurvey: (reg: CustomerRegistration, reviewNote: string) => Promise<void>;
  onApproveRegistration: (reg: CustomerRegistration, input: ApproveRegistrationInput) => Promise<void>;
  onRejectRegistration: (reg: CustomerRegistration, reviewNote: string) => Promise<void>;
  onDeleteRegistration: (id: string) => Promise<void>;
  onSendWhatsAppUpdate: (reg: CustomerRegistration) => Promise<void>;
  onSeedSampleRegistrations: () => Promise<void>;
}

const SOURCE_LABELS: Record<RegistrationSource, string> = {
  web: 'Form Web',
  whatsapp: 'WhatsApp',
  sales: 'Sales Lapangan',
  walk_in: 'Datang ke Kantor',
};

const STATUS_META: Record<RegistrationStatus, { label: string; tone: 'warning' | 'info' | 'success' | 'danger' }> = {
  pending: { label: 'Menunggu Verifikasi', tone: 'warning' },
  survey: { label: 'Jadwal Survey', tone: 'info' },
  approved: { label: 'Disetujui', tone: 'success' },
  rejected: { label: 'Ditolak', tone: 'danger' },
};

function maskNik(nik: string): string {
  const clean = nik.trim();
  if (clean.length <= 6) return clean || '-';
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}

function suggestPppoeUsername(branchCode: string, fullName: string): string {
  const code = (branchCode || 'isp').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
  const first = (fullName || 'user')
    .toLowerCase()
    .split(/\s+/)[0]
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
  const num = Math.floor(10 + Math.random() * 89);
  return `${code}_${first || 'cust'}${num}`;
}

const DEFAULT_FORM = {
  branchId: '',
  fullName: '',
  nik: '',
  phone: '',
  email: '',
  address: '',
  serviceType: 'pppoe' as 'pppoe' | 'static' | 'hotspot',
  packageId: '',
  monthlyFee: 185000,
  source: 'web' as RegistrationSource,
  lat: '',
  lng: '',
  photoDataUrl: '',
  notes: '',
};

export function RegistrationsView({
  registrations,
  branches,
  packages,
  selectedBranchId,
  canManage,
  canSendWa,
  onCreateRegistration,
  onMarkSurvey,
  onApproveRegistration,
  onRejectRegistration,
  onDeleteRegistration,
  onSendWhatsAppUpdate,
  onSeedSampleRegistrations,
}: RegistrationsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | RegistrationStatus>('all');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(DEFAULT_FORM);

  const [reviewTarget, setReviewTarget] = useState<CustomerRegistration | null>(null);
  const [reviewAction, setReviewAction] = useState<'overview' | 'approve' | 'survey' | 'reject'>('overview');
  const [showNik, setShowNik] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [approveForm, setApproveForm] = useState<ApproveRegistrationInput>({
    pppoeUser: '',
    ipAddress: '',
    oltName: '',
    ponPort: '',
    billingDay: 10,
    initialCustomerStatus: 'pending',
    reviewNote: '',
  });
  const [photoPreview, setPhotoPreview] = useState<{ name: string; src: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRegistration | null>(null);

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const counts = useMemo(() => {
    const pending = registrations.filter((r) => r.status === 'pending').length;
    const survey = registrations.filter((r) => r.status === 'survey').length;
    const approved = registrations.filter((r) => r.status === 'approved').length;
    const rejected = registrations.filter((r) => r.status === 'rejected').length;
    return { pending, survey, approved, rejected };
  }, [registrations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.regCode.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.address.toLowerCase().includes(q)
      );
    });
  }, [registrations, statusFilter, search]);

  const openCreateModal = () => {
    const defaultBranch = selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '';
    const pkg = packages.find((p) => p.branchId === defaultBranch) || packages[0];
    setForm({
      ...DEFAULT_FORM,
      branchId: defaultBranch,
      packageId: pkg?.id || '',
      monthlyFee: pkg?.priceIdr || 185000,
    });
    setCreateOpen(true);
  };

  const openReviewModal = (reg: CustomerRegistration) => {
    const branchCode = branchMap.get(reg.branchId)?.code || 'ISP';
    setReviewTarget(reg);
    setReviewAction('overview');
    setShowNik(false);
    setReviewNote(reg.reviewNote || '');
    setApproveForm({
      pppoeUser: suggestPppoeUsername(branchCode, reg.fullName),
      ipAddress: '',
      oltName: '',
      ponPort: '',
      billingDay: 10,
      initialCustomerStatus: 'pending',
      reviewNote: 'Data & lokasi terverifikasi. Siap instalasi.',
    });
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.branchId) return;
    setSaving(true);
    try {
      const pkg = packages.find((p) => p.id === form.packageId);
      const parsedLat = form.lat.trim() !== '' ? Number(form.lat) : undefined;
      const parsedLng = form.lng.trim() !== '' ? Number(form.lng) : undefined;
      const validCoords =
        typeof parsedLat === 'number' &&
        typeof parsedLng === 'number' &&
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180;

      await onCreateRegistration({
        branchId: form.branchId,
        fullName: form.fullName.trim(),
        nik: form.nik.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        serviceType: form.serviceType,
        packageId: form.packageId,
        packageName: pkg?.name || 'Paket Kustom',
        monthlyFee: Number(form.monthlyFee) || 0,
        source: form.source,
        ...(validCoords ? { lat: parsedLat, lng: parsedLng } : {}),
        ...(form.photoDataUrl ? { photoDataUrl: form.photoDataUrl } : {}),
        notes: form.notes.trim(),
      });
      setCreateOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSaving(true);
    try {
      await onApproveRegistration(reviewTarget, approveForm);
      setReviewTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSaving(true);
    try {
      await onMarkSurvey(reviewTarget, reviewNote.trim() || 'Dijadwalkan survey titik ODP dan jalur kabel.');
      setReviewTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || !reviewNote.trim()) return;
    setSaving(true);
    try {
      await onRejectRegistration(reviewTarget, reviewNote.trim());
      setReviewTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Registrasi Pelanggan"
        description="Verifikasi pendaftaran calon pelanggan baru, jadwalkan survey lokasi, lalu setujui untuk otomatis membuat data pelanggan & akun PPPoE."
        action={
          canManage && (
            <button type="button" onClick={openCreateModal} disabled={branches.length === 0} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Input Pendaftaran
            </button>
          )
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Menunggu Verifikasi</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {counts.pending}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Jadwal Survey</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
            {counts.survey}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Disetujui</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {counts.approved}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Ditolak</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
            {counts.rejected}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg w-fit">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'pending', label: 'Menunggu' },
            { key: 'survey', label: 'Survey' },
            { key: 'approved', label: 'Disetujui' },
            { key: 'rejected', label: 'Ditolak' },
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

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, kode, WhatsApp..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="Belum ada pendaftaran pelanggan"
          description="Catat pendaftaran calon pelanggan dari form web, WhatsApp, sales lapangan, atau kantor cabang untuk diverifikasi sebelum pemasangan."
          action={
            canManage && branches.length > 0 ? (
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  disabled={seeding}
                  onClick={async () => {
                    setSeeding(true);
                    try {
                      await onSeedSampleRegistrations();
                    } finally {
                      setSeeding(false);
                    }
                  }}
                  className={BTN_SECONDARY}
                >
                  <RefreshCw className={`w-4 h-4 ${seeding ? 'animate-spin' : ''}`} />
                  {seeding ? 'Memuat...' : 'Muat Contoh Pendaftaran'}
                </button>
                <button type="button" onClick={openCreateModal} className={BTN_PRIMARY}>
                  <Plus className="w-4 h-4" />
                  Input Pendaftaran Baru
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
                  <th className="text-left font-medium px-5 py-3">Kode &amp; Calon Pelanggan</th>
                  <th className="text-left font-medium px-4 py-3">Kontak &amp; Sumber</th>
                  <th className="text-left font-medium px-4 py-3">Paket Diminati</th>
                  <th className="text-left font-medium px-4 py-3">Cabang &amp; Lokasi</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-5 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filtered.map((r) => {
                  const meta = STATUS_META[r.status];
                  const br = branchMap.get(r.branchId);
                  return (
                    <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          {r.photoDataUrl && (
                            <button
                              type="button"
                              onClick={() => setPhotoPreview({ name: r.fullName, src: r.photoDataUrl! })}
                              className="shrink-0 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                              title="Lihat foto lokasi"
                            >
                              <img src={r.photoDataUrl} alt={`Foto ${r.fullName}`} className="w-9 h-9 object-cover" />
                            </button>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-50 truncate">{r.fullName}</div>
                            <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400">{r.regCode}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs text-zinc-800 dark:text-zinc-100">{r.phone || '-'}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">{SOURCE_LABELS[r.source]}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-zinc-800 dark:text-zinc-100">{r.packageName || '-'}</div>
                        <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {formatRupiah(r.monthlyFee)} · {r.serviceType.toUpperCase()}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-zinc-800 dark:text-zinc-100">{br?.code || r.branchId}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 max-w-[200px]">
                          {typeof r.lat === 'number' && typeof r.lng === 'number' && (
                            <MapPin className="w-3 h-3 text-teal-700 dark:text-teal-400 shrink-0" />
                          )}
                          <span className="truncate">{r.address || '-'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusText tone={meta.tone} label={meta.label} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openReviewModal(r)}
                            className={BTN_SECONDARY}
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            {r.status === 'pending' || r.status === 'survey' ? 'Verifikasi' : 'Detail'}
                          </button>
                          {canSendWa && r.phone && (
                            <button
                              type="button"
                              onClick={() => void onSendWhatsAppUpdate(r)}
                              title="Kirim status via WhatsApp"
                              className="p-2 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-lg cursor-pointer"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && r.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              title="Hapus pendaftaran"
                              className="p-2 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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

      {/* Modal: Input Pendaftaran Baru */}
      <Modal
        open={createOpen}
        title="Input Pendaftaran Pelanggan Baru"
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSubmitCreate} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kantor Cabang</label>
              <select
                required
                value={form.branchId}
                onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))}
                className={INPUT_CLASS}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Sumber Pendaftaran</label>
              <select
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value as RegistrationSource }))}
                className={INPUT_CLASS}
              >
                <option value="web">Form Web</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="sales">Sales Lapangan</option>
                <option value="walk_in">Datang ke Kantor</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Nama Lengkap / Usaha</label>
              <input
                required
                minLength={2}
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Contoh: Siti Rahmawati"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>NIK / Nomor Identitas (Opsional)</label>
              <input
                value={form.nik}
                maxLength={32}
                onChange={(e) => setForm((f) => ({ ...f, nik: e.target.value }))}
                placeholder="3201xxxxxxxxxxxx"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Nomor WhatsApp</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="0812xxxxxxxx"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Email (Opsional)</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="pelanggan@email.com"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Paket Layanan Diminati</label>
              <select
                value={form.packageId}
                onChange={(e) => {
                  const pkg = packages.find((p) => p.id === e.target.value);
                  setForm((f) => ({ ...f, packageId: e.target.value, monthlyFee: pkg?.priceIdr ?? f.monthlyFee }));
                }}
                className={INPUT_CLASS}
              >
                <option value="">-- Pilih Paket --</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatRupiah(p.priceIdr)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Jenis Layanan</label>
              <select
                value={form.serviceType}
                onChange={(e) =>
                  setForm((f) => ({ ...f, serviceType: e.target.value as 'pppoe' | 'static' | 'hotspot' }))
                }
                className={INPUT_CLASS}
              >
                <option value="pppoe">PPPoE</option>
                <option value="static">IP Static / Dedicated</option>
                <option value="hotspot">Hotspot Member</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <CustomerLocationPicker
              lat={form.lat}
              lng={form.lng}
              branchCity={branchMap.get(form.branchId)?.city}
              onChange={(nextLat, nextLng) => setForm((f) => ({ ...f, lat: nextLat, lng: nextLng }))}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={LABEL_CLASS}>Latitude (Opsional)</label>
                <input
                  type="number"
                  step="any"
                  value={form.lat}
                  onChange={(e) => setForm((f) => ({ ...f, lat: e.target.value }))}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                  placeholder="-6.188200"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Longitude (Opsional)</label>
                <input
                  type="number"
                  step="any"
                  value={form.lng}
                  onChange={(e) => setForm((f) => ({ ...f, lng: e.target.value }))}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                  placeholder="106.819500"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <CustomerPhotoInput
              value={form.photoDataUrl}
              onChange={(url) => setForm((f) => ({ ...f, photoDataUrl: url }))}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Alamat Pemasangan</label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Jl. Merdeka No. 12 RT 03/04..."
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Catatan Pendaftar / Sales</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Contoh: Jarak tiang ODP sekitar 45 meter."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setCreateOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : 'Simpan Pendaftaran'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Detail & Verifikasi Pendaftaran */}
      <Modal
        open={Boolean(reviewTarget)}
        title={reviewTarget ? `Verifikasi — ${reviewTarget.regCode}` : ''}
        onClose={() => setReviewTarget(null)}
        maxWidth="max-w-2xl"
      >
        {reviewTarget && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50">
                  {reviewTarget.fullName}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {branchMap.get(reviewTarget.branchId)?.name || reviewTarget.branchId} · {SOURCE_LABELS[reviewTarget.source]}
                </p>
              </div>
              <StatusText tone={STATUS_META[reviewTarget.status].tone} label={STATUS_META[reviewTarget.status].label} />
            </div>

            {/* Info Grid */}
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-zinc-500 dark:text-zinc-400 block">Nomor WhatsApp</span>
                <span className="font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">{reviewTarget.phone || '-'}</span>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400 block">NIK / Identitas</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {showNik ? reviewTarget.nik || '-' : maskNik(reviewTarget.nik)}
                  </span>
                  {reviewTarget.nik && (
                    <button
                      type="button"
                      onClick={() => setShowNik((v) => !v)}
                      className="text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                      aria-label={showNik ? 'Sembunyikan NIK' : 'Tampilkan NIK'}
                    >
                      {showNik ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400 block">Paket Diminati</span>
                <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {reviewTarget.packageName} ({formatRupiah(reviewTarget.monthlyFee)})
                </span>
              </div>
              <div>
                <span className="text-zinc-500 dark:text-zinc-400 block">Koordinat GPS</span>
                <span className="font-mono text-sm text-zinc-900 dark:text-zinc-100">
                  {typeof reviewTarget.lat === 'number' && typeof reviewTarget.lng === 'number'
                    ? `${reviewTarget.lat.toFixed(6)}, ${reviewTarget.lng.toFixed(6)}`
                    : 'Belum ditandai'}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-zinc-500 dark:text-zinc-400 block">Alamat Pemasangan</span>
                <span className="text-sm text-zinc-800 dark:text-zinc-200">{reviewTarget.address || '-'}</span>
              </div>
              {reviewTarget.notes && (
                <div className="sm:col-span-2">
                  <span className="text-zinc-500 dark:text-zinc-400 block">Catatan Pendaftar</span>
                  <span className="text-sm text-zinc-700 dark:text-zinc-300">{reviewTarget.notes}</span>
                </div>
              )}
              {reviewTarget.reviewNote && (
                <div className="sm:col-span-2 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700">
                  <span className="text-zinc-500 dark:text-zinc-400 block mb-0.5">
                    Catatan Verifikasi {reviewTarget.reviewedAt ? `(${reviewTarget.reviewedAt})` : ''}
                  </span>
                  <span className="text-sm text-zinc-800 dark:text-zinc-100">{reviewTarget.reviewNote}</span>
                </div>
              )}
            </div>

            {reviewTarget.photoDataUrl && (
              <div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 block mb-1.5">Foto Lokasi / Rumah</span>
                <button
                  type="button"
                  onClick={() => setPhotoPreview({ name: reviewTarget.fullName, src: reviewTarget.photoDataUrl! })}
                  className="block rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 hover:opacity-95 cursor-pointer"
                >
                  <img
                    src={reviewTarget.photoDataUrl}
                    alt={`Foto lokasi ${reviewTarget.fullName}`}
                    className="max-h-48 object-cover"
                  />
                </button>
              </div>
            )}

            {/* Action Panel */}
            {canManage && (reviewTarget.status === 'pending' || reviewTarget.status === 'survey') && (
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
                {reviewAction === 'overview' && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewNote('');
                        setReviewAction('reject');
                      }}
                      className={BTN_DANGER}
                    >
                      <XCircle className="w-4 h-4" />
                      Tolak
                    </button>
                    {reviewTarget.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewNote(reviewTarget.reviewNote || '');
                          setReviewAction('survey');
                        }}
                        className={BTN_SECONDARY}
                      >
                        <Compass className="w-4 h-4" />
                        Jadwalkan Survey
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReviewAction('approve')}
                      className={BTN_PRIMARY}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Setujui &amp; Buat Pelanggan
                    </button>
                  </div>
                )}

                {reviewAction === 'approve' && (
                  <form onSubmit={handleConfirmApprove} className="space-y-4">
                    <div className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                      Setujui pendaftaran &amp; buat akun pelanggan otomatis
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className={LABEL_CLASS}>Username PPPoE Awal</label>
                        <input
                          required
                          value={approveForm.pppoeUser}
                          onChange={(e) => setApproveForm((f) => ({ ...f, pppoeUser: e.target.value }))}
                          className={`${INPUT_CLASS} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Status Awal Pelanggan</label>
                        <select
                          value={approveForm.initialCustomerStatus}
                          onChange={(e) =>
                            setApproveForm((f) => ({
                              ...f,
                              initialCustomerStatus: e.target.value as 'active' | 'pending',
                            }))
                          }
                          className={INPUT_CLASS}
                        >
                          <option value="pending">Pending Instalasi</option>
                          <option value="active">Langsung Aktif</option>
                        </select>
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>IP Address (Opsional)</label>
                        <input
                          value={approveForm.ipAddress}
                          onChange={(e) => setApproveForm((f) => ({ ...f, ipAddress: e.target.value }))}
                          placeholder="10.20.1.50"
                          className={`${INPUT_CLASS} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Tanggal Jatuh Tempo (1–28)</label>
                        <input
                          type="number"
                          min={1}
                          max={28}
                          value={approveForm.billingDay}
                          onChange={(e) =>
                            setApproveForm((f) => ({ ...f, billingDay: Number(e.target.value) || 10 }))
                          }
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Nama OLT (Opsional)</label>
                        <input
                          value={approveForm.oltName}
                          onChange={(e) => setApproveForm((f) => ({ ...f, oltName: e.target.value }))}
                          placeholder="OLT-JKT-01"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>Port PON (Opsional)</label>
                        <input
                          value={approveForm.ponPort}
                          onChange={(e) => setApproveForm((f) => ({ ...f, ponPort: e.target.value }))}
                          placeholder="1/1/2"
                          className={`${INPUT_CLASS} font-mono`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Catatan Verifikasi</label>
                      <input
                        value={approveForm.reviewNote}
                        onChange={(e) => setApproveForm((f) => ({ ...f, reviewNote: e.target.value }))}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setReviewAction('overview')} className={BTN_SECONDARY}>
                        Kembali
                      </button>
                      <button type="submit" disabled={saving} className={BTN_PRIMARY}>
                        {saving ? 'Memproses...' : 'Konfirmasi Setujui'}
                      </button>
                    </div>
                  </form>
                )}

                {reviewAction === 'survey' && (
                  <form onSubmit={handleConfirmSurvey} className="space-y-3">
                    <label className={LABEL_CLASS}>Catatan Jadwal Survey / Teknisi</label>
                    <textarea
                      required
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Contoh: Jadwal survey Sabtu pukul 10.00 WIB oleh Teknisi Andi."
                      className={INPUT_CLASS}
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setReviewAction('overview')} className={BTN_SECONDARY}>
                        Kembali
                      </button>
                      <button type="submit" disabled={saving} className={BTN_PRIMARY}>
                        {saving ? 'Menyimpan...' : 'Simpan Jadwal Survey'}
                      </button>
                    </div>
                  </form>
                )}

                {reviewAction === 'reject' && (
                  <form onSubmit={handleConfirmReject} className="space-y-3">
                    <label className={LABEL_CLASS}>Alasan Penolakan (Wajib)</label>
                    <textarea
                      required
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Contoh: Area belum tercakup jaringan ODP / port penuh."
                      className={INPUT_CLASS}
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setReviewAction('overview')} className={BTN_SECONDARY}>
                        Kembali
                      </button>
                      <button type="submit" disabled={saving} className={BTN_DANGER}>
                        {saving ? 'Menyimpan...' : 'Konfirmasi Tolak'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Lightbox Photo Preview */}
      <Modal
        open={Boolean(photoPreview)}
        title={photoPreview ? `Foto Lokasi — ${photoPreview.name}` : ''}
        onClose={() => setPhotoPreview(null)}
        maxWidth="max-w-lg"
      >
        {photoPreview && (
          <img
            src={photoPreview.src}
            alt={`Foto lokasi ${photoPreview.name}`}
            className="w-full rounded-xl object-contain max-h-[70vh] border border-zinc-200 dark:border-zinc-800"
          />
        )}
      </Modal>

      {/* Delete Confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Hapus Pendaftaran"
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Hapus data pendaftaran <strong className="text-zinc-900 dark:text-zinc-50">{deleteTarget.fullName}</strong> ({deleteTarget.regCode})?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className={BTN_SECONDARY}>
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  await onDeleteRegistration(id);
                }}
                className={BTN_DANGER}
              >
                Hapus
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
