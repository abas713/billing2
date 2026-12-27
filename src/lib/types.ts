import type { Timestamp } from 'firebase/firestore';

export type NavSection =
  | 'dashboard'
  | 'registrations'
  | 'customers'
  | 'invoices'
  | 'accounting'
  | 'packages'
  | 'mikrotik'
  | 'radius'
  | 'genieacs'
  | 'olt'
  | 'ftth'
  | 'tickets'
  | 'hotspot'
  | 'whatsapp'
  | 'branches'
  | 'users'
  | 'rbac'
  | 'files'
  | 'backup'
  | 'config'
  | 'phpkit';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  managerName: string;
  status: 'active' | 'inactive';
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  branchScope: 'all' | 'assigned';
  permissions: string[];
  isSystem: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserAccount {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  roleId: string;
  branchIds: string[];
  status: 'active' | 'suspended';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ServicePackage {
  id: string;
  branchId: string;
  name: string;
  serviceType: 'pppoe' | 'hotspot' | 'dedicated';
  downloadMbps: number;
  uploadMbps: number;
  priceIdr: number;
  mikrotikProfile: string;
  validityDays: number;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Customer {
  id: string;
  branchId: string;
  fullName: string;
  phone: string;
  address: string;
  pppoeUser: string;
  serviceType: 'pppoe' | 'static' | 'hotspot';
  packageId: string;
  packageName: string;
  monthlyFee: number;
  status: 'active' | 'isolated' | 'pending' | 'terminated';
  ipAddress: string;
  onuSerial: string;
  oltName: string;
  ponPort: string;
  billingDay: number;
  lat?: number;
  lng?: number;
  photoDataUrl?: string;
  mikrotikRouterId?: string;
  mikrotikProfile?: string;
  mikrotikSyncStatus?: 'synced' | 'pending' | 'error';
  mikrotikLastSync?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Invoice {
  id: string;
  branchId: string;
  customerId: string;
  customerName: string;
  invoiceNo: string;
  period: string;
  amount: number;
  dueDate: string;
  status: 'unpaid' | 'paid' | 'overdue' | 'cancelled';
  paymentMethod: string;
  whatsappSent: boolean;
  paidAt: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MikrotikRouter {
  id: string;
  branchId: string;
  name: string;
  host: string;
  apiPort: number;
  rosVersion: string;
  apiUser: string;
  secretEnvKey: string;
  mode: 'pppoe' | 'hotspot' | 'both';
  status: 'online' | 'offline' | 'warning';
  activePppoe: number;
  activeHotspot: number;
  cpuPercent: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GenieAcsDevice {
  id: string;
  branchId: string;
  serialNumber: string;
  model: string;
  manufacturer: string;
  pppoeUser: string;
  customerName: string;
  firmware: string;
  rxPowerDbm: number;
  txPowerDbm: number;
  temperatureC: number;
  ssid: string;
  status: 'online' | 'offline' | 'los';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OltDevice {
  id: string;
  branchId: string;
  name: string;
  vendor: 'ZTE' | 'Huawei' | 'HSGQ' | 'FiberHome' | 'VSOL';
  model: string;
  mgmtIp: string;
  totalPonPorts: number;
  activeOnus: number;
  offlineOnus: number;
  rxAvgDbm: number;
  status: 'online' | 'warning' | 'offline';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HotspotBatch {
  id: string;
  branchId: string;
  batchCode: string;
  routerName: string;
  profileName: string;
  prefix: string;
  mode: 'user_only' | 'up_equal';
  durationLabel: string;
  priceIdr: number;
  quantity: number;
  usedCount: number;
  seed: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface WhatsAppTemplate {
  id: string;
  branchId: string;
  name: string;
  triggerEvent: 'invoice_created' | 'due_reminder' | 'payment_receipt' | 'isolation_notice' | 'manual';
  gatewayProvider: 'Fonnte' | 'Wablas' | 'Meta Cloud API' | 'Custom Webhook';
  messageBody: string;
  active: boolean;
  updatedAt?: Timestamp;
}

export interface WhatsAppLog {
  id: string;
  branchId: string;
  customerName: string;
  phone: string;
  templateName: string;
  messagePreview: string;
  gatewayProvider: string;
  status: 'queued' | 'sent' | 'failed';
  sentBy: string;
  createdAt?: Timestamp;
}

export type FtthNodeType = 'olt' | 'odc' | 'odp' | 'closure' | 'customer';
export type FtthNodeStatus = 'active' | 'full' | 'maintenance' | 'los';
export type FtthLinkType = 'feeder' | 'distribution' | 'drop';
export type FtthLinkStatus = 'active' | 'cut' | 'planned';

export interface FtthNode {
  id: string;
  branchId: string;
  code: string;
  name: string;
  nodeType: FtthNodeType;
  lat: number;
  lng: number;
  capacityPorts: number;
  usedPorts: number;
  splitter: string;
  rxPowerDbm: number;
  parentCode: string;
  status: FtthNodeStatus;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FtthLink {
  id: string;
  branchId: string;
  name: string;
  linkType: FtthLinkType;
  fromNodeId: string;
  toNodeId: string;
  coreCount: number;
  lengthMeters: number;
  status: FtthLinkStatus;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type TicketCategory = 'los' | 'slow' | 'disconnect' | 'router' | 'billing' | 'other';
export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface OutageTicket {
  id: string;
  branchId: string;
  ticketNo: string;
  customerId: string;
  customerName: string;
  pppoeUser: string;
  phone: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  description: string;
  assignedTo: string;
  resolutionNote: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type RadiusEngine = 'FreeRADIUS' | 'UserManager' | 'Custom RADIUS';
export type RadiusServerStatus = 'online' | 'warning' | 'offline';
export type RadiusSyncStatus = 'synced' | 'pending' | 'error';

export interface RadiusServer {
  id: string;
  branchId: string;
  name: string;
  host: string;
  authPort: number;
  acctPort: number;
  coaPort: number;
  nasIp: string;
  secretEnvKey: string;
  engine: RadiusEngine;
  status: RadiusServerStatus;
  lastSync: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RadiusProfile {
  id: string;
  branchId: string;
  packageId: string;
  groupName: string;
  mikrotikRateLimit: string;
  burstLimit: string;
  addressPool: string;
  framedProtocol: string;
  simultaneousUse: number;
  sessionTimeoutSec: number;
  idleTimeoutSec: number;
  syncStatus: RadiusSyncStatus;
  lastSync: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type RegistrationStatus = 'pending' | 'survey' | 'approved' | 'rejected';
export type RegistrationSource = 'web' | 'whatsapp' | 'sales' | 'walk_in';

export interface CustomerRegistration {
  id: string;
  branchId: string;
  regCode: string;
  fullName: string;
  nik: string;
  phone: string;
  email: string;
  address: string;
  serviceType: 'pppoe' | 'static' | 'hotspot';
  packageId: string;
  packageName: string;
  monthlyFee: number;
  source: RegistrationSource;
  status: RegistrationStatus;
  lat?: number;
  lng?: number;
  photoDataUrl?: string;
  notes: string;
  reviewNote: string;
  reviewedBy: string;
  reviewedAt: string;
  convertedCustomerId: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type FileCategory = 'logo' | 'customer_photo' | 'document' | 'config' | 'backup' | 'other';
export type FileStorageKind = 'inline' | 'link';

export interface ManagedFile {
  id: string;
  branchId: string;
  name: string;
  category: FileCategory;
  mimeType: string;
  sizeBytes: number;
  storageKind: FileStorageKind;
  dataUrl: string;
  externalUrl: string;
  customerId: string;
  customerName: string;
  isActiveLogo: boolean;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type LedgerEntryType = 'income' | 'expense';
export type LedgerCategory =
  | 'internet_billing'
  | 'hotspot_voucher'
  | 'installation_fee'
  | 'upstream_bandwidth'
  | 'equipment'
  | 'salary'
  | 'operational'
  | 'tax_payment'
  | 'other';

export interface LedgerEntry {
  id: string;
  branchId: string;
  entryDate: string;
  period: string;
  entryType: LedgerEntryType;
  category: LedgerCategory;
  description: string;
  referenceNo: string;
  amount: number;
  taxAmount: number;
  paymentMethod: string;
  sourceInvoiceId: string;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BankAccount {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export type PaymentGatewayProvider = 'midtrans' | 'xendit' | 'tripay' | 'duitku' | 'qris_static' | 'manual';

export interface AppConfiguration {
  id: string;
  companyName: string;
  tagline: string;
  npwp: string;
  email: string;
  phone: string;
  whatsapp: string;
  website: string;
  address: string;
  city: string;
  invoicePrefix: string;
  invoiceFooter: string;
  defaultBillingDay: number;
  bankAccounts: BankAccount[];
  paymentGatewayProvider: PaymentGatewayProvider;
  paymentGatewayMode: 'sandbox' | 'production';
  paymentGatewayEnabled: boolean;
  paymentMerchantCode: string;
  paymentServerKeyEnv: string;
  paymentClientKeyRef: string;
  paymentCallbackUrl: string;
  paymentAutoVerify: boolean;
  paymentFeeBearer: 'customer' | 'company';
  paymentChannels: string[];
  updatedBy: string;
  updatedAt?: Timestamp;
}
