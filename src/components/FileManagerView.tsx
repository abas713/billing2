import React, { useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  Upload,
  Link2,
  Search,
  Image as ImageIcon,
  FileText,
  FileCode2,
  File as FileIcon,
  Trash2,
  Download,
  ExternalLink,
  Eye,
  Edit3,
  Star,
  LayoutGrid,
  List,
  X,
  Camera,
  CheckCircle2,
  HardDrive,
  Database,
  RotateCcw,
} from 'lucide-react';
import type { Branch, Customer, CustomerRegistration, FileCategory, FileStorageKind, ManagedFile } from '../lib/types';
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

export interface SaveManagedFileInput {
  id?: string;
  branchId: string;
  name: string;
  category: FileCategory;
  mimeType: string;
  sizeBytes: number;
  storageKind: FileStorageKind;
  dataUrl: string;
  externalUrl: string;
  customerId: string;
  customerName: string;
  isActiveLogo: boolean;
  notes: string;
}

interface FileManagerViewProps {
  files: ManagedFile[];
  customers: Customer[];
  registrations: CustomerRegistration[];
  branches: Branch[];
  selectedBranchId: string;
  canManage: boolean;
  isSuperAdmin?: boolean;
  onSaveFile: (payload: SaveManagedFileInput) => Promise<void>;
  onSetActiveLogo: (file: ManagedFile) => Promise<void>;
  onDeleteFile: (id: string) => Promise<void>;
  onRestoreBackupFile?: (file: ManagedFile) => void;
}

const MAX_INLINE_DATA_URL_LEN = 250_000;

const CATEGORY_META: Record<
  FileCategory,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  logo: { label: 'Logo & Brand', icon: Star, tone: 'text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60' },
  customer_photo: { label: 'Foto Pelanggan', icon: ImageIcon, tone: 'text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60' },
  document: { label: 'Dokumen', icon: FileText, tone: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60' },
  config: { label: 'Konfigurasi', icon: FileCode2, tone: 'text-violet-700 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60' },
  backup: { label: 'Backup DB', icon: Database, tone: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60' },
  other: { label: 'Lainnya', icon: FileIcon, tone: 'text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800' },
};

const ALLOWED_INLINE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
]);

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isImageMime(mime: string, dataUrl?: string): boolean {
  if (mime.startsWith('image/')) return true;
  if (dataUrl && dataUrl.startsWith('data:image/')) return true;
  return false;
}

function safeExternalUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

