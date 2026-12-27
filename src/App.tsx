import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  Users,
  Receipt,
  Package,
  Router,
  Radio,
  Server,
  Waypoints,
  AlertTriangle,
  Ticket,
  MessageSquare,
  Building2,
  Shield,
  ShieldCheck,
  FileCode2,
  LogOut,
  Menu,
  X,
  RefreshCw,
  Mail,
  UserPlus,
  UserCog,
  FolderOpen,
  BookOpen,
  Settings,
  DatabaseBackup,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  logOut,
  OperationType,
  resendVerificationEmail,
  testConnection,
} from './lib/firebase';
import { BOOTSTRAP_ADMIN_EMAIL, ALL_PERMISSION_KEYS, PRESET_ROLES, getDefaultRoleLabel } from './lib/permissions';
import { formatRupiah, getCurrentPeriod, slugId, type ParsedPppoeSecret } from './lib/format';
import { initializeDemoDataset } from './lib/seedData';
import type {
  AppConfiguration,
  Branch,
  Customer,
  CustomerRegistration,
  FtthLink,
  FtthNode,
  GenieAcsDevice,
  HotspotBatch,
  Invoice,
  LedgerEntry,
  ManagedFile,
  MikrotikRouter,
  NavSection,
  OltDevice,
  OutageTicket,
  RadiusProfile,
  RadiusServer,
  Role,
  ServicePackage,
  TicketStatus,
  UserAccount,
  WhatsAppLog,
  WhatsAppTemplate,
} from './lib/types';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { CustomersView } from './components/CustomersView';
import { RegistrationsView, type ApproveRegistrationInput } from './components/RegistrationsView';
import { InvoicesView } from './components/InvoicesView';
import { AccountingView, type SaveLedgerEntryInput } from './components/AccountingView';
import { PackagesView } from './components/PackagesView';
import { MikrotikView } from './components/MikrotikView';
import { RadiusView } from './components/RadiusView';
import { GenieAcsView } from './components/GenieAcsView';
import { OltView } from './components/OltView';
import { FtthMapView } from './components/FtthMapView';
import { TicketsView } from './components/TicketsView';
import { HotspotView } from './components/HotspotView';
import { WhatsAppView } from './components/WhatsAppView';
import { BranchesView } from './components/BranchesView';
import { UsersView, type SaveUserPayload } from './components/UsersView';
import { RbacView } from './components/RbacView';
import { FileManagerView, type SaveManagedFileInput } from './components/FileManagerView';
import {
  BackupRestoreView,
  type RestoreOptions,
  type RestoreResultSummary,
} from './components/BackupRestoreView';
import { ConfigurationView, type SaveAppConfigInput } from './components/ConfigurationView';
import { PhpKitView } from './components/PhpKitView';
import {
  BACKUP_COLLECTIONS,
  serializeDocForBackup,
  type BackupCollectionKey,
  type DatabaseBackupPayload,
} from './lib/backupRestore';
import { ToastNotice } from './components/ui';
import { ThemeToggle } from './components/ThemeToggle';

