import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { signOut, User } from 'firebase/auth';
import { auth, signInWithGoogleCompat } from '../firebase';
import {
  fetchBootstrapStatus,
  fetchCurrentAdminProfile,
  initializeFirstAdmin,
} from '../services/platformService';
import { AdminBootstrap, AdminUser } from '../types/platform';

interface AdminLoginGateProps {
  user: User | null;
  authReady: boolean;
  onAdminAuthenticated: (admin: AdminUser) => void;
  onExitAdmin: () => void;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({
  user,
  authReady,
  onAdminAuthenticated,
  onExitAdmin,
}) => {
  const [loading, setLoading] = useState(false);
  const [bootstrap, setBootstrap] = useState<AdminBootstrap | null>(null);
  const [checked, setChecked] = useState(false);
  const [deniedReason, setDeniedReason] = useState<string | null>(null);
  const [needsFirstAdminSetup, setNeedsFirstAdminSetup] = useState(false);
  const [adminDisplayName, setAdminDisplayName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setChecked(true);
      setNeedsFirstAdminSetup(false);
      setDeniedReason(null);
      return;
    }

    let active = true;
    const verifyAdmin = async () => {
      setLoading(true);
      setErrorMsg(null);
      setDeniedReason(null);
      try {
        if (!user.emailVerified) {
          if (active) {
            setDeniedReason('Acesso bloqueado: o e-mail da conta precisa estar verificado.');
            setChecked(true);
          }
          return;
        }

        const profile = await fetchCurrentAdminProfile(user.uid);
        if (profile) {
          if (!profile.active) {
            if (active) {
              setDeniedReason('Esta conta administrativa está suspensa ou desativada.');
              setChecked(true);
            }
            return;
          }
          if (active) {
            onAdminAuthenticated(profile);
          }
          return;
        }

        // Not yet in /admins/{uid}: check if first-admin bootstrap is pending for owner
        let bs: AdminBootstrap | null = null;
        try {
          bs = await fetchBootstrapStatus();
        } catch {
          bs = null;
        }
        if (!active) return;
        setBootstrap(bs);

        if (!bs && user.email === 'estelarion8@gmail.com') {
          setNeedsFirstAdminSetup(true);
          setAdminDisplayName(user.displayName || 'Rodrigo Elias de Brito');
        } else {
          setDeniedReason(
            'Acesso não autorizado. Esta rota é restrita a administradores cadastrados e ativos.'
          );
        }
      } catch (err) {
        if (active) {
          setDeniedReason(
            err instanceof Error
              ? 'Acesso negado pelas regras de segurança do servidor.'
              : 'Falha na verificação administrativa.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
          setChecked(true);
        }
      }
    };

    void verifyAdmin();
    return () => {
      active = false;
    };
  }, [authReady, user, onAdminAuthenticated]);

  const handleGoogleAdminLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithGoogleCompat();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao autenticar conta.');
      setLoading(false);
    }
  };

  const handleClaimFirstAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const created = await initializeFirstAdmin(adminDisplayName);
      onAdminAuthenticated(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao concluir cadastro inicial.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#030611] space-grid-bg flex items-center justify-center p-4">
      <div className="holo-panel rounded-2xl w-full max-w-md p-6 sm:p-8 flex flex-col gap-6 border-cyan-500/30">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 border border-cyan-500/30 flex items-center justify-center">
              <Lock className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">Painel Administrativo</h1>
              <p className="text-xs text-slate-400">Lorito&apos;s Future · Acesso Restrito</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitAdmin}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Plataforma
          </button>
        </div>

        {!authReady || !checked || loading ? (
          <div className="py-8 text-center text-sm text-slate-300">
            Verificando credenciais administrativas...
          </div>
        ) : !user ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-slate-300 leading-relaxed">
              Área exclusiva para administradores autorizados. Autentique-se com sua conta Google verificada para acessar o controle geral e financeiro.
            </p>
            <button
              type="button"
              onClick={handleGoogleAdminLogin}
              className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              Entrar como Administrador
            </button>
          </div>
        ) : needsFirstAdminSetup && !bootstrap ? (
          <form onSubmit={handleClaimFirstAdmin} className="flex flex-col gap-4">
            <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/30 p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-cyan-300 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-200 leading-relaxed">
                <strong>Preparação Segura do Primeiro Administrador</strong>
                <p className="text-slate-300 mt-1">
                  Nenhum administrador foi registrado ainda. Confirme seu nome para ativar o controle principal (<code className="text-cyan-300">{user.email}</code>) e gravar os dados bancários oficiais.
                </p>
              </div>
            </div>

            <label className="flex flex-col gap-1.5 text-xs text-slate-300">
              <span>Nome do Administrador Principal</span>
              <input
                type="text"
                value={adminDisplayName}
                onChange={(e) => setAdminDisplayName(e.target.value)}
                minLength={2}
                maxLength={120}
                required
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </label>

            <button
              type="submit"
              className="min-h-[48px] w-full px-5 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              Ativar Primeiro Administrador
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl bg-red-500/10 border border-red-500/35 p-4 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-200 leading-relaxed">
                <strong>Bloqueio de Acesso Não Autorizado</strong>
                <p className="text-slate-300 mt-1">
                  {deniedReason || 'Conta sem permissão administrativa.'}
                </p>
                <p className="text-slate-400 mt-1">Conta atual: {user.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
              >
                Trocar de Conta
              </button>
              <button
                type="button"
                onClick={onExitAdmin}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Sair do Admin
              </button>
            </div>
          </div>
        )}

        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
      </div>
    </div>
  );
};
