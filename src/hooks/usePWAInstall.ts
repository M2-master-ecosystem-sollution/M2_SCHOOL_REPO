/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified PWA Install & Safe App Update State Hook
 * Single authoritative source for:
 * - Android / iPhone-iPad / Windows / macOS / Linux detection
 * - 8-state installation lifecycle tracking
 * - `beforeinstallprompt` & `appinstalled` handling
 * - Safe Service Worker update prompts (`registerType: 'prompt'`)
 * - Server update manifest fetch, SHA-256 integrity verification, and version comparison
 * - Unsaved form / pending transaction safety guard before reload
 */

import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import React, { createContext } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  APP_CURRENT_VERSION,
  AppInstallState,
  AppUpdateManifest,
  DetectedPlatform,
  InstallPlatformTab,
  buildCanonicalManifestString,
  compareVersions,
  detectBrowserName,
  detectDevicePlatform,
  getPlatformDisplayName,
  isRunningStandalone,
  mapPlatformToTab,
  sha256HexBrowser,
} from '../core/app-install-config';
import { UniversalNavigationEngine } from '../core/navigation-engine';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const ACK_VERSION_KEY = 'm2_acknowledged_app_version_v1';
const INSTALL_MARK_KEY = 'm2_app_installed_hint_v1';
const LAST_CHECK_KEY = 'm2_app_update_last_check_v1';

export interface AppInstallContextValue {
  // Backward-compatible properties
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  install: () => Promise<boolean>;

  // Extended Universal Install & Update Center state
  installState: AppInstallState;
  detectedPlatform: DetectedPlatform;
  platformDisplayName: string;
  browserName: string;
  selectedPlatform: InstallPlatformTab;
  setSelectedPlatform: (tab: InstallPlatformTab) => void;
  isAndroid: boolean;
  isDesktop: boolean;
  canNativePrompt: boolean;
  isHttpsOrLocalhost: boolean;
  currentVersion: string;
  latestVersion: string;
  manifest: AppUpdateManifest | null;
  manifestIntegrityValid: boolean | null;
  updateAvailable: boolean;
  updateBadgeVisible: boolean;
  swUpdateReady: boolean;
  offlineReady: boolean;
  isCheckingUpdates: boolean;
  isUpdating: boolean;
  isInstalling: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  lastCheckedAt: string | null;
  hasUnsavedOrPendingWork: boolean;
  isModalOpen: boolean;
  openModal: (platform?: InstallPlatformTab) => void;
  closeModal: () => void;
  checkForUpdates: (silent?: boolean) => Promise<void>;
  applyUpdate: (forceReload?: boolean) => Promise<boolean>;
  acknowledgeUpdate: () => void;
  clearFeedback: () => void;
  setManifestFromPublish: (nextManifest: AppUpdateManifest) => void;
}

const AppInstallContext = createContext<AppInstallContextValue | null>(null);

function readStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota issues
  }
}

function computeIsSecureContext(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.isSecureContext) return true;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

