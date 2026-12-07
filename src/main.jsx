import './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { AppProvider } from './store';
import { ConfirmProvider, ToastProvider } from './components/ui';
import { applyTheme } from './theme';
import App from './App';
import './styles.css';

applyTheme();
registerSW({ immediate: true });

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