function triggerDataUrlDownload(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename || 'berkas';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Compress images on canvas to fit Firestore document limits while keeping logo transparency when possible. */
async function compressImageFile(file: File, keepPng: boolean): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number }> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  // If already small PNG/WebP/JPEG/GIF, keep as-is to preserve crispness & transparency.
  if (rawUrl.length <= MAX_INLINE_DATA_URL_LEN && ALLOWED_INLINE_MIMES.has(file.type)) {
    return { dataUrl: rawUrl, mimeType: file.type, sizeBytes: file.size };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tidak didukung.'));
    el.src = rawUrl;
  });

  const maxDims = keepPng ? [700, 520, 380, 280] : [1100, 900, 720, 560];
  const qualities = [0.85, 0.72, 0.58, 0.45];

  for (const maxDim of maxDims) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    if (!keepPng) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    if (keepPng) {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= MAX_INLINE_DATA_URL_LEN) {
        return { dataUrl: pngUrl, mimeType: 'image/png', sizeBytes: Math.round((pngUrl.length * 3) / 4) };
      }
      const webpUrl = canvas.toDataURL('image/webp', 0.85);
      if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= MAX_INLINE_DATA_URL_LEN) {
        return { dataUrl: webpUrl, mimeType: 'image/webp', sizeBytes: Math.round((webpUrl.length * 3) / 4) };
      }
    } else {
      for (const q of qualities) {
        const jpgUrl = canvas.toDataURL('image/jpeg', q);
        if (jpgUrl.length <= MAX_INLINE_DATA_URL_LEN) {
          return { dataUrl: jpgUrl, mimeType: 'image/jpeg', sizeBytes: Math.round((jpgUrl.length * 3) / 4) };
        }
      }
    }
  }

  // Final fallback JPEG
  const scale = Math.min(1, 520 / Math.max(img.width, img.height, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Gagal memproses gambar.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const finalUrl = canvas.toDataURL('image/jpeg', 0.45);
  if (finalUrl.length > MAX_INLINE_DATA_URL_LEN) {
    throw new Error('Ukuran gambar masih terlalu besar. Gunakan resolusi lebih kecil atau mode Tautan Eksternal.');
  }
  return { dataUrl: finalUrl, mimeType: 'image/jpeg', sizeBytes: Math.round((finalUrl.length * 3) / 4) };
}

interface GalleryPhoto {
  id: string;
  title: string;
  subtitle: string;
  sourceLabel: 'Pelanggan' | 'Registrasi';
  branchId: string;
  dataUrl: string;
}

export function FileManagerView({
  files,
  customers,
  registrations,
  branches,
  selectedBranchId,
  canManage,
  isSuperAdmin = false,
  onSaveFile,
  onSetActiveLogo,
  onDeleteFile,
  onRestoreBackupFile,
}: FileManagerViewProps) {
  const [tab, setTab] = useState<'all' | FileCategory>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [search, setSearch] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<ManagedFile | null>(null);
  const [previewFile, setPreviewFile] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
    externalUrl: string;
    subtitle?: string;
    notes?: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedFile | null>(null);
  const [dragging, setDragging] = useState(false);

  // Form state
  const [branchId, setBranchId] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FileCategory>('document');
  const [storageKind, setStorageKind] = useState<FileStorageKind>('inline');
  const [mimeType, setMimeType] = useState('');
  const [sizeBytes, setSizeBytes] = useState(0);
  const [dataUrl, setDataUrl] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [isActiveLogo, setIsActiveLogo] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [processingFile, setProcessingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Unified customer & registration photo gallery (zero duplication in Firestore)
  const linkedPhotos = useMemo<GalleryPhoto[]>(() => {
    const out: GalleryPhoto[] = [];
    for (const c of customers) {
      if (c.photoDataUrl && c.photoDataUrl.startsWith('data:image/')) {
        out.push({
          id: `cust-${c.id}`,
          title: c.fullName,
          subtitle: c.pppoeUser || c.phone || 'Pelanggan',
          sourceLabel: 'Pelanggan',
          branchId: c.branchId,
          dataUrl: c.photoDataUrl,
        });
      }
    }
    for (const r of registrations) {
      if (r.photoDataUrl && r.photoDataUrl.startsWith('data:image/')) {
        out.push({
          id: `reg-${r.id}`,
          title: r.fullName,
          subtitle: `${r.regCode} · ${r.phone || '-'}`,
          sourceLabel: 'Registrasi',
          branchId: r.branchId,
          dataUrl: r.photoDataUrl,
        });
      }
    }
    return out;
  }, [customers, registrations]);

  const activeLogoFile = useMemo(
    () => files.find((f) => f.category === 'logo' && f.isActiveLogo && f.dataUrl.startsWith('data:image/')) || null,
    [files],
  );

  const inlineBytes = useMemo(
    () => files.reduce((acc, f) => acc + (f.storageKind === 'inline' ? f.sizeBytes || Math.round((f.dataUrl.length * 3) / 4) : 0), 0),
    [files],
  );

  const customerPhotoCount = useMemo(
    () => files.filter((f) => f.category === 'customer_photo').length + linkedPhotos.length,
    [files, linkedPhotos],
  );

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      if (tab !== 'all' && f.category !== tab) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.customerName.toLowerCase().includes(q) ||
        f.notes.toLowerCase().includes(q) ||
        CATEGORY_META[f.category].label.toLowerCase().includes(q)
      );
    });
  }, [files, tab, search]);

  const filteredLinkedPhotos = useMemo(() => {
    if (tab !== 'all' && tab !== 'customer_photo') return [];
    const q = search.trim().toLowerCase();
    return linkedPhotos.filter((p) => {
      if (!q) return true;
      return p.title.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q) || p.sourceLabel.toLowerCase().includes(q);
    });
  }, [linkedPhotos, tab, search]);

  const branchNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.name);
    return map;
  }, [branches]);

  function openCreate(defaultCat?: FileCategory) {
    setEditingFile(null);
    const initialBranch = selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '';
    setBranchId(initialBranch);
    setName('');
    const cat = defaultCat || (tab !== 'all' ? tab : 'document');
    setCategory(cat);
    setStorageKind('inline');
    setMimeType('');
    setSizeBytes(0);
    setDataUrl('');
    setExternalUrl('');
    setCustomerId('');
    setIsActiveLogo(cat === 'logo' && !activeLogoFile);
    setNotes('');
    setFormError('');
    setUploadOpen(true);
  }

  function openEdit(f: ManagedFile) {
    setEditingFile(f);
    setBranchId(f.branchId);
    setName(f.name);
    setCategory(f.category);
    setStorageKind(f.storageKind);
    setMimeType(f.mimeType);
    setSizeBytes(f.sizeBytes);
    setDataUrl(f.dataUrl);
    setExternalUrl(f.externalUrl);
    setCustomerId(f.customerId);
    setIsActiveLogo(f.isActiveLogo);
    setNotes(f.notes);
    setFormError('');
    setUploadOpen(true);
  }

  async function processPickedFile(file: File) {
    setFormError('');
    setProcessingFile(true);
    try {
      if (!name.trim()) {
        setName(file.name.slice(0, 140));
      }
      if (file.type.startsWith('image/')) {
        if (file.type === 'image/svg+xml') {
          throw new Error('Demi keamanan, gunakan format PNG, JPG, atau WebP (bukan SVG).');
        }
        const keepPng = file.type === 'image/png' || category === 'logo';
        const compressed = await compressImageFile(file, keepPng);
        setStorageKind('inline');
        setDataUrl(compressed.dataUrl);
        setMimeType(compressed.mimeType);
        setSizeBytes(compressed.sizeBytes);
        setExternalUrl('');
        return;
      }

      // Non-image files: allow PDF, TXT, CSV, JSON, RSC (as text/plain) inline if <= ~180KB
      let resolvedMime = file.type;
      const lower = file.name.toLowerCase();
      if (!resolvedMime && (lower.endsWith('.rsc') || lower.endsWith('.txt') || lower.endsWith('.conf') || lower.endsWith('.log'))) {
        resolvedMime = 'text/plain';
      } else if (!resolvedMime && lower.endsWith('.csv')) {
        resolvedMime = 'text/csv';
      } else if (!resolvedMime && lower.endsWith('.json')) {
        resolvedMime = 'application/json';
      } else if (!resolvedMime && lower.endsWith('.pdf')) {
        resolvedMime = 'application/pdf';
      }

      if (!ALLOWED_INLINE_MIMES.has(resolvedMime)) {
        throw new Error(
          'Format file ini belum didukung untuk unggahan langsung. Gunakan PNG/JPG/WebP/PDF/TXT/CSV/JSON/RSC atau pilih mode Tautan Eksternal.',
        );
      }

      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          // Ensure base64 header uses normalized allowed MIME (e.g. .rsc -> text/plain)
          const commaIdx = result.indexOf(',');
          if (commaIdx > 0) {
            resolve(`data:${resolvedMime};base64,${result.slice(commaIdx + 1)}`);
          } else {
            resolve(result);
          }
        };
        reader.onerror = () => reject(new Error('Gagal membaca isi berkas.'));
        reader.readAsDataURL(file);
      });

      if (rawDataUrl.length > MAX_INLINE_DATA_URL_LEN) {
        throw new Error(
          `Ukuran berkas (${formatBytes(file.size)}) melebihi batas simpan langsung (~180 KB). Silakan unggah ke cloud lalu simpan tautannya via mode Tautan Eksternal.`,
        );
      }

      setStorageKind('inline');
      setDataUrl(rawDataUrl);
      setMimeType(resolvedMime);
      setSizeBytes(file.size);
      setExternalUrl('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses berkas.');
    } finally {
      setProcessingFile(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!branchId) {
      setFormError('Pilih kantor cabang terlebih dahulu.');
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Nama berkas wajib diisi.');
      return;
    }
    if (storageKind === 'inline' && !dataUrl) {
      setFormError('Pilih berkas untuk diunggah atau ubah ke mode Tautan Eksternal.');
      return;
    }
    if (storageKind === 'link') {
      if (!/^https?:\/\/.+/i.test(externalUrl.trim())) {
        setFormError('Tautan eksternal harus diawali https:// atau http://.');
        return;
      }
    }

    const cust = customers.find((c) => c.id === customerId);
    setSaving(true);
    try {
      await onSaveFile({
        id: editingFile?.id,
        branchId,
        name: cleanName.slice(0, 140),
        category,
        mimeType: storageKind === 'inline' ? mimeType : (mimeType || 'link/external'),
        sizeBytes: storageKind === 'inline' ? sizeBytes : Number(sizeBytes) || 0,
        storageKind,
        dataUrl: storageKind === 'inline' ? dataUrl : '',
        externalUrl: storageKind === 'link' ? externalUrl.trim().slice(0, 500) : '',
        customerId: cust?.id || '',
        customerName: cust?.fullName || '',
        isActiveLogo: category === 'logo' && storageKind === 'inline' && isImageMime(mimeType, dataUrl) ? isActiveLogo : false,
        notes: notes.trim().slice(0, 300),
      });
      setUploadOpen(false);
    } finally {
      setSaving(false);
    }
  }

  const tabs: { key: 'all' | FileCategory; label: string; count: number }[] = [
    { key: 'all', label: 'Semua Berkas', count: files.length + linkedPhotos.length },
    { key: 'customer_photo', label: 'Foto Pelanggan', count: customerPhotoCount },
    { key: 'logo', label: 'Logo & Brand', count: files.filter((f) => f.category === 'logo').length },
    { key: 'document', label: 'Dokumen', count: files.filter((f) => f.category === 'document').length },
    { key: 'config', label: 'Konfigurasi', count: files.filter((f) => f.category === 'config').length },
    { key: 'backup', label: 'Backup DB', count: files.filter((f) => f.category === 'backup').length },
    { key: 'other', label: 'Lainnya', count: files.filter((f) => f.category === 'other').length },
  ];

  const totalShown = filteredFiles.length + filteredLinkedPhotos.length;

  return (
    <div className="space-y-5">
      <PageHeading
        title="File Manager"
        description="Pusat penyimpanan logo brand/cabang, foto pelanggan terpadu, dokumen kontrak, dan berkas konfigurasi jaringan."
        action={
          canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => openCreate('logo')} className={BTN_SECONDARY}>
                <Star className="w-4 h-4" />
                Unggah Logo
              </button>
              <button type="button" onClick={() => openCreate()} className={BTN_PRIMARY}>
                <Upload className="w-4 h-4" />
                Unggah Berkas
              </button>
            </div>
          )
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Berkas Tersimpan</div>
          <div className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
            {files.length}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            {files.filter((f) => f.storageKind === 'link').length} tautan eksternal
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Foto Pelanggan</div>
          <div className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
            {customerPhotoCount}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            {linkedPhotos.length} otomatis dari data pelanggan
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Logo Aktif Invoice</div>
          <div className="flex items-center gap-2 mt-1.5">
            {activeLogoFile ? (
              <>
                <img
                  src={activeLogoFile.dataUrl}
                  alt={activeLogoFile.name}
                  className="w-8 h-8 rounded object-contain bg-white border border-zinc-200 p-0.5 shrink-0"
                />
                <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 truncate">
                  {activeLogoFile.name}
                </span>
              </>
            ) : (
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Belum diatur (ikon bawaan)
              </span>
            )}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Penyimpanan Inline</span>
            <HardDrive className="w-3.5 h-3.5" />
          </div>
          <div className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
            {formatBytes(inlineBytes)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
            Batas ~180 KB per berkas langsung
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg overflow-x-auto max-w-full">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.key
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {t.label} <span className="font-mono text-[10px] opacity-70 ml-0.5">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama berkas, pelanggan..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>
          <div className="flex items-center p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Tampilan Grid"
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'grid' ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs' : 'text-zinc-500'}`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Tampilan Tabel"
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'table' ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs' : 'text-zinc-500'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {totalShown === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="Belum ada berkas"
          description="Unggah logo perusahaan/cabang (otomatis tampil di Invoice & PDF), foto dokumentasi pelanggan, dokumen PDF, atau tautan backup konfigurasi."
          action={
            canManage ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button type="button" onClick={() => openCreate('logo')} className={BTN_SECONDARY}>
                  <Star className="w-4 h-4" />
                  Unggah Logo Brand
                </button>
                <button type="button" onClick={() => openCreate()} className={BTN_PRIMARY}>
                  <Upload className="w-4 h-4" />
                  Unggah Berkas Pertama
                </button>
              </div>
            ) : undefined
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="space-y-6">
          {filteredFiles.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredFiles.map((f) => {
                const catMeta = CATEGORY_META[f.category];
                const CatIcon = catMeta.icon;
                const isImg = isImageMime(f.mimeType, f.dataUrl) && Boolean(f.dataUrl);
                const extHref = safeExternalUrl(f.externalUrl);
                return (
                  <div
                    key={f.id}
                    className={`bg-white dark:bg-zinc-900 border rounded-xl overflow-hidden flex flex-col transition-colors ${
                      f.isActiveLogo
                        ? 'border-teal-500 dark:border-teal-500/80 ring-1 ring-teal-500/20'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewFile({
                          name: f.name,
                          mimeType: f.mimeType,
                          sizeBytes: f.sizeBytes,
                          dataUrl: f.dataUrl,
                          externalUrl: extHref,
                          subtitle: `${catMeta.label} · ${branchNameMap.get(f.branchId) || f.branchId}`,
                          notes: f.notes,
                        })
                      }
                      className="h-36 bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-center relative overflow-hidden cursor-pointer group"
                    >
                      {isImg ? (
                        <img
                          src={f.dataUrl}
                          alt={f.name}
                          className={`w-full h-full ${f.category === 'logo' ? 'object-contain p-4 bg-white' : 'object-cover'} group-hover:scale-[1.03] transition-transform`}
                        />
                      ) : (
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${catMeta.tone}`}>
                          {f.storageKind === 'link' ? <Link2 className="w-6 h-6" /> : <CatIcon className="w-6 h-6" />}
                        </div>
                      )}
                      {f.isActiveLogo && (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          Logo Aktif
                        </span>
                      )}
                    </button>

                    <div className="p-3.5 flex-1 flex flex-col gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-50 truncate" title={f.name}>
                          {f.name}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                          {catMeta.label} · {f.storageKind === 'link' ? 'Tautan' : formatBytes(f.sizeBytes)}
                        </div>
                        {f.customerName && (
                          <div className="text-[11px] text-teal-700 dark:text-teal-400 truncate mt-0.5">
                            Pelanggan: {f.customerName}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-2 mt-auto border-t border-zinc-100 dark:border-zinc-800/80">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFile({
                                name: f.name,
                                mimeType: f.mimeType,
                                sizeBytes: f.sizeBytes,
                                dataUrl: f.dataUrl,
                                externalUrl: extHref,
                                subtitle: `${catMeta.label} · ${branchNameMap.get(f.branchId) || f.branchId}`,
                                notes: f.notes,
                              })
                            }
                            title="Pratinjau"
                            className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {f.dataUrl ? (
                            <button
                              type="button"
                              onClick={() => triggerDataUrlDownload(f.dataUrl, f.name)}
                              title="Unduh Berkas"
                              className="p-1.5 text-zinc-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          ) : extHref ? (
                            <a
                              href={extHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Buka Tautan"
                              className="p-1.5 text-zinc-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : null}
                        </div>

                        {canManage && (f.category !== 'backup' || isSuperAdmin) && (
                          <div className="flex items-center gap-0.5">
                            {f.category === 'backup' && isSuperAdmin && f.dataUrl && onRestoreBackupFile && (
                              <button
                                type="button"
                                onClick={() => onRestoreBackupFile(f)}
                                title="Pulihkan Database dari Backup Ini"
                                className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-md cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {f.category === 'logo' && isImg && !f.isActiveLogo && (
                              <button
                                type="button"
                                onClick={() => onSetActiveLogo(f)}
                                title="Jadikan Logo Aktif Invoice & PDF"
                                className="p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-md cursor-pointer"
                              >
                                <Star className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(f)}
                              title="Edit Metadata"
                              className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(f)}
                              title="Hapus Berkas"
                              className="p-1.5 text-zinc-500 hover:text-red-700 dark:text-zinc-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filteredLinkedPhotos.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-zinc-800 dark:text-zinc-200">
                  Galeri Foto Terhubung ({filteredLinkedPhotos.length})
                </h3>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Otomatis tampil dari data Pelanggan & Registrasi
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                {filteredLinkedPhotos.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewFile({
                          name: p.title,
                          mimeType: 'image/jpeg',
                          sizeBytes: Math.round((p.dataUrl.length * 3) / 4),
                          dataUrl: p.dataUrl,
                          externalUrl: '',
                          subtitle: `${p.sourceLabel} · ${p.subtitle}`,
                        })
                      }
                      className="h-32 bg-zinc-100 dark:bg-zinc-800 overflow-hidden cursor-pointer group"
                    >
                      <img
                        src={p.dataUrl}
                        alt={p.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                      />
                    </button>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 truncate">{p.title}</div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                          {p.sourceLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => triggerDataUrlDownload(p.dataUrl, `${p.title.replace(/\s+/g, '_')}.jpg`)}
                        title="Unduh Foto"
                        className="p-1.5 text-zinc-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left font-medium px-5 py-3">Nama Berkas</th>
                  <th className="text-left font-medium px-4 py-3">Kategori</th>
                  <th className="text-left font-medium px-4 py-3">Sumber / Cabang</th>
                  <th className="text-right font-medium px-4 py-3">Ukuran</th>
                  <th className="text-right font-medium px-5 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filteredFiles.map((f) => {
                  const catMeta = CATEGORY_META[f.category];
                  const isImg = isImageMime(f.mimeType, f.dataUrl) && Boolean(f.dataUrl);
                  const extHref = safeExternalUrl(f.externalUrl);
                  return (
                    <tr key={f.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {isImg ? (
                            <img
                              src={f.dataUrl}
                              alt={f.name}
                              className="w-9 h-9 rounded object-cover bg-white border border-zinc-200 shrink-0"
                            />
                          ) : (
                            <div className={`w-9 h-9 rounded flex items-center justify-center shrink-0 ${catMeta.tone}`}>
                              <catMeta.icon className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-50 truncate flex items-center gap-1.5">
                              {f.name}
                              {f.isActiveLogo && (
                                <span className="text-[10px] font-bold text-teal-700 dark:text-teal-400">(Logo Aktif)</span>
                              )}
                            </div>
                            {f.customerName && (
                              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                Pelanggan: {f.customerName}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {catMeta.label}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {branchNameMap.get(f.branchId) || f.branchId} · {f.storageKind === 'link' ? 'Tautan' : 'Inline'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                        {f.storageKind === 'link' ? 'Link' : formatBytes(f.sizeBytes)}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFile({
                                name: f.name,
                                mimeType: f.mimeType,
                                sizeBytes: f.sizeBytes,
                                dataUrl: f.dataUrl,
                                externalUrl: extHref,
                                subtitle: `${catMeta.label} · ${branchNameMap.get(f.branchId) || f.branchId}`,
                                notes: f.notes,
                              })
                            }
                            title="Pratinjau"
                            className="p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {f.dataUrl ? (
                            <button
                              type="button"
                              onClick={() => triggerDataUrlDownload(f.dataUrl, f.name)}
                              title="Unduh"
                              className="p-1.5 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          ) : extHref ? (
                            <a
                              href={extHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Buka Tautan"
                              className="p-1.5 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          ) : null}
                          {f.category === 'backup' && isSuperAdmin && f.dataUrl && onRestoreBackupFile && (
                            <button
                              type="button"
                              onClick={() => onRestoreBackupFile(f)}
                              title="Pulihkan Database dari Backup Ini"
                              className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-md cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && f.category === 'logo' && isImg && !f.isActiveLogo && (
                            <button
                              type="button"
                              onClick={() => onSetActiveLogo(f)}
                              title="Jadikan Logo Aktif"
                              className="p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-md cursor-pointer"
                            >
                              <Star className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && (f.category !== 'backup' || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={() => openEdit(f)}
                              title="Edit"
                              className="p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canManage && (f.category !== 'backup' || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(f)}
                              title="Hapus"
                              className="p-1.5 text-zinc-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredLinkedPhotos.map((p) => (
                  <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={p.dataUrl}
                          alt={p.title}
                          className="w-9 h-9 rounded object-cover border border-zinc-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-50 truncate">{p.title}</div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">{p.subtitle}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-300">Foto Pelanggan</td>
                    <td className="px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">Otomatis · {p.sourceLabel}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-500 tabular-nums">
                      {formatBytes(Math.round((p.dataUrl.length * 3) / 4))}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFile({
                              name: p.title,
                              mimeType: 'image/jpeg',
                              sizeBytes: Math.round((p.dataUrl.length * 3) / 4),
                              dataUrl: p.dataUrl,
                              externalUrl: '',
                              subtitle: `${p.sourceLabel} · ${p.subtitle}`,
                            })
                          }
                          title="Lihat Foto"
                          className="p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerDataUrlDownload(p.dataUrl, `${p.title.replace(/\s+/g, '_')}.jpg`)}
                          title="Unduh Foto"
                          className="p-1.5 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 rounded-md cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload / Edit Modal */}
      <Modal
        open={uploadOpen}
        title={editingFile ? 'Edit Berkas' : 'Unggah Berkas Baru'}
        onClose={() => setUploadOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FileCategory)}
                className={INPUT_CLASS}
              >
                <option value="logo">Logo & Brand (Invoice/PDF)</option>
                <option value="customer_photo">Foto Pelanggan</option>
                <option value="document">Dokumen (PDF/TXT/CSV)</option>
                <option value="config">Konfigurasi (RSC/JSON)</option>
                <option value="backup">Backup DB (JSON)</option>
                <option value="other">Lainnya</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Kantor Cabang</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                disabled={Boolean(editingFile)}
                className={INPUT_CLASS}
                required
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Nama Berkas</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Logo NusaNet Utama, KTP Budi, Backup MikroTik..."
              className={INPUT_CLASS}
              required
            />
          </div>

          {/* Storage Kind Switcher */}
          <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setStorageKind('inline')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                storageKind === 'inline'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Unggah File
            </button>
            <button
              type="button"
              onClick={() => setStorageKind('link')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                storageKind === 'link'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Tautan Eksternal
            </button>
          </div>

          {storageKind === 'inline' ? (
            <div className="space-y-3">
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
                  if (dropped) void processPickedFile(dropped);
                }}
                className={`border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
                  dragging
                    ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30'
                    : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.csv,.json,.rsc,.conf,.log"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) void processPickedFile(picked);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) void processPickedFile(picked);
                    e.target.value = '';
                  }}
                />

                {dataUrl && isImageMime(mimeType, dataUrl) ? (
                  <div className="space-y-2">
                    <img
                      src={dataUrl}
                      alt="Pratinjau"
                      className="max-h-36 mx-auto rounded-lg object-contain bg-white border border-zinc-200 p-1"
                    />
                    <div className="text-[11px] font-mono text-zinc-500">
                      {mimeType} · {formatBytes(sizeBytes)}
                    </div>
                  </div>
                ) : dataUrl ? (
                  <div className="space-y-1">
                    <FileText className="w-8 h-8 text-teal-700 dark:text-teal-400 mx-auto" />
                    <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Berkas siap disimpan ({formatBytes(sizeBytes)})
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">{mimeType}</div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Upload className="w-7 h-7 text-zinc-400 mx-auto" />
                    <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {processingFile ? 'Memproses berkas...' : 'Seret & lepas berkas ke sini, atau pilih tombol di bawah'}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Gambar (PNG/JPG/WebP, dikompresi otomatis) · PDF/TXT/CSV/JSON/RSC (maks ~180 KB)
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={processingFile}
                    className={BTN_SECONDARY}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Pilih File
                  </button>
                  {(category === 'customer_photo' || category === 'other') && (
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      disabled={processingFile}
                      className={BTN_SECONDARY}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Kamera
                    </button>
                  )}
                </div>
              </div>

              {category === 'logo' && dataUrl && isImageMime(mimeType, dataUrl) && (
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isActiveLogo}
                    onChange={(e) => setIsActiveLogo(e.target.checked)}
                    className="rounded border-zinc-300 text-teal-700 focus:ring-teal-600"
                  />
                  Jadikan sebagai Logo Aktif pada pratinjau Invoice & unduhan PDF
                </label>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className={LABEL_CLASS}>URL Berkas (https://)</label>
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://drive.google.com/... atau https://..."
                  className={INPUT_CLASS}
                  required
                />
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Cocok untuk file berukuran besar seperti backup MikroTik lengkap, dokumen kontrak panjang, atau arsip PDF.
              </div>
            </div>
          )}

          <div>
            <label className={LABEL_CLASS}>Terkait Pelanggan (Opsional)</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">— Tidak dikaitkan —</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.pppoeUser || c.phone || c.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL_CLASS}>Catatan (Opsional)</label>
            <textarea
              rows={2}
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Keterangan singkat isi berkas..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setUploadOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving || processingFile} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : editingFile ? 'Simpan Perubahan' : 'Simpan Berkas'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      {previewFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau ${previewFile.name}`}
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-zinc-900 dark:text-zinc-50 truncate">
                  {previewFile.name}
                </div>
                {previewFile.subtitle && (
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {previewFile.subtitle}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewFile.dataUrl && (
                  <button
                    type="button"
                    onClick={() => triggerDataUrlDownload(previewFile.dataUrl, previewFile.name)}
                    className={BTN_SECONDARY}
                  >
                    <Download className="w-4 h-4" />
                    Unduh
                  </button>
                )}
                {previewFile.externalUrl && (
                  <a
                    href={previewFile.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={BTN_PRIMARY}
                  >
                    <ExternalLink className="w-4 h-4" />
                    Buka Tautan
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto flex-1 bg-zinc-50 dark:bg-zinc-950/60 flex flex-col items-center justify-center min-h-[260px]">
              {previewFile.dataUrl && isImageMime(previewFile.mimeType, previewFile.dataUrl) ? (
                <img
                  src={previewFile.dataUrl}
                  alt={previewFile.name}
                  className="max-h-[65vh] max-w-full rounded-lg object-contain bg-white border border-zinc-200 dark:border-zinc-800"
                />
              ) : previewFile.dataUrl && previewFile.mimeType === 'application/pdf' ? (
                <object
                  data={previewFile.dataUrl}
                  type="application/pdf"
                  className="w-full h-[65vh] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white"
                >
                  <div className="text-center p-6 text-sm text-zinc-600 dark:text-zinc-300">
                    Pratinjau PDF tidak didukung di browser ini. Silakan klik tombol <strong>Unduh</strong>.
                  </div>
                </object>
              ) : (
                <div className="text-center space-y-2 p-6">
                  <FileText className="w-12 h-12 text-zinc-400 mx-auto" />
                  <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                    {previewFile.externalUrl ? 'Berkas tersimpan sebagai tautan eksternal' : previewFile.name}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                    {previewFile.mimeType || 'file'} · {formatBytes(previewFile.sizeBytes)}
                  </div>
                </div>
              )}
              {previewFile.notes && (
                <div className="w-full mt-4 p-3 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300">
                  {previewFile.notes}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Hapus Berkas?"
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Berkas <strong className="text-zinc-900 dark:text-zinc-50">{deleteTarget.name}</strong> akan dihapus permanen dari File Manager.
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
                  await onDeleteFile(id);
                }}
                className={BTN_DANGER}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
