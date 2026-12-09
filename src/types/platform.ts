export type AdminRole = 'super_admin' | 'admin' | 'financeiro' | 'operacional' | 'suporte';

export type AdminPermission =
  | 'dashboard_view'
  | 'manage_customers'
  | 'manage_merchants'
  | 'manage_couriers'
  | 'manage_orders'
  | 'manage_categories'
  | 'manage_support'
  | 'manage_finance'
  | 'manage_pix_validation'
  | 'manage_admins'
  | 'view_logs';

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermission[];
  active: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminBootstrap {
  initialized: boolean;
  primaryAdminUid: string;
  primaryAdminEmail: string;
  initializedAt?: unknown;
}

export interface FinancialConfig {
  nubankInstitution: string;
  nubankBankCode: string;
  nubankAgency: string;
  nubankAccount: string;
  wiseEnabled: boolean;
  wiseLabel: string;
  recipientName: string;
  officialPixLink: string;
  pixKey: string;
  pixKeyValidated: boolean;
  qrImageDataUrl: string;
  supportEmail: string;
  platformFeePercent: number;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface CustomerProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  status: 'active' | 'blocked';
  unlockedPaidWorlds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MerchantRecord {
  id: string;
  businessName: string;
  ownerName: string;
  email: string;
  category: string;
  status: 'pending' | 'approved' | 'blocked';
  commissionRate: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CourierRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  vehicleType: 'moto' | 'bicicleta' | 'carro' | 'utilitario';
  status: 'pending' | 'approved' | 'blocked';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryRecord {
  id: string;
  name: string;
  description: string;
  active: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OrderStatus =
  | 'pending_payment'
  | 'in_review'
  | 'paid_verified'
  | 'preparing'
  | 'in_delivery'
  | 'completed'
  | 'cancelled';

export interface OrderRecord {
  id: string;
  customerUid: string;
  customerName: string;
  customerEmail: string;
  orderKind: 'paid_phase' | 'marketplace_order';
  targetWorldId: string;
  itemTitle: string;
  merchantId: string;
  courierId: string;
  amount: number;
  platformFee: number;
  courierFee: number;
  paymentMethod: 'pix' | 'card';
  status: OrderStatus;
  cancellationReason: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PixPaymentStatus =
  | 'awaiting_payment'
  | 'pending_validation'
  | 'confirmed'
  | 'rejected'
  | 'refunded'
  | 'chargeback';

export interface PixPaymentRecord {
  id: string;
  orderId: string;
  customerUid: string;
  customerEmail: string;
  targetWorldId: string;
  purpose: string;
  amount: number;
  paymentMethod: 'pix' | 'card';
  pixLinkUsed: string;
  payerName: string;
  receiptReference: string;
  status: PixPaymentStatus;
  validatedBy: string;
  validationNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FinancialTxType =
  | 'payment_in'
  | 'platform_commission'
  | 'merchant_payout'
  | 'courier_earning'
  | 'withdrawal'
  | 'refund'
  | 'chargeback';

export interface FinancialTransactionRecord {
  id: string;
  txType: FinancialTxType;
  status: 'pending' | 'confirmed' | 'transferred' | 'cancelled';
  amount: number;
  referenceId: string;
  recipientLabel: string;
  note: string;
  recordedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicketRecord {
  id: string;
  customerUid: string;
  customerEmail: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminResponse: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminLogRecord {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt?: unknown;
}
