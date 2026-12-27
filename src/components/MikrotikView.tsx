import React, { useMemo, useState } from 'react';
import {
  Plus,
  Router,
  Trash2,
  Pencil,
  RefreshCw,
  Download,
  Upload,
  Copy,
  Check,
  Search,
} from 'lucide-react';
import type { Branch, Customer, MikrotikRouter, ServicePackage } from '../lib/types';
import {
  buildMikrotikPppoeSyncScript,
  downloadTextFile,
  parseMikrotikPppoeExport,
  type ParsedPppoeSecret,
} from '../lib/format';
import {
  PageHeading,
  StatusText,
  Modal,
  EmptyState,
  BTN_PRIMARY,
  BTN_SECONDARY,
  INPUT_CLASS,
  LABEL_CLASS,
} from './ui';

interface MikrotikViewProps {
  routers: MikrotikRouter[];
  customers: Customer[];
  packages: ServicePackage[];
  branches: Branch[];
  selectedBranchId: string;
  canManage: boolean;
  onSaveRouter: (
    payload: Omit<MikrotikRouter, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteRouter: (id: string) => Promise<void>;
  onSyncCustomers: (routerId: string | 'all', customerIds?: string[]) => Promise<void>;
  onImportPppoeCustomers: (routerId: string, secrets: ParsedPppoeSecret[]) => Promise<void>;
}

export function MikrotikView({
  routers,
  customers,
  packages,
  branches,
  selectedBranchId,
  canManage,
  onSaveRouter,
  onDeleteRouter,
  onSyncCustomers,
  onImportPppoeCustomers,
}: MikrotikViewProps) {
  const [activeTab, setActiveTab] = useState<'routers' | 'sync'>('routers');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState('');

  const [scriptModal, setScriptModal] = useState<{ title: string; content: string; filename: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importRouterId, setImportRouterId] = useState('');
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);

  const [form, setForm] = useState({
    branchId: '',
    name: '',
    host: '',
    apiPort: 8728,
    rosVersion: '7.16.1',
    apiUser: 'nusanet_api',
    secretEnvKey: 'ENV_MIKROTIK_CORE',
    mode: 'both' as MikrotikRouter['mode'],
    status: 'online' as MikrotikRouter['status'],
    activePppoe: 0,
    activeHotspot: 0,
    cpuPercent: 18,
  });

  const pkgById = useMemo(() => {
    const m = new Map<string, ServicePackage>();
    packages.forEach((p) => m.set(p.id, p));
    return m;
  }, [packages]);

  const routerById = useMemo(() => {
    const m = new Map<string, MikrotikRouter>();
    routers.forEach((r) => m.set(r.id, r));
    return m;
  }, [routers]);

  const resolveRouterForCustomer = (c: Customer): MikrotikRouter | undefined => {
    if (c.mikrotikRouterId && routerById.has(c.mikrotikRouterId)) {
      return routerById.get(c.mikrotikRouterId);
    }
    return (
      routers.find((r) => r.branchId === c.branchId && r.mode !== 'hotspot') ||
      routers.find((r) => r.branchId === c.branchId)
    );
  };

  const resolveProfileForCustomer = (c: Customer): string => {
    if (c.status === 'isolated') return 'ISOLIR';
    if (c.mikrotikProfile) return c.mikrotikProfile;
    const pkg = pkgById.get(c.packageId);
    return pkg?.mikrotikProfile || 'default';
  };

