/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2UniversalIconSystem
 * Centralized icon registry & consistent visual container for all M2 Schools role dashboards.
 */

import React from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowUpCircle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Building2,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CreditCard,
  Database,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  Home,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  UserCheck,
  UserCircle,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';

export type M2IconName =
  | 'activity'
  | 'alert'
  | 'archive'
  | 'attendance'
  | 'award'
  | 'analytics'
  | 'bell'
  | 'book'
  | 'bot'
  | 'building'
  | 'calendar'
  | 'check'
  | 'clipboardCheck'
  | 'clipboardList'
  | 'clock'
  | 'creditCard'
  | 'database'
  | 'dollar'
  | 'fileSpreadsheet'
  | 'fileText'
  | 'globe'
  | 'graduationCap'
  | 'home'
  | 'key'
  | 'layers'
  | 'layout'
  | 'lock'
  | 'message'
  | 'plus'
  | 'printer'
  | 'receipt'
  | 'refresh'
  | 'server'
  | 'settings'
  | 'shield'
  | 'shieldCheck'
  | 'sparkles'
  | 'trendingUp'
  | 'update'
  | 'upload'
  | 'userCheck'
  | 'userCircle'
  | 'userPlus'
  | 'users'
  | 'wallet';

export const M2_ICON_REGISTRY: Record<M2IconName, React.ElementType> = {
  activity: Activity,
  alert: AlertTriangle,
  archive: Archive,
  attendance: CalendarCheck,
  award: Award,
  analytics: BarChart3,
  bell: Bell,
  book: BookOpen,
  bot: Bot,
  building: Building2,
  calendar: Calendar,
  check: CheckCircle2,
  clipboardCheck: ClipboardCheck,
  clipboardList: ClipboardList,
  clock: Clock,
  creditCard: CreditCard,
  database: Database,
  dollar: DollarSign,
  fileSpreadsheet: FileSpreadsheet,
  fileText: FileText,
  globe: Globe,
  graduationCap: GraduationCap,
  home: Home,
  key: KeyRound,
  layers: Layers,
  layout: LayoutDashboard,
  lock: Lock,
  message: MessageSquare,
  plus: Plus,
  printer: Printer,
  receipt: Receipt,
  refresh: RefreshCw,
  server: Server,
  settings: Settings,
  shield: Shield,
  shieldCheck: ShieldCheck,
  sparkles: Sparkles,
  trendingUp: TrendingUp,
  update: ArrowUpCircle,
  upload: Upload,
  userCheck: UserCheck,
  userCircle: UserCircle,
  userPlus: UserPlus,
  users: Users,
  wallet: Wallet,
};

interface M2UniversalIconProps {
  name: M2IconName;
  className?: string;
  strokeWidth?: number;
}

export const M2UniversalIcon: React.FC<M2UniversalIconProps> = ({
  name,
  className = 'w-4 h-4',
  strokeWidth = 2,
}) => {
  const Icon = M2_ICON_REGISTRY[name] || LayoutDashboard;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
};

interface M2UniversalIconSystemProps {
  name: M2IconName;
  size?: 'sm' | 'md' | 'lg';
  toneClassName?: string;
  iconClassName?: string;
}

const SIZE_MAP = {
  sm: { box: 'w-8 h-8 rounded-lg', icon: 'w-4 h-4' },
  md: { box: 'w-10 h-10 rounded-xl', icon: 'w-5 h-5' },
  lg: { box: 'w-12 h-12 rounded-xl', icon: 'w-6 h-6' },
};

export const M2UniversalIconSystem: React.FC<M2UniversalIconSystemProps> = ({
  name,
  size = 'md',
  toneClassName = 'bg-sky-950/60 border border-sky-400/35 text-sky-300',
  iconClassName = '',
}) => {
  const dims = SIZE_MAP[size];
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 transition-colors ${dims.box} ${toneClassName}`}
    >
      <M2UniversalIcon name={name} className={`${dims.icon} ${iconClassName}`} />
    </span>
  );
};
