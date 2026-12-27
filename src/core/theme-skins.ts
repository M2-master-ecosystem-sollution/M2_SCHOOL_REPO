/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: M2 Role Skin Theme Engine
 * CMD-010: Dynamic Role-Based Skin Customization
 *
 * Requirements (Synced with Authentication Page role button colors):
 * - Super Admin: Rose / Crimson (m2-skin-header-red / m2-skin-sidebar-red)
 * - School Admin: Blue / Indigo (m2-skin-header-blue / m2-skin-sidebar-blue)
 * - Teacher: Emerald Green (m2-skin-header-green / m2-skin-sidebar-green)
 * - Student: Amber / Gold (m2-skin-header-yellow / m2-skin-sidebar-yellow)
 * - School OOS: Cyan / Teal (m2-skin-header-cyan / m2-skin-sidebar-cyan)
 */

import { UserRole } from './types';

export type RoleSkinColor = 'red' | 'blue' | 'green' | 'cyan' | 'purple' | 'yellow';

export interface RoleSkinTheme {
  color: RoleSkinColor;
  displayName: string;
  rootClass: string;
  selectionClass: string;
  ambientPrimary: string;
  ambientSecondary: string;
  headerClass: string;
  sidebarClass: string;
  sidebarBorder: string;
  activeModuleClass: string;
  brandDotColor: string;
  brandDotShadow: string;
  roleBadge: {
    label: string;
    bg: string;
    text: string;
    border: string;
  };
  accentColorName: string;
}

