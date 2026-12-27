export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatShortDate(value: string): string {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatDbm(value: number): string {
  if (!Number.isFinite(value)) return '- dBm';
  return `${value.toFixed(1)} dBm`;
}

export function getCurrentPeriod(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function slugId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36).slice(-4);
  return `${prefix}-${stamp}${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Deterministic voucher code generator using a simple seeded PRNG (Mulberry32)
 * so each batch reproduces identical printable vouchers without bloating Firestore.
 */
function mulberry32(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GeneratedVoucher {
  index: number;
  username: string;
  password: string;
}

export function generateBatchVouchers(params: {
  seed: string;
  prefix: string;
  quantity: number;
  mode: 'user_only' | 'up_equal';
}): GeneratedVoucher[] {
  const rng = mulberry32(params.seed);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const cleanPrefix = (params.prefix || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const used = new Set<string>();
  const out: GeneratedVoucher[] = [];
  const count = Math.max(1, Math.min(500, Math.floor(params.quantity)));

  for (let i = 0; i < count; i++) {
    let code = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      let suffix = '';
      for (let c = 0; c < 6; c++) {
        suffix += chars[Math.floor(rng() * chars.length)];
      }
      const candidate = `${cleanPrefix}${suffix}`;
      if (!used.has(candidate)) {
        code = candidate;
        break;
      }
    }
    if (!code) code = `${cleanPrefix}${String(i + 1000)}`;
    used.add(code);
    out.push({
      index: i + 1,
      username: code,
      password: params.mode === 'user_only' ? code : code,
    });
  }
  return out;
}

export function buildMikrotikHotspotScript(
  vouchers: GeneratedVoucher[],
  profileName: string,
  batchCode: string,
): string {
  const safeProfile = profileName.replace(/[^a-zA-Z0-9_.\- ]/g, '').trim() || 'default';
  const lines = [
    `# NusaNet Billing - MikroTik Hotspot Import Script`,
    `# Batch: ${batchCode} | Profile: ${safeProfile} | Total: ${vouchers.length}`,
    `/ip hotspot user`,
  ];
  for (const v of vouchers) {
    lines.push(`add name="${v.username}" password="${v.password}" profile="${safeProfile}" comment="batch:${batchCode}"`);
  }
  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildMikrotikPppoeSyncScript(params: {
  routerName: string;
  customers: {
    id: string;
    fullName: string;
    pppoeUser: string;
    serviceType: string;
    status: string;
    ipAddress: string;
    profileName: string;
  }[];
}): string {
  const sanitize = (v: string) => v.replace(/["\\\r\n]/g, '').trim();
  const lines = [
    `# NusaNet Billing - MikroTik PPPoE Sync Script`,
    `# Router: ${sanitize(params.routerName)} | Total Pelanggan: ${params.customers.length}`,
    `# Dihasilkan: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`,
    `# Catatan: Ganti placeholder password pada akun baru jika diperlukan.`,
    `/ppp secret`,
  ];

  for (const c of params.customers) {
    const user = sanitize(c.pppoeUser);
    if (!user) continue;
    const isIsolated = c.status === 'isolated';
    const isTerminated = c.status === 'terminated';
    const targetProfile = isIsolated
      ? 'ISOLIR'
      : sanitize(c.profileName) || 'default';
    const remoteIp = sanitize(c.ipAddress);
    const service = c.serviceType === 'static' ? 'any' : 'pppoe';
    const comment = sanitize(`nusanet:${c.id} | ${c.fullName}`).slice(0, 80);
    const remoteClause = remoteIp ? ` remote-address="${remoteIp}"` : '';
    const disabledVal = isTerminated ? 'yes' : 'no';

    lines.push(
      `:if ([:len [find name="${user}"]]=0) do={ add name="${user}" password="GANTI_${user.slice(0, 8).toUpperCase()}" service=${service} profile="${targetProfile}"${remoteClause} disabled=${disabledVal} comment="${comment}" } else={ set [find name="${user}"] profile="${targetProfile}"${remoteClause} disabled=${disabledVal} comment="${comment}" }`,
    );
  }
  return lines.join('\n');
}

export interface ParsedPppoeSecret {
  name: string;
  profile: string;
  remoteAddress: string;
  service: string;
  disabled: boolean;
  comment: string;
}

export function parseMikrotikPppoeExport(rawText: string): ParsedPppoeSecret[] {
  const results: ParsedPppoeSecret[] = [];
  const seen = new Set<string>();
  const lines = rawText.split(/\r?\n/);

  const readAttr = (line: string, key: string): string => {
    const quoted = new RegExp(`(?:^|\\s)${key}="([^"]*)"`, 'i').exec(line);
    if (quoted) return quoted[1].trim();
    const unquoted = new RegExp(`(?:^|\\s)${key}=([^\\s]+)`, 'i').exec(line);
    if (unquoted) return unquoted[1].trim();
    return '';
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !/\badd\b/i.test(trimmed)) continue;
    const name = readAttr(trimmed, 'name');
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    results.push({
      name: name.slice(0, 80),
      profile: (readAttr(trimmed, 'profile') || 'default').slice(0, 80),
      remoteAddress: readAttr(trimmed, 'remote-address').slice(0, 45),
      service: (readAttr(trimmed, 'service') || 'pppoe').toLowerCase(),
      disabled: readAttr(trimmed, 'disabled').toLowerCase() === 'yes',
      comment: readAttr(trimmed, 'comment').slice(0, 120),
    });
  }
  return results;
}

export function buildMikrotikRadiusScript(params: {
  name: string;
  host: string;
  authPort: number;
  acctPort: number;
  coaPort: number;
  secretEnvKey: string;
  nasIp?: string;
  engine: string;
}): string {
  const sanitize = (v: string) => v.replace(/["\\\r\n]/g, '').trim();
  const host = sanitize(params.host);
  const name = sanitize(params.name);
  const secretKey = sanitize(params.secretEnvKey) || 'ENV_RADIUS_SECRET';
  const nasClause = params.nasIp ? ` src-address="${sanitize(params.nasIp)}"` : '';
  const comment = sanitize(`nusanet:${params.engine} | ${name}`).slice(0, 80);

  return [
    `# NusaNet Billing - MikroTik RADIUS & PPPoE AAA Configuration`,
    `# Server: ${name} (${params.engine}) | Host: ${host}`,
    `# Dihasilkan: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`,
    `# PENTING: Ganti placeholder secret sesuai variabel environment server (${secretKey}).`,
    ``,
    `/radius`,
    `:if ([:len [find comment="${comment}"]]=0) do={`,
    `  add service=ppp,hotspot address="${host}" secret="GANTI_SECRET_${secretKey}" authentication-port=${params.authPort} accounting-port=${params.acctPort}${nasClause} timeout=3000ms comment="${comment}"`,
    `} else={`,
    `  set [find comment="${comment}"] address="${host}" authentication-port=${params.authPort} accounting-port=${params.acctPort}${nasClause} timeout=3000ms`,
    `}`,
    ``,
    `/radius incoming`,
    `set accept=yes port=${params.coaPort}`,
    ``,
    `/ppp aaa`,
    `set use-radius=yes accounting=yes interim-update=5m`,
  ].join('\n');
}

export function buildFreeRadiusSqlSync(params: {
  servers: {
    name: string;
    host: string;
    nasIp: string;
    secretEnvKey: string;
    engine: string;
  }[];
  profiles: {
    groupName: string;
    mikrotikRateLimit: string;
    burstLimit: string;
    addressPool: string;
    framedProtocol: string;
    simultaneousUse: number;
    sessionTimeoutSec: number;
    idleTimeoutSec: number;
  }[];
  customers: {
    pppoeUser: string;
    status: string;
    ipAddress: string;
    profileName: string;
    serviceType: string;
  }[];
}): string {
  const esc = (v: string) => (v || '').replace(/'/g, "''").replace(/[\r\n]/g, ' ').trim();
  const lines: string[] = [
    `-- NusaNet Billing - FreeRADIUS MySQL Sync Script`,
    `-- Dihasilkan: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`,
    `-- Jalankan pada database FreeRADIUS (MySQL 8.0 / MariaDB).`,
    `-- PENTING: Ganti placeholder secret NAS sesuai variabel .env server Anda.`,
    ``,
    `START TRANSACTION;`,
    ``,
    `-- 1. Daftar NAS / Router MikroTik`,
  ];

  for (const s of params.servers) {
    const nasName = esc(s.nasIp || s.host);
    if (!nasName) continue;
    const shortName = esc(s.name).slice(0, 32);
    const desc = esc(`NusaNet ${s.engine} - ${s.name}`);
    const secretPlaceholder = esc(`GANTI_SECRET_${s.secretEnvKey || 'ENV_RADIUS'}`);
    lines.push(
      `DELETE FROM nas WHERE nasname = '${nasName}';`,
      `INSERT INTO nas (nasname, shortname, type, secret, description) VALUES ('${nasName}', '${shortName}', 'mikrotik', '${secretPlaceholder}', '${desc}');`,
    );
  }

  lines.push(``, `-- 2. Profil Paket Pelanggan (radgroupreply & radgroupcheck)`);
  for (const p of params.profiles) {
    const group = esc(p.groupName);
    if (!group) continue;
    const rateValue = p.burstLimit
      ? `${esc(p.mikrotikRateLimit)} ${esc(p.burstLimit)}`
      : esc(p.mikrotikRateLimit);

    lines.push(
      `DELETE FROM radgroupreply WHERE groupname = '${group}';`,
      `DELETE FROM radgroupcheck WHERE groupname = '${group}';`,
      `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ('${group}', 'Mikrotik-Rate-Limit', ':=', '${rateValue}');`,
      `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ('${group}', 'Framed-Protocol', ':=', '${esc(p.framedProtocol || 'PPP')}');`,
    );
    if (p.addressPool) {
      lines.push(
        `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ('${group}', 'Framed-Pool', ':=', '${esc(p.addressPool)}');`,
      );
    }
    if (p.sessionTimeoutSec > 0) {
      lines.push(
        `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ('${group}', 'Session-Timeout', ':=', '${Math.floor(p.sessionTimeoutSec)}');`,
      );
    }
    if (p.idleTimeoutSec > 0) {
      lines.push(
        `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ('${group}', 'Idle-Timeout', ':=', '${Math.floor(p.idleTimeoutSec)}');`,
      );
    }
    if (p.simultaneousUse > 0) {
      lines.push(
        `INSERT INTO radgroupcheck (groupname, attribute, op, value) VALUES ('${group}', 'Simultaneous-Use', ':=', '${Math.floor(p.simultaneousUse)}');`,
      );
    }
  }

  // Always include ISOLIR fallback group
  lines.push(
    ``,
    `-- 2b. Grup Otomatis ISOLIR untuk pelanggan menunggak`,
    `DELETE FROM radgroupreply WHERE groupname = 'ISOLIR';`,
    `DELETE FROM radgroupcheck WHERE groupname = 'ISOLIR';`,
    `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ('ISOLIR', 'Mikrotik-Rate-Limit', ':=', '64k/64k');`,
    `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ('ISOLIR', 'Framed-Pool', ':=', 'pool-isolir');`,
    `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ('ISOLIR', 'Framed-Protocol', ':=', 'PPP');`,
    `INSERT INTO radgroupcheck (groupname, attribute, op, value) VALUES ('ISOLIR', 'Simultaneous-Use', ':=', '1');`,
  );

  lines.push(``, `-- 3. Mapping Akun PPPoE Pelanggan (radusergroup & radreply IP statis)`);
  for (const c of params.customers) {
    if (c.serviceType === 'hotspot') continue;
    const user = esc(c.pppoeUser);
    if (!user) continue;
    const targetGroup = c.status === 'isolated' ? 'ISOLIR' : esc(c.profileName || 'default');
    lines.push(`DELETE FROM radusergroup WHERE username = '${user}';`);
    if (c.status === 'terminated') {
      lines.push(
        `DELETE FROM radcheck WHERE username = '${user}' AND attribute = 'Auth-Type';`,
        `INSERT INTO radcheck (username, attribute, op, value) VALUES ('${user}', 'Auth-Type', ':=', 'Reject');`,
      );
    } else {
      lines.push(
        `DELETE FROM radcheck WHERE username = '${user}' AND attribute = 'Auth-Type';`,
        `INSERT INTO radusergroup (username, groupname, priority) VALUES ('${user}', '${targetGroup}', 1);`,
      );
    }
    if (c.ipAddress) {
      lines.push(
        `DELETE FROM radreply WHERE username = '${user}' AND attribute = 'Framed-IP-Address';`,
        `INSERT INTO radreply (username, attribute, op, value) VALUES ('${user}', 'Framed-IP-Address', ':=', '${esc(c.ipAddress)}');`,
      );
    }
  }

  lines.push(``, `COMMIT;`);
  return lines.join('\n');
}