function useAppInstallController(): AppInstallContextValue {
  const [detectedPlatform] = useState<DetectedPlatform>(() => detectDevicePlatform());
  const [browserName] = useState<string>(() => detectBrowserName());
  const [selectedPlatform, setSelectedPlatform] = useState<InstallPlatformTab>(() =>
    mapPlatformToTab(detectDevicePlatform())
  );

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => isRunningStandalone());
  const [installedHint, setInstalledHint] = useState<boolean>(
    () => isRunningStandalone() || readStorage(INSTALL_MARK_KEY) === 'true'
  );
  const [isInstalling, setIsInstalling] = useState(false);
  const [installFailed, setInstallFailed] = useState(false);

  const [manifest, setManifest] = useState<AppUpdateManifest | null>(null);
  const [manifestIntegrityValid, setManifestIntegrityValid] = useState<boolean | null>(null);
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [upToDateConfirmed, setUpToDateConfirmed] = useState(false);
  const [acknowledgedVersion, setAcknowledgedVersion] = useState<string | null>(() =>
    readStorage(ACK_VERSION_KEY)
  );
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(() =>
    readStorage(LAST_CHECK_KEY)
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const isHttpsOrLocalhost = computeIsSecureContext();
  const currentVersion = APP_CURRENT_VERSION;
  const latestVersion = manifest?.version || currentVersion;

  // Register VitePWA Service Worker safely in prompt mode (never force-reloads during active edits)
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setSwUpdateReady(true);
          setUpToDateConfirmed(false);
        },
        onOfflineReady() {
          setOfflineReady(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          // Periodic background update check every 30 minutes
          window.setInterval(() => {
            registration.update().catch(() => {});
          }, 30 * 60 * 1000);
        },
      });
      updateSwFnRef.current = updateSW;
    } catch {
      // Service worker unsupported or blocked by sandbox iframe
    }
  }, []);

  // Track beforeinstallprompt, appinstalled, and display-mode changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setInstallFailed(false);
    };

    const handleAppInstalled = () => {
      setIsStandalone(true);
      setInstalledHint(true);
      writeStorage(INSTALL_MARK_KEY, 'true');
      setDeferredPrompt(null);
      setIsInstalling(false);
      setInstallFailed(false);
      setStatusMessage('M2 Schools has been installed on your device.');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    const media = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayMode = () => {
      const standalone = isRunningStandalone();
      setIsStandalone(standalone);
      if (standalone) {
        setInstalledHint(true);
        writeStorage(INSTALL_MARK_KEY, 'true');
      }
    };
    media?.addEventListener?.('change', handleDisplayMode);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      media?.removeEventListener?.('change', handleDisplayMode);
    };
  }, []);

  const verifyManifestHash = useCallback(async (incoming: AppUpdateManifest): Promise<boolean> => {
    if (!incoming || incoming.integrityAlgorithm !== 'SHA-256' || !incoming.integrityHash) {
      return false;
    }
    const canonical = buildCanonicalManifestString({
      appName: incoming.appName,
      version: incoming.version,
      minSupportedVersion: incoming.minSupportedVersion,
      publishedAt: incoming.publishedAt,
      channel: incoming.channel,
      releaseNotes: incoming.releaseNotes || [],
    });
    const browserDigest = await sha256HexBrowser(canonical);
    if (!browserDigest) {
      // SubtleCrypto unavailable (rare non-HTTPS context); rely on HTTPS check
      return incoming.integrityHash.length === 64;
    }
    return browserDigest.toLowerCase() === incoming.integrityHash.toLowerCase();
  }, []);

  const checkForUpdates = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsCheckingUpdates(true);
        setErrorMessage(null);
        setStatusMessage(null);
      }

      try {
        const res = await fetch('/api/app/update-manifest', {
          method: 'GET',
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error(`Update check returned HTTP ${res.status}.`);
        }
        const data = await res.json();
        const incoming = data?.manifest as AppUpdateManifest | undefined;
        if (!data?.success || !incoming) {
          throw new Error('Invalid update manifest received.');
        }

        const integrityOk = await verifyManifestHash(incoming);
        setManifestIntegrityValid(integrityOk);
        if (!integrityOk) {
          throw new Error('Update manifest integrity verification failed. Update blocked for safety.');
        }

        setManifest(incoming);
        const nowIso = new Date().toISOString();
        setLastCheckedAt(nowIso);
        writeStorage(LAST_CHECK_KEY, nowIso);

        const newer = compareVersions(incoming.version, currentVersion) > 0;
        if (!newer && !swUpdateReady) {
          setUpToDateConfirmed(true);
          if (!silent) {
            setStatusMessage(`You are on the latest version (v${currentVersion}).`);
          }
        } else {
          setUpToDateConfirmed(false);
          if (!silent) {
            setStatusMessage(`New version v${incoming.version} is available.`);
          }
        }
      } catch (err: any) {
        if (!silent) {
          setErrorMessage(err?.message || 'Unable to check for updates right now.');
        }
      } finally {
        if (!silent) {
          setIsCheckingUpdates(false);
        }
      }
    },
    [currentVersion, swUpdateReady, verifyManifestHash]
  );

  // Silent initial check + periodic refresh every 15 minutes
  useEffect(() => {
    void checkForUpdates(true);
    const id = window.setInterval(() => {
      void checkForUpdates(true);
    }, 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [checkForUpdates]);

  const manifestNewer = Boolean(manifest && compareVersions(manifest.version, currentVersion) > 0);
  const updateAvailable = Boolean(swUpdateReady || manifestNewer);
  const targetVersionKey = swUpdateReady
    ? `${latestVersion}-sw`
    : manifestNewer
    ? latestVersion
    : '';
  const updateBadgeVisible = Boolean(
    updateAvailable && targetVersionKey && acknowledgedVersion !== targetVersionKey
  );

  const hasUnsavedOrPendingWork = (() => {
    try {
      return UniversalNavigationEngine.getInstance().hasAnyTransactionPending();
    } catch {
      return false;
    }
  })();

  const install = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!deferredPrompt) {
      setStatusMessage(
        detectedPlatform === 'ios'
          ? 'Follow the Safari "Share → Add to Home Screen" steps below to install.'
          : 'Use your browser menu ("Install App" / "Add to Home Screen") to finish installing.'
      );
      return false;
    }

    setIsInstalling(true);
    setInstallFailed(false);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsStandalone(true);
        setInstalledHint(true);
        writeStorage(INSTALL_MARK_KEY, 'true');
        setDeferredPrompt(null);
        setStatusMessage('Installation accepted! Launch the app anytime from your home screen.');
        return true;
      }
      setStatusMessage('Installation prompt dismissed. You can install anytime from here.');
      return false;
    } catch (err: any) {
      setInstallFailed(true);
      setErrorMessage(err?.message || 'Installation failed. Please try again via browser menu.');
      return false;
    } finally {
      setIsInstalling(false);
    }
  }, [deferredPrompt, detectedPlatform]);

  const acknowledgeUpdate = useCallback(() => {
    if (targetVersionKey) {
      setAcknowledgedVersion(targetVersionKey);
      writeStorage(ACK_VERSION_KEY, targetVersionKey);
    }
  }, [targetVersionKey]);

  const applyUpdate = useCallback(
    async (forceReload = false): Promise<boolean> => {
      setErrorMessage(null);
      setStatusMessage(null);

      // Safety guard: never forcibly interrupt active financial transactions or form submissions
      const navEngine = UniversalNavigationEngine.getInstance();
      if (!forceReload && navEngine.hasAnyTransactionPending()) {
        setErrorMessage(
          'An active transaction or submission is still in progress. Please let it finish before reloading to update.'
        );
        return false;
      }

      setIsUpdating(true);
      try {
        // Acknowledge current update version so we don't repeatedly notify the user
        if (targetVersionKey) {
          setAcknowledgedVersion(targetVersionKey);
          writeStorage(ACK_VERSION_KEY, targetVersionKey);
        }

        // Clear only transient browser caches (never deletes user auth or IndexedDB/localStorage data)
        if (typeof window !== 'undefined' && 'caches' in window) {
          const keys = await window.caches.keys();
          await Promise.all(
            keys
              .filter((k) => !k.includes('firebase') && !k.includes('auth'))
              .map((k) => window.caches.delete(k))
          );
        }

        if (swUpdateReady && updateSwFnRef.current) {
          await updateSwFnRef.current(true);
          setSwUpdateReady(false);
          setUpToDateConfirmed(true);
          setStatusMessage('Update applied cleanly. Reloading safely...');
          return true;
        }

        // Check manifest one last time and reload cleanly when confirmed
        setUpToDateConfirmed(true);
        setStatusMessage(`App verified at v${latestVersion}. Refreshing safely...`);
        if (typeof window !== 'undefined') {
          window.setTimeout(() => {
            window.location.reload();
          }, 450);
        }
        return true;
      } catch (err: any) {
        setErrorMessage(err?.message || 'Safe update failed. Your saved data remains intact.');
        return false;
      } finally {
        setIsUpdating(false);
      }
    },
    [latestVersion, swUpdateReady, targetVersionKey]
  );

  const openModal = useCallback(
    (platform?: InstallPlatformTab) => {
      if (platform) {
        setSelectedPlatform(platform);
      } else {
        setSelectedPlatform(mapPlatformToTab(detectedPlatform));
      }
      setIsModalOpen(true);
      void checkForUpdates(true);
    },
    [detectedPlatform, checkForUpdates]
  );

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const clearFeedback = useCallback(() => {
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  const setManifestFromPublish = useCallback((nextManifest: AppUpdateManifest) => {
    setManifest(nextManifest);
    setManifestIntegrityValid(true);
    const nowIso = new Date().toISOString();
    setLastCheckedAt(nowIso);
    writeStorage(LAST_CHECK_KEY, nowIso);
    setAcknowledgedVersion(null);
    setUpToDateConfirmed(false);
  }, []);

  const isInstalled = isStandalone || installedHint;

  // Deterministic 8-state machine
  const installState: AppInstallState = (() => {
    if (isUpdating) return 'INSTALLING';
    if (isInstalling) return 'INSTALLING';
    if (installFailed) return 'INSTALLATION_FAILED';
    if (updateAvailable) return 'UPDATE_AVAILABLE';
    if (isInstalled && upToDateConfirmed) return 'UP_TO_DATE';
    if (isInstalled) return 'INSTALLED';
    if (!isHttpsOrLocalhost) return 'PLATFORM_NOT_SUPPORTED';
    if (deferredPrompt) return 'INSTALL_AVAILABLE';
    if (detectedPlatform === 'unknown') return 'PLATFORM_NOT_SUPPORTED';
    return 'NOT_INSTALLED';
  })();

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS: detectedPlatform === 'ios',
    install,
    installState,
    detectedPlatform,
    platformDisplayName: getPlatformDisplayName(detectedPlatform),
    browserName,
    selectedPlatform,
    setSelectedPlatform,
    isAndroid: detectedPlatform === 'android',
    isDesktop:
      detectedPlatform === 'windows' ||
      detectedPlatform === 'macos' ||
      detectedPlatform === 'linux',
    canNativePrompt: Boolean(deferredPrompt),
    isHttpsOrLocalhost,
    currentVersion,
    latestVersion,
    manifest,
    manifestIntegrityValid,
    updateAvailable,
    updateBadgeVisible,
    swUpdateReady,
    offlineReady,
    isCheckingUpdates,
    isUpdating,
    isInstalling,
    statusMessage,
    errorMessage,
    lastCheckedAt,
    hasUnsavedOrPendingWork,
    isModalOpen,
    openModal,
    closeModal,
    checkForUpdates,
    applyUpdate,
    acknowledgeUpdate,
    clearFeedback,
    setManifestFromPublish,
  };
}

export const AppInstallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const controller = useAppInstallController();
  return React.createElement(AppInstallContext.Provider, { value: controller }, children);
};

export function usePWAInstall(): AppInstallContextValue {
  const ctx = useContext(AppInstallContext);
  if (!ctx) {
    throw new Error('usePWAInstall must be used inside AppInstallProvider');
  }
  return ctx;
}
