/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Navigation Sidebar
 * Strict Role-Based Navigation & Module Filtering
 * Includes locked, unscrollable Green Refresh and Red Exit buttons at the bottom of the navbar.
 */

import React, { useEffect, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { ModuleId } from '../../core/types';
import {
  LayoutDashboard,
  Users,
  Calendar,
  UserPlus,
  Award,
  MessageSquare,
  ShieldCheck,
  GraduationCap,
  LogOut,
  Archive,
  ArrowUpCircle,
  UserCircle,
  RefreshCw,
  BookOpen,
  Puzzle,
  LocateFixed,
  KeyRound,
  Wallet,
  Banknote,
  CreditCard,
  Laptop,
  CalendarDays,
  MessageCircle,
  Package,
  BedDouble,
  Boxes,
  ClipboardList,
  ShoppingCart,
  Wrench,
  CalendarCheck,
  BarChart3,
} from 'lucide-react';
import { getRoleSkinTheme } from '../../core/theme-skins';
import { canRoleChangeOwnPassword } from '../../core/identity-engine';

interface NavigationSidebarProps {
  activeModuleId: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  onOpenPasswordModal?: () => void;
  onOpenProfile?: () => void;
  onRefreshApp?: () => void;
  isRefreshing?: boolean;
}

export const MODULE_ICONS: Record<string, React.ElementType> = {
  'MOD-01': LayoutDashboard,
  'MOD-02': Users,
  'MOD-03': Calendar,
  'MOD-04': UserPlus,
  'MOD-05': Award,
  'MOD-06': MessageSquare,
  'MOD-07': ShieldCheck,
  'MOD-08': GraduationCap,
  'MOD-10': Archive,
  'MOD-11': ArrowUpCircle,
  'MOD-12': UserCircle,
  'MOD-13': BookOpen,
  'MOD-14': LocateFixed,
  'MOD-15': Users,
  'MOD-16': Wallet,
  'MOD-17': Banknote,
  'MOD-18': CreditCard,
  'MOD-19': Laptop,
  'MOD-20': CalendarDays,
  'MOD-21': MessageCircle,
  'MOD-22': Package,
  'MOD-23': BedDouble,
  'MOD-24': Boxes,
  'MOD-25': ClipboardList,
  'MOD-26': ShoppingCart,
  'MOD-27': Wrench,
  'MOD-28': CalendarCheck,
  'MOD-29': BarChart3,
  'MOD-30': CreditCard,
};

export const NavigationSidebar: React.FC<NavigationSidebarProps> = ({
  activeModuleId,
  onSelectModule,
  onOpenPasswordModal,
  onOpenProfile,
  onRefreshApp,
  isRefreshing = false,
}) => {
  const { modules, userSession, permissionEngine, activeTenant, logout, chatEngine } = useM2Core();
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  useEffect(() => {
    if (!userSession || userSession.role === 'student' || !permissionEngine.canAccessChatModule(userSession)) {
      setUnreadChatCount(0);
      return;
    }
    const syncUnread = () => {
      setUnreadChatCount(chatEngine.getTotalUnreadCount(userSession, activeTenant.id));
    };
    syncUnread();
    const unsub = chatEngine.subscribe(syncUnread);
    return () => unsub();
  }, [chatEngine, permissionEngine, userSession, activeTenant.id]);

  const roleSkin = getRoleSkinTheme(userSession?.role);

  // Strict role-filtered authorized modules list
  const authorizedModules = modules.filter((mod) =>
    permissionEngine.canAccessModule(mod.id, userSession, activeTenant.id)
  );

  // Separate MOD-07 (Admin Management) if authorized to position at the bottom of modules list
  const standardModules = authorizedModules.filter((m) => m.id !== 'MOD-07');
  const adminModule = authorizedModules.find((m) => m.id === 'MOD-07');

  const userInitials = (userSession?.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const compactList = standardModules.length > 7;

  return (
    <aside className={`w-full md:w-44 lg:w-48 min-w-0 ${roleSkin.sidebarClass} text-slate-300 flex flex-col flex-shrink-0 h-full overflow-hidden select-none transition-all duration-300`}>
      {/* Locked Navbar Container with Height-Adaptive & Scroll-Safe Module Items */}
      <div className="m2-sidebar-container flex-1 py-2 px-1.5 lg:px-2 overflow-hidden flex flex-col justify-between min-h-0 gap-1.5">
        <div className={`${compactList ? 'space-y-1' : 'space-y-1.5'} flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar pb-1`}>

          {standardModules.map((mod) => {
            const Icon = MODULE_ICONS[mod.id] || (mod.isCustom ? Puzzle : LayoutDashboard);
            const isActive = activeModuleId === mod.id;
            const isInstalled = mod.status === 'installed';
            const showUnreadBadge = mod.id === 'MOD-06' && unreadChatCount > 0;

            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  if (isInstalled) {
                    onSelectModule(mod.id);
                  }
                }}
                className={`m2-sidebar-item w-full flex items-center justify-between px-1.5 lg:px-2 ${
                  compactList ? 'py-1' : 'py-1.5'
                } rounded-lg text-[11px] font-medium transition-all duration-150 text-left group cursor-pointer ${
                  isActive
                    ? `${roleSkin.activeModuleClass} font-semibold border-2 border-black ring-1 ring-white/35 shadow-[0_6px_14px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.2)]`
                    : isInstalled
                    ? 'bg-black/15 text-white/95 hover:bg-black/30 hover:text-white border-2 border-black/85 hover:border-black shadow-[0_4px_10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] hover:shadow-[0_6px_14px_rgba(0,0,0,0.75)]'
                    : 'bg-black/10 text-white/65 opacity-80 hover:opacity-100 hover:bg-black/25 border-2 border-black/60 shadow-[0_3px_8px_rgba(0,0,0,0.45)]'
                }`}
              >
                <div className="flex items-center gap-1.5 lg:gap-2 min-w-0 flex-1">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                      isActive ? 'text-white' : 'text-white/85 group-hover:text-white'
                    }`}
                  />
                  <span className="truncate">{mod.displayName || mod.currentName}</span>
                </div>

                {showUnreadBadge ? (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-slate-950 font-bold text-[10px] flex items-center justify-center shrink-0 shadow-sm">
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                ) : !isInstalled ? (
                  <span className="text-[10px] text-amber-300/80 shrink-0">
                    {mod.status === 'planned' ? 'Planned' : 'Off'}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* MOD-07 Admin Management (Pinned at bottom of modules list if authorized) */}
        {adminModule && (
          <div className={`pt-1.5 border-t-2 ${roleSkin.sidebarBorder} shrink-0`}>
            {(() => {
              const Icon = MODULE_ICONS[adminModule.id] || ShieldCheck;
              const isActive = activeModuleId === adminModule.id;
              const isInstalled = adminModule.status === 'installed';

              return (
                <button
                  type="button"
                  onClick={() => {
                    if (isInstalled) {
                      onSelectModule(adminModule.id);
                    }
                  }}
                  className={`m2-sidebar-item w-full flex items-center justify-between px-1.5 lg:px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all duration-150 text-left group cursor-pointer ${
                    isActive
                      ? `${roleSkin.activeModuleClass} font-semibold border-2 border-black ring-1 ring-white/35 shadow-[0_6px_14px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.2)]`
                      : isInstalled
                      ? 'bg-black/15 text-white/95 hover:bg-black/30 hover:text-white border-2 border-black/85 hover:border-black shadow-[0_4px_10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)] hover:shadow-[0_6px_14px_rgba(0,0,0,0.75)]'
                      : 'bg-black/10 text-white/65 opacity-80 hover:opacity-100 hover:bg-black/25 border-2 border-black/60 shadow-[0_3px_8px_rgba(0,0,0,0.45)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 lg:gap-2 min-w-0 flex-1">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                        isActive ? 'text-white' : 'text-white/85 group-hover:text-white'
                      }`}
                    />
                    <span className="truncate">{adminModule.displayName || adminModule.currentName}</span>
                  </div>
                </button>
              );
            })()}
          </div>
        )}
      </div>

      {/* LOCKED & UNSCROLLABLE NAVBAR BOTTOM: Profile Quick Card + Green Refresh & Red Exit */}
      {userSession && (
        <div className={`m2-sidebar-footer p-2 border-t-2 ${roleSkin.sidebarBorder} bg-black/20 text-xs shrink-0 flex flex-col gap-1.5`}>
          <button
            type="button"
            onClick={() => (onOpenProfile ? onOpenProfile() : onSelectModule('MOD-12'))}
            className="w-full flex items-center gap-2 text-left rounded-lg p-1.5 bg-slate-950/75 hover:bg-slate-950 border-2 border-black/85 shadow-[0_4px_10px_rgba(0,0,0,0.6)] transition-colors cursor-pointer"
            title="Open My Profile"
          >
            {userSession.avatarUrl ? (
              <img
                src={userSession.avatarUrl}
                alt={userSession.fullName}
                referrerPolicy="no-referrer"
                className="m2-sidebar-avatar w-7 h-7 rounded-lg object-cover border border-sky-400/50 shrink-0"
              />
            ) : (
              <div className="m2-sidebar-avatar w-7 h-7 rounded-lg bg-slate-950 border border-slate-700 flex items-center justify-center text-white font-bold text-[10px] shrink-0">
                {userInitials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-white font-semibold truncate text-[11px]">{userSession.fullName}</div>
              <div className="text-[10px] capitalize font-medium truncate text-slate-300">
                {userSession.role.replace('_', ' ')}
              </div>
            </div>
          </button>

          {canRoleChangeOwnPassword(userSession.role) && onOpenPasswordModal && (
            <button
              type="button"
              onClick={onOpenPasswordModal}
              data-testid="sidebar-change-password-btn"
              className="w-full flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-slate-900/85 hover:bg-slate-800 border border-sky-400/30 text-sky-200 font-semibold text-[10px] transition-colors cursor-pointer"
              title="Change Administrator Password"
            >
              <KeyRound className="w-3 h-3 text-sky-400 shrink-0" />
              <span className="truncate">Password</span>
            </button>
          )}

          {/* Locked Unscrollable Green Refresh & Red Exit Buttons */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onRefreshApp && onRefreshApp()}
              disabled={isRefreshing}
              className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/70 text-white font-bold text-[11px] shadow-[0_6px_16px_rgba(16,185,129,0.35)] transition-all cursor-pointer disabled:opacity-75 whitespace-nowrap"
              title="Refresh and optimize application"
            >
              <RefreshCw className={`w-3 h-3 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? '...' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={logout}
              className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 border border-rose-300/70 text-white font-bold text-[11px] shadow-[0_6px_16px_rgba(225,29,72,0.38)] transition-all cursor-pointer whitespace-nowrap"
              title="Exit to authentication page"
            >
              <LogOut className="w-3 h-3 shrink-0" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
