/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Clerk Records & Data Entry Dashboard
 * Role: clerk
 * Independent home screen for school office clerks following strict RBAC & tenant isolation.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useM2Core } from '../../../hooks/useM2Core';
import { getRoleSkinTheme } from '../../../core/theme-skins';
import {
  LibraryBookRecord,
  LibraryMissingBookRequest,
  StudentRecord,
  TeacherRecord,
} from '../../../core/types';
import {
  M2ActivityItem,
  M2DashboardWidgets,
  M2NotificationItem,
  M2NotificationPanel,
  M2QuickActionItem,
  M2QuickActions,
  M2RecentActivities,
  M2RoleDashboardEngine,
  M2RoleNavLink,
  M2StatItem,
  M2StatisticsGrid,
  M2WelcomeCard,
  getSkinVisualTokens,
} from '../universal';

interface ClerkDashboardProps {
  onNavigateToModule: (moduleId: string) => void;
}

export const ClerkDashboard: React.FC<ClerkDashboardProps> = ({ onNavigateToModule }) => {
  const {
    activeTenant,
    userSession,
    dataEngine,
    libraryEngine,
    permissionEngine,
    connectivityDriver,
  } = useM2Core();
  const roleSkin = getRoleSkinTheme(userSession?.role || 'clerk');
  const tokens = getSkinVisualTokens(roleSkin);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [staff, setStaff] = useState<TeacherRecord[]>([]);
  const [books, setBooks] = useState<LibraryBookRecord[]>([]);
  const [bookRequests, setBookRequests] = useState<LibraryMissingBookRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const canRegisterStudent = permissionEngine.hasPermission(userSession?.role || 'clerk', 'students:write');
  const canReadLibrary = permissionEngine.canAccessModule('MOD-13', userSession, activeTenant.id);
  const canReadChat = permissionEngine.canAccessChatModule(userSession);
  const canReadGraduations = permissionEngine.canAccessModule('MOD-05', userSession, activeTenant.id);

  const [serverCounts, setServerCounts] = useState<{ students: number; staff: number } | null>(null);

  const loadClerkWorkspace = useCallback(async () => {
    setIsLoading(true);
    try {
      const [studentList, teacherList, dirCountsRes] = await Promise.all([
        dataEngine.getStudents(activeTenant.id),
        dataEngine.getTeachers(activeTenant.id),
        fetch(`/api/school/directory-counts?tenantId=${encodeURIComponent(activeTenant.id)}`, {
          credentials: 'include',
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      await libraryEngine.syncCatalogAndRequestsFromServer(userSession, activeTenant.id);
      setStudents(studentList);
      setStaff(teacherList);
      if (dirCountsRes?.success && dirCountsRes.counts) {
        setServerCounts({
          students: dirCountsRes.counts.students,
          staff: dirCountsRes.counts.staff,
        });
      } else {
        setServerCounts(null);
      }
      setBooks(libraryEngine.getAllBooks());
      setBookRequests(libraryEngine.getMissingBookRequests(activeTenant.id));
    } catch (err) {
      console.error('Failed to load clerk dashboard records', err);
    } finally {
      setIsLoading(false);
    }
  }, [activeTenant.id, userSession, dataEngine, libraryEngine]);

  useEffect(() => {
    void loadClerkWorkspace();
    const unsub = connectivityDriver.subscribeMany(
      [
        'student:created',
        'student:updated',
        'student:deleted',
        'teacher:created',
        'library:book_requested',
        'library:book_uploaded',
      ],
      (envelope) => {
        if (envelope.tenantId === activeTenant.id || envelope.tenantId === 'system') {
          void loadClerkWorkspace();
        }
      }
    );
    return () => unsub();
  }, [loadClerkWorkspace, connectivityDriver, activeTenant.id]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'active'),
    [students]
  );
  const pendingRegistrations = useMemo(
    () =>
      students.filter(
        (s) =>
          s.status !== 'active' && s.status !== 'graduated' ||
          !s.guardians ||
          s.guardians.length === 0
      ),
    [students]
  );
  const graduatedStudents = useMemo(
    () => students.filter((s) => s.status === 'graduated'),
    [students]
  );
  const pendingDocRequests = useMemo(
    () => bookRequests.filter((r) => r.status === 'pending' || r.status === 'ai_ready'),
    [bookRequests]
  );

  const stats: M2StatItem[] = [
    {
      id: 'registered-students',
      label: 'Registered Students',
      value: isLoading ? '—' : serverCounts ? serverCounts.students : students.length,
      detail: serverCounts
        ? `${activeTenant.code} server directory`
        : `${activeStudents.length} active profiles`,
      icon: 'users',
      tone: 'cyan',
      onClick: () => onNavigateToModule('MOD-02'),
      testId: 'clerk-stat-students',
    },
    {
      id: 'pending-registrations',
      label: 'Pending Registrations',
      value: isLoading ? '—' : pendingRegistrations.length,
      detail: pendingRegistrations.length === 0 ? 'All profiles complete' : 'Needs guardian or status check',
      icon: 'clipboardList',
      tone: pendingRegistrations.length > 0 ? 'amber' : 'emerald',
      onClick: () => onNavigateToModule('MOD-02'),
      testId: 'clerk-stat-pending',
    },
    {
      id: 'staff-records',
      label: 'Staff Records',
      value: isLoading ? '—' : serverCounts ? serverCounts.staff : staff.length,
      detail: `${activeTenant.code} personnel directory`,
      icon: 'userCheck',
      tone: 'default',
      testId: 'clerk-stat-staff',
    },
    {
      id: 'documents',
      label: 'Document & Library Files',
      value: isLoading ? '—' : books.length,
      detail: `${pendingDocRequests.length} open requests`,
      icon: 'fileText',
      tone: 'emerald',
      onClick: canReadLibrary ? () => onNavigateToModule('MOD-13') : undefined,
      testId: 'clerk-stat-documents',
    },
  ];

  const quickActions: M2QuickActionItem[] = [
    {
      id: 'register-student',
      label: 'Register Student',
      description: 'New admission & ID intake',
      icon: 'userPlus',
      variant: 'primary',
      disabled: !canRegisterStudent,
      disabledReason: 'Requires students:write access',
      onClick: () => onNavigateToModule('MOD-04'),
      testId: 'clerk-action-register-student',
    },
    {
      id: 'student-records',
      label: 'Student Records',
      description: 'Review & update records',
      icon: 'clipboardCheck',
      onClick: () => onNavigateToModule('MOD-02'),
      testId: 'clerk-action-student-records',
    },
    {
      id: 'manage-documents',
      label: 'Manage Documents',
      description: 'Catalog & reference files',
      icon: 'book',
      disabled: !canReadLibrary,
      onClick: () => onNavigateToModule('MOD-13'),
    },
    {
      id: 'graduation-reports',
      label: 'Permitted Reports',
      description: `${graduatedStudents.length} graduated archived`,
      icon: 'archive',
      disabled: !canReadGraduations,
      onClick: () => onNavigateToModule('MOD-05'),
    },
    {
      id: 'messages',
      label: 'Admin Messages',
      description: 'Coordinate with School Admin',
      icon: 'message',
      disabled: !canReadChat,
      onClick: () => onNavigateToModule('MOD-06'),
    },
    {
      id: 'profile',
      label: 'My Profile',
      description: 'Contact details & account',
      icon: 'userCircle',
      onClick: () => onNavigateToModule('MOD-12'),
    },
  ];

  const recentActivities: M2ActivityItem[] = useMemo(() => {
    const studentActs: M2ActivityItem[] = students.slice(0, 6).map((s) => ({
      id: `stu-${s.id}`,
      title: `${s.fullName} · ${s.admissionNumber}`,
      meta: `${s.gradeLevel} (${s.stream}) · Status: ${s.status}`,
      timestamp: s.enrolledDate || activeTenant.configuration?.currentAcademicYear || '—',
      icon: s.status === 'active' ? 'check' : 'alert',
      tone: s.status === 'active' ? 'success' : 'warning',
      onClick: () => onNavigateToModule('MOD-02'),
    }));
    return studentActs;
  }, [students, activeTenant.configuration?.currentAcademicYear, onNavigateToModule]);

  const notifications: M2NotificationItem[] = useMemo(() => {
    const items: M2NotificationItem[] = [];
    if (pendingRegistrations.length > 0) {
      items.push({
        id: 'pending-reg',
        title: `${pendingRegistrations.length} student record(s) need follow-up`,
        detail: 'Missing guardian phone/email or non-active enrollment status.',
        severity: 'warning',
        actionLabel: 'Review',
        onAction: () => onNavigateToModule('MOD-02'),
      });
    }
    if (pendingDocRequests.length > 0) {
      items.push({
        id: 'pending-docs',
        title: `${pendingDocRequests.length} document or textbook request(s) open`,
        detail: 'Track uploads coordinated with School Admin in Library.',
        severity: 'info',
        actionLabel: 'Open',
        onAction: () => onNavigateToModule('MOD-13'),
      });
    }
    if (items.length === 0) {
      items.push({
        id: 'all-clear',
        title: 'All student and office files are synchronized',
        detail: `Scoped strictly to ${activeTenant.name} (${activeTenant.code}).`,
        severity: 'success',
      });
    }
    return items;
  }, [pendingRegistrations.length, pendingDocRequests.length, activeTenant.name, activeTenant.code, onNavigateToModule]);

  const navLinks: M2RoleNavLink[] = [
    { id: 'home', label: 'Home', icon: 'home', active: true, onClick: () => onNavigateToModule('MOD-01') },
    { id: 'students', label: 'Students', icon: 'users', onClick: () => onNavigateToModule('MOD-02') },
    ...(canRegisterStudent
      ? [{ id: 'register', label: 'Register', icon: 'userPlus' as const, onClick: () => onNavigateToModule('MOD-04') }]
      : []),
    ...(canReadGraduations
      ? [{ id: 'reports', label: 'Reports', icon: 'archive' as const, onClick: () => onNavigateToModule('MOD-05') }]
      : []),
    ...(canReadChat
      ? [{ id: 'chat', label: 'Messages', icon: 'message' as const, onClick: () => onNavigateToModule('MOD-06') }]
      : []),
    ...(canReadLibrary
      ? [{ id: 'library', label: 'Documents', icon: 'book' as const, onClick: () => onNavigateToModule('MOD-13') }]
      : []),
    { id: 'profile', label: 'Profile', icon: 'userCircle', onClick: () => onNavigateToModule('MOD-12') },
  ];

  return (
    <M2RoleDashboardEngine role="clerk" testId="clerk-dashboard-root" navigationLinks={navLinks}>
      <M2WelcomeCard
        roleLabel="Office Clerk"
        greetingName={userSession?.fullName || 'Office Clerk'}
        institutionName={activeTenant.name}
        identifierText={userSession?.staffId || userSession?.username}
        avatarUrl={userSession?.avatarUrl}
        icon="clipboardList"
        roleSkin={roleSkin}
        meta={[
          { label: 'School Code', value: activeTenant.code },
          { label: 'Session', value: activeTenant.configuration?.currentAcademicYear || '2026/2027' },
        ]}
        primaryActions={
          <>
            {canRegisterStudent && (
              <button
                type="button"
                onClick={() => onNavigateToModule('MOD-04')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${tokens.primaryButton}`}
              >
                Register Student
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateToModule('MOD-02')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${tokens.secondaryButton}`}
            >
              Student Records
            </button>
          </>
        }
      />

      <M2StatisticsGrid items={stats} roleSkin={roleSkin} />

      <M2QuickActions
        title="Records & Office Operations"
        actions={quickActions}
        roleSkin={roleSkin}
        columnsClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="lg:col-span-2">
          <M2RecentActivities
            title="Recent Data Entry Activities"
            items={recentActivities}
            emptyMessage="No student registrations recorded yet for this school."
            roleSkin={roleSkin}
            actionLabel="All Records"
            onAction={() => onNavigateToModule('MOD-02')}
          />
        </div>
        <M2NotificationPanel
          title="Office Notices"
          items={notifications}
          roleSkin={roleSkin}
        />
      </div>

      <M2DashboardWidgets
        title="Staff Directory Snapshot"
        subtitle={`Read-only authorized staff records for ${activeTenant.name}`}
        icon="userCheck"
        roleSkin={roleSkin}
      >
        {staff.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">No staff records found for this school.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className={`border-b ${tokens.divider} text-slate-400`}>
                <tr>
                  <th className="py-2 pr-3 font-medium">Staff ID</th>
                  <th className="py-2 px-3 font-medium">Full Name</th>
                  <th className="py-2 px-3 font-medium">Subjects / Focus</th>
                  <th className="py-2 pl-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {staff.slice(0, 6).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-900/40 transition-colors">
                    <td className={`py-2.5 pr-3 font-mono ${tokens.accentText}`}>
                      {t.staffId || t.id}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-white">{t.fullName}</td>
                    <td className="py-2.5 px-3 text-slate-400">
                      {t.assignedSubjectNames?.slice(0, 2).join(', ') || t.specialization || 'General Staff'}
                    </td>
                    <td className="py-2.5 pl-3 text-right text-emerald-300 font-medium capitalize">
                      {t.status || 'active'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </M2DashboardWidgets>
    </M2RoleDashboardEngine>
  );
};
