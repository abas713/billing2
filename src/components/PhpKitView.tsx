import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  Copy,
  Check,
  Download,
  FileCode2,
  FolderArchive,
  Search,
  Info,
  Loader2,
} from 'lucide-react';
import { PHP_MYSQL_KIT, type PhpKitFile } from '../lib/phpMysqlKit';
import { downloadTextFile } from '../lib/format';
import { PageHeading, BTN_PRIMARY, INPUT_CLASS } from './ui';

type GroupKey =
  | 'Konfigurasi & Panduan'
  | 'Database'
  | 'Public & Router'
  | 'Support & Middleware'
  | 'Controllers'
  | 'Services'
  | 'Webhooks';

const GROUP_ORDER: GroupKey[] = [
  'Konfigurasi & Panduan',
  'Database',
  'Public & Router',
  'Support & Middleware',
  'Controllers',
  'Services',
  'Webhooks',
];

function resolveGroup(path: string): GroupKey {
  if (path.startsWith('database/')) return 'Database';
  if (path.startsWith('config/') || path.startsWith('public/')) return 'Public & Router';
  if (path.startsWith('app/Support/') || path.startsWith('app/Middleware/')) {
    return 'Support & Middleware';
  }
  if (path.startsWith('app/Controllers/')) return 'Controllers';
  if (path.startsWith('app/Services/')) return 'Services';
  if (path.startsWith('api/webhooks/')) return 'Webhooks';
  return 'Konfigurasi & Panduan';
}

export function PhpKitView() {
  const defaultPath =
    PHP_MYSQL_KIT.find((f) => f.path === 'public/index.php')?.path ||
    PHP_MYSQL_KIT[0]?.path ||
    '';
  const [activePath, setActivePath] = useState(defaultPath);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState('');

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PHP_MYSQL_KIT;
    return PHP_MYSQL_KIT.filter(
      (f) =>
        f.path.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q),
    );
  }, [query]);

  const groupedFiles = useMemo(() => {
    const map = new Map<GroupKey, PhpKitFile[]>();
    for (const key of GROUP_ORDER) map.set(key, []);
    for (const file of filteredFiles) {
      const g = resolveGroup(file.path);
      map.get(g)!.push(file);
    }
    return GROUP_ORDER.map((label) => ({ label, files: map.get(label)! })).filter(
      (g) => g.files.length > 0,
    );
  }, [filteredFiles]);

  const current =
    PHP_MYSQL_KIT.find((f) => f.path === activePath) ||
    filteredFiles[0] ||
    PHP_MYSQL_KIT[0];

  async function handleCopy() {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(current.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function handleDownloadZip() {
    setZipError('');
    setZipping(true);
    try {
      const zip = new JSZip();
      const root = zip.folder('nusanet-billing-php82-mysql80');
      if (!root) throw new Error('Gagal membuat arsip ZIP.');

      for (const file of PHP_MYSQL_KIT) {
        root.file(file.path, file.content);
      }
      // Folder penyimpanan upload agar siap pakai saat diekstrak
      root.file('storage/uploads/.gitkeep', '');

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nusanet-billing-php82-mysql80.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setZipError('Gagal mengemas file ZIP. Silakan coba lagi atau unduh file satu per satu.');
    } finally {
      setZipping(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="Struktur Proyek PHP 8.2 & MySQL 8.0"
        description={`Berisi ${PHP_MYSQL_KIT.length} file siap pakai: router MVC, skema MySQL & FreeRADIUS, RBAC cabang, registrasi, invoice PDF (A4/58mm/80mm), pembukuan & pajak, file manager, backup/restore, konfigurasi payment gateway, dan integrasi MikroTik/GenieACS/OLT/WhatsApp.`}
        action={
          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={zipping}
            className={BTN_PRIMARY}
          >
            {zipping ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderArchive className="w-4 h-4" />
            )}
            {zipping ? 'Menyiapkan ZIP...' : 'Unduh ZIP Proyek PHP'}
          </button>
        }
      />

      <div className="bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-900 rounded-2xl p-4 flex items-start gap-3 text-xs text-sky-900 dark:text-sky-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
        <p className="leading-relaxed">
          Pratinjau langsung aplikasi ini tetap berjalan di lingkungan web React/Vite karena server
          pratinjau tidak menjalankan runtime PHP atau MySQL. Seluruh struktur aplikasi{' '}
          <span className="font-semibold">PHP 8.2 MVC &amp; MySQL 8.0</span> di bawah ini sudah
          disinkronkan dengan seluruh modul terbaru — unduh sebagai file{' '}
          <span className="font-mono font-semibold">.zip</span> lalu jalankan di Laragon, XAMPP,
          VPS, atau hosting cPanel (ikuti langkah di <span className="font-mono">README.md</span>).
        </p>
      </div>

      {zipError && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {zipError}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3 space-y-3 lg:max-h-[680px] flex flex-col">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari file atau modul PHP..."
              className={`${INPUT_CLASS} pl-9 py-2 text-xs`}
            />
          </div>

          <div className="overflow-y-auto space-y-3 pr-1">
            {groupedFiles.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Tidak ada file yang cocok dengan pencarian.
              </div>
            ) : (
              groupedFiles.map((group) => (
                <div key={group.label} className="space-y-1">
                  <div className="px-2.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    {group.label} ({group.files.length})
                  </div>
                  {group.files.map((file) => {
                    const active = file.path === current?.path;
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => setActivePath(file.path)}
                        className={`w-full text-left px-3 py-2 rounded-xl transition-colors flex items-start gap-2.5 cursor-pointer ${
                          active
                            ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                        }`}
                      >
                        <FileCode2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="text-xs font-mono font-semibold truncate">{file.path}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">
                            {file.title}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>

        {current && (
          <div className="lg:col-span-8 bg-zinc-950 text-zinc-100 rounded-2xl border border-zinc-800 flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-xs font-semibold text-white truncate">
                  {current.path}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">{current.description}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-zinc-800 text-zinc-200 hover:bg-zinc-700 rounded-lg transition-colors cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Disalin' : 'Salin'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(current.path.split('/').pop() || current.path, current.content)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500 rounded-lg transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh File
                </button>
              </div>
            </div>

            <pre className="p-5 text-xs font-mono leading-relaxed overflow-x-auto flex-1 max-h-[600px] text-zinc-200">
              <code>{current.content}</code>
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
