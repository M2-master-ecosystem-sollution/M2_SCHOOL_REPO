/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools — Universal Dashboard Design System Components
 * Dark navy glassmorphism, electric blue/cyan accents, dynamic skin-compatible color tokens,
 * zero-pill metadata discipline, and layout invariance across all skins and viewports.
 */

import React from 'react';
import { ArrowRight, ArrowUpRight, Bell, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { RoleSkinColor, RoleSkinTheme } from '../../../core/theme-skins';
import { M2IconName, M2UniversalIcon, M2UniversalIconSystem } from './M2UniversalIconSystem';

export interface SkinVisualTokens {
  accentText: string;
  accentMutedText: string;
  accentBorder: string;
  subtleBorder: string;
  cardGlow: string;
  iconBox: string;
  primaryButton: string;
  secondaryButton: string;
  heroGradient: string;
  divider: string;
  highlightSurface: string;
}

const SKIN_TOKEN_MAP: Record<RoleSkinColor, SkinVisualTokens> = {
  red: {
    accentText: 'text-rose-300',
    accentMutedText: 'text-rose-400',
    accentBorder: 'border-rose-400/45',
    subtleBorder: 'border-rose-500/25',
    cardGlow: 'hover:border-rose-400/55 hover:shadow-[0_14px_34px_-10px_rgba(244,63,94,0.28)]',
    iconBox: 'bg-rose-950/70 border border-rose-400/40 text-rose-300',
    primaryButton:
      'bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 border border-rose-300/60 text-white shadow-[0_8px_20px_-6px_rgba(244,63,94,0.5)]',
    secondaryButton:
      'bg-slate-950/75 hover:bg-slate-900 border border-rose-500/35 text-rose-100',
    heroGradient: 'bg-gradient-to-br from-rose-950/45 via-slate-950/85 to-[#040c1f]/95',
    divider: 'border-rose-500/20',
    highlightSurface: 'bg-rose-950/25 border-rose-500/25',
  },
  blue: {
    accentText: 'text-cyan-300',
    accentMutedText: 'text-sky-400',
    accentBorder: 'border-sky-400/45',
    subtleBorder: 'border-sky-500/25',
    cardGlow: 'hover:border-cyan-400/55 hover:shadow-[0_14px_34px_-10px_rgba(56,189,248,0.28)]',
    iconBox: 'bg-sky-950/70 border border-sky-400/40 text-cyan-300',
    primaryButton:
      'bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 border border-cyan-300/60 text-white shadow-[0_8px_20px_-6px_rgba(56,189,248,0.45)]',
    secondaryButton:
      'bg-slate-950/75 hover:bg-slate-900 border border-sky-500/35 text-sky-100',
    heroGradient: 'bg-gradient-to-br from-blue-950/50 via-slate-950/85 to-[#030d24]/95',
    divider: 'border-sky-500/20',
    highlightSurface: 'bg-sky-950/25 border-sky-500/25',
  },
  green: {
    accentText: 'text-emerald-300',
    accentMutedText: 'text-emerald-400',
    accentBorder: 'border-emerald-300/55',
    subtleBorder: 'border-emerald-500/25',
    cardGlow: 'hover:border-emerald-300/60 hover:shadow-[0_14px_34px_-10px_rgba(16,185,129,0.3)]',
    iconBox: 'bg-emerald-950/70 border border-emerald-300/45 text-emerald-300',
    primaryButton:
      'bg-gradient-to-r from-emerald-500 to-emerald-700 hover:from-emerald-400 hover:to-emerald-600 border border-emerald-200/70 text-white shadow-[0_8px_20px_-6px_rgba(16,185,129,0.5)]',
    secondaryButton:
      'bg-slate-950/75 hover:bg-slate-900 border border-emerald-400/40 text-emerald-100',
    heroGradient: 'bg-gradient-to-br from-emerald-950/45 via-slate-950/85 to-[#021c15]/95',
    divider: 'border-emerald-500/20',
    highlightSurface: 'bg-emerald-950/25 border-emerald-500/25',
  },
  cyan: {
    accentText: 'text-cyan-300',
    accentMutedText: 'text-cyan-400',
    accentBorder: 'border-cyan-300/55',
    subtleBorder: 'border-cyan-500/25',
    cardGlow: 'hover:border-cyan-300/60 hover:shadow-[0_14px_34px_-10px_rgba(6,182,212,0.3)]',
    iconBox: 'bg-cyan-950/70 border border-cyan-300/45 text-cyan-300',
    primaryButton:
      'bg-gradient-to-r from-cyan-600 to-teal-700 hover:from-cyan-500 hover:to-teal-600 border border-cyan-200/70 text-white shadow-[0_8px_20px_-6px_rgba(6,182,212,0.5)]',
    secondaryButton:
      'bg-slate-950/75 hover:bg-slate-900 border border-cyan-400/40 text-cyan-100',
    heroGradient: 'bg-gradient-to-br from-cyan-950/45 via-slate-950/85 to-[#06202a]/95',
    divider: 'border-cyan-500/20',
    highlightSurface: 'bg-cyan-950/25 border-cyan-500/25',
  },
  purple: {
    accentText: 'text-purple-300',
    accentMutedText: 'text-violet-400',
    accentBorder: 'border-purple-400/45',
    subtleBorder: 'border-purple-500/25',
    cardGlow: 'hover:border-purple-400/55 hover:shadow-[0_14px_34px_-10px_rgba(168,85,247,0.28)]',
    iconBox: 'bg-purple-950/70 border border-purple-400/40 text-purple-300',
    primaryButton:
      'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 border border-purple-300/60 text-white shadow-[0_8px_20px_-6px_rgba(168,85,247,0.5)]',
    secondaryButton:
      'bg-slate-950/75 hover:bg-slate-900 border border-purple-500/35 text-purple-100',
    heroGradient: 'bg-gradient-to-br from-purple-950/45 via-slate-950/85 to-[#070720]/95',
    divider: 'border-purple-500/20',
    highlightSurface: 'bg-purple-950/25 border-purple-500/25',
  },
  yellow: {
    accentText: 'text-amber-300',
    accentMutedText: 'text-amber-400',
    accentBorder: 'border-amber-400/45',
    subtleBorder: 'border-amber-500/25',
    cardGlow: 'hover:border-amber-400/55 hover:shadow-[0_14px_34px_-10px_rgba(245,158,11,0.26)]',
    iconBox: 'bg-amber-950/70 border border-amber-400/40 text-amber-300',
    primaryButton:
      'bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 border border-amber-300/60 text-slate-950 font-bold shadow-[0_8px_20px_-6px_rgba(245,158,11,0.45)]',
    secondaryButton:
      'bg-slate-950/75 hover:bg-slate-900 border border-amber-500/35 text-amber-100',
    heroGradient: 'bg-gradient-to-br from-amber-950/40 via-slate-950/85 to-[#0a0903]/95',
    divider: 'border-amber-500/20',
    highlightSurface: 'bg-amber-950/20 border-amber-500/25',
  },
};

export function getSkinVisualTokens(roleSkin: RoleSkinTheme): SkinVisualTokens {
  return SKIN_TOKEN_MAP[roleSkin.color] || SKIN_TOKEN_MAP.blue;
}

/* -------------------------------------------------------------------------- */
/* M2DashboardHeader                                                          */
/* -------------------------------------------------------------------------- */

interface M2DashboardHeaderProps {
  roleLabel: string;
  title: string;
  subtitle?: string;
  icon: M2IconName;
  roleSkin: RoleSkinTheme;
  actions?: React.ReactNode;
}

export const M2DashboardHeader: React.FC<M2DashboardHeaderProps> = ({
  roleLabel,
  title,
  subtitle,
  icon,
  roleSkin,
  actions,
}) => {
  const tokens = getSkinVisualTokens(roleSkin);
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
      <div className="flex items-center gap-3 min-w-0">
        <M2UniversalIconSystem name={icon} size="md" toneClassName={tokens.iconBox} />
        <div className="min-w-0">
          <p className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${tokens.accentMutedText}`}>
            {roleLabel}
          </p>
          <h2 className="text-base sm:text-lg font-bold text-white tracking-tight truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-slate-400 truncate mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* M2WelcomeCard                                                              */
/* -------------------------------------------------------------------------- */

export interface M2WelcomeMetaItem {
  label: string;
  value: string;
}

interface M2WelcomeCardProps {
  roleLabel: string;
  greetingName: string;
  institutionName: string;
  identifierText?: string;
  avatarUrl?: string;
  icon: M2IconName;
  roleSkin: RoleSkinTheme;
  meta?: M2WelcomeMetaItem[];
  primaryActions?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const M2WelcomeCard: React.FC<M2WelcomeCardProps> = ({
  roleLabel,
  greetingName,
  institutionName,
  identifierText,
  avatarUrl,
  icon,
  roleSkin,
  meta = [],
  primaryActions,
  rightSlot,
}) => {
  const tokens = getSkinVisualTokens(roleSkin);
  const initials = (greetingName || 'M2')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <section
      data-testid="m2-welcome-card"
      className={`rounded-2xl border ${tokens.accentBorder} ${tokens.heroGradient} backdrop-blur-xl p-4 sm:p-6 shadow-[0_18px_42px_-12px_rgba(0,0,0,0.88)] transition-colors duration-300`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={greetingName}
              referrerPolicy="no-referrer"
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border ${tokens.accentBorder} shrink-0 shadow-lg`}
            />
          ) : (
            <div
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl ${tokens.iconBox} flex items-center justify-center font-bold text-base shrink-0 shadow-lg`}
            >
              {initials || <M2UniversalIcon name={icon} className="w-6 h-6" />}
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className={`font-semibold tracking-wide uppercase ${tokens.accentText}`}>
                {roleLabel}
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-slate-300 font-medium truncate">{institutionName}</span>
            </div>

            <h2 className="text-lg sm:text-2xl font-bold text-white tracking-tight truncate">
              {greetingName}
            </h2>

            {(identifierText || meta.length > 0) && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-300">
                {identifierText && (
                  <span className="font-mono text-slate-200">{identifierText}</span>
                )}
                {meta.map((item, idx) => (
                  <React.Fragment key={item.label}>
                    {(identifierText || idx > 0) && (
                      <span className="text-slate-600" aria-hidden="true">·</span>
                    )}
                    <span className="text-slate-400">
                      {item.label}: <strong className="text-slate-100 font-semibold">{item.value}</strong>
                    </span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>

        {(primaryActions || rightSlot) && (
          <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
            {rightSlot}
            {primaryActions && (
              <div className="flex flex-wrap items-center gap-2">{primaryActions}</div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* M2StatisticsGrid                                                           */
/* -------------------------------------------------------------------------- */

export interface M2StatItem {
  id: string;
  label: string;
  value: string | number;
  detail?: string;
  icon: M2IconName;
  tone?: 'default' | 'emerald' | 'amber' | 'rose' | 'cyan';
  onClick?: () => void;
  testId?: string;
}

const STAT_TONE_CLASSES: Record<NonNullable<M2StatItem['tone']>, { value: string; icon: string }> = {
  default: {
    value: 'text-white',
    icon: 'bg-slate-900/90 border border-slate-700/80 text-sky-300',
  },
  emerald: {
    value: 'text-emerald-300',
    icon: 'bg-emerald-950/70 border border-emerald-500/35 text-emerald-300',
  },
  amber: {
    value: 'text-amber-300',
    icon: 'bg-amber-950/70 border border-amber-500/35 text-amber-300',
  },
  rose: {
    value: 'text-rose-300',
    icon: 'bg-rose-950/70 border border-rose-500/35 text-rose-300',
  },
  cyan: {
    value: 'text-cyan-300',
    icon: 'bg-cyan-950/70 border border-cyan-500/35 text-cyan-300',
  },
};

interface M2StatisticsGridProps {
  items: M2StatItem[];
  roleSkin: RoleSkinTheme;
  columnsClassName?: string;
}

export const M2StatisticsGrid: React.FC<M2StatisticsGridProps> = ({
  items,
  roleSkin,
  columnsClassName = 'grid-cols-2 lg:grid-cols-4',
}) => {
  const tokens = getSkinVisualTokens(roleSkin);

  return (
    <section
      data-testid="m2-statistics-grid"
      aria-label="Dashboard statistics"
      className={`grid ${columnsClassName} gap-3 sm:gap-3.5`}
    >
      {items.map((item) => {
        const tone = STAT_TONE_CLASSES[item.tone || 'default'];
        const interactive = typeof item.onClick === 'function';
        const Tag = interactive ? 'button' : 'div';

        return (
          <Tag
            key={item.id}
            type={interactive ? 'button' : undefined}
            onClick={item.onClick}
            data-testid={item.testId}
            className={`m2-glass-card rounded-xl border ${tokens.subtleBorder} ${tokens.cardGlow} p-3.5 sm:p-4 text-left flex flex-col justify-between gap-2 min-w-0 transition-all duration-200 ${
              interactive ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-400 leading-snug line-clamp-2">
                {item.label}
              </span>
              <M2UniversalIconSystem
                name={item.icon}
                size="sm"
                toneClassName={item.tone ? tone.icon : tokens.iconBox}
              />
            </div>

            <div className="min-w-0">
              <div className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums tracking-tight truncate ${tone.value}`}>
                {item.value}
              </div>
              {item.detail && (
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">{item.detail}</p>
              )}
            </div>
          </Tag>
        );
      })}
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* M2QuickActions                                                             */
/* -------------------------------------------------------------------------- */

export interface M2QuickActionItem {
  id: string;
  label: string;
  description?: string;
  icon: M2IconName;
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: string;
  variant?: 'primary' | 'default';
  testId?: string;
}

interface M2QuickActionsProps {
  title?: string;
  actions: M2QuickActionItem[];
  roleSkin: RoleSkinTheme;
  columnsClassName?: string;
}

export const M2QuickActions: React.FC<M2QuickActionsProps> = ({
  title = 'Quick Actions',
  actions,
  roleSkin,
  columnsClassName = 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
}) => {
  const tokens = getSkinVisualTokens(roleSkin);

  return (
    <section
      data-testid="m2-quick-actions"
      aria-label={title}
      className="space-y-3"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-white tracking-tight">{title}</h3>
      </div>

      <div className={`grid ${columnsClassName} gap-2.5 sm:gap-3`}>
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            disabled={action.disabled}
            data-testid={action.testId}
            title={action.disabled && action.disabledReason ? action.disabledReason : action.label}
            onClick={action.onClick}
            className={`group rounded-xl p-3 sm:p-3.5 text-left border transition-all duration-200 flex flex-col justify-between gap-2.5 min-h-[76px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              action.disabled
                ? 'bg-slate-950/50 border-slate-800/80 text-slate-500 cursor-not-allowed opacity-70'
                : action.variant === 'primary'
                ? `${tokens.highlightSurface} ${tokens.cardGlow} text-white cursor-pointer`
                : `bg-slate-950/65 hover:bg-slate-900/80 border-slate-800/90 ${tokens.cardGlow} text-slate-100 cursor-pointer`
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <M2UniversalIconSystem
                name={action.disabled ? 'lock' : action.icon}
                size="sm"
                toneClassName={
                  action.disabled
                    ? 'bg-slate-900 border border-slate-700 text-slate-500'
                    : tokens.iconBox
                }
              />
              {!action.disabled && (
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-white transition-colors shrink-0" />
              )}
            </div>

            <div className="min-w-0">
              <div className="text-xs font-semibold leading-snug truncate">{action.label}</div>
              {action.description && (
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {action.disabled && action.disabledReason
                    ? action.disabledReason
                    : action.description}
                </div>
              )}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* M2RecentActivities                                                         */
/* -------------------------------------------------------------------------- */

export interface M2ActivityItem {
  id: string;
  title: string;
  meta: string;
  timestamp?: string;
  icon?: M2IconName;
  tone?: 'info' | 'success' | 'warning';
  onClick?: () => void;
}

interface M2RecentActivitiesProps {
  title?: string;
  items: M2ActivityItem[];
  emptyMessage?: string;
  roleSkin: RoleSkinTheme;
  actionLabel?: string;
  onAction?: () => void;
}

export const M2RecentActivities: React.FC<M2RecentActivitiesProps> = ({
  title = 'Recent Activities',
  items,
  emptyMessage = 'No recent activities recorded yet.',
  roleSkin,
  actionLabel,
  onAction,
}) => {
  const tokens = getSkinVisualTokens(roleSkin);

  return (
    <section
      data-testid="m2-recent-activities"
      className={`m2-glass-card rounded-xl border ${tokens.subtleBorder} p-4 sm:p-5 space-y-3`}
    >
      <div className={`flex items-center justify-between gap-2 pb-2.5 border-b ${tokens.divider}`}>
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <M2UniversalIcon name="activity" className={`w-4 h-4 ${tokens.accentMutedText}`} />
          <span>{title}</span>
        </h3>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className={`text-xs font-medium ${tokens.accentText} hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap`}
          >
            <span>{actionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-400 py-4 text-center">{emptyMessage}</p>
      ) : (
        <div className="divide-y divide-slate-800/70">
          {items.map((item) => {
            const dotClass =
              item.tone === 'success'
                ? 'text-emerald-400'
                : item.tone === 'warning'
                ? 'text-amber-400'
                : tokens.accentMutedText;
            const Wrapper = item.onClick ? 'button' : 'div';
            return (
              <Wrapper
                key={item.id}
                type={item.onClick ? 'button' : undefined}
                onClick={item.onClick}
                className={`w-full py-2.5 flex items-start justify-between gap-3 text-left ${
                  item.onClick ? 'hover:bg-slate-900/45 rounded-lg px-1.5 -mx-1.5 cursor-pointer transition-colors' : ''
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <M2UniversalIcon
                    name={item.icon || 'check'}
                    className={`w-4 h-4 mt-0.5 shrink-0 ${dotClass}`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{item.meta}</div>
                  </div>
                </div>
                {item.timestamp && (
                  <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
                    {item.timestamp}
                  </span>
                )}
              </Wrapper>
            );
          })}
        </div>
      )}
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* M2NotificationPanel                                                        */
/* -------------------------------------------------------------------------- */

export interface M2NotificationItem {
  id: string;
  title: string;
  detail: string;
  severity?: 'info' | 'warning' | 'success';
  actionLabel?: string;
  onAction?: () => void;
}

interface M2NotificationPanelProps {
  title?: string;
  items: M2NotificationItem[];
  emptyMessage?: string;
  roleSkin: RoleSkinTheme;
}

export const M2NotificationPanel: React.FC<M2NotificationPanelProps> = ({
  title = 'Notifications & Alerts',
  items,
  emptyMessage = 'All caught up — no pending alerts.',
  roleSkin,
}) => {
  const tokens = getSkinVisualTokens(roleSkin);

  return (
    <section
      data-testid="m2-notification-panel"
      className={`m2-glass-card rounded-xl border ${tokens.subtleBorder} p-4 sm:p-5 space-y-3`}
    >
      <div className={`flex items-center justify-between gap-2 pb-2.5 border-b ${tokens.divider}`}>
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Bell className={`w-4 h-4 ${tokens.accentMutedText}`} />
          <span>{title}</span>
        </h3>
        <span className="text-[11px] text-slate-400 font-mono">
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-400 py-4 text-center">{emptyMessage}</p>
      ) : (
        <div className="divide-y divide-slate-800/70">
          {items.map((note) => {
            const Icon =
              note.severity === 'warning'
                ? AlertTriangle
                : note.severity === 'success'
                ? CheckCircle2
                : Info;
            const iconColor =
              note.severity === 'warning'
                ? 'text-amber-400'
                : note.severity === 'success'
                ? 'text-emerald-400'
                : tokens.accentMutedText;

            return (
              <div key={note.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{note.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{note.detail}</div>
                  </div>
                </div>
                {note.actionLabel && note.onAction && (
                  <button
                    type="button"
                    onClick={note.onAction}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${tokens.secondaryButton}`}
                  >
                    {note.actionLabel}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* M2RoleNavigation                                                           */
/* -------------------------------------------------------------------------- */

export interface M2RoleNavLink {
  id: string;
  label: string;
  icon: M2IconName;
  active?: boolean;
  onClick: () => void;
}

interface M2RoleNavigationProps {
  title?: string;
  links: M2RoleNavLink[];
  roleSkin: RoleSkinTheme;
}

export const M2RoleNavigation: React.FC<M2RoleNavigationProps> = ({
  title = 'Role Workspace Links',
  links,
  roleSkin,
}) => {
  const tokens = getSkinVisualTokens(roleSkin);

  return (
    <nav
      aria-label={title}
      data-testid="m2-role-navigation"
      className="flex flex-wrap items-center gap-2"
    >
      {links.map((link) => (
        <button
          key={link.id}
          type="button"
          onClick={link.onClick}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
            link.active
              ? `${tokens.primaryButton}`
              : `${tokens.secondaryButton}`
          }`}
        >
          <M2UniversalIcon name={link.icon} className="w-3.5 h-3.5 shrink-0" />
          <span>{link.label}</span>
        </button>
      ))}
    </nav>
  );
};

/* -------------------------------------------------------------------------- */
/* M2DashboardWidgets                                                         */
/* -------------------------------------------------------------------------- */

interface M2DashboardWidgetsProps {
  title?: string;
  subtitle?: string;
  icon?: M2IconName;
  roleSkin: RoleSkinTheme;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const M2DashboardWidgets: React.FC<M2DashboardWidgetsProps> = ({
  title,
  subtitle,
  icon,
  roleSkin,
  headerAction,
  children,
  className = '',
}) => {
  const tokens = getSkinVisualTokens(roleSkin);
  return (
    <section
      data-testid="m2-dashboard-widget"
      className={`m2-glass-card rounded-xl border ${tokens.subtleBorder} p-4 sm:p-5 space-y-3.5 ${className}`}
    >
      {(title || headerAction) && (
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b ${tokens.divider}`}>
          <div className="min-w-0">
            {title && (
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                {icon && (
                  <M2UniversalIcon name={icon} className={`w-4 h-4 shrink-0 ${tokens.accentMutedText}`} />
                )}
                <span className="truncate">{title}</span>
              </h3>
            )}
            {subtitle && (
              <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          {headerAction && <div className="flex flex-wrap items-center gap-2 shrink-0">{headerAction}</div>}
        </div>
      )}
      {children}
    </section>
  );
};
