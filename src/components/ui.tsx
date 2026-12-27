import React from 'react';
import { ShieldCheck, Building2, Radio, MessageSquare, CheckCircle2, X } from 'lucide-react';

export function StatusText({
  tone,
  label,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info';
  label: string;
}) {
  const colorMap: Record<typeof tone, string> = {
    success: 'text-emerald-700 dark:text-emerald-400',
    warning: 'text-amber-700 dark:text-amber-400',
    danger: 'text-red-700 dark:text-red-400',
    info: 'text-teal-700 dark:text-teal-400',
    neutral: 'text-zinc-600 dark:text-zinc-400',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${colorMap[tone]}`}>
      <span className="font-semibold" aria-hidden="true">
        {tone === 'success' ? '●' : tone === 'danger' ? '▲' : tone === 'warning' ? '◆' : '○'}
      </span>
      {label}
    </span>
  );
}

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
      <div className="min-w-0">
        <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight">
          {title}
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 max-w-2xl leading-relaxed">
          {description}
        </p>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidth} bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-h-[90vh] flex flex-col shadow-xl shadow-zinc-950/10 dark:shadow-black/40`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto text-zinc-800 dark:text-zinc-200">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-16 px-6 text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl">
      <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto mb-3.5">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">{title}</h3>
      <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ToastNotice({
  message,
  type = 'success',
  onClose,
}: {
  message: string;
  type?: 'success' | 'error';
  onClose: () => void;
}) {
  return (
    <div
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-medium max-w-md shadow-lg shadow-zinc-950/10 dark:shadow-black/40 ${
        type === 'success'
          ? 'bg-white dark:bg-zinc-900 border-emerald-200 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-300'
          : 'bg-white dark:bg-zinc-900 border-red-200 dark:border-red-800/80 text-red-800 dark:text-red-300'
      }`}
      role="status"
    >
      {type === 'success' ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
      ) : (
        <ShieldCheck className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
      )}
      <span className="flex-1">{message}</span>
      <button
        type="button"
        onClick={onClose}
        className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
        aria-label="Tutup notifikasi"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export const MODULE_HIGHLIGHTS = [
  { icon: Building2, title: 'Multi-Cabang & RBAC', desc: 'Isolasi data per kantor cabang dengan matriks permission kustom.' },
  { icon: Radio, title: 'MikroTik, GenieACS & OLT', desc: 'Integrasi PPPoE, redaman optik Rx/Tx, dan provisioning ONT TR-069.' },
  { icon: MessageSquare, title: 'WhatsApp Gateway & Hotspot', desc: 'Notifikasi tagihan otomatis dan generator voucher cetak / script .rsc.' },
];

export const INPUT_CLASS =
  'w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-teal-600/25 dark:focus:ring-teal-400/25 focus:border-teal-600 dark:focus:border-teal-400 transition-colors';
export const LABEL_CLASS = 'block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5';
export const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-teal-700 dark:bg-teal-600 text-white rounded-lg hover:bg-teal-800 dark:hover:bg-teal-500 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/40';
export const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border border-zinc-300 dark:border-zinc-700 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/30';
export const BTN_DANGER =
  'inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900/70 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer';
