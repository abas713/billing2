import React, { useState } from 'react';
import { Plus, Radio, Trash2, Wifi, Pencil } from 'lucide-react';
import type { Branch, GenieAcsDevice } from '../lib/types';
import { formatDbm } from '../lib/format';
import { PageHeading, StatusText, Modal, EmptyState, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS } from './ui';

interface GenieAcsViewProps {
  devices: GenieAcsDevice[];
  branches: Branch[];
  selectedBranchId: string;
  canProvision: boolean;
  onSaveDevice: (payload: Omit<GenieAcsDevice, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onDeleteDevice: (id: string) => Promise<void>;
}

export function GenieAcsView({
  devices,
  branches,
  selectedBranchId,
  canProvision,
  onSaveDevice,
  onDeleteDevice,
}: GenieAcsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [ssidTarget, setSsidTarget] = useState<GenieAcsDevice | null>(null);
  const [newSsid, setNewSsid] = useState('');
  const [editingId, setEditingId] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    branchId: '',
    serialNumber: '',
    manufacturer: 'ZTE',
    model: 'F670L',
    pppoeUser: '',
    customerName: '',
    firmware: 'V9.0.10',
    rxPowerDbm: -20.5,
    txPowerDbm: 2.1,
    temperatureC: 42,
    ssid: '',
    status: 'online' as GenieAcsDevice['status'],
  });

  function openCreate() {
    setEditingId(undefined);
    setForm({
      branchId: selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '',
      serialNumber: '',
      manufacturer: 'ZTE',
      model: 'F670L',
      pppoeUser: '',
      customerName: '',
      firmware: 'V9.0.10',
      rxPowerDbm: -20.5,
      txPowerDbm: 2.1,
      temperatureC: 42,
      ssid: '',
      status: 'online',
    });
    setModalOpen(true);
  }

  function openEdit(d: GenieAcsDevice) {
    setEditingId(d.id);
    setForm({
      branchId: d.branchId,
      serialNumber: d.serialNumber,
      manufacturer: d.manufacturer,
      model: d.model,
      pppoeUser: d.pppoeUser,
      customerName: d.customerName,
      firmware: d.firmware,
      rxPowerDbm: d.rxPowerDbm,
      txPowerDbm: d.txPowerDbm,
      temperatureC: d.temperatureC,
      ssid: d.ssid,
      status: d.status,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.serialNumber.trim() || !form.branchId) return;
    setSaving(true);
    try {
      await onSaveDevice({ ...form, serialNumber: form.serialNumber.trim().toUpperCase() }, editingId);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSsid(e: React.FormEvent) {
    e.preventDefault();
    if (!ssidTarget || !newSsid.trim()) return;
    setSaving(true);
    try {
      await onSaveDevice({ ...ssidTarget, ssid: newSsid.trim() }, ssidTarget.id);
      setSsidTarget(null);
    } finally {
      setSaving(false);
    }
  }

  const branchCode = (id: string) => branches.find((b) => b.id === id)?.code || id;

  return (
    <div className="space-y-5">
      <PageHeading
        title="GenieACS (TR-069)"
        description="Inventaris perangkat ONT/ONU pelanggan, pemantauan redaman optik Rx/Tx, suhu modul, serta provisioning SSID Wi-Fi jarak jauh."
        action={
          canProvision && (
            <button type="button" onClick={openCreate} disabled={branches.length === 0} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Tambah ONT
            </button>
          )
        }
      />

      {devices.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="Belum ada perangkat GenieACS"
          description="Daftarkan serial number ONT pelanggan untuk memantau redaman optik dan mengatur SSID Wi-Fi."
        />
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Serial / Vendor</th>
                  <th className="text-left font-medium px-4 py-3">Pelanggan / PPPoE</th>
                  <th className="text-left font-medium px-4 py-3">SSID Wi-Fi</th>
                  <th className="text-right font-medium px-4 py-3">Rx Power</th>
                  <th className="text-right font-medium px-4 py-3">Tx / Suhu</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  {canProvision && <th className="text-right font-medium px-5 py-3">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {devices.map((d) => {
                  const rxWeak = d.rxPowerDbm < -25;
                  return (
                    <tr key={d.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <td className="px-5 py-3">
                        <div className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-50">{d.serialNumber}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          {branchCode(d.branchId)} · {d.manufacturer} {d.model}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-zinc-900 dark:text-zinc-50 font-medium">{d.customerName || '-'}</div>
                        <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{d.pppoeUser || '-'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-800 dark:text-zinc-100">{d.ssid || '-'}</td>
                      <td className={`px-4 py-3 text-right font-mono tabular-nums font-medium ${rxWeak ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {formatDbm(d.rxPowerDbm)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                        {formatDbm(d.txPowerDbm)} · {d.temperatureC}°C
                      </td>
                      <td className="px-4 py-3">
                        <StatusText
                          tone={d.status === 'online' ? 'success' : d.status === 'los' ? 'danger' : 'warning'}
                          label={d.status === 'online' ? 'Online' : d.status === 'los' ? 'LOS Redaman' : 'Offline'}
                        />
                      </td>
                      {canProvision && (
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSsidTarget(d);
                                setNewSsid(d.ssid);
                              }}
                              className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                              title="Ubah SSID Wi-Fi"
                            >
                              <Wifi className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => openEdit(d)} className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer" title="Edit ONT">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => onDeleteDevice(d.id)} className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer" title="Hapus ONT">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title={editingId ? 'Ubah Perangkat ONT' : 'Daftarkan Perangkat ONT'} onClose={() => setModalOpen(false)}>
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
              <label className={LABEL_CLASS}>Serial Number</label>
              <input type="text" value={form.serialNumber} disabled={Boolean(editingId)} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} className={`${INPUT_CLASS} font-mono`} placeholder="ZTEGC81A2B3C" required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Vendor</label>
              <input type="text" value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Model</label>
              <input type="text" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Nama Pelanggan</label>
              <input type="text" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>PPPoE User</label>
              <input type="text" value={form.pppoeUser} onChange={(e) => setForm({ ...form, pppoeUser: e.target.value })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>SSID Wi-Fi</label>
              <input type="text" value={form.ssid} onChange={(e) => setForm({ ...form, ssid: e.target.value })} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Firmware</label>
              <input type="text" value={form.firmware} onChange={(e) => setForm({ ...form, firmware: e.target.value })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Rx Power (dBm)</label>
              <input type="number" step="0.1" value={form.rxPowerDbm} onChange={(e) => setForm({ ...form, rxPowerDbm: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Tx Power (dBm)</label>
              <input type="number" step="0.1" value={form.txPowerDbm} onChange={(e) => setForm({ ...form, txPowerDbm: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Suhu (°C)</label>
              <input type="number" value={form.temperatureC} onChange={(e) => setForm({ ...form, temperatureC: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as GenieAcsDevice['status'] })} className={INPUT_CLASS}>
                <option value="online">Online</option>
                <option value="los">LOS Redaman</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Menyimpan...' : 'Simpan ONT'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(ssidTarget)} title="Provisioning SSID Wi-Fi (TR-069)" onClose={() => setSsidTarget(null)}>
        {ssidTarget && (
          <form onSubmit={handleSaveSsid} className="space-y-4">
            <div className="text-xs text-zinc-600 dark:text-zinc-400">
              Perangkat <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-50">{ssidTarget.serialNumber}</span> ({ssidTarget.customerName || '-'})
            </div>
            <div>
              <label className={LABEL_CLASS}>Nama SSID Baru</label>
              <input type="text" value={newSsid} onChange={(e) => setNewSsid(e.target.value)} className={INPUT_CLASS} required />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button type="button" onClick={() => setSsidTarget(null)} className={BTN_SECONDARY}>Batal</button>
              <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Mengirim...' : 'Simpan SSID'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
