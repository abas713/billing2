import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  RefreshCw,
  Search,
  Pencil,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  Users,
  CheckCircle2,
  Ban,
  Info,
} from 'lucide-react';
import type { Branch, Role, UserAccount } from '../lib/types';
import { PRESET_ROLES, getDefaultRoleLabel } from '../lib/permissions';
import {
  PageHeading,
  StatusText,
  Modal,
  EmptyState,
  BTN_PRIMARY,
  BTN_SECONDARY,
  BTN_DANGER,
  INPUT_CLASS,
  LABEL_CLASS,
} from './ui';

export interface SaveUserPayload {
  displayName: string;
  email: string;
  roleId: string;
  branchIds: string[];
  status: UserAccount['status'];
}

interface UsersViewProps {
  users: UserAccount[];
  roles: Role[];
  branches: Branch[];
  currentUserId: string;
  isSuperAdmin: boolean;
  onCreateUser: (payload: SaveUserPayload) => Promise<void>;
  onUpdateUser: (target: UserAccount, payload: SaveUserPayload) => Promise<void>;
  onDeleteUser: (target: UserAccount) => Promise<void>;
  onSyncPresetRoles: () => Promise<void>;
  onOpenRolesPage: () => void;
}

type LevelFilter = 'all' | 'super-admin' | 'admin' | 'marketing' | 'mitra' | 'teknisi' | 'other';

function classifyRole(roleId: string): LevelFilter {
  if (roleId === 'super-admin') return 'super-admin';
  if (roleId === 'admin' || roleId === 'branch-manager') return 'admin';
  if (roleId === 'marketing') return 'marketing';
  if (roleId === 'mitra') return 'mitra';
  if (roleId === 'teknisi' || roleId === 'noc-engineer') return 'teknisi';
  return 'other';
}

function getLevelAccent(roleId: string): string {
  switch (classifyRole(roleId)) {
    case 'super-admin':
      return 'text-teal-700 dark:text-teal-400 font-semibold';
    case 'admin':
      return 'text-sky-700 dark:text-sky-400 font-semibold';
    case 'marketing':
      return 'text-amber-700 dark:text-amber-400 font-semibold';
    case 'mitra':
      return 'text-emerald-700 dark:text-emerald-400 font-semibold';
    case 'teknisi':
      return 'text-violet-700 dark:text-violet-400 font-semibold';
    default:
      return 'text-zinc-700 dark:text-zinc-300 font-medium';
  }
}

