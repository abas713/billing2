import React, { useState } from 'react';
import { Plus, Server, Trash2, Pencil } from 'lucide-react';
import type { Branch, OltDevice } from '../lib/types';
import { formatDbm } from '../lib/format';
import { PageHeading, StatusText, Modal, EmptyState, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS } from './ui';

interface OltViewProps {
  olts: OltDevice[];
  branches: Branch[];
  selectedBranchId: string;
  canManage: boolean;
  onSaveOlt: (payload: Omit<OltDevice, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onDeleteOlt: (id: string) => Promise<void>;
}

export function OltView({ olts, branches, selectedBranchId, canManage, onSaveOlt, onDeleteOlt }: OltViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    branchId: '',
    name: '',
    vendor: 'ZTE' as OltDevice['vendor'],
    model: 'C320',
    mgmtIp: '10.90.1.10',
    totalPonPorts: 16,
    activeOnus: 0,
    offlineOnus: 0,
    rxAvgDbm: -21.0,
    status: 'online' as OltDevice['status'],
  });

  function openCreate() {
    setEditingId(undefined);
    setForm({
      branchId: selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '',
      name: '',
      vendor: 'ZTE',
      model: 'C320',
      mgmtIp: '10.90.1.10',
      totalPonPorts: 16,
      activeOnus: 0,
      offlineOnus: 0,
      rxAvgDbm: -21.0,
      status: 'online',
    });
    setModalOpen(true);
  }

  function openEdit(o: OltDevice) {
    setEditingId(o.id);
    setForm({
      branchId: o.branchId,
      name: o.name,
      vendor: o.vendor,
      model: o.model,
      mgmtIp: o.mgmtIp,
      totalPonPorts: o.totalPonPorts,
      activeOnus: o.activeOnus,
      offlineOnus: o.offlineOnus,
      rxAvgDbm: o.rxAvgDbm,
      status: o.status,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.branchId) return;
    setSaving(true);
    try {
      await onSaveOlt({ ...form, name: form.name.trim(), mgmtIp: form.mgmtIp.trim() }, editingId);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  const branchCode = (id: string) => branches.find((b) => b.id === id)?.code || id;

  return (
    <div className="space-y-5">
      <PageHeading
        title="OLT & Port PON"
        description="Pantau chassis OLT GPON/EPON (ZTE, Huawei, HSGQ, FiberHome, VSOL), kapasitas port PON, serta rasio ONU online dan offline."
        action={
          canManage && (
            <button type="button" onClick={openCreate} disabled={branches.length === 0} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Tambah OLT
            </button>
          )
        }
      />

      {olts.length === 0 ? (
        <EmptyState
          icon={Server}
          title="Belum ada perangkat OLT"
          description="Tambahkan perangkat OLT tiap kantor cabang untuk mendokumentasikan kapasitas PON dan monitoring optik."
        />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {olts.map((o) => {
            const total = o.activeOnus + o.offlineOnus;
            const ratio = total > 0 ? Math.round((o.activeOnus / total) * 100) : 0;
            return (
              <div key={o.id} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {branchCode(o.branchId)} · {o.vendor} {o.model}
                      </div>
                      <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5">{o.name}</h3>
                    </div>
                    <StatusText
                      tone={o.status === 'online' ? 'success' : o.status === 'warning' ? 'warning' : 'danger'}
                      label={o.status === 'online' ? 'Online' : o.status === 'warning' ? 'Peringatan' : 'Offline'}
                    />
                  </div>

                  <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800/70 grid grid-cols-2 gap-y-3 text-xs">
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">IP Manajemen</div>
                      <div className="font-mono text-zinc-900 dark:text-zinc-50 mt-0.5">{o.mgmtIp}</div>
                    </div>
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">Port PON</div>
                      <div className="font-mono text-zinc-900 dark:text-zinc-50 mt-0.5 tabular-nums">{o.totalPonPorts} port</div>
                    </div>
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">ONU Aktif / Offline</div>
                      <div className="font-mono text-zinc-900 dark:text-zinc-50 mt-0.5 tabular-nums">
                        {o.activeOnus} / {o.offlineOnus}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">Rata-rata Rx</div>
                      <div className="font-mono text-zinc-900 dark:text-zinc-50 mt-0.5 tabular-nums">{formatDbm(o.rxAvgDbm)}</div>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                      <span>Ketersediaan ONU</span>
                      <span className="font-mono tabular-nums text-zinc-800 dark:text-zinc-100">{ratio}%</span>
                    </div>
                    <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div className="h-full bg-teal-700 dark:bg-teal-600 rounded-full" style={{ width: `${ratio}%` }} />
                    </div>
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center justify-end gap-1 pt-3 border-t border-zinc-100 dark:border-zinc-800/70">
                    <button type="button" onClick={() => openEdit(o)} className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer" title="Edit OLT">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => onDeleteOlt(o.id)} className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer" title="Hapus OLT">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title={editingId ? 'Ubah Perangkat OLT' : 'Tambah Perangkat OLT'} onClose={() => setModalOpen(false)}>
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
              <label className={LABEL_CLASS}>Nama OLT</label>
              <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLASS} placeholder="OLT-JKT-CORE-01" required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Vendor</label>
              <select value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value as OltDevice['vendor'] })} className={INPUT_CLASS}>
                <option value="ZTE">ZTE</option>
                <option value="Huawei">Huawei</option>
                <option value="HSGQ">HSGQ</option>
                <option value="FiberHome">FiberHome</option>
                <option value="VSOL">VSOL</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Model</label>
              <input type="text" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>IP Manajemen</label>
              <input type="text" value={form.mgmtIp} onChange={(e) => setForm({ ...form, mgmtIp: e.target.value })} className={`${INPUT_CLASS} font-mono`} required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Jumlah Port PON</label>
              <input type="number" min={1} max={128} value={form.totalPonPorts} onChange={(e) => setForm({ ...form, totalPonPorts: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>ONU Online</label>
              <input type="number" min={0} value={form.activeOnus} onChange={(e) => setForm({ ...form, activeOnus: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>ONU Offline</label>
              <input type="number" min={0} value={form.offlineOnus} onChange={(e) => setForm({ ...form, offlineOnus: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Rata-rata Rx (dBm)</label>
              <input type="number" step="0.1" value={form.rxAvgDbm} onChange={(e) => setForm({ ...form, rxAvgDbm: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as OltDevice['status'] })} className={INPUT_CLASS}>
                <option value="online">Online</option>
                <option value="warning">Peringatan</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Menyimpan...' : 'Simpan OLT'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
