/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Universal M2 Install App & Update Center Modal
 * - Preserves actual app identity (M2 Schools) and active Role Skin
 * - Auto-detects Android, iPhone/iPad, Windows, macOS, and Linux
 * - Truthful PWA vs Native package status (never generates fake download links)
 * - Safe update verification, acknowledgement, and Super Admin release publishing
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Info,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  TabletSmartphone,
  X,
} from 'lucide-react';
import {
  APP_IDENTITY,
  INSTALL_STATE_LABELS,
  InstallPlatformTab,
  PlatformPackageDescriptor,
  isSafeDownloadPath,
  mapPlatformToTab,
} from '../../core/app-install-config';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';
import { useM2Core } from '../../hooks/useM2Core';
import { getRoleSkinTheme } from '../../core/theme-skins';
import { useAppLanguage } from '../../core/i18n';

function getCookieCsrf(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const InstallAppModal: React.FC = () => {
  const { userSession } = useM2Core();
  const { t } = useAppLanguage();
  const {
    installState,
    detectedPlatform,
    platformDisplayName,
    browserName,
    selectedPlatform,
    setSelectedPlatform,
    canNativePrompt,
    isInstalled,
    isInstalling,
    isHttpsOrLocalhost,
    currentVersion,
    latestVersion,
    manifest,
    manifestIntegrityValid,
    updateAvailable,
    swUpdateReady,
    offlineReady,
    isCheckingUpdates,
    isUpdating,
    statusMessage,
    errorMessage,
    hasUnsavedOrPendingWork,
    isModalOpen,
    closeModal,
    install,
    checkForUpdates,
    applyUpdate,
    acknowledgeUpdate,
    setManifestFromPublish,
  } = usePWAInstall();

  const [showPublishForm, setShowPublishForm] = useState(false);
  const [pubVersion, setPubVersion] = useState('');
  const [pubNotes, setPubNotes] = useState('');
  const [pubChannel, setPubChannel] = useState<'stable' | 'beta'>('stable');
  const [pubBusy, setPubBusy] = useState(false);
  const [pubFeedback, setPubFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const roleSkin = getRoleSkinTheme(userSession?.role);
  const detectedTab = mapPlatformToTab(detectedPlatform);
  const isSuperAdmin = userSession?.role === 'super_admin';

  useBackLayer({
    id: 'm2-universal-install-app-modal',
    priority: 'modal',
    isOpen: isModalOpen,
    onClose: closeModal,
    label: 'Install App',
    isTransactionPending: () => isInstalling || isUpdating,
    pendingTransactionMessage:
      'An app installation or update is currently in progress. Please wait for it to finish.',
    ignoreModuleActive: true,
  });

  if (!isModalOpen) return null;

  const getPackageForDesktop = (): PlatformPackageDescriptor | undefined => {
    if (!manifest?.platformPackages) return undefined;
    if (detectedPlatform === 'windows') return manifest.platformPackages.windows;
    if (detectedPlatform === 'macos') return manifest.platformPackages.macos;
    if (detectedPlatform === 'linux') return manifest.platformPackages.linux;
    return manifest.platformPackages.windows;
  };

  const activePackage: PlatformPackageDescriptor | undefined =
    selectedPlatform === 'android'
      ? manifest?.platformPackages?.android
      : selectedPlatform === 'ios'
      ? manifest?.platformPackages?.ios
      : getPackageForDesktop();

  const stateBadgeStyle = (() => {
    switch (installState) {
      case 'UPDATE_AVAILABLE':
        return 'bg-amber-950/85 border-amber-400/60 text-amber-200';
      case 'INSTALLED':
      case 'UP_TO_DATE':
        return 'bg-emerald-950/85 border-emerald-400/60 text-emerald-200';
      case 'INSTALL_AVAILABLE':
        return 'bg-sky-950/85 border-sky-400/60 text-sky-200';
      case 'INSTALLING':
        return 'bg-blue-950/85 border-blue-400/60 text-blue-200';
      case 'INSTALLATION_FAILED':
      case 'PLATFORM_NOT_SUPPORTED':
        return 'bg-rose-950/85 border-rose-400/60 text-rose-200';
      default:
        return 'bg-slate-900 border-slate-600 text-slate-200';
    }
  })();

  const handlePublishRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    setPubFeedback(null);
    setPubBusy(true);
    try {
      let csrf = getCookieCsrf();
      if (!csrf) {
        const csrfRes = await fetch('/api/auth/csrf', { credentials: 'include' });
        const csrfData = await csrfRes.json().catch(() => ({}));
        csrf = String(csrfData?.csrfToken || '');
      }

      const res = await fetch('/api/app/update-manifest/publish', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify({
          version: pubVersion.trim(),
          releaseNotes: pubNotes
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
          channel: pubChannel,
          requiresReload: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.manifest) {
        setPubFeedback({ type: 'err', text: data?.error || 'Could not publish release.' });
        return;
      }

      setManifestFromPublish(data.manifest);
      setPubFeedback({
        type: 'ok',
        text: `Published v${data.manifest.version} (${data.manifest.channel}) cleanly.`,
      });
      setPubVersion('');
      setPubNotes('');
      setShowPublishForm(false);
    } catch (err: any) {
      setPubFeedback({ type: 'err', text: err?.message || 'Network error publishing release.' });
    } finally {
      setPubBusy(false);
    }
  };

  const platformTabs: Array<{
    id: InstallPlatformTab;
    title: string;
    subtitle: string;
    Icon: React.ElementType;
  }> = [
    {
      id: 'android',
      title: 'Android',
      subtitle: 'PWA / Signed APK',
      Icon: Smartphone,
    },
    {
      id: 'ios',
      title: 'iPhone / iPad',
      subtitle: 'Add to Home Screen',
      Icon: TabletSmartphone,
    },
    {
      id: 'desktop',
      title: 'Computer',
      subtitle:
        detectedPlatform === 'windows' ||
        detectedPlatform === 'macos' ||
        detectedPlatform === 'linux'
          ? `${platformDisplayName} / Web App`
          : 'Windows, macOS & Linux',
      Icon: Monitor,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install Your App"
      data-testid="install-app-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
    >
      <div
        className={`w-full max-w-2xl rounded-2xl bg-[#070d1d]/98 border-2 ${roleSkin.sidebarBorder} shadow-2xl text-slate-100 overflow-hidden my-auto max-h-[92dvh] flex flex-col`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800/90 flex items-start justify-between gap-3 shrink-0 bg-slate-950/75">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={APP_IDENTITY.icon192}
              alt={APP_IDENTITY.name}
              className="w-11 h-11 rounded-xl border border-slate-700 shrink-0 bg-slate-900"
            />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white uppercase truncate">
                {t('installYourApp')}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                {t('choosePlatformDesc')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeModal}
            aria-label="Close Install App dialog"
            data-testid="close-install-app-modal-btn"
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* App Identity & Live Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-bold text-white">{APP_IDENTITY.name}</span>
              <span className="font-mono text-slate-400">v{currentVersion}</span>
              <span className="text-slate-600">•</span>
              <span className="text-slate-300 truncate">
                {platformDisplayName} ({browserName})
              </span>
            </div>

            <span
              data-testid="install-state-badge"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold text-[11px] whitespace-nowrap ${stateBadgeStyle}`}
            >
              {installState === 'UPDATE_AVAILABLE' ? (
                <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
              ) : installState === 'INSTALLED' || installState === 'UP_TO_DATE' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : installState === 'INSTALLATION_FAILED' ||
                installState === 'PLATFORM_NOT_SUPPORTED' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{INSTALL_STATE_LABELS[installState]}</span>
            </span>
          </div>

          {!isHttpsOrLocalhost && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/45 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>
                App installation requires a secure HTTPS connection (or localhost during testing).
              </span>
            </div>
          )}

          {/* Platform Selector (3 required options) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {platformTabs.map(({ id, title, subtitle, Icon }) => {
              const isSelected = selectedPlatform === id;
              const isDetected = detectedTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedPlatform(id)}
                  data-testid={`install-platform-${id}`}
                  className={`relative p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                    isSelected
                      ? `${roleSkin.activeModuleClass} border-2`
                      : 'bg-slate-900/75 border-slate-700/80 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight flex items-center gap-1.5 flex-wrap">
                      <span>{title}</span>
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        isSelected ? 'text-white/85' : 'text-slate-400'
                      }`}
                    >
                      {subtitle}
                    </div>
                    {isDetected && (
                      <span
                        className={`inline-block mt-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide ${
                          isSelected
                            ? 'bg-black/30 text-white'
                            : 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        Your Device
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Platform-Specific Install Instructions & Genuine Package Status */}
          <div className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 space-y-3 text-xs">
            {selectedPlatform === 'android' && (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-emerald-400" />
                    <span>Android Installation</span>
                  </h3>
                  <span className="text-[11px] font-semibold text-emerald-300">
                    PWA Ready
                  </span>
                </div>

                {canNativePrompt && !isInstalled ? (
                  <div className="space-y-2.5">
                    <p className="text-slate-300">
                      Install {APP_IDENTITY.name} directly onto your Android home screen with offline caching and full-screen launch.
                    </p>
                    <button
                      type="button"
                      onClick={() => void install()}
                      disabled={isInstalling}
                      data-testid="install-pwa-primary-btn"
                      className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-xs text-white inline-flex items-center justify-center gap-2 cursor-pointer border-2 disabled:opacity-60 ${roleSkin.activeModuleClass}`}
                    >
                      <Download className="w-4 h-4" />
                      <span>{isInstalling ? 'Installing...' : `Install ${APP_IDENTITY.shortName}`}</span>
                    </button>
                  </div>
                ) : isInstalled && detectedTab === 'android' ? (
                  <p className="text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{APP_IDENTITY.name} is already installed on this device.</span>
                  </p>
                ) : (
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                    <li>Open {APP_IDENTITY.name} in <strong>Chrome</strong> or <strong>Microsoft Edge</strong> on Android.</li>
                    <li>Tap the browser menu button (<strong>⋮</strong>) in the top-right corner.</li>
                    <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>, then confirm.</li>
                  </ol>
                )}
              </>
            )}

            {selectedPlatform === 'ios' && (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <TabletSmartphone className="w-4 h-4 text-sky-400" />
                    <span>iPhone / iPad Installation</span>
                  </h3>
                  <span className="text-[11px] font-semibold text-sky-300">
                    Safari Web App Ready
                  </span>
                </div>

                {isInstalled && detectedTab === 'ios' ? (
                  <p className="text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{APP_IDENTITY.name} is already installed on this iPhone / iPad.</span>
                  </p>
                ) : (
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                    <li>Open this page in <strong>Safari</strong> on your iPhone or iPad.</li>
                    <li>Tap the <strong>Share</strong> icon (square with upward arrow) in the toolbar.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> to place {APP_IDENTITY.shortName} on your Home Screen.</li>
                  </ol>
                )}
              </>
            )}

            {selectedPlatform === 'desktop' && (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Monitor className="w-4 h-4 text-amber-400" />
                    <span>
                      Computer Installation ({detectedPlatform === 'windows' || detectedPlatform === 'macos' || detectedPlatform === 'linux' ? platformDisplayName : 'Windows / macOS / Linux'})
                    </span>
                  </h3>
                  <span className="text-[11px] font-semibold text-amber-300">
                    Desktop PWA Ready
                  </span>
                </div>

                {canNativePrompt && !isInstalled ? (
                  <div className="space-y-2.5">
                    <p className="text-slate-300">
                      Install {APP_IDENTITY.name} as a standalone desktop window with quick launch and offline access.
                    </p>
                    <button
                      type="button"
                      onClick={() => void install()}
                      disabled={isInstalling}
                      data-testid="install-pwa-primary-btn"
                      className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-xs text-white inline-flex items-center justify-center gap-2 cursor-pointer border-2 disabled:opacity-60 ${roleSkin.activeModuleClass}`}
                    >
                      <Download className="w-4 h-4" />
                      <span>{isInstalling ? 'Installing...' : `Install ${APP_IDENTITY.shortName}`}</span>
                    </button>
                  </div>
                ) : isInstalled && detectedTab === 'desktop' ? (
                  <p className="text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{APP_IDENTITY.name} is installed on this computer.</span>
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-slate-300 leading-relaxed">
                    <li><strong>Windows / Linux (Chrome or Edge):</strong> Click the <strong>Install</strong> icon inside the browser address bar or menu → <strong>Save and share → Install {APP_IDENTITY.shortName}</strong>.</li>
                    <li><strong>macOS (Safari 17+):</strong> Click <strong>File → Add to Dock…</strong> to run as a standalone app.</li>
                  </ul>
                )}
              </>
            )}

            {/* Native Package Availability Check (Truthful, Zero Fake Links) */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-300">
                  Native Installer ({activePackage?.packageType || (selectedPlatform === 'android' ? 'APK' : selectedPlatform === 'ios' ? 'IPA' : 'Desktop')})
                </span>
                {activePackage?.configured && isSafeDownloadPath(activePackage.downloadUrl) ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                    AVAILABLE {activePackage.sizeBytes ? `· ${formatFileSize(activePackage.sizeBytes)}` : ''}
                  </span>
                ) : (
                  <span
                    data-testid="native-package-not-configured-badge"
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-400 text-[10px] font-bold uppercase"
                  >
                    Not Configured
                  </span>
                )}
              </div>

              {activePackage?.configured && isSafeDownloadPath(activePackage.downloadUrl) ? (
                <a
                  href={activePackage.downloadUrl}
                  download
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download {activePackage.fileName}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <div className="text-[11px] text-slate-400 space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-300">
                    <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      Native package is not built in this environment yet — use the installable PWA above.
                    </span>
                  </div>
                  {activePackage?.missingRequirements?.length ? (
                    <div className="pl-5 text-slate-500">
                      Missing: {activePackage.missingRequirements.join(' · ')}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {/* Update Center Section */}
          <div className="p-4 rounded-xl bg-slate-950/85 border border-slate-800 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowUpCircle
                  className={`w-4 h-4 shrink-0 ${
                    updateAvailable ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                />
                <span className="font-bold text-white">App Version &amp; Update Center</span>
              </div>

              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="text-slate-400">Current: v{currentVersion}</span>
                <span className="text-slate-600">→</span>
                <span className={updateAvailable ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                  Latest: v{latestVersion}
                </span>
              </div>
            </div>

            {manifestIntegrityValid === true && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Update manifest verified (SHA-256).</span>
                {offlineReady && <span className="text-slate-400">• Offline cache ready</span>}
              </div>
            )}

            {manifest?.releaseNotes && manifest.releaseNotes.length > 0 && (
              <div className="p-3 rounded-lg bg-slate-900/75 border border-slate-800 space-y-1">
                <div className="text-[11px] font-semibold text-slate-200">
                  Release Notes (v{latestVersion})
                </div>
                <ul className="list-disc list-inside text-[11px] text-slate-400 space-y-0.5">
                  {manifest.releaseNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            {hasUnsavedOrPendingWork && updateAvailable && (
              <div className="p-2.5 rounded-lg bg-amber-950/70 border border-amber-500/45 text-amber-200 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  A transaction or submission is still active. Please finish it before applying the update so no work is interrupted.
                </span>
              </div>
            )}

            {statusMessage && (
              <div className="p-2.5 rounded-lg bg-emerald-950/65 border border-emerald-500/40 text-emerald-200 text-[11px]">
                {statusMessage}
              </div>
            )}

            {errorMessage && (
              <div className="p-2.5 rounded-lg bg-rose-950/75 border border-rose-500/45 text-rose-200 text-[11px]">
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void checkForUpdates(false)}
                disabled={isCheckingUpdates || isUpdating}
                data-testid="check-app-updates-btn"
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdates ? 'animate-spin' : ''}`} />
                <span>{isCheckingUpdates ? 'Checking...' : t('checkForUpdates')}</span>
              </button>

              {updateAvailable && (
                <>
                  <button
                    type="button"
                    onClick={() => void applyUpdate(false)}
                    disabled={isUpdating}
                    data-testid="update-app-now-btn"
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    <span>
                      {isUpdating
                        ? t('updating')
                        : swUpdateReady
                        ? `${t('updateNow')} (Reload)`
                        : t('updateNow')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={acknowledgeUpdate}
                    className="px-3 py-2 rounded-xl text-slate-400 hover:text-white cursor-pointer"
                  >
                    Remind Later
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Authorized Super Admin Release Publisher */}
          {isSuperAdmin && (
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-rose-500/30 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-rose-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin Release Publisher</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowPublishForm((v) => !v)}
                  className="text-[11px] font-semibold text-rose-300 hover:text-white cursor-pointer"
                >
                  {showPublishForm ? 'Hide' : 'Publish New Version'}
                </button>
              </div>

              {pubFeedback && (
                <div
                  className={`p-2 rounded-lg text-[11px] ${
                    pubFeedback.type === 'ok'
                      ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/70 border border-rose-500/40 text-rose-200'
                  }`}
                >
                  {pubFeedback.text}
                </div>
              )}

              {showPublishForm && (
                <form onSubmit={handlePublishRelease} className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={pubVersion}
                      onChange={(e) => setPubVersion(e.target.value)}
                      placeholder="New version (e.g. 1.1.0)"
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-rose-400"
                    />
                    <select
                      value={pubChannel}
                      onChange={(e) => setPubChannel(e.target.value as 'stable' | 'beta')}
                      className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-rose-400"
                    >
                      <option value="stable">Stable Channel</option>
                      <option value="beta">Beta Channel</option>
                    </select>
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={pubNotes}
                    onChange={(e) => setPubNotes(e.target.value)}
                    placeholder="Release notes (one improvement per line)"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-rose-400"
                  />
                  <button
                    type="submit"
                    disabled={pubBusy}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {pubBusy ? 'Publishing...' : 'Publish Release Manifest'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
