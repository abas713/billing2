import React, { useMemo, useState } from 'react';
import { Plus, Ticket, Download, Printer, FileCode, Trash2 } from 'lucide-react';
import type { Branch, HotspotBatch, MikrotikRouter } from '../lib/types';
import {
  formatRupiah,
  generateBatchVouchers,
  buildMikrotikHotspotScript,
  downloadTextFile,
} from '../lib/format';
import { PageHeading, Modal, EmptyState, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS } from './ui';

interface HotspotViewProps {
  batches: HotspotBatch[];
  branches: Branch[];
  routers: MikrotikRouter[];
  selectedBranchId: string;
  canGenerate: boolean;
  onCreateBatch: (payload: Omit<HotspotBatch, 'id' | 'createdBy' | 'createdAt'>) => Promise<void>;
  onDeleteBatch: (id: string) => Promise<void>;
}

export function HotspotView({
  batches,
  branches,
  routers,
  selectedBranchId,
  canGenerate,
  onCreateBatch,
  onDeleteBatch,
}: HotspotViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [previewBatch, setPreviewBatch] = useState<HotspotBatch | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    branchId: '',
    routerName: '',
    profileName: 'HS-24H-5M',
    prefix: 'NS',
    mode: 'up_equal' as HotspotBatch['mode'],
    durationLabel: '24 Jam',
    priceIdr: 5000,
    quantity: 20,
  });

  const previewVouchers = useMemo(() => {
    if (!previewBatch) return [];
    return generateBatchVouchers({
      seed: previewBatch.seed,
      prefix: previewBatch.prefix,
      quantity: previewBatch.quantity,
      mode: previewBatch.mode,
    });
  }, [previewBatch]);

  function openCreate() {
    const brId = selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '';
    const r = routers.find((item) => item.branchId === brId) || routers[0];
    setForm({
      branchId: brId,
      routerName: r?.name || 'RB-Hotspot-01',
      profileName: 'HS-24H-5M',
      prefix: 'NS',
      mode: 'up_equal',
      durationLabel: '24 Jam',
      priceIdr: 5000,
      quantity: 20,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.branchId) return;
    setSaving(true);
    try {
      const code = `${(form.prefix || 'HS').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}-${Date.now().toString(36).slice(-5).toUpperCase()}`;
      const seed = `${code}-${Math.random().toString(36).slice(2, 10)}`;
      await onCreateBatch({
        branchId: form.branchId,
        batchCode: code,
        routerName: form.routerName.trim() || 'RB-Hotspot',
        profileName: form.profileName.trim() || 'default',
        prefix: form.prefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6),
        mode: form.mode,
        durationLabel: form.durationLabel.trim(),
        priceIdr: Math.max(0, Number(form.priceIdr) || 0),
        quantity: Math.max(1, Math.min(500, Number(form.quantity) || 10)),
        usedCount: 0,
        seed,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  function exportCsv(batch: HotspotBatch) {
    const rows = generateBatchVouchers({
      seed: batch.seed,
      prefix: batch.prefix,
      quantity: batch.quantity,
      mode: batch.mode,
    });
    const csv = ['No,Username,Password,Profile,Durasi,Harga', ...rows.map((v) => `${v.index},${v.username},${v.password},${batch.profileName},${batch.durationLabel},${batch.priceIdr}`)].join('\n');
    downloadTextFile(`voucher-${batch.batchCode}.csv`, csv, 'text/csv;charset=utf-8');
  }

  function exportRsc(batch: HotspotBatch) {
    const rows = generateBatchVouchers({
      seed: batch.seed,
      prefix: batch.prefix,
      quantity: batch.quantity,
      mode: batch.mode,
    });
    const script = buildMikrotikHotspotScript(rows, batch.profileName, batch.batchCode);
    downloadTextFile(`hotspot-${batch.batchCode}.rsc`, script, 'text/plain;charset=utf-8');
  }

  const branchCode = (id: string) => branches.find((b) => b.id === id)?.code || id;

  return (
    <div className="space-y-5">
      <PageHeading
        title="Generator Voucher Hotspot"
        description="Buat batch voucher hotspot deterministik, cetak kartu voucher siap jual, atau ekspor CSV dan script RouterOS (.rsc) untuk langsung diimpor ke MikroTik."
        action={
          canGenerate && (
            <button type="button" onClick={openCreate} disabled={branches.length === 0} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Generate Batch Voucher
            </button>
          )
        }
      />

      {batches.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="Belum ada batch voucher"
          description="Generate batch pertama Anda untuk langsung mencetak voucher atau mengunduh script MikroTik .rsc."
        />
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Kode Batch</th>
                  <th className="text-left font-medium px-4 py-3">Router / Cabang</th>
                  <th className="text-left font-medium px-4 py-3">Profile &amp; Durasi</th>
                  <th className="text-right font-medium px-4 py-3">Jumlah</th>
                  <th className="text-right font-medium px-4 py-3">Harga / Lembar</th>
                  <th className="text-right font-medium px-5 py-3">Ekspor &amp; Cetak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
                      {b.batchCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-zinc-900 dark:text-zinc-50">{b.routerName}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">{branchCode(b.branchId)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300">
                      <span className="font-mono">{b.profileName}</span> · {b.durationLabel}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                      {b.usedCount} / {b.quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
                      {formatRupiah(b.priceIdr)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => setPreviewBatch(b)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-md cursor-pointer">
                          <Printer className="w-3.5 h-3.5" />
                          Cetak
                        </button>
                        <button type="button" onClick={() => exportCsv(b)} className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer" title="Unduh CSV">
                          <Download className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => exportRsc(b)} className="p-1.5 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md cursor-pointer" title="Unduh Script MikroTik (.rsc)">
                          <FileCode className="w-4 h-4" />
                        </button>
                        {canGenerate && (
                          <button type="button" onClick={() => onDeleteBatch(b.id)} className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer" title="Hapus Batch">
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      <Modal open={modalOpen} title="Generate Batch Voucher Hotspot" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Cabang</label>
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className={INPUT_CLASS} required>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Router MikroTik</label>
              <input type="text" value={form.routerName} onChange={(e) => setForm({ ...form, routerName: e.target.value })} className={INPUT_CLASS} placeholder="RB5009-BDG-DAGO" required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Profile Hotspot</label>
              <input type="text" value={form.profileName} onChange={(e) => setForm({ ...form, profileName: e.target.value })} className={`${INPUT_CLASS} font-mono`} required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Prefix Kode (max 6 karakter)</label>
              <input type="text" maxLength={6} value={form.prefix} onChange={(e) => setForm({ ...form, prefix: e.target.value })} className={`${INPUT_CLASS} font-mono uppercase`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Jumlah Voucher (1–500)</label>
              <input type="number" min={1} max={500} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Harga Jual / Lembar (Rp)</label>
              <input type="number" min={0} value={form.priceIdr} onChange={(e) => setForm({ ...form, priceIdr: Number(e.target.value) })} className={`${INPUT_CLASS} font-mono`} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Durasi</label>
              <input type="text" value={form.durationLabel} onChange={(e) => setForm({ ...form, durationLabel: e.target.value })} className={INPUT_CLASS} placeholder="24 Jam" required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Mode Kredensial</label>
              <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as HotspotBatch['mode'] })} className={INPUT_CLASS}>
                <option value="up_equal">Username = Password</option>
                <option value="user_only">Kode Voucher Tunggal</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Membuat...' : 'Generate Voucher'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(previewBatch)} title={previewBatch ? `Cetak Voucher — ${previewBatch.batchCode}` : 'Cetak Voucher'} onClose={() => setPreviewBatch(null)} maxWidth="max-w-4xl">
        {previewBatch && (
          <div className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="text-xs text-zinc-600 dark:text-zinc-400">
                {previewBatch.routerName} · {previewBatch.profileName} · {previewBatch.durationLabel} · {formatRupiah(previewBatch.priceIdr)}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => exportCsv(previewBatch)} className={BTN_SECONDARY}>
                  <Download className="w-4 h-4" />
                  CSV
                </button>
                <button type="button" onClick={() => exportRsc(previewBatch)} className={BTN_SECONDARY}>
                  <FileCode className="w-4 h-4" />
                  Script .rsc
                </button>
                <button type="button" onClick={() => window.print()} className={BTN_PRIMARY}>
                  <Printer className="w-4 h-4" />
                  Cetak Lembar
                </button>
              </div>
            </div>

            <div className="print-vouchers grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {previewVouchers.map((v) => (
                <div key={v.username} className="border border-zinc-300 dark:border-zinc-700 border-dashed rounded-lg p-3 bg-white dark:bg-zinc-900 text-center">
                  <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">NusaNet WiFi</div>
                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5">{previewBatch.durationLabel} · {formatRupiah(previewBatch.priceIdr)}</div>
                  <div className="mt-2 py-1.5 px-2 bg-zinc-50 dark:bg-zinc-800/60 rounded font-mono text-sm font-bold tracking-wider text-zinc-900 dark:text-zinc-50">
                    {v.username}
                  </div>
                  <div className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-1 font-mono">
                    {previewBatch.mode === 'user_only' ? 'Kode voucher' : `Pass: ${v.password}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
