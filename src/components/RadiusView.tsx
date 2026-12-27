import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Plus,
  RefreshCw,
  Copy,
  Check,
  Download,
  Edit3,
  Trash2,
  Terminal,
  Database,
  Server,
  Users,
  Layers,
} from 'lucide-react';
import type {
  Branch,
  Customer,
  MikrotikRouter,
  RadiusEngine,
  RadiusProfile,
  RadiusServer,
  RadiusServerStatus,
  RadiusSyncStatus,
  ServicePackage,
} from '../lib/types';
import { buildFreeRadiusSqlSync, buildMikrotikRadiusScript, downloadTextFile } from '../lib/format';
import {
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  PageHeading,
  StatusText,
} from './ui';

type RadiusTab = 'servers' | 'profiles' | 'accounts';

interface RadiusViewProps {
  servers: RadiusServer[];
  profiles: RadiusProfile[];
  packages: ServicePackage[];
  customers: Customer[];
  routers: MikrotikRouter[];
  branches: Branch[];
  selectedBranchId: string;
  canManage: boolean;
  onSaveServer: (
    payload: Omit<RadiusServer, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteServer: (id: string) => Promise<void>;
  onSaveProfile: (
    payload: Omit<RadiusProfile, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onSyncPackages: () => Promise<void>;
  onSeedSampleServers: () => Promise<void>;
}

const DEFAULT_SERVER_FORM = (branchId: string): Omit<RadiusServer, 'id' | 'createdAt' | 'updatedAt'> => ({
  branchId,
  name: '',
  host: '',
  authPort: 1812,
  acctPort: 1813,
  coaPort: 3799,
  nasIp: '',
  secretEnvKey: 'ENV_RADIUS_MAIN',
  engine: 'FreeRADIUS',
  status: 'online',
  lastSync: new Date().toISOString().slice(0, 16).replace('T', ' '),
  notes: '',
});

export function RadiusView({
  servers,
  profiles,
  packages,
  customers,
  routers,
  branches,
  selectedBranchId,
  canManage,
  onSaveServer,
  onDeleteServer,
  onSaveProfile,
  onSyncPackages,
  onSeedSampleServers,
}: RadiusViewProps) {
  const [tab, setTab] = useState<RadiusTab>('servers');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [editingServer, setEditingServer] = useState<RadiusServer | null>(null);
  const [serverForm, setServerForm] = useState<Omit<RadiusServer, 'id' | 'createdAt' | 'updatedAt'>>(
    DEFAULT_SERVER_FORM(selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || ''),
  );

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | undefined>(undefined);
  const [editingPkgName, setEditingPkgName] = useState('');
  const [profileForm, setProfileForm] = useState<Omit<RadiusProfile, 'id' | 'createdAt' | 'updatedAt'>>({
    branchId: '',
    packageId: '',
    groupName: '',
    mikrotikRateLimit: '',
    burstLimit: '',
    addressPool: 'pool-pppoe',
    framedProtocol: 'PPP',
    simultaneousUse: 1,
    sessionTimeoutSec: 0,
    idleTimeoutSec: 0,
    syncStatus: 'synced',
    lastSync: '',
  });

  const [scriptModal, setScriptModal] = useState<{ title: string; filename: string; content: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RadiusServer | null>(null);
  const [accountFilter, setAccountFilter] = useState<'all' | 'active' | 'isolated' | 'terminated'>('all');
  const [accountSearch, setAccountSearch] = useState('');

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);
  const routerMap = useMemo(() => new Map(routers.map((r) => [r.id, r])), [routers]);
  const packageMap = useMemo(() => new Map(packages.map((p) => [p.id, p])), [packages]);

  const profileByPackageId = useMemo(() => {
    const map = new Map<string, RadiusProfile>();
    for (const p of profiles) {
      map.set(p.packageId, p);
    }
    return map;
  }, [profiles]);

  const pppoeCustomers = useMemo(() => {
    return customers.filter((c) => c.serviceType !== 'hotspot' && Boolean(c.pppoeUser.trim()));
  }, [customers]);

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return pppoeCustomers.filter((c) => {
      if (accountFilter !== 'all' && c.status !== accountFilter) return false;
      if (!q) return true;
      const pkg = packageMap.get(c.packageId);
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.pppoeUser.toLowerCase().includes(q) ||
        (pkg?.name || '').toLowerCase().includes(q) ||
        (pkg?.mikrotikProfile || c.mikrotikProfile || '').toLowerCase().includes(q)
      );
    });
  }, [pppoeCustomers, accountFilter, accountSearch, packageMap]);

  const stats = useMemo(() => {
    const onlineServers = servers.filter((s) => s.status === 'online').length;
    const syncedProfiles = packages.filter((pkg) => profileByPackageId.get(pkg.id)?.syncStatus === 'synced').length;
    const readyAuth = pppoeCustomers.filter((c) => c.status === 'active').length;
    const isolatedCount = pppoeCustomers.filter((c) => c.status === 'isolated').length;
    return { onlineServers, syncedProfiles, readyAuth, isolatedCount };
  }, [servers, packages, profileByPackageId, pppoeCustomers]);

  const openAddServer = () => {
    setEditingServer(null);
    const defaultBranch = selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '';
    setServerForm(DEFAULT_SERVER_FORM(defaultBranch));
    setServerModalOpen(true);
  };

  const openEditServer = (s: RadiusServer) => {
    setEditingServer(s);
    setServerForm({
      branchId: s.branchId,
      name: s.name,
      host: s.host,
      authPort: s.authPort,
      acctPort: s.acctPort,
      coaPort: s.coaPort,
      nasIp: s.nasIp,
      secretEnvKey: s.secretEnvKey,
      engine: s.engine,
      status: s.status,
      lastSync: s.lastSync,
      notes: s.notes,
    });
    setServerModalOpen(true);
  };

  const submitServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveServer(
        {
          ...serverForm,
          name: serverForm.name.trim(),
          host: serverForm.host.trim(),
          nasIp: serverForm.nasIp.trim(),
          secretEnvKey: serverForm.secretEnvKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_') || 'ENV_RADIUS_MAIN',
          authPort: Number(serverForm.authPort) || 1812,
          acctPort: Number(serverForm.acctPort) || 1813,
          coaPort: Number(serverForm.coaPort) || 3799,
          lastSync: new Date().toISOString().slice(0, 16).replace('T', ' '),
          notes: serverForm.notes.trim(),
        },
        editingServer?.id,
      );
      setServerModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openEditProfile = (pkg: ServicePackage) => {
    const existing = profileByPackageId.get(pkg.id);
    setEditingProfileId(existing?.id);
    setEditingPkgName(pkg.name);
    setProfileForm({
      branchId: pkg.branchId,
      packageId: pkg.id,
      groupName: existing?.groupName || pkg.mikrotikProfile || pkg.name.replace(/\s+/g, '-'),
      mikrotikRateLimit: existing?.mikrotikRateLimit || `${pkg.uploadMbps}M/${pkg.downloadMbps}M`,
      burstLimit: existing?.burstLimit || '',
      addressPool: existing?.addressPool || 'pool-pppoe',
      framedProtocol: existing?.framedProtocol || 'PPP',
      simultaneousUse: existing?.simultaneousUse ?? 1,
      sessionTimeoutSec: existing?.sessionTimeoutSec ?? 0,
      idleTimeoutSec: existing?.idleTimeoutSec ?? 0,
      syncStatus: existing?.syncStatus || 'pending',
      lastSync: existing?.lastSync || '',
    });
    setProfileModalOpen(true);
  };

  const submitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile(
        {
          ...profileForm,
          groupName: profileForm.groupName.trim(),
          mikrotikRateLimit: profileForm.mikrotikRateLimit.trim(),
          burstLimit: profileForm.burstLimit.trim(),
          addressPool: profileForm.addressPool.trim(),
          framedProtocol: profileForm.framedProtocol.trim() || 'PPP',
          simultaneousUse: Math.max(1, Number(profileForm.simultaneousUse) || 1),
          sessionTimeoutSec: Math.max(0, Number(profileForm.sessionTimeoutSec) || 0),
          idleTimeoutSec: Math.max(0, Number(profileForm.idleTimeoutSec) || 0),
          syncStatus: 'synced',
          lastSync: new Date().toISOString().slice(0, 16).replace('T', ' '),
        },
        editingProfileId,
      );
      setProfileModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      await onSyncPackages();
    } finally {
      setSyncing(false);
    }
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    try {
      await onSeedSampleServers();
    } finally {
      setSeeding(false);
    }
  };

  const handleOpenMikrotikScript = (s: RadiusServer) => {
    const content = buildMikrotikRadiusScript({
      name: s.name,
      host: s.host,
      authPort: s.authPort,
      acctPort: s.acctPort,
      coaPort: s.coaPort,
      secretEnvKey: s.secretEnvKey,
      nasIp: s.nasIp,
      engine: s.engine,
    });
    setCopied(false);
    setScriptModal({
      title: `Script MikroTik RADIUS — ${s.name}`,
      filename: `radius-${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.rsc`,
      content,
    });
  };

  const handleOpenSqlExport = () => {
    const mergedProfiles = packages.map((pkg) => {
      const existing = profileByPackageId.get(pkg.id);
      return {
        groupName: existing?.groupName || pkg.mikrotikProfile || pkg.name.replace(/\s+/g, '-'),
        mikrotikRateLimit: existing?.mikrotikRateLimit || `${pkg.uploadMbps}M/${pkg.downloadMbps}M`,
        burstLimit: existing?.burstLimit || '',
        addressPool: existing?.addressPool || 'pool-pppoe',
        framedProtocol: existing?.framedProtocol || 'PPP',
        simultaneousUse: existing?.simultaneousUse ?? 1,
        sessionTimeoutSec: existing?.sessionTimeoutSec ?? 0,
        idleTimeoutSec: existing?.idleTimeoutSec ?? 0,
      };
    });

    const mappedCustomers = pppoeCustomers.map((c) => {
      const pkg = packageMap.get(c.packageId);
      const prof = pkg ? profileByPackageId.get(pkg.id) : undefined;
      return {
        pppoeUser: c.pppoeUser,
        status: c.status,
        ipAddress: c.ipAddress,
        profileName: prof?.groupName || pkg?.mikrotikProfile || c.mikrotikProfile || 'default',
        serviceType: c.serviceType,
      };
    });

    const sql = buildFreeRadiusSqlSync({
      servers: servers.map((s) => ({
        name: s.name,
        host: s.host,
        nasIp: s.nasIp,
        secretEnvKey: s.secretEnvKey,
        engine: s.engine,
      })),
      profiles: mergedProfiles,
      customers: mappedCustomers,
    });

    setCopied(false);
    setScriptModal({
      title: 'Ekspor SQL Sinkronisasi FreeRADIUS (MySQL)',
      filename: `freeradius-sync-${new Date().toISOString().slice(0, 10)}.sql`,
      content: sql,
    });
  };

  const copyScript = async () => {
    if (!scriptModal) return;
    try {
      await navigator.clipboard.writeText(scriptModal.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const statusTone = (status: RadiusServerStatus) =>
    status === 'online' ? 'success' : status === 'warning' ? 'warning' : 'danger';

  const statusLabel = (status: RadiusServerStatus) =>
    status === 'online' ? 'Online' : status === 'warning' ? 'Peringatan' : 'Offline';

  const syncTone = (status?: RadiusSyncStatus) =>
    status === 'synced' ? 'success' : status === 'error' ? 'danger' : 'warning';

  const syncLabel = (status?: RadiusSyncStatus) =>
    status === 'synced' ? 'Tersinkron' : status === 'error' ? 'Gagal' : 'Menunggu';

  return (
    <div className="space-y-6">
      <PageHeading
        title="RADIUS Server & PPPoE AAA"
        description="Kelola server FreeRADIUS / UserManager, sinkronkan profil kecepatan paket pelanggan ke radgroupreply, dan ekspor konfigurasi MikroTik."
        action={
          <>
            <button type="button" onClick={handleOpenSqlExport} className={BTN_SECONDARY}>
              <Database className="w-4 h-4" />
              Ekspor SQL FreeRADIUS
            </button>
            {canManage && tab === 'profiles' && (
              <button type="button" onClick={handleSyncAll} disabled={syncing} className={BTN_PRIMARY}>
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Menyinkronkan...' : 'Sinkronkan Semua Paket'}
              </button>
            )}
            {canManage && tab !== 'profiles' && (
              <button type="button" onClick={openAddServer} className={BTN_PRIMARY}>
                <Plus className="w-4 h-4" />
                Tambah Server
              </button>
            )}
          </>
        }
      />

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Server RADIUS Online</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 font-mono tabular-nums">
              {stats.onlineServers}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              / {servers.length} server
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Profil Paket Tersinkron</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-teal-700 dark:text-teal-400 font-mono tabular-nums">
              {stats.syncedProfiles}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
              / {packages.length} paket
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Akun PPPoE Siap Auth</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
              {stats.readyAuth}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">aktif</span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Akun Grup ISOLIR</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
              {stats.isolatedCount}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">64k/64k</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {[
          { key: 'servers' as RadiusTab, label: 'Server RADIUS / NAS', icon: Server, count: servers.length },
          { key: 'profiles' as RadiusTab, label: 'Sinkronisasi Paket', icon: Layers, count: packages.length },
          { key: 'accounts' as RadiusTab, label: 'Akun PPPoE', icon: Users, count: pppoeCustomers.length },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
              <span className="text-xs font-mono tabular-nums text-zinc-400 dark:text-zinc-500">({item.count})</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: RADIUS Servers */}
      {tab === 'servers' && (
        <>
          {servers.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="Belum ada Server RADIUS"
              description="Tambahkan endpoint FreeRADIUS atau UserManager MikroTik agar autentikasi PPPoE dan pembatasan kecepatan paket tersentralisasi."
              action={
                canManage ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={handleSeedSamples} disabled={seeding} className={BTN_SECONDARY}>
                      <RefreshCw className={`w-4 h-4 ${seeding ? 'animate-spin' : ''}`} />
                      {seeding ? 'Memuat...' : 'Muat Contoh RADIUS'}
                    </button>
                    <button type="button" onClick={openAddServer} className={BTN_PRIMARY}>
                      <Plus className="w-4 h-4" />
                      Tambah Server RADIUS
                    </button>
                  </div>
                ) : undefined
              }
            />
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 text-left text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      <th className="px-4 py-3">Server & Cabang</th>
                      <th className="px-4 py-3">Engine</th>
                      <th className="px-4 py-3">Host & Port (Auth/Acct/CoA)</th>
                      <th className="px-4 py-3">NAS IP / Secret Key</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Sinkron Terakhir</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {servers.map((s) => (
                      <tr key={s.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-50">{s.name}</div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">{branchMap.get(s.branchId) || s.branchId}</div>
                        </td>
                        <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300 font-medium whitespace-nowrap">{s.engine}</td>
                        <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                          <div className="text-zinc-900 dark:text-zinc-50 font-medium">{s.host}</div>
                          <div className="text-zinc-500 dark:text-zinc-400">
                            {s.authPort} / {s.acctPort} / CoA {s.coaPort}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                          <div>{s.nasIp || '-'}</div>
                          <div className="text-zinc-500 dark:text-zinc-400">{s.secretEnvKey}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusText tone={statusTone(s.status)} label={statusLabel(s.status)} />
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                          {s.lastSync || '-'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenMikrotikScript(s)}
                              className={BTN_SECONDARY}
                              title="Lihat script /radius MikroTik"
                            >
                              <Terminal className="w-3.5 h-3.5" />
                              Script .rsc
                            </button>
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditServer(s)}
                                  className="p-2 text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                                  aria-label={`Edit ${s.name}`}
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(s)}
                                  className="p-2 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                                  aria-label={`Hapus ${s.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-3 bg-zinc-50 dark:bg-zinc-800/60 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                Shared secret RADIUS tidak pernah disimpan dalam bentuk plaintext di database; aplikasi hanya merujuk variabel environment server (secretEnvKey).
              </div>
            </div>
          )}
        </>
      )}

      {/* Tab 2: Package Sync (radgroupreply) */}
      {tab === 'profiles' && (
        <>
          {packages.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="Belum ada paket internet"
              description="Tambahkan paket layanan pada menu Paket Internet terlebih dahulu untuk disinkronkan menjadi profil radgroupreply FreeRADIUS."
            />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-4 py-3">
                <span>
                  Setiap paket pelanggan dipetakan ke atribut <span className="font-mono text-zinc-900 dark:text-zinc-50">Mikrotik-Rate-Limit</span> (format RouterOS: <span className="font-mono">rx-rate/tx-rate</span> dari sisi router = upload/download pelanggan).
                </span>
                {canManage && (
                  <button type="button" onClick={handleSyncAll} disabled={syncing} className={BTN_SECONDARY}>
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    Sinkron Ulang
                  </button>
                )}
              </div>

              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 text-left text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                        <th className="px-4 py-3">Paket Internet</th>
                        <th className="px-4 py-3">Group RADIUS</th>
                        <th className="px-4 py-3">Mikrotik-Rate-Limit</th>
                        <th className="px-4 py-3">Framed-Pool</th>
                        <th className="px-4 py-3">Sim-Use</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Terakhir Sinkron</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {packages.map((pkg) => {
                        const prof = profileByPackageId.get(pkg.id);
                        const defaultRate = `${pkg.uploadMbps}M/${pkg.downloadMbps}M`;
                        const groupName = prof?.groupName || pkg.mikrotikProfile || pkg.name.replace(/\s+/g, '-');
                        return (
                          <tr key={pkg.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-zinc-900 dark:text-zinc-50">{pkg.name}</div>
                              <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                                ↓ {pkg.downloadMbps} Mbps / ↑ {pkg.uploadMbps} Mbps · {branchMap.get(pkg.branchId) || pkg.branchId}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-zinc-900 dark:text-zinc-50 font-medium whitespace-nowrap">
                              {groupName}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                              <div>{prof?.mikrotikRateLimit || defaultRate}</div>
                              {prof?.burstLimit && (
                                <div className="text-zinc-500 dark:text-zinc-400">burst: {prof.burstLimit}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {prof?.addressPool || 'pool-pppoe'}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums text-center">
                              {prof?.simultaneousUse ?? 1}
                            </td>
                            <td className="px-4 py-3">
                              <StatusText tone={syncTone(prof?.syncStatus)} label={syncLabel(prof?.syncStatus)} />
                            </td>
                            <td className="px-4 py-3 text-xs font-mono text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                              {prof?.lastSync || '-'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {canManage ? (
                                <button
                                  type="button"
                                  onClick={() => openEditProfile(pkg)}
                                  className={BTN_SECONDARY}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Atribut
                                </button>
                              ) : (
                                <span className="text-xs text-zinc-400 dark:text-zinc-500">Hanya lihat</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Tab 3: PPPoE Accounts (radusergroup) */}
      {tab === 'accounts' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <input
              type="text"
              value={accountSearch}
              onChange={(e) => setAccountSearch(e.target.value)}
              placeholder="Cari nama pelanggan, username PPPoE, atau grup..."
              className={`${INPUT_CLASS} sm:max-w-xs`}
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'all' as const, label: 'Semua' },
                { key: 'active' as const, label: 'Aktif' },
                { key: 'isolated' as const, label: 'ISOLIR' },
                { key: 'terminated' as const, label: 'Nonaktif (Reject)' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setAccountFilter(f.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    accountFilter === f.key
                      ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-600 dark:border-teal-500'
                      : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredAccounts.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Tidak ada akun PPPoE"
              description="Pelanggan dengan tipe koneksi PPPoE/Static akan otomatis terpetakan ke grup radusergroup FreeRADIUS."
            />
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 text-left text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      <th className="px-4 py-3">Pelanggan</th>
                      <th className="px-4 py-3">Username PPPoE</th>
                      <th className="px-4 py-3">Grup radusergroup</th>
                      <th className="px-4 py-3">Rate Limit</th>
                      <th className="px-4 py-3">Framed-IP</th>
                      <th className="px-4 py-3">Router / NAS</th>
                      <th className="px-4 py-3">Status Auth</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {filteredAccounts.map((c) => {
                      const pkg = packageMap.get(c.packageId);
                      const prof = pkg ? profileByPackageId.get(pkg.id) : undefined;
                      const router = c.mikrotikRouterId ? routerMap.get(c.mikrotikRouterId) : undefined;
                      const targetGroup =
                        c.status === 'isolated'
                          ? 'ISOLIR'
                          : c.status === 'terminated'
                          ? 'Auth-Type := Reject'
                          : prof?.groupName || pkg?.mikrotikProfile || c.mikrotikProfile || 'default';
                      const rateLimit =
                        c.status === 'isolated'
                          ? '64k/64k'
                          : c.status === 'terminated'
                          ? '-'
                          : prof?.mikrotikRateLimit || (pkg ? `${pkg.uploadMbps}M/${pkg.downloadMbps}M` : '-');

                      return (
                        <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-50">{c.fullName}</div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">{pkg?.name || c.packageName || '-'}</div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-zinc-900 dark:text-zinc-50 font-medium whitespace-nowrap">
                            {c.pppoeUser}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                            <span
                              className={
                                c.status === 'isolated'
                                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                  : c.status === 'terminated'
                                  ? 'text-red-700 dark:text-red-400 font-semibold'
                                  : 'text-teal-700 dark:text-teal-400 font-medium'
                              }
                            >
                              {targetGroup}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                            {rateLimit}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                            {c.ipAddress || 'Dinamis (Pool)'}
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                            {router ? router.name : branchMap.get(c.branchId) || '-'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusText
                              tone={
                                c.status === 'active'
                                  ? 'success'
                                  : c.status === 'isolated'
                                  ? 'warning'
                                  : 'danger'
                              }
                              label={
                                c.status === 'active'
                                  ? 'Accept'
                                  : c.status === 'isolated'
                                  ? 'Isolir'
                                  : 'Reject'
                              }
                            />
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
      )}

      {/* Modal: Add / Edit Server RADIUS */}
      <Modal
        open={serverModalOpen}
        title={editingServer ? `Edit Server RADIUS — ${editingServer.name}` : 'Tambah Server RADIUS'}
        onClose={() => setServerModalOpen(false)}
      >
        <form onSubmit={submitServer} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Cabang</label>
              <select
                required
                value={serverForm.branchId}
                onChange={(e) => setServerForm((f) => ({ ...f, branchId: e.target.value }))}
                className={INPUT_CLASS}
                disabled={Boolean(editingServer)}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Engine RADIUS</label>
              <select
                value={serverForm.engine}
                onChange={(e) => setServerForm((f) => ({ ...f, engine: e.target.value as RadiusEngine }))}
                className={INPUT_CLASS}
              >
                <option value="FreeRADIUS">FreeRADIUS</option>
                <option value="UserManager">UserManager</option>
                <option value="Custom RADIUS">Custom RADIUS</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Nama Server</label>
              <input
                required
                minLength={2}
                maxLength={100}
                value={serverForm.name}
                onChange={(e) => setServerForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="FreeRADIUS Pusat JKT"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Host / IP RADIUS</label>
              <input
                required
                minLength={3}
                maxLength={120}
                value={serverForm.host}
                onChange={(e) => setServerForm((f) => ({ ...f, host: e.target.value }))}
                placeholder="10.10.0.50"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={LABEL_CLASS}>Auth Port</label>
              <input
                type="number"
                required
                min={1}
                max={65535}
                value={serverForm.authPort}
                onChange={(e) => setServerForm((f) => ({ ...f, authPort: Number(e.target.value) }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Acct Port</label>
              <input
                type="number"
                required
                min={1}
                max={65535}
                value={serverForm.acctPort}
                onChange={(e) => setServerForm((f) => ({ ...f, acctPort: Number(e.target.value) }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>CoA Port</label>
              <input
                type="number"
                required
                min={1}
                max={65535}
                value={serverForm.coaPort}
                onChange={(e) => setServerForm((f) => ({ ...f, coaPort: Number(e.target.value) }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>NAS IP / Src-Address (Opsional)</label>
              <input
                maxLength={64}
                value={serverForm.nasIp}
                onChange={(e) => setServerForm((f) => ({ ...f, nasIp: e.target.value }))}
                placeholder="10.10.0.1"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Variabel Secret (.env Key)</label>
              <input
                required
                maxLength={64}
                value={serverForm.secretEnvKey}
                onChange={(e) => setServerForm((f) => ({ ...f, secretEnvKey: e.target.value }))}
                placeholder="ENV_RADIUS_JKT_01"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select
                value={serverForm.status}
                onChange={(e) =>
                  setServerForm((f) => ({ ...f, status: e.target.value as RadiusServerStatus }))
                }
                className={INPUT_CLASS}
              >
                <option value="online">Online</option>
                <option value="warning">Peringatan</option>
                <option value="offline">Offline</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Catatan</label>
              <input
                maxLength={240}
                value={serverForm.notes}
                onChange={(e) => setServerForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Sinkron PPPoE & CoA disconnect"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setServerModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : editingServer ? 'Simpan Perubahan' : 'Tambah Server'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit RADIUS Profile Attributes */}
      <Modal
        open={profileModalOpen}
        title={`Atribut radgroupreply — ${editingPkgName}`}
        onClose={() => setProfileModalOpen(false)}
      >
        <form onSubmit={submitProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Group Name (radgroupreply)</label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={profileForm.groupName}
                onChange={(e) => setProfileForm((f) => ({ ...f, groupName: e.target.value }))}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Mikrotik-Rate-Limit (rx/tx)</label>
              <input
                required
                maxLength={80}
                value={profileForm.mikrotikRateLimit}
                onChange={(e) => setProfileForm((f) => ({ ...f, mikrotikRateLimit: e.target.value }))}
                placeholder="10M/20M"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Burst Limit (Opsional)</label>
              <input
                maxLength={80}
                value={profileForm.burstLimit}
                onChange={(e) => setProfileForm((f) => ({ ...f, burstLimit: e.target.value }))}
                placeholder="15M/30M 8M/16M 10/10"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Framed-Pool (IP Pool MikroTik)</label>
              <input
                maxLength={64}
                value={profileForm.addressPool}
                onChange={(e) => setProfileForm((f) => ({ ...f, addressPool: e.target.value }))}
                placeholder="pool-pppoe"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={LABEL_CLASS}>Simultaneous-Use</label>
              <input
                type="number"
                required
                min={1}
                max={100}
                value={profileForm.simultaneousUse}
                onChange={(e) => setProfileForm((f) => ({ ...f, simultaneousUse: Number(e.target.value) }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Session Timeout (dtk)</label>
              <input
                type="number"
                min={0}
                max={31536000}
                value={profileForm.sessionTimeoutSec}
                onChange={(e) => setProfileForm((f) => ({ ...f, sessionTimeoutSec: Number(e.target.value) }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Idle Timeout (dtk)</label>
              <input
                type="number"
                min={0}
                max={864000}
                value={profileForm.idleTimeoutSec}
                onChange={(e) => setProfileForm((f) => ({ ...f, idleTimeoutSec: Number(e.target.value) }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setProfileModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : 'Simpan & Tandai Tersinkron'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Script / SQL Export Preview */}
      <Modal
        open={Boolean(scriptModal)}
        title={scriptModal?.title || ''}
        onClose={() => setScriptModal(null)}
        maxWidth="max-w-3xl"
      >
        {scriptModal && (
          <div className="space-y-4">
            <pre className="p-4 bg-zinc-950 text-zinc-100 border border-zinc-800 rounded-lg text-xs font-mono overflow-x-auto max-h-[55vh] whitespace-pre leading-relaxed">
              {scriptModal.content}
            </pre>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={copyScript} className={BTN_SECONDARY}>
                {copied ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Tersalin' : 'Salin'}
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(scriptModal.filename, scriptModal.content)}
                className={BTN_PRIMARY}
              >
                <Download className="w-4 h-4" />
                Unduh {scriptModal.filename}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Delete Server Confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Hapus Server RADIUS"
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Hapus konfigurasi server RADIUS <strong className="text-zinc-900 dark:text-zinc-50">{deleteTarget.name}</strong> ({deleteTarget.host})?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className={BTN_SECONDARY}>
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  await onDeleteServer(id);
                }}
                className={BTN_DANGER}
              >
                Hapus Server
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
