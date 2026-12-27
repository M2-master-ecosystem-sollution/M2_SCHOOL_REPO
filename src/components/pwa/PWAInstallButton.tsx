/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Upgraded PWA In-App Install Button Component
 * Reuses the single authoritative AppInstallProvider & InstallAppModal.
 */

import React from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useAppLanguage } from '../../core/i18n';
import { ArrowUpCircle, CheckCircle2, Download } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const {
    installState,
    isInstalled,
    isUpdating,
    updateAvailable,
    updateBadgeVisible,
    openModal,
  } = usePWAInstall();
  const { t } = useAppLanguage();

  const label = isUpdating
    ? t('updating')
    : updateAvailable
    ? t('updateAvailable')
    : installState === 'UP_TO_DATE'
    ? t('upToDate')
    : isInstalled
    ? t('installed')
    : t('installApp');

  return (
    <button
      type="button"
      onClick={() => openModal()}
      data-testid="topbar-install-app-btn"
      className={`relative flex items-center gap-1.5 rounded-xl px-2 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 border-2 ${
        updateAvailable
          ? 'bg-amber-950/85 hover:bg-amber-900 border-amber-400/70 text-amber-200'
          : isInstalled
          ? 'bg-emerald-950/75 hover:bg-emerald-900/80 border-emerald-500/45 text-emerald-200'
          : 'bg-blue-600/90 hover:bg-blue-500 border-blue-400/50 text-white shadow-md shadow-blue-950/40'
      }`}
      title="Open Install App & Update Center"
    >
      {updateAvailable ? (
        <ArrowUpCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      ) : isInstalled ? (
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      ) : (
        <Download className="w-3.5 h-3.5 shrink-0" />
      )}
      <span className="hidden sm:inline">{label}</span>
      {updateBadgeVisible && (
        <span
          aria-label="Update available"
          className="w-2 h-2 rounded-full bg-amber-400 ring-2 ring-slate-950 shrink-0"
        />
      )}
    </button>
  );
};
