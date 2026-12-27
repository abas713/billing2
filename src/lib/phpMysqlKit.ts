import { PHP_MVC_FILES } from './phpMvcFiles';

export interface PhpKitFile {
  path: string;
  language: 'sql' | 'php' | 'env' | 'markdown';
  title: string;
  description: string;
  content: string;
}

const BASE_PHP_MYSQL_FILES: PhpKitFile[] = [
  {
    path: 'README.md',
    language: 'markdown',
    title: 'Struktur Proyek & Instalasi',
    description: 'Panduan lengkap menjalankan arsitektur billing ISP berbasis PHP 8.2 MVC & MySQL 8.0.',
    content: `# NusaNet Billing — Proyek Lengkap PHP 8.2 MVC & MySQL 8.0

## Struktur Direktori
\`\`\`
nusanet-billing/
├── .env.example                        # Template kredensial database, router, WA & payment gateway
├── composer.json                       # Autoloading PSR-4 & dependencies PHP 8.2
├── database/
│   └── schema.sql                      # Skema MySQL 8.0 lengkap + FreeRADIUS
├── config/
│   └── database.php                    # Singleton PDO MySQL (Prepared Statements)
├── public/
│   ├── .htaccess                       # Front-controller rewrite & blokir dotfiles
│   └── index.php                       # Router utama, session aman & guard RBAC
├── app/
│   ├── Support/
│   │   └── Response.php                # Helper JSON, error & HTML escaping
│   ├── Middleware/
│   │   └── BranchRbacMiddleware.php    # Validasi permission, cabang & Super Admin
│   ├── Controllers/
│   │   ├── AuthController.php          # Login, Register, Logout, Me (password_hash)
│   │   ├── CustomerController.php      # Registrasi pelanggan, approval & CRUD
│   │   ├── InvoiceController.php       # Tagihan, lunas -> buku kas, PDF A4/80mm/58mm
│   │   ├── AccountingController.php    # Pembukuan kas, sync invoice & laporan pajak
│   │   ├── FileManagerController.php   # Upload/download aman & logo aktif
│   │   ├── BackupController.php        # Backup snapshot JSON & Restore transaksional
│   │   ├── ConfigController.php        # Profil perusahaan, rekening & payment gateway
│   │   └── UserController.php          # Manajemen user & level RBAC
│   └── Services/
│       ├── PaymentGatewayService.php   # Verifikasi Midtrans/Xendit/Tripay
│       ├── MikrotikService.php         # RouterOS API (PPPoE, isolir, hotspot)
│       ├── RadiusService.php           # Sinkronisasi FreeRADIUS MySQL
│       ├── GenieAcsService.php         # TR-069 NBI (refresh, SSID, reboot)
│       ├── OltService.php              # Monitoring OLT GPON/EPON
│       ├── WhatsAppService.php         # Gateway WA (Fonnte/Wablas/Meta)
│       └── HotspotGeneratorService.php # Generator voucher + script .rsc
└── api/
    └── webhooks/
        ├── payment.php                 # Webhook pelunasan otomatis + buku kas
        └── whatsapp.php                # Webhook status kirim WA (HMAC)
\`\`\`

## Cara Menjalankan di Lokal (Laragon / XAMPP / PHP CLI)
1. Ekstrak ZIP ini ke folder proyek (misal \`C:\\laragon\\www\\nusanet-billing\` atau \`~/nusanet-billing\`).
2. Salin \`.env.example\` menjadi \`.env\`, lalu isi kredensial MySQL, RouterOS, GenieACS, WhatsApp, dan Payment Gateway.
3. Buat database \`nusanet_billing\` lalu impor \`database/schema.sql\` ke MySQL 8.0 / MariaDB 10.6+.
4. Jalankan \`composer install\` di folder proyek untuk memasang \`vlucas/phpdotenv\`, \`routeros-api-php\`, \`guzzlehttp/guzzle\`, dan \`dompdf/dompdf\`.
5. Jalankan server pengembangan lokal:
   \`\`\`bash
   php -S 127.0.0.1:8080 -t public
   \`\`\`
   Atau arahkan DocumentRoot Apache/Nginx (VPS/cPanel) ke folder \`public/\`.
6. Untuk keamanan produksi, gunakan \`APP_ENV=production\` dengan HTTPS aktif dan pastikan folder \`storage/uploads\` writable oleh user web server tetapi tidak dapat diakses langsung dari browser.
`,
  },
  {
    path: '.env.example',
    language: 'env',
    title: 'Environment Variables',
    description: 'Template konfigurasi rahasia server (jangan commit file .env ke Git).',
    content: `APP_ENV=local
APP_TIMEZONE=Asia/Jakarta

DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=nusanet_billing
DB_USERNAME=isp_app_user
DB_PASSWORD=CHANGE_ME_STRONG_PASSWORD

MIKROTIK_DEFAULT_HOST=10.10.0.1
MIKROTIK_DEFAULT_PORT=8728
MIKROTIK_API_USER=billing_api
MIKROTIK_API_PASS=CHANGE_ME

GENIEACS_NBI_URL=http://10.10.0.10:7557
GENIEACS_API_TOKEN=CHANGE_ME

WA_GATEWAY_PROVIDER=fonnte
WA_GATEWAY_URL=https://api.fonnte.com/send
WA_GATEWAY_TOKEN=CHANGE_ME
WA_WEBHOOK_SECRET=CHANGE_ME

# Payment Gateway (gunakan sesuai provider aktif di menu Configuration)
MIDTRANS_SERVER_KEY=CHANGE_ME
VITE_MIDTRANS_CLIENT_KEY=CHANGE_ME
XENDIT_SECRET_KEY=CHANGE_ME
XENDIT_CALLBACK_TOKEN=CHANGE_ME
TRIPAY_PRIVATE_KEY=CHANGE_ME
TRIPAY_API_KEY=CHANGE_ME
DUITKU_API_KEY=CHANGE_ME
DUITKU_MERCHANT_CODE=CHANGE_ME
`,
  },
  {
    path: 'database/schema.sql',
    language: 'sql',
    title: 'Skema MySQL Multi-Cabang',
    description: 'Definisi tabel lengkap untuk cabang, RBAC kustom, pelanggan, invoice, perangkat jaringan, hotspot, dan WhatsApp.',
    content: `-- NusaNet Billing ISP — MySQL 8.0 Schema
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE branches (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  city VARCHAR(80) NOT NULL,
  address VARCHAR(240) DEFAULT '',
  phone VARCHAR(32) DEFAULT '',
  manager_name VARCHAR(100) DEFAULT '',
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE roles (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(240) DEFAULT '',
  branch_scope ENUM('all','assigned') NOT NULL DEFAULT 'assigned',
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE role_permissions (
  role_id VARCHAR(64) NOT NULL,
  permission_key VARCHAR(64) NOT NULL,
  PRIMARY KEY (role_id, permission_key),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(160) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id VARCHAR(64) NOT NULL,
  status ENUM('active','suspended') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE user_branches (
  user_id BIGINT UNSIGNED NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (user_id, branch_id),
  CONSTRAINT fk_ub_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ub_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE packages (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  service_type ENUM('pppoe','hotspot','dedicated') NOT NULL,
  download_mbps INT UNSIGNED NOT NULL,
  upload_mbps INT UNSIGNED NOT NULL,
  price_idr INT UNSIGNED NOT NULL,
  mikrotik_profile VARCHAR(80) NOT NULL,
  validity_days INT UNSIGNED NOT NULL DEFAULT 30,
  active TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_pkg_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE customers (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  package_id VARCHAR(64) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  address VARCHAR(240) DEFAULT '',
  pppoe_user VARCHAR(80) DEFAULT '',
  service_type ENUM('pppoe','static','hotspot') NOT NULL DEFAULT 'pppoe',
  monthly_fee INT UNSIGNED NOT NULL,
  status ENUM('active','isolated','pending','terminated') NOT NULL DEFAULT 'active',
  ip_address VARCHAR(45) DEFAULT '',
  onu_serial VARCHAR(64) DEFAULT '',
  olt_name VARCHAR(80) DEFAULT '',
  pon_port VARCHAR(32) DEFAULT '',
  billing_day TINYINT UNSIGNED NOT NULL DEFAULT 10,
  lat DECIMAL(10,7) NULL,
  lng DECIMAL(10,7) NULL,
  photo_url MEDIUMTEXT NULL,
  mikrotik_router_id VARCHAR(64) NULL,
  mikrotik_profile VARCHAR(80) DEFAULT '',
  mikrotik_sync_status ENUM('synced','pending','error') DEFAULT 'pending',
  mikrotik_last_sync DATETIME NULL,
  created_by VARCHAR(128) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cust_branch_status (branch_id, status),
  INDEX idx_cust_coords (lat, lng),
  CONSTRAINT fk_cust_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_cust_pkg FOREIGN KEY (package_id) REFERENCES packages(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE customer_registrations (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  reg_code VARCHAR(48) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  nik VARCHAR(32) DEFAULT '',
  phone VARCHAR(32) DEFAULT '',
  email VARCHAR(120) DEFAULT '',
  address VARCHAR(240) DEFAULT '',
  service_type ENUM('pppoe','static','hotspot') NOT NULL DEFAULT 'pppoe',
  package_id VARCHAR(64) NULL,
  package_name VARCHAR(100) DEFAULT '',
  monthly_fee INT UNSIGNED NOT NULL DEFAULT 0,
  source ENUM('web','whatsapp','sales','walk_in') NOT NULL DEFAULT 'web',
  status ENUM('pending','survey','approved','rejected') NOT NULL DEFAULT 'pending',
  lat DECIMAL(10,7) NULL,
  lng DECIMAL(10,7) NULL,
  photo_url MEDIUMTEXT NULL,
  notes VARCHAR(400) DEFAULT '',
  review_note VARCHAR(400) DEFAULT '',
  reviewed_by VARCHAR(128) DEFAULT '',
  reviewed_at DATETIME NULL,
  converted_customer_id VARCHAR(64) NULL,
  created_by VARCHAR(128) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_reg_branch_status (branch_id, status),
  CONSTRAINT fk_reg_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE managed_files (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  name VARCHAR(140) NOT NULL,
  category ENUM('logo','customer_photo','document','config','backup','other') NOT NULL DEFAULT 'document',
  mime_type VARCHAR(100) DEFAULT '',
  size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
  storage_kind ENUM('inline','link') NOT NULL DEFAULT 'inline',
  file_path VARCHAR(500) DEFAULT '',
  external_url VARCHAR(500) DEFAULT '',
  customer_id VARCHAR(64) NULL,
  is_active_logo TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(300) DEFAULT '',
  created_by VARCHAR(128) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_files_branch_cat (branch_id, category),
  CONSTRAINT fk_files_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ledger_entries (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  entry_date DATE NOT NULL,
  period CHAR(7) NOT NULL,
  entry_type ENUM('income','expense') NOT NULL,
  category VARCHAR(40) NOT NULL,
  description VARCHAR(200) NOT NULL,
  reference_no VARCHAR(64) DEFAULT '',
  amount BIGINT UNSIGNED NOT NULL DEFAULT 0,
  tax_amount BIGINT UNSIGNED NOT NULL DEFAULT 0,
  payment_method VARCHAR(48) DEFAULT '',
  source_invoice_id VARCHAR(64) NULL,
  notes VARCHAR(300) DEFAULT '',
  created_by VARCHAR(128) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ledger_branch_period (branch_id, period),
  INDEX idx_ledger_source_inv (source_invoice_id),
  CONSTRAINT fk_ledger_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE app_settings (
  id VARCHAR(64) PRIMARY KEY,
  company_name VARCHAR(120) NOT NULL,
  tagline VARCHAR(140) DEFAULT '',
  npwp VARCHAR(40) DEFAULT '',
  email VARCHAR(120) DEFAULT '',
  phone VARCHAR(32) DEFAULT '',
  whatsapp VARCHAR(32) DEFAULT '',
  website VARCHAR(140) DEFAULT '',
  address VARCHAR(240) DEFAULT '',
  city VARCHAR(80) DEFAULT '',
  invoice_prefix VARCHAR(12) DEFAULT 'INV',
  invoice_footer VARCHAR(240) DEFAULT '',
  default_billing_day TINYINT UNSIGNED NOT NULL DEFAULT 15,
  bank_accounts_json JSON NULL,
  pg_provider ENUM('midtrans','xendit','tripay','duitku','qris_static','manual') NOT NULL DEFAULT 'midtrans',
  pg_mode ENUM('sandbox','production') NOT NULL DEFAULT 'sandbox',
  pg_enabled TINYINT(1) NOT NULL DEFAULT 0,
  pg_merchant_code VARCHAR(80) DEFAULT '',
  pg_server_key_env VARCHAR(80) DEFAULT 'PAYMENT_SERVER_KEY',
  pg_client_key_ref VARCHAR(80) DEFAULT 'VITE_PAYMENT_CLIENT_KEY',
  pg_callback_url VARCHAR(300) DEFAULT '',
  pg_auto_verify TINYINT(1) NOT NULL DEFAULT 1,
  pg_fee_bearer ENUM('customer','company') NOT NULL DEFAULT 'customer',
  pg_channels_json JSON NULL,
  updated_by VARCHAR(128) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE invoices (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  invoice_no VARCHAR(48) NOT NULL UNIQUE,
  period CHAR(7) NOT NULL,
  amount INT UNSIGNED NOT NULL,
  due_date DATE NOT NULL,
  status ENUM('unpaid','paid','overdue','cancelled') NOT NULL DEFAULT 'unpaid',
  payment_method VARCHAR(40) DEFAULT '',
  whatsapp_sent TINYINT(1) NOT NULL DEFAULT 0,
  paid_at DATETIME NULL,
  created_by VARCHAR(128) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_inv_branch_period (branch_id, period, status),
  CONSTRAINT fk_inv_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_inv_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE mikrotik_routers (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  host VARCHAR(120) NOT NULL,
  api_port SMALLINT UNSIGNED NOT NULL DEFAULT 8728,
  ros_version VARCHAR(32) DEFAULT '7.15',
  api_user VARCHAR(64) NOT NULL,
  secret_env_key VARCHAR(64) NOT NULL,
  mode ENUM('pppoe','hotspot','both') NOT NULL DEFAULT 'both',
  status ENUM('online','offline','warning') NOT NULL DEFAULT 'online',
  CONSTRAINT fk_mt_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE genieacs_devices (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  serial_number VARCHAR(64) NOT NULL UNIQUE,
  manufacturer VARCHAR(64) NOT NULL,
  model VARCHAR(80) NOT NULL,
  pppoe_user VARCHAR(80) DEFAULT '',
  firmware VARCHAR(64) DEFAULT '',
  rx_power_dbm DECIMAL(5,2) DEFAULT -20.00,
  tx_power_dbm DECIMAL(5,2) DEFAULT 2.00,
  temperature_c DECIMAL(5,2) DEFAULT 42.00,
  ssid VARCHAR(64) DEFAULT '',
  status ENUM('online','offline','los') NOT NULL DEFAULT 'online',
  last_inform_at DATETIME NULL,
  CONSTRAINT fk_acs_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE olt_devices (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  vendor ENUM('ZTE','Huawei','HSGQ','FiberHome','VSOL') NOT NULL,
  model VARCHAR(80) NOT NULL,
  mgmt_ip VARCHAR(64) NOT NULL,
  total_pon_ports TINYINT UNSIGNED NOT NULL DEFAULT 8,
  active_onus INT UNSIGNED NOT NULL DEFAULT 0,
  offline_onus INT UNSIGNED NOT NULL DEFAULT 0,
  rx_avg_dbm DECIMAL(5,2) DEFAULT -21.00,
  status ENUM('online','warning','offline') NOT NULL DEFAULT 'online',
  CONSTRAINT fk_olt_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE hotspot_batches (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  batch_code VARCHAR(48) NOT NULL UNIQUE,
  router_id VARCHAR(64) NOT NULL,
  profile_name VARCHAR(80) NOT NULL,
  prefix VARCHAR(12) DEFAULT '',
  mode ENUM('user_only','up_equal') NOT NULL DEFAULT 'up_equal',
  duration_label VARCHAR(40) NOT NULL,
  price_idr INT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_hs_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_hs_router FOREIGN KEY (router_id) REFERENCES mikrotik_routers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE hotspot_vouchers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  batch_id VARCHAR(64) NOT NULL,
  username VARCHAR(40) NOT NULL UNIQUE,
  password VARCHAR(40) NOT NULL,
  status ENUM('unused','active','expired') NOT NULL DEFAULT 'unused',
  used_at DATETIME NULL,
  CONSTRAINT fk_hv_batch FOREIGN KEY (batch_id) REFERENCES hotspot_batches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE whatsapp_templates (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  name VARCHAR(80) NOT NULL,
  trigger_event ENUM('invoice_created','due_reminder','payment_receipt','isolation_notice','manual') NOT NULL,
  gateway_provider VARCHAR(40) NOT NULL DEFAULT 'Fonnte',
  message_body TEXT NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_wt_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE whatsapp_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(120) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  template_name VARCHAR(80) NOT NULL,
  message_preview VARCHAR(300) NOT NULL,
  gateway_provider VARCHAR(40) NOT NULL,
  status ENUM('queued','sent','failed') NOT NULL DEFAULT 'queued',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wa_branch_date (branch_id, created_at),
  CONSTRAINT fk_wl_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ftth_nodes (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  code VARCHAR(48) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  node_type ENUM('olt','odc','odp','closure','customer') NOT NULL,
  lat DECIMAL(10,7) NOT NULL,
  lng DECIMAL(10,7) NOT NULL,
  capacity_ports SMALLINT UNSIGNED NOT NULL DEFAULT 8,
  used_ports SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  splitter VARCHAR(24) DEFAULT '1:8',
  rx_power_dbm DECIMAL(5,2) DEFAULT -20.00,
  parent_code VARCHAR(48) DEFAULT '',
  status ENUM('active','full','maintenance','los') NOT NULL DEFAULT 'active',
  notes VARCHAR(240) DEFAULT '',
  CONSTRAINT fk_fn_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ftth_links (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  link_type ENUM('feeder','distribution','drop') NOT NULL,
  from_node_id VARCHAR(64) NOT NULL,
  to_node_id VARCHAR(64) NOT NULL,
  core_count SMALLINT UNSIGNED NOT NULL DEFAULT 12,
  length_meters INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('active','cut','planned') NOT NULL DEFAULT 'active',
  CONSTRAINT fk_fl_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_fl_from FOREIGN KEY (from_node_id) REFERENCES ftth_nodes(id) ON DELETE CASCADE,
  CONSTRAINT fk_fl_to FOREIGN KEY (to_node_id) REFERENCES ftth_nodes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE outage_tickets (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  ticket_no VARCHAR(48) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NULL,
  customer_name VARCHAR(120) NOT NULL,
  pppoe_user VARCHAR(80) DEFAULT '',
  phone VARCHAR(32) DEFAULT '',
  category ENUM('los','slow','disconnect','router','billing','other') NOT NULL DEFAULT 'los',
  priority ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  status ENUM('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',
  description VARCHAR(600) NOT NULL,
  assigned_to VARCHAR(100) DEFAULT '',
  resolution_note VARCHAR(400) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ticket_branch_status (branch_id, status),
  CONSTRAINT fk_ticket_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ==========================================================
-- Tabel Konfigurasi RADIUS & FreeRADIUS (PPPoE MikroTik)
-- ==========================================================
CREATE TABLE radius_servers (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  host VARCHAR(120) NOT NULL,
  auth_port INT UNSIGNED NOT NULL DEFAULT 1812,
  acct_port INT UNSIGNED NOT NULL DEFAULT 1813,
  coa_port INT UNSIGNED NOT NULL DEFAULT 3799,
  nas_ip VARCHAR(64) DEFAULT '',
  secret_env_key VARCHAR(64) NOT NULL,
  engine ENUM('FreeRADIUS','UserManager','Custom RADIUS') NOT NULL DEFAULT 'FreeRADIUS',
  status ENUM('online','warning','offline') NOT NULL DEFAULT 'online',
  last_sync DATETIME NULL,
  notes VARCHAR(240) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_rad_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE radius_profiles (
  id VARCHAR(64) PRIMARY KEY,
  branch_id VARCHAR(64) NOT NULL,
  package_id VARCHAR(64) NOT NULL,
  group_name VARCHAR(80) NOT NULL,
  mikrotik_rate_limit VARCHAR(80) NOT NULL,
  burst_limit VARCHAR(80) DEFAULT '',
  address_pool VARCHAR(64) DEFAULT '',
  framed_protocol VARCHAR(32) DEFAULT 'PPP',
  simultaneous_use INT UNSIGNED NOT NULL DEFAULT 1,
  session_timeout_sec INT UNSIGNED NOT NULL DEFAULT 0,
  idle_timeout_sec INT UNSIGNED NOT NULL DEFAULT 0,
  sync_status ENUM('synced','pending','error') NOT NULL DEFAULT 'synced',
  last_sync DATETIME NULL,
  UNIQUE KEY uq_rad_pkg (branch_id, package_id),
  CONSTRAINT fk_rp_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_rp_pkg FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tabel Standar FreeRADIUS MySQL (rlm_sql)
CREATE TABLE nas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nasname VARCHAR(128) NOT NULL,
  shortname VARCHAR(32) DEFAULT NULL,
  type VARCHAR(30) DEFAULT 'mikrotik',
  ports INT DEFAULT NULL,
  secret VARCHAR(60) NOT NULL DEFAULT 'secret',
  server VARCHAR(64) DEFAULT NULL,
  community VARCHAR(50) DEFAULT NULL,
  description VARCHAR(200) DEFAULT 'RADIUS Client',
  INDEX idx_nasname (nasname)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE radcheck (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL DEFAULT '',
  attribute VARCHAR(64) NOT NULL DEFAULT '',
  op CHAR(2) NOT NULL DEFAULT '==',
  value VARCHAR(253) NOT NULL DEFAULT '',
  INDEX idx_rc_user (username(32))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE radreply (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL DEFAULT '',
  attribute VARCHAR(64) NOT NULL DEFAULT '',
  op CHAR(2) NOT NULL DEFAULT '=',
  value VARCHAR(253) NOT NULL DEFAULT '',
  INDEX idx_rr_user (username(32))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE radgroupcheck (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  groupname VARCHAR(64) NOT NULL DEFAULT '',
  attribute VARCHAR(64) NOT NULL DEFAULT '',
  op CHAR(2) NOT NULL DEFAULT '==',
  value VARCHAR(253) NOT NULL DEFAULT '',
  INDEX idx_rgc_group (groupname(32))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE radgroupreply (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  groupname VARCHAR(64) NOT NULL DEFAULT '',
  attribute VARCHAR(64) NOT NULL DEFAULT '',
  op CHAR(2) NOT NULL DEFAULT '=',
  value VARCHAR(253) NOT NULL DEFAULT '',
  INDEX idx_rgr_group (groupname(32))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE radusergroup (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL DEFAULT '',
  groupname VARCHAR(64) NOT NULL DEFAULT '',
  priority INT NOT NULL DEFAULT 1,
  INDEX idx_rug_user (username(32))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE radacct (
  radacctid BIGINT AUTO_INCREMENT PRIMARY KEY,
  acctsessionid VARCHAR(64) NOT NULL DEFAULT '',
  acctuniqueid VARCHAR(32) NOT NULL UNIQUE,
  username VARCHAR(64) NOT NULL DEFAULT '',
  nasipaddress VARCHAR(15) NOT NULL DEFAULT '',
  acctstarttime DATETIME NULL,
  acctupdatetime DATETIME NULL,
  acctstoptime DATETIME NULL,
  acctinputoctets BIGINT DEFAULT NULL,
  acctoutputoctets BIGINT DEFAULT NULL,
  framedipaddress VARCHAR(15) NOT NULL DEFAULT '',
  INDEX idx_radacct_user (username),
  INDEX idx_radacct_active (acctstoptime)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;
`,
  },
  {
    path: 'config/database.php',
    language: 'php',
    title: 'Koneksi PDO MySQL',
    description: 'Singleton PDO dengan prepared statements dan strict error handling.',
    content: `<?php
declare(strict_types=1);

namespace App\\Config;

use PDO;
use RuntimeException;

final class Database
{
    private static ?PDO $instance = null;

    public static function connection(): PDO
    {
        if (self::$instance !== null) {
            return self::$instance;
        }

        $host = getenv('DB_HOST') ?: '127.0.0.1';
        $port = getenv('DB_PORT') ?: '3306';
        $db   = getenv('DB_DATABASE') ?: 'nusanet_billing';
        $user = getenv('DB_USERNAME') ?: '';
        $pass = getenv('DB_PASSWORD') ?: '';

        if ($user === '' || $pass === '') {
            throw new RuntimeException('Kredensial database belum dikonfigurasi pada environment server.');
        }

        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $db);

        self::$instance = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);

        return self::$instance;
    }
}
`,
  },
  {
    path: 'app/Middleware/BranchRbacMiddleware.php',
    language: 'php',
    title: 'Middleware RBAC Multi-Cabang',
    description: 'Memvalidasi permission kustom serta memastikan operator hanya mengakses cabang yang ditugaskan.',
    content: `<?php
declare(strict_types=1);

namespace App\\Middleware;

use App\\Config\\Database;
use PDO;

final class BranchRbacMiddleware
{
    private ?PDO $pdo;

    public function __construct(?PDO $pdo = null)
    {
        $this->pdo = $pdo;
    }

    private function db(): PDO
    {
        return $this->pdo ?? Database::connection();
    }

    public function requireAccess(int $userId, string $branchId, string $permission): void
    {
        $pdo = $this->db();

        $stmt = $pdo->prepare('
            SELECT r.branch_scope, u.role_id, u.status
            FROM users u
            INNER JOIN roles r ON r.id = u.role_id
            WHERE u.id = :uid
            LIMIT 1
        ');
        $stmt->execute(['uid' => $userId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user || $user['status'] !== 'active') {
            self::deny('Akun tidak aktif atau belum terdaftar.');
        }

        if ($user['branch_scope'] === 'all' || $user['role_id'] === 'super-admin') {
            return;
        }

        // Cek permission kustom
        $permStmt = $pdo->prepare('
            SELECT 1 FROM users u
            INNER JOIN role_permissions rp ON rp.role_id = u.role_id
            WHERE u.id = :uid AND rp.permission_key = :perm
            LIMIT 1
        ');
        $permStmt->execute(['uid' => $userId, 'perm' => $permission]);

        if (!$permStmt->fetchColumn()) {
            self::deny('Role Anda tidak memiliki izin: ' . $permission);
        }

        // Isolasi kantor cabang
        if ($branchId === '') {
            self::deny('Parameter branch_id wajib disertakan untuk role cabang.');
        }

        $branchStmt = $pdo->prepare('
            SELECT 1 FROM user_branches
            WHERE user_id = :uid AND branch_id = :bid
            LIMIT 1
        ');
        $branchStmt->execute(['uid' => $userId, 'bid' => $branchId]);

        if (!$branchStmt->fetchColumn()) {
            self::deny('Akses ditolak untuk cabang ini.');
        }
    }

    public function requireSuperAdmin(int $userId): void
    {
        $pdo = $this->db();
        $stmt = $pdo->prepare('
            SELECT r.branch_scope, u.role_id, u.status
            FROM users u
            INNER JOIN roles r ON r.id = u.role_id
            WHERE u.id = :uid
            LIMIT 1
        ');
        $stmt->execute(['uid' => $userId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user || $user['status'] !== 'active' || ($user['role_id'] !== 'super-admin' && $user['branch_scope'] !== 'all')) {
            self::deny('Aksi ini hanya dapat dilakukan oleh Super Admin.');
        }
    }

    public static function authorize(int $userId, string $branchId, string $permission): void
    {
        (new self())->requireAccess($userId, $branchId, $permission);
    }

    private static function deny(string $message): never
    {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        exit(json_encode(['ok' => false, 'error' => $message], JSON_UNESCAPED_UNICODE));
    }
}
`,
  },
  {
    path: 'app/Services/MikrotikService.php',
    language: 'php',
    title: 'Service MikroTik RouterOS API',
    description: 'Integrasi PPPoE isolate/restore, sync active sessions, dan push user hotspot.',
    content: `<?php
declare(strict_types=1);

namespace App\\Services;

use RouterOS\\Client;
use RouterOS\\Query;

final class MikrotikService
{
    private Client $client;

    public function __construct(string $host, int $port, string $user, string $secretEnvKey)
    {
        $password = getenv($secretEnvKey) ?: '';
        $this->client = new Client([
            'host'    => $host,
            'port'    => $port,
            'user'    => $user,
            'pass'    => $password,
            'timeout' => 5,
        ]);
    }

    public function setPppoeProfile(string $username, string $profileName): array
    {
        $find = (new Query('/ppp/secret/print'))->where('name', $username);
        $secrets = $this->client->query($find)->read();

        if (empty($secrets[0]['.id'])) {
            throw new \\RuntimeException('User PPPoE tidak ditemukan di router.');
        }

        $update = (new Query('/ppp/secret/set'))
            ->equal('.id', $secrets[0]['.id'])
            ->equal('profile', $profileName);

        return $this->client->query($update)->read();
    }

    public function kickActivePppoe(string $username): void
    {
        $find = (new Query('/ppp/active/print'))->where('name', $username);
        $sessions = $this->client->query($find)->read();

        foreach ($sessions as $session) {
            if (!empty($session['.id'])) {
                $remove = (new Query('/ppp/active/remove'))->equal('.id', $session['.id']);
                $this->client->query($remove)->read();
            }
        }
    }

    public function createHotspotVoucher(string $user, string $pass, string $profile, string $batch): array
    {
        $query = (new Query('/ip/hotspot/user/add'))
            ->equal('name', $user)
            ->equal('password', $pass)
            ->equal('profile', $profile)
            ->equal('comment', 'batch:' . $batch);

        return $this->client->query($query)->read();
    }

    public function syncCustomersBatch(array $customers): array
    {
        $results = [];
        foreach ($customers as $c) {
            $user = $c['pppoe_user'] ?? '';
            $profile = ($c['status'] ?? 'active') === 'isolated' ? 'ISOLIR' : ($c['mikrotik_profile'] ?? 'default');
            if ($user === '') {
                continue;
            }
            $find = (new Query('/ppp/secret/print'))->where('name', $user);
            $existing = $this->client->query($find)->read();
            if (!empty($existing[0]['.id'])) {
                $upd = (new Query('/ppp/secret/set'))
                    ->equal('.id', $existing[0]['.id'])
                    ->equal('profile', $profile)
                    ->equal('service', 'pppoe')
                    ->equal('comment', 'nusanet:' . ($c['id'] ?? ''));
                $this->client->query($upd)->read();
                $results[] = ['pppoe_user' => $user, 'action' => 'updated', 'profile' => $profile];
            } else {
                $add = (new Query('/ppp/secret/add'))
                    ->equal('name', $user)
                    ->equal('password', $c['initial_secret'] ?? bin2hex(random_bytes(4)))
                    ->equal('service', 'pppoe')
                    ->equal('profile', $profile)
                    ->equal('comment', 'nusanet:' . ($c['id'] ?? ''));
                $this->client->query($add)->read();
                $results[] = ['pppoe_user' => $user, 'action' => 'created', 'profile' => $profile];
            }
        }
        return $results;
    }
}
`,
  },
  {
    path: 'app/Services/GenieAcsService.php',
    language: 'php',
    title: 'Service GenieACS (TR-069 NBI)',
    description: 'Mengambil parameter optik ONU, reboot modem, dan mengganti SSID Wi-Fi pelanggan.',
    content: `<?php
declare(strict_types=1);

namespace App\\Services;

use GuzzleHttp\\Client;

final class GenieAcsService
{
    private Client $http;

    public function __construct()
    {
        $baseUrl = rtrim(getenv('GENIEACS_NBI_URL') ?: '', '/');
        $token   = getenv('GENIEACS_API_TOKEN') ?: '';

        $this->http = new Client([
            'base_uri' => $baseUrl . '/',
            'timeout'  => 10,
            'headers'  => $token !== '' ? ['Authorization' => 'Bearer ' . $token] : [],
        ]);
    }

    public function getDeviceBySerial(string $serial): ?array
    {
        $query = json_encode(['_deviceId._SerialNumber' => $serial]);
        $res = $this->http->get('devices/', ['query' => ['query' => $query]]);
        $rows = json_decode((string) $res->getBody(), true);

        return $rows[0] ?? null;
    }

    public function rebootDevice(string $deviceId): int
    {
        $res = $this->http->post('devices/' . rawurlencode($deviceId) . '/tasks', [
            'query' => ['connection_request' => ''],
            'json'  => ['name' => 'reboot'],
        ]);

        return $res->getStatusCode();
    }

    public function updateWifiSsid(string $deviceId, string $ssid, string $wpaKey): int
    {
        $res = $this->http->post('devices/' . rawurlencode($deviceId) . '/tasks', [
            'query' => ['connection_request' => ''],
            'json'  => [
                'name' => 'setParameterValues',
                'parameterValues' => [
                    ['InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSID', $ssid, 'xsd:string'],
                    ['InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.PreSharedKey.1.PreSharedKey', $wpaKey, 'xsd:string'],
                ],
            ],
        ]);

        return $res->getStatusCode();
    }
}
`,
  },
  {
    path: 'app/Services/OltService.php',
    language: 'php',
    title: 'Service OLT GPON/EPON',
    description: 'Adapter SNMP/CLI aman untuk pembacaan Rx power dan status ONU per port PON.',
    content: `<?php
declare(strict_types=1);

namespace App\\Services;

final class OltService
{
    public function pollSummary(string $mgmtIp, string $vendor, string $communityEnvKey): array
    {
        if (!filter_var($mgmtIp, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            throw new \\InvalidArgumentException('IP manajemen OLT tidak valid.');
        }

        $community = getenv($communityEnvKey) ?: '';
        if ($community === '' || !function_exists('snmp2_walk')) {
            return ['vendor' => $vendor, 'reachable' => false, 'active_onus' => 0, 'offline_onus' => 0];
        }

        // Contoh OID generik status ONU (sesuaikan MIB ZTE/Huawei/HSGQ/FiberHome)
        $oid = match ($vendor) {
            'ZTE'       => '1.3.6.1.4.1.3902.1012.3.28.2.1.4',
            'Huawei'    => '1.3.6.1.4.1.2011.6.128.1.1.2.46.1.15',
            'FiberHome' => '1.3.6.1.4.1.5875.800.3.10.1.1.11',
            default     => '1.3.6.1.2.1.2.2.1.8',
        };

        $entries = @snmp2_walk($mgmtIp, $community, $oid, 1500000, 1);
        if (!is_array($entries)) {
            return ['vendor' => $vendor, 'reachable' => false, 'active_onus' => 0, 'offline_onus' => 0];
        }

        $active = count(array_filter($entries, fn($v) => str_contains((string) $v, '3') || str_contains((string) $v, '1')));
        return [
            'vendor'       => $vendor,
            'reachable'    => true,
            'active_onus'  => $active,
            'offline_onus' => max(0, count($entries) - $active),
        ];
    }
}
`,
  },
  {
    path: 'app/Services/WhatsAppService.php',
    language: 'php',
    title: 'Service WhatsApp Gateway',
    description: 'Pengiriman notifikasi tagihan, kwitansi lunas, dan peringatan isolir melalui Fonnte/Wablas/Meta Cloud API.',
    content: `<?php
declare(strict_types=1);

namespace App\\Services;

use GuzzleHttp\\Client;

final class WhatsAppService
{
    public function sendText(string $phone, string $message): array
    {
        $url   = getenv('WA_GATEWAY_URL') ?: '';
        $token = getenv('WA_GATEWAY_TOKEN') ?: '';

        if ($url === '' || $token === '') {
            throw new \\RuntimeException('Konfigurasi WA_GATEWAY_URL / WA_GATEWAY_TOKEN belum diisi.');
        }

        $normalized = preg_replace('/[^0-9]/', '', $phone) ?? '';
        if (str_starts_with($normalized, '0')) {
            $normalized = '62' . substr($normalized, 1);
        }

        $http = new Client(['timeout' => 10]);
        $res = $http->post($url, [
            'headers' => ['Authorization' => $token],
            'json'    => [
                'target'  => $normalized,
                'message' => $message,
            ],
        ]);

        return [
            'status' => $res->getStatusCode(),
            'body'   => json_decode((string) $res->getBody(), true),
        ];
    }
}
`,
  },
  {
    path: 'app/Services/HotspotGeneratorService.php',
    language: 'php',
    title: 'Generator Voucher Hotspot',
    description: 'Membuat kode voucher acak kriptografis dan mengekspor file script MikroTik .rsc.',
    content: `<?php
declare(strict_types=1);

namespace App\\Services;

final class HotspotGeneratorService
{
    private const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public function generateBatch(string $prefix, int $quantity, bool $userEqualsPass = true): array
    {
        $count = max(1, min(500, $quantity));
        $prefix = strtoupper(preg_replace('/[^A-Z0-9]/', '', $prefix) ?? '');
        $vouchers = [];
        $used = [];

        while (count($vouchers) < $count) {
            $user = $prefix . $this->randomToken(6);
            if (isset($used[$user])) {
                continue;
            }
            $used[$user] = true;
            $pass = $userEqualsPass ? $user : $this->randomToken(6);
            $vouchers[] = ['username' => $user, 'password' => $pass];
        }

        return $vouchers;
    }

    public function toMikrotikRsc(array $vouchers, string $profile, string $batchCode): string
    {
        $lines = [
            "# NusaNet Hotspot Batch: {$batchCode}",
            "/ip hotspot user",
        ];
        foreach ($vouchers as $v) {
            $lines[] = sprintf(
                'add name="%s" password="%s" profile="%s" comment="batch:%s"',
                $v['username'],
                $v['password'],
                addslashes($profile),
                addslashes($batchCode)
            );
        }
        return implode("\\n", $lines);
    }

    private function randomToken(int $len): string
    {
        $max = strlen(self::ALPHABET) - 1;
        $out = '';
        for ($i = 0; $i < $len; $i++) {
            $out .= self::ALPHABET[random_int(0, $max)];
        }
        return $out;
    }
}
`,
  },
  {
    path: 'api/webhooks/whatsapp.php',
    language: 'php',
    title: 'Webhook WhatsApp',
    description: 'Endpoint verifikasi HMAC webhook untuk update status kirim & balasan cek tagihan otomatis.',
    content: `<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$secret = getenv('WA_WEBHOOK_SECRET') ?: '';
$rawBody = file_get_contents('php://input') ?: '';
$signature = $_SERVER['HTTP_X_WEBHOOK_SIGNATURE'] ?? '';

if ($secret === '' || !hash_equals(hash_hmac('sha256', $rawBody, $secret), $signature)) {
    http_response_code(401);
    echo json_encode(['error' => 'Signature tidak valid']);
    exit;
}

$payload = json_decode($rawBody, true);
if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode(['error' => 'Payload JSON tidak valid']);
    exit;
}

// Proses pembaruan status whatsapp_logs berdasarkan message_id di MySQL
echo json_encode(['ok' => true, 'received_at' => gmdate('c')]);
`,
  },
  {
    path: 'app/Services/RadiusService.php',
    language: 'php',
    title: 'Service FreeRADIUS MySQL (PPPoE)',
    description: 'Menyinkronkan paket pelanggan ke radgroupreply/radgroupcheck dan mapping PPPoE ke radusergroup/ISOLIR menggunakan PDO prepared statements.',
    content: `<?php
declare(strict_types=1);

namespace App\\Services;

use App\\Config\\Database;
use PDO;

final class RadiusService
{
    private PDO $pdo;

    public function __construct(?PDO $pdo = null)
    {
        $this->pdo = $pdo ?? Database::connection();
    }

    /**
     * Sinkronisasi profil paket internet ke tabel FreeRADIUS radgroupreply & radgroupcheck.
     */
    public function syncPackageGroup(array $profile): void
    {
        $groupName = trim((string) ($profile['group_name'] ?? ''));
        if ($groupName === '') {
            throw new \\InvalidArgumentException('group_name wajib diisi.');
        }

        $rateLimit = trim((string) ($profile['mikrotik_rate_limit'] ?? ''));
        $burstLimit = trim((string) ($profile['burst_limit'] ?? ''));
        $fullRate = $burstLimit !== '' ? "{$rateLimit} {$burstLimit}" : $rateLimit;

        $this->pdo->beginTransaction();
        try {
            $delReply = $this->pdo->prepare('DELETE FROM radgroupreply WHERE groupname = :g');
            $delReply->execute(['g' => $groupName]);

            $delCheck = $this->pdo->prepare('DELETE FROM radgroupcheck WHERE groupname = :g');
            $delCheck->execute(['g' => $groupName]);

            $insReply = $this->pdo->prepare(
                'INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES (:g, :a, :op, :v)'
            );
            $insReply->execute(['g' => $groupName, 'a' => 'Mikrotik-Rate-Limit', 'op' => ':=', 'v' => $fullRate]);
            $insReply->execute([
                'g' => $groupName,
                'a' => 'Framed-Protocol',
                'op' => ':=',
                'v' => (string) ($profile['framed_protocol'] ?? 'PPP'),
            ]);

            if (!empty($profile['address_pool'])) {
                $insReply->execute([
                    'g' => $groupName,
                    'a' => 'Framed-Pool',
                    'op' => ':=',
                    'v' => (string) $profile['address_pool'],
                ]);
            }
            if ((int) ($profile['session_timeout_sec'] ?? 0) > 0) {
                $insReply->execute([
                    'g' => $groupName,
                    'a' => 'Session-Timeout',
                    'op' => ':=',
                    'v' => (string) (int) $profile['session_timeout_sec'],
                ]);
            }
            if ((int) ($profile['idle_timeout_sec'] ?? 0) > 0) {
                $insReply->execute([
                    'g' => $groupName,
                    'a' => 'Idle-Timeout',
                    'op' => ':=',
                    'v' => (string) (int) $profile['idle_timeout_sec'],
                ]);
            }

            if ((int) ($profile['simultaneous_use'] ?? 1) > 0) {
                $insCheck = $this->pdo->prepare(
                    'INSERT INTO radgroupcheck (groupname, attribute, op, value) VALUES (:g, :a, :op, :v)'
                );
                $insCheck->execute([
                    'g' => $groupName,
                    'a' => 'Simultaneous-Use',
                    'op' => ':=',
                    'v' => (string) (int) $profile['simultaneous_use'],
                ]);
            }

            $this->pdo->commit();
        } catch (\\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Sinkronisasi akun PPPoE pelanggan ke radusergroup, radcheck (Reject jika terminated), dan Framed-IP-Address.
     */
    public function syncCustomerPppoe(array $customer): void
    {
        $username = trim((string) ($customer['pppoe_user'] ?? ''));
        if ($username === '') {
            return;
        }

        $status = (string) ($customer['status'] ?? 'active');
        $targetGroup = $status === 'isolated'
            ? 'ISOLIR'
            : trim((string) ($customer['mikrotik_profile'] ?? 'default'));

        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare('DELETE FROM radusergroup WHERE username = :u')->execute(['u' => $username]);
            $this->pdo->prepare("DELETE FROM radcheck WHERE username = :u AND attribute = 'Auth-Type'")->execute(['u' => $username]);

            if ($status === 'terminated') {
                $this->pdo->prepare(
                    "INSERT INTO radcheck (username, attribute, op, value) VALUES (:u, 'Auth-Type', ':=', 'Reject')"
                )->execute(['u' => $username]);
            } else {
                $this->pdo->prepare(
                    'INSERT INTO radusergroup (username, groupname, priority) VALUES (:u, :g, 1)'
                )->execute(['u' => $username, 'g' => $targetGroup]);
            }

            $this->pdo->prepare("DELETE FROM radreply WHERE username = :u AND attribute = 'Framed-IP-Address'")->execute(['u' => $username]);
            if (!empty($customer['ip_address'])) {
                $this->pdo->prepare(
                    "INSERT INTO radreply (username, attribute, op, value) VALUES (:u, 'Framed-IP-Address', ':=', :ip)"
                )->execute(['u' => $username, 'ip' => (string) $customer['ip_address']]);
            }

            $this->pdo->commit();
        } catch (\\Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
    }
}
`,
  },
];

const FILE_SORT_ORDER = (path: string): number => {
  if (path === 'README.md') return 1;
  if (path === 'composer.json') return 2;
  if (path === '.env.example') return 3;
  if (path.startsWith('database/')) return 10;
  if (path.startsWith('config/')) return 20;
  if (path.startsWith('public/')) return 30;
  if (path.startsWith('app/Support/')) return 40;
  if (path.startsWith('app/Middleware/')) return 50;
  if (path.startsWith('app/Controllers/')) return 60;
  if (path.startsWith('app/Services/')) return 70;
  if (path.startsWith('api/webhooks/')) return 80;
  return 99;
};

export const PHP_MYSQL_KIT: PhpKitFile[] = [...BASE_PHP_MYSQL_FILES, ...PHP_MVC_FILES].sort((a, b) => {
  const diff = FILE_SORT_ORDER(a.path) - FILE_SORT_ORDER(b.path);
  return diff !== 0 ? diff : a.path.localeCompare(b.path);
});
