import './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { NESTED, ROOT } from './root';
import { AppProvider } from './store';
import { ConfirmProvider, ToastProvider } from './components/ui';
import { applyTheme } from './theme';
import App from './App';
import './styles.css';

applyTheme();
if (NESTED) {
  if (navigator.serviceWorker)
  import('workbox-window').then(({ Workbox }) => {
    const wb = new Workbox(`${ROOT}sw.js`, { scope: ROOT });
    wb.addEventListener('waiting', () => wb.messageSkipWaiting());
    wb.addEventListener('controlling', () => window.location.reload());
    wb.register().catch(() => {});
  });
} else registerSW({ immediate: true });

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <ConfirmProvider>
        <AppProvider>
          <App />
        </AppProvider>
      </ConfirmProvider>
    </ToastProvider>
  </StrictMode>
);
