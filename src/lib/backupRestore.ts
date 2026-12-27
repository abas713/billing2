export type BackupCollectionKey =
  | 'branches'
  | 'roles'
  | 'packages'
  | 'customers'
  | 'customer_registrations'
  | 'invoices'
  | 'ledger_entries'
  | 'mikrotik_routers'
  | 'radius_servers'
  | 'radius_profiles'
  | 'genieacs_devices'
  | 'olt_devices'
  | 'ftth_nodes'
  | 'ftth_links'
  | 'outage_tickets'
  | 'hotspot_batches'
  | 'whatsapp_templates'
  | 'app_settings';

export interface BackupCollectionMeta {
  key: BackupCollectionKey;
  label: string;
  group: 'Utama' | 'Jaringan' | 'Sistem';
  /** Timestamp fields managed by Firestore serverTimestamp() on restore. */
  timestamps: 'both' | 'createdOnly' | 'updatedOnly';
  hasCreatedBy: boolean;
  hasUpdatedBy?: boolean;
  stripPhotoField?: boolean;
}

/** Ordered by dependency so parent branches exist before branch-scoped documents. */
export const BACKUP_COLLECTIONS: BackupCollectionMeta[] = [
  { key: 'branches', label: 'Kantor Cabang', group: 'Sistem', timestamps: 'both', hasCreatedBy: true },
  { key: 'roles', label: 'Level & Custom Role', group: 'Sistem', timestamps: 'both', hasCreatedBy: false },
  { key: 'app_settings', label: 'Configuration (Profil & Gateway)', group: 'Sistem', timestamps: 'updatedOnly', hasCreatedBy: false, hasUpdatedBy: true },
  { key: 'packages', label: 'Paket Internet', group: 'Utama', timestamps: 'both', hasCreatedBy: false },
  { key: 'customers', label: 'Pelanggan & PPPoE', group: 'Utama', timestamps: 'both', hasCreatedBy: true, stripPhotoField: true },
  { key: 'customer_registrations', label: 'Registrasi Pelanggan', group: 'Utama', timestamps: 'both', hasCreatedBy: true, stripPhotoField: true },
  { key: 'invoices', label: 'Tagihan & Invoice', group: 'Utama', timestamps: 'both', hasCreatedBy: true },
  { key: 'ledger_entries', label: 'Pembukuan & Pajak', group: 'Utama', timestamps: 'both', hasCreatedBy: true },
  { key: 'outage_tickets', label: 'Gangguan Pelanggan', group: 'Utama', timestamps: 'both', hasCreatedBy: true },
  { key: 'mikrotik_routers', label: 'MikroTik Router', group: 'Jaringan', timestamps: 'both', hasCreatedBy: false },
  { key: 'radius_servers', label: 'RADIUS Server', group: 'Jaringan', timestamps: 'both', hasCreatedBy: false },
  { key: 'radius_profiles', label: 'RADIUS Profil', group: 'Jaringan', timestamps: 'both', hasCreatedBy: false },
  { key: 'genieacs_devices', label: 'GenieACS (TR-069)', group: 'Jaringan', timestamps: 'both', hasCreatedBy: false },
  { key: 'olt_devices', label: 'OLT & Port PON', group: 'Jaringan', timestamps: 'both', hasCreatedBy: false },
  { key: 'ftth_nodes', label: 'FTTH Nodes', group: 'Jaringan', timestamps: 'both', hasCreatedBy: true },
  { key: 'ftth_links', label: 'FTTH Links', group: 'Jaringan', timestamps: 'both', hasCreatedBy: true },
  { key: 'hotspot_batches', label: 'Batch Voucher Hotspot', group: 'Jaringan', timestamps: 'createdOnly', hasCreatedBy: true },
  { key: 'whatsapp_templates', label: 'Template WhatsApp', group: 'Jaringan', timestamps: 'updatedOnly', hasCreatedBy: false },
];

export const BACKUP_META_MAP = new Map<BackupCollectionKey, BackupCollectionMeta>(
  BACKUP_COLLECTIONS.map((c) => [c.key, c]),
);

export const MAX_FILE_MANAGER_BACKUP_DATA_URL_LEN = 740_000;

export interface BackupDocumentEntry {
  id: string;
  data: Record<string, unknown>;
}

