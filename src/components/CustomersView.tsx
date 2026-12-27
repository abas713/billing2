import React, { useMemo, useState } from 'react';
import { Plus, Search, Users, Ban, CheckCircle, Pencil, Trash2, Receipt, MapPin } from 'lucide-react';
import type { Branch, Customer, ServicePackage } from '../lib/types';
import { formatRupiah } from '../lib/format';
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
import { CustomerLocationPicker } from './CustomerLocationPicker';
import { CustomerPhotoInput } from './CustomerPhotoInput';

interface CustomersViewProps {
  customers: Customer[];
  branches: Branch[];
  packages: ServicePackage[];
  selectedBranchId: string;
  canManage: boolean;
  canIsolate: boolean;
  canCreateInvoice: boolean;
  onSaveCustomer: (payload: Omit<Customer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onToggleStatus: (customer: Customer, nextStatus: 'active' | 'isolated') => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
  onQuickInvoice: (customer: Customer) => Promise<void>;
  onLocateCustomer?: (customer: Customer) => void;
}

const DEFAULT_FORM = {
  branchId: '',
  fullName: '',
  phone: '',
  address: '',
  pppoeUser: '',
  serviceType: 'pppoe' as 'pppoe' | 'static' | 'hotspot',
  packageId: '',
  monthlyFee: 185000,
  status: 'active' as 'active' | 'isolated' | 'pending' | 'terminated',
  ipAddress: '',
  onuSerial: '',
  oltName: '',
  ponPort: '',
  billingDay: 10,
  lat: '',
  lng: '',
  photoDataUrl: '',
};

export function CustomersView({
  customers,
  branches,
  packages,
  selectedBranchId,
  canManage,
  canIsolate,
  canCreateInvoice,
  onSaveCustomer,
  onToggleStatus,
  onDeleteCustomer,
  onQuickInvoice,
  onLocateCustomer,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'isolated' | 'pending'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<{ name: string; src: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.pppoeUser.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.onuSerial.toLowerCase().includes(q)
      );
    });
  }, [customers, search, statusFilter]);

  function openCreate() {
    const defaultBranch = selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '';
    const pkg = packages.find((p) => p.branchId === defaultBranch) || packages[0];
    setEditingId(undefined);
    setForm({
      ...DEFAULT_FORM,
      branchId: defaultBranch,
      packageId: pkg?.id || '',
      monthlyFee: pkg?.priceIdr || 185000,
    });
    setModalOpen(true);
  }

  function openEdit(c: Customer) {
    setEditingId(c.id);
    setForm({
      branchId: c.branchId,
      fullName: c.fullName,
      phone: c.phone,
      address: c.address,
      pppoeUser: c.pppoeUser,
      serviceType: c.serviceType,
      packageId: c.packageId,
      monthlyFee: c.monthlyFee,
      status: c.status,
      ipAddress: c.ipAddress,
      onuSerial: c.onuSerial,
      oltName: c.oltName,
      ponPort: c.ponPort,
      billingDay: c.billingDay,
      lat: typeof c.lat === 'number' ? String(c.lat) : '',
      lng: typeof c.lng === 'number' ? String(c.lng) : '',
      photoDataUrl: c.photoDataUrl || '',
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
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
      await onSaveCustomer(
        {
          branchId: form.branchId,
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          pppoeUser: form.pppoeUser.trim(),
          serviceType: form.serviceType,
          packageId: form.packageId,
          packageName: pkg?.name || 'Paket Kustom',
          monthlyFee: Number(form.monthlyFee) || 0,
          status: form.status,
          ipAddress: form.ipAddress.trim(),
          onuSerial: form.onuSerial.trim().toUpperCase(),
          oltName: form.oltName.trim(),
          ponPort: form.ponPort.trim(),
          billingDay: Math.max(1, Math.min(28, Number(form.billingDay) || 10)),
          ...(validCoords ? { lat: parsedLat, lng: parsedLng } : {}),
          ...(editingId || form.photoDataUrl ? { photoDataUrl: form.photoDataUrl } : {}),
        },
        editingId,
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  const branchName = (id: string) => branches.find((b) => b.id === id)?.code || id;

  return (
    <div className="space-y-5">
      <PageHeading
        title="Pelanggan & PPPoE"
        description="Kelola data pelanggan internet, pemetaan akun PPPoE MikroTik, serial ONU GenieACS, dan port OLT."
        action={
          canManage && (
            <button type="button" onClick={openCreate} disabled={branches.length === 0} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Tambah Pelanggan
            </button>
          )
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg w-fit">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'active', label: 'Aktif' },
            { key: 'isolated', label: 'Terisolir' },
            { key: 'pending', label: 'Pending' },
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
            placeholder="Cari nama, PPPoE, SN ONU..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Belum ada data pelanggan"
          description="Tambahkan pelanggan baru untuk mulai mengelola koneksi PPPoE, tagihan bulanan, dan integrasi ONU."
          action={
            canManage && branches.length > 0 ? (
              <button type="button" onClick={openCreate} className={BTN_PRIMARY}>
                <Plus className="w-4 h-4" />
                Tambah Pelanggan Pertama
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Pelanggan</th>
                  <th className="text-left font-medium px-4 py-3">Cabang / Layanan</th>
                  <th className="text-left font-medium px-4 py-3">PPPoE &amp; IP</th>
                  <th className="text-left font-medium px-4 py-3">OLT / ONU SN</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-4 py-3">Tarif</th>
                  <th className="text-right font-medium px-5 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        {c.photoDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPhotoPreview({ name: c.fullName, src: c.photoDataUrl! })}
                            className="shrink-0 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-700 hover:opacity-90 cursor-pointer"
                            title="Lihat foto lokasi pelanggan"
                          >
                            <img
                              src={c.photoDataUrl}
                              alt={`Foto ${c.fullName}`}
                              className="w-9 h-9 object-cover"
                            />
                          </button>
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-900 dark:text-zinc-50 flex items-center gap-1.5">
                            <span className="truncate">{c.fullName}</span>
                            {typeof c.lat === 'number' && typeof c.lng === 'number' && (
                              <MapPin
                                className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                                aria-label="Koordinat peta tersedia"
                              />
                            )}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">{c.phone || '-'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-zinc-800 dark:text-zinc-100">{c.packageName || '-'}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {branchName(c.branchId)} · {c.serviceType.toUpperCase()}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <div className="text-zinc-800 dark:text-zinc-100">{c.pppoeUser || '-'}</div>
                      <div className="text-zinc-500 dark:text-zinc-400">{c.ipAddress || '-'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <div className="text-zinc-800 dark:text-zinc-100">{c.onuSerial || '-'}</div>
                      <div className="text-zinc-500 dark:text-zinc-400">
                        {c.oltName || '-'} {c.ponPort ? `· ${c.ponPort}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusText
                        tone={
                          c.status === 'active'
                            ? 'success'
                            : c.status === 'isolated'
                              ? 'danger'
                              : c.status === 'pending'
                                ? 'warning'
                                : 'neutral'
                        }
                        label={
                          c.status === 'active'
                            ? 'Aktif'
                            : c.status === 'isolated'
                              ? 'Terisolir'
                              : c.status === 'pending'
                                ? 'Pending'
                                : 'Nonaktif'
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
                      {formatRupiah(c.monthlyFee)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {onLocateCustomer && (
                          <button
                            type="button"
                            onClick={() => onLocateCustomer(c)}
                            title={
                              typeof c.lat === 'number' && typeof c.lng === 'number'
                                ? 'Pantau Lokasi di Peta'
                                : 'Tentukan Lokasi di Peta'
                            }
                            className={`p-1.5 rounded-md cursor-pointer ${
                              typeof c.lat === 'number' && typeof c.lng === 'number'
                                ? 'text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60'
                                : 'text-zinc-400 dark:text-zinc-500 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <MapPin className="w-4 h-4" />
                          </button>
                        )}
                        {canCreateInvoice && (
                          <button
                            type="button"
                            onClick={() => onQuickInvoice(c)}
                            title="Terbitkan Invoice"
                            className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                        )}
                        {canIsolate && c.status !== 'terminated' && (
                          <button
                            type="button"
                            onClick={() => onToggleStatus(c, c.status === 'isolated' ? 'active' : 'isolated')}
                            title={c.status === 'isolated' ? 'Aktifkan Layanan' : 'Isolir Layanan'}
                            className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-amber-700 hover:bg-amber-50 rounded-md cursor-pointer"
                          >
                            {c.status === 'isolated' ? <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Ban className="w-4 h-4" />}
                          </button>
                        )}
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              title="Edit Pelanggan"
                              className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteCustomer(c.id)}
                              title="Hapus Pelanggan"
                              className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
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

      <Modal
        open={modalOpen}
        title={editingId ? 'Ubah Data Pelanggan' : 'Tambah Pelanggan Baru'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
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
              <label className={LABEL_CLASS}>Nama Lengkap / Usaha</label>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className={INPUT_CLASS}
                placeholder="Contoh: Budi Santoso"
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Nomor WhatsApp</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={INPUT_CLASS}
                placeholder="0812xxxxxxxx"
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Jenis Layanan</label>
              <select
                value={form.serviceType}
                onChange={(e) => setForm({ ...form, serviceType: e.target.value as Customer['serviceType'] })}
                className={INPUT_CLASS}
              >
                <option value="pppoe">PPPoE</option>
                <option value="static">IP Static / Dedicated</option>
                <option value="hotspot">Hotspot Member</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Paket Layanan</label>
              <select
                value={form.packageId}
                onChange={(e) => {
                  const pkg = packages.find((p) => p.id === e.target.value);
                  setForm({ ...form, packageId: e.target.value, monthlyFee: pkg?.priceIdr ?? form.monthlyFee });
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
              <label className={LABEL_CLASS}>Tarif Bulanan (Rp)</label>
              <input
                type="number"
                min={0}
                value={form.monthlyFee}
                onChange={(e) => setForm({ ...form, monthlyFee: Number(e.target.value) })}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Username PPPoE MikroTik</label>
              <input
                type="text"
                value={form.pppoeUser}
                onChange={(e) => setForm({ ...form, pppoeUser: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
                placeholder="jkt_budi01"
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>IP Address</label>
              <input
                type="text"
                value={form.ipAddress}
                onChange={(e) => setForm({ ...form, ipAddress: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
                placeholder="10.20.1.14"
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Serial Number ONU (GenieACS)</label>
              <input
                type="text"
                value={form.onuSerial}
                onChange={(e) => setForm({ ...form, onuSerial: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
                placeholder="ZTEGC81A2B3C"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={LABEL_CLASS}>Nama OLT</label>
                <input
                  type="text"
                  value={form.oltName}
                  onChange={(e) => setForm({ ...form, oltName: e.target.value })}
                  className={INPUT_CLASS}
                  placeholder="OLT-JKT-01"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Port PON</label>
                <input
                  type="text"
                  value={form.ponPort}
                  onChange={(e) => setForm({ ...form, ponPort: e.target.value })}
                  className={`${INPUT_CLASS} font-mono`}
                  placeholder="1/1/1"
                />
              </div>
            </div>
            <div>
              <label className={LABEL_CLASS}>Tanggal Jatuh Tempo (1-28)</label>
              <input
                type="number"
                min={1}
                max={28}
                value={form.billingDay}
                onChange={(e) => setForm({ ...form, billingDay: Number(e.target.value) })}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Customer['status'] })}
                className={INPUT_CLASS}
              >
                <option value="active">Aktif</option>
                <option value="isolated">Terisolir</option>
                <option value="pending">Pending Instalasi</option>
                <option value="terminated">Berhenti</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <CustomerLocationPicker
              lat={form.lat}
              lng={form.lng}
              branchCity={branches.find((b) => b.id === form.branchId)?.city}
              onChange={(nextLat, nextLng) => setForm((f) => ({ ...f, lat: nextLat, lng: nextLng }))}
            />
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={LABEL_CLASS}>Latitude Lokasi (Opsional)</label>
                <input
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={form.lat}
                  onChange={(e) => setForm({ ...form, lat: e.target.value })}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                  placeholder="-6.188200"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Longitude Lokasi (Opsional)</label>
                <input
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={form.lng}
                  onChange={(e) => setForm({ ...form, lng: e.target.value })}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                  placeholder="106.819500"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <CustomerPhotoInput
              value={form.photoDataUrl}
              onChange={(nextUrl) => setForm((f) => ({ ...f, photoDataUrl: nextUrl }))}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Alamat Instalasi</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={INPUT_CLASS}
              placeholder="Alamat lengkap lokasi pemasangan"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Pelanggan'}
            </button>
          </div>
        </form>
      </Modal>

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
    </div>
  );
}
