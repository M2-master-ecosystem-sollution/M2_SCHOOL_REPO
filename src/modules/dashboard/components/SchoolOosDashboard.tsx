/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: School Operations Officer (SCHOOL_OOS) Dashboard
 * Role: school_oos
 * Uses existing M2RoleDashboardEngine, UserPermissionEngine, and Central VisibilityEngine.
 * Strictly tenant-scoped with audit logging, on-behalf-of attribution, and no self-approval.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BedDouble,
  ClipboardList,
  Download,
  FileBarChart2,
  Package,
  Printer,
  ShoppingCart,
  ShieldCheck,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useM2Core } from '../../../hooks/useM2Core';
import { getRoleSkinTheme } from '../../../core/theme-skins';
import { SCHOOL_OOS_ROLE_DEFINITION } from '../../../core/permission-engine';
import { VisibilityEngine } from '../../../core/visibility-engine';
import { formatMoney, opsRequest } from '../../../lib/ops-api';
import {
  M2QuickActionItem,
  M2QuickActions,
  M2RoleDashboardEngine,
  M2RoleNavLink,
  M2StatItem,
  M2StatisticsGrid,
  M2WelcomeCard,
  getSkinVisualTokens,
} from '../universal';
import { OperationsApprovalsInbox } from '../../operations/OperationsApprovalsInbox';

interface SchoolOosDashboardProps {
  onNavigateToModule: (moduleId: string) => void;
}

type OosTab = 'overview' | 'requests' | 'procurement' | 'maintenance' | 'activities' | 'reports';

interface OpsRequestItem {
  id: string;
  reference: string;
  title: string;
  requestType: string;
  priority: string;
  quantity?: number;
  estimatedCost?: number;
  description: string;
  status: string;
  onBehalfOfName: string;
  department: string;
  recordedById: string;
  recordedByName: string;
  createdAt: string;
}

interface ProcurementItem {
  id: string;
  reference: string;
  itemName: string;
  vendor: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  status: string;
  onBehalfOfName?: string;
  department?: string;
  recordedById: string;
  recordedByName: string;
  createdAt: string;
}

interface MaintenanceItem {
  id: string;
  reference: string;
  title: string;
  location: string;
  category: string;
  priority: string;
  estimatedCost?: number;
  assignedTo?: string;
  status: string;
  description: string;
  onBehalfOfName?: string;
  department?: string;
  createdAt: string;
}

interface SchoolActivityItem {
  id: string;
  reference: string;
  title: string;
  category: string;
  activityDate: string;
  venue: string;
  status: string;
  estimatedBudget?: number;
  onBehalfOfName?: string;
  department?: string;
}

interface OperationsReportSummary {
  generatedAt: string;
  schoolName: string;
  generatedBy: string;
  inventory: { totalItems: number; totalUnits: number; totalValue: number; lowStockItems: number };
  stockMovements: { totalLogs: number; stockIn: number; stockOut: number };
  requests: { total: number; submitted: number; approved: number; fulfilled: number };
  procurement: { totalOrders: number; pendingApproval: number; totalCommittedCost: number };
  expenses: { totalRecords: number; approvedTotal: number; pendingTotal: number; monthlyBudget: number };
  maintenance: { totalTickets: number; open: number; completed: number };
  activities: { total: number; upcoming: number; completed: number };
}

