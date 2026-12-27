import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { ALL_PERMISSION_KEYS } from './permissions';
import { getCurrentPeriod } from './format';

export async function initializeDemoDataset(
  adminUid: string,
  adminEmail: string,
  adminName: string,
): Promise<'seeded' | 'already_initialized'> {
  const sentinelRef = doc(db, 'meta', 'seed');
  try {
    const snap = await getDoc(sentinelRef);
    if (snap.exists()) {
      return 'already_initialized';
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'meta/seed');
  }

  const ts = serverTimestamp();
  const period = getCurrentPeriod();

  const branches = [
    {
      id: 'br-jkt-pusat',
      code: 'JKT-01',
      name: 'Cabang Jakarta Pusat',
      city: 'Jakarta Pusat',
      address: 'Jl. KH. Mas Mansyur No. 42, Tanah Abang',
      phone: '0812-8000-1001',
      managerName: 'Hendra Wijaya',
      status: 'active',
    },
    {
      id: 'br-bdg-utara',
      code: 'BDG-02',
      name: 'Cabang Bandung Utara',
      city: 'Bandung',
      address: 'Jl. Ir. H. Juanda No. 118, Dago',
      phone: '0813-2200-2002',
      managerName: 'Rina Marlina',
      status: 'active',
    },
    {
      id: 'br-sby-timur',
      code: 'SBY-03',
      name: 'Cabang Surabaya Timur',
      city: 'Surabaya',
      address: 'Jl. Dharmawangsa Raya No. 74, Gubeng',
      phone: '0811-3300-3003',
      managerName: 'Dimas Pratama',
      status: 'active',
    },
  ];

  const roles = [
    {
      id: 'super-admin',
      name: 'Super Admin Pusat',
      description: 'Akses penuh lintas seluruh kantor cabang, integrasi jaringan, dan pengaturan role.',
      branchScope: 'all',
      permissions: ALL_PERMISSION_KEYS,
      isSystem: true,
    },
    {
      id: 'branch-manager',
      name: 'Manajer Cabang',
      description: 'Mengelola operasional pelanggan, tagihan, voucher hotspot, dan laporan di cabang yang ditugaskan.',
      branchScope: 'assigned',
      permissions: [
        'dashboard.view', 'customers.view', 'customers.manage', 'customers.isolate',
        'invoices.view', 'invoices.manage', 'invoices.pay', 'packages.view',
        'mikrotik.view', 'genieacs.view', 'olt.view', 'hotspot.view', 'hotspot.generate',
        'whatsapp.view', 'whatsapp.send',
      ],
      isSystem: false,
    },
    {
      id: 'billing-staff',
      name: 'Kasir & Billing',
      description: 'Mencatat pembayaran lunas, memantau tunggakan, dan mengirim pengingat WhatsApp.',
      branchScope: 'assigned',
      permissions: [
        'dashboard.view', 'customers.view', 'invoices.view', 'invoices.pay',
        'hotspot.view', 'hotspot.generate', 'whatsapp.view', 'whatsapp.send',
      ],
      isSystem: false,
    },
    {
      id: 'noc-engineer',
      name: 'Teknisi NOC',
      description: 'Memantau MikroTik, provisioning ONT GenieACS, memeriksa redaman OLT, dan isolir pelanggan.',
      branchScope: 'assigned',
      permissions: [
        'dashboard.view', 'customers.view', 'customers.isolate',
        'mikrotik.view', 'mikrotik.manage', 'genieacs.view', 'genieacs.provision',
        'olt.view', 'olt.manage', 'phpkit.export',
      ],
      isSystem: false,
    },
    {
      id: 'viewer-pending',
      name: 'Menunggu Penugasan',
      description: 'Role default bagi operator baru sebelum ditetapkan ke kantor cabang oleh Super Admin.',
      branchScope: 'assigned',
      permissions: [],
      isSystem: true,
    },
  ];

  // Check if admin profile already exists so we preserve its immutable createdAt field
  const userRef = doc(db, 'users', adminUid);
  let userExists = false;
  try {
    const userSnap = await getDoc(userRef);
    userExists = userSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${adminUid}`);
  }

  // Batch 1: Parent branches, roles, and admin profile (must commit before child docs check branchExists)
  try {
    const b1 = writeBatch(db);
    let b1Count = 0;
    for (const b of branches) {
      const ref = doc(db, 'branches', b.id);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        const { id, ...rest } = b;
        b1.set(doc(db, 'branches', id), {
          ...rest,
          createdBy: adminUid,
          createdAt: ts,
          updatedAt: ts,
        });
        b1Count++;
      }
    }
    for (const r of roles) {
      const ref = doc(db, 'roles', r.id);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        const { id, ...rest } = r;
        b1.set(doc(db, 'roles', id), {
          ...rest,
          createdAt: ts,
          updatedAt: ts,
        });
        b1Count++;
      }
    }
    if (userExists) {
      b1.update(userRef, {
        roleId: 'super-admin',
        branchIds: branches.map((b) => b.id),
        status: 'active',
        updatedAt: ts,
      });
      b1Count++;
    } else {
      b1.set(userRef, {
        uid: adminUid,
        email: adminEmail,
        displayName: adminName || 'Admin Pusat',
        roleId: 'super-admin',
        branchIds: branches.map((b) => b.id),
        status: 'active',
        createdAt: ts,
        updatedAt: ts,
      });
      b1Count++;
    }
    if (b1Count > 0) {
      await b1.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch/seed-foundation');
  }

  // Batch 2: Packages & MikroTik routers (8 docs <= 20 rule lookup limit)
  const packages = [
    { id: 'pkg-jkt-20', branchId: 'br-jkt-pusat', name: 'Fiber Home 20 Mbps', serviceType: 'pppoe', downloadMbps: 20, uploadMbps: 10, priceIdr: 185000, mikrotikProfile: 'PROF-20M', validityDays: 30, active: true },
    { id: 'pkg-jkt-50', branchId: 'br-jkt-pusat', name: 'Fiber Family 50 Mbps', serviceType: 'pppoe', downloadMbps: 50, uploadMbps: 25, priceIdr: 295000, mikrotikProfile: 'PROF-50M', validityDays: 30, active: true },
    { id: 'pkg-bdg-30', branchId: 'br-bdg-utara', name: 'Dago Stream 30 Mbps', serviceType: 'pppoe', downloadMbps: 30, uploadMbps: 15, priceIdr: 225000, mikrotikProfile: 'BDG-30M', validityDays: 30, active: true },
    { id: 'pkg-bdg-hs1d', branchId: 'br-bdg-utara', name: 'Hotspot Harian 5 Mbps', serviceType: 'hotspot', downloadMbps: 5, uploadMbps: 2, priceIdr: 5000, mikrotikProfile: 'HS-24H-5M', validityDays: 1, active: true },
    { id: 'pkg-sby-100', branchId: 'br-sby-timur', name: 'Bisnis Dedicated 100 Mbps', serviceType: 'dedicated', downloadMbps: 100, uploadMbps: 100, priceIdr: 850000, mikrotikProfile: 'DED-100M', validityDays: 30, active: true },
  ];
  const routers = [
    { id: 'mt-jkt-core', branchId: 'br-jkt-pusat', name: 'CCR2004-JKT-CORE', host: '10.10.1.1', apiPort: 8728, rosVersion: '7.16.1', apiUser: 'nusanet_api', secretEnvKey: 'ENV_MIKROTIK_JKT_CORE', mode: 'both', status: 'online', activePppoe: 412, activeHotspot: 86, cpuPercent: 24 },
    { id: 'mt-bdg-dago', branchId: 'br-bdg-utara', name: 'RB5009-BDG-DAGO', host: '10.10.2.1', apiPort: 8728, rosVersion: '7.15.3', apiUser: 'nusanet_api', secretEnvKey: 'ENV_MIKROTIK_BDG_DAGO', mode: 'both', status: 'online', activePppoe: 238, activeHotspot: 145, cpuPercent: 31 },
    { id: 'mt-sby-dist', branchId: 'br-sby-timur', name: 'CCR2116-SBY-DIST', host: '10.10.3.1', apiPort: 8729, rosVersion: '7.16.1', apiUser: 'nusanet_api', secretEnvKey: 'ENV_MIKROTIK_SBY_DIST', mode: 'pppoe', status: 'warning', activePppoe: 590, activeHotspot: 12, cpuPercent: 68 },
  ];

  try {
    const b2 = writeBatch(db);
    for (const p of packages) {
      const { id, ...rest } = p;
      b2.set(doc(db, 'packages', id), { ...rest, createdAt: ts, updatedAt: ts });
    }
    for (const m of routers) {
      const { id, ...rest } = m;
      b2.set(doc(db, 'mikrotik_routers', id), { ...rest, createdAt: ts, updatedAt: ts });
    }
    await b2.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch/seed-packages-routers');
  }

  // Batch 3: Customers & Invoices (8 docs <= 20 rule lookup limit)
  const customers = [
    { id: 'cust-001', branchId: 'br-jkt-pusat', fullName: 'Budi Santoso', phone: '081290112233', address: 'Jl. Kebon Kacang IX No. 14', pppoeUser: 'jkt_budi01', serviceType: 'pppoe', packageId: 'pkg-jkt-50', packageName: 'Fiber Family 50 Mbps', monthlyFee: 295000, status: 'active', ipAddress: '10.20.1.14', onuSerial: 'ZTEGC81A2B3C', oltName: 'OLT-JKT-CORE-01', ponPort: '1/1/1', billingDay: 10, lat: -6.1882, lng: 106.8195 },
    { id: 'cust-002', branchId: 'br-jkt-pusat', fullName: 'Siti Rahmawati', phone: '081388776655', address: 'Jl. Petamburan III No. 28', pppoeUser: 'jkt_siti02', serviceType: 'pppoe', packageId: 'pkg-jkt-20', packageName: 'Fiber Home 20 Mbps', monthlyFee: 185000, status: 'isolated', ipAddress: '10.20.1.42', onuSerial: 'HWTC4911F02A', oltName: 'OLT-JKT-CORE-01', ponPort: '1/1/2', billingDay: 5, lat: -6.1912, lng: 106.8132 },
    { id: 'cust-003', branchId: 'br-bdg-utara', fullName: 'Agus Setiawan', phone: '082122334455', address: 'Jl. Tubagus Ismail No. 19', pppoeUser: 'bdg_agus03', serviceType: 'pppoe', packageId: 'pkg-bdg-30', packageName: 'Dago Stream 30 Mbps', monthlyFee: 225000, status: 'active', ipAddress: '10.30.2.19', onuSerial: 'HSGQ7A2001D9', oltName: 'OLT-BDG-DAGO', ponPort: '0/1', billingDay: 15, lat: -6.8856, lng: 107.6152 },
    { id: 'cust-004', branchId: 'br-sby-timur', fullName: 'CV Sinar Karya', phone: '081132145678', address: 'Ruko Gubeng Kertajaya B-8', pppoeUser: 'sby_sinarkarya', serviceType: 'static', packageId: 'pkg-sby-100', packageName: 'Bisnis Dedicated 100 Mbps', monthlyFee: 850000, status: 'active', ipAddress: '103.140.22.8', onuSerial: 'FHTT9823C401', oltName: 'OLT-SBY-GUBENG', ponPort: '1/2/4', billingDay: 1, lat: -7.2748, lng: 112.7524 },
  ];
  const invoices = [
    { id: 'inv-2026-001', branchId: 'br-jkt-pusat', customerId: 'cust-001', customerName: 'Budi Santoso', invoiceNo: 'INV-JKT-202601', period, amount: 295000, dueDate: `${period}-10`, status: 'paid', paymentMethod: 'QRIS', whatsappSent: true, paidAt: `${period}-08 14:20` },
    { id: 'inv-2026-002', branchId: 'br-jkt-pusat', customerId: 'cust-002', customerName: 'Siti Rahmawati', invoiceNo: 'INV-JKT-202602', period, amount: 185000, dueDate: `${period}-05`, status: 'overdue', paymentMethod: '', whatsappSent: true, paidAt: '' },
    { id: 'inv-2026-003', branchId: 'br-bdg-utara', customerId: 'cust-003', customerName: 'Agus Setiawan', invoiceNo: 'INV-BDG-202603', period, amount: 225000, dueDate: `${period}-15`, status: 'unpaid', paymentMethod: '', whatsappSent: false, paidAt: '' },
    { id: 'inv-2026-004', branchId: 'br-sby-timur', customerId: 'cust-004', customerName: 'CV Sinar Karya', invoiceNo: 'INV-SBY-202604', period, amount: 850000, dueDate: `${period}-01`, status: 'paid', paymentMethod: 'Transfer BCA', whatsappSent: true, paidAt: `${period}-01 09:42` },
  ];

  try {
    const b3 = writeBatch(db);
    for (const c of customers) {
      const { id, ...rest } = c;
      b3.set(doc(db, 'customers', id), { ...rest, createdBy: adminUid, createdAt: ts, updatedAt: ts });
    }
    for (const inv of invoices) {
      const { id, ...rest } = inv;
      b3.set(doc(db, 'invoices', id), { ...rest, createdBy: adminUid, createdAt: ts, updatedAt: ts });
    }
    await b3.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch/seed-customers-invoices');
  }

  // Batch 4: GenieACS, OLT, Hotspot batch (7 docs <= 20 rule lookup limit)
  const cpes = [
    { id: 'acs-001', branchId: 'br-jkt-pusat', serialNumber: 'ZTEGC81A2B3C', model: 'F670L', manufacturer: 'ZTE', pppoeUser: 'jkt_budi01', customerName: 'Budi Santoso', firmware: 'V9.0.10P1N12', rxPowerDbm: -19.4, txPowerDbm: 2.3, temperatureC: 44, ssid: 'BudiHome_5G', status: 'online' },
    { id: 'acs-002', branchId: 'br-jkt-pusat', serialNumber: 'HWTC4911F02A', model: 'HG8245H5', manufacturer: 'Huawei', pppoeUser: 'jkt_siti02', customerName: 'Siti Rahmawati', firmware: 'V3R018C10S120', rxPowerDbm: -28.9, txPowerDbm: 1.8, temperatureC: 49, ssid: 'Siti_WiFi', status: 'los' },
    { id: 'acs-003', branchId: 'br-bdg-utara', serialNumber: 'HSGQ7A2001D9', model: 'X111AC', manufacturer: 'HSGQ', pppoeUser: 'bdg_agus03', customerName: 'Agus Setiawan', firmware: 'V2.1.6', rxPowerDbm: -21.2, txPowerDbm: 2.1, temperatureC: 41, ssid: 'AgusDagoNet', status: 'online' },
  ];
  const olts = [
    { id: 'olt-jkt-01', branchId: 'br-jkt-pusat', name: 'OLT-JKT-CORE-01', vendor: 'ZTE', model: 'C320', mgmtIp: '10.90.1.10', totalPonPorts: 16, activeOnus: 408, offlineOnus: 4, rxAvgDbm: -20.8, status: 'online' },
    { id: 'olt-bdg-01', branchId: 'br-bdg-utara', name: 'OLT-BDG-DAGO', vendor: 'HSGQ', model: 'G08R', mgmtIp: '10.90.2.10', totalPonPorts: 8, activeOnus: 231, offlineOnus: 7, rxAvgDbm: -22.1, status: 'online' },
    { id: 'olt-sby-01', branchId: 'br-sby-timur', name: 'OLT-SBY-GUBENG', vendor: 'Huawei', model: 'MA5608T', mgmtIp: '10.90.3.10', totalPonPorts: 16, activeOnus: 576, offlineOnus: 14, rxAvgDbm: -23.9, status: 'warning' },
  ];

  try {
    const b4 = writeBatch(db);
    for (const g of cpes) {
      const { id, ...rest } = g;
      b4.set(doc(db, 'genieacs_devices', id), { ...rest, createdAt: ts, updatedAt: ts });
    }
    for (const o of olts) {
      const { id, ...rest } = o;
      b4.set(doc(db, 'olt_devices', id), { ...rest, createdAt: ts, updatedAt: ts });
    }
    b4.set(doc(db, 'hotspot_batches', 'hsb-dago-01'), {
      branchId: 'br-bdg-utara',
      batchCode: 'DG-24H-001',
      routerName: 'RB5009-BDG-DAGO',
      profileName: 'HS-24H-5M',
      prefix: 'DG',
      mode: 'up_equal',
      durationLabel: '24 Jam',
      priceIdr: 5000,
      quantity: 20,
      usedCount: 6,
      seed: 'nusanet-dago-24h',
      createdBy: adminUid,
      createdAt: ts,
    });
    await b4.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch/seed-network-hotspot');
  }

  // Batch 5: WhatsApp templates, log & seed sentinel (5 docs)
  const templates = [
    {
      id: 'wa-tpl-inv',
      branchId: 'br-jkt-pusat',
      name: 'Tagihan Bulanan Baru',
      triggerEvent: 'invoice_created',
      gatewayProvider: 'Fonnte',
      messageBody: 'Halo {{nama}}, tagihan internet {{paket}} periode {{periode}} sebesar {{nominal}} sudah terbit. Jatuh tempo: {{jatuh_tempo}}. No Invoice: {{no_invoice}}.',
      active: true,
    },
    {
      id: 'wa-tpl-paid',
      branchId: 'br-jkt-pusat',
      name: 'Konfirmasi Pembayaran Lunas',
      triggerEvent: 'payment_receipt',
      gatewayProvider: 'Fonnte',
      messageBody: 'Terima kasih {{nama}}, pembayaran invoice {{no_invoice}} sebesar {{nominal}} telah kami terima. Layanan internet Anda aktif normal.',
      active: true,
    },
    {
      id: 'wa-tpl-iso',
      branchId: 'br-jkt-pusat',
      name: 'Pemberitahuan Isolir Layanan',
      triggerEvent: 'isolation_notice',
      gatewayProvider: 'Wablas',
      messageBody: 'Yth. {{nama}}, koneksi internet ({{pppoe}}) sementara terisolir karena tagihan {{no_invoice}} melewati jatuh tempo. Mohon lakukan pembayaran agar otomatis aktif kembali.',
      active: true,
    },
  ];

  try {
    const b5 = writeBatch(db);
    for (const t of templates) {
      const { id, ...rest } = t;
      b5.set(doc(db, 'whatsapp_templates', id), { ...rest, updatedAt: ts });
    }
    b5.set(doc(db, 'whatsapp_logs', 'wa-log-01'), {
      branchId: 'br-jkt-pusat',
      customerName: 'Budi Santoso',
      phone: '081290112233',
      templateName: 'Konfirmasi Pembayaran Lunas',
      messagePreview: 'Terima kasih Budi Santoso, pembayaran invoice INV-JKT-202601 sebesar Rp 295.000 telah kami terima.',
      gatewayProvider: 'Fonnte',
      status: 'sent',
      sentBy: adminUid,
      createdAt: ts,
    });
    b5.set(sentinelRef, {
      initialized: true,
      initializedBy: adminUid,
      initializedAt: ts,
    });
    await b5.commit();
    return 'seeded';
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch/seed-whatsapp-meta');
  }
}
