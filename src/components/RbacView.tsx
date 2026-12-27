import React, { useState } from 'react';
import { Plus, Shield, Pencil, Trash2, Users } from 'lucide-react';
import type { Branch, Role, UserAccount } from '../lib/types';
import { PERMISSION_CATALOG, PERMISSION_GROUPS, getDefaultRoleLabel } from '../lib/permissions';
import { PageHeading, StatusText, Modal, EmptyState, BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS, LABEL_CLASS } from './ui';

interface RbacViewProps {
  roles: Role[];
  users: UserAccount[];
  branches: Branch[];
  isSuperAdmin: boolean;
  onSaveRole: (payload: Omit<Role, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onDeleteRole: (id: string) => Promise<void>;
  onUpdateUserAccess: (user: UserAccount, roleId: string, branchIds: string[], status: UserAccount['status']) => Promise<void>;
}

export function RbacView({
  roles,
  users,
  branches,
  isSuperAdmin,
  onSaveRole,
  onDeleteRole,
  onUpdateUserAccess,
}: RbacViewProps) {
  const [tab, setTab] = useState<'roles' | 'users'>('roles');
  const [roleOpen, setRoleOpen] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | undefined>();
  const [roleForm, setRoleForm] = useState({
    name: '',
    description: '',
    branchScope: 'assigned' as Role['branchScope'],
    permissions: [] as string[],
    isSystem: false,
  });
  const [userTarget, setUserTarget] = useState<UserAccount | null>(null);
  const [userForm, setUserForm] = useState({
    roleId: 'viewer-pending',
    branchIds: [] as string[],
    status: 'active' as UserAccount['status'],
  });
  const [saving, setSaving] = useState(false);

  function openNewRole() {
    setEditingRoleId(undefined);
    setRoleForm({
      name: '',
      description: '',
      branchScope: 'assigned',
      permissions: ['dashboard.view', 'customers.view'],
      isSystem: false,
    });
    setRoleOpen(true);
  }

  function openEditRole(r: Role) {
    setEditingRoleId(r.id);
    setRoleForm({
      name: r.name,
      description: r.description,
      branchScope: r.branchScope,
      permissions: [...r.permissions],
      isSystem: r.isSystem,
    });
    setRoleOpen(true);
  }

  function togglePerm(key: string) {
    setRoleForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(key)
        ? prev.permissions.filter((k) => k !== key)
        : [...prev.permissions, key],
    }));
  }

  async function handleRoleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!roleForm.name.trim()) return;
    setSaving(true);
    try {
      await onSaveRole({ ...roleForm, name: roleForm.name.trim(), description: roleForm.description.trim() }, editingRoleId);
      setRoleOpen(false);
    } finally {
      setSaving(false);
    }
  }

  function openUserEdit(u: UserAccount) {
    setUserTarget(u);
    setUserForm({
      roleId: u.roleId,
      branchIds: [...u.branchIds],
      status: u.status,
    });
  }

  function toggleBranchForUser(id: string) {
    setUserForm((prev) => ({
      ...prev,
      branchIds: prev.branchIds.includes(id)
        ? prev.branchIds.filter((x) => x !== id)
        : [...prev.branchIds, id],
    }));
  }

  async function handleUserSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!userTarget) return;
    setSaving(true);
    try {
      await onUpdateUserAccess(userTarget, userForm.roleId, userForm.branchIds, userForm.status);
      setUserTarget(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="User & Custom Role Permissions"
        description="Buat role kustom dengan hak akses granular (billing, isolir, MikroTik, GenieACS, OLT, hotspot, WhatsApp) dan tugaskan operator ke satu atau beberapa kantor cabang."
        action={
          isSuperAdmin && tab === 'roles' ? (
            <button type="button" onClick={openNewRole} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Buat Custom Role
            </button>
          ) : undefined
        }
      />

      <div className="flex items-center gap-1 p-1 bg-zinc-200/70 dark:bg-zinc-800/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('roles')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            tab === 'roles' ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs' : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          Daftar Role &amp; Matriks Izin ({roles.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            tab === 'users' ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs' : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          Operator &amp; Penugasan Cabang ({users.length})
        </button>
      </div>

      {tab === 'roles' ? (
        roles.length === 0 ? (
          <EmptyState
            icon={Shield}
            title="Belum ada role kustom"
            description="Tambahkan role seperti Kasir Cabang, Teknisi NOC, atau Manajer Wilayah beserta daftar izinnya."
          />
        ) : (
          <div className="grid md:grid-cols-2 gap-5">
            {roles.map((r) => (
              <div key={r.id} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {r.branchScope === 'all' ? 'Seluruh Cabang' : 'Cabang Tertentu'} · {r.permissions.length} izin
                      </div>
                      <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5">{r.name}</h3>
                    </div>
                    <StatusText tone={r.isSystem ? 'info' : 'neutral'} label={r.isSystem ? 'Sistem' : 'Kustom'} />
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed">{r.description}</p>
                  <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/70 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {r.permissions.length === 0
                      ? 'Belum memiliki izin operasional.'
                      : r.permissions
                          .map((k) => PERMISSION_CATALOG.find((p) => p.key === k)?.label || k)
                          .join(' · ')}
                  </div>
                </div>
                {isSuperAdmin && (
                  <div className="flex justify-end gap-1 pt-2 border-t border-zinc-100 dark:border-zinc-800/70">
                    <button type="button" onClick={() => openEditRole(r)} className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer" title="Ubah Role">
                      <Pencil className="w-4 h-4" />
                    </button>
                    {!r.isSystem && (
                      <button type="button" onClick={() => onDeleteRole(r.id)} className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md cursor-pointer" title="Hapus Role">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          {!isSuperAdmin ? (
            <div className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Daftar seluruh operator hanya dapat dikelola oleh Super Admin Pusat.
            </div>
          ) : users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Belum ada akun operator"
              description="Operator baru otomatis muncul setelah mereka masuk dengan akun Google mereka."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="text-left font-medium px-5 py-3">Operator</th>
                    <th className="text-left font-medium px-4 py-3">Role</th>
                    <th className="text-left font-medium px-4 py-3">Akses Cabang</th>
                    <th className="text-left font-medium px-4 py-3">Status</th>
                    <th className="text-right font-medium px-5 py-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {users.map((u) => {
                    const roleObj = roles.find((r) => r.id === u.roleId);
                    const brLabels = u.branchIds
                      .map((id) => branches.find((b) => b.id === id)?.code || id)
                      .join(', ');
                    return (
                      <tr key={u.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                        <td className="px-5 py-3">
                          <div className="font-medium text-zinc-900 dark:text-zinc-50">{u.displayName}</div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 text-zinc-800 dark:text-zinc-100">{roleObj?.name || getDefaultRoleLabel(u.roleId)}</td>
                        <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400 font-mono">
                          {roleObj?.branchScope === 'all' ? 'Semua Cabang' : brLabels || 'Belum ditugaskan'}
                        </td>
                        <td className="px-4 py-3">
                          <StatusText tone={u.status === 'active' ? 'success' : 'danger'} label={u.status === 'active' ? 'Aktif' : 'Disuspend'} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button type="button" onClick={() => openUserEdit(u)} className={BTN_SECONDARY}>
                            Atur Akses
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Role Editor Modal */}
      <Modal open={roleOpen} title={editingRoleId ? 'Ubah Custom Role' : 'Buat Custom Role'} onClose={() => setRoleOpen(false)} maxWidth="max-w-3xl">
        <form onSubmit={handleRoleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Nama Role</label>
              <input type="text" value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} className={INPUT_CLASS} placeholder="Contoh: Teknisi Lapangan" required />
            </div>
            <div>
              <label className={LABEL_CLASS}>Cakupan Cabang</label>
              <select value={roleForm.branchScope} onChange={(e) => setRoleForm({ ...roleForm, branchScope: e.target.value as Role['branchScope'] })} className={INPUT_CLASS}>
                <option value="assigned">Hanya cabang yang ditugaskan</option>
                <option value="all">Seluruh kantor cabang</option>
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Deskripsi</label>
            <input type="text" value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} className={INPUT_CLASS} placeholder="Ringkasan tanggung jawab role ini" />
          </div>

          <div className="pt-2">
            <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 mb-3">
              Matriks Permission ({roleForm.permissions.length} dipilih)
            </div>
            <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
              {PERMISSION_GROUPS.map((group) => (
                <div key={group} className="border border-zinc-200 dark:border-zinc-800 rounded-lg p-3">
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">{group}</div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {PERMISSION_CATALOG.filter((p) => p.group === group).map((perm) => (
                      <label key={perm.key} className="flex items-start gap-2 text-xs cursor-pointer p-1.5 rounded hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
                        <input
                          type="checkbox"
                          checked={roleForm.permissions.includes(perm.key)}
                          onChange={() => togglePerm(perm.key)}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="font-medium text-zinc-900 dark:text-zinc-50 block">{perm.label}</span>
                          <span className="text-zinc-500 dark:text-zinc-400">{perm.description}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setRoleOpen(false)} className={BTN_SECONDARY}>Batal</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Menyimpan...' : 'Simpan Role'}</button>
          </div>
        </form>
      </Modal>

      {/* User Assignment Modal */}
      <Modal open={Boolean(userTarget)} title={userTarget ? `Atur Akses — ${userTarget.displayName}` : 'Atur Akses'} onClose={() => setUserTarget(null)}>
        {userTarget && (
          <form onSubmit={handleUserSubmit} className="space-y-4">
            <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">{userTarget.email}</div>
            <div>
              <label className={LABEL_CLASS}>Role Operator</label>
              <select value={userForm.roleId} onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })} className={INPUT_CLASS}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Status Akun</label>
              <select value={userForm.status} onChange={(e) => setUserForm({ ...userForm, status: e.target.value as UserAccount['status'] })} className={INPUT_CLASS}>
                <option value="active">Aktif</option>
                <option value="suspended">Disuspend</option>
              </select>
            </div>
            <div>
              <div className={LABEL_CLASS}>Penugasan Kantor Cabang</div>
              <div className="space-y-2 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 max-h-48 overflow-y-auto">
                {branches.length === 0 ? (
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">Tambahkan cabang terlebih dahulu.</div>
                ) : (
                  branches.map((b) => (
                    <label key={b.id} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={userForm.branchIds.includes(b.id)}
                        onChange={() => toggleBranchForUser(b.id)}
                      />
                      <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{b.code}</span>
                      <span className="text-zinc-900 dark:text-zinc-50">{b.name}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button type="button" onClick={() => setUserTarget(null)} className={BTN_SECONDARY}>Batal</button>
              <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Menyimpan...' : 'Simpan Akses'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
