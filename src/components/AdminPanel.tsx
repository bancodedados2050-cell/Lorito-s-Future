import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bike,
  Check,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquareWarning,
  Package,
  RefreshCw,
  Shield,
  Store,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { WORLDS } from '../data/gameData';
import { auth } from '../firebase';
import {
  AdminSnapshot,
  confirmPixPaymentAndUnlock,
  DEFAULT_FINANCIAL_CONFIG,
  fetchAdminSnapshot,
  recordFinancialTransaction,
  replySupportTicket,
  ROLE_DEFAULT_PERMISSIONS,
  saveFinancialConfig,
  updateCustomerByAdmin,
  updateOrderByAdmin,
  updatePixPaymentStatusAdmin,
  upsertAdminUser,
  upsertCategory,
  upsertCourier,
  upsertMerchant,
} from '../services/platformService';
import {
  AdminPermission,
  AdminRole,
  AdminUser,
  CategoryRecord,
  CourierRecord,
  CustomerProfile,
  FinancialConfig,
  FinancialTxType,
  MerchantRecord,
  OrderRecord,
  OrderStatus,
  PixPaymentRecord,
  SupportTicketRecord,
} from '../types/platform';

type AdminTab =
  | 'dashboard'
  | 'finance'
  | 'orders'
  | 'customers'
  | 'merchants'
  | 'couriers'
  | 'categories'
  | 'support'
  | 'admins'
  | 'logs';

interface AdminPanelProps {
  admin: AdminUser;
  onExitAdmin: () => void;
}