export const SchoolOosDashboard: React.FC<SchoolOosDashboardProps> = ({ onNavigateToModule }) => {
  const { activeTenant, userSession, permissionEngine } = useM2Core();
  const visibilityEngine = useMemo(() => VisibilityEngine.getInstance(), []);
  const roleSkin = getRoleSkinTheme(userSession?.role || 'school_oos');
  const tokens = getSkinVisualTokens(roleSkin);

  const isSchoolAdmin = userSession?.role === 'school_admin';
  const [activeTab, setActiveTab] = useState<OosTab>('overview');
  const [requests, setRequests] = useState<OpsRequestItem[]>([]);
  const [orders, setOrders] = useState<ProcurementItem[]>([]);
  const [tickets, setTickets] = useState<MaintenanceItem[]>([]);
  const [activities, setActivities] = useState<SchoolActivityItem[]>([]);
  const [report, setReport] = useState<OperationsReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Forms
  const [reqForm, setReqForm] = useState({
    title: '',
    requestType: 'Supplies',
    priority: 'Medium',
    quantity: '',
    estimatedCost: '',
    onBehalfOfName: '',
    department: '',
    description: '',
  });
  const [procForm, setProcForm] = useState({
    itemName: '',
    vendor: '',
    quantity: '1',
    unitCost: '',
    onBehalfOfName: '',
    department: '',
    notes: '',
  });
  const [maintForm, setMaintForm] = useState({
    title: '',
    location: '',
    category: 'Building',
    priority: 'Medium',
    estimatedCost: '',
    assignedTo: '',
    onBehalfOfName: '',
    department: '',
    description: '',
  });
  const [actForm, setActForm] = useState({
    title: '',
    category: 'Assembly',
    activityDate: new Date().toISOString().slice(0, 10),
    venue: '',
    estimatedBudget: '',
    onBehalfOfName: '',
    department: '',
    notes: '',
  });

  const canAccessInventory = permissionEngine.canAccessModule('MOD-22', userSession, activeTenant.id);
  const canAccessExpenses = permissionEngine.canAccessModule('MOD-16', userSession, activeTenant.id);
  const canAccessHostel = permissionEngine.canAccessModule('MOD-23', userSession, activeTenant.id);
  const canAccessChat = permissionEngine.canAccessChatModule(userSession);
  const canAccessLibrary = permissionEngine.canAccessModule('MOD-13', userSession, activeTenant.id);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = `?tenantId=${encodeURIComponent(activeTenant.id)}`;
      const [reqRes, procRes, maintRes, actRes, repRes] = await Promise.all([
        opsRequest<{ requests: OpsRequestItem[] }>(`/api/ops/requests${qs}`),
        opsRequest<{ orders: ProcurementItem[] }>(`/api/ops/procurement${qs}`),
        opsRequest<{ tickets: MaintenanceItem[] }>(`/api/ops/maintenance${qs}`),
        opsRequest<{ activities: SchoolActivityItem[] }>(`/api/ops/activities${qs}`),
        opsRequest<{ report: OperationsReportSummary }>(`/api/ops/reports${qs}`),
      ]);
      setRequests(reqRes.requests || []);
      setOrders(procRes.orders || []);
      setTickets(maintRes.tickets || []);
      setActivities(actRes.activities || []);
      setReport(repRes.report || null);
    } catch (err: any) {
      setError(err.message || 'Unable to load school operations workspace.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ request: OpsRequestItem }>('/api/ops/requests', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          ...reqForm,
          quantity: reqForm.quantity ? Number(reqForm.quantity) : undefined,
          estimatedCost: reqForm.estimatedCost ? Number(reqForm.estimatedCost) : undefined,
          status: 'submitted',
        },
      });
      setRequests((prev) => [res.request, ...prev]);
      setReqForm({ title: '', requestType: 'Supplies', priority: 'Medium', quantity: '', estimatedCost: '', onBehalfOfName: '', department: '', description: '' });
      setNotice(`Request ${res.request.reference} submitted for School Admin approval.`);
      void loadWorkspace();
    } catch (err: any) {
      setError(err.message || 'Failed to submit request.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestStatus = async (id: string, status: 'approved' | 'rejected' | 'fulfilled') => {
    setError(null);
    try {
      const res = await opsRequest<{ request: OpsRequestItem }>(`/api/ops/requests/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status },
      });
      setRequests((prev) => prev.map((r) => (r.id === id ? res.request : r)));
    } catch (err: any) {
      setError(err.message || 'Failed to update request.');
    }
  };

  const handleSubmitProcurement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ order: ProcurementItem }>('/api/ops/procurement', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          ...procForm,
          quantity: Number(procForm.quantity) || 1,
          unitCost: Number(procForm.unitCost) || 0,
          status: 'pending_approval',
        },
      });
      setOrders((prev) => [res.order, ...prev]);
      setProcForm({ itemName: '', vendor: '', quantity: '1', unitCost: '', onBehalfOfName: '', department: '', notes: '' });
      setNotice(`Procurement order ${res.order.reference} submitted for approval.`);
      void loadWorkspace();
    } catch (err: any) {
      setError(err.message || 'Failed to create procurement order.');
    } finally {
      setSaving(false);
    }
  };

  const handleProcurementStatus = async (id: string, status: 'approved' | 'rejected' | 'ordered' | 'received') => {
    setError(null);
    try {
      const res = await opsRequest<{ order: ProcurementItem }>(`/api/ops/procurement/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status },
      });
      setOrders((prev) => prev.map((o) => (o.id === id ? res.order : o)));
    } catch (err: any) {
      setError(err.message || 'Failed to update procurement order.');
    }
  };

  const handleSubmitMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ ticket: MaintenanceItem }>('/api/ops/maintenance', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          ...maintForm,
          estimatedCost: maintForm.estimatedCost ? Number(maintForm.estimatedCost) : undefined,
        },
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setMaintForm({ title: '', location: '', category: 'Building', priority: 'Medium', estimatedCost: '', assignedTo: '', onBehalfOfName: '', department: '', description: '' });
      setNotice(`Maintenance ticket ${res.ticket.reference} recorded.`);
      void loadWorkspace();
    } catch (err: any) {
      setError(err.message || 'Failed to record maintenance ticket.');
    } finally {
      setSaving(false);
    }
  };

  const handleMaintenanceStatus = async (id: string, status: 'in_progress' | 'completed') => {
    setError(null);
    try {
      const res = await opsRequest<{ ticket: MaintenanceItem }>(`/api/ops/maintenance/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status },
      });
      setTickets((prev) => prev.map((t) => (t.id === id ? res.ticket : t)));
    } catch (err: any) {
      setError(err.message || 'Failed to update maintenance ticket.');
    }
  };

  const handleSubmitActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await opsRequest<{ activity: SchoolActivityItem }>('/api/ops/activities', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          ...actForm,
          estimatedBudget: actForm.estimatedBudget ? Number(actForm.estimatedBudget) : undefined,
        },
      });
      setActivities((prev) => [res.activity, ...prev]);
      setActForm({ title: '', category: 'Assembly', activityDate: new Date().toISOString().slice(0, 10), venue: '', estimatedBudget: '', onBehalfOfName: '', department: '', notes: '' });
      setNotice(`School activity ${res.activity.reference} scheduled.`);
      void loadWorkspace();
    } catch (err: any) {
      setError(err.message || 'Failed to save activity.');
    } finally {
      setSaving(false);
    }
  };

  const handleActivityStatus = async (id: string, status: 'in_progress' | 'completed' | 'cancelled') => {
    setError(null);
    try {
      const res = await opsRequest<{ activity: SchoolActivityItem }>(`/api/ops/activities/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status },
      });
      setActivities((prev) => prev.map((a) => (a.id === id ? res.activity : a)));
    } catch (err: any) {
      setError(err.message || 'Failed to update activity.');
    }
  };

  const handleDownloadReportCsv = () => {
    if (!report) return;
    const rows = [
      ['Metric', 'Value'],
      ['School', report.schoolName],
      ['Generated By', report.generatedBy],
      ['Generated At', report.generatedAt],
      ['Inventory Items', String(report.inventory.totalItems)],
      ['Inventory Units', String(report.inventory.totalUnits)],
      ['Inventory Asset Value', String(report.inventory.totalValue)],
      ['Low Stock Alerts', String(report.inventory.lowStockItems)],
      ['Stock In Total', String(report.stockMovements.stockIn)],
      ['Stock Out Total', String(report.stockMovements.stockOut)],
      ['Requests Total', String(report.requests.total)],
      ['Requests Submitted', String(report.requests.submitted)],
      ['Procurement Orders', String(report.procurement.totalOrders)],
      ['Procurement Committed Cost', String(report.procurement.totalCommittedCost)],
      ['Expenses Approved', String(report.expenses.approvedTotal)],
      ['Expenses Pending Approval', String(report.expenses.pendingTotal)],
      ['Maintenance Open Tickets', String(report.maintenance.open)],
      ['School Activities Upcoming', String(report.activities.upcoming)],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTenant.code || 'school'}-operations-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stats: M2StatItem[] = [
    {
      id: 'inv-units',
      label: visibilityEngine.resolveDisplayName('Inventory Management'),
      value: loading ? '—' : report?.inventory.totalItems ?? 0,
      detail: `${report?.inventory.totalUnits ?? 0} units · ${report?.inventory.lowStockItems ?? 0} low stock`,
      icon: 'layers',
      tone: (report?.inventory.lowStockItems ?? 0) > 0 ? 'amber' : 'cyan',
      onClick: canAccessInventory ? () => onNavigateToModule('MOD-22') : undefined,
      testId: 'oos-stat-inventory',
    },
    {
      id: 'open-requests',
      label: visibilityEngine.resolveDisplayName('Request Management'),
      value: loading ? '—' : requests.length,
      detail: `${report?.requests.submitted ?? 0} awaiting approval`,
      icon: 'clipboardList',
      tone: 'default',
      onClick: () => setActiveTab('requests'),
      testId: 'oos-stat-requests',
    },
    {
      id: 'expenses-pending',
      label: visibilityEngine.resolveDisplayName('Expenses Management'),
      value: loading ? '—' : formatMoney(report?.expenses.pendingTotal ?? 0),
      detail: `Approved: ${formatMoney(report?.expenses.approvedTotal ?? 0)}`,
      icon: 'wallet',
      tone: 'amber',
      onClick: canAccessExpenses ? () => onNavigateToModule('MOD-16') : undefined,
      testId: 'oos-stat-expenses',
    },
    {
      id: 'open-maint',
      label: visibilityEngine.resolveDisplayName('Maintenance Management'),
      value: loading ? '—' : report?.maintenance.open ?? 0,
      detail: `${report?.activities.upcoming ?? 0} upcoming activities`,
      icon: 'activity',
      tone: 'emerald',
      onClick: () => setActiveTab('maintenance'),
      testId: 'oos-stat-maintenance',
    },
  ];

  // All 8 assigned modules rendered via Central Visibility Engine display names
  const assignedModuleActions: M2QuickActionItem[] = [
    {
      id: 'mod-inventory',
      label: visibilityEngine.resolveDisplayName('Inventory Management'),
      description: 'MOD-22 · Active (assets & store)',
      icon: 'layers',
      variant: 'primary',
      disabled: !canAccessInventory,
      onClick: () => onNavigateToModule('MOD-22'),
      testId: 'oos-module-inventory',
    },
    {
      id: 'mod-stock',
      label: visibilityEngine.resolveDisplayName('Stock Management'),
      description: 'MOD-24 · Active (stock ledger & vouchers)',
      icon: 'clipboardCheck',
      onClick: () => onNavigateToModule('MOD-24'),
      testId: 'oos-module-stock',
    },
    {
      id: 'mod-requests',
      label: visibilityEngine.resolveDisplayName('Request Management'),
      description: 'MOD-25 · Active (submit to School Admin)',
      icon: 'clipboardList',
      onClick: () => onNavigateToModule('MOD-25'),
      testId: 'oos-module-requests',
    },
    {
      id: 'mod-procurement',
      label: visibilityEngine.resolveDisplayName('Procurement Management'),
      description: 'MOD-26 · Active (purchase orders)',
      icon: 'receipt',
      onClick: () => onNavigateToModule('MOD-26'),
      testId: 'oos-module-procurement',
    },
    {
      id: 'mod-expenses',
      label: visibilityEngine.resolveDisplayName('Expenses Management'),
      description: 'MOD-16 · Active (record & submit)',
      icon: 'wallet',
      disabled: !canAccessExpenses,
      onClick: () => onNavigateToModule('MOD-16'),
      testId: 'oos-module-expenses',
    },
    {
      id: 'mod-maintenance',
      label: visibilityEngine.resolveDisplayName('Maintenance Management'),
      description: 'MOD-27 · Active (facility work orders)',
      icon: 'settings',
      onClick: () => onNavigateToModule('MOD-27'),
      testId: 'oos-module-maintenance',
    },
    {
      id: 'mod-activities',
      label: visibilityEngine.resolveDisplayName('School Activities'),
      description: 'MOD-28 · Active (events & logistics)',
      icon: 'calendar',
      onClick: () => onNavigateToModule('MOD-28'),
      testId: 'oos-module-activities',
    },
    {
      id: 'mod-reports',
      label: visibilityEngine.resolveDisplayName('Operations Reports'),
      description: 'MOD-29 · Active (reports & submit)',
      icon: 'analytics',
      onClick: () => onNavigateToModule('MOD-29'),
      testId: 'oos-module-reports',
    },
    {
      id: 'mod-hostel',
      label: visibilityEngine.resolveDisplayName('Hostel Management'),
      description: 'MOD-23 · Active (rooms, bookings & receipts)',
      icon: 'building',
      disabled: !canAccessHostel,
      onClick: () => onNavigateToModule('MOD-23'),
      testId: 'oos-module-hostel',
    },
  ];

  const navLinks: M2RoleNavLink[] = [
    { id: 'home', label: 'Home', icon: 'home', active: activeTab === 'overview', onClick: () => setActiveTab('overview') },
    ...(canAccessInventory
      ? [{ id: 'inventory', label: 'Inventory', icon: 'layers' as const, onClick: () => onNavigateToModule('MOD-22') }]
      : []),
    ...(canAccessExpenses
      ? [{ id: 'expenses', label: 'Expenses', icon: 'wallet' as const, onClick: () => onNavigateToModule('MOD-16') }]
      : []),
    ...(canAccessHostel
      ? [{ id: 'hostel', label: 'Hostel', icon: 'building' as const, onClick: () => onNavigateToModule('MOD-23') }]
      : []),
    ...(canAccessChat
      ? [{ id: 'chat', label: 'Messages', icon: 'message' as const, onClick: () => onNavigateToModule('MOD-06') }]
      : []),
    ...(canAccessLibrary
      ? [{ id: 'library', label: 'Library', icon: 'book' as const, onClick: () => onNavigateToModule('MOD-13') }]
      : []),
    { id: 'profile', label: 'Profile', icon: 'userCircle', onClick: () => onNavigateToModule('MOD-12') },
  ];

  const tabItems: Array<{ id: OosTab; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Overview', icon: ShieldCheck },
    { id: 'requests', label: 'Requests', icon: ClipboardList },
    { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
    { id: 'maintenance', label: 'Maintenance', icon: Wrench },
    { id: 'activities', label: 'Activities', icon: Activity },
    { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  ];

  return (
    <M2RoleDashboardEngine role="school_oos" testId="school-oos-dashboard-root" navigationLinks={navLinks}>
      <M2WelcomeCard
        roleLabel={visibilityEngine.cleanUserFacingText(SCHOOL_OOS_ROLE_DEFINITION.fullName)}
        greetingName={userSession?.fullName || SCHOOL_OOS_ROLE_DEFINITION.displayName}
        institutionName={activeTenant.name}
        identifierText={userSession?.staffId || userSession?.username}
        avatarUrl={userSession?.avatarUrl}
        icon="layers"
        roleSkin={roleSkin}
        meta={[
          { label: 'Role', value: SCHOOL_OOS_ROLE_DEFINITION.displayName },
          { label: 'School Code', value: activeTenant.code },
        ]}
        primaryActions={
          <>
            {canAccessInventory && (
              <button
                type="button"
                onClick={() => onNavigateToModule('MOD-22')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${tokens.primaryButton}`}
              >
                <Package className="w-3.5 h-3.5" /> Inventory &amp; Stock
              </button>
            )}
            {canAccessExpenses && (
              <button
                type="button"
                onClick={() => onNavigateToModule('MOD-16')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${tokens.secondaryButton}`}
              >
                <Wallet className="w-3.5 h-3.5" /> Expenses
              </button>
            )}
            {canAccessHostel && (
              <button
                type="button"
                onClick={() => onNavigateToModule('MOD-23')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${tokens.secondaryButton}`}
              >
                <BedDouble className="w-3.5 h-3.5" /> Hostel
              </button>
            )}
          </>
        }
      />

      <div className="no-print flex flex-wrap gap-2">
        {tabItems.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`oos-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                active
                  ? 'bg-cyan-700/90 border-cyan-300/70 text-white'
                  : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:text-white hover:border-cyan-400/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {visibilityEngine.cleanUserFacingText(error)}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-950/70 border border-emerald-500/50 px-4 py-2.5 text-xs text-emerald-200">
          {visibilityEngine.cleanUserFacingText(notice)}
        </div>
      )}

      {activeTab === 'overview' && (
        <>
          <M2StatisticsGrid items={stats} roleSkin={roleSkin} />
          <M2QuickActions
            title="Assigned Operations Modules"
            actions={assignedModuleActions}
            roleSkin={roleSkin}
            columnsClassName="grid-cols-2 sm:grid-cols-4"
          />
          <div className="m2-glass-card rounded-2xl p-4 border border-cyan-500/30 text-xs text-slate-300 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-white">Tenant Isolation &amp; Governance Safeguards</div>
              <p className="text-slate-300 leading-relaxed">
                All actions are scoped exclusively to <span className="font-semibold text-white">{activeTenant.name}</span> and logged in the audit trail. Expense and procurement approvals are reserved for School Admin — self-approval is blocked on the server.
              </p>
            </div>
          </div>
          <OperationsApprovalsInbox
            mode="oos"
            tenantId={activeTenant.id}
            schoolName={activeTenant.name}
            schoolCode={activeTenant.code}
            onStatusChanged={() => void loadWorkspace()}
          />
        </>
      )}

      {activeTab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSubmitRequest} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-white">New Operational Request</h3>
            <input required placeholder="Request title" value={reqForm.title} onChange={(e) => setReqForm((p) => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={reqForm.requestType} onChange={(e) => setReqForm((p) => ({ ...p, requestType: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
                {['Supplies', 'Equipment', 'Repair', 'Logistics', 'Funding', 'Other'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select value={reqForm.priority} onChange={(e) => setReqForm((p) => ({ ...p, priority: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
                {['Low', 'Medium', 'High', 'Urgent'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="On behalf of (Staff Name)" value={reqForm.onBehalfOfName} onChange={(e) => setReqForm((p) => ({ ...p, onBehalfOfName: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
              <input required placeholder="Department" value={reqForm.department} onChange={(e) => setReqForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={0} placeholder="Qty (optional)" value={reqForm.quantity} onChange={(e) => setReqForm((p) => ({ ...p, quantity: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
              <input type="number" min={0} placeholder="Est. Cost (optional)" value={reqForm.estimatedCost} onChange={(e) => setReqForm((p) => ({ ...p, estimatedCost: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            </div>
            <textarea required rows={3} placeholder="Description / justification" value={reqForm.description} onChange={(e) => setReqForm((p) => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <button type="submit" disabled={saving} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer">
              {saving ? 'Submitting...' : 'Submit Request for Approval'}
            </button>
          </form>

          <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-white">Requests Register ({requests.length})</h3>
            {requests.length === 0 ? (
              <p className="text-slate-400 py-8 text-center">No operational requests recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-[28rem] overflow-y-auto">
                {requests.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-cyan-300 mr-2">{r.reference}</span>
                        <span className="font-semibold text-white">{r.title}</span>
                      </div>
                      <span className="capitalize font-semibold text-amber-300">{r.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      On behalf of: <span className="text-slate-200">{r.onBehalfOfName}</span> ({r.department}) · {r.requestType} · Priority: {r.priority}
                    </div>
                    <p className="text-slate-300">{r.description}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {isSchoolAdmin && r.status === 'submitted' && r.recordedById !== userSession?.id && (
                        <>
                          <button type="button" onClick={() => handleRequestStatus(r.id, 'approved')} className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-500/50 text-emerald-300 cursor-pointer">Approve</button>
                          <button type="button" onClick={() => handleRequestStatus(r.id, 'rejected')} className="px-2.5 py-1 rounded-lg bg-rose-950 border border-rose-500/50 text-rose-300 cursor-pointer">Reject</button>
                        </>
                      )}
                      {r.status === 'approved' && (
                        <button type="button" onClick={() => handleRequestStatus(r.id, 'fulfilled')} className="px-2.5 py-1 rounded-lg bg-cyan-950 border border-cyan-500/50 text-cyan-300 cursor-pointer">Mark Fulfilled</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'procurement' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSubmitProcurement} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-white">New Procurement Order</h3>
            <input required placeholder="Item / Material name" value={procForm.itemName} onChange={(e) => setProcForm((p) => ({ ...p, itemName: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input required placeholder="Vendor / Supplier" value={procForm.vendor} onChange={(e) => setProcForm((p) => ({ ...p, vendor: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min={1} placeholder="Quantity" value={procForm.quantity} onChange={(e) => setProcForm((p) => ({ ...p, quantity: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
              <input required type="number" min={0} step="any" placeholder="Unit Cost" value={procForm.unitCost} onChange={(e) => setProcForm((p) => ({ ...p, unitCost: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="On behalf of (Staff)" value={procForm.onBehalfOfName} onChange={(e) => setProcForm((p) => ({ ...p, onBehalfOfName: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
              <input placeholder="Department" value={procForm.department} onChange={(e) => setProcForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            </div>
            <textarea rows={2} placeholder="Notes / specifications" value={procForm.notes} onChange={(e) => setProcForm((p) => ({ ...p, notes: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <button type="submit" disabled={saving} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer">
              {saving ? 'Submitting...' : 'Submit Purchase Order'}
            </button>
          </form>

          <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-white">Procurement Register ({orders.length})</h3>
            {orders.length === 0 ? (
              <p className="text-slate-400 py-8 text-center">No procurement orders recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-[28rem] overflow-y-auto">
                {orders.map((o) => (
                  <div key={o.id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-cyan-300 mr-2">{o.reference}</span>
                        <span className="font-semibold text-white">{o.itemName}</span>
                        <span className="text-slate-400 ml-1.5">×{o.quantity}</span>
                      </div>
                      <span className="font-semibold text-emerald-300">{formatMoney(o.totalCost)}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Vendor: {o.vendor} · Status: <span className="capitalize text-amber-300">{o.status.replace('_', ' ')}</span>
                      {o.onBehalfOfName || o.department ? ` · On behalf of: ${o.onBehalfOfName || 'N/A'} (${o.department || 'General'})` : ''}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {isSchoolAdmin && o.status === 'pending_approval' && o.recordedById !== userSession?.id && (
                        <>
                          <button type="button" onClick={() => handleProcurementStatus(o.id, 'approved')} className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-500/50 text-emerald-300 cursor-pointer">Approve</button>
                          <button type="button" onClick={() => handleProcurementStatus(o.id, 'rejected')} className="px-2.5 py-1 rounded-lg bg-rose-950 border border-rose-500/50 text-rose-300 cursor-pointer">Reject</button>
                        </>
                      )}
                      {o.status === 'approved' && (
                        <button type="button" onClick={() => handleProcurementStatus(o.id, 'ordered')} className="px-2.5 py-1 rounded-lg bg-blue-950 border border-blue-500/50 text-blue-300 cursor-pointer">Mark Ordered</button>
                      )}
                      {o.status === 'ordered' && (
                        <button type="button" onClick={() => handleProcurementStatus(o.id, 'received')} className="px-2.5 py-1 rounded-lg bg-cyan-950 border border-cyan-500/50 text-cyan-300 cursor-pointer">Mark Received</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'maintenance' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSubmitMaintenance} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-white">Log Maintenance Ticket</h3>
            <input required placeholder="Issue title" value={maintForm.title} onChange={(e) => setMaintForm((p) => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <input required placeholder="Location / Room / Block" value={maintForm.location} onChange={(e) => setMaintForm((p) => ({ ...p, location: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={maintForm.category} onChange={(e) => setMaintForm((p) => ({ ...p, category: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
                {['Electrical', 'Plumbing', 'Furniture', 'IT / Equipment', 'Building', 'Grounds', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={maintForm.priority} onChange={(e) => setMaintForm((p) => ({ ...p, priority: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
                {['Low', 'Medium', 'High', 'Critical'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Reported by (Staff)" value={maintForm.onBehalfOfName} onChange={(e) => setMaintForm((p) => ({ ...p, onBehalfOfName: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
              <input placeholder="Department" value={maintForm.department} onChange={(e) => setMaintForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            </div>
            <input placeholder="Assigned technician (optional)" value={maintForm.assignedTo} onChange={(e) => setMaintForm((p) => ({ ...p, assignedTo: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <textarea rows={2} placeholder="Issue details" value={maintForm.description} onChange={(e) => setMaintForm((p) => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <button type="submit" disabled={saving} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer">
              {saving ? 'Saving...' : 'Record Maintenance Ticket'}
            </button>
          </form>

          <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-white">Maintenance Tickets ({tickets.length})</h3>
            {tickets.length === 0 ? (
              <p className="text-slate-400 py-8 text-center">No maintenance tickets logged yet.</p>
            ) : (
              <div className="space-y-2 max-h-[28rem] overflow-y-auto">
                {tickets.map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-cyan-300 mr-2">{t.reference}</span>
                        <span className="font-semibold text-white">{t.title}</span>
                      </div>
                      <span className="capitalize font-semibold text-amber-300">{t.status.replace('_', ' ')}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {t.location} · {t.category} · Priority: {t.priority}
                      {t.onBehalfOfName || t.department ? ` · Reported for: ${t.onBehalfOfName || 'N/A'} (${t.department || 'General'})` : ''}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {t.status !== 'in_progress' && t.status !== 'completed' && (
                        <button type="button" onClick={() => handleMaintenanceStatus(t.id, 'in_progress')} className="px-2.5 py-1 rounded-lg bg-blue-950 border border-blue-500/50 text-blue-300 cursor-pointer">Start Work</button>
                      )}
                      {t.status !== 'completed' && (
                        <button type="button" onClick={() => handleMaintenanceStatus(t.id, 'completed')} className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-500/50 text-emerald-300 cursor-pointer">Mark Completed</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'activities' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSubmitActivity} className="m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-white">Record School Activity</h3>
            <input required placeholder="Activity title" value={actForm.title} onChange={(e) => setActForm((p) => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <select value={actForm.category} onChange={(e) => setActForm((p) => ({ ...p, category: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white">
                {['Assembly', 'Sports', 'Exam Logistics', 'PTA / Meeting', 'Ceremony', 'Facility', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input required type="date" value={actForm.activityDate} onChange={(e) => setActForm((p) => ({ ...p, activityDate: e.target.value }))} className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            </div>
            <input placeholder="Venue" value={actForm.venue} onChange={(e) => setActForm((p) => ({ ...p, venue: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Organizer (Staff)" value={actForm.onBehalfOfName} onChange={(e) => setActForm((p) => ({ ...p, onBehalfOfName: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
              <input placeholder="Department" value={actForm.department} onChange={(e) => setActForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            </div>
            <input type="number" min={0} placeholder="Estimated Budget (optional)" value={actForm.estimatedBudget} onChange={(e) => setActForm((p) => ({ ...p, estimatedBudget: e.target.value }))} className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white" />
            <button type="submit" disabled={saving} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/70 text-white font-semibold cursor-pointer">
              {saving ? 'Saving...' : 'Schedule Activity'}
            </button>
          </form>

          <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-white">School Activities ({activities.length})</h3>
            {activities.length === 0 ? (
              <p className="text-slate-400 py-8 text-center">No school activities scheduled yet.</p>
            ) : (
              <div className="space-y-2 max-h-[28rem] overflow-y-auto">
                {activities.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-cyan-300 mr-2">{a.reference}</span>
                        <span className="font-semibold text-white">{a.title}</span>
                      </div>
                      <span className="capitalize font-semibold text-emerald-300">{a.status.replace('_', ' ')}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {a.activityDate} · {a.venue} · {a.category}
                      {a.onBehalfOfName || a.department ? ` · Organizer: ${a.onBehalfOfName || 'N/A'} (${a.department || 'General'})` : ''}
                    </div>
                    {a.status !== 'completed' && a.status !== 'cancelled' && (
                      <div className="flex gap-1.5 pt-1">
                        <button type="button" onClick={() => handleActivityStatus(a.id, 'in_progress')} className="px-2.5 py-1 rounded-lg bg-blue-950 border border-blue-500/50 text-blue-300 cursor-pointer">In Progress</button>
                        <button type="button" onClick={() => handleActivityStatus(a.id, 'completed')} className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-500/50 text-emerald-300 cursor-pointer">Complete</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="m2-glass-card rounded-2xl p-5 border border-cyan-500/30 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Operations Summary Report</h3>
              <p className="text-xs text-slate-400">
                {activeTenant.name} · Generated {report ? new Date(report.generatedAt).toLocaleString() : '—'}
              </p>
            </div>
            <div className="no-print flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadReportCsv}
                disabled={!report}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-400/50 text-cyan-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 border border-cyan-300/60 text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>

          {report && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                ['Inventory', `${report.inventory.totalItems} items / ${report.inventory.totalUnits} units`, `Value: ${formatMoney(report.inventory.totalValue)} · Low: ${report.inventory.lowStockItems}`],
                ['Stock Movements', `${report.stockMovements.totalLogs} logged`, `In: +${report.stockMovements.stockIn} · Out: -${report.stockMovements.stockOut}`],
                ['Requests', `${report.requests.total} total`, `Submitted: ${report.requests.submitted} · Fulfilled: ${report.requests.fulfilled}`],
                ['Procurement', `${report.procurement.totalOrders} orders`, `Committed: ${formatMoney(report.procurement.totalCommittedCost)}`],
                ['Expenses (Approved)', formatMoney(report.expenses.approvedTotal), `Pending: ${formatMoney(report.expenses.pendingTotal)}`],
                ['Monthly Budget', formatMoney(report.expenses.monthlyBudget), `${report.expenses.totalRecords} entries`],
                ['Maintenance', `${report.maintenance.open} open`, `Completed: ${report.maintenance.completed}`],
                ['School Activities', `${report.activities.upcoming} upcoming`, `Completed: ${report.activities.completed}`],
              ].map(([title, main, sub]) => (
                <div key={title} className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-400">{title}</div>
                  <div className="text-base font-bold text-white">{main}</div>
                  <div className="text-[11px] text-cyan-300">{sub}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </M2RoleDashboardEngine>
  );
};
