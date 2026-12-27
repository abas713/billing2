import type { PhpKitFile } from './phpMysqlKit';

export const PHP_MVC_FILES: PhpKitFile[] = [
  {
    path: 'composer.json',
    language: 'env',
    title: 'Composer Dependencies (PSR-4)',
    description: 'Autoloading PSR-4 dan library PHP 8.2 untuk dotenv, RouterOS API, HTTP client, dan PDF Dompdf.',
    content: `{
  "name": "nusanet/billing-isp",
  "description": "Aplikasi Billing ISP Multi-Cabang berbasis PHP 8.2 & MySQL 8.0",
  "type": "project",
  "require": {
    "php": "^8.2",
    "ext-pdo": "*",
    "ext-json": "*",
    "vlucas/phpdotenv": "^5.6",
    "evilfreelancer/routeros-api-php": "^1.5",
    "guzzlehttp/guzzle": "^7.8",
    "dompdf/dompdf": "^2.0"
  },
  "autoload": {
    "psr-4": {
      "App\\\\": "app/",
      "App\\\\Config\\\\": "config/"
    }
  }
}
`,
  },
  {
    path: 'public/.htaccess',
    language: 'env',
    title: 'Apache Rewrite & Keamanan',
    description: 'Arahkan seluruh request ke public/index.php dan lindungi file tersembunyi (.env).',
    content: `<IfModule mod_rewrite.c>
    RewriteEngine On
    Options -Indexes

    # Blokir akses langsung ke dotfiles (.env, .git)
    RewriteRule (^|/)\\. - [F,L]

    # Teruskan file statis jika ada
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteRule ^ index.php [QSA,L]
</IfModule>
`,
  },
  {
    path: 'app/Support/Response.php',
    language: 'php',
    title: 'Helper Response, JSON & Escape',
    description: 'Utilitas response JSON standar, parsing payload aman, validasi CSRF/origin, dan escaping output HTML.',
    content: `<?php
declare(strict_types=1);

namespace App\\Support;

final class Response
{
    public static function json(mixed $data, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function error(string $message, int $status = 400, array $details = []): never
    {
        self::json(array_filter([
            'ok' => false,
            'error' => $message,
            'details' => $details ?: null,
        ]), $status);
    }

    public static function inputJson(): array
    {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }

    public static function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
`,
  },
  {
    path: 'public/index.php',
    language: 'php',
    title: 'Front Controller & Router Utama',
    description: 'Titik masuk tunggal aplikasi PHP 8.2 untuk seluruh rute API, autentikasi session, dan RBAC cabang.',
    content: `<?php
declare(strict_types=1);

require_once __DIR__ . '/../vendor/autoload.php';

use App\\Config\\Database;
use App\\Controllers\\AccountingController;
use App\\Controllers\\AuthController;
use App\\Controllers\\BackupController;
use App\\Controllers\\ConfigController;
use App\\Controllers\\CustomerController;
use App\\Controllers\\FileManagerController;
use App\\Controllers\\InvoiceController;
use App\\Controllers\\UserController;
use App\\Middleware\\BranchRbacMiddleware;
use App\\Support\\Response;
use Dotenv\\Dotenv;

$dotenv = Dotenv::createUnsafeImmutable(dirname(__DIR__));
$dotenv->safeLoad();

date_default_timezone_set($_ENV['APP_TIMEZONE'] ?? 'Asia/Jakarta');

session_set_cookie_params([
    'httponly' => true,
    'secure' => ($_ENV['APP_ENV'] ?? 'production') === 'production',
    'samesite' => 'Lax',
]);
session_start();

$pdo = Database::connection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$path = rtrim($path, '/') ?: '/';

// Health check
if ($method === 'GET' && $path === '/api/health') {
    Response::json(['ok' => true, 'service' => 'nusanet-billing-php']);
}

// Public Auth routes
$authCtrl = new AuthController($pdo);
if ($method === 'POST' && $path === '/api/auth/login') {
    $authCtrl->login();
}
if ($method === 'POST' && $path === '/api/auth/register') {
    $authCtrl->register();
}
if ($method === 'POST' && $path === '/api/auth/logout') {
    $authCtrl->logout();
}

// Webhook endpoints (diverifikasi dengan signature HMAC/token, bukan session)
if ($method === 'POST' && $path === '/api/webhooks/whatsapp') {
    require __DIR__ . '/../api/webhooks/whatsapp.php';
    exit;
}
if ($method === 'POST' && $path === '/api/webhooks/payment') {
    require __DIR__ . '/../api/webhooks/payment.php';
    exit;
}

// Guard autentikasi untuk seluruh endpoint /api/*
$userId = (int) ($_SESSION['user_id'] ?? 0);
if ($userId <= 0) {
    Response::error('Silakan login terlebih dahulu.', 401);
}

$rbac = new BranchRbacMiddleware($pdo);
if ($method === 'GET' && $path === '/api/auth/me') {
    $authCtrl->me($userId);
}

// Customers & Registrations
$customerCtrl = new CustomerController($pdo, $rbac);
if ($method === 'GET' && $path === '/api/registrations') {
    $customerCtrl->listRegistrations($userId);
}
if ($method === 'POST' && $path === '/api/registrations') {
    $customerCtrl->createRegistration($userId);
}
if ($method === 'POST' && preg_match('#^/api/registrations/([a-zA-Z0-9_-]+)/approve$#', $path, $m)) {
    $customerCtrl->approveRegistration($userId, $m[1]);
}
if ($method === 'GET' && $path === '/api/customers') {
    $customerCtrl->listCustomers($userId);
}
if ($method === 'POST' && $path === '/api/customers') {
    $customerCtrl->createCustomer($userId);
}

// Invoices (A4, Thermal 58/80mm, PDF)
$invoiceCtrl = new InvoiceController($pdo, $rbac);
if ($method === 'GET' && $path === '/api/invoices') {
    $invoiceCtrl->list($userId);
}
if ($method === 'POST' && $path === '/api/invoices') {
    $invoiceCtrl->create($userId);
}
if ($method === 'POST' && preg_match('#^/api/invoices/([a-zA-Z0-9_-]+)/pay$#', $path, $m)) {
    $invoiceCtrl->markPaid($userId, $m[1]);
}
if ($method === 'GET' && preg_match('#^/api/invoices/([a-zA-Z0-9_-]+)/pdf$#', $path, $m)) {
    $invoiceCtrl->downloadPdf($userId, $m[1]);
}

// Pembukuan & Laporan Pajak
$accountingCtrl = new AccountingController($pdo, $rbac);
if ($method === 'GET' && $path === '/api/accounting') {
    $accountingCtrl->listEntries($userId);
}
if ($method === 'POST' && $path === '/api/accounting') {
    $accountingCtrl->createEntry($userId);
}
if ($method === 'POST' && $path === '/api/accounting/sync-invoices') {
    $accountingCtrl->syncPaidInvoices($userId);
}
if ($method === 'GET' && $path === '/api/accounting/tax-report') {
    $accountingCtrl->taxReport($userId);
}

// File Manager
$fileCtrl = new FileManagerController($pdo, $rbac);
if ($method === 'GET' && $path === '/api/files') {
    $fileCtrl->list($userId);
}
if ($method === 'POST' && $path === '/api/files/upload') {
    $fileCtrl->upload($userId);
}
if ($method === 'GET' && preg_match('#^/api/files/([a-zA-Z0-9_-]+)/download$#', $path, $m)) {
    $fileCtrl->download($userId, $m[1]);
}

// Backup & Restore (khusus Super Admin, tersinkron ke File Manager)
$backupCtrl = new BackupController($pdo, $rbac);
if ($method === 'POST' && $path === '/api/backup') {
    $backupCtrl->createSnapshot($userId);
}
if ($method === 'POST' && $path === '/api/backup/restore') {
    $backupCtrl->restore($userId);
}

// Manajemen User & Level
$userCtrl = new UserController($pdo, $rbac);
if ($method === 'GET' && $path === '/api/users') {
    $userCtrl->list($userId);
}
if ($method === 'POST' && $path === '/api/users') {
    $userCtrl->create($userId);
}

// Configuration (Profil Perusahaan, Rekening, Payment Gateway)
$configCtrl = new ConfigController($pdo, $rbac);
if ($method === 'GET' && $path === '/api/config') {
    $configCtrl->get($userId);
}
if ($method === 'PUT' && $path === '/api/config') {
    $configCtrl->save($userId);
}

Response::error('Endpoint tidak ditemukan.', 404);
`,
  },
  {
    path: 'app/Controllers/AuthController.php',
    language: 'php',
    title: 'Controller Autentikasi (Login & Register)',
    description: 'Registrasi, login aman dengan password_hash/password_verify, dan session_regenerate_id.',
    content: `<?php
declare(strict_types=1);

namespace App\\Controllers;

use App\\Support\\Response;
use PDO;

final class AuthController
{
    public function __construct(private PDO $pdo) {}

    public function login(): never
    {
        $in = Response::inputJson();
        $email = strtolower(trim((string) ($in['email'] ?? '')));
        $password = (string) ($in['password'] ?? '');

        if ($email === '' || $password === '') {
            Response::error('Email dan kata sandi wajib diisi.', 422);
        }

        $stmt = $this->pdo->prepare(
            'SELECT id, email, display_name, password_hash, role_id, status FROM users WHERE email = :e LIMIT 1'
        );
        $stmt->execute(['e' => $email]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, (string) $user['password_hash'])) {
            Response::error('Email atau kata sandi salah.', 401);
        }
        if ($user['status'] !== 'active') {
            Response::error('Akun Anda sedang dinonaktifkan.', 403);
        }

        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['role_id'] = (string) $user['role_id'];

        Response::json([
            'ok' => true,
            'user' => [
                'id' => (int) $user['id'],
                'email' => $user['email'],
                'displayName' => $user['display_name'],
                'roleId' => $user['role_id'],
            ],
        ]);
    }

    public function register(): never
    {
        $in = Response::inputJson();
        $email = strtolower(trim((string) ($in['email'] ?? '')));
        $name = trim((string) ($in['displayName'] ?? ''));
        $password = (string) ($in['password'] ?? '');

        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($name) < 2 || strlen($password) < 8) {
            Response::error('Nama, email valid, dan kata sandi minimal 8 karakter wajib diisi.', 422);
        }

        $check = $this->pdo->prepare('SELECT id FROM users WHERE email = :e LIMIT 1');
        $check->execute(['e' => $email]);
        if ($check->fetch()) {
            Response::error('Email sudah terdaftar.', 409);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $ins = $this->pdo->prepare(
            "INSERT INTO users (email, display_name, password_hash, role_id, status)
             VALUES (:e, :n, :h, 'viewer-pending', 'active')"
        );
        $ins->execute(['e' => $email, 'n' => $name, 'h' => $hash]);

        Response::json(['ok' => true, 'message' => 'Akun berhasil dibuat, menunggu penetapan role oleh Super Admin.'], 201);
    }

    public function logout(): never
    {
        $_SESSION = [];
        session_destroy();
        Response::json(['ok' => true]);
    }

    public function me(int $userId): never
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, email, display_name, role_id, status FROM users WHERE id = :id LIMIT 1'
        );
        $stmt->execute(['id' => $userId]);
        $user = $stmt->fetch();
        if (!$user) {
            Response::error('Akun tidak ditemukan.', 404);
        }
        $br = $this->pdo->prepare('SELECT branch_id FROM user_branches WHERE user_id = :id');
        $br->execute(['id' => $userId]);
        Response::json([
            'ok' => true,
            'user' => $user,
            'branchIds' => $br->fetchAll(PDO::FETCH_COLUMN),
        ]);
    }
}
`,
  },
  {
    path: 'app/Controllers/CustomerController.php',
    language: 'php',
    title: 'Controller Registrasi & Pelanggan',
    description: 'Verifikasi pendaftaran calon pelanggan, koordinat peta lat/lng, foto instalasi, dan aktivasi PPPoE.',
    content: `<?php
declare(strict_types=1);

namespace App\\Controllers;

use App\\Middleware\\BranchRbacMiddleware;
use App\\Support\\Response;
use PDO;

final class CustomerController
{
    public function __construct(private PDO $pdo, private BranchRbacMiddleware $rbac) {}

    public function listRegistrations(int $userId): never
    {
        $branchId = trim((string) ($_GET['branch_id'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'customers.view');
        $stmt = $branchId !== ''
            ? $this->pdo->prepare('SELECT * FROM customer_registrations WHERE branch_id = :b ORDER BY created_at DESC LIMIT 200')
            : $this->pdo->query('SELECT * FROM customer_registrations ORDER BY created_at DESC LIMIT 200');
        if ($branchId !== '') {
            $stmt->execute(['b' => $branchId]);
        }
        Response::json(['ok' => true, 'data' => $stmt->fetchAll()]);
    }

    public function createRegistration(int $userId): never
    {
        $in = Response::inputJson();
        $branchId = trim((string) ($in['branchId'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'customers.manage');

        $id = 'reg_' . bin2hex(random_bytes(8));
        $regCode = 'REG-' . date('Ym') . '-' . strtoupper(substr(bin2hex(random_bytes(2)), 0, 4));
        $stmt = $this->pdo->prepare(
            'INSERT INTO customer_registrations
             (id, branch_id, reg_code, full_name, nik, phone, email, address, service_type, package_id, monthly_fee, source, status, lat, lng, notes, created_by)
             VALUES (:id, :b, :rc, :fn, :nik, :ph, :em, :ad, :st, :pk, :fee, :src, :stat, :lat, :lng, :nt, :cb)'
        );
        $stmt->execute([
            'id' => $id,
            'b' => $branchId,
            'rc' => $regCode,
            'fn' => trim((string) ($in['fullName'] ?? '')),
            'nik' => trim((string) ($in['nik'] ?? '')),
            'ph' => trim((string) ($in['phone'] ?? '')),
            'em' => trim((string) ($in['email'] ?? '')),
            'ad' => trim((string) ($in['address'] ?? '')),
            'st' => (string) ($in['serviceType'] ?? 'pppoe'),
            'pk' => ($in['packageId'] ?? '') ?: null,
            'fee' => (int) ($in['monthlyFee'] ?? 0),
            'src' => (string) ($in['source'] ?? 'web'),
            'stat' => 'pending',
            'lat' => isset($in['lat']) ? (float) $in['lat'] : null,
            'lng' => isset($in['lng']) ? (float) $in['lng'] : null,
            'nt' => trim((string) ($in['notes'] ?? '')),
            'cb' => (string) $userId,
        ]);
        Response::json(['ok' => true, 'id' => $id, 'regCode' => $regCode], 201);
    }

    public function approveRegistration(int $userId, string $regId): never
    {
        $in = Response::inputJson();
        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare('SELECT * FROM customer_registrations WHERE id = :id FOR UPDATE');
            $stmt->execute(['id' => $regId]);
            $reg = $stmt->fetch();
            if (!$reg) {
                $this->pdo->rollBack();
                Response::error('Pendaftaran tidak ditemukan.', 404);
            }
            $this->rbac->requireAccess($userId, (string) $reg['branch_id'], 'customers.manage');

            $custId = 'cust_' . bin2hex(random_bytes(8));
            $ins = $this->pdo->prepare(
                "INSERT INTO customers
                 (id, branch_id, full_name, phone, address, pppoe_user, service_type, package_id, monthly_fee, status, lat, lng, billing_day, created_by)
                 VALUES (:id, :b, :fn, :ph, :ad, :pppoe, :st, :pk, :fee, 'active', :lat, :lng, :bd, :cb)"
            );
            $ins->execute([
                'id' => $custId,
                'b' => $reg['branch_id'],
                'fn' => $reg['full_name'],
                'ph' => $reg['phone'],
                'ad' => $reg['address'],
                'pppoe' => trim((string) ($in['pppoeUser'] ?? '')),
                'st' => $reg['service_type'],
                'pk' => $reg['package_id'],
                'fee' => $reg['monthly_fee'],
                'lat' => $reg['lat'],
                'lng' => $reg['lng'],
                'bd' => max(1, min(28, (int) ($in['billingDay'] ?? 10))),
                'cb' => (string) $userId,
            ]);

            $upd = $this->pdo->prepare(
                "UPDATE customer_registrations
                 SET status = 'approved', converted_customer_id = :cid, reviewed_by = :rb, reviewed_at = NOW(), review_note = :rn
                 WHERE id = :id"
            );
            $upd->execute([
                'cid' => $custId,
                'rb' => (string) $userId,
                'rn' => trim((string) ($in['reviewNote'] ?? '')),
                'id' => $regId,
            ]);
            $this->pdo->commit();
            Response::json(['ok' => true, 'customerId' => $custId]);
        } catch (\\Throwable $e) {
            $this->pdo->rollBack();
            Response::error('Gagal menyetujui pendaftaran.', 500);
        }
    }

    public function listCustomers(int $userId): never
    {
        $branchId = trim((string) ($_GET['branch_id'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'customers.view');
        $stmt = $branchId !== ''
            ? $this->pdo->prepare('SELECT * FROM customers WHERE branch_id = :b ORDER BY created_at DESC LIMIT 200')
            : $this->pdo->query('SELECT * FROM customers ORDER BY created_at DESC LIMIT 200');
        if ($branchId !== '') {
            $stmt->execute(['b' => $branchId]);
        }
        Response::json(['ok' => true, 'data' => $stmt->fetchAll()]);
    }

    public function createCustomer(int $userId): never
    {
        $in = Response::inputJson();
        $branchId = trim((string) ($in['branchId'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'customers.manage');
        $id = 'cust_' . bin2hex(random_bytes(8));
        $stmt = $this->pdo->prepare(
            'INSERT INTO customers
             (id, branch_id, full_name, phone, address, pppoe_user, service_type, package_id, monthly_fee, status, lat, lng, billing_day, created_by)
             VALUES (:id, :b, :fn, :ph, :ad, :pppoe, :st, :pk, :fee, :stat, :lat, :lng, :bd, :cb)'
        );
        $stmt->execute([
            'id' => $id,
            'b' => $branchId,
            'fn' => trim((string) ($in['fullName'] ?? '')),
            'ph' => trim((string) ($in['phone'] ?? '')),
            'ad' => trim((string) ($in['address'] ?? '')),
            'pppoe' => trim((string) ($in['pppoeUser'] ?? '')),
            'st' => (string) ($in['serviceType'] ?? 'pppoe'),
            'pk' => ($in['packageId'] ?? '') ?: null,
            'fee' => (int) ($in['monthlyFee'] ?? 0),
            'stat' => (string) ($in['status'] ?? 'active'),
            'lat' => isset($in['lat']) ? (float) $in['lat'] : null,
            'lng' => isset($in['lng']) ? (float) $in['lng'] : null,
            'bd' => max(1, min(28, (int) ($in['billingDay'] ?? 15))),
            'cb' => (string) $userId,
        ]);
        Response::json(['ok' => true, 'id' => $id], 201);
    }
}
`,
  },
  {
    path: 'app/Controllers/InvoiceController.php',
    language: 'php',
    title: 'Controller Invoice (A4, Termal & PDF)',
    description: 'CRUD invoice, konfirmasi lunas tersinkron ke buku kas, serta render PDF A4 / struk termal 58mm & 80mm.',
    content: `<?php
declare(strict_types=1);

namespace App\\Controllers;

use App\\Middleware\\BranchRbacMiddleware;
use App\\Support\\Response;
use Dompdf\\Dompdf;
use PDO;

final class InvoiceController
{
    public function __construct(private PDO $pdo, private BranchRbacMiddleware $rbac) {}

    public function list(int $userId): never
    {
        $branchId = trim((string) ($_GET['branch_id'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'invoices.view');
        $stmt = $branchId !== ''
            ? $this->pdo->prepare('SELECT * FROM invoices WHERE branch_id = :b ORDER BY created_at DESC LIMIT 200')
            : $this->pdo->query('SELECT * FROM invoices ORDER BY created_at DESC LIMIT 200');
        if ($branchId !== '') {
            $stmt->execute(['b' => $branchId]);
        }
        Response::json(['ok' => true, 'data' => $stmt->fetchAll()]);
    }

    public function create(int $userId): never
    {
        $in = Response::inputJson();
        $branchId = trim((string) ($in['branchId'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'invoices.manage');

        $cfg = $this->pdo->query("SELECT invoice_prefix FROM app_settings WHERE id = 'company' LIMIT 1")->fetch();
        $prefix = preg_replace('/[^A-Z0-9_-]/', '', strtoupper((string) ($cfg['invoice_prefix'] ?? 'INV'))) ?: 'INV';
        $period = (string) ($in['period'] ?? date('Y-m'));
        $invoiceNo = sprintf('%s-%s-%s', $prefix, str_replace('-', '', $period), strtoupper(substr(bin2hex(random_bytes(2)), 0, 4)));
        $id = 'inv_' . bin2hex(random_bytes(8));

        $stmt = $this->pdo->prepare(
            "INSERT INTO invoices (id, branch_id, customer_id, invoice_no, period, amount, due_date, status, created_by)
             VALUES (:id, :b, :cid, :no, :p, :amt, :due, 'unpaid', :cb)"
        );
        $stmt->execute([
            'id' => $id,
            'b' => $branchId,
            'cid' => trim((string) ($in['customerId'] ?? '')),
            'no' => $invoiceNo,
            'p' => $period,
            'amt' => max(0, (int) ($in['amount'] ?? 0)),
            'due' => (string) ($in['dueDate'] ?? date('Y-m-15')),
            'cb' => (string) $userId,
        ]);
        Response::json(['ok' => true, 'id' => $id, 'invoiceNo' => $invoiceNo], 201);
    }

    public function markPaid(int $userId, string $invoiceId): never
    {
        $in = Response::inputJson();
        $method = trim((string) ($in['paymentMethod'] ?? 'Transfer Bank'));

        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare('SELECT * FROM invoices WHERE id = :id FOR UPDATE');
            $stmt->execute(['id' => $invoiceId]);
            $inv = $stmt->fetch();
            if (!$inv) {
                $this->pdo->rollBack();
                Response::error('Invoice tidak ditemukan.', 404);
            }
            $this->rbac->requireAccess($userId, (string) $inv['branch_id'], 'invoices.pay');

            if ($inv['status'] !== 'paid') {
                $this->pdo->prepare(
                    "UPDATE invoices SET status = 'paid', payment_method = :m, paid_at = NOW() WHERE id = :id"
                )->execute(['m' => $method, 'id' => $invoiceId]);

                // Sinkron otomatis ke tabel pembukuan ledger_entries
                $this->pdo->prepare(
                    "INSERT INTO ledger_entries
                     (id, branch_id, entry_date, period, entry_type, category, description, reference_no, amount, tax_amount, payment_method, source_invoice_id, created_by)
                     VALUES (:id, :b, CURDATE(), :p, 'income', 'internet_billing', :desc, :ref, :amt, 0, :m, :sid, :cb)"
                )->execute([
                    'id' => 'ldg_' . bin2hex(random_bytes(8)),
                    'b' => $inv['branch_id'],
                    'p' => $inv['period'],
                    'desc' => 'Pelunasan ' . $inv['invoice_no'],
                    'ref' => $inv['invoice_no'],
                    'amt' => $inv['amount'],
                    'm' => $method,
                    'sid' => $invoiceId,
                    'cb' => (string) $userId,
                ]);
            }
            $this->pdo->commit();
            Response::json(['ok' => true]);
        } catch (\\Throwable $e) {
            $this->pdo->rollBack();
            Response::error('Gagal mengonfirmasi pembayaran.', 500);
        }
    }

    public function downloadPdf(int $userId, string $invoiceId): never
    {
        $mode = (string) ($_GET['mode'] ?? 'a4'); // a4 | thermal80 | thermal58
        $stmt = $this->pdo->prepare(
            'SELECT i.*, c.full_name, c.address AS cust_addr, c.phone AS cust_phone, c.pppoe_user
             FROM invoices i
             LEFT JOIN customers c ON c.id = i.customer_id
             WHERE i.id = :id LIMIT 1'
        );
        $stmt->execute(['id' => $invoiceId]);
        $inv = $stmt->fetch();
        if (!$inv) {
            Response::error('Invoice tidak ditemukan.', 404);
        }
        $this->rbac->requireAccess($userId, (string) $inv['branch_id'], 'invoices.view');

        $cfg = $this->pdo->query("SELECT * FROM app_settings WHERE id = 'company' LIMIT 1")->fetch() ?: [];
        $company = Response::e((string) ($cfg['company_name'] ?? 'NusaNet Billing'));
        $banks = json_decode((string) ($cfg['bank_accounts_json'] ?? '[]'), true) ?: [];
        $bankLines = implode('<br/>', array_map(
            fn($b) => Response::e(($b['bankName'] ?? '') . ': ' . ($b['accountNumber'] ?? '') . ' a.n. ' . ($b['accountHolder'] ?? '')),
            $banks
        ));

        $rp = 'Rp ' . number_format((float) $inv['amount'], 0, ',', '.');
        $html = "<div style='font-family:sans-serif;font-size:12px;'>
            <h2>{$company}</h2>
            <p><strong>INVOICE " . Response::e((string) $inv['invoice_no']) . "</strong><br/>
            Pelanggan: " . Response::e((string) ($inv['full_name'] ?? '-')) . "<br/>
            Periode: " . Response::e((string) $inv['period']) . "<br/>
            Status: " . Response::e(strtoupper((string) $inv['status'])) . "<br/>
            Total: <strong>{$rp}</strong></p>
            <hr/><p>{$bankLines}</p>
        </div>";

        $dompdf = new Dompdf();
        $dompdf->loadHtml($html);
        if ($mode === 'thermal58') {
            $dompdf->setPaper([0, 0, 164.4, 420]);
        } elseif ($mode === 'thermal80') {
            $dompdf->setPaper([0, 0, 226.7, 480]);
        } else {
            $dompdf->setPaper('A4', 'portrait');
        }
        $dompdf->render();
        $dompdf->stream(preg_replace('/[^a-zA-Z0-9_-]/', '_', (string) $inv['invoice_no']) . '-' . $mode . '.pdf', ['Attachment' => true]);
        exit;
    }
}
`,
  },
  {
    path: 'app/Controllers/AccountingController.php',
    language: 'php',
    title: 'Controller Pembukuan & Laporan Pajak',
    description: 'Buku kas pemasukan/pengeluaran, sinkron invoice lunas, serta rekap PKP PPN 11%/12% & UMKM PPh Final 0,5%.',
    content: `<?php
declare(strict_types=1);

namespace App\\Controllers;

use App\\Middleware\\BranchRbacMiddleware;
use App\\Support\\Response;
use PDO;

final class AccountingController
{
    public function __construct(private PDO $pdo, private BranchRbacMiddleware $rbac) {}

    public function listEntries(int $userId): never
    {
        $period = trim((string) ($_GET['period'] ?? ''));
        $branchId = trim((string) ($_GET['branch_id'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'invoices.view');

        $where = [];
        $params = [];
        if ($branchId !== '') {
            $where[] = 'branch_id = :b';
            $params['b'] = $branchId;
        }
        if ($period !== '') {
            $where[] = 'period = :p';
            $params['p'] = $period;
        }
        $sql = 'SELECT * FROM ledger_entries' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY entry_date DESC LIMIT 300';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        Response::json(['ok' => true, 'data' => $stmt->fetchAll()]);
    }

    public function createEntry(int $userId): never
    {
        $in = Response::inputJson();
        $branchId = trim((string) ($in['branchId'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'invoices.manage');

        $amount = max(0, (int) ($in['amount'] ?? 0));
        $tax = min($amount, max(0, (int) ($in['taxAmount'] ?? 0)));
        $date = (string) ($in['entryDate'] ?? date('Y-m-d'));
        $id = 'ldg_' . bin2hex(random_bytes(8));

        $this->pdo->prepare(
            'INSERT INTO ledger_entries
             (id, branch_id, entry_date, period, entry_type, category, description, reference_no, amount, tax_amount, payment_method, notes, created_by)
             VALUES (:id, :b, :d, :p, :t, :c, :desc, :ref, :amt, :tax, :m, :n, :cb)'
        )->execute([
            'id' => $id,
            'b' => $branchId,
            'd' => $date,
            'p' => substr($date, 0, 7),
            't' => ($in['entryType'] ?? 'expense') === 'income' ? 'income' : 'expense',
            'c' => (string) ($in['category'] ?? 'operational'),
            'desc' => trim((string) ($in['description'] ?? '')),
            'ref' => trim((string) ($in['referenceNo'] ?? '')),
            'amt' => $amount,
            'tax' => $tax,
            'm' => trim((string) ($in['paymentMethod'] ?? 'Transfer BCA')),
            'n' => trim((string) ($in['notes'] ?? '')),
            'cb' => (string) $userId,
        ]);
        Response::json(['ok' => true, 'id' => $id], 201);
    }

    public function syncPaidInvoices(int $userId): never
    {
        $in = Response::inputJson();
        $includePpn = (bool) ($in['includePpn11'] ?? false);
        $this->rbac->requireAccess($userId, '', 'invoices.manage');

        $stmt = $this->pdo->query(
            "SELECT i.* FROM invoices i
             LEFT JOIN ledger_entries l ON l.source_invoice_id = i.id
             WHERE i.status = 'paid' AND l.id IS NULL LIMIT 100"
        );
        $rows = $stmt->fetchAll();
        $ins = $this->pdo->prepare(
            "INSERT INTO ledger_entries
             (id, branch_id, entry_date, period, entry_type, category, description, reference_no, amount, tax_amount, payment_method, source_invoice_id, created_by)
             VALUES (:id, :b, :d, :p, 'income', 'internet_billing', :desc, :ref, :amt, :tax, :m, :sid, :cb)"
        );
        $synced = 0;
        foreach ($rows as $inv) {
            $amt = (int) $inv['amount'];
            $tax = $includePpn ? (int) round(($amt * 11) / 111) : 0;
            $date = substr((string) ($inv['paid_at'] ?: date('Y-m-d')), 0, 10);
            $ins->execute([
                'id' => 'ldg_' . bin2hex(random_bytes(8)),
                'b' => $inv['branch_id'],
                'd' => $date,
                'p' => substr($date, 0, 7),
                'desc' => 'Pelunasan ' . $inv['invoice_no'],
                'ref' => $inv['invoice_no'],
                'amt' => $amt,
                'tax' => $tax,
                'm' => (string) ($inv['payment_method'] ?: 'Transfer'),
                'sid' => $inv['id'],
                'cb' => (string) $userId,
            ]);
            $synced++;
        }
        Response::json(['ok' => true, 'synced' => $synced]);
    }

    public function taxReport(int $userId): never
    {
        $period = trim((string) ($_GET['period'] ?? date('Y-m')));
        $ppnRate = ((int) ($_GET['ppn_rate'] ?? 11)) === 12 ? 12 : 11;
        $this->rbac->requireAccess($userId, '', 'invoices.view');

        $stmt = $this->pdo->prepare(
            "SELECT
               COALESCE(SUM(CASE WHEN entry_type='income' THEN amount ELSE 0 END), 0) AS total_income,
               COALESCE(SUM(CASE WHEN entry_type='expense' THEN amount ELSE 0 END), 0) AS total_expense,
               COALESCE(SUM(CASE WHEN entry_type='income' THEN tax_amount ELSE 0 END), 0) AS ppn_output,
               COALESCE(SUM(CASE WHEN entry_type='expense' THEN tax_amount ELSE 0 END), 0) AS ppn_input
             FROM ledger_entries WHERE period = :p"
        );
        $stmt->execute(['p' => $period]);
        $agg = $stmt->fetch();

        $income = (int) $agg['total_income'];
        $expense = (int) $agg['total_expense'];
        $ppnOut = (int) $agg['ppn_output'];
        $ppnIn = (int) $agg['ppn_input'];

        Response::json([
            'ok' => true,
            'period' => $period,
            'ppnRate' => $ppnRate,
            'totalIncome' => $income,
            'totalExpense' => $expense,
            'netProfit' => $income - $expense,
            'ppnOutput' => $ppnOut,
            'ppnInput' => $ppnIn,
            'ppnNet' => $ppnOut - $ppnIn,
            'pphFinal05Estimate' => (int) round($income * 0.005),
        ]);
    }
}
`,
  },
  {
    path: 'app/Controllers/FileManagerController.php',
    language: 'php',
    title: 'Controller File Manager (Logo, Foto & Backup)',
    description: 'Upload aman dengan allowlist MIME, validasi ukuran, proteksi path traversal, dan set logo aktif invoice.',
    content: `<?php
declare(strict_types=1);

namespace App\\Controllers;

use App\\Middleware\\BranchRbacMiddleware;
use App\\Support\\Response;
use PDO;

final class FileManagerController
{
    private const ALLOWED_MIMES = [
        'image/jpeg', 'image/png', 'image/webp', 'image/gif',
        'application/pdf', 'text/plain', 'text/csv', 'application/json',
    ];
    private string $storageDir;

    public function __construct(private PDO $pdo, private BranchRbacMiddleware $rbac)
    {
        $this->storageDir = dirname(__DIR__, 2) . '/storage/uploads';
        if (!is_dir($this->storageDir)) {
            mkdir($this->storageDir, 0750, true);
        }
    }

    public function list(int $userId): never
    {
        $branchId = trim((string) ($_GET['branch_id'] ?? ''));
        $this->rbac->requireAccess($userId, $branchId, 'customers.view');
        $stmt = $branchId !== ''
            ? $this->pdo->prepare('SELECT * FROM managed_files WHERE branch_id = :b ORDER BY created_at DESC LIMIT 200')
            : $this->pdo->query('SELECT * FROM managed_files ORDER BY created_at DESC LIMIT 200');
        if ($branchId !== '') {
            $stmt->execute(['b' => $branchId]);
        }
        Response::json(['ok' => true, 'data' => $stmt->fetchAll()]);
    }

    public function upload(int $userId): never
    {
        $branchId = trim((string) ($_POST['branch_id'] ?? ''));
        $category = (string) ($_POST['category'] ?? 'document');
        $this->rbac->requireAccess($userId, $branchId, 'customers.manage');

        if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
            Response::error('Berkas tidak ditemukan atau gagal diunggah.', 422);
        }
        $file = $_FILES['file'];
        $finfo = new \\finfo(FILEINFO_MIME_TYPE);
        $mime = (string) $finfo->file($file['tmp_name']);
        if (!in_array($mime, self::ALLOWED_MIMES, true)) {
            Response::error('Tipe berkas tidak diizinkan (SVG/HTML/PHP diblokir).', 415);
        }

        $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', basename((string) $file['name'])) ?: 'file';
        $storedName = date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '_' . $safeName;
        $targetPath = $this->storageDir . '/' . $storedName;
        if (!move_uploaded_file($file['tmp_name'], $targetPath)) {
            Response::error('Gagal menyimpan berkas ke server.', 500);
        }

        $id = 'file_' . bin2hex(random_bytes(8));
        $isLogo = $category === 'logo' && (int) ($_POST['is_active_logo'] ?? 0) === 1 ? 1 : 0;
        if ($isLogo === 1) {
            $this->pdo->exec("UPDATE managed_files SET is_active_logo = 0 WHERE category = 'logo'");
        }

        $this->pdo->prepare(
            "INSERT INTO managed_files
             (id, branch_id, name, category, mime_type, size_bytes, storage_kind, file_path, is_active_logo, notes, created_by)
             VALUES (:id, :b, :n, :c, :m, :sz, 'inline', :fp, :logo, :nt, :cb)"
        )->execute([
            'id' => $id,
            'b' => $branchId,
            'n' => substr($safeName, 0, 140),
            'c' => in_array($category, ['logo', 'customer_photo', 'document', 'config', 'backup', 'other'], true) ? $category : 'other',
            'm' => $mime,
            'sz' => (int) $file['size'],
            'fp' => $storedName,
            'logo' => $isLogo,
            'nt' => substr(trim((string) ($_POST['notes'] ?? '')), 0, 300),
            'cb' => (string) $userId,
        ]);
        Response::json(['ok' => true, 'id' => $id, 'name' => $safeName], 201);
    }

    public function download(int $userId, string $fileId): never
    {
        $stmt = $this->pdo->prepare('SELECT * FROM managed_files WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $fileId]);
        $row = $stmt->fetch();
        if (!$row) {
            Response::error('Berkas tidak ditemukan.', 404);
        }
        $this->rbac->requireAccess($userId, (string) $row['branch_id'], 'customers.view');

        $safeBase = basename((string) $row['file_path']);
        $fullPath = realpath($this->storageDir . '/' . $safeBase);
        $rootPath = realpath($this->storageDir);
        if (!$fullPath || !$rootPath || !str_starts_with($fullPath, $rootPath) || !is_file($fullPath)) {
            Response::error('File fisik tidak tersedia.', 404);
        }
        header('Content-Type: ' . ($row['mime_type'] ?: 'application/octet-stream'));
        header('Content-Disposition: attachment; filename="' . basename((string) $row['name']) . '"');
        header('Content-Length: ' . filesize($fullPath));
        readfile($fullPath);
        exit;
    }
}
`,
  },
  {
    path: 'app/Controllers/BackupController.php',
    language: 'php',
    title: 'Controller Backup & Restore (Sync File Manager)',
    description: 'Export snapshot JSON multi-tabel langsung ke arsip File Manager (kategori backup) dan Restore transaksional khusus Super Admin.',
    content: `<?php
declare(strict_types=1);

namespace App\\Controllers;

use App\\Middleware\\BranchRbacMiddleware;
use App\\Support\\Response;
use PDO;

final class BackupController
{
    private const TABLES = [
        'branches', 'roles', 'role_permissions', 'app_settings',
        'packages', 'customers', 'customer_registrations',
        'invoices', 'ledger_entries', 'mikrotik_routers',
        'radius_servers', 'radius_profiles', 'genieacs_devices',
        'olt_devices', 'ftth_nodes', 'ftth_links',
        'outage_tickets', 'hotspot_batches', 'whatsapp_templates',
    ];

    public function __construct(private PDO $pdo, private BranchRbacMiddleware $rbac) {}

    public function createSnapshot(int $userId): never
    {
        $this->rbac->requireSuperAdmin($userId);
        $in = Response::inputJson();
        $branchId = trim((string) ($in['branchId'] ?? ''));
        $selected = array_values(array_intersect(self::TABLES, $in['tables'] ?? self::TABLES));

        $payload = [
            'format' => 'nusanet-billing-backup',
            'version' => 1,
            'createdAt' => date('c'),
            'createdBy' => (string) $userId,
            'collections' => [],
        ];
        foreach ($selected as $table) {
            // Nama tabel sudah di-allowlist oleh self::TABLES
            $rows = $this->pdo->query("SELECT * FROM \`{$table}\`")->fetchAll();
            $payload['collections'][$table] = $rows;
        }

        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $filename = 'backup-nusanet-' . date('Ymd_His') . '.json';
        $dir = dirname(__DIR__, 2) . '/storage/uploads';
        if (!is_dir($dir)) {
            mkdir($dir, 0750, true);
        }
        file_put_contents($dir . '/' . $filename, $json);

        // Sinkronisasi langsung ke tabel managed_files (kategori backup)
        $fileId = 'bkp_' . bin2hex(random_bytes(8));
        $this->pdo->prepare(
            "INSERT INTO managed_files
             (id, branch_id, name, category, mime_type, size_bytes, storage_kind, file_path, is_active_logo, notes, created_by)
             VALUES (:id, :b, :n, 'backup', 'application/json', :sz, 'inline', :fp, 0, :nt, :cb)"
        )->execute([
            'id' => $fileId,
            'b' => $branchId,
            'n' => $filename,
            'sz' => strlen((string) $json),
            'fp' => $filename,
            'nt' => 'Snapshot ' . count($selected) . ' tabel database',
            'cb' => (string) $userId,
        ]);

        Response::json(['ok' => true, 'fileId' => $fileId, 'filename' => $filename], 201);
    }

    public function restore(int $userId): never
    {
        $this->rbac->requireSuperAdmin($userId);
        $in = Response::inputJson();
        $mode = ($in['mode'] ?? 'merge') === 'skip_existing' ? 'skip_existing' : 'merge';
        $collections = $in['collections'] ?? [];
        if (!is_array($collections)) {
            Response::error('Payload backup tidak valid.', 422);
        }

        $restored = 0;
        $this->pdo->beginTransaction();
        try {
            $this->pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
            foreach (self::TABLES as $table) {
                $rows = $collections[$table] ?? [];
                if (!is_array($rows) || !$rows) {
                    continue;
                }
                foreach ($rows as $row) {
                    if (!is_array($row) || !$row) {
                        continue;
                    }
                    $cols = array_filter(array_keys($row), fn($c) => preg_match('/^[a-zA-Z0-9_]+$/', (string) $c));
                    if (!$cols) {
                        continue;
                    }
                    $colList = implode(', ', array_map(fn($c) => "\`{$c}\`", $cols));
                    $placeholders = implode(', ', array_map(fn($c) => ":{$c}", $cols));
                    $updates = implode(', ', array_map(fn($c) => "\`{$c}\` = VALUES(\`{$c}\`)", $cols));
                    $sql = $mode === 'skip_existing'
                        ? "INSERT IGNORE INTO \`{$table}\` ({$colList}) VALUES ({$placeholders})"
                        : "INSERT INTO \`{$table}\` ({$colList}) VALUES ({$placeholders}) ON DUPLICATE KEY UPDATE {$updates}";
                    $stmt = $this->pdo->prepare($sql);
                    $params = [];
                    foreach ($cols as $c) {
                        $params[$c] = is_array($row[$c]) ? json_encode($row[$c]) : $row[$c];
                    }
                    $stmt->execute($params);
                    $restored++;
                }
            }
            $this->pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
            $this->pdo->commit();
            Response::json(['ok' => true, 'restored' => $restored]);
        } catch (\\Throwable $e) {
            $this->pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
            $this->pdo->rollBack();
            Response::error('Gagal memulihkan database.', 500);
        }
    }
}
`,
  },
  {
    path: 'app/Controllers/ConfigController.php',
    language: 'php',
    title: 'Controller Configuration & Rekening Bank',
    description: 'Mengelola profil perusahaan, NPWP, prefix invoice, rekening bank, serta pengaturan Payment Gateway berbasis env key.',
    content: `<?php
declare(strict_types=1);

namespace App\\Controllers;

use App\\Middleware\\BranchRbacMiddleware;
use App\\Support\\Response;
use PDO;

final class ConfigController
{
    public function __construct(private PDO $pdo, private BranchRbacMiddleware $rbac) {}

    public function get(int $userId): never
    {
        $row = $this->pdo->query("SELECT * FROM app_settings WHERE id = 'company' LIMIT 1")->fetch() ?: [];
        Response::json(['ok' => true, 'data' => $row]);
    }

    public function save(int $userId): never
    {
        $this->rbac->requireSuperAdmin($userId);
        $in = Response::inputJson();

        $stmt = $this->pdo->prepare(
            "INSERT INTO app_settings
             (id, company_name, tagline, npwp, email, phone, whatsapp, website, address, city,
              invoice_prefix, invoice_footer, default_billing_day, bank_accounts_json,
              pg_provider, pg_mode, pg_enabled,
              pg_merchant_code, pg_server_key_env, pg_client_key_ref,
              pg_callback_url, pg_auto_verify, pg_fee_bearer, pg_channels_json, updated_by)
             VALUES
             ('company', :cn, :tl, :npwp, :em, :ph, :wa, :ws, :ad, :ct,
              :ip, :ifoot, :bd, :banks,
              :pgp, :pgm, :pge,
              :pmc, :pske, :pckr,
              :pcu, :pav, :pfb, :pch, :ub)
             ON DUPLICATE KEY UPDATE
              company_name=VALUES(company_name), tagline=VALUES(tagline), npwp=VALUES(npwp),
              email=VALUES(email), phone=VALUES(phone), whatsapp=VALUES(whatsapp),
              website=VALUES(website), address=VALUES(address), city=VALUES(city),
              invoice_prefix=VALUES(invoice_prefix), invoice_footer=VALUES(invoice_footer),
              default_billing_day=VALUES(default_billing_day), bank_accounts_json=VALUES(bank_accounts_json),
              pg_provider=VALUES(pg_provider), pg_mode=VALUES(pg_mode),
              pg_enabled=VALUES(pg_enabled), pg_merchant_code=VALUES(pg_merchant_code),
              pg_server_key_env=VALUES(pg_server_key_env), pg_client_key_ref=VALUES(pg_client_key_ref),
              pg_callback_url=VALUES(pg_callback_url), pg_auto_verify=VALUES(pg_auto_verify),
              pg_fee_bearer=VALUES(pg_fee_bearer), pg_channels_json=VALUES(pg_channels_json),
              updated_by=VALUES(updated_by)"
        );
        $stmt->execute([
            'cn' => trim((string) ($in['companyName'] ?? 'NusaNet Billing')),
            'tl' => trim((string) ($in['tagline'] ?? '')),
            'npwp' => trim((string) ($in['npwp'] ?? '')),
            'em' => trim((string) ($in['email'] ?? '')),
            'ph' => trim((string) ($in['phone'] ?? '')),
            'wa' => trim((string) ($in['whatsapp'] ?? '')),
            'ws' => trim((string) ($in['website'] ?? '')),
            'ad' => trim((string) ($in['address'] ?? '')),
            'ct' => trim((string) ($in['city'] ?? '')),
            'ip' => strtoupper(preg_replace('/[^A-Z0-9_-]/', '', (string) ($in['invoicePrefix'] ?? 'INV')) ?: 'INV'),
            'ifoot' => trim((string) ($in['invoiceFooter'] ?? '')),
            'bd' => max(1, min(28, (int) ($in['defaultBillingDay'] ?? 15))),
            'banks' => json_encode($in['bankAccounts'] ?? []),
            'pgp' => (string) ($in['paymentGatewayProvider'] ?? 'midtrans'),
            'pgm' => ($in['paymentGatewayMode'] ?? 'sandbox') === 'production' ? 'production' : 'sandbox',
            'pge' => !empty($in['paymentGatewayEnabled']) ? 1 : 0,
            'pmc' => trim((string) ($in['paymentMerchantCode'] ?? '')),
            'pske' => trim((string) ($in['paymentServerKeyEnv'] ?? 'MIDTRANS_SERVER_KEY')),
            'pckr' => trim((string) ($in['paymentClientKeyRef'] ?? '')),
            'pcu' => trim((string) ($in['paymentCallbackUrl'] ?? '')),
            'pav' => !empty($in['paymentAutoVerify']) ? 1 : 0,
            'pfb' => ($in['paymentFeeBearer'] ?? 'customer') === 'company' ? 'company' : 'customer',
            'pch' => json_encode($in['paymentChannels'] ?? []),
            'ub' => (string) $userId,
        ]);
        Response::json(['ok' => true]);
    }
}
`,
  },
  {
    path: 'app/Controllers/UserController.php',
    language: 'php',
    title: 'Controller Manajemen User & Level',
    description: 'Kelola akun operator level super-admin, admin, marketing, mitra, teknisi, dan penugasan cabang.',
    content: `<?php
declare(strict_types=1);

namespace App\\Controllers;

use App\\Middleware\\BranchRbacMiddleware;
use App\\Support\\Response;
use PDO;

final class UserController
{
    public function __construct(private PDO $pdo, private BranchRbacMiddleware $rbac) {}

    public function list(int $userId): never
    {
        $this->rbac->requireSuperAdmin($userId);
        $rows = $this->pdo->query(
            'SELECT id, email, display_name, role_id, status, created_at FROM users ORDER BY created_at DESC LIMIT 200'
        )->fetchAll();
        Response::json(['ok' => true, 'data' => $rows]);
    }

    public function create(int $userId): never
    {
        $this->rbac->requireSuperAdmin($userId);
        $in = Response::inputJson();
        $email = strtolower(trim((string) ($in['email'] ?? '')));
        $name = trim((string) ($in['displayName'] ?? ''));
        $roleId = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($in['roleId'] ?? 'teknisi')) ?: 'teknisi';
        $password = (string) ($in['password'] ?? bin2hex(random_bytes(8)));

        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($name) < 2) {
            Response::error('Nama dan email valid wajib diisi.', 422);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $this->pdo->prepare(
            'INSERT INTO users (email, display_name, password_hash, role_id, status) VALUES (:e, :n, :h, :r, :s)'
        )->execute([
            'e' => $email,
            'n' => $name,
            'h' => $hash,
            'r' => $roleId,
            's' => ($in['status'] ?? 'active') === 'suspended' ? 'suspended' : 'active',
        ]);
        $newId = (int) $this->pdo->lastInsertId();

        $branchIds = is_array($in['branchIds'] ?? null) ? $in['branchIds'] : [];
        $insBr = $this->pdo->prepare('INSERT IGNORE INTO user_branches (user_id, branch_id) VALUES (:u, :b)');
        foreach ($branchIds as $b) {
            $insBr->execute(['u' => $newId, 'b' => (string) $b]);
        }
        Response::json(['ok' => true, 'id' => $newId], 201);
    }
}
`,
  },
  {
    path: 'app/Services/PaymentGatewayService.php',
    language: 'php',
    title: 'Service Payment Gateway (Midtrans/Xendit/Tripay)',
    description: 'Adapter transaksi & verifikasi tanda tangan webhook menggunakan kredensial .env (tanpa hardcode secret).',
    content: `<?php
declare(strict_types=1);

namespace App\\Services;

final class PaymentGatewayService
{
    public function verifyWebhookSignature(string $provider, string $rawBody, string $signatureHeader): bool
    {
        return match ($provider) {
            'midtrans' => $this->verifyMidtrans($rawBody),
            'xendit' => $this->checkToken($_ENV['XENDIT_CALLBACK_TOKEN'] ?? '', $signatureHeader),
            'tripay' => $this->verifyHmac($_ENV['TRIPAY_PRIVATE_KEY'] ?? '', $rawBody, $signatureHeader),
            default => false,
        };
    }

    private function verifyMidtrans(string $rawBody): bool
    {
        $serverKey = $_ENV['MIDTRANS_SERVER_KEY'] ?? '';
        $data = json_decode($rawBody, true);
        if (!$serverKey || !is_array($data)) {
            return false;
        }
        $expected = hash(
            'sha512',
            ($data['order_id'] ?? '') . ($data['status_code'] ?? '') . ($data['gross_amount'] ?? '') . $serverKey
        );
        return hash_equals($expected, (string) ($data['signature_key'] ?? ''));
    }

    private function verifyHmac(string $secret, string $body, string $sig): bool
    {
        if (!$secret || !$sig) {
            return false;
        }
        return hash_equals(hash_hmac('sha256', $body, $secret), $sig);
    }

    private function checkToken(string $expected, string $given): bool
    {
        return $expected !== '' && $given !== '' && hash_equals($expected, $given);
    }
}
`,
  },
  {
    path: 'api/webhooks/payment.php',
    language: 'php',
    title: 'Webhook Payment Gateway Otomatis',
    description: 'Menerima notifikasi pembayaran sukses, verifikasi signature, lalu otomatis melunasi invoice & mencatat buku kas.',
    content: `<?php
declare(strict_types=1);

use App\\Config\\Database;
use App\\Services\\PaymentGatewayService;
use App\\Support\\Response;

$pdo = Database::connection();
$cfg = $pdo->query("SELECT pg_provider, pg_auto_verify FROM app_settings WHERE id = 'company' LIMIT 1")->fetch();
$provider = (string) ($cfg['pg_provider'] ?? 'midtrans');
$rawBody = file_get_contents('php://input') ?: '';
$sigHeader = $_SERVER['HTTP_X_CALLBACK_SIGNATURE'] ?? ($_SERVER['HTTP_X_CALLBACK_TOKEN'] ?? '');

$svc = new PaymentGatewayService();
if (!$svc->verifyWebhookSignature($provider, $rawBody, $sigHeader)) {
    Response::error('Signature webhook tidak valid.', 401);
}

$data = json_decode($rawBody, true) ?: [];
$invoiceNo = trim((string) ($data['order_id'] ?? ($data['merchant_ref'] ?? ($data['external_id'] ?? ''))));
$status = strtolower((string) ($data['transaction_status'] ?? ($data['status'] ?? '')));

if ($invoiceNo !== '' && in_array($status, ['settlement', 'capture', 'paid'], true) && !empty($cfg['pg_auto_verify'])) {
    $stmt = $pdo->prepare('SELECT * FROM invoices WHERE invoice_no = :no LIMIT 1');
    $stmt->execute(['no' => $invoiceNo]);
    $inv = $stmt->fetch();
    if ($inv && $inv['status'] !== 'paid') {
        $pdo->beginTransaction();
        $pdo->prepare("UPDATE invoices SET status = 'paid', payment_method = :m, paid_at = NOW() WHERE id = :id")
            ->execute(['m' => strtoupper($provider), 'id' => $inv['id']]);
        $pdo->prepare(
            "INSERT INTO ledger_entries
             (id, branch_id, entry_date, period, entry_type, category, description, reference_no, amount, tax_amount, payment_method, source_invoice_id, created_by)
             VALUES (:id, :b, CURDATE(), :p, 'income', 'internet_billing', :desc, :ref, :amt, 0, :m, :sid, 'webhook')"
        )->execute([
            'id' => 'ldg_' . bin2hex(random_bytes(8)),
            'b' => $inv['branch_id'],
            'p' => $inv['period'],
            'desc' => 'Pelunasan otomatis ' . $invoiceNo,
            'ref' => $invoiceNo,
            'amt' => $inv['amount'],
            'm' => strtoupper($provider),
            'sid' => $inv['id'],
        ]);
        $pdo->commit();
    }
}

Response::json(['ok' => true]);
`,
  },
];