export function UsersView({
  users,
  roles,
  branches,
  currentUserId,
  isSuperAdmin,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onSyncPresetRoles,
  onOpenRolesPage,
}: UsersViewProps) {
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [syncingRoles, setSyncingRoles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState<SaveUserPayload>({
    displayName: '',
    email: '',
    roleId: 'admin',
    branchIds: [],
    status: 'active',
  });

  // Merge existing DB roles with preset definitions so every requested level appears in dropdowns
  const availableRoleOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; branchScope: Role['branchScope']; synced: boolean }>();
    for (const r of roles) {
      map.set(r.id, { id: r.id, name: r.name, branchScope: r.branchScope, synced: true });
    }
    for (const p of PRESET_ROLES) {
      if (!map.has(p.id)) {
        map.set(p.id, { id: p.id, name: p.name, branchScope: p.branchScope, synced: false });
      }
    }
    return Array.from(map.values());
  }, [roles]);

  const missingPresetCount = useMemo(
    () => PRESET_ROLES.filter((p) => !roles.some((r) => r.id === p.id)).length,
    [roles],
  );

  const branchCodeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.code);
    return map;
  }, [branches]);

  const roleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of roles) map.set(r.id, r.name);
    return map;
  }, [roles]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (levelFilter !== 'all' && classifyRole(u.roleId) !== levelFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      const roleLabel = (roleNameMap.get(u.roleId) || getDefaultRoleLabel(u.roleId)).toLowerCase();
      const brStr = u.branchIds.map((id) => branchCodeMap.get(id) || id).join(' ').toLowerCase();
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        roleLabel.includes(q) ||
        brStr.includes(q)
      );
    });
  }, [users, levelFilter, statusFilter, search, roleNameMap, branchCodeMap]);

  const kpi = useMemo(() => {
    const active = users.filter((u) => u.status === 'active').length;
    const admins = users.filter((u) => ['super-admin', 'admin'].includes(classifyRole(u.roleId))).length;
    const field = users.filter((u) => ['marketing', 'mitra', 'teknisi'].includes(classifyRole(u.roleId))).length;
    return { total: users.length, active, admins, field };
  }, [users]);

  const selectedRoleOption = availableRoleOptions.find((r) => r.id === form.roleId);

  function openCreate() {
    setEditingUser(null);
    setFormError('');
    setForm({
      displayName: '',
      email: '',
      roleId: 'admin',
      branchIds: branches[0] ? [branches[0].id] : [],
      status: 'active',
    });
    setModalOpen(true);
  }

  function openEdit(u: UserAccount) {
    setEditingUser(u);
    setFormError('');
    setForm({
      displayName: u.displayName,
      email: u.email,
      roleId: u.roleId,
      branchIds: [...u.branchIds],
      status: u.status,
    });
    setModalOpen(true);
  }

  function toggleBranch(id: string) {
    setForm((prev) => ({
      ...prev,
      branchIds: prev.branchIds.includes(id)
        ? prev.branchIds.filter((x) => x !== id)
        : [...prev.branchIds, id],
    }));
  }

  async function handleSyncRolesClick() {
    setSyncingRoles(true);
    try {
      await onSyncPresetRoles();
    } finally {
      setSyncingRoles(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const displayName = form.displayName.trim();
    const email = form.email.trim().toLowerCase();

    if (displayName.length < 2) {
      setFormError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError('Format email tidak valid.');
      return;
    }

    setSaving(true);
    try {
      const payload: SaveUserPayload = {
        displayName: displayName.slice(0, 100),
        email: email.slice(0, 160),
        roleId: form.roleId,
        branchIds: selectedRoleOption?.branchScope === 'all' ? [] : form.branchIds.slice(0, 20),
        status: form.status,
      };
      if (editingUser) {
        await onUpdateUser(editingUser, payload);
      } else {
        await onCreateUser(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(u: UserAccount) {
    if (u.uid === currentUserId) return;
    await onUpdateUser(u, {
      displayName: u.displayName,
      email: u.email,
      roleId: u.roleId,
      branchIds: u.branchIds,
      status: u.status === 'active' ? 'suspended' : 'active',
    });
  }

  const tabs: { key: LevelFilter; label: string; count: number }[] = [
    { key: 'all', label: 'Semua', count: users.length },
    { key: 'super-admin', label: 'Super Admin', count: users.filter((u) => classifyRole(u.roleId) === 'super-admin').length },
    { key: 'admin', label: 'Admin', count: users.filter((u) => classifyRole(u.roleId) === 'admin').length },
    { key: 'marketing', label: 'Marketing', count: users.filter((u) => classifyRole(u.roleId) === 'marketing').length },
    { key: 'mitra', label: 'Mitra', count: users.filter((u) => classifyRole(u.roleId) === 'mitra').length },
    { key: 'teknisi', label: 'Teknisi', count: users.filter((u) => classifyRole(u.roleId) === 'teknisi').length },
    { key: 'other', label: 'Lainnya', count: users.filter((u) => classifyRole(u.roleId) === 'other').length },
  ];

  return (
    <div className="space-y-5">
      <PageHeading
        title="Manajemen User"
        description="Kelola akun pengguna yang tersinkron langsung ke database berdasarkan level akses: Super Admin, Admin, Marketing, Mitra, Teknisi, dan lainnya."
        action={
          isSuperAdmin ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSyncRolesClick}
                disabled={syncingRoles}
                className={BTN_SECONDARY}
              >
                <RefreshCw className={`w-4 h-4 ${syncingRoles ? 'animate-spin' : ''}`} />
                {syncingRoles ? 'Menyinkronkan...' : 'Sinkronkan Level Role'}
              </button>
              <button type="button" onClick={onOpenRolesPage} className={BTN_SECONDARY}>
                <ShieldCheck className="w-4 h-4" />
                Atur Izin Role
              </button>
              <button type="button" onClick={openCreate} className={BTN_PRIMARY}>
                <UserPlus className="w-4 h-4" />
                Tambah User
              </button>
            </div>
          ) : undefined
        }
      />

      {!isSuperAdmin ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
            Akses Khusus Super Admin
          </h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Daftar seluruh user, penambahan akun baru, serta penetapan level akses hanya dapat dikelola oleh Super Admin Pusat.
          </p>
        </div>
      ) : (
        <>
          {/* Sync preset banner if any standard level missing in Firestore */}
          {missingPresetCount > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 text-xs text-teal-900 dark:text-teal-200">
              <div className="flex items-start gap-2.5">
                <Info className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <span>
                  Terdapat <strong>{missingPresetCount} level role standar</strong> (Admin, Marketing, Mitra, Teknisi, dll.) yang belum tersinkron ke database role. Sinkronkan agar hak akses tiap level langsung aktif.
                </span>
              </div>
              <button
                type="button"
                onClick={handleSyncRolesClick}
                disabled={syncingRoles}
                className={BTN_PRIMARY}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingRoles ? 'animate-spin' : ''}`} />
                Sinkronkan Sekarang
              </button>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total User Database</div>
              <div className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
                {kpi.total}
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Akun Aktif</div>
              <div className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                {kpi.active}
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Super Admin &amp; Admin</div>
              <div className="font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 mt-1 tabular-nums">
                {kpi.admins}
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Marketing, Mitra &amp; Teknisi</div>
              <div className="font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 mt-1 tabular-nums">
                {kpi.field}
              </div>
            </div>
          </div>

          {/* Filters & Search */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg overflow-x-auto max-w-full">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setLevelFilter(t.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    levelFilter === t.key
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {t.label} <span className="font-mono text-[10px] opacity-70 ml-0.5">{t.count}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className={`${INPUT_CLASS} sm:w-40`}
              >
                <option value="all">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="suspended">Disuspend</option>
              </select>
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, email, cabang..."
                  className={`${INPUT_CLASS} pl-9`}
                />
              </div>
            </div>
          </div>

          {/* Users Table */}
          {filteredUsers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Belum ada user pada filter ini"
              description="Tambahkan akun user baru sesuai levelnya (Super Admin, Admin, Marketing, Mitra, Teknisi, atau custom role)."
              action={
                <button type="button" onClick={openCreate} className={BTN_PRIMARY}>
                  <UserPlus className="w-4 h-4" />
                  Tambah User
                </button>
              }
            />
          ) : (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="text-left font-medium px-5 py-3">User</th>
                      <th className="text-left font-medium px-4 py-3">Level / Role</th>
                      <th className="text-left font-medium px-4 py-3">Akses Cabang</th>
                      <th className="text-left font-medium px-4 py-3">Status</th>
                      <th className="text-right font-medium px-5 py-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {filteredUsers.map((u) => {
                      const roleObj = roles.find((r) => r.id === u.roleId);
                      const roleLabel = roleObj?.name || getDefaultRoleLabel(u.roleId);
                      const isSelf = u.uid === currentUserId;
                      const brLabels = u.branchIds.map((id) => branchCodeMap.get(id) || id).join(', ');
                      return (
                        <tr key={u.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-zinc-900 dark:text-zinc-50">
                                {u.displayName}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                                  Anda
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                              {u.email}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`text-xs ${getLevelAccent(u.roleId)}`}>
                              {roleLabel}
                            </span>
                            {roleObj && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {roleObj.permissions.length} izin aktif
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 font-mono">
                            {roleObj?.branchScope === 'all' || u.roleId === 'super-admin'
                              ? 'Semua Cabang'
                              : brLabels || 'Belum ditugaskan'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusText
                              tone={u.status === 'active' ? 'success' : 'danger'}
                              label={u.status === 'active' ? 'Aktif' : 'Disuspend'}
                            />
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(u)}
                                title="Edit User & Level"
                                className="p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(u)}
                                  title={u.status === 'active' ? 'Suspend User' : 'Aktifkan User'}
                                  className={`p-1.5 rounded-md cursor-pointer ${
                                    u.status === 'active'
                                      ? 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50'
                                      : 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                                  }`}
                                >
                                  {u.status === 'active' ? (
                                    <Ban className="w-4 h-4" />
                                  ) : (
                                    <CheckCircle2 className="w-4 h-4" />
                                  )}
                                </button>
                              )}
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(u)}
                                  title="Hapus User"
                                  className="p-1.5 text-zinc-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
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
        </>
      )}

      {/* Create / Edit User Modal */}
      <Modal
        open={modalOpen}
        title={editingUser ? `Edit User — ${editingUser.displayName}` : 'Tambah User Baru'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Nama Lengkap</label>
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                placeholder="Contoh: Andi Saputra"
                className={INPUT_CLASS}
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="andi@nusanet.id"
                className={`${INPUT_CLASS} font-mono`}
                required
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Level / Role Akses</label>
              <select
                value={form.roleId}
                onChange={(e) => setForm({ ...form, roleId: e.target.value })}
                className={INPUT_CLASS}
              >
                {availableRoleOptions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.synced ? '' : ' (belum disinkron)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Status Akun</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as UserAccount['status'] })}
                disabled={editingUser?.uid === currentUserId}
                className={INPUT_CLASS}
              >
                <option value="active">Aktif</option>
                <option value="suspended">Disuspend</option>
              </select>
            </div>
          </div>

          <div>
            <div className={LABEL_CLASS}>Penugasan Kantor Cabang</div>
            {selectedRoleOption?.branchScope === 'all' ? (
              <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/70 text-xs text-teal-800 dark:text-teal-300">
                Level <strong>{selectedRoleOption.name}</strong> otomatis memiliki akses ke <strong>seluruh kantor cabang</strong>.
              </div>
            ) : (
              <div className="space-y-2 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 max-h-44 overflow-y-auto">
                {branches.length === 0 ? (
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    Tambahkan kantor cabang terlebih dahulu.
                  </div>
                ) : (
                  branches.map((b) => (
                    <label key={b.id} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.branchIds.includes(b.id)}
                        onChange={() => toggleBranch(b.id)}
                      />
                      <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{b.code}</span>
                      <span className="text-zinc-900 dark:text-zinc-50">{b.name}</span>
                    </label>
                  ))
                )}
              </div>
            )}
          </div>

          {!editingUser && (
            <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Data user dan level akses langsung tersimpan di database (tanpa menyimpan password). Untuk masuk ke aplikasi, pemilik email dapat mendaftar atau login menggunakan Google/Email yang sama.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Menyimpan...' : editingUser ? 'Simpan Perubahan' : 'Simpan User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Hapus User dari Database?"
        onClose={() => setDeleteTarget(null)}
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Akun <strong className="text-zinc-900 dark:text-zinc-50">{deleteTarget.displayName}</strong>{' '}
              (<span className="font-mono text-xs">{deleteTarget.email}</span>) akan dihapus dari database hak akses.
            </p>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button type="button" onClick={() => setDeleteTarget(null)} className={BTN_SECONDARY}>
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = deleteTarget;
                  setDeleteTarget(null);
                  await onDeleteUser(target);
                }}
                className={BTN_DANGER}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus User
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
