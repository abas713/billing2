import React, { useState } from 'react';
import { Plus, Building2, Trash2, Pencil } from 'lucide-react';
import type { Branch } from '../lib/types';
import { PageHeading, StatusText, Modal, EmptyState, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS } from './ui';

interface BranchesViewProps {
  branches: Branch[];
  canManage: boolean;
  onSaveBranch: (payload: Omit<Branch, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onDeleteBranch: (id: string) => Promise<void>;
}

export function BranchesView({ branches, canManage, onSaveBranch, onDeleteBranch }: BranchesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    city: '',
    address: '',
    phone: '',
    managerName: '',
    status: 'active' as Branch['status'],
  });

  function openCreate() {
    setEditingId(undefined);
    setForm({ code: '', name: '', city: '', address: '', phone: '', managerName: '', status: 'active' });
    setModalOpen(true);
  }

  function openEdit(b: Branch) {
    setEditingId(b.id);
    setForm({
      code: b.code,
      name: b.name,
      city: b.city,
      address: b.address,
      phone: b.phone,
      managerName: b.managerName,
      status: b.status,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) return;
    setSaving(true);
    try {
      await onSaveBranch(
        {
          ...form,
          code: form.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
          name: form.name.trim(),
          city: form.city.trim(),
        },
        editingId,
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="Kantor Cabang"
        description="Kelola multi-cabang ISP. Seluruh pelanggan, tagihan, MikroTik, OLT, dan akses operator terisolasi berdasarkan cabang."
        action={
          canManage && (
            <button type="button" onClick={openCreate} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Tambah Cabang
            </button>
          )
        }
      />

      {branches.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Belum ada kantor cabang"
          description="Buat kantor cabang pertama sebelum menambahkan pelanggan, paket layanan, atau perangkat jaringan."
        />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {branches.map((b) => (
            <div key={b.id} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{b.code} · {b.city}</div>
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5">{b.name}</h3>
                  </div>
                  <StatusText tone={b.status === 'active' ? 'success' : 'neutral'} label={b.status === 'active' ? 'Aktif' : 'Nonaktif'} />
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-3 leading-relaxed">{b.address || 'Alamat belum diisi'}</p>
                <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/70 text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                  <div>Kepala Cabang: <span className="font-medium text-zinc-900 dark:text-zinc-50">{b.managerName || '-'}</span></div>
                  <div>Telepon: <span className="font-mono text-zinc-900 dark:text-zinc-50">{b.phone || '-'}</span></div>
                </div>
              </div>
              {canManage && (
                <div className="flex justify-end gap-1 pt-2 border-t border-zinc-100 dark:border-zinc-800/70">
                  <button type="button" onClick={() => openEdit(b)} className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer" title="Edit Cabang">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => onDeleteBranch(b.id)} className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer" title="Hapus Cabang">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title={editingId ? 'Ubah Kantor Cabang' : 'Tambah Kantor Cabang'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kode Cabang (misal JKT-01)</label>
              <input type="text" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className={`${INPUT_CLASS} font-mono uppercase`} required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Kota / Wilayah</label>
              <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className={INPUT_CLASS} required />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Nama Cabang</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLASS} placeholder="Cabang Jakarta Selatan" required />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kepala Cabang</label>
              <input type="text" value={form.managerName} onChange={(e) => setForm({ ...form, managerName: e.target.value })} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Telepon / WA Cabang</label>
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={`${INPUT_CLASS} font-mono`} />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Alamat</label>
            <textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={INPUT_CLASS} />
          </div>
          <div>
            <label className={LABEL_CLASS}>Status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Branch['status'] })} className={INPUT_CLASS}>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Menyimpan...' : 'Simpan Cabang'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