interface NavGroup {
  label: string;
  items: { key: NavSection; label: string; icon: React.ComponentType<{ className?: string }>; perm?: string }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Utama',
    items: [
      { key: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard, perm: 'dashboard.view' },
      { key: 'registrations', label: 'Registrasi Pelanggan', icon: UserPlus, perm: 'customers.view' },
      { key: 'customers', label: 'Pelanggan & PPPoE', icon: Users, perm: 'customers.view' },
      { key: 'tickets', label: 'Gangguan Pelanggan', icon: AlertTriangle, perm: 'tickets.view' },
      { key: 'invoices', label: 'Tagihan & Invoice', icon: Receipt, perm: 'invoices.view' },
      { key: 'accounting', label: 'Pembukuan & Pajak', icon: BookOpen, perm: 'invoices.view' },
      { key: 'packages', label: 'Paket Internet', icon: Package, perm: 'packages.view' },
    ],
  },
  {
    label: 'Jaringan & Integrasi',
    items: [
      { key: 'mikrotik', label: 'MikroTik Router', icon: Router, perm: 'mikrotik.view' },
      { key: 'radius', label: 'RADIUS Server', icon: ShieldCheck, perm: 'radius.view' },
      { key: 'genieacs', label: 'GenieACS (TR-069)', icon: Radio, perm: 'genieacs.view' },
      { key: 'olt', label: 'OLT & Port PON', icon: Server, perm: 'olt.view' },
      { key: 'ftth', label: 'Peta FTTH & Monitor', icon: Waypoints, perm: 'ftth.view' },
      { key: 'hotspot', label: 'Voucher Hotspot', icon: Ticket, perm: 'hotspot.view' },
      { key: 'whatsapp', label: 'WhatsApp Gateway', icon: MessageSquare, perm: 'whatsapp.view' },
    ],
  },
  {
    label: 'Administrasi',
    items: [
      { key: 'branches', label: 'Kantor Cabang', icon: Building2 },
      { key: 'users', label: 'Manajemen User', icon: UserCog },
      { key: 'rbac', label: 'User & Custom Role', icon: Shield },
      { key: 'files', label: 'File Manager', icon: FolderOpen, perm: 'customers.view' },
      { key: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
      { key: 'config', label: 'Configuration', icon: Settings },
      { key: 'phpkit', label: 'Struktur PHP & MySQL', icon: FileCode2, perm: 'phpkit.export' },
    ],
  },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [registrations, setRegistrations] = useState<CustomerRegistration[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [routers, setRouters] = useState<MikrotikRouter[]>([]);
  const [radiusServers, setRadiusServers] = useState<RadiusServer[]>([]);
  const [radiusProfiles, setRadiusProfiles] = useState<RadiusProfile[]>([]);
  const [cpes, setCpes] = useState<GenieAcsDevice[]>([]);
  const [olts, setOlts] = useState<OltDevice[]>([]);
  const [ftthNodes, setFtthNodes] = useState<FtthNode[]>([]);
  const [ftthLinks, setFtthLinks] = useState<FtthLink[]>([]);
  const [tickets, setTickets] = useState<OutageTicket[]>([]);
  const [hotspotBatches, setHotspotBatches] = useState<HotspotBatch[]>([]);
  const [waTemplates, setWaTemplates] = useState<WhatsAppTemplate[]>([]);
  const [waLogs, setWaLogs] = useState<WhatsAppLog[]>([]);
  const [managedFiles, setManagedFiles] = useState<ManagedFile[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [appConfig, setAppConfig] = useState<AppConfiguration | null>(null);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<ManagedFile | null>(null);

  const [section, setSection] = useState<NavSection>('dashboard');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [focusCustomerId, setFocusCustomerId] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [, setVerifyTick] = useState(0);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
    });
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      unsub();
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  const isBootstrapAdmin = Boolean(
    fbUser && fbUser.emailVerified && fbUser.email === BOOTSTRAP_ADMIN_EMAIL,
  );

  const isSuperAdmin = useMemo(() => {
    if (isBootstrapAdmin) return true;
    return profile?.roleId === 'super-admin' && profile?.status === 'active';
  }, [isBootstrapAdmin, profile]);

  const currentRole = useMemo(() => {
    if (isSuperAdmin) {
      return roles.find((r) => r.id === 'super-admin') || {
        id: 'super-admin',
        name: 'Super Admin Pusat',
        description: '',
        branchScope: 'all' as const,
        permissions: ALL_PERMISSION_KEYS,
        isSystem: true,
      };
    }
    return roles.find((r) => r.id === profile?.roleId) || null;
  }, [isSuperAdmin, roles, profile]);

  const hasPerm = useCallback(
    (perm?: string) => {
      if (!perm) return true;
      if (isSuperAdmin) return true;
      if (!profile || profile.status !== 'active') return false;
      return Boolean(currentRole?.permissions.includes(perm));
    },
    [isSuperAdmin, profile, currentRole],
  );

  const branchQueryConstraint = useCallback(
    (branchFilter: string, assignedIds: string[]) => {
      if (isSuperAdmin) {
        return branchFilter !== 'all' ? [where('branchId', '==', branchFilter)] : [];
      }
      if (branchFilter !== 'all' && assignedIds.includes(branchFilter)) {
        return [where('branchId', '==', branchFilter)];
      }
      const bounded = assignedIds.slice(0, 10);
      return [where('branchId', 'in', bounded)];
    },
    [isSuperAdmin],
  );

  const fetchScopedCollection = useCallback(
    async <T extends { id: string }>(
      colName: string,
      branchFilter: string,
      assignedIds: string[],
      maxRows = 100,
    ): Promise<T[]> => {
      if (!isSuperAdmin && assignedIds.length === 0) return [];
      try {
        const constraints = [...branchQueryConstraint(branchFilter, assignedIds), limit(maxRows)];
        const snap = await getDocs(query(collection(db, colName), ...constraints));
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colName);
      }
    },
    [branchQueryConstraint, isSuperAdmin],
  );

  const loadWorkspaceData = useCallback(
    async (user: User, branchFilter: string) => {
      if (!user.emailVerified) return;
      setLoadingData(true);
      try {
        // 1. Load or bootstrap own user profile
        const userRef = doc(db, 'users', user.uid);
        let userDocData: UserAccount | null = null;
        try {
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            userDocData = { id: snap.id, ...(snap.data() as Omit<UserAccount, 'id'>) };
          } else {
            const initPayload =
              user.email === BOOTSTRAP_ADMIN_EMAIL
                ? {
                    uid: user.uid,
                    email: user.email || '',
                    displayName: user.displayName || 'Admin Pusat',
                    roleId: 'super-admin',
                    branchIds: [],
                    status: 'active' as const,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  }
                : {
                    uid: user.uid,
                    email: user.email || '',
                    displayName: user.displayName || user.email?.split('@')[0] || 'Operator Baru',
                    roleId: 'viewer-pending',
                    branchIds: [],
                    status: 'active' as const,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  };
            await setDoc(userRef, initPayload);
            userDocData = {
              id: user.uid,
              uid: initPayload.uid,
              email: initPayload.email,
              displayName: initPayload.displayName,
              roleId: initPayload.roleId,
              branchIds: initPayload.branchIds,
              status: initPayload.status,
            };
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }
        setProfile(userDocData);

        const superFlag =
          user.email === BOOTSTRAP_ADMIN_EMAIL ||
          (userDocData?.roleId === 'super-admin' && userDocData?.status === 'active');
        const assignedIds = userDocData?.branchIds || [];

        // 2. Load roles & branches
        let roleRows: Role[] = [];
        try {
          const snap = await getDocs(query(collection(db, 'roles'), limit(30)));
          roleRows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Role, 'id'>) }));
        } catch {
          roleRows = [];
        }
        setRoles(roleRows);

        let branchRows: Branch[] = [];
        if (superFlag) {
          const snap = await getDocs(query(collection(db, 'branches'), limit(50)));
          branchRows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Branch, 'id'>) }));
        } else if (assignedIds.length > 0) {
          const snap = await getDocs(
            query(collection(db, 'branches'), where(documentId(), 'in', assignedIds.slice(0, 10)), limit(20)),
          );
          branchRows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Branch, 'id'>) }));
        }
        setBranches(branchRows);

        if (superFlag) {
          const userSnap = await getDocs(query(collection(db, 'users'), limit(100)));
          setUsers(userSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserAccount, 'id'>) })));
        } else {
          setUsers(userDocData ? [userDocData] : []);
        }

        // 3. Load branch-scoped domain data if allowed
        if (!superFlag && assignedIds.length === 0) {
          setPackages([]);
          setRegistrations([]);
          setCustomers([]);
          setInvoices([]);
          setRouters([]);
          setRadiusServers([]);
          setRadiusProfiles([]);
          setCpes([]);
          setOlts([]);
          setFtthNodes([]);
          setFtthLinks([]);
          setTickets([]);
          setHotspotBatches([]);
          setWaTemplates([]);
          setWaLogs([]);
          setManagedFiles([]);
          setLedgerEntries([]);
          setAppConfig(null);
          return;
        }

        const effectiveFilter = superFlag ? branchFilter : branchFilter === 'all' ? 'all' : branchFilter;
        const [pkg, regs, cust, inv, mt, radSrv, radProf, acs, olt, fnodes, flinks, tks, hsb, wat, wal, mfiles, lentries] = await Promise.all([
          fetchScopedCollection<ServicePackage>('packages', effectiveFilter, assignedIds),
          fetchScopedCollection<CustomerRegistration>('customer_registrations', effectiveFilter, assignedIds, 200),
          fetchScopedCollection<Customer>('customers', effectiveFilter, assignedIds),
          fetchScopedCollection<Invoice>('invoices', effectiveFilter, assignedIds),
          fetchScopedCollection<MikrotikRouter>('mikrotik_routers', effectiveFilter, assignedIds),
          fetchScopedCollection<RadiusServer>('radius_servers', effectiveFilter, assignedIds),
          fetchScopedCollection<RadiusProfile>('radius_profiles', effectiveFilter, assignedIds, 200),
          fetchScopedCollection<GenieAcsDevice>('genieacs_devices', effectiveFilter, assignedIds),
          fetchScopedCollection<OltDevice>('olt_devices', effectiveFilter, assignedIds),
          fetchScopedCollection<FtthNode>('ftth_nodes', effectiveFilter, assignedIds, 200),
          fetchScopedCollection<FtthLink>('ftth_links', effectiveFilter, assignedIds, 300),
          fetchScopedCollection<OutageTicket>('outage_tickets', effectiveFilter, assignedIds, 200),
          fetchScopedCollection<HotspotBatch>('hotspot_batches', effectiveFilter, assignedIds),
          fetchScopedCollection<WhatsAppTemplate>('whatsapp_templates', effectiveFilter, assignedIds),
          fetchScopedCollection<WhatsAppLog>('whatsapp_logs', effectiveFilter, assignedIds),
          fetchScopedCollection<ManagedFile>('managed_files', effectiveFilter, assignedIds, 200),
          fetchScopedCollection<LedgerEntry>('ledger_entries', effectiveFilter, assignedIds, 300),
        ]);

        setPackages(pkg);
        setRegistrations(regs);
        setCustomers(cust);
        setInvoices(inv);
        setRouters(mt);
        setRadiusServers(radSrv);
        setRadiusProfiles(radProf);
        setCpes(acs);
        setOlts(olt);
        setFtthNodes(fnodes);
        setFtthLinks(flinks);
        setTickets(tks);
        setHotspotBatches(hsb);
        setWaTemplates(wat);
        setWaLogs(wal);
        setManagedFiles(mfiles);
        setLedgerEntries(lentries);

        try {
          const cfgSnap = await getDoc(doc(db, 'app_settings', 'company'));
          if (cfgSnap.exists()) {
            setAppConfig({ id: cfgSnap.id, ...(cfgSnap.data() as Omit<AppConfiguration, 'id'>) });
          } else {
            setAppConfig(null);
          }
        } catch {
          setAppConfig(null);
        }
      } catch (err) {
        console.error('Load workspace error:', err);
        showToast('Gagal memuat sebagian data dari database.', 'error');
      } finally {
        setLoadingData(false);
      }
    },
    [fetchScopedCollection, showToast],
  );

  useEffect(() => {
    if (authReady && fbUser) {
      void loadWorkspaceData(fbUser, selectedBranchId);
    }
  }, [authReady, fbUser, selectedBranchId, loadWorkspaceData]);

  // --- Handlers ---
  const handleSeedDemo = async () => {
    if (!fbUser || !isSuperAdmin) return;
    setSeeding(true);
    try {
      const res = await initializeDemoDataset(
        fbUser.uid,
        fbUser.email || '',
        fbUser.displayName || 'Admin Pusat',
      );
      if (res === 'seeded') {
        showToast('Data awal multi-cabang berhasil dimuat.');
      } else {
        showToast('Dataset awal sudah pernah diinisialisasi.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch {
      showToast('Gagal mengisi data contoh.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveCustomer = async (
    payload: Omit<Customer, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!fbUser) return;
    try {
      const coords =
        typeof payload.lat === 'number' && typeof payload.lng === 'number'
          ? { lat: payload.lat, lng: payload.lng }
          : {};
      const photoField =
        typeof payload.photoDataUrl === 'string'
          ? { photoDataUrl: payload.photoDataUrl }
          : {};
      if (existingId) {
        await updateDoc(doc(db, 'customers', existingId), {
          fullName: payload.fullName,
          phone: payload.phone,
          address: payload.address,
          pppoeUser: payload.pppoeUser,
          serviceType: payload.serviceType,
          packageId: payload.packageId,
          packageName: payload.packageName,
          monthlyFee: payload.monthlyFee,
          status: payload.status,
          ipAddress: payload.ipAddress,
          onuSerial: payload.onuSerial,
          oltName: payload.oltName,
          ponPort: payload.ponPort,
          billingDay: payload.billingDay,
          ...coords,
          ...photoField,
          updatedAt: serverTimestamp(),
        });
        showToast('Data pelanggan diperbarui.');
      } else {
        const id = slugId('cust');
        await setDoc(doc(db, 'customers', id), {
          ...payload,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Pelanggan baru ditambahkan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'customers');
    }
  };

  const handleSaveCustomerLocation = async (customerId: string, lat: number, lng: number) => {
    if (!fbUser) return;
    try {
      await updateDoc(doc(db, 'customers', customerId), {
        lat,
        lng,
        updatedAt: serverTimestamp(),
      });
      showToast('Lokasi pelanggan pada peta berhasil disimpan.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
    }
  };

  const handleSeedCustomerCoords = async () => {
    if (!fbUser) return;
    const missing = customers.filter(
      (c) => typeof c.lat !== 'number' || typeof c.lng !== 'number',
    );
    if (missing.length === 0) return;

    const branchCount = new Map<string, number>();
    try {
      for (let i = 0; i < missing.length; i += 8) {
        const chunk = missing.slice(i, i + 8);
        const batch = writeBatch(db);
        for (const c of chunk) {
          const idx = branchCount.get(c.branchId) || 0;
          branchCount.set(c.branchId, idx + 1);

          const branchOlt =
            ftthNodes.find((n) => n.branchId === c.branchId && n.nodeType === 'olt') ||
            ftthNodes.find((n) => n.branchId === c.branchId);
          const br = branches.find((b) => b.id === c.branchId);
          const city = (br?.city || '').toLowerCase();

          let baseLat = -6.1865;
          let baseLng = 106.824;
          if (branchOlt) {
            baseLat = branchOlt.lat;
            baseLng = branchOlt.lng;
          } else if (city.includes('bandung') || c.branchId.includes('bdg')) {
            baseLat = -6.8856;
            baseLng = 107.6152;
          } else if (city.includes('surabaya') || c.branchId.includes('sby')) {
            baseLat = -7.2748;
            baseLng = 112.7524;
          }

          const angle = idx * 1.15;
          const radius = 0.002 + (idx % 4) * 0.0012;
          const lat = Number((baseLat + Math.sin(angle) * radius).toFixed(6));
          const lng = Number((baseLng + Math.cos(angle) * radius).toFixed(6));

          batch.update(doc(db, 'customers', c.id), {
            lat,
            lng,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      showToast(`${missing.length} lokasi pelanggan berhasil dipetakan.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'customers/seed-coords');
    }
  };

  const handleToggleCustomerStatus = async (c: Customer, nextStatus: 'active' | 'isolated') => {
    if (!fbUser) return;
    try {
      await updateDoc(doc(db, 'customers', c.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(nextStatus === 'isolated' ? `${c.fullName} diisolir.` : `${c.fullName} diaktifkan kembali.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${c.id}`);
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    if (!fbUser) return;
    try {
      await deleteDoc(doc(db, 'customers', id));
      showToast('Pelanggan dihapus.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `customers/${id}`);
    }
  };

  const handleCreateRegistration = async (
    payload: Omit<
      CustomerRegistration,
      'id' | 'regCode' | 'status' | 'reviewNote' | 'reviewedBy' | 'reviewedAt' | 'convertedCustomerId' | 'createdBy' | 'createdAt' | 'updatedAt'
    >,
  ) => {
    if (!fbUser) return;
    const period = getCurrentPeriod().replace('-', '');
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const regCode = `REG-${period}-${suffix}`;
    try {
      await setDoc(doc(db, 'customer_registrations', slugId('reg')), {
        ...payload,
        regCode,
        status: 'pending',
        reviewNote: '',
        reviewedBy: '',
        reviewedAt: '',
        convertedCustomerId: '',
        createdBy: fbUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Pendaftaran ${regCode} berhasil dicatat.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'customer_registrations');
    }
  };

  const handleMarkRegistrationSurvey = async (reg: CustomerRegistration, reviewNote: string) => {
    if (!fbUser) return;
    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    try {
      await updateDoc(doc(db, 'customer_registrations', reg.id), {
        status: 'survey',
        reviewNote,
        reviewedBy: profile?.displayName || fbUser.email || fbUser.uid,
        reviewedAt: nowStr,
        updatedAt: serverTimestamp(),
      });
      showToast(`Pendaftaran ${reg.regCode} dijadwalkan survey.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customer_registrations/${reg.id}`);
    }
  };

  const handleApproveRegistration = async (
    reg: CustomerRegistration,
    input: ApproveRegistrationInput,
  ) => {
    if (!fbUser) return;
    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const newCustomerId = slugId('cust');
    const coords =
      typeof reg.lat === 'number' && typeof reg.lng === 'number'
        ? { lat: reg.lat, lng: reg.lng }
        : {};
    const photoField = reg.photoDataUrl ? { photoDataUrl: reg.photoDataUrl } : {};
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'customers', newCustomerId), {
        branchId: reg.branchId,
        fullName: reg.fullName,
        phone: reg.phone,
        address: reg.address,
        pppoeUser: input.pppoeUser.trim(),
        serviceType: reg.serviceType,
        packageId: reg.packageId,
        packageName: reg.packageName,
        monthlyFee: reg.monthlyFee,
        status: input.initialCustomerStatus,
        ipAddress: input.ipAddress.trim(),
        onuSerial: '',
        oltName: input.oltName.trim(),
        ponPort: input.ponPort.trim(),
        billingDay: Math.max(1, Math.min(28, input.billingDay || 10)),
        ...coords,
        ...photoField,
        createdBy: fbUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'customer_registrations', reg.id), {
        status: 'approved',
        reviewNote: input.reviewNote.trim(),
        reviewedBy: profile?.displayName || fbUser.email || fbUser.uid,
        reviewedAt: nowStr,
        convertedCustomerId: newCustomerId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`${reg.fullName} disetujui dan ditambahkan ke daftar Pelanggan & PPPoE.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `customer_registrations/${reg.id}/approve`);
    }
  };

  const handleRejectRegistration = async (reg: CustomerRegistration, reviewNote: string) => {
    if (!fbUser) return;
    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    try {
      await updateDoc(doc(db, 'customer_registrations', reg.id), {
        status: 'rejected',
        reviewNote,
        reviewedBy: profile?.displayName || fbUser.email || fbUser.uid,
        reviewedAt: nowStr,
        updatedAt: serverTimestamp(),
      });
      showToast(`Pendaftaran ${reg.regCode} ditolak.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customer_registrations/${reg.id}`);
    }
  };

  const handleSendWaForRegistration = async (reg: CustomerRegistration) => {
    if (!fbUser || !reg.phone) return;
    const statusText =
      reg.status === 'approved'
        ? 'DISETUJUI & siap aktivasi'
        : reg.status === 'survey'
        ? 'dijadwalkan SURVEY lokasi'
        : reg.status === 'rejected'
        ? `BELUM DAPAT DIPROSES (${reg.reviewNote || 'cek cakupan'})`
        : 'sedang dalam VERIFIKASI';
    const message = `Halo ${reg.fullName}, pendaftaran internet NusaNet (${reg.regCode}) untuk paket ${reg.packageName} saat ini ${statusText}. Terima kasih.`;
    try {
      await setDoc(doc(db, 'whatsapp_logs', slugId('wa')), {
        branchId: reg.branchId,
        recipientName: reg.fullName,
        phone: reg.phone,
        gatewayProvider: 'fonnte',
        messagePreview: message.slice(0, 280),
        deliveryStatus: 'queued',
        sentBy: fbUser.uid,
        createdAt: serverTimestamp(),
      });
      showToast(`Notifikasi WhatsApp untuk ${reg.fullName} ditambahkan ke antrean.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'whatsapp_logs');
    }
  };

  const handleSeedSampleRegistrations = async () => {
    if (!fbUser) return;
    const targetBranch =
      selectedBranchId !== 'all'
        ? branches.find((b) => b.id === selectedBranchId)
        : branches[0];
    if (!targetBranch) {
      showToast('Tambahkan kantor cabang terlebih dahulu.', 'error');
      return;
    }
    const pkg = packages.find((p) => p.branchId === targetBranch.id) || packages[0];
    const period = getCurrentPeriod().replace('-', '');
    const samples = [
      {
        fullName: 'Dewi Lestari',
        nik: '3171045501920003',
        phone: '081344556677',
        email: 'dewi.lestari@example.id',
        address: 'Jl. Melati No. 18, RT 04/02',
        source: 'web' as const,
        status: 'pending' as const,
        lat: -6.1885,
        lng: 106.8212,
        notes: 'Minta pemasangan hari Sabtu pagi bila tersedia.',
        reviewNote: '',
      },
      {
        fullName: 'Agus Setiawan',
        nik: '3171041208880007',
        phone: '085611223344',
        email: '',
        address: 'Perumahan Harapan Blok C2 No. 9',
        source: 'sales' as const,
        status: 'survey' as const,
        lat: -6.1839,
        lng: 106.8278,
        notes: 'Rumah tingkat dua, minta penempatan ONT di ruang tengah.',
        reviewNote: 'Tim teknisi dijadwalkan survey jarak ODP.',
      },
      {
        fullName: 'Rina Kurniawati',
        nik: '3171046703950001',
        phone: '087899001122',
        email: 'rina.k@example.id',
        address: 'Jl. Anggrek Raya No. 45',
        source: 'whatsapp' as const,
        status: 'pending' as const,
        notes: 'Ingin pindah dari provider lama ke paket 20 Mbps.',
        reviewNote: '',
      },
    ];
    try {
      const batch = writeBatch(db);
      samples.forEach((s, i) => {
        const regCode = `REG-${period}-S${String(i + 101)}`;
        batch.set(doc(db, 'customer_registrations', `reg-smp-${targetBranch.id}-${i + 1}`.slice(0, 60)), {
          branchId: targetBranch.id,
          regCode,
          fullName: s.fullName,
          nik: s.nik,
          phone: s.phone,
          email: s.email,
          address: s.address,
          serviceType: 'pppoe',
          packageId: pkg?.id || '',
          packageName: pkg?.name || 'Home Fiber 20 Mbps',
          monthlyFee: pkg?.priceIdr || 225000,
          source: s.source,
          status: s.status,
          ...(typeof s.lat === 'number' ? { lat: s.lat, lng: s.lng } : {}),
          notes: s.notes,
          reviewNote: s.reviewNote,
          reviewedBy: s.status === 'survey' ? (profile?.displayName || fbUser.uid) : '',
          reviewedAt: s.status === 'survey' ? new Date().toISOString().slice(0, 16).replace('T', ' ') : '',
          convertedCustomerId: '',
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      showToast('Contoh data pendaftaran pelanggan berhasil dimuat.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'customer_registrations/sample');
    }
  };

  const handleCreateInvoice = async (payload: Omit<Invoice, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => {
    if (!fbUser) return;
    try {
      const id = slugId('inv');
      await setDoc(doc(db, 'invoices', id), {
        ...payload,
        createdBy: fbUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Invoice ${payload.invoiceNo} diterbitkan.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'invoices');
    }
  };

  const handleSeedSampleInvoices = async () => {
    if (!fbUser) return;
    if (customers.length === 0) {
      showToast('Tambahkan minimal satu pelanggan terlebih dahulu.', 'error');
      return;
    }
    const now = new Date();
    const fmtPeriod = (offsetMonths: number) => {
      const d = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };
    const currPeriod = fmtPeriod(0);
    const prevPeriod = fmtPeriod(-1);
    const pickCust = (idx: number) => customers[idx % customers.length];
    const samples: Array<{
      cust: Customer;
      period: string;
      status: Invoice['status'];
      paymentMethod: string;
      paidAt: string;
      whatsappSent: boolean;
      dueDayOffset: number;
      tag: string;
    }> = [
      {
        cust: pickCust(0),
        period: currPeriod,
        status: 'unpaid',
        paymentMethod: '',
        paidAt: '',
        whatsappSent: false,
        dueDayOffset: 15,
        tag: 'S1',
      },
      {
        cust: pickCust(1),
        period: currPeriod,
        status: 'paid',
        paymentMethod: 'Transfer BCA',
        paidAt: `${currPeriod}-05 10:25`,
        whatsappSent: true,
        dueDayOffset: 10,
        tag: 'S2',
      },
      {
        cust: pickCust(2),
        period: prevPeriod,
        status: 'overdue',
        paymentMethod: '',
        paidAt: '',
        whatsappSent: true,
        dueDayOffset: 10,
        tag: 'S3',
      },
    ];
    try {
      const batch = writeBatch(db);
      for (const s of samples) {
        const id = slugId('inv');
        const brCode = branches.find((b) => b.id === s.cust.branchId)?.code.replace(/[^A-Z0-9]/g, '') || 'ISP';
        const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
        const dueDay = String(s.cust.billingDay || s.dueDayOffset).padStart(2, '0');
        batch.set(doc(db, 'invoices', id), {
          branchId: s.cust.branchId,
          customerId: s.cust.id,
          customerName: s.cust.fullName,
          invoiceNo: `INV-${brCode}-${s.period.replace('-', '')}-${s.tag}${rand}`,
          period: s.period,
          amount: Number(s.cust.monthlyFee) || 250000,
          dueDate: `${s.period}-${dueDay}`,
          status: s.status,
          paymentMethod: s.paymentMethod,
          whatsappSent: s.whatsappSent,
          paidAt: s.paidAt,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('3 contoh invoice (Belum Bayar, Lunas, Terlambat) berhasil dibuat.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'invoices/sample');
    }
  };

  const handleQuickInvoice = async (c: Customer) => {
    const period = getCurrentPeriod();
    const brCode = branches.find((b) => b.id === c.branchId)?.code.replace(/[^A-Z0-9]/g, '') || 'ISP';
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    await handleCreateInvoice({
      branchId: c.branchId,
      customerId: c.id,
      customerName: c.fullName,
      invoiceNo: `INV-${brCode}-${period.replace('-', '')}-${suffix}`,
      period,
      amount: c.monthlyFee,
      dueDate: `${period}-${String(c.billingDay || 10).padStart(2, '0')}`,
      status: 'unpaid',
      paymentMethod: '',
      whatsappSent: false,
      paidAt: '',
    });
  };

  const handleMarkInvoicePaid = async (inv: Invoice, method: string) => {
    if (!fbUser) return;
    try {
      const paidAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
      await updateDoc(doc(db, 'invoices', inv.id), {
        status: 'paid',
        paymentMethod: method,
        paidAt,
        updatedAt: serverTimestamp(),
      });
      showToast(`Pembayaran ${inv.invoiceNo} dikonfirmasi lunas.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `invoices/${inv.id}`);
    }
  };

  const handleSendWhatsAppForInvoice = async (inv: Invoice) => {
    if (!fbUser) return;
    try {
      const cust = customers.find((c) => c.id === inv.customerId);
      const logId = slugId('wal');
      const msg =
        inv.status === 'paid'
          ? `Terima kasih ${inv.customerName}, invoice ${inv.invoiceNo} sebesar ${formatRupiah(inv.amount)} sudah lunas.`
          : `Halo ${inv.customerName}, pengingat tagihan ${inv.invoiceNo} sebesar ${formatRupiah(inv.amount)} jatuh tempo ${inv.dueDate}.`;
      await setDoc(doc(db, 'whatsapp_logs', logId), {
        branchId: inv.branchId,
        customerName: inv.customerName,
        phone: cust?.phone || '0800000000',
        templateName: inv.status === 'paid' ? 'Konfirmasi Lunas' : 'Pengingat Tagihan',
        messagePreview: msg.slice(0, 290),
        gatewayProvider: waTemplates[0]?.gatewayProvider || 'Fonnte',
        status: 'queued',
        sentBy: fbUser.uid,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'invoices', inv.id), {
        whatsappSent: true,
        updatedAt: serverTimestamp(),
      });
      showToast('Notifikasi WhatsApp dimasukkan ke antrean gateway.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'whatsapp_logs');
    }
  };

  const handleDeleteInvoice = async (id: string) => {
    if (!fbUser) return;
    try {
      await deleteDoc(doc(db, 'invoices', id));
      showToast('Invoice dihapus.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `invoices/${id}`);
    }
  };

  const handleSavePackage = async (payload: Omit<ServicePackage, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'packages', existingId), {
          name: payload.name,
          serviceType: payload.serviceType,
          downloadMbps: payload.downloadMbps,
          uploadMbps: payload.uploadMbps,
          priceIdr: payload.priceIdr,
          mikrotikProfile: payload.mikrotikProfile,
          validityDays: payload.validityDays,
          active: payload.active,
          updatedAt: serverTimestamp(),
        });
        showToast('Paket internet diperbarui.');
      } else {
        await setDoc(doc(db, 'packages', slugId('pkg')), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Paket internet ditambahkan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'packages');
    }
  };

  const handleSaveLedgerEntry = async (payload: SaveLedgerEntryInput) => {
    if (!fbUser) return;
    try {
      if (payload.id) {
        await updateDoc(doc(db, 'ledger_entries', payload.id), {
          entryDate: payload.entryDate,
          period: payload.period,
          entryType: payload.entryType,
          category: payload.category,
          description: payload.description,
          referenceNo: payload.referenceNo,
          amount: payload.amount,
          taxAmount: payload.taxAmount,
          paymentMethod: payload.paymentMethod,
          notes: payload.notes,
          updatedAt: serverTimestamp(),
        });
        showToast('Catatan buku kas diperbarui.');
      } else {
        await setDoc(doc(db, 'ledger_entries', slugId('ldg')), {
          branchId: payload.branchId,
          entryDate: payload.entryDate,
          period: payload.period,
          entryType: payload.entryType,
          category: payload.category,
          description: payload.description,
          referenceNo: payload.referenceNo,
          amount: payload.amount,
          taxAmount: payload.taxAmount,
          paymentMethod: payload.paymentMethod,
          sourceInvoiceId: payload.sourceInvoiceId || '',
          notes: payload.notes,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Transaksi buku kas berhasil disimpan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, payload.id ? OperationType.UPDATE : OperationType.CREATE, 'ledger_entries');
    }
  };

  const handleSyncPaidInvoicesToLedger = async (includePpn11: boolean) => {
    if (!fbUser) return;
    const syncedSet = new Set(ledgerEntries.map((e) => e.sourceInvoiceId).filter(Boolean));
    const unsynced = invoices.filter((inv) => inv.status === 'paid' && !syncedSet.has(inv.id));
    if (unsynced.length === 0) {
      showToast('Seluruh invoice lunas sudah tersinkron di buku kas.');
      return;
    }
    try {
      for (let i = 0; i < unsynced.length; i += 8) {
        const chunk = unsynced.slice(i, i + 8);
        const batch = writeBatch(db);
        for (const inv of chunk) {
          const entryDate = (inv.paidAt || '').slice(0, 10) || `${inv.period}-01`;
          const amt = Math.max(0, Math.round(Number(inv.amount) || 0));
          const taxAmt = includePpn11 ? Math.round((amt * 11) / 111) : 0;
          batch.set(doc(db, 'ledger_entries', slugId('ldg')), {
            branchId: inv.branchId,
            entryDate,
            period: entryDate.slice(0, 7),
            entryType: 'income',
            category: 'internet_billing',
            description: `Pelunasan ${inv.invoiceNo} - ${inv.customerName}`.slice(0, 200),
            referenceNo: inv.invoiceNo.slice(0, 64),
            amount: amt,
            taxAmount: taxAmt,
            paymentMethod: (inv.paymentMethod || 'Transfer').slice(0, 48),
            sourceInvoiceId: inv.id,
            notes: includePpn11 ? 'Sinkron otomatis (PPN 11% termasuk).' : 'Sinkron otomatis dari invoice lunas.',
            createdBy: fbUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      showToast(`${unsynced.length} invoice lunas berhasil disinkronkan ke buku kas.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'ledger_entries/sync_invoices');
    }
  };

  const activeLogoUrl = useMemo(() => {
    const logo = managedFiles.find(
      (f) => f.category === 'logo' && f.isActiveLogo && f.dataUrl.startsWith('data:image/'),
    );
    return logo?.dataUrl || undefined;
  }, [managedFiles]);

  const handleSaveManagedFile = async (payload: SaveManagedFileInput) => {
    if (!fbUser) return;
    try {
      const targetId = payload.id || slugId('file');
      const batch = writeBatch(db);
      if (payload.isActiveLogo) {
        const previousActives = managedFiles.filter(
          (f) => f.category === 'logo' && f.isActiveLogo && f.id !== targetId,
        );
        previousActives.slice(0, 6).forEach((prev) => {
          batch.update(doc(db, 'managed_files', prev.id), {
            isActiveLogo: false,
            updatedAt: serverTimestamp(),
          });
        });
      }
      if (payload.id) {
        batch.update(doc(db, 'managed_files', payload.id), {
          name: payload.name,
          category: payload.category,
          mimeType: payload.mimeType,
          sizeBytes: payload.sizeBytes,
          storageKind: payload.storageKind,
          dataUrl: payload.dataUrl,
          externalUrl: payload.externalUrl,
          customerId: payload.customerId,
          customerName: payload.customerName,
          isActiveLogo: payload.isActiveLogo,
          notes: payload.notes,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'managed_files', targetId), {
          branchId: payload.branchId,
          name: payload.name,
          category: payload.category,
          mimeType: payload.mimeType,
          sizeBytes: payload.sizeBytes,
          storageKind: payload.storageKind,
          dataUrl: payload.dataUrl,
          externalUrl: payload.externalUrl,
          customerId: payload.customerId,
          customerName: payload.customerName,
          isActiveLogo: payload.isActiveLogo,
          notes: payload.notes,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast(payload.id ? 'Berkas diperbarui.' : 'Berkas berhasil disimpan ke File Manager.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, payload.id ? OperationType.UPDATE : OperationType.CREATE, 'managed_files');
    }
  };

  const handleSetActiveLogo = async (file: ManagedFile) => {
    if (!fbUser) return;
    try {
      const batch = writeBatch(db);
      const others = managedFiles.filter((f) => f.category === 'logo' && f.isActiveLogo && f.id !== file.id);
      others.slice(0, 6).forEach((prev) => {
        batch.update(doc(db, 'managed_files', prev.id), {
          isActiveLogo: false,
          updatedAt: serverTimestamp(),
        });
      });
      batch.update(doc(db, 'managed_files', file.id), {
        isActiveLogo: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`"${file.name}" dijadikan logo aktif Invoice & PDF.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `managed_files/${file.id}`);
    }
  };

  const handleSaveAppConfig = async (payload: SaveAppConfigInput) => {
    if (!fbUser) return;
    try {
      await setDoc(doc(db, 'app_settings', 'company'), {
        ...payload,
        updatedBy: fbUser.uid,
        updatedAt: serverTimestamp(),
      });
      showToast('Konfigurasi perusahaan & payment gateway berhasil disimpan.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'app_settings/company');
    }
  };

  const backupCollectionCounts = useMemo<Partial<Record<BackupCollectionKey, number>>>(() => ({
    branches: branches.length,
    roles: roles.length,
    app_settings: appConfig ? 1 : 0,
    packages: packages.length,
    customers: customers.length,
    customer_registrations: registrations.length,
    invoices: invoices.length,
    ledger_entries: ledgerEntries.length,
    outage_tickets: tickets.length,
    mikrotik_routers: routers.length,
    radius_servers: radiusServers.length,
    radius_profiles: radiusProfiles.length,
    genieacs_devices: cpes.length,
    olt_devices: olts.length,
    ftth_nodes: ftthNodes.length,
    ftth_links: ftthLinks.length,
    hotspot_batches: hotspotBatches.length,
    whatsapp_templates: waTemplates.length,
  }), [
    branches.length,
    roles.length,
    appConfig,
    packages.length,
    customers.length,
    registrations.length,
    invoices.length,
    ledgerEntries.length,
    tickets.length,
    routers.length,
    radiusServers.length,
    radiusProfiles.length,
    cpes.length,
    olts.length,
    ftthNodes.length,
    ftthLinks.length,
    hotspotBatches.length,
    waTemplates.length,
  ]);

  const backupFilesInFm = useMemo(
    () => managedFiles.filter((f) => f.category === 'backup'),
    [managedFiles],
  );

  const handleBuildBackupPayload = async (
    selectedCollections: BackupCollectionKey[],
    includePhotos: boolean,
  ): Promise<DatabaseBackupPayload> => {
    if (!fbUser) throw new Error('Sesi login tidak ditemukan.');
    const collections: DatabaseBackupPayload['collections'] = {};
    for (const meta of BACKUP_COLLECTIONS) {
      if (!selectedCollections.includes(meta.key)) continue;
      const snap = await getDocs(query(collection(db, meta.key), limit(300)));
      const docs = snap.docs.map((d) => ({
        id: d.id,
        data: serializeDocForBackup(d.data() as Record<string, unknown>, {
          stripPhotoField: meta.stripPhotoField,
          includePhotos,
        }),
      }));
      if (docs.length > 0) {
        collections[meta.key] = docs;
      }
    }
    return {
      format: 'nusanet-billing-backup',
      version: 1,
      createdAt: new Date().toISOString(),
      createdBy: profile?.displayName || fbUser.email || fbUser.uid,
      companyName: appConfig?.companyName || 'NusaNet Billing',
      includePhotos,
      collections,
    };
  };

  const handleSaveBackupToFileManager = async (params: {
    branchId: string;
    name: string;
    dataUrl: string;
    sizeBytes: number;
    notes: string;
  }) => {
    if (!fbUser) return;
    try {
      await setDoc(doc(db, 'managed_files', slugId('bkp')), {
        branchId: params.branchId,
        name: params.name.slice(0, 140),
        category: 'backup',
        mimeType: 'application/json',
        sizeBytes: params.sizeBytes,
        storageKind: 'inline',
        dataUrl: params.dataUrl,
        externalUrl: '',
        customerId: '',
        customerName: '',
        isActiveLogo: false,
        notes: params.notes.slice(0, 300),
        createdBy: fbUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Backup "${params.name}" tersinkron ke File Manager.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'managed_files');
    }
  };

  const handleRestoreBackup = async (
    payload: DatabaseBackupPayload,
    options: RestoreOptions,
  ): Promise<RestoreResultSummary> => {
    if (!fbUser) throw new Error('Sesi login tidak ditemukan.');
    const result: RestoreResultSummary = { restored: 0, skipped: 0, failed: 0, errors: [] };

    let total = 0;
    for (const meta of BACKUP_COLLECTIONS) {
      if (!options.selectedCollections.includes(meta.key)) continue;
      total += payload.collections[meta.key]?.length || 0;
    }
    let done = 0;

    for (const meta of BACKUP_COLLECTIONS) {
      if (!options.selectedCollections.includes(meta.key)) continue;
      const entries = payload.collections[meta.key] || [];
      if (entries.length === 0) continue;

      for (const entry of entries) {
        const ref = doc(db, meta.key, entry.id);
        try {
          const existingSnap = await getDoc(ref);
          if (existingSnap.exists()) {
            if (options.mode === 'skip_existing') {
              result.skipped++;
            } else {
              const existingData = existingSnap.data() as Record<string, unknown>;
              const patch: Record<string, unknown> = { ...entry.data };
              if (meta.key === 'hotspot_batches') {
                const usedVal = typeof patch.usedCount === 'number' ? patch.usedCount : Number(existingData.usedCount || 0);
                await updateDoc(ref, { usedCount: usedVal });
              } else if (meta.key === 'app_settings') {
                await setDoc(ref, {
                  ...patch,
                  updatedBy: fbUser.uid,
                  updatedAt: serverTimestamp(),
                });
              } else {
                // Preserve immutable fields checked by Firestore rules on update
                delete patch.createdAt;
                delete patch.createdBy;
                if ('branchId' in existingData) delete patch.branchId;
                if (meta.key === 'customer_registrations') delete patch.regCode;
                if (meta.key === 'invoices') delete patch.customerId;
                if (meta.key === 'genieacs_devices') delete patch.serialNumber;
                if (meta.key === 'ledger_entries') delete patch.sourceInvoiceId;
                if (meta.key === 'roles') delete patch.isSystem;
                patch.updatedAt = serverTimestamp();
                await updateDoc(ref, patch);
              }
              result.restored++;
            }
          } else {
            const createData: Record<string, unknown> = { ...entry.data };
            if (meta.hasCreatedBy) createData.createdBy = fbUser.uid;
            if (meta.hasUpdatedBy) createData.updatedBy = fbUser.uid;
            if (meta.timestamps === 'both') {
              createData.createdAt = serverTimestamp();
              createData.updatedAt = serverTimestamp();
            } else if (meta.timestamps === 'createdOnly') {
              createData.createdAt = serverTimestamp();
            } else {
              createData.updatedAt = serverTimestamp();
            }
            await setDoc(ref, createData);
            result.restored++;
          }
        } catch (err) {
          result.failed++;
          if (result.errors.length < 10) {
            const msg = err instanceof Error ? err.message : String(err);
            result.errors.push(`${meta.key}/${entry.id}: ${msg.slice(0, 90)}`);
          }
        }
        done++;
        options.onProgress(done, Math.max(1, total), `Memulihkan ${meta.label}...`);
      }
    }

    await loadWorkspaceData(fbUser, selectedBranchId);
    if (result.failed === 0) {
      showToast(`Restore selesai: ${result.restored} data dipulihkan, ${result.skipped} dilewati.`);
    } else {
      showToast(`Restore selesai dengan catatan: ${result.restored} berhasil, ${result.failed} gagal.`, 'error');
    }
    return result;
  };

  const handleDeleteDoc = async (colName: string, id: string, label: string) => {
    if (!fbUser) return;
    try {
      await deleteDoc(doc(db, colName, id));
      showToast(`${label} dihapus.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
    }
  };

  const handleSaveRouter = async (payload: Omit<MikrotikRouter, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'mikrotik_routers', existingId), {
          name: payload.name,
          host: payload.host,
          apiPort: payload.apiPort,
          rosVersion: payload.rosVersion,
          apiUser: payload.apiUser,
          secretEnvKey: payload.secretEnvKey,
          mode: payload.mode,
          status: payload.status,
          activePppoe: payload.activePppoe,
          activeHotspot: payload.activeHotspot,
          cpuPercent: payload.cpuPercent,
          updatedAt: serverTimestamp(),
        });
        showToast('Konfigurasi router diperbarui.');
      } else {
        await setDoc(doc(db, 'mikrotik_routers', slugId('mt')), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Router MikroTik ditambahkan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'mikrotik_routers');
    }
  };

  const handleSaveGenieAcs = async (payload: Omit<GenieAcsDevice, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'genieacs_devices', existingId), {
          model: payload.model,
          manufacturer: payload.manufacturer,
          pppoeUser: payload.pppoeUser,
          customerName: payload.customerName,
          firmware: payload.firmware,
          rxPowerDbm: payload.rxPowerDbm,
          txPowerDbm: payload.txPowerDbm,
          temperatureC: payload.temperatureC,
          ssid: payload.ssid,
          status: payload.status,
          updatedAt: serverTimestamp(),
        });
        showToast('Perangkat ONT GenieACS diperbarui.');
      } else {
        await setDoc(doc(db, 'genieacs_devices', slugId('acs')), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Perangkat ONT GenieACS ditambahkan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'genieacs_devices');
    }
  };

  const handleSaveOlt = async (payload: Omit<OltDevice, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'olt_devices', existingId), {
          name: payload.name,
          vendor: payload.vendor,
          model: payload.model,
          mgmtIp: payload.mgmtIp,
          totalPonPorts: payload.totalPonPorts,
          activeOnus: payload.activeOnus,
          offlineOnus: payload.offlineOnus,
          rxAvgDbm: payload.rxAvgDbm,
          status: payload.status,
          updatedAt: serverTimestamp(),
        });
        showToast('Perangkat OLT diperbarui.');
      } else {
        await setDoc(doc(db, 'olt_devices', slugId('olt')), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Perangkat OLT ditambahkan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'olt_devices');
    }
  };

  const handleSaveFtthNode = async (
    payload: Omit<FtthNode, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'ftth_nodes', existingId), {
          code: payload.code,
          name: payload.name,
          nodeType: payload.nodeType,
          lat: payload.lat,
          lng: payload.lng,
          capacityPorts: payload.capacityPorts,
          usedPorts: payload.usedPorts,
          splitter: payload.splitter,
          rxPowerDbm: payload.rxPowerDbm,
          parentCode: payload.parentCode,
          status: payload.status,
          notes: payload.notes,
          updatedAt: serverTimestamp(),
        });
        showToast(`Titik ${payload.code} diperbarui.`);
      } else {
        await setDoc(doc(db, 'ftth_nodes', slugId('fn')), {
          ...payload,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Titik ${payload.code} ditambahkan.`);
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'ftth_nodes');
    }
  };

  const handleDeleteFtthNode = async (id: string) => {
    if (!fbUser) return;
    try {
      const connectedLinks = ftthLinks.filter((l) => l.fromNodeId === id || l.toNodeId === id);
      await deleteDoc(doc(db, 'ftth_nodes', id));
      for (const link of connectedLinks) {
        await deleteDoc(doc(db, 'ftth_links', link.id));
      }
      showToast(
        connectedLinks.length > 0
          ? `Titik FTTH dan ${connectedLinks.length} jalur terhubung dihapus.`
          : 'Titik FTTH dihapus.',
      );
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ftth_nodes/${id}`);
    }
  };

  const handleSaveFtthLink = async (
    payload: Omit<FtthLink, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'ftth_links', existingId), {
          name: payload.name,
          linkType: payload.linkType,
          fromNodeId: payload.fromNodeId,
          toNodeId: payload.toNodeId,
          coreCount: payload.coreCount,
          lengthMeters: payload.lengthMeters,
          status: payload.status,
          updatedAt: serverTimestamp(),
        });
        showToast('Jalur kabel fiber diperbarui.');
      } else {
        await setDoc(doc(db, 'ftth_links', slugId('fl')), {
          ...payload,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Jalur kabel fiber ditambahkan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'ftth_links');
    }
  };

  const handleDeleteFtthLink = async (id: string) => {
    if (!fbUser) return;
    try {
      await deleteDoc(doc(db, 'ftth_links', id));
      showToast('Jalur kabel fiber dihapus.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ftth_links/${id}`);
    }
  };

  const handleSeedFtthSample = async (branchId: string) => {
    if (!fbUser || !branchId) return;
    try {
      const br = branches.find((b) => b.id === branchId);
      const prefix = (br?.code || 'FTTH').replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
      const baseLat = -6.1865;
      const baseLng = 106.824;

      const oltId = `fn-olt-${suffix.toLowerCase()}`;
      const odcId = `fn-odc-${suffix.toLowerCase()}`;
      const clId = `fn-cl-${suffix.toLowerCase()}`;
      const odp1Id = `fn-odp1-${suffix.toLowerCase()}`;
      const odp2Id = `fn-odp2-${suffix.toLowerCase()}`;
      const ont1Id = `fn-ont1-${suffix.toLowerCase()}`;
      const ont2Id = `fn-ont2-${suffix.toLowerCase()}`;

      // Batch 1: 7 FTTH nodes (respects <= 20 rule lookup limit)
      const b1 = writeBatch(db);
      const nodeSamples: { id: string; data: Omit<FtthNode, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'> }[] = [
        {
          id: oltId,
          data: {
            branchId,
            code: `OLT-${prefix}-01`,
            name: `Server Pusat ${br?.name || 'Cabang'}`,
            nodeType: 'olt',
            lat: baseLat,
            lng: baseLng,
            capacityPorts: 16,
            usedPorts: 6,
            splitter: 'N/A',
            rxPowerDbm: 4.5,
            parentCode: '',
            status: 'active',
            notes: 'Rack server utama NOC, uplink SFP+ 10G.',
          },
        },
        {
          id: odcId,
          data: {
            branchId,
            code: `ODC-${prefix}-01`,
            name: 'ODC Simpang Merdeka',
            nodeType: 'odc',
            lat: baseLat + 0.0022,
            lng: baseLng + 0.0028,
            capacityPorts: 144,
            usedPorts: 36,
            splitter: '1:4',
            rxPowerDbm: -11.8,
            parentCode: `OLT-${prefix}-01`,
            status: 'active',
            notes: 'Kabinet outdoor sisi timur persimpangan.',
          },
        },
        {
          id: clId,
          data: {
            branchId,
            code: `CL-${prefix}-01`,
            name: 'Closure Tiang Utara',
            nodeType: 'closure',
            lat: baseLat + 0.0038,
            lng: baseLng + 0.0011,
            capacityPorts: 24,
            usedPorts: 12,
            splitter: 'N/A',
            rxPowerDbm: -14.2,
            parentCode: `ODC-${prefix}-01`,
            status: 'active',
            notes: 'Joint closure sambungan distribusi 24 core.',
          },
        },
        {
          id: odp1Id,
          data: {
            branchId,
            code: `ODP-${prefix}-01`,
            name: 'ODP Blok A Timur',
            nodeType: 'odp',
            lat: baseLat + 0.0045,
            lng: baseLng + 0.0042,
            capacityPorts: 8,
            usedPorts: 8,
            splitter: '1:8',
            rxPowerDbm: -18.6,
            parentCode: `ODC-${prefix}-01`,
            status: 'full',
            notes: 'Semua 8 port terpakai, perlu ekspansi.',
          },
        },
        {
          id: odp2Id,
          data: {
            branchId,
            code: `ODP-${prefix}-02`,
            name: 'ODP Blok B Barat',
            nodeType: 'odp',
            lat: baseLat + 0.0052,
            lng: baseLng - 0.0015,
            capacityPorts: 8,
            usedPorts: 4,
            splitter: '1:8',
            rxPowerDbm: -27.4,
            parentCode: `CL-${prefix}-01`,
            status: 'los',
            notes: 'Indikasi redaman tinggi pasca tarikan kabel baru.',
          },
        },
        {
          id: ont1Id,
          data: {
            branchId,
            code: `ONT-${prefix}-101`,
            name: 'Pelanggan Budi Santoso',
            nodeType: 'customer',
            lat: baseLat + 0.0054,
            lng: baseLng + 0.0053,
            capacityPorts: 1,
            usedPorts: 1,
            splitter: 'N/A',
            rxPowerDbm: -19.2,
            parentCode: `ODP-${prefix}-01`,
            status: 'active',
            notes: 'ONT ZTE F670L, paket Home 50 Mbps.',
          },
        },
        {
          id: ont2Id,
          data: {
            branchId,
            code: `ONT-${prefix}-102`,
            name: 'Pelanggan Warung Maju',
            nodeType: 'customer',
            lat: baseLat + 0.0061,
            lng: baseLng - 0.0022,
            capacityPorts: 1,
            usedPorts: 1,
            splitter: 'N/A',
            rxPowerDbm: -34.0,
            parentCode: `ODP-${prefix}-02`,
            status: 'los',
            notes: 'Drop core putus tersangkut pohon.',
          },
        },
      ];
      nodeSamples.forEach((n) => {
        b1.set(doc(db, 'ftth_nodes', n.id), {
          ...n.data,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await b1.commit();

      // Batch 2: 6 Fiber Links
      const b2 = writeBatch(db);
      const linkSamples: { id: string; data: Omit<FtthLink, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'> }[] = [
        {
          id: `fl-f1-${suffix.toLowerCase()}`,
          data: {
            branchId,
            name: `Feeder OLT ke ODC-${prefix}-01`,
            linkType: 'feeder',
            fromNodeId: oltId,
            toNodeId: odcId,
            coreCount: 48,
            lengthMeters: 395,
            status: 'active',
          },
        },
        {
          id: `fl-d1-${suffix.toLowerCase()}`,
          data: {
            branchId,
            name: `Distribusi ODC ke Closure`,
            linkType: 'distribution',
            fromNodeId: odcId,
            toNodeId: clId,
            coreCount: 24,
            lengthMeters: 258,
            status: 'active',
          },
        },
        {
          id: `fl-d2-${suffix.toLowerCase()}`,
          data: {
            branchId,
            name: `Distribusi ODC ke ODP-01`,
            linkType: 'distribution',
            fromNodeId: odcId,
            toNodeId: odp1Id,
            coreCount: 12,
            lengthMeters: 299,
            status: 'active',
          },
        },
        {
          id: `fl-d3-${suffix.toLowerCase()}`,
          data: {
            branchId,
            name: `Distribusi Closure ke ODP-02`,
            linkType: 'distribution',
            fromNodeId: clId,
            toNodeId: odp2Id,
            coreCount: 12,
            lengthMeters: 326,
            status: 'planned',
          },
        },
        {
          id: `fl-dr1-${suffix.toLowerCase()}`,
          data: {
            branchId,
            name: `Drop ODP-01 ke Budi Santoso`,
            linkType: 'drop',
            fromNodeId: odp1Id,
            toNodeId: ont1Id,
            coreCount: 2,
            lengthMeters: 158,
            status: 'active',
          },
        },
        {
          id: `fl-dr2-${suffix.toLowerCase()}`,
          data: {
            branchId,
            name: `Drop ODP-02 ke Warung Maju`,
            linkType: 'drop',
            fromNodeId: odp2Id,
            toNodeId: ont2Id,
            coreCount: 2,
            lengthMeters: 126,
            status: 'cut',
          },
        },
      ];
      linkSamples.forEach((l) => {
        b2.set(doc(db, 'ftth_links', l.id), {
          ...l.data,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await b2.commit();

      showToast('Titik dan jalur contoh FTTH berhasil dimuat.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'ftth_sample');
    }
  };

  const handleSaveTicket = async (
    payload: Omit<OutageTicket, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'outage_tickets', existingId), {
          customerId: payload.customerId,
          customerName: payload.customerName,
          pppoeUser: payload.pppoeUser,
          phone: payload.phone,
          category: payload.category,
          priority: payload.priority,
          status: payload.status,
          description: payload.description,
          assignedTo: payload.assignedTo,
          resolutionNote: payload.resolutionNote,
          updatedAt: serverTimestamp(),
        });
        showToast(`Tiket ${payload.ticketNo} diperbarui.`);
      } else {
        await setDoc(doc(db, 'outage_tickets', slugId('tik')), {
          ...payload,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Tiket ${payload.ticketNo} dibuat.`);
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'outage_tickets');
    }
  };

  const handleUpdateTicketStatus = async (
    ticket: OutageTicket,
    status: TicketStatus,
    resolutionNote?: string,
  ) => {
    if (!fbUser) return;
    try {
      await updateDoc(doc(db, 'outage_tickets', ticket.id), {
        status,
        ...(resolutionNote !== undefined ? { resolutionNote } : {}),
        updatedAt: serverTimestamp(),
      });
      showToast(
        status === 'resolved'
          ? `Tiket ${ticket.ticketNo} ditandai selesai.`
          : `Tiket ${ticket.ticketNo} sedang ditangani.`,
      );
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `outage_tickets/${ticket.id}`);
    }
  };

  const handleDeleteTicket = async (id: string) => {
    if (!fbUser) return;
    try {
      await deleteDoc(doc(db, 'outage_tickets', id));
      showToast('Tiket gangguan dihapus.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `outage_tickets/${id}`);
    }
  };

  const handleSendWaForTicket = async (t: OutageTicket) => {
    if (!fbUser) return;
    try {
      const msg =
        t.status === 'resolved' || t.status === 'closed'
          ? `Halo ${t.customerName}, gangguan pada tiket ${t.ticketNo} telah selesai ditangani. Mohon cek kembali koneksi internet Anda.`
          : `Halo ${t.customerName}, laporan gangguan Anda (${t.ticketNo}) sedang diproses oleh teknisi${t.assignedTo ? ` (${t.assignedTo})` : ''}. Terima kasih atas kesabarannya.`;
      await setDoc(doc(db, 'whatsapp_logs', slugId('wal')), {
        branchId: t.branchId,
        customerName: t.customerName,
        phone: t.phone || '0800000000',
        templateName: 'Update Tiket Gangguan',
        messagePreview: msg.slice(0, 290),
        gatewayProvider: waTemplates[0]?.gatewayProvider || 'Fonnte',
        status: 'queued',
        sentBy: fbUser.uid,
        createdAt: serverTimestamp(),
      });
      showToast(`Notifikasi WA untuk ${t.ticketNo} masuk antrean.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'whatsapp_logs');
    }
  };

  const handleSeedSampleTickets = async (branchId: string) => {
    if (!fbUser || !branchId) return;
    try {
      const br = branches.find((b) => b.id === branchId);
      const code = (br?.code || 'ISP').replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
      const bCust = customers.filter((c) => c.branchId === branchId);
      const c1 = bCust[0];
      const c2 = bCust[1];

      const batch = writeBatch(db);
      const samples: Omit<OutageTicket, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>[] = [
        {
          branchId,
          ticketNo: `TIK-${code}-${suffix}-01`,
          customerId: c1?.id || '',
          customerName: c1?.fullName || 'Pelanggan Contoh A',
          pppoeUser: c1?.pppoeUser || 'cust_sample01',
          phone: c1?.phone || '081200001111',
          category: 'los',
          priority: 'critical',
          status: 'open',
          description: 'Lampu indikator LOS merah berkedip pada ONT sejak pagi.',
          assignedTo: 'Tim Teknisi 1',
          resolutionNote: '',
        },
        {
          branchId,
          ticketNo: `TIK-${code}-${suffix}-02`,
          customerId: c2?.id || '',
          customerName: c2?.fullName || 'Pelanggan Contoh B',
          pppoeUser: c2?.pppoeUser || 'cust_sample02',
          phone: c2?.phone || '081300002222',
          category: 'slow',
          priority: 'medium',
          status: 'in_progress',
          description: 'Kecepatan turun di bawah 5 Mbps pada jam sibuk malam hari.',
          assignedTo: 'NOC Cabang',
          resolutionNote: '',
        },
        {
          branchId,
          ticketNo: `TIK-${code}-${suffix}-03`,
          customerId: '',
          customerName: 'Warung Berkah',
          pppoeUser: 'warung_berkah',
          phone: '081500003333',
          category: 'router',
          priority: 'low',
          status: 'resolved',
          description: 'Permintaan reset password SSID Wi-Fi pelanggan.',
          assignedTo: 'Helpdesk',
          resolutionNote: 'SSID & password diperbarui via GenieACS.',
        },
      ];
      samples.forEach((s, i) => {
        batch.set(doc(db, 'outage_tickets', `tik-smp-${suffix.toLowerCase()}-${i + 1}`), {
          ...s,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      showToast('Contoh tiket gangguan berhasil dimuat.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'outage_tickets/sample');
    }
  };

  const handleSyncCustomersWithMikrotik = async (
    routerId: string | 'all',
    customerIds?: string[],
  ) => {
    if (!fbUser) return;
    const targetList = customers.filter((c) => {
      if (!c.pppoeUser.trim()) return false;
      if (customerIds && !customerIds.includes(c.id)) return false;
      if (routerId === 'all') return true;
      const targetRouter =
        routers.find((r) => r.id === routerId) ||
        routers.find((r) => r.branchId === c.branchId && r.mode !== 'hotspot');
      return targetRouter?.id === routerId || c.mikrotikRouterId === routerId || c.branchId === targetRouter?.branchId;
    });

    if (targetList.length === 0) {
      showToast('Tidak ada pelanggan PPPoE yang sesuai untuk disinkronkan.', 'error');
      return;
    }

    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    let syncedCount = 0;
    try {
      for (let i = 0; i < targetList.length; i += 8) {
        const chunk = targetList.slice(i, i + 8);
        const batch = writeBatch(db);
        let chunkCount = 0;
        for (const c of chunk) {
          const routerObj =
            (routerId !== 'all' ? routers.find((r) => r.id === routerId) : undefined) ||
            (c.mikrotikRouterId ? routers.find((r) => r.id === c.mikrotikRouterId) : undefined) ||
            routers.find((r) => r.branchId === c.branchId && r.mode !== 'hotspot') ||
            routers.find((r) => r.branchId === c.branchId);
          if (!routerObj) continue;

          const pkg = packages.find((p) => p.id === c.packageId);
          const profileName =
            c.status === 'isolated'
              ? 'ISOLIR'
              : pkg?.mikrotikProfile || c.mikrotikProfile || 'default';

          batch.update(doc(db, 'customers', c.id), {
            mikrotikRouterId: routerObj.id,
            mikrotikProfile: profileName,
            mikrotikSyncStatus: 'synced',
            mikrotikLastSync: nowStr,
            updatedAt: serverTimestamp(),
          });
          chunkCount++;
          syncedCount++;
        }
        if (chunkCount > 0) {
          await batch.commit();
        }
      }
      showToast(`${syncedCount} pelanggan berhasil disinkronkan dengan konfigurasi MikroTik.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'customers/mikrotik-sync');
    }
  };

  const handleImportPppoeCustomers = async (routerId: string, secrets: ParsedPppoeSecret[]) => {
    if (!fbUser) return;
    const routerObj = routers.find((r) => r.id === routerId);
    if (!routerObj) return;
    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    let imported = 0;
    try {
      for (let i = 0; i < secrets.length; i += 8) {
        const chunk = secrets.slice(i, i + 8);
        const batch = writeBatch(db);
        for (const s of chunk) {
          const pkg = packages.find(
            (p) => p.branchId === routerObj.branchId && p.mikrotikProfile.toLowerCase() === s.profile.toLowerCase(),
          );
          const displayName = (s.comment || s.name).replace(/^nusanet:[^|]*\|?\s*/i, '').trim() || s.name;
          batch.set(doc(db, 'customers', slugId('cust')), {
            branchId: routerObj.branchId,
            fullName: displayName.slice(0, 120),
            phone: '',
            address: '',
            pppoeUser: s.name,
            serviceType: s.service === 'any' ? 'static' : 'pppoe',
            packageId: pkg?.id || '',
            packageName: pkg?.name || s.profile,
            monthlyFee: pkg?.priceIdr || 0,
            status: s.disabled ? 'terminated' : s.profile.toUpperCase() === 'ISOLIR' ? 'isolated' : 'active',
            ipAddress: s.remoteAddress,
            onuSerial: '',
            oltName: '',
            ponPort: '',
            billingDay: 10,
            mikrotikRouterId: routerObj.id,
            mikrotikProfile: s.profile,
            mikrotikSyncStatus: 'synced',
            mikrotikLastSync: nowStr,
            createdBy: fbUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          imported++;
        }
        await batch.commit();
      }
      showToast(`${imported} pelanggan baru berhasil diimpor dari export MikroTik.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'customers/mikrotik-import');
    }
  };

  const handleSaveRadiusServer = async (
    payload: Omit<RadiusServer, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'radius_servers', existingId), {
          name: payload.name,
          host: payload.host,
          authPort: payload.authPort,
          acctPort: payload.acctPort,
          coaPort: payload.coaPort,
          nasIp: payload.nasIp,
          secretEnvKey: payload.secretEnvKey,
          engine: payload.engine,
          status: payload.status,
          lastSync: payload.lastSync,
          notes: payload.notes,
          updatedAt: serverTimestamp(),
        });
        showToast('Server RADIUS berhasil diperbarui.');
      } else {
        await setDoc(doc(db, 'radius_servers', slugId('rad')), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Server RADIUS baru berhasil ditambahkan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'radius_servers');
    }
  };

  const handleSaveRadiusProfile = async (
    payload: Omit<RadiusProfile, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'radius_profiles', existingId), {
          packageId: payload.packageId,
          groupName: payload.groupName,
          mikrotikRateLimit: payload.mikrotikRateLimit,
          burstLimit: payload.burstLimit,
          addressPool: payload.addressPool,
          framedProtocol: payload.framedProtocol,
          simultaneousUse: payload.simultaneousUse,
          sessionTimeoutSec: payload.sessionTimeoutSec,
          idleTimeoutSec: payload.idleTimeoutSec,
          syncStatus: payload.syncStatus,
          lastSync: payload.lastSync,
          updatedAt: serverTimestamp(),
        });
        showToast('Atribut profil RADIUS berhasil diperbarui.');
      } else {
        await setDoc(doc(db, 'radius_profiles', slugId('rp')), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Profil RADIUS untuk paket berhasil dibuat.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'radius_profiles');
    }
  };

  const handleSyncRadiusPackages = async () => {
    if (!fbUser) return;
    if (packages.length === 0) {
      showToast('Belum ada paket internet untuk disinkronkan.', 'error');
      return;
    }
    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const existingByPkg = new Map(radiusProfiles.map((p) => [p.packageId, p]));
    try {
      for (let i = 0; i < packages.length; i += 8) {
        const chunk = packages.slice(i, i + 8);
        const batch = writeBatch(db);
        for (const pkg of chunk) {
          const existing = existingByPkg.get(pkg.id);
          const groupName = existing?.groupName || pkg.mikrotikProfile || pkg.name.replace(/\s+/g, '-');
          const rateLimit = `${pkg.uploadMbps}M/${pkg.downloadMbps}M`;
          if (existing) {
            batch.update(doc(db, 'radius_profiles', existing.id), {
              packageId: pkg.id,
              groupName,
              mikrotikRateLimit: rateLimit,
              burstLimit: existing.burstLimit || '',
              addressPool: existing.addressPool || 'pool-pppoe',
              framedProtocol: existing.framedProtocol || 'PPP',
              simultaneousUse: existing.simultaneousUse ?? 1,
              sessionTimeoutSec: existing.sessionTimeoutSec ?? 0,
              idleTimeoutSec: existing.idleTimeoutSec ?? 0,
              syncStatus: 'synced',
              lastSync: nowStr,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(doc(db, 'radius_profiles', slugId('rp')), {
              branchId: pkg.branchId,
              packageId: pkg.id,
              groupName,
              mikrotikRateLimit: rateLimit,
              burstLimit: '',
              addressPool: 'pool-pppoe',
              framedProtocol: 'PPP',
              simultaneousUse: 1,
              sessionTimeoutSec: 0,
              idleTimeoutSec: 0,
              syncStatus: 'synced',
              lastSync: nowStr,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
      }
      showToast(`${packages.length} paket berhasil disinkronkan ke profil RADIUS (radgroupreply).`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'radius_profiles/sync');
    }
  };

  const handleSeedRadiusSample = async () => {
    if (!fbUser) return;
    const targetBranches =
      selectedBranchId !== 'all'
        ? branches.filter((b) => b.id === selectedBranchId)
        : branches;
    if (targetBranches.length === 0) {
      showToast('Tambahkan kantor cabang terlebih dahulu.', 'error');
      return;
    }
    const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
    try {
      for (let i = 0; i < targetBranches.length; i += 8) {
        const chunk = targetBranches.slice(i, i + 8);
        const batch = writeBatch(db);
        chunk.forEach((b, idx) => {
          const codeClean = b.code.toUpperCase().replace(/[^A-Z0-9]/g, '_');
          const octet = 50 + ((i + idx) % 100);
          const srvId = `rad-smp-${b.id}`.slice(0, 60);
          batch.set(doc(db, 'radius_servers', srvId), {
            branchId: b.id,
            name: `FreeRADIUS ${b.name}`,
            host: `10.10.0.${octet}`,
            authPort: 1812,
            acctPort: 1813,
            coaPort: 3799,
            nasIp: routers.find((r) => r.branchId === b.id)?.host || `10.10.${idx + 1}.1`,
            secretEnvKey: `ENV_RADIUS_${codeClean}`.slice(0, 60),
            engine: 'FreeRADIUS',
            status: 'online',
            lastSync: nowStr,
            notes: 'Autentikasi PPPoE terpusat & accounting interim 5 menit.',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
      // Also sync packages right after seeding servers
      if (packages.length > 0) {
        const existingByPkg = new Map(radiusProfiles.map((p) => [p.packageId, p]));
        for (let i = 0; i < packages.length; i += 8) {
          const chunk = packages.slice(i, i + 8);
          const batch = writeBatch(db);
          for (const pkg of chunk) {
            const existing = existingByPkg.get(pkg.id);
            if (existing) continue;
            batch.set(doc(db, 'radius_profiles', slugId('rp')), {
              branchId: pkg.branchId,
              packageId: pkg.id,
              groupName: pkg.mikrotikProfile || pkg.name.replace(/\s+/g, '-'),
              mikrotikRateLimit: `${pkg.uploadMbps}M/${pkg.downloadMbps}M`,
              burstLimit: '',
              addressPool: 'pool-pppoe',
              framedProtocol: 'PPP',
              simultaneousUse: 1,
              sessionTimeoutSec: 0,
              idleTimeoutSec: 0,
              syncStatus: 'synced',
              lastSync: nowStr,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      }
      showToast('Contoh server RADIUS & sinkronisasi paket berhasil dimuat.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'radius_servers/sample');
    }
  };

  const handleCreateHotspotBatch = async (payload: Omit<HotspotBatch, 'id' | 'createdBy' | 'createdAt'>) => {
    if (!fbUser) return;
    try {
      await setDoc(doc(db, 'hotspot_batches', slugId('hsb')), {
        ...payload,
        createdBy: fbUser.uid,
        createdAt: serverTimestamp(),
      });
      showToast(`Batch ${payload.batchCode} (${payload.quantity} voucher) berhasil dibuat.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'hotspot_batches');
    }
  };

  const handleSaveWaTemplate = async (payload: Omit<WhatsAppTemplate, 'id' | 'updatedAt'>, existingId?: string) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'whatsapp_templates', existingId), {
          name: payload.name,
          triggerEvent: payload.triggerEvent,
          gatewayProvider: payload.gatewayProvider,
          messageBody: payload.messageBody,
          active: payload.active,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'whatsapp_templates', slugId('wat')), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Template WhatsApp disimpan.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'whatsapp_templates');
    }
  };

  const handleSendWaManual = async (payload: {
    branchId: string;
    customerName: string;
    phone: string;
    templateName: string;
    messagePreview: string;
    gatewayProvider: string;
  }) => {
    if (!fbUser) return;
    try {
      await setDoc(doc(db, 'whatsapp_logs', slugId('wal')), {
        ...payload,
        status: 'queued',
        sentBy: fbUser.uid,
        createdAt: serverTimestamp(),
      });
      showToast('Pesan masuk ke antrean WhatsApp Gateway.');
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'whatsapp_logs');
    }
  };

  const handleSaveBranch = async (payload: Omit<Branch, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'branches', existingId), {
          code: payload.code,
          name: payload.name,
          city: payload.city,
          address: payload.address,
          phone: payload.phone,
          managerName: payload.managerName,
          status: payload.status,
          updatedAt: serverTimestamp(),
        });
        showToast('Kantor cabang diperbarui.');
      } else {
        await setDoc(doc(db, 'branches', slugId('br')), {
          ...payload,
          createdBy: fbUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Kantor cabang baru ditambahkan.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'branches');
    }
  };

  const handleSaveRole = async (payload: Omit<Role, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
    if (!fbUser) return;
    try {
      if (existingId) {
        await updateDoc(doc(db, 'roles', existingId), {
          name: payload.name,
          description: payload.description,
          branchScope: payload.branchScope,
          permissions: payload.permissions,
          updatedAt: serverTimestamp(),
        });
        showToast('Custom role diperbarui.');
      } else {
        const id = payload.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 32) || slugId('role');
        await setDoc(doc(db, 'roles', `${id}-${Math.random().toString(36).slice(2, 5)}`), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Custom role baru dibuat.');
      }
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, 'roles');
    }
  };

  const handleUpdateUserAccess = async (
    target: UserAccount,
    roleId: string,
    branchIds: string[],
    status: UserAccount['status'],
  ) => {
    if (!fbUser) return;
    try {
      await updateDoc(doc(db, 'users', target.id), {
        roleId,
        branchIds,
        status,
        updatedAt: serverTimestamp(),
      });
      showToast(`Hak akses ${target.displayName} diperbarui.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${target.id}`);
    }
  };

  const handleSyncPresetRoles = async () => {
    if (!fbUser) return;
    try {
      const missing: typeof PRESET_ROLES = [];
      for (const preset of PRESET_ROLES) {
        const snap = await getDoc(doc(db, 'roles', preset.id));
        if (!snap.exists()) missing.push(preset);
      }
      if (missing.length === 0) {
        showToast('Seluruh level role standar sudah tersinkron di database.');
        return;
      }
      const batch = writeBatch(db);
      missing.slice(0, 8).forEach((preset) => {
        batch.set(doc(db, 'roles', preset.id), {
          name: preset.name,
          description: preset.description,
          branchScope: preset.branchScope,
          permissions: preset.permissions,
          isSystem: preset.isSystem,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      showToast(`${missing.length} level role standar berhasil disinkronkan ke database.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'roles/sync_presets');
    }
  };

  const handleCreateUser = async (payload: SaveUserPayload) => {
    if (!fbUser) return;
    try {
      const normalizedEmail = payload.email.trim().toLowerCase();
      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        showToast('Email tersebut sudah terdaftar di daftar user.', 'error');
        return;
      }
      const uid = slugId('usr');
      const batch = writeBatch(db);
      const presetMatch = PRESET_ROLES.find((p) => p.id === payload.roleId);
      if (presetMatch && !roles.some((r) => r.id === presetMatch.id)) {
        const roleSnap = await getDoc(doc(db, 'roles', presetMatch.id));
        if (!roleSnap.exists()) {
          batch.set(doc(db, 'roles', presetMatch.id), {
            name: presetMatch.name,
            description: presetMatch.description,
            branchScope: presetMatch.branchScope,
            permissions: presetMatch.permissions,
            isSystem: presetMatch.isSystem,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.set(doc(db, 'users', uid), {
        uid,
        email: normalizedEmail,
        displayName: payload.displayName,
        roleId: payload.roleId,
        branchIds: payload.branchIds,
        status: payload.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`User "${payload.displayName}" ditambahkan & disinkronkan ke database.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'users');
    }
  };

  const handleUpdateUser = async (target: UserAccount, payload: SaveUserPayload) => {
    if (!fbUser) return;
    try {
      const batch = writeBatch(db);
      const presetMatch = PRESET_ROLES.find((p) => p.id === payload.roleId);
      if (presetMatch && !roles.some((r) => r.id === presetMatch.id)) {
        const roleSnap = await getDoc(doc(db, 'roles', presetMatch.id));
        if (!roleSnap.exists()) {
          batch.set(doc(db, 'roles', presetMatch.id), {
            name: presetMatch.name,
            description: presetMatch.description,
            branchScope: presetMatch.branchScope,
            permissions: presetMatch.permissions,
            isSystem: presetMatch.isSystem,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      batch.update(doc(db, 'users', target.id), {
        displayName: payload.displayName,
        email: payload.email.trim().toLowerCase(),
        roleId: payload.roleId,
        branchIds: payload.branchIds,
        status: payload.status,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Data user "${payload.displayName}" diperbarui.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${target.id}`);
    }
  };

  const handleDeleteUser = async (target: UserAccount) => {
    if (!fbUser) return;
    if (target.uid === fbUser.uid) {
      showToast('Anda tidak dapat menghapus akun sendiri.', 'error');
      return;
    }
    try {
      await deleteDoc(doc(db, 'users', target.id));
      showToast(`User "${target.displayName}" dihapus dari database.`);
      await loadWorkspaceData(fbUser, selectedBranchId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${target.id}`);
    }
  };

  // --- Auth & Pending Gates ---
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 text-sm text-zinc-500 dark:text-zinc-400">
        Memuat ruang kerja...
      </div>
    );
  }

  if (!fbUser) {
    return <LoginView />;
  }

  if (!fbUser.emailVerified && !auth.currentUser?.emailVerified) {
    return (
      <div className="min-h-screen relative flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 p-6 transition-colors duration-200">
        <div className="absolute top-5 right-5">
          <ThemeToggle />
        </div>
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto mb-4">
            <Mail className="w-6 h-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-50">
            Verifikasi Email Diperlukan
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed">
            Kami telah mengirimkan tautan verifikasi ke{' '}
            <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{fbUser.email}</span>.
            Klik tautan tersebut di kotak masuk atau folder spam, lalu lanjutkan ke panel.
          </p>

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              disabled={checkingVerify}
              onClick={async () => {
                setCheckingVerify(true);
                try {
                  await fbUser.reload();
                  if (auth.currentUser?.emailVerified) {
                    await auth.currentUser.getIdToken(true);
                    setVerifyTick((t) => t + 1);
                    showToast('Email berhasil diverifikasi.');
                    await loadWorkspaceData(auth.currentUser, selectedBranchId);
                  } else {
                    showToast('Email belum terverifikasi. Silakan cek kotak masuk Anda.', 'error');
                  }
                } catch {
                  showToast('Gagal memeriksa status verifikasi.', 'error');
                } finally {
                  setCheckingVerify(false);
                }
              }}
              className="w-full px-4 py-2.5 text-sm font-semibold bg-teal-700 dark:bg-teal-600 text-white rounded-xl hover:bg-teal-800 dark:hover:bg-teal-500 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {checkingVerify ? 'Memeriksa...' : 'Saya Sudah Verifikasi'}
            </button>

            <button
              type="button"
              disabled={resendingVerify}
              onClick={async () => {
                setResendingVerify(true);
                try {
                  await resendVerificationEmail();
                  showToast('Email verifikasi baru telah dikirim ulang.');
                } catch {
                  showToast('Gagal mengirim ulang email. Tunggu sebentar lalu coba lagi.', 'error');
                } finally {
                  setResendingVerify(false);
                }
              }}
              className="w-full px-4 py-2.5 text-sm font-medium bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 border border-zinc-300 dark:border-zinc-700 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {resendingVerify ? 'Mengirim...' : 'Kirim Ulang Email Verifikasi'}
            </button>

            <button
              type="button"
              onClick={() => void logOut()}
              className="w-full px-4 py-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
            >
              Keluar / Ganti Akun
            </button>
          </div>
        </div>
        {toast && <ToastNotice message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      </div>
    );
  }

  const isPendingUser = !isSuperAdmin && profile && profile.branchIds.length === 0;

  return (
    <div className="min-h-screen flex bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 transition-colors duration-200">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-zinc-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <span className="font-display text-lg font-extrabold tracking-tight text-teal-700 dark:text-teal-400 whitespace-nowrap">
            NusaNet Billing
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md cursor-pointer"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-1.5 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.key;
                  const allowed = hasPerm(item.perm);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setSection(item.key);
                        setSidebarOpen(false);
                      }}
                      disabled={!allowed && !isSuperAdmin}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 font-semibold'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700 dark:text-teal-400' : ''}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-3">
            <img
              src={fbUser.photoURL || '/src/assets/images/avatar_isp_operator_1798352369075.jpg'}
              alt={fbUser.displayName || 'Operator'}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover bg-zinc-200 dark:bg-zinc-800 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {profile?.displayName || fbUser.displayName || fbUser.email}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {currentRole?.name || getDefaultRoleLabel(profile?.roleId || 'viewer-pending')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logOut()}
              title="Keluar"
              className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md shrink-0 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {mapsQuotaExceeded && (
          <div className="no-print sticky top-0 z-50 bg-amber-50 dark:bg-amber-950/70 border-b border-amber-300 dark:border-amber-800 px-4 py-2 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Peringatan Kuota Google Maps:</strong> Batas kuota demo atau autentikasi API Maps telah tercapai.
            </span>
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline text-amber-900 dark:text-amber-300 hover:text-amber-700 dark:hover:text-amber-100"
            >
              Pelajari cara mengatasi batas kuota
            </a>
          </div>
        )}
        <header className="no-print sticky top-0 z-20 h-16 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg cursor-pointer"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-sm font-bold text-zinc-800 dark:text-zinc-100 truncate">
              {NAV_GROUPS.flatMap((g) => g.items).find((i) => i.key === section)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Pilih kantor cabang"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-600/25 dark:focus:ring-teal-400/25 max-w-[190px]"
            >
              <option value="all">{isSuperAdmin ? 'Semua Cabang' : 'Cabang Ditugaskan'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => fbUser && void loadWorkspaceData(fbUser, selectedBranchId)}
              disabled={loadingData}
              className="p-2 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 cursor-pointer transition-colors"
              title="Muat ulang data"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {isPendingUser ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 max-w-xl mx-auto mt-10 text-center">
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50">Akun Menunggu Penugasan Cabang</h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-2 leading-relaxed">
                Akun <span className="font-mono text-zinc-900 dark:text-zinc-100">{fbUser.email}</span> berhasil terdaftar. Minta Super Admin Pusat untuk menetapkan role kustom serta kantor cabang Anda melalui menu User &amp; Custom Role.
              </p>
              <button
                type="button"
                onClick={() => setSection('phpkit')}
                className="mt-5 px-4 py-2 text-sm font-semibold bg-teal-700 dark:bg-teal-600 text-white rounded-lg hover:bg-teal-800 dark:hover:bg-teal-500 cursor-pointer"
              >
                Lihat Paket Struktur PHP &amp; MySQL
              </button>
            </div>
          ) : (
            <>
              {section === 'dashboard' && (
                <DashboardView
                  branches={branches}
                  customers={customers}
                  invoices={invoices}
                  routers={routers}
                  cpes={cpes}
                  olts={olts}
                  hotspotBatches={hotspotBatches}
                  selectedBranchId={selectedBranchId}
                  isSuperAdmin={isSuperAdmin}
                  seeding={seeding}
                  onSeedDemo={handleSeedDemo}
                  onNavigate={setSection}
                />
              )}
              {section === 'registrations' && (
                <RegistrationsView
                  registrations={registrations}
                  branches={branches}
                  packages={packages}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('customers.manage')}
                  canSendWa={hasPerm('whatsapp.send')}
                  onCreateRegistration={handleCreateRegistration}
                  onMarkSurvey={handleMarkRegistrationSurvey}
                  onApproveRegistration={handleApproveRegistration}
                  onRejectRegistration={handleRejectRegistration}
                  onDeleteRegistration={(id) => handleDeleteDoc('customer_registrations', id, 'Pendaftaran')}
                  onSendWhatsAppUpdate={handleSendWaForRegistration}
                  onSeedSampleRegistrations={handleSeedSampleRegistrations}
                />
              )}
              {section === 'customers' && (
                <CustomersView
                  customers={customers}
                  branches={branches}
                  packages={packages}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('customers.manage')}
                  canIsolate={hasPerm('customers.isolate')}
                  canCreateInvoice={hasPerm('invoices.manage')}
                  onSaveCustomer={handleSaveCustomer}
                  onToggleStatus={handleToggleCustomerStatus}
                  onDeleteCustomer={handleDeleteCustomer}
                  onQuickInvoice={handleQuickInvoice}
                  onLocateCustomer={(c) => {
                    setFocusCustomerId(c.id);
                    setSection('ftth');
                  }}
                />
              )}
              {section === 'invoices' && (
                <InvoicesView
                  invoices={invoices}
                  customers={customers}
                  branches={branches}
                  canManage={hasPerm('invoices.manage')}
                  canPay={hasPerm('invoices.pay')}
                  canSendWa={hasPerm('whatsapp.send')}
                  isSuperAdmin={isSuperAdmin}
                  activeLogoUrl={activeLogoUrl}
                  appConfig={appConfig}
                  onCreateInvoice={handleCreateInvoice}
                  onSeedSampleInvoices={handleSeedSampleInvoices}
                  onMarkPaid={handleMarkInvoicePaid}
                  onSendWhatsAppReminder={handleSendWhatsAppForInvoice}
                  onDeleteInvoice={handleDeleteInvoice}
                />
              )}
              {section === 'accounting' && (
                <AccountingView
                  entries={ledgerEntries}
                  invoices={invoices}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('invoices.manage') || isSuperAdmin}
                  activeLogoUrl={activeLogoUrl}
                  appConfig={appConfig}
                  onSaveEntry={handleSaveLedgerEntry}
                  onDeleteEntry={(id) => handleDeleteDoc('ledger_entries', id, 'Transaksi buku kas')}
                  onSyncPaidInvoices={handleSyncPaidInvoicesToLedger}
                />
              )}
              {section === 'packages' && (
                <PackagesView
                  packages={packages}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('packages.manage')}
                  onSavePackage={handleSavePackage}
                  onDeletePackage={(id) => handleDeleteDoc('packages', id, 'Paket')}
                />
              )}
              {section === 'tickets' && (
                <TicketsView
                  tickets={tickets}
                  customers={customers}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('tickets.manage') || hasPerm('customers.manage')}
                  canSendWa={hasPerm('whatsapp.send')}
                  onSaveTicket={handleSaveTicket}
                  onUpdateTicketStatus={handleUpdateTicketStatus}
                  onDeleteTicket={handleDeleteTicket}
                  onSendWhatsAppUpdate={handleSendWaForTicket}
                  onLocateCustomer={(customerId) => {
                    setFocusCustomerId(customerId);
                    setSection('ftth');
                  }}
                  onSeedSampleTickets={handleSeedSampleTickets}
                />
              )}
              {section === 'mikrotik' && (
                <MikrotikView
                  routers={routers}
                  customers={customers}
                  packages={packages}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('mikrotik.manage')}
                  onSaveRouter={handleSaveRouter}
                  onDeleteRouter={(id) => handleDeleteDoc('mikrotik_routers', id, 'Router')}
                  onSyncCustomers={handleSyncCustomersWithMikrotik}
                  onImportPppoeCustomers={handleImportPppoeCustomers}
                />
              )}
              {section === 'radius' && (
                <RadiusView
                  servers={radiusServers}
                  profiles={radiusProfiles}
                  packages={packages}
                  customers={customers}
                  routers={routers}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('radius.manage')}
                  onSaveServer={handleSaveRadiusServer}
                  onDeleteServer={(id) => handleDeleteDoc('radius_servers', id, 'Server RADIUS')}
                  onSaveProfile={handleSaveRadiusProfile}
                  onSyncPackages={handleSyncRadiusPackages}
                  onSeedSampleServers={handleSeedRadiusSample}
                />
              )}
              {section === 'genieacs' && (
                <GenieAcsView
                  devices={cpes}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canProvision={hasPerm('genieacs.provision')}
                  onSaveDevice={handleSaveGenieAcs}
                  onDeleteDevice={(id) => handleDeleteDoc('genieacs_devices', id, 'Perangkat ONT')}
                />
              )}
              {section === 'olt' && (
                <OltView
                  olts={olts}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('olt.manage')}
                  onSaveOlt={handleSaveOlt}
                  onDeleteOlt={(id) => handleDeleteDoc('olt_devices', id, 'Perangkat OLT')}
                />
              )}
              {section === 'ftth' && (
                <FtthMapView
                  nodes={ftthNodes}
                  links={ftthLinks}
                  customers={customers}
                  invoices={invoices}
                  cpes={cpes}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('ftth.manage') || hasPerm('customers.manage')}
                  canIsolate={hasPerm('customers.isolate')}
                  initialFocusCustomerId={focusCustomerId}
                  onClearInitialFocusCustomer={() => setFocusCustomerId(null)}
                  onSaveNode={handleSaveFtthNode}
                  onDeleteNode={handleDeleteFtthNode}
                  onSaveLink={handleSaveFtthLink}
                  onDeleteLink={handleDeleteFtthLink}
                  onSaveCustomerLocation={handleSaveCustomerLocation}
                  onToggleCustomerStatus={handleToggleCustomerStatus}
                  onSeedSample={handleSeedFtthSample}
                  onSeedCustomerCoords={handleSeedCustomerCoords}
                />
              )}
              {section === 'hotspot' && (
                <HotspotView
                  batches={hotspotBatches}
                  branches={branches}
                  routers={routers}
                  selectedBranchId={selectedBranchId}
                  canGenerate={hasPerm('hotspot.generate')}
                  onCreateBatch={handleCreateHotspotBatch}
                  onDeleteBatch={(id) => handleDeleteDoc('hotspot_batches', id, 'Batch voucher')}
                />
              )}
              {section === 'whatsapp' && (
                <WhatsAppView
                  templates={waTemplates}
                  logs={waLogs}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canSend={hasPerm('whatsapp.send')}
                  onSaveTemplate={handleSaveWaTemplate}
                  onDeleteTemplate={(id) => handleDeleteDoc('whatsapp_templates', id, 'Template WA')}
                  onSendManual={handleSendWaManual}
                />
              )}
              {section === 'branches' && (
                <BranchesView
                  branches={branches}
                  canManage={isSuperAdmin}
                  onSaveBranch={handleSaveBranch}
                  onDeleteBranch={(id) => handleDeleteDoc('branches', id, 'Cabang')}
                />
              )}
              {section === 'users' && (
                <UsersView
                  users={users}
                  roles={roles}
                  branches={branches}
                  currentUserId={fbUser.uid}
                  isSuperAdmin={isSuperAdmin}
                  onCreateUser={handleCreateUser}
                  onUpdateUser={handleUpdateUser}
                  onDeleteUser={handleDeleteUser}
                  onSyncPresetRoles={handleSyncPresetRoles}
                  onOpenRolesPage={() => setSection('rbac')}
                />
              )}
              {section === 'rbac' && (
                <RbacView
                  roles={roles}
                  users={users}
                  branches={branches}
                  isSuperAdmin={isSuperAdmin}
                  onSaveRole={handleSaveRole}
                  onDeleteRole={(id) => handleDeleteDoc('roles', id, 'Role')}
                  onUpdateUserAccess={handleUpdateUserAccess}
                />
              )}
              {section === 'files' && (
                <FileManagerView
                  files={managedFiles}
                  customers={customers}
                  registrations={registrations}
                  branches={branches}
                  selectedBranchId={selectedBranchId}
                  canManage={hasPerm('customers.manage') || isSuperAdmin}
                  isSuperAdmin={isSuperAdmin}
                  onSaveFile={handleSaveManagedFile}
                  onSetActiveLogo={handleSetActiveLogo}
                  onDeleteFile={(id) => handleDeleteDoc('managed_files', id, 'Berkas')}
                  onRestoreBackupFile={(file) => {
                    setPendingRestoreFile(file);
                    setSection('backup');
                  }}
                />
              )}
              {section === 'backup' && (
                <BackupRestoreView
                  backupFiles={backupFilesInFm}
                  branches={branches}
                  collectionCounts={backupCollectionCounts}
                  isSuperAdmin={isSuperAdmin}
                  companyName={appConfig?.companyName || 'NusaNet Billing'}
                  initialRestoreFile={pendingRestoreFile}
                  onClearInitialRestoreFile={() => setPendingRestoreFile(null)}
                  onBuildBackupPayload={handleBuildBackupPayload}
                  onSaveBackupToFileManager={handleSaveBackupToFileManager}
                  onRestoreBackup={handleRestoreBackup}
                  onDeleteBackupFile={(id) => handleDeleteDoc('managed_files', id, 'Snapshot backup')}
                  onOpenFileManager={() => setSection('files')}
                />
              )}
              {section === 'config' && (
                <ConfigurationView
                  config={appConfig}
                  canManage={isSuperAdmin}
                  onSaveConfig={handleSaveAppConfig}
                />
              )}
              {section === 'phpkit' && <PhpKitView />}
            </>
          )}
        </main>
      </div>

      {toast && <ToastNotice message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
