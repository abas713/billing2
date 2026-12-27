import React, { useState } from 'react';
import { Plus, Package, Trash2, Pencil } from 'lucide-react';
import type { Branch, ServicePackage } from '../lib/types';
import { formatRupiah } from '../lib/format';
import { PageHeading, StatusText, Modal, EmptyState, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS } from './ui';

interface PackagesViewProps {
  packages: ServicePackage[];
  branches: Branch[];
  selectedBranchId: string;
  canManage: boolean;
  onSavePackage: (payload: Omit<ServicePackage, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onDeletePackage: (id: string) => Promise<void>;
}

export function PackagesView({
  packages,
  branches,
  selectedBranchId,
  canManage,
  onSavePackage,
  onDeletePackage,
}: PackagesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    branchId: '',
    name: '',
    serviceType: 'pppoe' as ServicePackage['serviceType'],
    downloadMbps: 20,
    uploadMbps: 10,
    priceIdr: 185000,
    mikrotikProfile: 'PROF-20M',
    validityDays: 30,
    active: true,
  });

  function openCreate() {
    setEditingId(undefined);
    setForm({
      branchId: selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '',
      name: '',
      serviceType: 'pppoe',
      downloadMbps: 20,
      uploadMbps: 10,
      priceIdr: 185000,
      mikrotikProfile: 'PROF-20M',
      validityDays: 30,
      active: true,
    });
    setModalOpen(true);
  }

  function openEdit(p: ServicePackage) {
    setEditingId(p.id);
    setForm({
      branchId: p.branchId,
      name: p.name,
      serviceType: p.serviceType,
      downloadMbps: p.downloadMbps,
      uploadMbps: p.uploadMbps,
      priceIdr: p.priceIdr,
      mikrotikProfile: p.mikrotikProfile,
      validityDays: p.validityDays,
      active: p.active,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.branchId) return;
    setSaving(true);
    try {
      await onSavePackage({ ...form, name: form.name.trim(), mikrotikProfile: form.mikrotikProfile.trim() }, editingId);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  const branchCode = (id: string) => branches.find((b) => b.id === id)?.code || id;

  return (
    <div className="space-y-5">
      <PageHeading
        title="Paket Internet"
        description="Atur kecepatan bandwidth, masa aktif, tarif, dan nama profile MikroTik untuk layanan PPPoE, Hotspot, maupun Dedicated."
        action={
          canManage && (
            <button type="button" onClick={openCreate} disabled={branches.length === 0} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Tambah Paket
            </button>
          )
        }
      />

      {packages.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Belum ada paket layanan"
          description="Buat paket internet agar dapat dipetakan ke pelanggan dan profile MikroTik di tiap kantor cabang."
        />
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Nama Paket</th>
                  <th className="text-left font-medium px-4 py-3">Cabang / Tipe</th>
                  <th className="text-left font-medium px-4 py-3">Bandwidth</th>
                  <th className="text-left font-medium px-4 py-3">Profile MikroTik</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-4 py-3">Tarif</th>
                  {canManage && <th className="text-right font-medium px-5 py-3">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {packages.map((p) => (
                  <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <td className="px-5 py-3 font-medium text-zinc-900 dark:text-zinc-50">{p.name}</td>
                    <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                      {branchCode(p.branchId)} · {p.serviceType.toUpperCase()} · {p.validityDays} hari
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-800 dark:text-zinc-100 tabular-nums">
                      {p.downloadMbps} / {p.uploadMbps} Mbps
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300">{p.mikrotikProfile}</td>
                    <td className="px-4 py-3">
                      <StatusText tone={p.active ? 'success' : 'neutral'} label={p.active ? 'Aktif' : 'Arsip'} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                      {formatRupiah(p.priceIdr)}
                    </td>
                    {canManage && (
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openEdit(p)} className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer" title="Edit Paket">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => onDeletePackage(p.id)} className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer" title="Hapus Paket">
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
      )}

      <Modal open={modalOpen} title={editingId ? 'Ubah Paket Internet' : 'Tambah Paket Internet'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Cabang</label>
              <select value={form.branchId} disabled={Boolean(editingId)} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className={INPUT_CLASS} required>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Jenis Layanan</label>
              <select value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value as ServicePackage['serviceType'] })} className={INPUT_CLASS}>
                <option value="pppoe">PPPoE</option>
                <option value="hotspot">Hotspot</option>
                <option value="dedicated">Dedicated</option>
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Nama Paket</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLASS} placeholder="Fiber Home 30 Mbps" required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={LABEL_CLASS}>Download (Mbps)</label>
              <input type="number" min={1} value={form.downloadMbps} onChange={(e) => setForm({ ...form, downloadMbps: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Upload (Mbps)</label>
              <input type="number" min={1} value={form.uploadMbps} onChange={(e) => setForm({ ...form, uploadMbps: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Masa Aktif (Hari)</label>
              <input type="number" min={1} value={form.validityDays} onChange={(e) => setForm({ ...form, validityDays: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Harga (Rp)</label>
              <input type="number" min={0} value={form.priceIdr} onChange={(e) => setForm({ ...form, priceIdr: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Profile MikroTik</label>
              <input type="text" value={form.mikrotikProfile} onChange={(e) => setForm({ ...form, mikrotikProfile: e.target.value })} className={`${INPUT_CLASS} font-mono`} required />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Paket aktif untuk pelanggan baru
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Menyimpan...' : 'Simpan Paket'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
