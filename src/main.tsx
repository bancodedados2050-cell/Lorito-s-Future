import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    if (import.meta.env.DEV) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => void reg.unregister());
      }).catch(() => {});
    } else if (window.location.protocol === 'https:' || window.location.protocol === 'http:') {
      registerSW({
        immediate: true,
        onRegisterError: () => {
          // Ignore service worker registration errors inside restricted WebViews
        },
      });
    }
  } catch {
    // Restricted WebViews may block ServiceWorker APIs
  }
}

createRoot(document.getElementById('root')!).render(<App />);