  const syncSummary = useMemo(() => {
    const pppoeCustomers = customers.filter((c) => Boolean(c.pppoeUser.trim()));
    const synced = pppoeCustomers.filter((c) => c.mikrotikSyncStatus === 'synced').length;
    const pending = pppoeCustomers.length - synced;
    return { total: pppoeCustomers.length, synced, pending };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.pppoeUser.toLowerCase().includes(q) ||
        c.ipAddress.toLowerCase().includes(q)
      );
    });
  }, [customers, search]);

  const parsedPreview = useMemo(() => parseMikrotikPppoeExport(importText), [importText]);
  const existingPppoeSet = useMemo(
    () => new Set(customers.map((c) => c.pppoeUser.trim().toLowerCase()).filter(Boolean)),
    [customers],
  );
  const newSecretsCount = parsedPreview.filter(
    (s) => !existingPppoeSet.has(s.name.toLowerCase()),
  ).length;

  function openCreate() {
    setEditingId(undefined);
    setForm({
      branchId: selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '',
      name: '',
      host: '10.10.1.1',
      apiPort: 8728,
      rosVersion: '7.16.1',
      apiUser: 'nusanet_api',
      secretEnvKey: 'ENV_MIKROTIK_CORE',
      mode: 'both',
      status: 'online',
      activePppoe: 0,
      activeHotspot: 0,
      cpuPercent: 18,
    });
    setModalOpen(true);
  }

  function openEdit(r: MikrotikRouter) {
    setEditingId(r.id);
    setForm({
      branchId: r.branchId,
      name: r.name,
      host: r.host,
      apiPort: r.apiPort,
      rosVersion: r.rosVersion,
      apiUser: r.apiUser,
      secretEnvKey: r.secretEnvKey,
      mode: r.mode,
      status: r.status,
      activePppoe: r.activePppoe,
      activeHotspot: r.activeHotspot,
      cpuPercent: r.cpuPercent,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.host.trim() || !form.branchId) return;
    setSaving(true);
    try {
      await onSaveRouter(
        {
          ...form,
          name: form.name.trim(),
          host: form.host.trim(),
          apiUser: form.apiUser.trim(),
          secretEnvKey: form.secretEnvKey.trim().toUpperCase(),
        },
        editingId,
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncAll(routerId: string | 'all', customerIds?: string[]) {
    setSyncing(true);
    try {
      await onSyncCustomers(routerId, customerIds);
    } finally {
      setSyncing(false);
    }
  }

  function openExportScript(router?: MikrotikRouter) {
    const targetCustomers = (router
      ? customers.filter((c) => resolveRouterForCustomer(c)?.id === router.id)
      : customers
    ).filter((c) => Boolean(c.pppoeUser.trim()));

    const rName = router ? router.name : 'Semua Router Cabang';
    const content = buildMikrotikPppoeSyncScript({
      routerName: rName,
      customers: targetCustomers.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        pppoeUser: c.pppoeUser,
        serviceType: c.serviceType,
        status: c.status,
        ipAddress: c.ipAddress,
        profileName: resolveProfileForCustomer(c),
      })),
    });
    const safeName = rName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    setCopied(false);
    setScriptModal({
      title: `Script Sinkronisasi PPPoE — ${rName}`,
      content,
      filename: `sync-pppoe-${safeName}.rsc`,
    });
  }

  async function handleCopyScript() {
    if (!scriptModal) return;
    await navigator.clipboard.writeText(scriptModal.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function handleConfirmImport() {
    const toImport = parsedPreview.filter((s) => !existingPppoeSet.has(s.name.toLowerCase()));
    if (!importRouterId || toImport.length === 0) return;
    setImporting(true);
    try {
      await onImportPppoeCustomers(importRouterId, toImport);
      setImportModalOpen(false);
      setImportText('');
    } finally {
      setImporting(false);
    }
  }

  const branchCode = (id: string) => branches.find((b) => b.id === id)?.code || id;

  return (
    <div className="space-y-5">
      <PageHeading
        title="MikroTik RouterOS & Sinkronisasi"
        description="Kelola endpoint API MikroTik per cabang dan sinkronkan akun PPPoE pelanggan melalui metadata sinkronisasi, skrip RouterOS .rsc, serta impor backup secret."
        action={
          canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openExportScript()}
                disabled={syncSummary.total === 0}
                className={BTN_SECONDARY}
              >
                <Download className="w-4 h-4" />
                Ekspor Script .rsc
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportRouterId(routers[0]?.id || '');
                  setImportText('');
                  setImportModalOpen(true);
                }}
                disabled={routers.length === 0}
                className={BTN_SECONDARY}
              >
                <Upload className="w-4 h-4" />
                Impor Secret
              </button>
              <button
                type="button"
                onClick={openCreate}
                disabled={branches.length === 0}
                className={BTN_PRIMARY}
              >
                <Plus className="w-4 h-4" />
                Tambah Router
              </button>
            </div>
          )
        }
      />

      {/* Sync Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Router Terdaftar</div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {routers.length}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {routers.filter((r) => r.status === 'online').length} online
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Pelanggan PPPoE</div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {syncSummary.total}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">Siap dipetakan ke secret</div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Tersinkron</div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {syncSummary.synced}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">Profile &amp; router cocok</div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Perlu Sinkron</div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
              syncSummary.pending > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {syncSummary.pending}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">Belum disinkronkan</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('routers')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'routers'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Daftar Router ({routers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'sync'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Sinkronisasi Pelanggan ({customers.length})
          </button>
        </div>

        {activeTab === 'sync' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, PPPoE, IP..."
                className={`${INPUT_CLASS} pl-8 py-1.5 text-xs`}
              />
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => void handleSyncAll('all')}
                disabled={syncing || routers.length === 0 || syncSummary.total === 0}
                className={BTN_PRIMARY}
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Menyinkronkan...' : 'Sinkronkan Semua'}
              </button>
            )}
          </div>
        )}
      </div>

      {activeTab === 'routers' ? (
        routers.length === 0 ? (
          <EmptyState
            icon={Router}
            title="Belum ada router MikroTik"
            description="Daftarkan router distribusi atau NAS hotspot per cabang untuk sinkronisasi PPPoE dan voucher."
          />
        ) : (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Router &amp; Cabang</th>
                    <th className="text-left font-medium px-4 py-3">Host / Port API</th>
                    <th className="text-left font-medium px-4 py-3">ROS / Ref Secret</th>
                    <th className="text-left font-medium px-4 py-3">Status</th>
                    <th className="text-right font-medium px-4 py-3">Pelanggan</th>
                    <th className="text-right font-medium px-4 py-3">PPPoE</th>
                    <th className="text-right font-medium px-4 py-3">CPU</th>
                    {canManage && <th className="text-right font-medium px-5 py-3">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {routers.map((r) => {
                    const linkedCount = customers.filter(
                      (c) => c.pppoeUser.trim() && resolveRouterForCustomer(c)?.id === r.id,
                    ).length;
                    return (
                      <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                        <td className="px-5 py-3">
                          <div className="font-medium text-zinc-900 dark:text-zinc-50">{r.name}</div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">
                            {branchCode(r.branchId)} · {r.mode.toUpperCase()}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-zinc-800 dark:text-zinc-100 whitespace-nowrap">
                          {r.host}:{r.apiPort}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          <div className="text-zinc-700 dark:text-zinc-300">v{r.rosVersion}</div>
                          <div className="text-zinc-500 dark:text-zinc-400">{r.secretEnvKey}</div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusText
                            tone={
                              r.status === 'online'
                                ? 'success'
                                : r.status === 'warning'
                                  ? 'warning'
                                  : 'danger'
                            }
                            label={
                              r.status === 'online'
                                ? 'Online'
                                : r.status === 'warning'
                                  ? 'Beban Tinggi'
                                  : 'Offline'
                            }
                          />
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                          {linkedCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                          {r.activePppoe}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-50">
                          {r.cpuPercent}%
                        </td>
                        {canManage && (
                          <td className="px-5 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => void handleSyncAll(r.id)}
                                disabled={syncing || linkedCount === 0}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 rounded-md cursor-pointer disabled:opacity-40"
                                title="Sinkronkan pelanggan ke router ini"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                                Sinkron
                              </button>
                              <button
                                type="button"
                                onClick={() => openExportScript(r)}
                                disabled={linkedCount === 0}
                                className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer disabled:opacity-40"
                                title="Unduh script .rsc router ini"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(r)}
                                className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                                title="Edit Router"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteRouter(r.id)}
                                className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                                title="Hapus Router"
                              >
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
        )
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            {filteredCustomers.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Belum ada pelanggan untuk disinkronkan.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Pelanggan</th>
                    <th className="text-left font-medium px-4 py-3">Username PPPoE / IP</th>
                    <th className="text-left font-medium px-4 py-3">Router Target</th>
                    <th className="text-left font-medium px-4 py-3">Profile RouterOS</th>
                    <th className="text-left font-medium px-4 py-3">Status Layanan</th>
                    <th className="text-left font-medium px-4 py-3">Sinkronisasi</th>
                    {canManage && <th className="text-right font-medium px-5 py-3">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredCustomers.map((c) => {
                    const targetRouter = resolveRouterForCustomer(c);
                    const targetProfile = resolveProfileForCustomer(c);
                    const isSynced = c.mikrotikSyncStatus === 'synced';
                    return (
                      <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                        <td className="px-5 py-3">
                          <div className="font-medium text-zinc-900 dark:text-zinc-50">{c.fullName}</div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">{branchCode(c.branchId)}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          <div className="text-zinc-800 dark:text-zinc-100">{c.pppoeUser || <span className="text-zinc-400 dark:text-zinc-500">Belum diisi</span>}</div>
                          <div className="text-zinc-500 dark:text-zinc-400">{c.ipAddress || '-'}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {targetRouter ? (
                            targetRouter.name
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400">Belum ada router</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                          <span
                            className={
                              c.status === 'isolated' ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-zinc-800 dark:text-zinc-100'
                            }
                          >
                            {targetProfile}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusText
                            tone={
                              c.status === 'active'
                                ? 'success'
                                : c.status === 'isolated'
                                  ? 'danger'
                                  : 'neutral'
                            }
                            label={
                              c.status === 'active'
                                ? 'Aktif'
                                : c.status === 'isolated'
                                  ? 'Terisolir'
                                  : c.status === 'pending'
                                    ? 'Pending'
                                    : 'Nonaktif'
                            }
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusText
                            tone={isSynced ? 'success' : 'warning'}
                            label={isSynced ? 'Tersinkron' : 'Perlu Sinkron'}
                          />
                          {c.mikrotikLastSync && (
                            <div className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500 mt-0.5">
                              {c.mikrotikLastSync}
                            </div>
                          )}
                        </td>
                        {canManage && (
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                targetRouter && void handleSyncAll(targetRouter.id, [c.id])
                              }
                              disabled={syncing || !targetRouter || !c.pppoeUser.trim()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-md cursor-pointer disabled:opacity-40"
                            >
                              <RefreshCw className="w-3 h-3" /> Sinkron
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="px-5 py-2.5 bg-zinc-50 dark:bg-zinc-800/60 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400">
            Menyinkronkan dari dashboard akan memetakan router &amp; profile setiap pelanggan serta memperbarui status sinkron. Untuk mendorong langsung ke RouterOS fisik, gunakan tombol <strong>Ekspor Script .rsc</strong> atau modul <strong>MikrotikService.php</strong> pada paket PHP &amp; MySQL.
          </div>
        </div>
      )}

      {/* Add / Edit Router Modal */}
      <Modal
        open={modalOpen}
        title={editingId ? 'Ubah Konfigurasi Router' : 'Tambah Router MikroTik'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Cabang</label>
              <select
                value={form.branchId}
                disabled={Boolean(editingId)}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className={INPUT_CLASS}
                required
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Nama Router</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={INPUT_CLASS}
                placeholder="CCR2004-JKT-CORE"
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Host / IP VPN</label>
              <input
                type="text"
                value={form.host}
                onChange={(e) => setForm({ ...form, host: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Port API</label>
              <input
                type="number"
                min={1}
                max={65535}
                value={form.apiPort}
                onChange={(e) => setForm({ ...form, apiPort: Number(e.target.value) })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>User API</label>
              <input
                type="text"
                value={form.apiUser}
                onChange={(e) => setForm({ ...form, apiUser: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Kunci Env Password</label>
              <input
                type="text"
                value={form.secretEnvKey}
                onChange={(e) => setForm({ ...form, secretEnvKey: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
                placeholder="ENV_MIKROTIK_CORE"
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Versi RouterOS</label>
              <input
                type="text"
                value={form.rosVersion}
                onChange={(e) => setForm({ ...form, rosVersion: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Mode Layanan</label>
              <select
                value={form.mode}
                onChange={(e) => setForm({ ...form, mode: e.target.value as MikrotikRouter['mode'] })}
                className={INPUT_CLASS}
              >
                <option value="both">PPPoE &amp; Hotspot</option>
                <option value="pppoe">PPPoE Saja</option>
                <option value="hotspot">Hotspot Saja</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Sesi PPPoE Aktif</label>
              <input
                type="number"
                min={0}
                value={form.activePppoe}
                onChange={(e) => setForm({ ...form, activePppoe: Number(e.target.value) })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Sesi Hotspot Aktif</label>
              <input
                type="number"
                min={0}
                value={form.activeHotspot}
                onChange={(e) => setForm({ ...form, activeHotspot: Number(e.target.value) })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>CPU Load (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.cpuPercent}
                onChange={(e) => setForm({ ...form, cpuPercent: Number(e.target.value) })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as MikrotikRouter['status'] })}
                className={INPUT_CLASS}
              >
                <option value="online">Online</option>
                <option value="warning">Beban Tinggi</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : 'Simpan Router'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Export .rsc Script Modal */}
      <Modal
        open={Boolean(scriptModal)}
        title={scriptModal?.title || 'Ekspor Script MikroTik'}
        onClose={() => setScriptModal(null)}
        maxWidth="max-w-3xl"
      >
        <p className="text-xs text-zinc-600 dark:text-zinc-400 mb-3">
          Tempel atau impor file <span className="font-mono">.rsc</span> ini melalui Winbox / Terminal RouterOS untuk menyinkronkan akun PPPoE, profile paket, dan status isolir secara aman.
        </p>
        <pre className="p-4 bg-zinc-950 text-zinc-100 border border-zinc-800 rounded-lg text-[11px] font-mono overflow-x-auto max-h-80 leading-relaxed">
          {scriptModal?.content}
        </pre>
        <div className="flex flex-wrap justify-end gap-2 mt-4">
          <button type="button" onClick={() => void handleCopyScript()} className={BTN_SECONDARY}>
            {copied ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Disalin' : 'Salin Script'}
          </button>
          <button
            type="button"
            onClick={() =>
              scriptModal && downloadTextFile(scriptModal.filename, scriptModal.content)
            }
            className={BTN_PRIMARY}
          >
            <Download className="w-4 h-4" />
            Unduh {scriptModal?.filename}
          </button>
        </div>
      </Modal>

      {/* Import from RouterOS .rsc Export Modal */}
      <Modal
        open={importModalOpen}
        title="Impor Pelanggan dari Export /ppp secret"
        onClose={() => setImportModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Jalankan perintah <span className="font-mono bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 rounded">/ppp secret export</span> pada terminal MikroTik Anda, lalu tempel hasilnya di bawah untuk mengimpor pelanggan baru yang belum terdaftar.
          </p>
          <div>
            <label className={LABEL_CLASS}>Pilih Router Asal</label>
            <select
              value={importRouterId}
              onChange={(e) => setImportRouterId(e.target.value)}
              className={INPUT_CLASS}
            >
              {routers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({branchCode(r.branchId)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL_CLASS}>Output Export /ppp secret</label>
            <textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className={`${INPUT_CLASS} font-mono text-xs`}
              placeholder={'add name="pelanggan01" profile="PROF-20M" remote-address="10.20.1.50" service=pppoe comment="Pak Hendra"'}
            />
          </div>
          {parsedPreview.length > 0 && (
            <div className="p-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-300">
              Terdeteksi <strong>{parsedPreview.length}</strong> akun PPPoE:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">{newSecretsCount} baru</strong> akan diimpor,{' '}
              {parsedPreview.length - newSecretsCount} sudah ada di billing.
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className={BTN_SECONDARY}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmImport()}
              disabled={importing || !importRouterId || newSecretsCount === 0}
              className={BTN_PRIMARY}
            >
              <Upload className="w-4 h-4" />
              {importing ? 'Mengimpor...' : `Impor ${newSecretsCount} Pelanggan Baru`}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
