export interface PermissionDefinition {
  key: string;
  label: string;
  group: string;
  description: string;
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  { key: 'dashboard.view', label: 'Lihat Ringkasan', group: 'Utama', description: 'Melihat grafik pendapatan dan ringkasan pelanggan cabang' },
  { key: 'customers.view', label: 'Lihat Pelanggan', group: 'Pelanggan', description: 'Melihat daftar pelanggan & detail koneksi PPPoE' },
  { key: 'customers.manage', label: 'Kelola Pelanggan', group: 'Pelanggan', description: 'Tambah, ubah, dan hapus data pelanggan' },
  { key: 'customers.isolate', label: 'Isolir / Aktifkan', group: 'Pelanggan', description: 'Mengisolir atau mengaktifkan ulang layanan pelanggan' },
  { key: 'tickets.view', label: 'Lihat Gangguan', group: 'Pelanggan', description: 'Melihat daftar tiket gangguan dan keluhan pelanggan' },
  { key: 'tickets.manage', label: 'Kelola Gangguan', group: 'Pelanggan', description: 'Membuat, menugaskan teknisi, dan menyelesaikan tiket gangguan' },
  { key: 'invoices.view', label: 'Lihat Tagihan', group: 'Billing', description: 'Melihat daftar invoice dan status pembayaran' },
  { key: 'invoices.manage', label: 'Buat & Ubah Invoice', group: 'Billing', description: 'Membuat tagihan bulanan dan memperbarui jatuh tempo' },
  { key: 'invoices.pay', label: 'Konfirmasi Lunas', group: 'Billing', description: 'Menandai tagihan sebagai lunas dan mencatat metode bayar' },
  { key: 'packages.view', label: 'Lihat Paket', group: 'Layanan', description: 'Melihat katalog paket PPPoE, Hotspot, dan Dedicated' },
  { key: 'packages.manage', label: 'Kelola Paket', group: 'Layanan', description: 'Tambah/ubah tarif dan mapping profile MikroTik' },
  { key: 'mikrotik.view', label: 'Lihat MikroTik', group: 'Jaringan', description: 'Melihat daftar router dan sesi aktif' },
  { key: 'mikrotik.manage', label: 'Kelola MikroTik', group: 'Jaringan', description: 'Tambah router, ubah host/port, dan sinkronisasi' },
  { key: 'radius.view', label: 'Lihat RADIUS', group: 'Jaringan', description: 'Melihat konfigurasi RADIUS server dan profil grup PPPoE' },
  { key: 'radius.manage', label: 'Kelola RADIUS', group: 'Jaringan', description: 'Mengelola NAS, menyinkronkan profil paket, dan mengekspor konfigurasi FreeRADIUS' },
  { key: 'genieacs.view', label: 'Lihat GenieACS', group: 'Jaringan', description: 'Melihat inventaris ONT/ONU dan nilai Rx/Tx power' },
  { key: 'genieacs.provision', label: 'Provisioning ONU', group: 'Jaringan', description: 'Ubah SSID, reboot/refresh CPE, dan kelola perangkat TR-069' },
  { key: 'olt.view', label: 'Lihat OLT', group: 'Jaringan', description: 'Melihat daftar perangkat OLT dan port PON' },
  { key: 'olt.manage', label: 'Kelola OLT', group: 'Jaringan', description: 'Tambah OLT, catat utilisasi port, dan status ONU' },
  { key: 'ftth.view', label: 'Lihat Peta FTTH', group: 'Jaringan', description: 'Melihat peta topologi OLT, ODC, ODP, dan jalur kabel fiber' },
  { key: 'ftth.manage', label: 'Kelola Peta FTTH', group: 'Jaringan', description: 'Menambah, memindahkan, dan menghubungkan titik FTTH serta jalur fiber' },
  { key: 'hotspot.view', label: 'Lihat Voucher', group: 'Hotspot', description: 'Melihat riwayat batch voucher hotspot' },
  { key: 'hotspot.generate', label: 'Generate Voucher', group: 'Hotspot', description: 'Membuat batch voucher baru, cetak kartu, dan ekspor CSV/RSC' },
  { key: 'whatsapp.view', label: 'Lihat Log WA', group: 'WhatsApp', description: 'Melihat template pesan dan riwayat pengiriman' },
  { key: 'whatsapp.send', label: 'Kirim & Kelola WA', group: 'WhatsApp', description: 'Mengelola template gateway dan mengirim notifikasi tagihan' },
  { key: 'branches.manage', label: 'Kelola Cabang', group: 'Administrasi', description: 'Tambah dan perbarui kantor cabang ISP' },
  { key: 'roles.manage', label: 'Kelola Custom Role', group: 'Administrasi', description: 'Membuat dan menyunting matriks permission role' },
  { key: 'users.manage', label: 'Kelola Operator', group: 'Administrasi', description: 'Mengatur role dan akses cabang setiap akun operator' },
  { key: 'phpkit.export', label: 'Ekspor PHP & MySQL', group: 'Administrasi', description: 'Mengakses dan mengunduh blueprint struktur PHP/MySQL' },
];