export interface DatabaseBackupPayload {
  format: 'nusanet-billing-backup';
  version: 1;
  createdAt: string;
  createdBy: string;
  companyName: string;
  includePhotos: boolean;
  collections: Partial<Record<BackupCollectionKey, BackupDocumentEntry[]>>;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{2,128}$/;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return null;
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t === 'string' || t === 'number' || t === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }
  if (t === 'object') {
    const obj = value as Record<string, unknown>;
    // Skip Firestore Timestamp instances when serializing backup JSON
    if (typeof obj.toDate === 'function' || (typeof obj.seconds === 'number' && typeof obj.nanoseconds === 'number')) {
      return undefined;
    }
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (k === 'createdAt' || k === 'updatedAt' || k === 'initializedAt') continue;
      const sv = sanitizeValue(v, depth + 1);
      if (sv !== undefined) clean[k] = sv;
    }
    return clean;
  }
  return undefined;
}

export function serializeDocForBackup(
  raw: Record<string, unknown>,
  options: { stripPhotoField?: boolean; includePhotos: boolean },
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (UNSAFE_KEYS.has(k) || k === 'id' || k === 'createdAt' || k === 'updatedAt' || k === 'initializedAt') {
      continue;
    }
    if (options.stripPhotoField && !options.includePhotos && k === 'photoDataUrl') {
      continue;
    }
    const sv = sanitizeValue(v, 0);
    if (sv !== undefined) clean[k] = sv;
  }
  return clean;
}

/** UTF-8 safe base64 encoder for JSON backup strings saved into File Manager. */
export function encodeJsonToDataUrl(jsonText: string): string {
  const bytes = new TextEncoder().encode(jsonText);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return `data:application/json;base64,${btoa(binary)}`;
}

/** UTF-8 safe base64 decoder for JSON backup data URLs loaded from File Manager. */
export function decodeJsonFromDataUrl(dataUrl: string): string {
  const match = /^data:application\/json;base64,([A-Za-z0-9+/=]+)$/.exec((dataUrl || '').trim());
  if (!match) {
    throw new Error('Format berkas backup tidak valid (harus JSON base64).');
  }
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export function parseAndValidateBackupJson(jsonText: string): DatabaseBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('File JSON tidak dapat dibaca atau rusak.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Struktur file backup tidak valid.');
  }
  const root = parsed as Record<string, unknown>;
  if (root.format !== 'nusanet-billing-backup' || root.version !== 1) {
    throw new Error('Format backup tidak dikenali (pastikan berasal dari menu Backup NusaNet Billing).');
  }
  if (!root.collections || typeof root.collections !== 'object' || Array.isArray(root.collections)) {
    throw new Error('Data koleksi pada file backup tidak ditemukan.');
  }

  const rawCols = root.collections as Record<string, unknown>;
  const collections: Partial<Record<BackupCollectionKey, BackupDocumentEntry[]>> = {};
  let totalValidDocs = 0;

  for (const meta of BACKUP_COLLECTIONS) {
    const list = rawCols[meta.key];
    if (!Array.isArray(list)) continue;
    const entries: BackupDocumentEntry[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' ? rec.id.trim() : '';
      if (!VALID_ID_REGEX.test(id)) continue;
      if (!rec.data || typeof rec.data !== 'object' || Array.isArray(rec.data)) continue;
      const cleanData = serializeDocForBackup(rec.data as Record<string, unknown>, {
        stripPhotoField: false,
        includePhotos: true,
      });
      entries.push({ id, data: cleanData });
      totalValidDocs++;
    }
    if (entries.length > 0) {
      collections[meta.key] = entries;
    }
  }

  if (totalValidDocs === 0) {
    throw new Error('File backup tidak berisi dokumen valid yang dapat dipulihkan.');
  }

  return {
    format: 'nusanet-billing-backup',
    version: 1,
    createdAt: typeof root.createdAt === 'string' ? root.createdAt : '',
    createdBy: typeof root.createdBy === 'string' ? root.createdBy : '',
    companyName: typeof root.companyName === 'string' ? root.companyName : 'NusaNet Billing',
    includePhotos: Boolean(root.includePhotos),
    collections,
  };
}

export function summarizeBackup(payload: DatabaseBackupPayload): {
  totalCollections: number;
  totalDocs: number;
  counts: Array<{ key: BackupCollectionKey; label: string; count: number }>;
} {
  const counts: Array<{ key: BackupCollectionKey; label: string; count: number }> = [];
  let totalDocs = 0;
  for (const meta of BACKUP_COLLECTIONS) {
    const arr = payload.collections[meta.key];
    if (arr && arr.length > 0) {
      counts.push({ key: meta.key, label: meta.label, count: arr.length });
      totalDocs += arr.length;
    }
  }
  return { totalCollections: counts.length, totalDocs, counts };
}

export function formatBackupBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
