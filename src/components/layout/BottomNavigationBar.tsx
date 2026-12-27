/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Permanent Responsive Bottom Navigation Bar
 * Visible across EVERY authorized dashboard and supported user role.
 * Houses dynamic role-authorized quick modules + permanent INSTALL APP entry with update badge.
 */

import React from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  Download,
  Home,
  LayoutDashboard,
  Puzzle,
  RefreshCw,
} from 'lucide-react';
import { ModuleId, ModuleMetadata } from '../../core/types';
import { RoleSkinTheme } from '../../core/theme-skins';
import { MODULE_ICONS } from './NavigationSidebar';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useAppLanguage } from '../../core/i18n';

interface BottomNavigationBarProps {
  activeModuleId: ModuleId;
  accessibleModules: ModuleMetadata[];
  unreadChatCount?: number;
  roleSkin: RoleSkinTheme;
  onSelectModule: (id: ModuleId) => void;
}

export const BottomNavigationBar: React.FC<BottomNavigationBarProps> = ({
  activeModuleId,
  accessibleModules,
  unreadChatCount = 0,
  roleSkin,
  onSelectModule,
}) => {
  const { t } = useAppLanguage();
  const {
    installState,
    isInstalled,
    isUpdating,
    updateAvailable,
    updateBadgeVisible,
    openModal,
  } = usePWAInstall();

  // Select up to 3 role-authorized non-home modules so bottom bar always stays balanced & non-overlapping
  const quickModules = accessibleModules
    .filter((m) => m.id !== 'MOD-01')
    .slice(0, 3);

  const installLabel = isUpdating
    ? t('updating')
    : updateAvailable
    ? t('installApp')
    : installState === 'UP_TO_DATE'
    ? t('upToDate')
    : isInstalled
    ? t('installed')
    : t('installApp');

  return (
    <nav
      aria-label="Primary Bottom Navigation"
      data-testid="bottom-navigation-bar"
      className={`no-print shrink-0 w-full ${roleSkin.headerClass} border-t-2 ${roleSkin.sidebarBorder} px-1.5 sm:px-4 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-30 shadow-[0_-10px_30px_rgba(0,0,0,0.65)]`}
    >
      <div className="max-w-4xl mx-auto flex items-stretch justify-around gap-1 sm:gap-2">
        {/* Permanent Home Entry */}
        <button
          type="button"
          onClick={() => onSelectModule('MOD-01')}
          aria-current={activeModuleId === 'MOD-01' ? 'page' : undefined}
          className={`flex-1 min-w-0 max-w-[140px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1.5 rounded-xl border transition-all cursor-pointer ${
            activeModuleId === 'MOD-01'
              ? `${roleSkin.activeModuleClass} border-2 text-white`
              : 'bg-black/25 border-transparent text-white/95 hover:text-white hover:bg-black/40'
          }`}
        >
          <Home className="w-4 h-4 shrink-0" />
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight truncate w-full text-center">
            Home
          </span>
        </button>

        {/* Role-Authorized Quick Modules */}
        {quickModules.map((mod) => {
          const Icon = MODULE_ICONS[mod.id] || (mod.isCustom ? Puzzle : LayoutDashboard);
          const isActive = activeModuleId === mod.id;
          const label = mod.displayName || mod.currentName;
          const showUnread = mod.id === 'MOD-06' && unreadChatCount > 0;

          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => onSelectModule(mod.id)}
              aria-current={isActive ? 'page' : undefined}
              title={label}
              className={`relative flex-1 min-w-0 max-w-[140px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1.5 rounded-xl border transition-all cursor-pointer ${
                isActive
                  ? `${roleSkin.activeModuleClass} border-2 text-white`
                  : 'bg-black/25 border-transparent text-white/95 hover:text-white hover:bg-black/40'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] sm:text-[11px] font-semibold leading-tight truncate w-full text-center">
                {label}
              </span>
              {showUnread && (
                <span className="absolute top-0.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 font-bold text-[9px] flex items-center justify-center shadow-sm">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </button>
          );
        })}

        {/* Permanent INSTALL APP Entry (Visible in EVERY Role) */}
        <button
          type="button"
          onClick={() => openModal()}
          data-testid="bottom-nav-install-app-btn"
          aria-label={
            updateAvailable
              ? `${installLabel} - Update Available`
              : installLabel
          }
          className={`relative flex-1 min-w-0 max-w-[160px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1.5 rounded-xl border-2 transition-all cursor-pointer ${
            updateAvailable
              ? 'bg-amber-950/90 hover:bg-amber-900 border-amber-400/75 text-amber-100 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
              : isInstalled
              ? 'bg-emerald-950/80 hover:bg-emerald-900/85 border-emerald-400/60 text-emerald-100'
              : `bg-slate-950/85 hover:bg-slate-900 ${roleSkin.sidebarBorder} text-white`
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            {isUpdating ? (
              <RefreshCw className="w-4 h-4 shrink-0 animate-spin text-sky-300" />
            ) : updateAvailable ? (
              <ArrowUpCircle className="w-4 h-4 shrink-0 text-amber-300" />
            ) : isInstalled ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <Download className="w-4 h-4 shrink-0" />
            )}

            {updateBadgeVisible && (
              <span
                data-testid="bottom-nav-update-badge"
                className="absolute -top-1 -right-2 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-slate-950"
              />
            )}
          </span>

          <span className="text-[10px] sm:text-[11px] font-bold leading-tight truncate w-full text-center">
            {updateAvailable ? 'Install · Update' : installLabel}
          </span>
        </button>
      </div>
    </nav>
  );
};