const BRL = (value: number) =>
  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const AdminPanel: React.FC<AdminPanelProps> = ({ admin, onExitAdmin }) => {
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [data, setData] = useState<AdminSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Forms state
  const [finForm, setFinForm] = useState<FinancialConfig>(DEFAULT_FINANCIAL_CONFIG);
  const [merchantForm, setMerchantForm] = useState<{
    id?: string;
    businessName: string;
    ownerName: string;
    email: string;
    category: string;
    status: MerchantRecord['status'];
    commissionRate: number;
  }>({
    businessName: '',
    ownerName: '',
    email: '',
    category: 'Geral',
    status: 'pending',
    commissionRate: 10,
  });

  const [courierForm, setCourierForm] = useState<{
    id?: string;
    fullName: string;
    email: string;
    phone: string;
    vehicleType: CourierRecord['vehicleType'];
    status: CourierRecord['status'];
  }>({
    fullName: '',
    email: '',
    phone: '',
    vehicleType: 'moto',
    status: 'pending',
  });

  const [catForm, setCatForm] = useState<{ id?: string; name: string; description: string; active: boolean }>({
    name: '',
    description: '',
    active: true,
  });

  const [txForm, setTxForm] = useState<{
    txType: FinancialTxType;
    status: 'pending' | 'confirmed' | 'transferred';
    amount: string;
    referenceId: string;
    recipientLabel: string;
    note: string;
  }>({
    txType: 'merchant_payout',
    status: 'transferred',
    amount: '',
    referenceId: '',
    recipientLabel: '',
    note: '',
  });

  const [adminForm, setAdminForm] = useState<{
    uid: string;
    email: string;
    displayName: string;
    role: AdminRole;
    active: boolean;
    isExisting: boolean;
  }>({
    uid: '',
    email: '',
    displayName: '',
    role: 'admin',
    active: true,
    isExisting: false,
  });

  const [editingCustomer, setEditingCustomer] = useState<CustomerProfile | null>(null);
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [orderFilter, setOrderFilter] = useState<'all' | 'in_progress' | 'completed' | 'cancelled'>('all');
  const [pixNoteMap, setPixNoteMap] = useState<Record<string, string>>({});
  const [ticketReplyMap, setTicketReplyMap] = useState<Record<string, string>>({});

  const hasPerm = useCallback(
    (perm: AdminPermission) =>
      admin.role === 'super_admin' || admin.permissions.includes(perm),
    [admin]
  );

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const snap = await fetchAdminSnapshot();
      setData(snap);
      setFinForm(snap.financialConfig);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar dados administrativos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  // Real computed KPIs from persisted Firestore records (zero fabricated numbers)
  const metrics = useMemo(() => {
    if (!data) {
      return {
        totalCustomers: 0,
        totalMerchants: 0,
        totalCouriers: 0,
        totalOrders: 0,
        ordersInProgress: 0,
        ordersCompleted: 0,
        ordersCancelled: 0,
        revenue: 0,
        commissions: 0,
        available: 0,
        pending: 0,
        transfers: 0,
        refundsTotal: 0,
      };
    }

    const ordersInProgress = data.orders.filter((o) =>
      ['pending_payment', 'in_review', 'paid_verified', 'preparing', 'in_delivery'].includes(o.status)
    ).length;
    const ordersCompleted = data.orders.filter((o) => o.status === 'completed').length;
    const ordersCancelled = data.orders.filter((o) => o.status === 'cancelled').length;

    const confirmedPayments = data.payments.filter((p) => p.status === 'confirmed');
    const pendingPayments = data.payments.filter(
      (p) => p.status === 'awaiting_payment' || p.status === 'pending_validation'
    );

    const revenue = confirmedPayments.reduce((acc, p) => acc + p.amount, 0);
    const pending = pendingPayments.reduce((acc, p) => acc + p.amount, 0);

    const commissions = data.transactions
      .filter((t) => t.txType === 'platform_commission' && t.status !== 'cancelled')
      .reduce((acc, t) => acc + t.amount, 0);

    const transfers = data.transactions
      .filter(
        (t) =>
          ['merchant_payout', 'courier_earning', 'withdrawal'].includes(t.txType) &&
          t.status === 'transferred'
      )
      .reduce((acc, t) => acc + t.amount, 0);

    const refundsTotal = data.transactions
      .filter((t) => ['refund', 'chargeback'].includes(t.txType) && t.status !== 'cancelled')
      .reduce((acc, t) => acc + t.amount, 0);

    const available = Math.max(0, revenue - transfers - refundsTotal);

    return {
      totalCustomers: data.customers.length,
      totalMerchants: data.merchants.length,
      totalCouriers: data.couriers.length,
      totalOrders: data.orders.length,
      ordersInProgress,
      ordersCompleted,
      ordersCancelled,
      revenue,
      commissions,
      available,
      pending,
      transfers,
      refundsTotal,
    };
  }, [data]);

  const notifySuccess = (msg: string) => {
    setActionMsg(msg);
    setErrorMsg(null);
    setTimeout(() => setActionMsg(null), 4000);
  };

  const handleQrFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 320 * 1024) {
      setErrorMsg('A imagem do QR Code deve ter até 320 KB para preservar nitidez e compatibilidade.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFinForm((prev) => ({ ...prev, qrImageDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveFinancial = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveFinancialConfig(
        {
          nubankInstitution: finForm.nubankInstitution,
          nubankBankCode: finForm.nubankBankCode,
          nubankAgency: finForm.nubankAgency,
          nubankAccount: finForm.nubankAccount,
          wiseEnabled: finForm.wiseEnabled,
          wiseLabel: finForm.wiseLabel,
          recipientName: finForm.recipientName,
          officialPixLink: finForm.officialPixLink,
          pixKey: finForm.pixKey,
          pixKeyValidated: finForm.pixKeyValidated,
          qrImageDataUrl: finForm.qrImageDataUrl,
          supportEmail: finForm.supportEmail,
          platformFeePercent: Number(finForm.platformFeePercent) || 0,
        },
        admin.email
      );
      notifySuccess('Configuração financeira, Pix e QR Code salvos.');
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configuração financeira.');
    }
  };

  const handleConfirmPix = async (p: PixPaymentRecord) => {
    try {
      const note = pixNoteMap[p.id] ?? '';
      await confirmPixPaymentAndUnlock(p, admin.email, note, finForm.platformFeePercent);
      notifySuccess(`Pagamento ${p.id} confirmado e fase liberada ao cliente.`);
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao confirmar pagamento.');
    }
  };

  const handlePixRejectOrRefund = async (
    p: PixPaymentRecord,
    status: 'rejected' | 'refunded' | 'chargeback'
  ) => {
    try {
      await updatePixPaymentStatusAdmin(p, status, admin.email, pixNoteMap[p.id] ?? '');
      notifySuccess(`Pagamento ${p.id} atualizado para ${status}.`);
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar pagamento.');
    }
  };

  const handleSaveMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertMerchant(merchantForm, admin.email);
      setMerchantForm({
        businessName: '',
        ownerName: '',
        email: '',
        category: 'Geral',
        status: 'pending',
        commissionRate: 10,
      });
      notifySuccess('Comerciante salvo com sucesso.');
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar comerciante.');
    }
  };

  const handleSaveCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertCourier(courierForm, admin.email);
      setCourierForm({
        fullName: '',
        email: '',
        phone: '',
        vehicleType: 'moto',
        status: 'pending',
      });
      notifySuccess('Entregador salvo com sucesso.');
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar entregador.');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertCategory(catForm, admin.email);
      setCatForm({ name: '', description: '', active: true });
      notifySuccess('Categoria salva.');
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar categoria.');
    }
  };

  const handleRecordTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(txForm.amount);
    if (!Number.isFinite(num) || num <= 0) {
      setErrorMsg('Informe um valor válido maior que zero.');
      return;
    }
    try {
      await recordFinancialTransaction(
        {
          txType: txForm.txType,
          status: txForm.status,
          amount: num,
          referenceId: txForm.referenceId.trim() || 'manual',
          recipientLabel: txForm.recipientLabel.trim() || 'Plataforma',
          note: txForm.note.trim(),
        },
        admin.email
      );
      setTxForm({
        txType: 'merchant_payout',
        status: 'transferred',
        amount: '',
        referenceId: '',
        recipientLabel: '',
        note: '',
      });
      notifySuccess('Movimentação financeira registrada.');
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao registrar lançamento.');
    }
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await upsertAdminUser(
        {
          ...adminForm,
          permissions: ROLE_DEFAULT_PERMISSIONS[adminForm.role],
        },
        admin.email
      );
      setAdminForm({
        uid: '',
        email: '',
        displayName: '',
        role: 'admin',
        active: true,
        isExisting: false,
      });
      notifySuccess('Administrador salvo.');
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar administrador.');
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; perm: AdminPermission }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, perm: 'dashboard_view' },
    { id: 'finance', label: 'Financeiro & Pix', icon: <Wallet className="w-4 h-4" />, perm: 'manage_finance' },
    { id: 'orders', label: 'Pedidos & Entregas', icon: <Package className="w-4 h-4" />, perm: 'manage_orders' },
    { id: 'customers', label: 'Clientes', icon: <Users className="w-4 h-4" />, perm: 'manage_customers' },
    { id: 'merchants', label: 'Comerciantes', icon: <Store className="w-4 h-4" />, perm: 'manage_merchants' },
    { id: 'couriers', label: 'Entregadores', icon: <Bike className="w-4 h-4" />, perm: 'manage_couriers' },
    { id: 'categories', label: 'Categorias', icon: <FolderKanban className="w-4 h-4" />, perm: 'manage_categories' },
    { id: 'support', label: 'Suporte & Cancel.', icon: <MessageSquareWarning className="w-4 h-4" />, perm: 'manage_support' },
    { id: 'admins', label: 'Administradores', icon: <Shield className="w-4 h-4" />, perm: 'manage_admins' },
    { id: 'logs', label: 'Atividades', icon: <Activity className="w-4 h-4" />, perm: 'view_logs' },
  ];

  const visibleNav = navItems.filter((item) => hasPerm(item.perm));

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    if (orderFilter === 'all') return data.orders;
    if (orderFilter === 'in_progress') {
      return data.orders.filter((o) =>
        ['pending_payment', 'in_review', 'paid_verified', 'preparing', 'in_delivery'].includes(o.status)
      );
    }
    return data.orders.filter((o) => o.status === orderFilter);
  }, [data, orderFilter]);

  return (
    <div className="min-h-screen bg-[#030611] text-slate-100 flex flex-col lg:flex-row">
      {/* Left Sidebar (240px on Desktop) */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#050B1A] flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="font-display text-base font-bold text-white">Painel Admin</div>
            <div className="text-[11px] text-cyan-300">{admin.role} · {admin.displayName}</div>
          </div>
          <button
            type="button"
            onClick={onExitAdmin}
            title="Voltar para a plataforma"
            className="min-h-[36px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>

        <nav className="p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
          {visibleNav.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white border border-transparent'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:flex mt-auto p-4 border-t border-slate-800 flex-col gap-2 text-xs">
          <div className="text-slate-400 truncate">{admin.email}</div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Encerrar Sessão
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Breadcrumb Bar */}
        <header className="h-14 border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#040814]">
          <div className="text-xs sm:text-sm text-slate-300">
            Administração <span className="text-slate-600">/</span>{' '}
            <strong className="text-white">
              {visibleNav.find((n) => n.id === tab)?.label ?? 'Dashboard'}
            </strong>
          </div>
          <button
            type="button"
            onClick={loadSnapshot}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-cyan-300 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar Dados
          </button>
        </header>

        <main className="p-4 sm:p-6 flex-1 overflow-y-auto space-y-6">
          {actionMsg && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200">
              {actionMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-4 py-3 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {loading && !data ? (
            <div className="py-12 text-center text-sm text-slate-400">Carregando registros reais...</div>
          ) : (
            <>
              {/* 1. DASHBOARD */}
              {tab === 'dashboard' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display text-xl font-bold text-white">Indicadores da Plataforma</h1>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Todos os valores abaixo são calculados diretamente sobre os registros reais no banco de dados.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'Total de Clientes', value: String(metrics.totalCustomers) },
                      { label: 'Total de Comerciantes', value: String(metrics.totalMerchants) },
                      { label: 'Total de Entregadores', value: String(metrics.totalCouriers) },
                      { label: 'Total de Pedidos', value: String(metrics.totalOrders) },
                      { label: 'Pedidos em Andamento', value: String(metrics.ordersInProgress) },
                      { label: 'Pedidos Concluídos', value: String(metrics.ordersCompleted) },
                      { label: 'Pedidos Cancelados', value: String(metrics.ordersCancelled) },
                      { label: 'Faturamento Confirmado', value: BRL(metrics.revenue), accent: 'text-emerald-300' },
                      { label: 'Comissões da Plataforma', value: BRL(metrics.commissions), accent: 'text-cyan-300' },
                      { label: 'Valores Disponíveis', value: BRL(metrics.available), accent: 'text-white' },
                      { label: 'Valores Pendentes', value: BRL(metrics.pending), accent: 'text-amber-300' },
                      { label: 'Repasses Realizados', value: BRL(metrics.transfers), accent: 'text-blue-300' },
                    ].map((kpi) => (
                      <div key={kpi.label} className="rounded-xl bg-slate-900/75 border border-slate-800 p-4">
                        <div className="text-xs text-slate-400">{kpi.label}</div>
                        <div className={`font-mono-nums text-xl font-bold mt-1 ${kpi.accent ?? 'text-white'}`}>
                          {kpi.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. FINANCE & PIX */}
              {tab === 'finance' && data && (
                <div className="space-y-6">
                  {/* Financial Summary Row */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4">
                      <div className="text-xs text-slate-400">Confirmados</div>
                      <div className="font-mono-nums text-lg font-bold text-emerald-300 mt-1">{BRL(metrics.revenue)}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4">
                      <div className="text-xs text-slate-400">Pendentes de Validação</div>
                      <div className="font-mono-nums text-lg font-bold text-amber-300 mt-1">{BRL(metrics.pending)}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4">
                      <div className="text-xs text-slate-400">Disponíveis</div>
                      <div className="font-mono-nums text-lg font-bold text-cyan-300 mt-1">{BRL(metrics.available)}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4">
                      <div className="text-xs text-slate-400">Transferidos / Reembolsos</div>
                      <div className="font-mono-nums text-lg font-bold text-white mt-1">
                        {BRL(metrics.transfers)} / {BRL(metrics.refundsTotal)}
                      </div>
                    </div>
                  </div>

                  {/* Pix Validation Queue */}
                  <section className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-white">Controle e Validação de Pagamentos Pix</h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Pagamentos nunca são confirmados automaticamente ao abrir o link/QR Code. Confira o comprovante real antes de validar.
                      </p>
                    </div>

                    {data.payments.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhum pagamento Pix registrado ainda.</p>
                    ) : (
                      <div className="space-y-3">
                        {data.payments.map((p) => (
                          <div key={p.id} className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 flex flex-col gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-white">{p.purpose}</div>
                                <div className="text-xs text-slate-400 font-mono-nums">
                                  {p.id} · Cliente: {p.customerEmail} · Valor: <strong className="text-cyan-300">{BRL(p.amount)}</strong>
                                </div>
                              </div>
                              <span className="text-xs font-semibold text-amber-300">{p.status}</span>
                            </div>

                            <div className="text-xs text-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>Pagador informado: <strong>{p.payerName || 'Não enviado'}</strong></div>
                              <div>Ref. Comprovante: <strong className="font-mono-nums">{p.receiptReference || 'Não enviado'}</strong></div>
                            </div>

                            {hasPerm('manage_pix_validation') && (
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                                <input
                                  type="text"
                                  value={pixNoteMap[p.id] ?? ''}
                                  onChange={(e) => setPixNoteMap((prev) => ({ ...prev, [p.id]: e.target.value }))}
                                  placeholder="Observação da conferência bancária"
                                  className="flex-1 min-w-[200px] rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                                />
                                {p.status !== 'confirmed' && (
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmPix(p)}
                                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Validar & Liberar
                                  </button>
                                )}
                                {p.status !== 'rejected' && p.status !== 'confirmed' && (
                                  <button
                                    type="button"
                                    onClick={() => handlePixRejectOrRefund(p, 'rejected')}
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Rejeitar
                                  </button>
                                )}
                                {p.status === 'confirmed' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handlePixRejectOrRefund(p, 'refunded')}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 cursor-pointer"
                                    >
                                      Reembolsar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handlePixRejectOrRefund(p, 'chargeback')}
                                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-red-300 cursor-pointer"
                                    >
                                      Estornar
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Bank Details, Pix Link & QR Image Configuration */}
                  <form onSubmit={handleSaveFinancial} className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-white">Dados Bancários, Pix & QR Code Oficial</h2>
                        <p className="text-xs text-slate-400">
                          Configuração Nubank, Wise Brasil, link oficial de cobrança e imagem do QR Code do proprietário.
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <CreditCard className="w-3.5 h-3.5 text-cyan-300" />
                        Cartão: Integração sob demanda com provedor
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Instituição Nubank</span>
                        <input
                          type="text"
                          value={finForm.nubankInstitution}
                          onChange={(e) => setFinForm({ ...finForm, nubankInstitution: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Banco</span>
                        <input
                          type="text"
                          value={finForm.nubankBankCode}
                          onChange={(e) => setFinForm({ ...finForm, nubankBankCode: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono-nums"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Agência</span>
                        <input
                          type="text"
                          value={finForm.nubankAgency}
                          onChange={(e) => setFinForm({ ...finForm, nubankAgency: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono-nums"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Conta</span>
                        <input
                          type="text"
                          value={finForm.nubankAccount}
                          onChange={(e) => setFinForm({ ...finForm, nubankAccount: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono-nums"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Favorecido</span>
                        <input
                          type="text"
                          value={finForm.recipientName}
                          onChange={(e) => setFinForm({ ...finForm, recipientName: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Wise Brasil</span>
                        <input
                          type="text"
                          value={finForm.wiseLabel}
                          onChange={(e) => setFinForm({ ...finForm, wiseLabel: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">E-mail de Suporte Oficial</span>
                        <input
                          type="email"
                          value={finForm.supportEmail}
                          onChange={(e) => setFinForm({ ...finForm, supportEmail: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Link Oficial Cobrança Pix Nubank</span>
                        <input
                          type="url"
                          value={finForm.officialPixLink}
                          onChange={(e) => setFinForm({ ...finForm, officialPixLink: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-cyan-300"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Taxa da Plataforma (%)</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={finForm.platformFeePercent}
                          onChange={(e) => setFinForm({ ...finForm, platformFeePercent: Number(e.target.value) })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono-nums"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800 items-center text-xs">
                      <div className="space-y-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Chave Pix Completa (para Copiar e Colar)</span>
                          <input
                            type="text"
                            value={finForm.pixKey}
                            onChange={(e) => setFinForm({ ...finForm, pixKey: e.target.value })}
                            placeholder="Cole a chave Pix validada para liberar botão Copiar"
                            className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                          />
                        </label>
                        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={finForm.pixKeyValidated}
                            onChange={(e) => setFinForm({ ...finForm, pixKeyValidated: e.target.checked })}
                          />
                          <span>Chave Pix completa validada para exibição ao cliente</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-4">
                        {finForm.qrImageDataUrl ? (
                          <div className="bg-white p-1.5 rounded-lg shrink-0 relative">
                            <img src={finForm.qrImageDataUrl} alt="QR Code oficial" className="w-20 h-20 object-contain" />
                            <button
                              type="button"
                              onClick={() => setFinForm({ ...finForm, qrImageDataUrl: '' })}
                              className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : null}
                        <label className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer">
                          <Upload className="w-4 h-4 text-cyan-300" />
                          <span>Enviar Imagem do QR Code Pix</span>
                          <input type="file" accept="image/*" onChange={handleQrFileUpload} className="hidden" />
                        </label>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Salvar Dados Financeiros
                    </button>
                  </form>

                  {/* Manual Payouts / Withdrawals / Ledger */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <form onSubmit={handleRecordTx} className="lg:col-span-5 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3 text-xs">
                      <h3 className="font-display text-sm font-bold text-white">Registrar Repasse, Saque ou Estorno</h3>
                      <select
                        value={txForm.txType}
                        onChange={(e) => setTxForm({ ...txForm, txType: e.target.value as FinancialTxType })}
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                      >
                        <option value="merchant_payout">Repasse a Comerciante</option>
                        <option value="courier_earning">Ganho de Entregador</option>
                        <option value="withdrawal">Saque da Plataforma</option>
                        <option value="refund">Reembolso</option>
                        <option value="chargeback">Estorno</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={txForm.amount}
                        onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                        placeholder="Valor (R$)"
                        required
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono-nums"
                      />
                      <input
                        type="text"
                        value={txForm.recipientLabel}
                        onChange={(e) => setTxForm({ ...txForm, recipientLabel: e.target.value })}
                        placeholder="Destinatário (comerciante, entregador ou conta)"
                        required
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                      />
                      <input
                        type="text"
                        value={txForm.note}
                        onChange={(e) => setTxForm({ ...txForm, note: e.target.value })}
                        placeholder="Observação / Comprovante bancário"
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] w-full rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold cursor-pointer"
                      >
                        Registrar Lançamento
                      </button>
                    </form>

                    <div className="lg:col-span-7 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
                      <h3 className="font-display text-sm font-bold text-white">Histórico de Transações ({data.transactions.length})</h3>
                      {data.transactions.length === 0 ? (
                        <p className="text-xs text-slate-400">Nenhuma transação registrada.</p>
                      ) : (
                        <div className="max-h-72 overflow-y-auto overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-800 text-slate-400">
                                <th className="py-2 pr-3">Tipo</th>
                                <th className="py-2 pr-3">Destinatário</th>
                                <th className="py-2 pr-3">Status</th>
                                <th className="py-2 text-right">Valor</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {data.transactions.map((t) => (
                                <tr key={t.id}>
                                  <td className="py-2 pr-3 font-medium text-white">{t.txType}</td>
                                  <td className="py-2 pr-3 text-slate-300">{t.recipientLabel}</td>
                                  <td className="py-2 pr-3 text-cyan-300">{t.status}</td>
                                  <td className="py-2 text-right font-mono-nums font-semibold text-white">{BRL(t.amount)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. ORDERS & DELIVERIES */}
              {tab === 'orders' && data && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="font-display text-xl font-bold text-white">Pedidos & Entregas</h1>
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                      {[
                        { id: 'all', label: 'Todos' },
                        { id: 'in_progress', label: 'Em Andamento' },
                        { id: 'completed', label: 'Concluídos' },
                        { id: 'cancelled', label: 'Cancelados' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setOrderFilter(f.id as typeof orderFilter)}
                          className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                            orderFilter === f.id ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-6 text-xs text-slate-400">
                      Nenhum pedido encontrado para este filtro.
                    </div>
                  ) : (
                    <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="p-3">Pedido</th>
                            <th className="p-3">Cliente</th>
                            <th className="p-3">Item</th>
                            <th className="p-3">Status</th>
                            <th className="p-3">Valor</th>
                            <th className="p-3">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {filteredOrders.map((o) => (
                            <tr key={o.id}>
                              <td className="p-3 font-mono-nums text-slate-300">{o.id}</td>
                              <td className="p-3 text-white">{o.customerEmail}</td>
                              <td className="p-3 text-slate-200">{o.itemTitle}</td>
                              <td className="p-3 text-cyan-300 font-semibold">{o.status}</td>
                              <td className="p-3 font-mono-nums text-white">{BRL(o.amount)}</td>
                              <td className="p-3">
                                <button
                                  type="button"
                                  onClick={() => setEditingOrder(o)}
                                  className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                                >
                                  Gerenciar
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {editingOrder && (
                    <div className="rounded-xl bg-slate-900 border border-cyan-500/35 p-5 space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <strong className="text-white text-sm">Editar Pedido {editingOrder.id}</strong>
                        <button type="button" onClick={() => setEditingOrder(null)} className="text-slate-400 cursor-pointer">Fechar</button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                          value={editingOrder.status}
                          onChange={(e) => setEditingOrder({ ...editingOrder, status: e.target.value as OrderStatus })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        >
                          <option value="pending_payment">pending_payment</option>
                          <option value="in_review">in_review</option>
                          <option value="paid_verified">paid_verified</option>
                          <option value="preparing">preparing</option>
                          <option value="in_delivery">in_delivery</option>
                          <option value="completed">completed</option>
                          <option value="cancelled">cancelled</option>
                        </select>
                        <select
                          value={editingOrder.courierId}
                          onChange={(e) => setEditingOrder({ ...editingOrder, courierId: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        >
                          <option value="">Sem entregador</option>
                          {data.couriers.map((c) => (
                            <option key={c.id} value={c.id}>{c.fullName}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editingOrder.cancellationReason}
                          onChange={(e) => setEditingOrder({ ...editingOrder, cancellationReason: e.target.value })}
                          placeholder="Motivo de cancelamento (se aplicável)"
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateOrderByAdmin(
                            editingOrder.id,
                            {
                              status: editingOrder.status,
                              courierId: editingOrder.courierId,
                              cancellationReason: editingOrder.cancellationReason,
                            },
                            admin.email
                          );
                          setEditingOrder(null);
                          notifySuccess('Pedido atualizado.');
                          await loadSnapshot();
                        }}
                        className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold cursor-pointer"
                      >
                        Salvar Pedido
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 4. CUSTOMERS */}
              {tab === 'customers' && data && (
                <div className="space-y-4">
                  <h1 className="font-display text-xl font-bold text-white">Clientes ({data.customers.length})</h1>
                  {data.customers.length === 0 ? (
                    <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-6 text-xs text-slate-400">
                      Nenhum cliente autenticado ainda.
                    </div>
                  ) : (
                    <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="p-3">Nome</th>
                            <th className="p-3">E-mail</th>
                            <th className="p-3">Fases Pagas</th>
                            <th className="p-3">Status</th>
                            <th className="p-3">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {data.customers.map((c) => (
                            <tr key={c.uid}>
                              <td className="p-3 font-semibold text-white">{c.name}</td>
                              <td className="p-3 text-slate-300">{c.email}</td>
                              <td className="p-3 text-cyan-300">{c.unlockedPaidWorlds.length}</td>
                              <td className="p-3">{c.status}</td>
                              <td className="p-3">
                                <button
                                  type="button"
                                  onClick={() => setEditingCustomer(c)}
                                  className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                                >
                                  Editar
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {editingCustomer && (
                    <div className="rounded-xl bg-slate-900 border border-cyan-500/35 p-5 space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <strong className="text-white text-sm">Editar Cliente: {editingCustomer.email}</strong>
                        <button type="button" onClick={() => setEditingCustomer(null)} className="text-slate-400 cursor-pointer">Fechar</button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={editingCustomer.name}
                          onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        />
                        <input
                          type="text"
                          value={editingCustomer.phone}
                          onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })}
                          placeholder="Telefone"
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        />
                        <select
                          value={editingCustomer.status}
                          onChange={(e) => setEditingCustomer({ ...editingCustomer, status: e.target.value as 'active' | 'blocked' })}
                          className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        >
                          <option value="active">active</option>
                          <option value="blocked">blocked</option>
                        </select>
                      </div>
                      <div className="flex flex-wrap gap-3 pt-1">
                        {WORLDS.filter((w) => w.accessMode === 'paid').map((w) => {
                          const hasWorld = editingCustomer.unlockedPaidWorlds.includes(w.id);
                          return (
                            <label key={w.id} className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={hasWorld}
                                onChange={(e) => {
                                  const next = e.target.checked
                                    ? [...editingCustomer.unlockedPaidWorlds, w.id]
                                    : editingCustomer.unlockedPaidWorlds.filter((id) => id !== w.id);
                                  setEditingCustomer({ ...editingCustomer, unlockedPaidWorlds: next });
                                }}
                              />
                              <span>{w.name}</span>
                            </label>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateCustomerByAdmin(
                            editingCustomer.uid,
                            {
                              name: editingCustomer.name,
                              phone: editingCustomer.phone,
                              status: editingCustomer.status,
                              unlockedPaidWorlds: editingCustomer.unlockedPaidWorlds,
                            },
                            admin.email
                          );
                          setEditingCustomer(null);
                          notifySuccess('Cliente atualizado.');
                          await loadSnapshot();
                        }}
                        className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold cursor-pointer"
                      >
                        Salvar Cliente
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 5. MERCHANTS */}
              {tab === 'merchants' && data && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form onSubmit={handleSaveMerchant} className="lg:col-span-4 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3 text-xs h-fit">
                    <h2 className="font-display text-sm font-bold text-white">
                      {merchantForm.id ? 'Editar Comerciante' : 'Cadastrar Comerciante'}
                    </h2>
                    <input
                      type="text"
                      value={merchantForm.businessName}
                      onChange={(e) => setMerchantForm({ ...merchantForm, businessName: e.target.value })}
                      placeholder="Nome Fantasia / Loja"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={merchantForm.ownerName}
                      onChange={(e) => setMerchantForm({ ...merchantForm, ownerName: e.target.value })}
                      placeholder="Responsável"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <input
                      type="email"
                      value={merchantForm.email}
                      onChange={(e) => setMerchantForm({ ...merchantForm, email: e.target.value })}
                      placeholder="E-mail"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={merchantForm.category}
                      onChange={(e) => setMerchantForm({ ...merchantForm, category: e.target.value })}
                      placeholder="Categoria"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={merchantForm.status}
                        onChange={(e) => setMerchantForm({ ...merchantForm, status: e.target.value as MerchantRecord['status'] })}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                      >
                        <option value="pending">Pendente</option>
                        <option value="approved">Aprovado</option>
                        <option value="blocked">Bloqueado</option>
                      </select>
                      <input
                        type="number"
                        value={merchantForm.commissionRate}
                        onChange={(e) => setMerchantForm({ ...merchantForm, commissionRate: Number(e.target.value) })}
                        placeholder="Comissão %"
                        className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono-nums"
                      />
                    </div>
                    <button type="submit" className="w-full min-h-[40px] rounded-lg bg-cyan-500 text-slate-950 font-bold cursor-pointer">
                      Salvar Comerciante
                    </button>
                  </form>

                  <div className="lg:col-span-8 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
                    <h2 className="font-display text-sm font-bold text-white">Comerciantes Cadastrados ({data.merchants.length})</h2>
                    {data.merchants.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhum comerciante cadastrado.</p>
                    ) : (
                      <div className="divide-y divide-slate-800 text-xs">
                        {data.merchants.map((m) => (
                          <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="font-bold text-white">{m.businessName}</div>
                              <div className="text-slate-400">{m.ownerName} · {m.email} · Comissão {m.commissionRate}%</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-cyan-300 font-semibold">{m.status}</span>
                              <button
                                type="button"
                                onClick={() => setMerchantForm(m)}
                                className="px-2.5 py-1 rounded bg-slate-800 text-white cursor-pointer"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await upsertMerchant({ ...m, status: m.status === 'approved' ? 'blocked' : 'approved' }, admin.email);
                                  await loadSnapshot();
                                }}
                                className="px-2.5 py-1 rounded bg-blue-600/80 text-white cursor-pointer"
                              >
                                {m.status === 'approved' ? 'Bloquear' : 'Aprovar'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 6. COURIERS */}
              {tab === 'couriers' && data && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form onSubmit={handleSaveCourier} className="lg:col-span-4 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3 text-xs h-fit">
                    <h2 className="font-display text-sm font-bold text-white">
                      {courierForm.id ? 'Editar Entregador' : 'Cadastrar Entregador'}
                    </h2>
                    <input
                      type="text"
                      value={courierForm.fullName}
                      onChange={(e) => setCourierForm({ ...courierForm, fullName: e.target.value })}
                      placeholder="Nome completo"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <input
                      type="email"
                      value={courierForm.email}
                      onChange={(e) => setCourierForm({ ...courierForm, email: e.target.value })}
                      placeholder="E-mail"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={courierForm.phone}
                      onChange={(e) => setCourierForm({ ...courierForm, phone: e.target.value })}
                      placeholder="Telefone"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={courierForm.vehicleType}
                        onChange={(e) => setCourierForm({ ...courierForm, vehicleType: e.target.value as CourierRecord['vehicleType'] })}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                      >
                        <option value="moto">Moto</option>
                        <option value="bicicleta">Bicicleta</option>
                        <option value="carro">Carro</option>
                        <option value="utilitario">Utilitário</option>
                      </select>
                      <select
                        value={courierForm.status}
                        onChange={(e) => setCourierForm({ ...courierForm, status: e.target.value as CourierRecord['status'] })}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                      >
                        <option value="pending">Pendente</option>
                        <option value="approved">Aprovado</option>
                        <option value="blocked">Bloqueado</option>
                      </select>
                    </div>
                    <button type="submit" className="w-full min-h-[40px] rounded-lg bg-cyan-500 text-slate-950 font-bold cursor-pointer">
                      Salvar Entregador
                    </button>
                  </form>

                  <div className="lg:col-span-8 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
                    <h2 className="font-display text-sm font-bold text-white">Entregadores ({data.couriers.length})</h2>
                    {data.couriers.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhum entregador cadastrado.</p>
                    ) : (
                      <div className="divide-y divide-slate-800 text-xs">
                        {data.couriers.map((c) => (
                          <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="font-bold text-white">{c.fullName}</div>
                              <div className="text-slate-400">{c.email} · {c.vehicleType} · {c.phone || 'Sem tel.'}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-cyan-300 font-semibold">{c.status}</span>
                              <button
                                type="button"
                                onClick={() => setCourierForm(c)}
                                className="px-2.5 py-1 rounded bg-slate-800 text-white cursor-pointer"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await upsertCourier({ ...c, status: c.status === 'approved' ? 'blocked' : 'approved' }, admin.email);
                                  await loadSnapshot();
                                }}
                                className="px-2.5 py-1 rounded bg-blue-600/80 text-white cursor-pointer"
                              >
                                {c.status === 'approved' ? 'Bloquear' : 'Aprovar'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 7. CATEGORIES */}
              {tab === 'categories' && data && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form onSubmit={handleSaveCategory} className="lg:col-span-4 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3 text-xs h-fit">
                    <h2 className="font-display text-sm font-bold text-white">Gerenciar Categoria</h2>
                    <input
                      type="text"
                      value={catForm.name}
                      onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                      placeholder="Nome da categoria"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={catForm.description}
                      onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                      placeholder="Descrição"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <label className="flex items-center gap-2 text-slate-300">
                      <input
                        type="checkbox"
                        checked={catForm.active}
                        onChange={(e) => setCatForm({ ...catForm, active: e.target.checked })}
                      />
                      <span>Ativa</span>
                    </label>
                    <button type="submit" className="w-full min-h-[40px] rounded-lg bg-cyan-500 text-slate-950 font-bold cursor-pointer">
                      Salvar Categoria
                    </button>
                  </form>

                  <div className="lg:col-span-8 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
                    <h2 className="font-display text-sm font-bold text-white">Categorias ({data.categories.length})</h2>
                    {data.categories.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhuma categoria cadastrada.</p>
                    ) : (
                      <div className="divide-y divide-slate-800 text-xs">
                        {data.categories.map((cat: CategoryRecord) => (
                          <div key={cat.id} className="py-3 flex items-center justify-between gap-3">
                            <div>
                              <div className="font-bold text-white">{cat.name}</div>
                              <div className="text-slate-400">{cat.description}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setCatForm(cat)}
                              className="px-3 py-1 rounded bg-slate-800 text-white cursor-pointer"
                            >
                              Editar
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 8. SUPPORT & CANCELLATIONS */}
              {tab === 'support' && data && (
                <div className="space-y-6">
                  <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-white">
                      Reclamações e Solicitações de Suporte ({data.tickets.length})
                    </h2>
                    {data.tickets.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhum chamado aberto.</p>
                    ) : (
                      <div className="space-y-3">
                        {data.tickets.map((t: SupportTicketRecord) => (
                          <div key={t.id} className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-white">{t.subject}</span>
                              <span className="text-cyan-300">{t.status}</span>
                            </div>
                            <div className="text-slate-400">Cliente: {t.customerEmail}</div>
                            <p className="text-slate-200">{t.message}</p>
                            <div className="flex flex-wrap gap-2 pt-2">
                              <input
                                type="text"
                                value={ticketReplyMap[t.id] ?? t.adminResponse}
                                onChange={(e) => setTicketReplyMap((prev) => ({ ...prev, [t.id]: e.target.value }))}
                                placeholder="Resposta do suporte"
                                className="flex-1 min-w-[200px] rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  await replySupportTicket(t.id, 'resolved', ticketReplyMap[t.id] ?? t.adminResponse, admin.email);
                                  notifySuccess('Chamado respondido e marcado como resolvido.');
                                  await loadSnapshot();
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                Responder & Resolver
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-2">
                    <h2 className="font-display text-base font-bold text-white">
                      Cancelamentos ({data.orders.filter((o) => o.status === 'cancelled').length})
                    </h2>
                    {data.orders.filter((o) => o.status === 'cancelled').length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhum pedido cancelado.</p>
                    ) : (
                      <div className="divide-y divide-slate-800 text-xs">
                        {data.orders
                          .filter((o) => o.status === 'cancelled')
                          .map((o) => (
                            <div key={o.id} className="py-2 flex items-center justify-between">
                              <span>{o.id} · {o.itemTitle} ({o.customerEmail})</span>
                              <span className="text-red-300">{o.cancellationReason || 'Cancelado'}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 9. ADMINS & RBAC */}
              {tab === 'admins' && data && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form onSubmit={handleSaveAdmin} className="lg:col-span-5 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3 text-xs h-fit">
                    <h2 className="font-display text-sm font-bold text-white">Gerenciar Administradores</h2>
                    <input
                      type="text"
                      value={adminForm.uid}
                      onChange={(e) => setAdminForm({ ...adminForm, uid: e.target.value })}
                      placeholder="UID do usuário Firebase"
                      required
                      disabled={adminForm.isExisting}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono-nums"
                    />
                    <input
                      type="email"
                      value={adminForm.email}
                      onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                      placeholder="E-mail Google verificado"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={adminForm.displayName}
                      onChange={(e) => setAdminForm({ ...adminForm, displayName: e.target.value })}
                      placeholder="Nome de exibição"
                      required
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                    <select
                      value={adminForm.role}
                      onChange={(e) => setAdminForm({ ...adminForm, role: e.target.value as AdminRole })}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    >
                      <option value="super_admin">Super Admin</option>
                      <option value="admin">Administrador</option>
                      <option value="financeiro">Financeiro</option>
                      <option value="operacional">Operacional</option>
                      <option value="suporte">Suporte</option>
                    </select>
                    <label className="flex items-center gap-2 text-slate-300">
                      <input
                        type="checkbox"
                        checked={adminForm.active}
                        onChange={(e) => setAdminForm({ ...adminForm, active: e.target.checked })}
                      />
                      <span>Conta administrativa ativa</span>
                    </label>
                    <button type="submit" className="w-full min-h-[40px] rounded-lg bg-cyan-500 text-slate-950 font-bold cursor-pointer">
                      Salvar Administrador
                    </button>
                  </form>

                  <div className="lg:col-span-7 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
                    <h2 className="font-display text-sm font-bold text-white">Administradores Registrados ({data.admins.length})</h2>
                    <div className="divide-y divide-slate-800 text-xs">
                      {data.admins.map((a) => (
                        <div key={a.uid} className="py-3 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-white">{a.displayName}</div>
                            <div className="text-slate-400">{a.email} · Função: {a.role} · {a.active ? 'Ativo' : 'Bloqueado'}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setAdminForm({
                                uid: a.uid,
                                email: a.email,
                                displayName: a.displayName,
                                role: a.role,
                                active: a.active,
                                isExisting: true,
                              })
                            }
                            className="px-3 py-1 rounded bg-slate-800 text-white cursor-pointer"
                          >
                            Editar
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 10. AUDIT LOGS */}
              {tab === 'logs' && data && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3">
                  <h2 className="font-display text-base font-bold text-white">Registro de Atividades Administrativas</h2>
                  {data.logs.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhuma atividade registrada ainda.</p>
                  ) : (
                    <div className="divide-y divide-slate-800 text-xs">
                      {data.logs.map((l) => (
                        <div key={l.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-cyan-300">{l.action}</span>{' '}
                            <span className="text-slate-400">em {l.targetType} ({l.targetId})</span>
                            <div className="text-slate-300 mt-0.5">{l.details}</div>
                          </div>
                          <span className="text-slate-400">{l.adminEmail}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
