/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Top Bar Component
 * Clean 3-Zone Header: Brand Wordmark | Active Logged-In Role Name | Quick Profile
 */

import React, { useEffect, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { UserRole } from '../../core/types';
import { Menu, UserCircle, Shield, MapPin, CheckCircle2, Cloud } from 'lucide-react';
import { getRoleSkinTheme } from '../../core/theme-skins';
import { useAppLanguage } from '../../core/i18n';
import { useFirebase } from '../common/FirebaseProvider';
import {
  MasterConsentState,
  MasterTrackingConsentEngine,
} from '../../core/master-tracking-consent';

interface TopBarProps {
  onOpenMobileMenu?: () => void;
  onOpenProfile?: () => void;
  onOpenTrackingConsent?: () => void;
}

const ROLE_HEADER_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  school_admin: 'School Admin',
  head_teacher: 'Head Teacher',
  teacher: 'Teacher',
  bursar: 'Bursar',
  registrar: 'Registrar',
  clerk: 'Clerk',
  school_oos: 'School OOS',
  student: 'Student',
};

export const TopBar: React.FC<TopBarProps> = ({
  onOpenMobileMenu,
  onOpenProfile,
  onOpenTrackingConsent,
}) => {
  const { userSession } = useM2Core();
  const { t } = useAppLanguage();
  const { cloudSyncActive } = useFirebase();
  const consentEngine = MasterTrackingConsentEngine.getInstance();
  const [trackingState, setTrackingState] = useState<MasterConsentState>(() =>
    consentEngine.getState()
  );

  useEffect(() => {
    setTrackingState(consentEngine.getState());
    const unsub = consentEngine.subscribe(setTrackingState);
    return () => unsub();
  }, [consentEngine]);

  const roleSkin = getRoleSkinTheme(userSession?.role);
  const activeRoleLabel = userSession?.role ? ROLE_HEADER_LABELS[userSession.role] : 'Guest';
  const isTrackingGranted = trackingState.consentStatus === 'granted';

  const initials = (userSession?.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className={`h-14 sm:h-16 ${roleSkin.headerClass} px-2.5 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-4 shrink-0 z-30 sticky top-0 transition-all duration-300 w-full max-w-full`}>
      {/* Zone 1: Mobile Navbar Drawer Trigger + Brand Wordmark */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className={`md:hidden p-1.5 rounded-lg bg-slate-950/75 border-2 ${roleSkin.sidebarBorder} text-slate-200 hover:text-white transition-colors cursor-pointer shadow-[0_6px_16px_rgba(0,0,0,0.65)]`}
            aria-label="Open navigation bar"
            title="Open navigation bar"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
        <a href="/" className="text-sm sm:text-lg font-bold tracking-tight text-white hover:text-slate-200 transition-colors whitespace-nowrap">
          M2 Schools
        </a>
      </div>

      {/* Zone 2: Active Role Name centered clearly in Header */}
      <div className="flex items-center justify-center min-w-0">
        {userSession && (
          <div
            data-testid="header-role-name"
            className={`flex items-center gap-1 sm:gap-1.5 rounded-xl px-2 sm:px-4 py-1 sm:py-1.5 border-2 font-bold text-[11px] sm:text-sm tracking-wide whitespace-nowrap shadow-[0_8px_20px_rgba(0,0,0,0.75)] ${roleSkin.roleBadge.bg} ${roleSkin.roleBadge.text} ${roleSkin.roleBadge.border}`}
          >
            <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="truncate">{activeRoleLabel}</span>
          </div>
        )}
      </div>

      {/* Zone 3: Quick M2 Master Tracking Permission + Profile Shortcut */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

        {cloudSyncActive && (
          <div
            data-testid="topbar-cloud-synced-badge"
            title={t('cloudSynced')}
            className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-semibold text-emerald-300 bg-emerald-950/70 border border-emerald-500/45 whitespace-nowrap shrink-0"
          >
            <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="hidden lg:inline">{t('cloudSynced')}</span>
          </div>
        )}

        <PWAInstallButton />

        {userSession?.role === 'super_admin' && onOpenTrackingConsent && (
          <button
            type="button"
            onClick={onOpenTrackingConsent}
            data-testid="topbar-tracking-consent-btn"
            className={`flex items-center gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold transition-all shadow-[0_6px_18px_rgba(0,0,0,0.65)] cursor-pointer whitespace-nowrap shrink-0 border-2 ${
              isTrackingGranted
                ? 'bg-emerald-950/75 hover:bg-emerald-900/80 border-emerald-400/55 text-emerald-200'
                : 'bg-amber-950/75 hover:bg-amber-900/80 border-amber-400/60 text-amber-200'
            }`}
            title="Manage M2 AI Master tracking and Father API address"
          >
            {isTrackingGranted ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
            <span className="hidden lg:inline">
              {isTrackingGranted ? 'Master Sync' : 'M2 Tracking Setup'}
            </span>
          </button>
        )}

        {userSession && onOpenProfile && (
          <button
            type="button"
            onClick={onOpenProfile}
            className={`flex items-center gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold text-slate-100 hover:text-white bg-slate-950/75 hover:bg-slate-900 border-2 ${roleSkin.sidebarBorder} transition-all shadow-[0_6px_18px_rgba(0,0,0,0.65)] cursor-pointer whitespace-nowrap`}
            title={userSession.profileUpdatedAt ? 'Open My Profile' : 'Create Your Profile'}
          >
            {userSession.avatarUrl ? (
              <img
                src={userSession.avatarUrl}
                alt={userSession.fullName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-md object-cover border border-sky-400/60 shrink-0"
              />
            ) : (
              <span className="w-5 h-5 rounded-md bg-slate-800 border border-slate-600 flex items-center justify-center text-[10px] font-bold text-white shrink-0">
                {initials || <UserCircle className="w-3.5 h-3.5 text-sky-400" />}
              </span>
            )}
            <span className="hidden sm:inline">
              {userSession.profileUpdatedAt ? t('profile') : t('createProfile')}
            </span>
          </button>
        )}
      </div>
    </header>
  );
};
