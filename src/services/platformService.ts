import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminBootstrap,
  AdminLogRecord,
  AdminPermission,
  AdminRole,
  AdminUser,
  CategoryRecord,
  CourierRecord,
  CustomerProfile,
  FinancialConfig,
  FinancialTransactionRecord,
  MerchantRecord,
  OrderRecord,
  OrderStatus,
  PixPaymentRecord,
  SupportTicketRecord,
} from '../types/platform';

export const DEFAULT_FINANCIAL_CONFIG: FinancialConfig = {
  nubankInstitution: 'Nu Pagamentos S.A.',
  nubankBankCode: '0260',
  nubankAgency: '0001',
  nubankAccount: '46574696-6',
  wiseEnabled: true,
  wiseLabel: 'Wise Brasil (Transferência / Pix)',
  recipientName: 'Rodrigo Elias de Brito',
  officialPixLink: 'https://nubank.com.br/cobrar/rq99k/6b035dd7-f6ec-4807-8ccf-38ed2dab3093',
  pixKey: '',
  pixKeyValidated: false,
  qrImageDataUrl: '',
  supportEmail: '77negocios.online.2050@gmail.com',
  platformFeePercent: 10,
  updatedBy: 'system',
};

export const ROLE_DEFAULT_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  super_admin: [
    'dashboard_view',
    'manage_customers',
    'manage_merchants',
    'manage_couriers',
    'manage_orders',
    'manage_categories',
    'manage_support',
    'manage_finance',
    'manage_pix_validation',
    'manage_admins',
    'view_logs',
  ],
  admin: [
    'dashboard_view',
    'manage_customers',
    'manage_merchants',
    'manage_couriers',
    'manage_orders',
    'manage_categories',
    'manage_support',
    'manage_finance',
    'manage_pix_validation',
    'view_logs',
  ],
  financeiro: ['dashboard_view', 'manage_finance', 'manage_pix_validation', 'manage_orders', 'view_logs'],
  operacional: ['dashboard_view', 'manage_merchants', 'manage_couriers', 'manage_orders', 'manage_categories'],
  suporte: ['dashboard_view', 'manage_customers', 'manage_support', 'manage_orders'],
};

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function getFinancialConfig(): Promise<FinancialConfig> {
  const path = 'platform_config/financial';
  try {
    const snap = await getDoc(doc(db, 'platform_config', 'financial'));
    if (!snap.exists()) return DEFAULT_FINANCIAL_CONFIG;
    return { ...DEFAULT_FINANCIAL_CONFIG, ...(snap.data() as Partial<FinancialConfig>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFinancialConfig(
  config: Omit<FinancialConfig, 'updatedBy' | 'updatedAt'>,
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Usuário não autenticado');
  const path = 'platform_config/financial';
  try {
    await setDoc(doc(db, 'platform_config', 'financial'), {
      ...config,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(uid, adminEmail, 'Atualizar Config Financeira', 'platform_config', 'financial', 'Atualizou dados bancários, link ou QR Code Pix');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchBootstrapStatus(): Promise<AdminBootstrap | null> {
  const path = 'platform_config/admin_bootstrap';
  try {
    const snap = await getDoc(doc(db, 'platform_config', 'admin_bootstrap'));
    return snap.exists() ? (snap.data() as AdminBootstrap) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchCurrentAdminProfile(uid: string): Promise<AdminUser | null> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return null;
    return snap.data() as AdminUser;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function initializeFirstAdmin(displayName: string): Promise<AdminUser> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Sessão administrativa ausente');
  const path = `admins/${user.uid}`;
  try {
    const batch = writeBatch(db);
    const adminPayload: AdminUser = {
      uid: user.uid,
      email: user.email,
      displayName: displayName.trim() || user.displayName || 'Administrador Principal',
      role: 'super_admin',
      permissions: ROLE_DEFAULT_PERMISSIONS.super_admin,
      active: true,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'admins', user.uid), adminPayload);
    batch.set(doc(db, 'platform_config', 'admin_bootstrap'), {
      initialized: true,
      primaryAdminUid: user.uid,
      primaryAdminEmail: user.email,
      initializedAt: serverTimestamp(),
    });
    // Also ensure initial financial config document exists
    batch.set(doc(db, 'platform_config', 'financial'), {
      ...DEFAULT_FINANCIAL_CONFIG,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAdminLog(user.uid, user.email, 'Inicializar Primeiro Admin', 'admins', user.uid, 'Configuração inicial do administrador principal e dados financeiros');
    return adminPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureCustomerProfile(): Promise<CustomerProfile> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Usuário não autenticado');
  const path = `customers/${user.uid}`;
  try {
    const ref = doc(db, 'customers', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as CustomerProfile;
    }
    const profile: CustomerProfile = {
      uid: user.uid,
      name: user.displayName || user.email.split('@')[0] || 'Piloto',
      email: user.email,
      phone: '',
      status: 'active',
      unlockedPaidWorlds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createPaidPhaseCheckout(params: {
  worldId: string;
  worldName: string;
  amount: number;
  pixLinkUsed: string;
  platformFeePercent: number;
}): Promise<{ order: OrderRecord; payment: PixPaymentRecord }> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Faça login para iniciar o pagamento Pix.');
  const orderId = makeId('ord');
  const paymentId = makeId('pix');
  const platformFee = +((params.amount * params.platformFeePercent) / 100).toFixed(2);

  const order: OrderRecord = {
    id: orderId,
    customerUid: user.uid,
    customerName: user.displayName || user.email.split('@')[0],
    customerEmail: user.email,
    orderKind: 'paid_phase',
    targetWorldId: params.worldId,
    itemTitle: `Acesso à Fase: ${params.worldName}`,
    merchantId: '',
    courierId: '',
    amount: params.amount,
    platformFee,
    courierFee: 0,
    paymentMethod: 'pix',
    status: 'pending_payment',
    cancellationReason: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const payment: PixPaymentRecord = {
    id: paymentId,
    orderId,
    customerUid: user.uid,
    customerEmail: user.email,
    targetWorldId: params.worldId,
    purpose: `Desbloqueio de Fase Paga — ${params.worldName}`,
    amount: params.amount,
    paymentMethod: 'pix',
    pixLinkUsed: params.pixLinkUsed,
    payerName: '',
    receiptReference: '',
    status: 'awaiting_payment',
    validatedBy: '',
    validationNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), order);
    batch.set(doc(db, 'pix_payments', paymentId), payment);
    await batch.commit();
    return { order, payment };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'orders/pix_payments');
  }
}

export async function submitPixReceiptProof(
  paymentId: string,
  orderId: string,
  payerName: string,
  receiptReference: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'pix_payments', paymentId), {
      payerName: payerName.trim(),
      receiptReference: receiptReference.trim(),
      status: 'pending_validation',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orders', orderId), {
      status: 'in_review',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pix_payments/${paymentId}`);
  }
}

export async function fetchCustomerPaymentsAndOrders(uid: string): Promise<{
  orders: OrderRecord[];
  payments: PixPaymentRecord[];
  tickets: SupportTicketRecord[];
}> {
  try {
    const [ordSnap, pixSnap, tktSnap] = await Promise.all([
      getDocs(query(collection(db, 'orders'), where('customerUid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'pix_payments'), where('customerUid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'support_tickets'), where('customerUid', '==', uid), limit(50))),
    ]);
    return {
      orders: ordSnap.docs.map((d) => d.data() as OrderRecord),
      payments: pixSnap.docs.map((d) => d.data() as PixPaymentRecord),
      tickets: tktSnap.docs.map((d) => d.data() as SupportTicketRecord),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders/pix_payments');
  }
}

export async function createCustomerSupportTicket(subject: string, message: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Faça login para enviar suporte');
  const id = makeId('tkt');
  try {
    await setDoc(doc(db, 'support_tickets', id), {
      id,
      customerUid: user.uid,
      customerEmail: user.email,
      subject: subject.trim(),
      message: message.trim(),
      status: 'open',
      adminResponse: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `support_tickets/${id}`);
  }
}

// --- ADMIN OPERATIONS ---

export interface AdminSnapshot {
  admins: AdminUser[];
  customers: CustomerProfile[];
  merchants: MerchantRecord[];
  couriers: CourierRecord[];
  categories: CategoryRecord[];
  orders: OrderRecord[];
  payments: PixPaymentRecord[];
  transactions: FinancialTransactionRecord[];
  tickets: SupportTicketRecord[];
  logs: AdminLogRecord[];
  financialConfig: FinancialConfig;
}

export async function fetchAdminSnapshot(): Promise<AdminSnapshot> {
  try {
    const [
      adminsSnap,
      custSnap,
      merchSnap,
      courSnap,
      catSnap,
      ordSnap,
      pixSnap,
      txSnap,
      tktSnap,
      logsSnap,
      finCfg,
    ] = await Promise.all([
      getDocs(query(collection(db, 'admins'), limit(100))),
      getDocs(query(collection(db, 'customers'), limit(100))),
      getDocs(query(collection(db, 'merchants'), limit(100))),
      getDocs(query(collection(db, 'couriers'), limit(100))),
      getDocs(query(collection(db, 'categories'), limit(100))),
      getDocs(query(collection(db, 'orders'), limit(100))),
      getDocs(query(collection(db, 'pix_payments'), limit(100))),
      getDocs(query(collection(db, 'financial_transactions'), limit(100))),
      getDocs(query(collection(db, 'support_tickets'), limit(100))),
      getDocs(query(collection(db, 'admin_logs'), orderBy('createdAt', 'desc'), limit(100))),
      getFinancialConfig(),
    ]);

    return {
      admins: adminsSnap.docs.map((d) => d.data() as AdminUser),
      customers: custSnap.docs.map((d) => d.data() as CustomerProfile),
      merchants: merchSnap.docs.map((d) => d.data() as MerchantRecord),
      couriers: courSnap.docs.map((d) => d.data() as CourierRecord),
      categories: catSnap.docs.map((d) => d.data() as CategoryRecord),
      orders: ordSnap.docs.map((d) => d.data() as OrderRecord),
      payments: pixSnap.docs.map((d) => d.data() as PixPaymentRecord),
      transactions: txSnap.docs.map((d) => d.data() as FinancialTransactionRecord),
      tickets: tktSnap.docs.map((d) => d.data() as SupportTicketRecord),
      logs: logsSnap.docs.map((d) => d.data() as AdminLogRecord),
      financialConfig: finCfg,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_snapshot');
  }
}

export async function writeAdminLog(
  adminUid: string,
  adminEmail: string,
  action: string,
  targetType: string,
  targetId: string,
  details: string
): Promise<void> {
  const id = makeId('log');
  try {
    await setDoc(doc(db, 'admin_logs', id), {
      id,
      adminUid,
      adminEmail,
      action,
      targetType,
      targetId,
      details,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admin_logs/${id}`);
  }
}

export async function confirmPixPaymentAndUnlock(
  payment: PixPaymentRecord,
  adminEmail: string,
  note: string,
  platformFeePercent: number
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'pix_payments', payment.id), {
      status: 'confirmed',
      validatedBy: uid,
      validationNote: note.trim() || 'Comprovante Pix validado pelo administrador',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orders', payment.orderId), {
      status: payment.targetWorldId ? 'completed' : 'paid_verified',
      updatedAt: serverTimestamp(),
    });

    // Unlock paid phase on customer record if applicable
    if (payment.targetWorldId) {
      const custRef = doc(db, 'customers', payment.customerUid);
      const custSnap = await getDoc(custRef);
      if (custSnap.exists()) {
        const cust = custSnap.data() as CustomerProfile;
        const nextWorlds = cust.unlockedPaidWorlds.includes(payment.targetWorldId)
          ? cust.unlockedPaidWorlds
          : [...cust.unlockedPaidWorlds, payment.targetWorldId];
        batch.update(custRef, {
          unlockedPaidWorlds: nextWorlds,
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Record financial ledger entry
    const txInId = makeId('tx');
    const fee = +((payment.amount * platformFeePercent) / 100).toFixed(2);
    batch.set(doc(db, 'financial_transactions', txInId), {
      id: txInId,
      txType: 'payment_in',
      status: 'confirmed',
      amount: payment.amount,
      referenceId: payment.id,
      recipientLabel: payment.customerEmail,
      note: `Recebimento Pix validado: ${payment.purpose}`,
      recordedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (fee > 0) {
      const txFeeId = makeId('tx');
      batch.set(doc(db, 'financial_transactions', txFeeId), {
        id: txFeeId,
        txType: 'platform_commission',
        status: 'confirmed',
        amount: fee,
        referenceId: payment.id,
        recipientLabel: 'Comissão Plataforma',
        note: `Taxa de ${platformFeePercent}% sobre pedido ${payment.orderId}`,
        recordedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAdminLog(uid, adminEmail, 'Confirmar Pagamento Pix', 'pix_payments', payment.id, `Confirmou R$ ${payment.amount.toFixed(2)} (${payment.purpose})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pix_payments/${payment.id}`);
  }
}

export async function updatePixPaymentStatusAdmin(
  payment: PixPaymentRecord,
  newStatus: 'rejected' | 'refunded' | 'chargeback',
  adminEmail: string,
  note: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'pix_payments', payment.id), {
      status: newStatus,
      validatedBy: uid,
      validationNote: note.trim() || `Status alterado para ${newStatus}`,
      updatedAt: serverTimestamp(),
    });
    if (newStatus === 'rejected' || newStatus === 'refunded' || newStatus === 'chargeback') {
      batch.update(doc(db, 'orders', payment.orderId), {
        status: 'cancelled',
        cancellationReason: note.trim() || newStatus,
        updatedAt: serverTimestamp(),
      });
    }
    if (newStatus === 'refunded' || newStatus === 'chargeback') {
      const txId = makeId('tx');
      batch.set(doc(db, 'financial_transactions', txId), {
        id: txId,
        txType: newStatus === 'refunded' ? 'refund' : 'chargeback',
        status: 'confirmed',
        amount: payment.amount,
        referenceId: payment.id,
        recipientLabel: payment.customerEmail,
        note: `${newStatus.toUpperCase()}: ${note.trim() || payment.purpose}`,
        recordedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAdminLog(uid, adminEmail, `Pagamento ${newStatus}`, 'pix_payments', payment.id, note || newStatus);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pix_payments/${payment.id}`);
  }
}

export async function upsertMerchant(
  data: Omit<MerchantRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'> & { id?: string; createdBy?: string; createdAt?: unknown },
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  const id = data.id || makeId('mrc');
  try {
    if (data.id) {
      await updateDoc(doc(db, 'merchants', id), {
        businessName: data.businessName,
        ownerName: data.ownerName,
        email: data.email,
        category: data.category,
        status: data.status,
        commissionRate: data.commissionRate,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog(uid, adminEmail, 'Atualizar Comerciante', 'merchants', id, `${data.businessName} (${data.status})`);
    } else {
      await setDoc(doc(db, 'merchants', id), {
        id,
        businessName: data.businessName,
        ownerName: data.ownerName,
        email: data.email,
        category: data.category,
        status: data.status,
        commissionRate: data.commissionRate,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog(uid, adminEmail, 'Cadastrar Comerciante', 'merchants', id, data.businessName);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `merchants/${id}`);
  }
}

export async function upsertCourier(
  data: Omit<CourierRecord, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'> & { id?: string },
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  const id = data.id || makeId('cur');
  try {
    if (data.id) {
      await updateDoc(doc(db, 'couriers', id), {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        vehicleType: data.vehicleType,
        status: data.status,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog(uid, adminEmail, 'Atualizar Entregador', 'couriers', id, `${data.fullName} (${data.status})`);
    } else {
      await setDoc(doc(db, 'couriers', id), {
        id,
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        vehicleType: data.vehicleType,
        status: data.status,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog(uid, adminEmail, 'Cadastrar Entregador', 'couriers', id, data.fullName);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `couriers/${id}`);
  }
}

export async function upsertCategory(
  data: { id?: string; name: string; description: string; active: boolean },
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  const id = data.id || makeId('cat');
  try {
    if (data.id) {
      await updateDoc(doc(db, 'categories', id), {
        name: data.name,
        description: data.description,
        active: data.active,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog(uid, adminEmail, 'Editar Categoria', 'categories', id, data.name);
    } else {
      await setDoc(doc(db, 'categories', id), {
        id,
        name: data.name,
        description: data.description,
        active: data.active,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog(uid, adminEmail, 'Criar Categoria', 'categories', id, data.name);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
  }
}

export async function updateCustomerByAdmin(
  customerUid: string,
  updates: { name: string; phone: string; status: 'active' | 'blocked'; unlockedPaidWorlds: string[] },
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  try {
    await updateDoc(doc(db, 'customers', customerUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(uid, adminEmail, 'Gerenciar Cliente', 'customers', customerUid, `Status: ${updates.status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `customers/${customerUid}`);
  }
}

export async function updateOrderByAdmin(
  orderId: string,
  updates: { status: OrderStatus; courierId: string; cancellationReason: string },
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(uid, adminEmail, 'Atualizar Pedido', 'orders', orderId, `Status: ${updates.status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function recordFinancialTransaction(
  data: Omit<FinancialTransactionRecord, 'id' | 'recordedBy' | 'createdAt' | 'updatedAt'>,
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  const id = makeId('tx');
  try {
    await setDoc(doc(db, 'financial_transactions', id), {
      id,
      ...data,
      recordedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(uid, adminEmail, 'Lançamento Financeiro', 'financial_transactions', id, `${data.txType} R$ ${data.amount.toFixed(2)}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `financial_transactions/${id}`);
  }
}

export async function replySupportTicket(
  ticketId: string,
  status: SupportTicketRecord['status'],
  adminResponse: string,
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      status,
      adminResponse,
      updatedAt: serverTimestamp(),
    });
    await writeAdminLog(uid, adminEmail, 'Responder Suporte', 'support_tickets', ticketId, `Status: ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
}

export async function upsertAdminUser(
  data: { uid: string; email: string; displayName: string; role: AdminRole; permissions: AdminPermission[]; active: boolean; isExisting: boolean },
  adminEmail: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin não autenticado');
  try {
    if (data.isExisting) {
      await updateDoc(doc(db, 'admins', data.uid), {
        displayName: data.displayName,
        email: data.email,
        role: data.role,
        permissions: data.permissions,
        active: data.active,
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog(uid, adminEmail, 'Editar Administrador', 'admins', data.uid, `${data.email} (${data.role})`);
    } else {
      await setDoc(doc(db, 'admins', data.uid), {
        uid: data.uid,
        email: data.email,
        displayName: data.displayName,
        role: data.role,
        permissions: data.permissions,
        active: data.active,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await writeAdminLog(uid, adminEmail, 'Cadastrar Administrador', 'admins', data.uid, `${data.email} (${data.role})`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${data.uid}`);
  }
}
