import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DatabaseBackup,
  RotateCcw,
  Download,
  Upload,
  FolderOpen,
  HardDrive,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import type { Branch, ManagedFile } from '../lib/types';
import {
  BACKUP_COLLECTIONS,
  MAX_FILE_MANAGER_BACKUP_DATA_URL_LEN,
  decodeJsonFromDataUrl,
  encodeJsonToDataUrl,
  formatBackupBytes,
  parseAndValidateBackupJson,
  summarizeBackup,
  type BackupCollectionKey,
  type DatabaseBackupPayload,
} from '../lib/backupRestore';
import { downloadTextFile } from '../lib/format';
import {
  PageHeading,
  Modal,
  EmptyState,
  BTN_PRIMARY,
  BTN_SECONDARY,
  BTN_DANGER,
  INPUT_CLASS,
  LABEL_CLASS,
} from './ui';

export interface RestoreResultSummary {
  restored: number;
  skipped: number;
  failed: number;
  errors: string[];
}

export interface RestoreOptions {
  mode: 'merge' | 'skip_existing';
  selectedCollections: BackupCollectionKey[];
  onProgress: (done: number, total: number, currentLabel: string) => void;
}

interface BackupRestoreViewProps {
  backupFiles: ManagedFile[];
  branches: Branch[];
  collectionCounts: Partial<Record<BackupCollectionKey, number>>;
  isSuperAdmin: boolean;
  companyName: string;
  initialRestoreFile?: ManagedFile | null;
  onClearInitialRestoreFile?: () => void;
  onBuildBackupPayload: (
    selectedCollections: BackupCollectionKey[],
    includePhotos: boolean,
  ) => Promise<DatabaseBackupPayload>;
  onSaveBackupToFileManager: (params: {
    branchId: string;
    name: string;
    dataUrl: string;
    sizeBytes: number;
    notes: string;
  }) => Promise<void>;
  onRestoreBackup: (
    payload: DatabaseBackupPayload,
    options: RestoreOptions,
  ) => Promise<RestoreResultSummary>;
  onDeleteBackupFile: (id: string) => Promise<void>;
  onOpenFileManager: () => void;
}

function defaultSnapshotName(): string {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '');
  return `backup-nusanet-${stamp}.json`;
}

