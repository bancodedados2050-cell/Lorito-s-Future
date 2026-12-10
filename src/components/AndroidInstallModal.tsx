import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Download, Share2, Smartphone, Terminal, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AndroidInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export const AndroidInstallModal: React.FC<AndroidInstallModalProps> = ({ open, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showDevOptions, setShowDevOptions] = useState(false);

  if (!open) return null;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const currentUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';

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

  const handleCopyOrShareUrl = async () => {
    if (!currentUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: "Lorito's Future",
          text: "Jogue Lorito's Future direto no celular:",
          url: currentUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy if user cancels share sheet
      }
    }
    navigator.clipboard?.writeText(currentUrl).then(() => {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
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
      <div className="holo-panel rounded-2xl w-full max-w-2xl p-6 sm:p-8 flex flex-col gap-5 my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Instalar no Celular (Android e iPhone)
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Não precisa baixar arquivo APK manualmente: abra o link do jogo no navegador do celular e adicione à tela inicial.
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

        {/* Option 1: Direct Android / iOS PWA Install */}
        <div className="rounded-xl bg-slate-900/75 border border-cyan-500/25 p-5 flex flex-col gap-3.5">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-cyan-300 shrink-0" />
            <h3 className="font-display text-base font-bold text-white">
              Como passar e instalar no celular
            </h3>
          </div>

          {isInstalled ? (
            <div className="text-sm font-medium text-emerald-300">
              Aplicativo já instalado e em execução no modo tela cheia.
            </div>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="self-start min-h-[46px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Instalar Aplicativo Agora
            </button>
          ) : isIOS ? (
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3.5 text-xs sm:text-sm text-cyan-200 leading-relaxed">
              No iPhone / iPad (Safari): toque no ícone de Compartilhar na barra inferior e escolha &ldquo;Adicionar à Tela de Início&rdquo;.
            </div>
          ) : (
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3.5 text-xs sm:text-sm text-slate-300 leading-relaxed flex flex-col gap-2">
              {isInIframe && (
                <p className="text-cyan-200 font-medium">
                  Você está visualizando dentro do editor. Para instalar no celular, use o botão <strong>Compartilhar</strong> no topo da plataforma e envie o link público para o seu celular.
                </p>
              )}
              <p>
                1. Abra o link do jogo no <strong className="text-white">Google Chrome</strong> do celular (se abrir pelo WhatsApp, toque nos 3 pontinhos e escolha &ldquo;Abrir no Chrome&rdquo;).
              </p>
              <p>
                2. Toque no menu (<strong className="text-white">⋮</strong>) no canto superior direito do Chrome e selecione <strong className="text-cyan-300">&ldquo;Instalar aplicativo&rdquo;</strong> ou <strong className="text-cyan-300">&ldquo;Adicionar à tela inicial&rdquo;</strong>.
              </p>
            </div>
          )}

          {!isInIframe && currentUrl && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyOrShareUrl}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100 flex items-center gap-2 cursor-pointer"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Share2 className="w-3.5 h-3.5 text-cyan-300" />}
                {copiedUrl ? 'Link Copiado' : 'Copiar / Enviar Link do Jogo'}
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(currentUrl).then(() => {
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 2000);
                  });
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copiar URL
              </button>
            </div>
          )}
        </div>

        {/* Option 2: Collapsible Developer APK Build */}
        <div className="rounded-xl bg-slate-900/60 border border-slate-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDevOptions((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-900/90 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <Terminal className="w-4 h-4 text-blue-400 shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-slate-200">
                Opções avançadas: Gerar arquivo .APK no computador (Android Studio)
              </span>
            </div>
            {showDevOptions ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showDevOptions && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-800/80 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs text-slate-300 leading-relaxed flex-1">
                  O build já está compatível com Android 7+ (ES2018/Chrome 64). Execute os comandos abaixo no computador ou cole o link público no site PWABuilder para gerar o pacote Android:
                </p>
                <button
                  type="button"
                  onClick={handleDownloadConfig}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Baixar capacitor.config.json
                </button>
              </div>

              <pre className="rounded-lg bg-[#030611] border border-slate-800 p-3 text-xs font-mono text-cyan-200 overflow-x-auto leading-relaxed">
                {capacitorCommands}
              </pre>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs text-slate-400">
                  Android Studio: gere um APK assinado (Build &rarr; Generate Signed Bundle / APK).
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : null}
                  {copied ? 'Comandos Copiados' : 'Copiar Comandos'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
