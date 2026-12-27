/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 10: Installation & Deployment Engine
 * Responsive Web & Installable Android PWA Lifecycle
 */

export interface DeploymentStatus {
  platform: 'web' | 'android_pwa' | 'desktop_standalone';
  isInstallable: boolean;
  isStandalone: boolean;
  serviceWorkerRegistered: boolean;
  offlineReady: boolean;
  version: string;
}

export class InstallationDeploymentEngine {
  private static instance: InstallationDeploymentEngine | null = null;
  private deferredPrompt: any = null;
  private isStandaloneMode: boolean = false;
  private listeners: Set<(status: DeploymentStatus) => void> = new Set();

  private constructor() {
    this.detectEnvironment();
  }

  public static getInstance(): InstallationDeploymentEngine {
    if (!InstallationDeploymentEngine.instance) {
      InstallationDeploymentEngine.instance = new InstallationDeploymentEngine();
    }
    return InstallationDeploymentEngine.instance;
  }

  private detectEnvironment(): void {
    if (typeof window === 'undefined') return;

    this.isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.notify();
    });

    window.addEventListener('appinstalled', () => {
      this.isStandaloneMode = true;
      this.deferredPrompt = null;
      this.notify();
    });
  }

  public getStatus(): DeploymentStatus {
    const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
    return {
      platform: this.isStandaloneMode ? 'android_pwa' : isAndroid ? 'android_pwa' : 'web',
      isInstallable: !!this.deferredPrompt,
      isStandalone: this.isStandaloneMode,
      serviceWorkerRegistered: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
      offlineReady: typeof navigator !== 'undefined' && navigator.onLine,
      version: '1.0.0',
    };
  }

  public async promptInstall(): Promise<boolean> {
    if (!this.deferredPrompt) {
      return false;
    }
    try {
      this.deferredPrompt.prompt();
      const choice = await this.deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        this.isStandaloneMode = true;
        this.deferredPrompt = null;
        this.notify();
        return true;
      }
    } catch (e) {
      console.warn('[InstallationDeploymentEngine] Install prompt error', e);
    }
    return false;
  }

  public subscribe(listener: (status: DeploymentStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const status = this.getStatus();
    for (const listener of this.listeners) {
      try {
        listener(status);
      } catch (err) {
        console.error('[InstallationDeploymentEngine] Listener error', err);
      }
    }
  }
}
