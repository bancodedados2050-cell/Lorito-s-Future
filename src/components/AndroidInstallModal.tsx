import React, { useState } from 'react';
import { Check, Download, Smartphone, Terminal, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AndroidInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export const AndroidInstallModal: React.FC<AndroidInstallModalProps> = ({ open, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const capacitorCommands = `npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Loritos Future" "com.loritos.future" --web-dir=dist
npx cap add android
npx cap sync android
npx cap open android`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(capacitorCommands).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDownloadConfig = () => {
    const config = {
      appId: 'com.loritos.future',
      appName: "Lorito's Future",
      webDir: 'dist',
      server: {
        androidScheme: 'https',
        cleartext: true,
      },
      android: {
        allowMixedContent: true,
        captureInput: true,
        webContentsDebuggingEnabled: false,
      },
    };
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'capacitor.config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="holo-panel rounded-2xl w-full max-w-2xl p-6 sm:p-8 flex flex-col gap-6 my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Instalar no Android & Exportar APK
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Jogue em tela cheia horizontal no celular via PWA ou gere o pacote APK compatível com Android antigos e novos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Option 1: Direct Android / Desktop PWA Install */}
        <div className="rounded-xl bg-slate-900/75 border border-cyan-500/25 p-5 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-cyan-300 shrink-0" />
            <h3 className="font-display text-base font-bold text-white">
              1. Instalação Direta (PWA Offline em Tela Cheia)
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            O aplicativo possui manifesto PWA, ícones Android e suporte a cache offline. Abra sempre pela URL pública publicada (não pelo link de desenvolvimento ou navegador interno de WhatsApp/Instagram).
          </p>

          {isInstalled ? (
            <div className="text-sm font-medium text-emerald-300">
              Aplicativo já instalado e em execução no modo standalone.
            </div>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="self-start min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Instalar Agora no Dispositivo
            </button>
          ) : isIOS ? (
            <p className="text-xs text-cyan-200 leading-relaxed">
              No Safari (iPhone/iPad): toque em Compartilhar e selecione &ldquo;Adicionar à Tela de Início&rdquo;.
            </p>
          ) : (
            <p className="text-xs text-slate-400 leading-relaxed">
              No Android Chrome, abra o menu do navegador (⋮) e toque em &ldquo;Instalar aplicativo&rdquo; para adicionar à tela inicial com suporte offline.
            </p>
          )}
        </div>

        {/* Option 2: Build Android APK via Capacitor / PWABuilder */}
        <div className="rounded-xl bg-slate-900/75 border border-slate-700/80 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <Terminal className="w-5 h-5 text-blue-400 shrink-0" />
              <h3 className="font-display text-base font-bold text-white">
                2. Gerar Arquivo APK Nativo (Capacitor / Android Studio)
              </h3>
            </div>
            <button
              type="button"
              onClick={handleDownloadConfig}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-200 flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar capacitor.config.json
            </button>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            O build já está configurado com caminhos relativos e compatibilidade ES2018/Chrome 64 para Android 7+ e WebViews. Para gerar o <code className="text-cyan-300">.apk</code>, execute abaixo ou use a URL pública publicada no PWABuilder:
          </p>

          <pre className="rounded-lg bg-[#030611] border border-slate-800 p-3.5 text-xs font-mono text-cyan-200 overflow-x-auto leading-relaxed">
            {capacitorCommands}
          </pre>

          <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
            <span className="text-xs text-slate-400">
              Android Studio: gere um APK assinado (Build &rarr; Generate Signed Bundle / APK) para abrir sem bloqueio do Play Protect.
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : null}
              {copied ? 'Comandos Copiados' : 'Copiar Comandos'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