export const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);

export const PERMISSION_GROUPS = Array.from(new Set(PERMISSION_CATALOG.map((p) => p.group)));

export interface PresetRoleDefinition {
  id: string;
  name: string;
  description: string;
  branchScope: 'all' | 'assigned';
  permissions: string[];
  isSystem: boolean;
}

export const PRESET_ROLES: PresetRoleDefinition[] = [
  {
    id: 'super-admin',
    name: 'Super Admin',
    description: 'Akses penuh lintas seluruh kantor cabang, manajemen user, custom role, dan integrasi jaringan.',
    branchScope: 'all',
    permissions: ALL_PERMISSION_KEYS,
    isSystem: true,
  },
  {
    id: 'admin',
    name: 'Admin',
    description: 'Mengelola operasional pelanggan, registrasi, tagihan, paket, gangguan, hotspot, dan WhatsApp di cabang yang ditugaskan.',
    branchScope: 'assigned',
    permissions: [
      'dashboard.view',
      'customers.view',
      'customers.manage',
      'customers.isolate',
      'tickets.view',
      'tickets.manage',
      'invoices.view',
      'invoices.manage',
      'invoices.pay',
      'packages.view',
      'packages.manage',
      'hotspot.view',
      'hotspot.generate',
      'whatsapp.view',
      'whatsapp.send',
    ],
    isSystem: false,
  },
  {
    id: 'marketing',
    name: 'Marketing',
    description: 'Menangani akuisisi calon pelanggan, registrasi baru, melihat paket internet, dan kirim penawaran lewat WhatsApp.',
    branchScope: 'assigned',
    permissions: [
      'dashboard.view',
      'customers.view',
      'customers.manage',
      'packages.view',
      'whatsapp.view',
      'whatsapp.send',
    ],
    isSystem: false,
  },
  {
    id: 'mitra',
    name: 'Mitra',
    description: 'Partner/reseller cabang untuk mengelola voucher hotspot serta memantau pelanggan, paket, dan tagihan wilayahnya.',
    branchScope: 'assigned',
    permissions: [
      'dashboard.view',
      'customers.view',
      'invoices.view',
      'packages.view',
      'hotspot.view',
      'hotspot.generate',
    ],
    isSystem: false,
  },
  {
    id: 'teknisi',
    name: 'Teknisi',
    description: 'Menangani tiket gangguan, peta FTTH, MikroTik, RADIUS, GenieACS TR-069, OLT, dan isolir/aktifkan layanan.',
    branchScope: 'assigned',
    permissions: [
      'dashboard.view',
      'customers.view',
      'customers.isolate',
      'tickets.view',
      'tickets.manage',
      'mikrotik.view',
      'mikrotik.manage',
      'radius.view',
      'genieacs.view',
      'genieacs.provision',
      'olt.view',
      'olt.manage',
      'ftth.view',
      'ftth.manage',
    ],
    isSystem: false,
  },
  {
    id: 'billing-staff',
    name: 'Kasir & Billing',
    description: 'Mencatat pembayaran lunas, memantau tunggakan, dan mengirim pengingat tagihan WhatsApp.',
    branchScope: 'assigned',
    permissions: [
      'dashboard.view',
      'customers.view',
      'invoices.view',
      'invoices.pay',
      'hotspot.view',
      'hotspot.generate',
      'whatsapp.view',
      'whatsapp.send',
    ],
    isSystem: false,
  },
  {
    id: 'viewer-pending',
    name: 'Lainnya (Menunggu Penugasan)',
    description: 'Level dasar bagi user baru sebelum diberikan hak akses operasional oleh Super Admin.',
    branchScope: 'assigned',
    permissions: [],
    isSystem: true,
  },
];

export function getDefaultRoleLabel(roleId: string): string {
  const found = PRESET_ROLES.find((r) => r.id === roleId);
  if (found) return found.name;
  switch (roleId) {
    case 'branch-manager':
      return 'Manajer Cabang';
    case 'noc-engineer':
      return 'Teknisi NOC';
    default:
      return roleId;
  }
}

export const BOOTSTRAP_ADMIN_EMAIL = 'umartriwangga@gmail.com';
