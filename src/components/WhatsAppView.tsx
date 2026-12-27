import React, { useState } from 'react';
import { Plus, Send, MessageSquare, Trash2 } from 'lucide-react';
import type { Branch, WhatsAppLog, WhatsAppTemplate } from '../lib/types';
import { PageHeading, StatusText, Modal, EmptyState, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS } from './ui';

interface WhatsAppViewProps {
  templates: WhatsAppTemplate[];
  logs: WhatsAppLog[];
  branches: Branch[];
  selectedBranchId: string;
  canSend: boolean;
  onSaveTemplate: (payload: Omit<WhatsAppTemplate, 'id' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
  onSendManual: (payload: {
    branchId: string;
    customerName: string;
    phone: string;
    templateName: string;
    messagePreview: string;
    gatewayProvider: string;
  }) => Promise<void>;
}

const EVENT_LABELS: Record<WhatsAppTemplate['triggerEvent'], string> = {
  invoice_created: 'Tagihan Baru',
  due_reminder: 'Pengingat Jatuh Tempo',
  payment_receipt: 'Kwitansi Lunas',
  isolation_notice: 'Info Isolir',
  manual: 'Pesan Manual',
};

export function WhatsAppView({
  templates,
  logs,
  branches,
  selectedBranchId,
  canSend,
  onSaveTemplate,
  onDeleteTemplate,
  onSendManual,
}: WhatsAppViewProps) {
  const [tplOpen, setTplOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tplForm, setTplForm] = useState({
    branchId: '',
    name: '',
    triggerEvent: 'invoice_created' as WhatsAppTemplate['triggerEvent'],
    gatewayProvider: 'Fonnte' as WhatsAppTemplate['gatewayProvider'],
    messageBody: 'Halo {{nama}}, tagihan {{no_invoice}} sebesar {{nominal}} jatuh tempo pada {{jatuh_tempo}}.',
    active: true,
  });
  const [sendForm, setSendForm] = useState({
    branchId: '',
    customerName: '',
    phone: '',
    templateId: '',
    message: '',
    gatewayProvider: 'Fonnte',
  });

  function openNewTpl() {
    setTplForm({
      branchId: selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '',
      name: '',
      triggerEvent: 'invoice_created',
      gatewayProvider: 'Fonnte',
      messageBody: 'Halo {{nama}}, tagihan {{no_invoice}} sebesar {{nominal}} jatuh tempo pada {{jatuh_tempo}}.',
      active: true,
    });
    setTplOpen(true);
  }

  function openSend() {
    const t = templates[0];
    setSendForm({
      branchId: selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '',
      customerName: '',
      phone: '',
      templateId: t?.id || '',
      message: t?.messageBody || '',
      gatewayProvider: t?.gatewayProvider || 'Fonnte',
    });
    setSendOpen(true);
  }

  async function handleTplSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!tplForm.name.trim() || !tplForm.branchId) return;
    setSaving(true);
    try {
      await onSaveTemplate({ ...tplForm, name: tplForm.name.trim(), messageBody: tplForm.messageBody.trim() });
      setTplOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleSendSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!sendForm.phone.trim() || !sendForm.message.trim() || !sendForm.branchId) return;
    setSaving(true);
    try {
      const tpl = templates.find((t) => t.id === sendForm.templateId);
      await onSendManual({
        branchId: sendForm.branchId,
        customerName: sendForm.customerName.trim() || 'Pelanggan',
        phone: sendForm.phone.trim(),
        templateName: tpl?.name || 'Pesan Manual',
        messagePreview: sendForm.message.trim().slice(0, 290),
        gatewayProvider: sendForm.gatewayProvider,
      });
      setSendOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="WhatsApp Gateway"
        description="Atur template otomatis tagihan, kwitansi lunas, dan pemberitahuan isolir untuk Fonnte, Wablas, Meta Cloud API, atau Custom Webhook. Token API disimpan di server backend."
        action={
          canSend && (
            <div className="flex items-center gap-2">
              <button type="button" onClick={openNewTpl} disabled={branches.length === 0} className={BTN_SECONDARY}>
                <Plus className="w-4 h-4" />
                Template Baru
              </button>
              <button type="button" onClick={openSend} disabled={branches.length === 0} className={BTN_PRIMARY}>
                <Send className="w-4 h-4" />
                Kirim Pesan
              </button>
            </div>
          )
        }
      />

      {/* Templates */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Template Pesan Otomatis</h3>
        {templates.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="Belum ada template WhatsApp"
            description="Buat template pesan untuk tagihan baru, pengingat jatuh tempo, dan konfirmasi lunas."
          />
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((t) => (
              <div key={t.id} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {EVENT_LABELS[t.triggerEvent]} · {t.gatewayProvider}
                      </div>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5">{t.name}</div>
                    </div>
                    <StatusText tone={t.active ? 'success' : 'neutral'} label={t.active ? 'Aktif' : 'Nonaktif'} />
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-3 leading-relaxed bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-100 dark:border-zinc-800/70 rounded-lg p-3">
                    {t.messageBody}
                  </p>
                </div>
                {canSend && (
                  <div className="flex justify-end">
                    <button type="button" onClick={() => onDeleteTemplate(t.id)} className="p-1.5 text-zinc-400 dark:text-zinc-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer" title="Hapus Template">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Logs */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Riwayat Pengiriman Pesan</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="text-left font-medium px-5 py-2.5">Penerima</th>
                <th className="text-left font-medium px-4 py-2.5">Template / Provider</th>
                <th className="text-left font-medium px-4 py-2.5">Cuplikan Pesan</th>
                <th className="text-left font-medium px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Belum ada log pengiriman WhatsApp.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <td className="px-5 py-3">
                      <div className="font-medium text-zinc-900 dark:text-zinc-50">{l.customerName}</div>
                      <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{l.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300">
                      <div>{l.templateName}</div>
                      <div className="text-zinc-500 dark:text-zinc-400">{l.gatewayProvider}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 max-w-md truncate">{l.messagePreview}</td>
                    <td className="px-5 py-3">
                      <StatusText
                        tone={l.status === 'sent' ? 'success' : l.status === 'queued' ? 'warning' : 'danger'}
                        label={l.status === 'sent' ? 'Terkirim' : l.status === 'queued' ? 'Antrean' : 'Gagal'}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={tplOpen} title="Tambah Template WhatsApp" onClose={() => setTplOpen(false)}>
        <form onSubmit={handleTplSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Cabang</label>
              <select value={tplForm.branchId} onChange={(e) => setTplForm({ ...tplForm, branchId: e.target.value })} className={INPUT_CLASS} required>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Provider Gateway</label>
              <select value={tplForm.gatewayProvider} onChange={(e) => setTplForm({ ...tplForm, gatewayProvider: e.target.value as WhatsAppTemplate['gatewayProvider'] })} className={INPUT_CLASS}>
                <option value="Fonnte">Fonnte</option>
                <option value="Wablas">Wablas</option>
                <option value="Meta Cloud API">Meta Cloud API</option>
                <option value="Custom Webhook">Custom Webhook</option>
              </select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Nama Template</label>
              <input type="text" value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} className={INPUT_CLASS} required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Trigger Event</label>
              <select value={tplForm.triggerEvent} onChange={(e) => setTplForm({ ...tplForm, triggerEvent: e.target.value as WhatsAppTemplate['triggerEvent'] })} className={INPUT_CLASS}>
                {Object.entries(EVENT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Isi Pesan (gunakan {'{{nama}}'}, {'{{no_invoice}}'}, {'{{nominal}}'}, {'{{jatuh_tempo}}'})</label>
            <textarea rows={4} value={tplForm.messageBody} onChange={(e) => setTplForm({ ...tplForm, messageBody: e.target.value })} className={INPUT_CLASS} required />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setTplOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Menyimpan...' : 'Simpan Template'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={sendOpen} title="Kirim / Antre Pesan WhatsApp" onClose={() => setSendOpen(false)}>
        <form onSubmit={handleSendSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Cabang</label>
              <select value={sendForm.branchId} onChange={(e) => setSendForm({ ...sendForm, branchId: e.target.value })} className={INPUT_CLASS} required>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Template</label>
              <select
                value={sendForm.templateId}
                onChange={(e) => {
                  const t = templates.find((item) => item.id === e.target.value);
                  setSendForm({ ...sendForm, templateId: e.target.value, message: t?.messageBody || sendForm.message, gatewayProvider: t?.gatewayProvider || 'Fonnte' });
                }}
                className={INPUT_CLASS}
              >
                <option value="">Pesan Kustom</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Nama Penerima</label>
              <input type="text" value={sendForm.customerName} onChange={(e) => setSendForm({ ...sendForm, customerName: e.target.value })} className={INPUT_CLASS} required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Nomor WhatsApp</label>
              <input type="text" value={sendForm.phone} onChange={(e) => setSendForm({ ...sendForm, phone: e.target.value })} className={`${INPUT_CLASS} font-mono`} placeholder="0812xxxxxxxx" required />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Isi Pesan</label>
            <textarea rows={4} value={sendForm.message} onChange={(e) => setSendForm({ ...sendForm, message: e.target.value })} className={INPUT_CLASS} required />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setSendOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Mengirim...' : 'Masukkan ke Antrean Kirim'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
