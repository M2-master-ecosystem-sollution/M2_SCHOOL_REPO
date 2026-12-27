import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { AutoRecoveryBoundary } from './components/common/AutoRecoveryBoundary';
import { FirebaseProvider } from './components/common/FirebaseProvider';
import { AppInstallProvider } from './hooks/usePWAInstall';
import { installStartupSelfHealing, markAppBootHealthy, triggerSilentRecoveryRefresh } from './core/auto-recovery';

installStartupSelfHealing();

try {
  const rootEl = document.getElementById('root');
  if (rootEl) {
    createRoot(rootEl).render(
      <AutoRecoveryBoundary
        mode="root"
        onRecover={() => {
          if (typeof window !== 'undefined' && window.location.hash) {
            window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
          }
        }}
      >
        <FirebaseProvider>
          <AppInstallProvider>
            <App />
          </AppInstallProvider>
        </FirebaseProvider>
      </AutoRecoveryBoundary>
    );
    markAppBootHealthy();
  }
} catch {
  // Never expose startup crash codes; trigger silent recovery refresh cleanly
  triggerSilentRecoveryRefresh(false);
}