export function BackupRestoreView({
  backupFiles,
  branches,
  collectionCounts,
  isSuperAdmin,
  companyName,
  initialRestoreFile,
  onClearInitialRestoreFile,
  onBuildBackupPayload,
  onSaveBackupToFileManager,
  onRestoreBackup,
  onDeleteBackupFile,
  onOpenFileManager,
}: BackupRestoreViewProps) {
  const [tab, setTab] = useState<'backup' | 'restore'>('backup');
  const [selectedCols, setSelectedCols] = useState<BackupCollectionKey[]>(
    () => BACKUP_COLLECTIONS.map((c) => c.key),
  );
  const [includePhotos, setIncludePhotos] = useState(false);
  const [snapshotName, setSnapshotName] = useState(() => defaultSnapshotName());
  const [targetBranchId, setTargetBranchId] = useState(branches[0]?.id || '');
  const [notes, setNotes] = useState('');
  const [busyAction, setBusyAction] = useState<'download' | 'save_fm' | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Restore state
  const [dragging, setDragging] = useState(false);
  const [saveCopyOnUpload, setSaveCopyOnUpload] = useState(true);
  const [pendingRestore, setPendingRestore] = useState<{
    payload: DatabaseBackupPayload;
    sourceName: string;
    sourceLabel: string;
    rawJsonText?: string;
    fromUpload?: boolean;
  } | null>(null);
  const [restoreCollections, setRestoreCollections] = useState<BackupCollectionKey[]>([]);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'skip_existing'>('merge');
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{
    done: number;
    total: number;
    label: string;
  } | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreResultSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedFile | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!targetBranchId && branches[0]?.id) {
      setTargetBranchId(branches[0].id);
    }
  }, [branches, targetBranchId]);

  useEffect(() => {
    if (initialRestoreFile) {
      setTab('restore');
      openRestoreFromManagedFile(initialRestoreFile);
      onClearInitialRestoreFile?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRestoreFile]);

  const totalLiveDocs = useMemo(() => {
    let sum = 0;
    for (const c of BACKUP_COLLECTIONS) {
      if (selectedCols.includes(c.key)) sum += collectionCounts[c.key] || 0;
    }
    return sum;
  }, [collectionCounts, selectedCols]);

  const totalArchiveBytes = useMemo(
    () => backupFiles.reduce((acc, f) => acc + (Number(f.sizeBytes) || 0), 0),
    [backupFiles],
  );

  const groupedCollections = useMemo(() => {
    const groups: Array<{ label: 'Sistem' | 'Utama' | 'Jaringan'; items: typeof BACKUP_COLLECTIONS }> = [
      { label: 'Sistem', items: BACKUP_COLLECTIONS.filter((c) => c.group === 'Sistem') },
      { label: 'Utama', items: BACKUP_COLLECTIONS.filter((c) => c.group === 'Utama') },
      { label: 'Jaringan', items: BACKUP_COLLECTIONS.filter((c) => c.group === 'Jaringan') },
    ];
    return groups;
  }, []);

  function toggleCol(key: BackupCollectionKey) {
    setSelectedCols((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  function ensureJsonFilename(raw: string): string {
    const trimmed = (raw || defaultSnapshotName()).trim().replace(/[^a-zA-Z0-9._\- ]/g, '_');
    const safe = trimmed.slice(0, 120) || defaultSnapshotName();
    return safe.toLowerCase().endsWith('.json') ? safe : `${safe}.json`;
  }

  async function handleDownloadBackup() {
    setActionError('');
    setActionSuccess('');
    if (selectedCols.length === 0) {
      setActionError('Pilih minimal satu koleksi database untuk di-backup.');
      return;
    }
    setBusyAction('download');
    try {
      const payload = await onBuildBackupPayload(selectedCols, includePhotos);
      const summary = summarizeBackup(payload);
      const jsonText = JSON.stringify(payload, null, 2);
      const filename = ensureJsonFilename(snapshotName);
      downloadTextFile(filename, jsonText, 'application/json;charset=utf-8');
      setActionSuccess(
        `Backup "${filename}" berhasil diunduh (${summary.totalCollections} koleksi · ${summary.totalDocs} data).`,
      );
      setSnapshotName(defaultSnapshotName());
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal membuat file backup.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveToFileManager() {
    setActionError('');
    setActionSuccess('');
    if (selectedCols.length === 0) {
      setActionError('Pilih minimal satu koleksi database untuk disimpan.');
      return;
    }
    const branchId = targetBranchId || branches[0]?.id || '';
    if (!branchId) {
      setActionError('Buat minimal satu Kantor Cabang sebelum menyimpan backup ke File Manager.');
      return;
    }
    setBusyAction('save_fm');
    try {
      const payload = await onBuildBackupPayload(selectedCols, includePhotos);
      const summary = summarizeBackup(payload);
      const jsonText = JSON.stringify(payload);
      const dataUrl = encodeJsonToDataUrl(jsonText);
      const sizeBytes = new TextEncoder().encode(jsonText).byteLength;

      if (dataUrl.length > MAX_FILE_MANAGER_BACKUP_DATA_URL_LEN) {
        setActionError(
          `Ukuran backup (${formatBackupBytes(sizeBytes)}) melebihi batas simpan langsung File Manager (~540 KB). Nonaktifkan opsi "Sertakan foto pelanggan" atau gunakan tombol Unduh File (.json).`,
        );
        return;
      }

      const filename = ensureJsonFilename(snapshotName);
      const autoNote = `Backup ${summary.totalCollections} koleksi · ${summary.totalDocs} data${includePhotos ? ' (dengan foto)' : ' (tanpa foto)'}${notes.trim() ? ` — ${notes.trim()}` : ''}`;
      await onSaveBackupToFileManager({
        branchId,
        name: filename,
        dataUrl,
        sizeBytes,
        notes: autoNote.slice(0, 300),
      });
      setActionSuccess(
        `Snapshot "${filename}" tersimpan & tersinkron ke File Manager (${summary.totalCollections} koleksi · ${summary.totalDocs} data).`,
      );
      setNotes('');
      setSnapshotName(defaultSnapshotName());
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menyimpan backup ke File Manager.');
    } finally {
      setBusyAction(null);
    }
  }

  function openRestoreFromManagedFile(file: ManagedFile) {
    setActionError('');
    setActionSuccess('');
    setRestoreResult(null);
    try {
      const jsonText = decodeJsonFromDataUrl(file.dataUrl);
      const payload = parseAndValidateBackupJson(jsonText);
      const summary = summarizeBackup(payload);
      setPendingRestore({
        payload,
        sourceName: file.name,
        sourceLabel: 'File Manager',
        rawJsonText: jsonText,
        fromUpload: false,
      });
      setRestoreCollections(summary.counts.map((c) => c.key));
      setRestoreMode('merge');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Berkas backup di File Manager tidak valid.');
    }
  }

  async function processLocalBackupFile(file: File) {
    setActionError('');
    setActionSuccess('');
    setRestoreResult(null);
    try {
      const text = await file.text();
      const payload = parseAndValidateBackupJson(text);
      const summary = summarizeBackup(payload);
      setPendingRestore({
        payload,
        sourceName: file.name,
        sourceLabel: 'File Komputer',
        rawJsonText: text,
        fromUpload: true,
      });
      setRestoreCollections(summary.counts.map((c) => c.key));
      setRestoreMode('merge');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'File JSON backup tidak valid.');
    }
  }

  async function handleConfirmRestore() {
    if (!pendingRestore || restoreCollections.length === 0) return;
    setRestoring(true);
    setRestoreResult(null);
    setRestoreProgress({ done: 0, total: 1, label: 'Menyiapkan pemulihan...' });

    try {
      if (pendingRestore.fromUpload && saveCopyOnUpload && pendingRestore.rawJsonText) {
        const branchId = targetBranchId || branches[0]?.id || '';
        if (branchId) {
          const compact = JSON.stringify(pendingRestore.payload);
          const dataUrl = encodeJsonToDataUrl(compact);
          if (dataUrl.length <= MAX_FILE_MANAGER_BACKUP_DATA_URL_LEN) {
            const sum = summarizeBackup(pendingRestore.payload);
            await onSaveBackupToFileManager({
              branchId,
              name: ensureJsonFilename(pendingRestore.sourceName),
              dataUrl,
              sizeBytes: new TextEncoder().encode(compact).byteLength,
              notes: `Salinan arsip restore (${sum.totalCollections} koleksi · ${sum.totalDocs} data)`.slice(0, 300),
            });
          }
        }
      }

      const result = await onRestoreBackup(pendingRestore.payload, {
        mode: restoreMode,
        selectedCollections: restoreCollections,
        onProgress: (done, total, label) => setRestoreProgress({ done, total, label }),
      });
      setRestoreResult(result);
    } catch (err) {
      setRestoreResult({
        restored: 0,
        skipped: 0,
        failed: 1,
        errors: [err instanceof Error ? err.message : 'Gagal menjalankan proses restore.'],
      });
    } finally {
      setRestoring(false);
    }
  }

  function handleDownloadArchive(file: ManagedFile) {
    if (!file.dataUrl) return;
    const a = document.createElement('a');
    a.href = file.dataUrl;
    a.download = file.name || 'backup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  const restoreSummary = useMemo(
    () => (pendingRestore ? summarizeBackup(pendingRestore.payload) : null),
    [pendingRestore],
  );

  if (!isSuperAdmin) {
    return (
      <div className="space-y-5">
        <PageHeading
          title="Backup & Restore Database"
          description="Pencadangan dan pemulihan data aplikasi terintegrasi langsung dengan File Manager."
        />
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto mb-3">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
            Akses Khusus Super Admin
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
            Fitur Backup &amp; Restore Database hanya dapat diakses oleh akun dengan level Super Admin untuk menjaga keamanan seluruh data cabang.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="Backup & Restore Database"
        description="Cadangkan seluruh data operasional ke File Manager atau file JSON lokal, lalu pulihkan kembali kapan saja dengan pratinjau aman."
        action={
          <button type="button" onClick={onOpenFileManager} className={BTN_SECONDARY}>
            <FolderOpen className="w-4 h-4" />
            Buka File Manager
          </button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Data Terpilih (Live)</div>
          <div className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
            {totalLiveDocs}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            {selectedCols.length} dari {BACKUP_COLLECTIONS.length} koleksi
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Arsip File Manager</div>
          <div className="font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 mt-1 tabular-nums">
            {backupFiles.length}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Kategori Backup DB tersinkron
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Ukuran Arsip</span>
            <HardDrive className="w-3.5 h-3.5" />
          </div>
          <div className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
            {formatBackupBytes(totalArchiveBytes)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Batas ~540 KB per snapshot inline
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Snapshot Terakhir</div>
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 mt-1.5 truncate">
            {backupFiles[0]?.name || 'Belum ada snapshot'}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
            {backupFiles[0] ? formatBackupBytes(backupFiles[0].sizeBytes) : 'Simpan backup pertama Anda'}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {actionError && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Mode Switcher */}
      <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('backup')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'backup'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <DatabaseBackup className="w-3.5 h-3.5" />
          Buat Backup
        </button>
        <button
          type="button"
          onClick={() => setTab('restore')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'restore'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restore Database
        </button>
      </div>

      {/* TAB: BACKUP */}
      {tab === 'backup' && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className={LABEL_CLASS}>Nama File Snapshot</label>
              <input
                type="text"
                value={snapshotName}
                onChange={(e) => setSnapshotName(e.target.value)}
                placeholder="backup-nusanet-2026-12-27.json"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Cabang Arsip (File Manager)</label>
              <select
                value={targetBranchId}
                onChange={(e) => setTargetBranchId(e.target.value)}
                className={INPUT_CLASS}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Catatan Snapshot (Opsional)</label>
            <input
              type="text"
              value={notes}
              maxLength={180}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Backup sebelum update tarif paket bulanan"
              className={INPUT_CLASS}
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Pilih Koleksi Database
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedCols(BACKUP_COLLECTIONS.map((c) => c.key))}
                  className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCols([])}
                  className="font-medium text-zinc-500 dark:text-zinc-400 hover:underline cursor-pointer"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {groupedCollections.map((grp) => (
                <div
                  key={grp.label}
                  className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2"
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    {grp.label}
                  </div>
                  {grp.items.map((item) => {
                    const checked = selectedCols.includes(item.key);
                    const count = collectionCounts[item.key] || 0;
                    return (
                      <label
                        key={item.key}
                        className="flex items-center justify-between gap-2 text-xs text-zinc-700 dark:text-zinc-200 cursor-pointer select-none"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCol(item.key)}
                            className="rounded border-zinc-300 text-teal-700 focus:ring-teal-600"
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                          {count}
                        </span>
                      </label>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePhotos}
                onChange={(e) => setIncludePhotos(e.target.checked)}
                className="rounded border-zinc-300 text-teal-700 focus:ring-teal-600"
              />
              Sertakan foto pelanggan &amp; registrasi (ukuran file lebih besar)
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                disabled={busyAction !== null || selectedCols.length === 0}
                className={BTN_SECONDARY}
              >
                {busyAction === 'download' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Unduh File (.json)
              </button>
              <button
                type="button"
                onClick={handleSaveToFileManager}
                disabled={busyAction !== null || selectedCols.length === 0 || branches.length === 0}
                className={BTN_PRIMARY}
              >
                {busyAction === 'save_fm' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <DatabaseBackup className="w-4 h-4" />
                )}
                Simpan ke File Manager
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-zinc-400" />
            <span>
              Untuk keamanan, daftar akun login (<strong>users</strong>) dan arsip <strong>File Manager</strong> tidak disertakan secara rekursif. Data <strong>Configuration</strong> hanya menyimpan referensi nama kunci lingkungan (env key), bukan kunci rahasia asli.
            </span>
          </div>
        </div>
      )}

      {/* TAB: RESTORE */}
      {tab === 'restore' && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void processLocalBackupFile(dropped);
            }}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
              dragging
                ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30'
                : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) void processLocalBackupFile(picked);
                e.target.value = '';
              }}
            />
            <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto mb-3">
              <Upload className="w-6 h-6" />
            </div>
            <div className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
              Unggah File Backup (.json) dari Komputer
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
              Tarik &amp; lepas file backup hasil ekspor {companyName}, atau klik tombol di bawah. Anda akan melihat ringkasan isi backup sebelum data dipulihkan.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`${BTN_PRIMARY} mt-4`}
            >
              <Upload className="w-4 h-4" />
              Pilih File Backup JSON
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={saveCopyOnUpload}
              onChange={(e) => setSaveCopyOnUpload(e.target.checked)}
              className="rounded border-zinc-300 text-teal-700 focus:ring-teal-600"
            />
            Simpan salinan otomatis file yang diunggah ke File Manager (jika ukuran ≤ 540 KB)
          </label>
        </div>
      )}

      {/* Synced Archive Table from File Manager */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
              Riwayat Snapshot Tersinkron (File Manager)
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Semua berkas kategori <strong>Backup DB</strong> pada File Manager muncul otomatis di sini dan siap dipulihkan dengan satu klik.
            </p>
          </div>
        </div>

        {backupFiles.length === 0 ? (
          <EmptyState
            icon={DatabaseBackup}
            title="Belum ada snapshot di File Manager"
            description="Buat backup lalu klik Simpan ke File Manager agar riwayat cadangan tersimpan terpusat dan mudah dipulihkan kapan saja."
            action={
              tab !== 'backup' ? (
                <button type="button" onClick={() => setTab('backup')} className={BTN_PRIMARY}>
                  <DatabaseBackup className="w-4 h-4" />
                  Buat Backup Pertama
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
                    <th className="text-left font-medium px-5 py-3">Nama Snapshot</th>
                    <th className="text-left font-medium px-4 py-3">Catatan / Ringkasan</th>
                    <th className="text-left font-medium px-4 py-3">Cabang</th>
                    <th className="text-right font-medium px-4 py-3">Ukuran</th>
                    <th className="text-right font-medium px-5 py-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {backupFiles.map((f) => {
                    const brName = branches.find((b) => b.id === f.branchId)?.name || f.branchId;
                    return (
                      <tr key={f.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-50">
                          {f.name}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 max-w-sm truncate">
                          {f.notes || 'Snapshot database JSON'}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {brName}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                          {formatBackupBytes(f.sizeBytes)}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {f.dataUrl && (
                              <button
                                type="button"
                                onClick={() => openRestoreFromManagedFile(f)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-md cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Pulihkan
                              </button>
                            )}
                            {f.dataUrl && (
                              <button
                                type="button"
                                onClick={() => handleDownloadArchive(f)}
                                title="Unduh JSON"
                                className="p-1.5 text-zinc-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md cursor-pointer"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(f)}
                              title="Hapus Snapshot"
                              className="p-1.5 text-zinc-500 hover:text-red-700 dark:text-zinc-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
      </div>

      {/* Restore Preview & Confirmation Modal */}
      <Modal
        open={Boolean(pendingRestore)}
        title="Pratinjau & Konfirmasi Restore Database"
        onClose={() => {
          if (!restoring) {
            setPendingRestore(null);
            setRestoreResult(null);
            setRestoreProgress(null);
          }
        }}
        maxWidth="max-w-xl"
      >
        {pendingRestore && restoreSummary && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1">
              <div className="font-mono font-bold text-zinc-900 dark:text-zinc-50 truncate">
                {pendingRestore.sourceName}
              </div>
              <div className="text-zinc-600 dark:text-zinc-400">
                Sumber: {pendingRestore.sourceLabel} · Perusahaan: {pendingRestore.payload.companyName}
              </div>
              <div className="text-zinc-600 dark:text-zinc-400">
                Waktu Backup: {pendingRestore.payload.createdAt ? pendingRestore.payload.createdAt.slice(0, 19).replace('T', ' ') : '-'} · Total {restoreSummary.totalDocs} data ({restoreSummary.totalCollections} koleksi)
              </div>
            </div>

            {!restoreResult && (
              <>
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Mode Pemulihan</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => setRestoreMode('merge')}
                      className={`p-3 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                        restoreMode === 'merge'
                          ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <div className="font-bold">Gabung &amp; Perbarui (Aman)</div>
                      <div className="text-[11px] opacity-80 mt-0.5">
                        Tambahkan data baru dan perbarui ID yang sama tanpa menghapus data lain.
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => setRestoreMode('skip_existing')}
                      className={`p-3 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                        restoreMode === 'skip_existing'
                          ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <div className="font-bold">Lewati Data yang Ada</div>
                      <div className="text-[11px] opacity-80 mt-0.5">
                        Hanya memulihkan data yang belum ada di database saat ini.
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                    Pilih Koleksi yang Dipulihkan
                  </div>
                  <div className="max-h-52 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-lg divide-y divide-zinc-100 dark:divide-zinc-800">
                    {restoreSummary.counts.map((item) => {
                      const checked = restoreCollections.includes(item.key);
                      return (
                        <label
                          key={item.key}
                          className="flex items-center justify-between px-3 py-2 text-xs text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              disabled={restoring}
                              checked={checked}
                              onChange={() =>
                                setRestoreCollections((prev) =>
                                  prev.includes(item.key)
                                    ? prev.filter((k) => k !== item.key)
                                    : [...prev, item.key],
                                )
                              }
                            />
                            <span>{item.label}</span>
                          </span>
                          <span className="font-mono text-[11px] text-zinc-500">{item.count} data</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {restoring && restoreProgress && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                  <span>{restoreProgress.label}</span>
                  <span className="font-mono tabular-nums">
                    {restoreProgress.done} / {restoreProgress.total}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-teal-600 transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.round((restoreProgress.done / Math.max(1, restoreProgress.total)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {restoreResult && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                    <div className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
                      {restoreResult.restored}
                    </div>
                    <div className="text-[11px] text-emerald-800 dark:text-emerald-300">Dipulihkan</div>
                  </div>
                  <div className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                    <div className="font-mono text-lg font-bold text-zinc-700 dark:text-zinc-200">
                      {restoreResult.skipped}
                    </div>
                    <div className="text-[11px] text-zinc-600 dark:text-zinc-400">Dilewati</div>
                  </div>
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900">
                    <div className="font-mono text-lg font-bold text-red-700 dark:text-red-400">
                      {restoreResult.failed}
                    </div>
                    <div className="text-[11px] text-red-800 dark:text-red-300">Gagal</div>
                  </div>
                </div>
                {restoreResult.errors.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-[11px] text-red-700 dark:text-red-300 max-h-28 overflow-y-auto space-y-0.5 font-mono">
                    {restoreResult.errors.slice(0, 8).map((e, i) => (
                      <div key={i}>{e}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              {restoreResult ? (
                <button
                  type="button"
                  onClick={() => {
                    setPendingRestore(null);
                    setRestoreResult(null);
                    setRestoreProgress(null);
                  }}
                  className={BTN_PRIMARY}
                >
                  Selesai
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => setPendingRestore(null)}
                    className={BTN_SECONDARY}
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={restoring || restoreCollections.length === 0}
                    onClick={handleConfirmRestore}
                    className={BTN_PRIMARY}
                  >
                    {restoring ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Memulihkan...
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-4 h-4" />
                        Mulai Restore Database
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Snapshot Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Hapus Snapshot Backup?"
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Berkas backup <strong className="font-mono text-zinc-900 dark:text-zinc-50">{deleteTarget.name}</strong> akan dihapus permanen dari File Manager.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button type="button" onClick={() => setDeleteTarget(null)} className={BTN_SECONDARY}>
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  await onDeleteBackupFile(id);
                }}
                className={BTN_DANGER}
              >
                Hapus Backup
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
