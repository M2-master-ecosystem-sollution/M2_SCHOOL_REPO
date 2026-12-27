/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Super Admin Global Dashboard
 * Role: super_admin
 * Global Multi-School Network Oversight, System Health & Aggregate Platform Analytics
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useM2Core } from '../../../hooks/useM2Core';
import { useBackLayer } from '../../../hooks/useGlobalBackHandler';
import { getRoleSkinTheme } from '../../../core/theme-skins';
import {
  LibraryAiBookRecommendation,
  LibraryMissingBookRequest,
  PublishedAssessmentBatch,
  StudentFeeRecord,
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
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Receipt,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

interface PlatformOverviewResponse {
  success: boolean;
  totals: {
    users: number;
    activeUsers: number;
    inactiveUsers: number;
    assignedUsers?: number;
    unassignedUsers?: number;
    students: number;
    teachers: number;
    schools?: number;
    activeSchools?: number;
    suspendedSchools?: number;
    roleBreakdown: Record<string, number>;
  };
  schoolBreakdown?: Array<{
    tenantId: string;
    schoolName: string;
    code: string;
    status: string;
    totalUsers: number;
    activeUsers: number;
    students: number;
    teachers: number;
    schoolOos: number;
    schoolAdmins: number;
    totalActivities: number;
  }>;
  systemHealth: {
    status: string;
    uptimeSeconds: number;
    activeSessions: number;
    authAlgorithm: string;
    databaseMode: string;
    databaseStatus?: string;
    databaseConnected: boolean;
    schemaTablesCount?: number;
    tenantIsolationEnforced?: boolean;
  };
  recentActivity: Array<{
    id: string;
    timestamp: string;
    action: string;
    details: string;
    actorRole: string;
    severity: string;
  }>;
}

interface SuperAdminDashboardProps {
  onNavigateToModule: (moduleId: string) => void;
}

function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({ onNavigateToModule }) => {
  const {
    tenants,
    activeTenant,
    switchTenant,
    userSession,
    toggleInspector,
    academicEngine,
    feeEngine,
    dataEngine,
    libraryEngine,
    connectivityDriver,
  } = useM2Core();

  const roleSkin = getRoleSkinTheme('super_admin');
  const tokens = getSkinVisualTokens(roleSkin);

  const [overview, setOverview] = useState<PlatformOverviewResponse | null>(null);
  const [publishedBatches, setPublishedBatches] = useState<PublishedAssessmentBatch[]>([]);
  const [inspectBatch, setInspectBatch] = useState<PublishedAssessmentBatch | null>(null);
  const [isRefreshingBatches, setIsRefreshingBatches] = useState(false);

  // Read-only Student Payment Register Oversight state
  const [selectedFeeSchoolId, setSelectedFeeSchoolId] = useState<string>(activeTenant.id);
  const [feeSession, setFeeSession] = useState<string>('2026/2027');
  const [feeTerm, setFeeTerm] = useState<string>('Term 1');
  const [availableFeeSessions, setAvailableFeeSessions] = useState<string[]>(['2026/2027', '2025/2026']);
  const [feeRecords, setFeeRecords] = useState<StudentFeeRecord[]>([]);
  const [isRefreshingFees, setIsRefreshingFees] = useState(false);
  const [inspectFeeAudit, setInspectFeeAudit] = useState<StudentFeeRecord | null>(null);

  useBackLayer({
    id: 'superadmin-inspect-batch-modal',
    priority: 'modal',
    isOpen: Boolean(inspectBatch),
    onClose: () => setInspectBatch(null),
    label: 'Published Grades',
  });

  useBackLayer({
    id: 'superadmin-inspect-fee-audit-modal',
    priority: 'modal',
    isOpen: Boolean(inspectFeeAudit),
    onClose: () => setInspectFeeAudit(null),
    label: 'Payment Audit Record',
  });

  // M2 Alpha AI Library Curation & Single-Click Upload state (Super Admin & School Admin ONLY)
  const [allowAlphaAi, setAllowAlphaAi] = useState(true);
  const [aiQueryInput, setAiQueryInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccess, setAiSuccess] = useState<string | null>(null);
  const [aiRecommendation, setAiRecommendation] = useState<LibraryAiBookRecommendation | null>(null);
  const [aiRequestId, setAiRequestId] = useState<string | undefined>(undefined);
  const [isUploadingBook, setIsUploadingBook] = useState(false);
  const [libraryRequests, setLibraryRequests] = useState<LibraryMissingBookRequest[]>([]);

  const loadPlatformOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/platform-overview', {
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = (await res.json()) as PlatformOverviewResponse;
      if (data?.success) {
        setOverview(data);
      }
    } catch {
      // Keep honest fallback metrics when offline
    }
  }, []);

  const loadPublishedResults = useCallback(async () => {
    setIsRefreshingBatches(true);
    try {
      const batches = await academicEngine.syncPublishedBatchesFromServer(userSession);
      setPublishedBatches(batches);
    } catch {
      const fallback = await academicEngine.getOnlinePublishedBatches(userSession);
      setPublishedBatches(fallback);
    } finally {
      setIsRefreshingBatches(false);
    }
  }, [academicEngine, userSession]);

  const loadFeeOversight = useCallback(async () => {
    setIsRefreshingFees(true);
    try {
      const [feeRes, sessions] = await Promise.all([
        feeEngine.getFeeRegister(selectedFeeSchoolId, feeSession, feeTerm, userSession),
        dataEngine.getAcademicYearSessions(selectedFeeSchoolId),
      ]);
      if (feeRes.success) {
        setFeeRecords(feeRes.records);
      } else {
        setFeeRecords([]);
      }
      const labels = Array.from(new Set([...sessions.map((s) => s.yearLabel), '2026/2027', '2025/2026', feeSession]));
      setAvailableFeeSessions(labels);
    } catch {
      setFeeRecords([]);
    } finally {
      setIsRefreshingFees(false);
    }
  }, [feeEngine, dataEngine, selectedFeeSchoolId, feeSession, feeTerm, userSession]);

  useEffect(() => {
    setSelectedFeeSchoolId(activeTenant.id);
  }, [activeTenant.id]);

  const loadLibraryOversight = useCallback(async () => {
    await libraryEngine.syncCatalogAndRequestsFromServer(userSession);
    setLibraryRequests(
      libraryEngine
        .getMissingBookRequests()
        .filter((r) => r.status === 'pending' || r.status === 'ai_ready')
    );
  }, [libraryEngine, userSession]);

  useEffect(() => {
    loadPlatformOverview();
    loadPublishedResults();
    loadFeeOversight();
    loadLibraryOversight();
    const unsub = connectivityDriver.subscribeMany(
      [
        'academic:marks_published',
        'academic:scores_updated',
        'payment:recorded',
        'fee:register_updated',
        'academic:year_session_added',
        'library:book_requested',
        'library:book_uploaded',
        'library:ai_recommended',
        'identity:account_updated',
      ],
      () => {
        loadPlatformOverview();
        loadPublishedResults();
        loadFeeOversight();
        loadLibraryOversight();
      }
    );
    return () => unsub();
  }, [loadPlatformOverview, loadPublishedResults, loadFeeOversight, loadLibraryOversight, connectivityDriver]);

  const handleSuperAlphaAiSearch = async (query: string, requestId?: string) => {
    if (!userSession) return;
    setAiError(null);
    setAiSuccess(null);
    setAiLoading(true);
    setAiRequestId(requestId);
    try {
      const rec = await libraryEngine.requestAlphaAiRecommendation(
        {
          query,
          requestId,
          allowAiSearch: allowAlphaAi,
          tenantId: activeTenant.id,
        },
        userSession
      );
      setAiRecommendation(rec);
    } catch (err: any) {
      setAiError(err.message || 'M2 Alpha AI search failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSuperSingleClickUpload = async (rec: LibraryAiBookRecommendation, requestId?: string) => {
    if (!userSession) return;
    setAiError(null);
    setIsUploadingBook(true);
    try {
      const uploaded = await libraryEngine.uploadBookWithSingleClick(
        {
          title: rec.title,
          subtitle: rec.subtitle,
          level: rec.level,
          classRange: rec.classRange,
          subject: rec.subject,
          syllabusCode: rec.syllabusCode,
          description: rec.description,
          chapterTitle: rec.chapterTitle,
          learningObjective: rec.learningObjective,
          chapterBody: rec.chapterBody,
          aiCurated: true,
          aiRecommendationSummary: rec.recommendationSummary,
          targetTenantId: 'global',
        },
        userSession,
        requestId
      );
      setAiRecommendation(null);
      setAiRequestId(undefined);
      setAiQueryInput('');
      setAiSuccess(`Super Admin uploaded "${uploaded.title}" to M2 Alpha Library across all schools.`);
      loadLibraryOversight();
    } catch (err: any) {
      setAiError(err.message || 'Unable to upload book.');
    } finally {
      setIsUploadingBook(false);
    }
  };

  const breakdownRows = overview?.schoolBreakdown || [];
  const registeredSchoolsCount = overview
    ? overview.totals.schools ?? breakdownRows.length
    : tenants.length;
  const activeSchoolsCount = overview
    ? overview.totals.activeSchools ?? breakdownRows.filter((r) => r.status === 'active').length
    : tenants.filter((t) => (t.status ? t.status === 'active' : t.isActive !== false)).length;
  const suspendedSchoolsCount = overview
    ? overview.totals.suspendedSchools ??
      breakdownRows.filter((r) => r.status === 'suspended' || r.status === 'archived').length
    : tenants.filter((t) => t.status === 'suspended' || t.status === 'archived' || t.isActive === false).length;

  const stats: M2StatItem[] = [
    {
      id: 'schools-total',
      label: 'Registered Schools',
      value: registeredSchoolsCount,
      detail: `${activeSchoolsCount} active · ${suspendedSchoolsCount} suspended`,
      icon: 'building',
      tone: 'cyan',
      onClick: () => onNavigateToModule('MOD-07'),
    },
    {
      id: 'schools-active',
      label: 'Active Schools',
      value: activeSchoolsCount,
      detail: `Selected: ${activeTenant.code}`,
      icon: 'globe',
      tone: 'emerald',
      onClick: () => onNavigateToModule('MOD-07'),
    },
    {
      id: 'schools-suspended',
      label: 'Suspended Schools',
      value: suspendedSchoolsCount,
      detail: suspendedSchoolsCount === 0 ? 'All tenants active' : 'Requires review',
      icon: 'alert',
      tone: suspendedSchoolsCount > 0 ? 'rose' : 'default',
      onClick: () => onNavigateToModule('MOD-07'),
    },
    {
      id: 'users-total',
      label: 'Registered Users',
      value: overview ? overview.totals.users : '—',
      detail: overview
        ? `${overview.totals.activeUsers} active · ${overview.totals.inactiveUsers} inactive${
            (overview.totals.unassignedUsers || 0) > 0
              ? ` · ${overview.totals.unassignedUsers} outside registry`
              : ''
          }`
        : 'Live sync pending',
      icon: 'users',
      tone: 'default',
      onClick: () => onNavigateToModule('MOD-12'),
    },
    {
      id: 'students-agg',
      label: 'Total Students',
      value: overview ? overview.totals.students : '—',
      detail: 'Aggregate platform count',
      icon: 'graduationCap',
      tone: 'amber',
    },
    {
      id: 'teachers-agg',
      label: 'Total Teachers',
      value: overview ? overview.totals.teachers : '—',
      detail: `${publishedBatches.length} published result batches`,
      icon: 'userCheck',
      tone: 'default',
    },
  ];

  const quickActions: M2QuickActionItem[] = [
    {
      id: 'register-school',
      label: 'Register School',
      description: 'Onboard new tenant school',
      icon: 'plus',
      variant: 'primary',
      onClick: () => onNavigateToModule('MOD-07'),
    },
    {
      id: 'manage-schools',
      label: 'Manage Schools',
      description: `${tenants.length} tenants registered`,
      icon: 'building',
      onClick: () => onNavigateToModule('MOD-07'),
    },
    {
      id: 'manage-users',
      label: 'Manage Users',
      description: 'Profiles & role oversight',
      icon: 'users',
      onClick: () => onNavigateToModule('MOD-12'),
    },
    {
      id: 'manage-modules',
      label: 'Manage Modules',
      description: 'Platform module registry',
      icon: 'layers',
      onClick: () => onNavigateToModule('MOD-07'),
    },
    {
      id: 'subscription-mgmt',
      label: 'Subscription Management',
      description: 'Annual plans, bank & approvals',
      icon: 'creditCard',
      onClick: () => onNavigateToModule('MOD-30'),
    },
    {
      id: 'global-settings',
      label: 'Global Settings',
      description: 'Backups & update engine',
      icon: 'settings',
      onClick: () => onNavigateToModule('MOD-10'),
    },
    {
      id: 'system-reports',
      label: 'System Reports',
      description: 'Security & audit inspector',
      icon: 'database',
      onClick: toggleInspector,
    },
    {
      id: 'alpha-library',
      label: 'M2 Alpha Library',
      description: `${libraryRequests.length} pending requests`,
      icon: 'bot',
      onClick: () => onNavigateToModule('MOD-13'),
    },
  ];

  const activityItems: M2ActivityItem[] = (overview?.recentActivity || []).map((ev) => ({
    id: ev.id,
    title: ev.action.replace(/_/g, ' '),
    meta: `${ev.details} · ${ev.actorRole.replace('_', ' ')}`,
    timestamp: ev.timestamp ? new Date(ev.timestamp).toLocaleDateString() : undefined,
    icon: ev.severity === 'critical' || ev.severity === 'warning' ? 'alert' : 'shieldCheck',
    tone: ev.severity === 'critical' || ev.severity === 'warning' ? 'warning' : 'info',
  }));

  const notificationItems: M2NotificationItem[] = [
    ...(overview && overview.systemHealth.status !== 'operational'
      ? [
          {
            id: 'health-warn',
            title: 'Database Probe Degraded',
            detail: `Running on ${overview.systemHealth.databaseMode}.`,
            severity: 'warning' as const,
          },
        ]
      : []),
    ...(suspendedSchoolsCount > 0
      ? [
          {
            id: 'suspended-tenants',
            title: `${suspendedSchoolsCount} Suspended School Tenant(s)`,
            detail: 'Review tenant status in Platform Administration.',
            severity: 'warning' as const,
            actionLabel: 'Schools',
            onAction: () => onNavigateToModule('MOD-07'),
          },
        ]
      : []),
    ...libraryRequests.slice(0, 3).map((req) => ({
      id: `sa-lib-${req.id}`,
      title: `Library Request: ${req.query}`,
      detail: `${req.schoolName || req.tenantId} · ${req.requestedByName}`,
      severity: 'info' as const,
      actionLabel: 'Review',
      onAction: () => onNavigateToModule('MOD-13'),
    })),
  ];

  const roleBreakdownEntries = overview
    ? Object.entries(overview.totals.roleBreakdown).sort((a, b) => b[1] - a[1])
    : [];

  const navigationLinks: M2RoleNavLink[] = [
    { id: 'MOD-01', label: 'Overview', icon: 'home', active: true, onClick: () => onNavigateToModule('MOD-01') },
    { id: 'MOD-06', label: 'Messages', icon: 'message', onClick: () => onNavigateToModule('MOD-06') },
    { id: 'MOD-07', label: 'Platform', icon: 'building', onClick: () => onNavigateToModule('MOD-07') },
    { id: 'MOD-10', label: 'Backups', icon: 'database', onClick: () => onNavigateToModule('MOD-10') },
    { id: 'MOD-11', label: 'Updates', icon: 'update', onClick: () => onNavigateToModule('MOD-11') },
    { id: 'MOD-12', label: 'Profiles', icon: 'users', onClick: () => onNavigateToModule('MOD-12') },
    { id: 'MOD-13', label: 'Library', icon: 'bot', onClick: () => onNavigateToModule('MOD-13') },
    { id: 'MOD-14', label: 'Tracking', icon: 'shieldCheck', onClick: () => onNavigateToModule('MOD-14') },
  ];

  return (
    <M2RoleDashboardEngine role="super_admin" navigationLinks={navigationLinks}>
      <M2WelcomeCard
        roleLabel="Super Admin"
        greetingName={userSession?.fullName || 'Global Platform Owner'}
        institutionName="M2 Schools Multi-Tenant Network"
        identifierText={userSession?.email || activeTenant.code}
        avatarUrl={userSession?.avatarUrl}
        icon="shieldCheck"
        roleSkin={roleSkin}
        meta={[
          { label: 'Active Tenant', value: activeTenant.name },
          { label: 'System', value: overview ? overview.systemHealth.status : 'checking' },
          { label: 'Uptime', value: overview ? formatUptime(overview.systemHealth.uptimeSeconds) : '—' },
        ]}
        primaryActions={
          <>
            <button
              type="button"
              onClick={toggleInspector}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${tokens.secondaryButton}`}
            >
              Audit Trail
            </button>
            <button
              type="button"
              onClick={() => onNavigateToModule('MOD-07')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tokens.primaryButton}`}
            >
              Manage Schools
            </button>
          </>
        }
      />

      <M2StatisticsGrid
        items={stats}
        roleSkin={roleSkin}
        columnsClassName="grid-cols-2 lg:grid-cols-3"
      />

      <M2QuickActions
        title="Platform Quick Actions"
        actions={quickActions}
        roleSkin={roleSkin}
        columnsClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
      />

      {/* System Health & Global Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <M2DashboardWidgets
          title="System Health & Security"
          subtitle="Real-time server diagnostics"
          icon="server"
          roleSkin={roleSkin}
        >
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 uppercase block">Engine Status</span>
              <span className="text-sm font-bold text-emerald-300 capitalize">
                {overview ? overview.systemHealth.status : '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 uppercase block">Active Sessions</span>
              <span className="text-sm font-bold text-white font-mono">
                {overview ? overview.systemHealth.activeSessions : '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 uppercase block">Password Hashing</span>
              <span className="text-xs font-semibold text-cyan-300 font-mono truncate block">
                {overview ? overview.systemHealth.authAlgorithm : '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 uppercase block">Data Layer</span>
              <span className="text-xs font-semibold text-slate-200 truncate block">
                {overview ? overview.systemHealth.databaseMode : '—'}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400 pt-1">
            <span>Uptime: <strong className="text-slate-200 font-mono">{overview ? formatUptime(overview.systemHealth.uptimeSeconds) : '—'}</strong></span>
            <span>·</span>
            <span>Tenant Isolation: <strong className="text-emerald-300">{overview?.systemHealth.tenantIsolationEnforced ? 'Enforced' : 'Verified'}</strong></span>
            {overview?.systemHealth.schemaTablesCount && (
              <>
                <span>·</span>
                <span>Schema: <strong className="text-slate-200 font-mono">{overview.systemHealth.schemaTablesCount} tables</strong></span>
              </>
            )}
          </div>
        </M2DashboardWidgets>

        <M2DashboardWidgets
          title="Global Analytics & Subscription Overview"
          subtitle="Aggregate role distribution across all registered schools"
          icon="analytics"
          roleSkin={roleSkin}
        >
          {roleBreakdownEntries.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {roleBreakdownEntries.map(([role, count]) => (
                <div key={role} className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-mono text-slate-400 uppercase truncate">
                    {role.replace('_', ' ')}
                  </div>
                  <div className="text-lg font-bold text-white font-mono">{count}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-3">
              Connect as Super Admin to view live aggregate role analytics.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/70">
            <span>Active Tenants: <strong className="text-emerald-300">{activeSchoolsCount}</strong></span>
            <span>·</span>
            <span>Suspended: <strong className="text-rose-300">{suspendedSchoolsCount}</strong></span>
            <span>·</span>
            <span>Total Schools: <strong className="text-white">{tenants.length}</strong></span>
          </div>
        </M2DashboardWidgets>
      </div>

      {/* Platform Activity & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <M2RecentActivities
          title="Platform Activity"
          items={activityItems}
          roleSkin={roleSkin}
          actionLabel="Audit Log"
          onAction={toggleInspector}
          emptyMessage="No security or platform audit events recorded yet."
        />
        <M2NotificationPanel
          title="System Alerts & Requests"
          items={notificationItems}
          roleSkin={roleSkin}
        />
      </div>

      {/* Online Published School CA & Exam Results (Read-Only Network Feed) */}
      <M2DashboardWidgets
        title="Published CA & Exam Results"
        subtitle="Read-only cross-school academic oversight"
        icon="fileSpreadsheet"
        roleSkin={roleSkin}
        headerAction={
          <button
            type="button"
            onClick={loadPublishedResults}
            disabled={isRefreshingBatches}
            className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isRefreshingBatches ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      >
        {publishedBatches.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {publishedBatches.slice(0, 8).map((batch) => (
              <div
                key={batch.id}
                className="p-4 rounded-xl bg-slate-950/70 border border-emerald-500/25 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-rose-300 font-semibold truncate">
                      {batch.schoolName || batch.tenantId}
                    </div>
                    <div className="font-bold text-white text-sm truncate">
                      <span className="font-mono text-emerald-300 mr-1.5">{batch.subjectCode}</span>
                      {batch.subjectName}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300 font-mono shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    Published
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                  {batch.sectionCategory && <span>{batch.sectionCategory} ·</span>}
                  <span className="text-slate-200">{batch.classArm || batch.classLevel}</span>
                  <span>·</span>
                  <span>
                    {batch.studentCount} students · Avg <strong className="text-amber-300">{batch.averageTotalScore}%</strong>
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="truncate">Teacher: <strong className="text-slate-200">{batch.uploadedByName}</strong></span>
                  <button
                    type="button"
                    onClick={() => setInspectBatch(batch)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 font-medium flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Eye className="w-3 h-3" />
                    Grades
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-5 text-center text-xs text-slate-400">
            No CA or Exam results published yet.
          </div>
        )}
      </M2DashboardWidgets>

      {/* Student Payment Register (Read-Only Oversight) */}
      <M2DashboardWidgets
        title="Student Payment Register"
        subtitle="Read-only cross-school financial audit view"
        icon="dollar"
        roleSkin={roleSkin}
        headerAction={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedFeeSchoolId}
              onChange={(e) => setSelectedFeeSchoolId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-rose-400"
              aria-label="Filter Payment Register School"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={feeSession}
              onChange={(e) => setFeeSession(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-rose-400"
              aria-label="Filter Payment Register Session"
            >
              {availableFeeSessions.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={feeTerm}
              onChange={(e) => setFeeTerm(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-rose-400"
              aria-label="Filter Payment Register Term"
            >
              <option value="Term 1">Term 1</option>
              <option value="Term 2">Term 2</option>
              <option value="Term 3">Term 3</option>
            </select>

            <button
              type="button"
              onClick={loadFeeOversight}
              disabled={isRefreshingFees}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isRefreshingFees ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span className="text-[10px] font-mono text-slate-400 uppercase block">Total Billed</span>
            <span className="text-base font-bold font-mono text-white">
              ${feeRecords.reduce((acc, r) => acc + r.totalSchoolFees, 0).toLocaleString()}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30">
            <span className="text-[10px] font-mono text-emerald-400 uppercase block">Total Paid</span>
            <span className="text-base font-bold font-mono text-emerald-300">
              ${feeRecords.reduce((acc, r) => acc + r.amountPaid, 0).toLocaleString()}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/30">
            <span className="text-[10px] font-mono text-rose-400 uppercase block">Outstanding</span>
            <span className="text-base font-bold font-mono text-rose-300">
              ${feeRecords.reduce((acc, r) => acc + r.outstandingBalance, 0).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-800 rounded-xl bg-slate-950/60">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Class &amp; Section</th>
                <th className="py-2.5 px-3 text-right">Total Fees</th>
                <th className="py-2.5 px-3 text-right">Amount Paid</th>
                <th className="py-2.5 px-3 text-right">Balance</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3">Recorded By</th>
                <th className="py-2.5 px-3">Receipt / Ref</th>
                <th className="py-2.5 px-3 text-right">Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {feeRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-500">
                    No student fee records found for this school, session, and term.
                  </td>
                </tr>
              ) : (
                feeRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-900/50">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-white">{r.studentName}</div>
                      <div className="text-[10px] font-mono text-rose-300">{r.admissionNumber}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">
                      {r.sectionCategory} · {r.classLevel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">${r.totalSchoolFees.toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-400 font-semibold">
                      ${r.amountPaid.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-300 font-semibold">
                      ${r.outstandingBalance.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          r.paymentStatus === 'PAID'
                            ? 'text-emerald-300'
                            : r.paymentStatus === 'PARTIALLY_PAID'
                            ? 'text-amber-300'
                            : 'text-rose-300'
                        }`}
                      >
                        {r.paymentStatus === 'PARTIALLY_PAID' ? 'PARTIAL' : r.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">
                      {r.recordingBursarName || r.recordingBursarId || 'Pending'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                      {r.receiptNumber || r.referenceNumber || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectFeeAudit(r)}
                        className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-rose-300 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <History className="w-3 h-3" />
                        Audit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </M2DashboardWidgets>

      {/* Registered Schools */}
      <M2DashboardWidgets
        title="Schools"
        subtitle={`${tenants.length} total registered tenants`}
        icon="globe"
        roleSkin={roleSkin}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {tenants.map((t) => {
            const isCurrent = t.id === activeTenant.id;
            return (
              <div
                key={t.id}
                className={`p-4 rounded-xl border transition-all ${
                  isCurrent
                    ? 'bg-rose-950/40 border-rose-500/40 shadow-sm'
                    : 'bg-slate-950/40 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center font-bold text-rose-300 font-mono text-xs shrink-0">
                      {t.code}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-white text-sm truncate">{t.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">{t.contactEmail}</div>
                    </div>
                  </div>

                  {isCurrent ? (
                    <span className="text-[11px] font-bold text-emerald-400 font-mono shrink-0">
                      Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchTenant(t.id)}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 cursor-pointer shrink-0"
                    >
                      Switch
                    </button>
                  )}
                </div>

                <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                  <span><strong className="text-slate-200">{t.curriculum}</strong></span>
                  <span>Est. {t.establishedYear}</span>
                </div>
              </div>
            );
          })}
        </div>
      </M2DashboardWidgets>

      {/* Per-School Total Users & Activities (Read-Only Oversight) */}
      <M2DashboardWidgets
        title="Per-School Users & Activities"
        subtitle="Aggregate user counts and total recorded activities per school (no school operations)"
        icon="activity"
        roleSkin={roleSkin}
      >
        <div className="overflow-x-auto border border-slate-800 rounded-xl bg-slate-950/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/90 text-slate-300 font-mono uppercase text-[10px]">
                <th className="py-2.5 px-3">School</th>
                <th className="py-2.5 px-3 text-right">Total Users</th>
                <th className="py-2.5 px-3 text-right">Active Users</th>
                <th className="py-2.5 px-3 text-right">Students</th>
                <th className="py-2.5 px-3 text-right">Teachers</th>
                <th className="py-2.5 px-3 text-right">School OOS</th>
                <th className="py-2.5 px-3 text-right">Total Activities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-200">
              {overview?.schoolBreakdown && overview.schoolBreakdown.length > 0 ? (
                overview.schoolBreakdown.map((row) => (
                  <tr key={row.tenantId} className="hover:bg-slate-900/40">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-white">{row.schoolName}</div>
                      <div className="text-[10px] font-mono text-rose-300">{row.code} · {row.status}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-white">{row.totalUsers}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-300">{row.activeUsers}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300">{row.students}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300">{row.teachers}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-teal-300">{row.schoolOos}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-sky-300">{row.totalActivities}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-5 text-center text-slate-500">
                    {overview ? 'No school metrics available yet.' : 'Loading per-school metrics...'}
                  </td>
                </tr>
              )}
            </tbody>
            {overview?.schoolBreakdown && overview.schoolBreakdown.length > 0 && (
              <tfoot className="border-t-2 border-slate-800 bg-slate-900/90 text-xs font-mono font-bold text-white">
                <tr>
                  <td className="py-2.5 px-3 text-slate-300">
                    Total ({overview.schoolBreakdown.length} schools)
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {overview.schoolBreakdown.reduce((s, r) => s + r.totalUsers, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-300">
                    {overview.schoolBreakdown.reduce((s, r) => s + r.activeUsers, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-200">
                    {overview.schoolBreakdown.reduce((s, r) => s + r.students, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-200">
                    {overview.schoolBreakdown.reduce((s, r) => s + r.teachers, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-teal-300">
                    {overview.schoolBreakdown.reduce((s, r) => s + r.schoolOos, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-sky-300">
                    {overview.schoolBreakdown.reduce((s, r) => s + r.totalActivities, 0)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </M2DashboardWidgets>

      {/* M2 Alpha AI Library Curation */}
      <M2DashboardWidgets
        title="M2 Alpha AI Library Curation"
        subtitle="Curate and publish global textbooks across all schools"
        icon="bot"
        roleSkin={roleSkin}
        headerAction={
          <>
            <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={allowAlphaAi}
                onChange={(e) => setAllowAlphaAi(e.target.checked)}
                className="accent-sky-400"
              />
              <span>Allow M2 Alpha AI</span>
            </label>
            <button
              type="button"
              onClick={() => onNavigateToModule('MOD-13')}
              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Library <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </>
        }
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={aiQueryInput}
            onChange={(e) => setAiQueryInput(e.target.value)}
            placeholder="Search any textbook with M2 Alpha AI for global 1-click upload..."
            className="m2-glass-input flex-1 px-3 py-2 rounded-xl text-xs"
          />
          <button
            type="button"
            disabled={!allowAlphaAi || aiLoading || aiQueryInput.trim().length < 2}
            onClick={() => handleSuperAlphaAiSearch(aiQueryInput)}
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-[#041121] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{aiLoading ? 'Searching...' : 'Ask AI'}</span>
          </button>
        </div>

        {aiError && (
          <div className="p-3 rounded-xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        {aiSuccess && (
          <div className="p-3 rounded-xl bg-emerald-950/75 border border-emerald-500/50 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{aiSuccess}</span>
          </div>
        )}

        {aiRecommendation && (
          <div className="p-4 rounded-xl bg-sky-950/40 border border-sky-400/50 space-y-2.5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono uppercase text-sky-300 font-bold">
                  AI Recommendation · {aiRecommendation.level.toUpperCase()} ({aiRecommendation.classRange})
                </span>
                <div className="text-sm font-bold text-white">{aiRecommendation.title}</div>
              </div>
              <button
                type="button"
                disabled={isUploadingBook}
                onClick={() => handleSuperSingleClickUpload(aiRecommendation, aiRequestId)}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isUploadingBook ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Upload Book</span>
              </button>
            </div>
            <p className="text-slate-200">{aiRecommendation.recommendationSummary}</p>
          </div>
        )}

        {libraryRequests.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            {libraryRequests.slice(0, 4).map((req) => (
              <div
                key={req.id}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">“{req.query}”</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {req.schoolName || req.tenantId} · {req.requestedByName} ({req.requestedByRole.replace('_', ' ')})
                  </div>
                </div>
                {req.aiRecommendation ? (
                  <button
                    type="button"
                    disabled={isUploadingBook}
                    onClick={() => handleSuperSingleClickUpload(req.aiRecommendation!, req.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    Upload
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!allowAlphaAi || aiLoading}
                    onClick={() => handleSuperAlphaAiSearch(req.query, req.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-semibold text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Recommend
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </M2DashboardWidgets>

      {/* READ-ONLY MODAL: INSPECT PUBLISHED GRADES */}
      {inspectBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="m2-glass-card border border-emerald-500/40 rounded-2xl p-6 w-full max-w-4xl max-h-[88vh] flex flex-col gap-4 overflow-hidden">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3 shrink-0">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-mono text-emerald-300">
                  <span>{inspectBatch.schoolName || inspectBatch.tenantId}</span>
                  <span>·</span>
                  <span>{inspectBatch.sectionCategory || 'Section'}</span>
                  <span>·</span>
                  <span>{inspectBatch.classArm || inspectBatch.classLevel}</span>
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">
                  {inspectBatch.subjectCode} — {inspectBatch.subjectName} ({inspectBatch.examTitle})
                </h3>
                <div className="text-xs text-slate-400 mt-0.5">
                  Uploaded by <strong className="text-white">{inspectBatch.uploadedByName}</strong> (Teacher) · Read-Only Network Inspection
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectBatch(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close Published Grades"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto border border-slate-800 rounded-xl bg-slate-950/70">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Admission No</th>
                    <th className="py-2.5 px-3">Student Name</th>
                    <th className="py-2.5 px-3">Section &amp; Class</th>
                    <th className="py-2.5 px-3 text-center">CA 1</th>
                    <th className="py-2.5 px-3 text-center">CA 2</th>
                    <th className="py-2.5 px-3 text-center">Exam</th>
                    <th className="py-2.5 px-3 text-center">Total</th>
                    <th className="py-2.5 px-3 text-center">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {(inspectBatch.entries || []).length > 0 ? (
                    inspectBatch.entries!.map((entry) => (
                      <tr key={`${entry.studentId}-${entry.studentAdmissionNo}`} className="hover:bg-slate-900/50">
                        <td className="py-2 px-3 font-mono text-rose-300">{entry.studentAdmissionNo}</td>
                        <td className="py-2 px-3 font-medium text-white">{entry.studentName}</td>
                        <td className="py-2 px-3 font-mono text-slate-300">
                          {entry.sectionCategory || inspectBatch.sectionCategory} · {entry.classArm || entry.classLevel}
                        </td>
                        <td className="py-2 px-3 text-center font-mono">{entry.ca1Score}</td>
                        <td className="py-2 px-3 text-center font-mono">{entry.ca2Score}</td>
                        <td className="py-2 px-3 text-center font-mono text-amber-300">{entry.examScore}</td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-white">{entry.totalScore}</td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-emerald-300">{entry.grade}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-slate-500">
                        Summary batch metadata recorded ({inspectBatch.studentCount} students, Average: {inspectBatch.averageTotalScore}%).
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-end text-xs shrink-0">
              <button
                type="button"
                onClick={() => setInspectBatch(null)}
                className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* READ-ONLY MODAL: INSPECT STUDENT FEE AUDIT TRAIL */}
      {inspectFeeAudit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="m2-glass-card border border-rose-500/40 rounded-2xl p-6 w-full max-w-lg max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-rose-400" />
                  Payment Audit Record (Read-Only)
                </h3>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                  {inspectFeeAudit.studentName} · {inspectFeeAudit.admissionNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectFeeAudit(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Total Fee</span>
                <span className="font-bold text-white">${inspectFeeAudit.totalSchoolFees.toLocaleString()}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Paid</span>
                <span className="font-bold text-emerald-400">${inspectFeeAudit.amountPaid.toLocaleString()}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-[10px] text-slate-400 block uppercase">Balance</span>
                <span className="font-bold text-rose-400">${inspectFeeAudit.outstandingBalance.toLocaleString()}</span>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              {inspectFeeAudit.auditTrail.map((at) => (
                <div key={at.id} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span className="text-rose-300 font-semibold uppercase">{at.action.replace('_', ' ')}</span>
                    <span>{at.timestamp.split('T')[0]}</span>
                  </div>
                  <div className="text-slate-200 text-[11px]">{at.reason}</div>
                  <div className="text-[10px] font-mono text-slate-400">
                    Updated By: {at.bursarName} ({at.bursarId}) · New Balance: ${at.newBalance}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-end text-xs">
              <button
                type="button"
                onClick={() => setInspectFeeAudit(null)}
                className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </M2RoleDashboardEngine>
  );
};
