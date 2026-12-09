import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { User } from 'firebase/auth';
import { WorldConfig } from '../types/game';
import { FinancialConfig, PixPaymentRecord } from '../types/platform';
import {
  createPaidPhaseCheckout,
  DEFAULT_FINANCIAL_CONFIG,
  fetchCustomerPaymentsAndOrders,
  getFinancialConfig,
  submitPixReceiptProof,
} from '../services/platformService';

interface PixCheckoutModalProps {
  open: boolean;
  world: WorldConfig | null;
  user: User | null;
  onRequireLogin: () => Promise<void>;
  onRefreshCustomer: () => Promise<void>;
  onClose: () => void;
}

const STATUS_LABELS: Record<PixPaymentRecord['status'], { label: string; colorClass: string }> = {
  awaiting_payment: { label: 'Aguardando Pagamento', colorClass: 'text-amber-300' },
  pending_validation: { label: 'Aguardando Validação do Comprovante', colorClass: 'text-cyan-300' },
  confirmed: { label: 'Pagamento Confirmado', colorClass: 'text-emerald-300' },
  rejected: { label: 'Comprovante Rejeitado', colorClass: 'text-red-400' },
  refunded: { label: 'Reembolsado', colorClass: 'text-slate-300' },
  chargeback: { label: 'Estornado', colorClass: 'text-red-400' },
};

