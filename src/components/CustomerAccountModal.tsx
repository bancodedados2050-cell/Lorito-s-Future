import React, { useEffect, useState } from 'react';
import { LogOut, Mail, MessageSquare, ShieldCheck, X } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  createCustomerSupportTicket,
  DEFAULT_FINANCIAL_CONFIG,
  fetchCustomerPaymentsAndOrders,
} from '../services/platformService';
import { CustomerProfile, OrderRecord, PixPaymentRecord, SupportTicketRecord } from '../types/platform';

interface CustomerAccountModalProps {
  open: boolean;
  user: User | null;
  customerProfile: CustomerProfile | null;
  onLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onClose: () => void;
}

export const CustomerAccountModal: React.FC<CustomerAccountModalProps> = ({
  open,
  user,
  customerProfile,
  onLogin,
  onLogout,
  onClose,
}) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [payments, setPayments] = useState<PixPaymentRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    fetchCustomerPaymentsAndOrders(user.uid)
      .then((res) => {
        setOrders(res.orders);
        setPayments(res.payments);
        setTickets(res.tickets);
      })
      .catch(() => {});
  }, [open, user]);

  if (!open) return null;

  const handleSendTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || subject.trim().length < 3 || message.trim().length < 5) return;
    setSending(true);
    setStatusMsg(null);
    try {
      await createCustomerSupportTicket(subject, message);
      setSubject('');
      setMessage('');
      setStatusMsg('Solicitação registrada. Nossa equipe responderá por aqui ou pelo e-mail oficial.');
      const res = await fetchCustomerPaymentsAndOrders(user.uid);
      setTickets(res.tickets);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Erro ao enviar solicitação.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="holo-panel rounded-2xl w-full max-w-2xl p-6 sm:p-8 flex flex-col gap-6 my-auto">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Conta do Piloto & Suporte
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Acompanhe seus pedidos, pagamentos Pix e atendimento oficial.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar conta"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-6 flex flex-col items-start gap-4">
            <p className="text-sm text-slate-300">
              Entre com sua conta Google para sincronizar fases pagas desbloqueadas, consultar pagamentos Pix e abrir chamados de suporte.
            </p>
            <button
              type="button"
              onClick={onLogin}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Entrar com Google
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-white">{customerProfile?.name || user.displayName}</div>
                <div className="text-xs text-slate-400">{user.email}</div>
                <div className="text-xs text-cyan-300 mt-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Fases pagas liberadas: {customerProfile?.unlockedPaidWorlds.length ?? 0}
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            </div>

            {/* Orders & Payments Summary */}
            <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-4 flex flex-col gap-2">
              <div className="text-xs font-semibold text-white">Meus Pedidos e Pagamentos ({orders.length})</div>
              {orders.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhum pedido registrado ainda.</p>
              ) : (
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-800/70 text-xs">
                  {orders.map((o) => {
                    const pix = payments.find((p) => p.orderId === o.id);
                    return (
                      <div key={o.id} className="py-2 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-slate-200 font-medium">{o.itemTitle}</div>
                          <div className="text-[11px] text-slate-400 font-mono-nums">
                            {o.id} · R$ {o.amount.toFixed(2).replace('.', ',')}
                          </div>
                        </div>
                        <span className="text-cyan-300 font-semibold whitespace-nowrap">
                          {pix ? pix.status : o.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Support Ticket Form */}
            <form onSubmit={handleSendTicket} className="rounded-xl bg-slate-900/60 border border-slate-800 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-cyan-300" />
                  Suporte & Reclamações
                </span>
                <span className="text-slate-400 flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" />
                  {DEFAULT_FINANCIAL_CONFIG.supportEmail}
                </span>
              </div>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Assunto (ex: Dúvida sobre comprovante Pix)"
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                required
              />
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                placeholder="Descreva sua solicitação..."
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                required
              />
              <button
                type="submit"
                disabled={sending}
                className="self-start min-h-[40px] px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                {sending ? 'Enviando...' : 'Enviar Solicitação'}
              </button>
              {statusMsg && <p className="text-xs text-cyan-300">{statusMsg}</p>}
            </form>

            {tickets.length > 0 && (
              <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-4 flex flex-col gap-2">
                <div className="text-xs font-semibold text-white">Meus Chamados</div>
                <div className="max-h-32 overflow-y-auto divide-y divide-slate-800 text-xs">
                  {tickets.map((t) => (
                    <div key={t.id} className="py-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-200">{t.subject}</span>
                        <span className="text-cyan-300">{t.status}</span>
                      </div>
                      {t.adminResponse && (
                        <p className="text-emerald-300 mt-1">Resposta Admin: {t.adminResponse}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
