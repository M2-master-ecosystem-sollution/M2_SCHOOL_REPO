/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * MOD-01: Central Dashboard Dispatcher
 * Multi-Tenant Role-Isolated Dashboards (CMD-009A)
 * Strict access-controlled routing to dedicated role views:
 * - Super Admin
 * - School Admin
 * - Head Teacher
 * - Teacher
 * - Bursar
 * - Registrar
 * - Student
 */

import React from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import { SchoolAdminDashboard } from './components/SchoolAdminDashboard';
import { HeadTeacherDashboard } from './components/HeadTeacherDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { BursarDashboard } from './components/BursarDashboard';
import { RegistrarDashboard } from './components/RegistrarDashboard';
import { ClerkDashboard } from './components/ClerkDashboard';
import { SchoolOosDashboard } from './components/SchoolOosDashboard';
import { StudentDashboardView } from './components/StudentDashboardView';
import { ShieldAlert, Lock } from 'lucide-react';

interface DashboardModuleProps {
  onNavigateToModule?: (moduleId: string) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({ onNavigateToModule }) => {
  const { userSession, activeTenant } = useM2Core();

  const handleNavigate = (moduleId: string) => {
    if (onNavigateToModule) {
      onNavigateToModule(moduleId);
    }
  };

  if (!userSession) {
    return (
      <div className="p-8 text-center space-y-4 m2-glass-card rounded-2xl border border-rose-500/30 max-w-md mx-auto my-12">
        <Lock className="w-10 h-10 text-rose-400 mx-auto" />
        <h3 className="text-base font-bold text-white">Authentication Required</h3>
        <p className="text-xs text-slate-300">
          Please log in to access your role-authorized institutional dashboard.
        </p>
      </div>
    );
  }

  // Authoritative Role Dispatch (trusted backend role resolved via session cookie)
  switch (userSession.role) {
    case 'super_admin':
      return <SuperAdminDashboard onNavigateToModule={handleNavigate} />;

    case 'school_admin':
      return <SchoolAdminDashboard onNavigateToModule={handleNavigate} />;

    case 'head_teacher':
      return <HeadTeacherDashboard onNavigateToModule={handleNavigate} />;

    case 'teacher':
      return <TeacherDashboard onNavigateToModule={handleNavigate} />;

    case 'bursar':
      return <BursarDashboard onNavigateToModule={handleNavigate} />;

    case 'registrar':
      return <RegistrarDashboard onNavigateToModule={handleNavigate} />;

    case 'student':
      return <StudentDashboardView onNavigateToModule={handleNavigate} />;

    case 'clerk':
      return <ClerkDashboard onNavigateToModule={handleNavigate} />;

    case 'school_oos':
      return <SchoolOosDashboard onNavigateToModule={handleNavigate} />;

    default:
      return (
        <div className="p-8 text-center space-y-4 m2-glass-card rounded-2xl border border-rose-500/40 max-w-lg mx-auto my-12">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h3 className="text-base font-bold text-white">Unauthorized Role Context</h3>
          <p className="text-xs text-slate-300">
            Your role (<span className="font-mono text-rose-300">{userSession.role}</span>) does not have an authorized dashboard view assigned for tenant{' '}
            <span className="font-bold text-white">{activeTenant.name}</span>.
          </p>
        </div>
      );
  }
};