export const PixCheckoutModal: React.FC<PixCheckoutModalProps> = ({
  open,
  world,
  user,
  onRequireLogin,
  onRefreshCustomer,
  onClose,
}) => {
  const [finConfig, setFinConfig] = useState<FinancialConfig>(DEFAULT_FINANCIAL_CONFIG);
  const [generatedQrUrl, setGeneratedQrUrl] = useState<string>('');
  const [payments, setPayments] = useState<PixPaymentRecord[]>([]);
  const [activePayment, setActivePayment] = useState<PixPaymentRecord | null>(null);
  const [payerName, setPayerName] = useState('');
  const [receiptRef, setReceiptRef] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;

    const loadData = async () => {
      try {
        const cfg = await getFinancialConfig();
        if (!active) return;
        setFinConfig(cfg);

        // Generate scannable QR code from official Nubank link if no custom QR image uploaded
        if (!cfg.qrImageDataUrl) {
          const qrSource = cfg.pixKeyValidated && cfg.pixKey ? cfg.pixKey : cfg.officialPixLink;
          const dataUrl = await QRCode.toDataURL(qrSource, {
            width: 320,
            margin: 2,
            errorCorrectionLevel: 'H',
            color: { dark: '#040814', light: '#FFFFFF' },
          });
          if (active) setGeneratedQrUrl(dataUrl);
        }

        if (user) {
          const { payments: list } = await fetchCustomerPaymentsAndOrders(user.uid);
          if (!active) return;
          setPayments(list);
          if (world) {
            const existing = list.find(
              (p) =>
                p.targetWorldId === world.id &&
                (p.status === 'awaiting_payment' || p.status === 'pending_validation')
            );
            setActivePayment(existing ?? null);
          }
        }
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar dados Pix.');
      }
    };

    void loadData();
    return () => {
      active = false;
    };
  }, [open, user, world]);

  if (!open || !world) return null;

  const displayQrSrc = finConfig.qrImageDataUrl || generatedQrUrl;

  const handleStartPixPayment = async () => {
    setErrorMsg(null);
    setFeedback(null);
    if (!user) {
      await onRequireLogin();
      return;
    }
    setLoading(true);
    try {
      const { payment } = await createPaidPhaseCheckout({
        worldId: world.id,
        worldName: world.name,
        amount: world.priceBrl,
        pixLinkUsed: finConfig.officialPixLink,
        platformFeePercent: finConfig.platformFeePercent,
      });
      setActivePayment(payment);
      setPayments((prev) => [payment, ...prev]);
      setFeedback('Cobrança Pix gerada. Realize o pagamento no banco e informe o comprovante abaixo para validação.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível iniciar a cobrança.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayment) return;
    if (payerName.trim().length < 2 || receiptRef.trim().length < 4) {
      setErrorMsg('Informe o nome completo do pagador e o código/ID da transação do comprovante.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      await submitPixReceiptProof(
        activePayment.id,
        activePayment.orderId,
        payerName,
        receiptRef
      );
      const updated: PixPaymentRecord = {
        ...activePayment,
        payerName: payerName.trim(),
        receiptReference: receiptRef.trim(),
        status: 'pending_validation',
      };
      setActivePayment(updated);
      setPayments((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setPayerName('');
      setReceiptRef('');
      setFeedback('Comprovante enviado para análise administrativa. A liberação ocorre após conferência real.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar comprovante.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { payments: list } = await fetchCustomerPaymentsAndOrders(user.uid);
      setPayments(list);
      const match = list.find((p) => p.id === activePayment?.id) ?? list.find((p) => p.targetWorldId === world.id) ?? null;
      setActivePayment(match);
      await onRefreshCustomer();
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPixKey = () => {
    if (!finConfig.pixKeyValidated || !finConfig.pixKey) return;
    navigator.clipboard?.writeText(finConfig.pixKey).then(() => {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="holo-panel rounded-2xl w-full max-w-3xl p-6 sm:p-8 flex flex-col gap-6 my-auto">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="text-xs text-cyan-300 font-medium">
              Fase {world.phaseOrder} · Acesso Pago via Pix
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-1">
              Desbloquear {world.name}
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Valor fixo oficial: <strong className="font-mono-nums text-white">R$ {world.priceBrl.toFixed(2).replace('.', ',')}</strong> · Favorecido: {finConfig.recipientName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pagamento Pix"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          <div className="rounded-xl bg-slate-900/75 border border-cyan-500/30 p-6 flex flex-col items-start gap-4">
            <div className="flex items-center gap-2.5 text-white font-semibold">
              <Lock className="w-5 h-5 text-cyan-300" />
              Identifique-se para registrar e acompanhar seu pagamento Pix
            </div>
            <p className="text-sm text-slate-300">
              Para que o desbloqueio da fase fique vinculado à sua conta após a validação do comprovante, faça login com Google.
            </p>
            <button
              type="button"
              onClick={onRequireLogin}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Entrar com Google
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Left: QR Code + Official Nubank Link + Pix Key */}
            <div className="md:col-span-5 flex flex-col gap-4 rounded-xl bg-slate-900/70 border border-slate-800 p-5 items-center text-center">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <QrCode className="w-4 h-4" />
                QR Code Oficial Pix
              </div>

              {displayQrSrc ? (
                <div className="bg-white p-3 rounded-xl shadow-md">
                  <img
                    src={displayQrSrc}
                    alt="QR Code Pix oficial para pagamento"
                    className="w-48 h-48 object-contain"
                  />
                </div>
              ) : (
                <div className="w-48 h-48 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-xs text-slate-400 p-4">
                  Carregando QR Code...
                </div>
              )}

              <div className="text-xs text-slate-300 leading-relaxed">
                <strong>{finConfig.nubankInstitution}</strong> · Banco {finConfig.nubankBankCode} · Ag {finConfig.nubankAgency} · Conta {finConfig.nubankAccount}
              </div>

              {/* Official Payment Link */}
              <a
                href={finConfig.officialPixLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Abrir Link Oficial Nubank
              </a>

              {/* Copy Pix Key only if validated in Admin */}
              {finConfig.pixKeyValidated && finConfig.pixKey ? (
                <button
                  type="button"
                  onClick={handleCopyPixKey}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-cyan-200 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey ? 'Chave Pix Copiada' : 'Copiar Chave Pix'}
                </button>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Utilize o QR Code ou o Link Oficial Nubank acima para transferir exatamente R$ {world.priceBrl.toFixed(2).replace('.', ',')}.
                </p>
              )}
            </div>

            {/* Right: Payment Steps, Receipt Proof Submission & Status */}
            <div className="md:col-span-7 flex flex-col gap-4">
              <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 flex flex-col gap-2">
                <h3 className="text-sm font-bold text-white">Como concluir o pagamento</h3>
                <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside">
                  <li>Clique em <strong>PAGAR COM PIX</strong> para gerar o protocolo do pedido.</li>
                  <li>Escaneie o QR Code ou abra o link oficial do Nubank (favorecido: {finConfig.recipientName}).</li>
                  <li>Após transferir, envie o nome do pagador e o código/ID do comprovante para validação.</li>
                  <li>A liberação da fase ocorre após confirmação real do recebimento no painel administrativo.</li>
                </ol>
              </div>

              {!activePayment ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleStartPixPayment}
                  className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Gerando protocolo...' : `PAGAR COM PIX — R$ ${world.priceBrl.toFixed(2).replace('.', ',')}`}
                </button>
              ) : (
                <div className="rounded-xl bg-slate-900/80 border border-cyan-500/30 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="text-slate-400">Protocolo: </span>
                      <span className="font-mono-nums text-white">{activePayment.id}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRefreshStatus}
                      className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      Atualizar Status
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {activePayment.status === 'confirmed' ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Clock className="w-4 h-4 text-cyan-300" />
                    )}
                    <span className={STATUS_LABELS[activePayment.status].colorClass}>
                      {STATUS_LABELS[activePayment.status].label}
                    </span>
                  </div>

                  {(activePayment.status === 'awaiting_payment' || activePayment.status === 'pending_validation') && (
                    <form onSubmit={handleSubmitReceipt} className="flex flex-col gap-2.5 pt-2 border-t border-slate-800">
                      <input
                        type="text"
                        value={payerName}
                        onChange={(e) => setPayerName(e.target.value)}
                        placeholder="Nome completo do pagador no banco"
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                        required
                      />
                      <input
                        type="text"
                        value={receiptRef}
                        onChange={(e) => setReceiptRef(e.target.value)}
                        placeholder="ID da transação Pix (E2E) ou referência do comprovante"
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                        required
                      />
                      <button
                        type="submit"
                        disabled={loading}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        {activePayment.status === 'pending_validation'
                          ? 'Atualizar Dados do Comprovante'
                          : 'Enviar Comprovante para Validação'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {feedback && <p className="text-xs text-cyan-300">{feedback}</p>}
              {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

              {/* Customer Payment History */}
              <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Histórico de Pagamentos</span>
                  <span className="text-slate-400">{payments.length} registros</span>
                </div>
                {payments.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhum pagamento registrado nesta conta.</p>
                ) : (
                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-800/80 text-xs">
                    {payments.map((p) => (
                      <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-slate-200 font-medium">{p.purpose}</div>
                          <div className="text-[11px] text-slate-400 font-mono-nums">
                            {p.id} · R$ {p.amount.toFixed(2).replace('.', ',')}
                          </div>
                        </div>
                        <span className={`font-semibold whitespace-nowrap ${STATUS_LABELS[p.status].colorClass}`}>
                          {STATUS_LABELS[p.status].label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Mail className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>Suporte oficial: {finConfig.supportEmail}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