export const ROLE_SKIN_MAP: Record<UserRole, RoleSkinTheme> = {
  super_admin: {
    color: 'red',
    displayName: 'Rose / Crimson (Super Admin)',
    rootClass: 'skin-red',
    selectionClass: 'selection:bg-rose-700 selection:text-white',
    ambientPrimary: 'bg-rose-600/20',
    ambientSecondary: 'bg-red-600/15',
    headerClass: 'm2-skin-header-red',
    sidebarClass: 'm2-skin-sidebar-red',
    sidebarBorder: 'border-rose-300/85',
    activeModuleClass: 'bg-rose-950/65 text-white shadow-lg shadow-rose-950/80 border-rose-200/90',
    brandDotColor: 'bg-rose-400',
    brandDotShadow: 'shadow-[0_0_12px_#f43f5e]',
    roleBadge: {
      label: 'SUPER ADMIN',
      bg: 'bg-rose-950/80',
      text: 'text-rose-100',
      border: 'border-rose-200/85',
    },
    accentColorName: 'rose',
  },
  school_admin: {
    color: 'blue',
    displayName: 'Blue / Indigo (School Admin)',
    rootClass: 'skin-blue',
    selectionClass: 'selection:bg-blue-700 selection:text-white',
    ambientPrimary: 'bg-blue-600/20',
    ambientSecondary: 'bg-indigo-500/15',
    headerClass: 'm2-skin-header-blue',
    sidebarClass: 'm2-skin-sidebar-blue',
    sidebarBorder: 'border-indigo-300/85',
    activeModuleClass: 'bg-indigo-950/65 text-white shadow-lg shadow-indigo-950/80 border-indigo-200/90',
    brandDotColor: 'bg-sky-400',
    brandDotShadow: 'shadow-[0_0_12px_#6366f1]',
    roleBadge: {
      label: 'SCHOOL ADMIN',
      bg: 'bg-indigo-950/80',
      text: 'text-indigo-100',
      border: 'border-indigo-200/85',
    },
    accentColorName: 'indigo',
  },
  teacher: {
    color: 'green',
    displayName: 'Emerald Green (Teacher)',
    rootClass: 'skin-green',
    selectionClass: 'selection:bg-emerald-700 selection:text-white',
    ambientPrimary: 'bg-emerald-600/20',
    ambientSecondary: 'bg-teal-600/15',
    headerClass: 'm2-skin-header-green',
    sidebarClass: 'm2-skin-sidebar-green',
    sidebarBorder: 'border-emerald-300/85',
    activeModuleClass: 'bg-emerald-950/65 text-white shadow-lg shadow-emerald-950/80 border-emerald-200/90',
    brandDotColor: 'bg-emerald-400',
    brandDotShadow: 'shadow-[0_0_12px_#10b981]',
    roleBadge: {
      label: 'FACULTY / TEACHER',
      bg: 'bg-emerald-950/80',
      text: 'text-emerald-100',
      border: 'border-emerald-200/85',
    },
    accentColorName: 'emerald',
  },
  student: {
    color: 'yellow',
    displayName: 'Amber / Gold (Student Portal)',
    rootClass: 'skin-yellow',
    selectionClass: 'selection:bg-amber-600 selection:text-black',
    ambientPrimary: 'bg-amber-500/20',
    ambientSecondary: 'bg-orange-500/15',
    headerClass: 'm2-skin-header-yellow',
    sidebarClass: 'm2-skin-sidebar-yellow',
    sidebarBorder: 'border-amber-200/90',
    activeModuleClass: 'bg-amber-950/65 text-white shadow-lg shadow-amber-950/80 border-amber-100/95',
    brandDotColor: 'bg-amber-300',
    brandDotShadow: 'shadow-[0_0_12px_#f59e0b]',
    roleBadge: {
      label: 'STUDENT PORTAL',
      bg: 'bg-amber-950/80',
      text: 'text-amber-100',
      border: 'border-amber-200/90',
    },
    accentColorName: 'amber',
  },
  head_teacher: {
    color: 'green',
    displayName: 'Emerald Green (Head Teacher)',
    rootClass: 'skin-green',
    selectionClass: 'selection:bg-emerald-700 selection:text-white',
    ambientPrimary: 'bg-emerald-600/20',
    ambientSecondary: 'bg-teal-600/15',
    headerClass: 'm2-skin-header-green',
    sidebarClass: 'm2-skin-sidebar-green',
    sidebarBorder: 'border-emerald-300/85',
    activeModuleClass: 'bg-emerald-950/65 text-white shadow-lg shadow-emerald-950/80 border-emerald-200/90',
    brandDotColor: 'bg-emerald-400',
    brandDotShadow: 'shadow-[0_0_12px_#10b981]',
    roleBadge: {
      label: 'HEAD TEACHER',
      bg: 'bg-emerald-950/80',
      text: 'text-emerald-100',
      border: 'border-emerald-200/85',
    },
    accentColorName: 'emerald',
  },
  bursar: {
    color: 'yellow',
    displayName: 'Amber / Gold (Bursar)',
    rootClass: 'skin-yellow',
    selectionClass: 'selection:bg-amber-600 selection:text-black',
    ambientPrimary: 'bg-amber-500/20',
    ambientSecondary: 'bg-orange-500/15',
    headerClass: 'm2-skin-header-yellow',
    sidebarClass: 'm2-skin-sidebar-yellow',
    sidebarBorder: 'border-amber-200/90',
    activeModuleClass: 'bg-amber-950/65 text-white shadow-lg shadow-amber-950/80 border-amber-100/95',
    brandDotColor: 'bg-amber-300',
    brandDotShadow: 'shadow-[0_0_12px_#f59e0b]',
    roleBadge: {
      label: 'BURSAR',
      bg: 'bg-amber-950/80',
      text: 'text-amber-100',
      border: 'border-amber-200/90',
    },
    accentColorName: 'amber',
  },
  registrar: {
    color: 'blue',
    displayName: 'Blue / Indigo (Registrar)',
    rootClass: 'skin-blue',
    selectionClass: 'selection:bg-blue-700 selection:text-white',
    ambientPrimary: 'bg-blue-600/20',
    ambientSecondary: 'bg-indigo-500/15',
    headerClass: 'm2-skin-header-blue',
    sidebarClass: 'm2-skin-sidebar-blue',
    sidebarBorder: 'border-indigo-300/85',
    activeModuleClass: 'bg-indigo-950/65 text-white shadow-lg shadow-indigo-950/80 border-indigo-200/90',
    brandDotColor: 'bg-sky-400',
    brandDotShadow: 'shadow-[0_0_12px_#6366f1]',
    roleBadge: {
      label: 'REGISTRAR',
      bg: 'bg-indigo-950/80',
      text: 'text-indigo-100',
      border: 'border-indigo-200/85',
    },
    accentColorName: 'indigo',
  },
  clerk: {
    color: 'blue',
    displayName: 'Blue / Indigo (Office Clerk)',
    rootClass: 'skin-blue',
    selectionClass: 'selection:bg-blue-700 selection:text-white',
    ambientPrimary: 'bg-blue-600/20',
    ambientSecondary: 'bg-indigo-500/15',
    headerClass: 'm2-skin-header-blue',
    sidebarClass: 'm2-skin-sidebar-blue',
    sidebarBorder: 'border-indigo-300/85',
    activeModuleClass: 'bg-indigo-950/65 text-white shadow-lg shadow-indigo-950/80 border-indigo-200/90',
    brandDotColor: 'bg-sky-400',
    brandDotShadow: 'shadow-[0_0_12px_#6366f1]',
    roleBadge: {
      label: 'OFFICE CLERK',
      bg: 'bg-indigo-950/80',
      text: 'text-indigo-100',
      border: 'border-indigo-200/85',
    },
    accentColorName: 'indigo',
  },
  school_oos: {
    color: 'cyan',
    displayName: 'Cyan / Teal (School OOS)',
    rootClass: 'skin-cyan',
    selectionClass: 'selection:bg-cyan-700 selection:text-white',
    ambientPrimary: 'bg-cyan-600/20',
    ambientSecondary: 'bg-teal-600/15',
    headerClass: 'm2-skin-header-cyan',
    sidebarClass: 'm2-skin-sidebar-cyan',
    sidebarBorder: 'border-cyan-300/90',
    activeModuleClass: 'bg-cyan-950/65 text-white shadow-lg shadow-cyan-950/80 border-cyan-200/90',
    brandDotColor: 'bg-cyan-300',
    brandDotShadow: 'shadow-[0_0_12px_#22d3ee]',
    roleBadge: {
      label: 'SCHOOL OOS',
      bg: 'bg-cyan-950/80',
      text: 'text-cyan-100',
      border: 'border-cyan-200/90',
    },
    accentColorName: 'cyan',
  },
};

export function getRoleSkinTheme(role?: UserRole): RoleSkinTheme {
  if (!role || !(role in ROLE_SKIN_MAP)) {
    return ROLE_SKIN_MAP.school_admin;
  }
  return ROLE_SKIN_MAP[role];
}
