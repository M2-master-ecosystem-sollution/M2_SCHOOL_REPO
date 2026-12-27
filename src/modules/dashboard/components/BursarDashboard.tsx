/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Bursar Financial Operations Dashboard
 * Role: bursar
 * Upgraded to M2 Universal Role Dashboard Engine with real tenant-scoped fee data,
 * honest daily/monthly collections derived from payment audit trails, and server-authoritative permissions.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useM2Core } from '../../../hooks/useM2Core';
import { getRoleSkinTheme } from '../../../core/theme-skins';
import { StudentFeeRecord } from '../../../core/types';
import {
  OfficialDocumentModal,
  OfficialDocumentPayload,
} from '../../../components/common/OfficialDocumentModal';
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

interface BursarDashboardProps {
  onNavigateToModule: (moduleId: string) => void;
}

export const BursarDashboard: React.FC<BursarDashboardProps> = ({ onNavigateToModule }) => {
  const {
    activeTenant,
    feeEngine,
    userSession,
    permissionEngine,
    connectivityDriver,
  } = useM2Core();
  const roleSkin = getRoleSkinTheme(userSession?.role || 'bursar');
  const tokens = getSkinVisualTokens(roleSkin);

  const [feeRecords, setFeeRecords] = useState<StudentFeeRecord[]>([]);
  const [canWriteFees, setCanWriteFees] = useState<boolean>(() =>
    permissionEngine.canRecordFees(userSession)
  );
  const [isLoading, setIsLoading] = useState(true);
  const [officialDoc, setOfficialDoc] = useState<OfficialDocumentPayload | null>(null);

  const currentSession = activeTenant.configuration?.currentAcademicYear || '2026/2027';

  const fetchFinancialData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await feeEngine.getFeeRegister(activeTenant.id, currentSession, 'Term 1', userSession);
      if (res.success && res.records) {
        setFeeRecords(res.records);
      } else {
        setFeeRecords([]);
      }
      const maybeCanEdit = (res as { canEdit?: boolean }).canEdit;
      if (typeof maybeCanEdit === 'boolean') {
        setCanWriteFees(maybeCanEdit);
      } else {
        setCanWriteFees(permissionEngine.canRecordFees(userSession));
      }
    } catch (err) {
      console.error('Failed to load financial records', err);
    } finally {
      setIsLoading(false);
    }
  }, [activeTenant.id, currentSession, feeEngine, userSession, permissionEngine]);

  useEffect(() => {
    void fetchFinancialData();
    const unsub = connectivityDriver.subscribeMany(
      ['payment:recorded', 'fee:register_updated'],
      (envelope) => {
        if (envelope.tenantId === activeTenant.id || envelope.tenantId === 'system') {
          void fetchFinancialData();
        }
      }
    );
    return () => unsub();
  }, [fetchFinancialData, connectivityDriver, activeTenant.id]);

  const metrics = useMemo(() => {
    const totalBilled = feeRecords.reduce((acc, r) => acc + r.totalSchoolFees, 0);
    const totalCollected = feeRecords.reduce((acc, r) => acc + r.amountPaid, 0);
    const totalOutstanding = feeRecords.reduce((acc, r) => acc + r.outstandingBalance, 0);
    const paidCount = feeRecords.filter((r) => r.paymentStatus === 'PAID').length;
    const partialCount = feeRecords.filter((r) => r.paymentStatus === 'PARTIALLY_PAID').length;
    const unpaidCount = feeRecords.filter((r) => r.paymentStatus === 'UNPAID').length;
    const clearanceRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

    const now = new Date();
    const todayPrefix = now.toISOString().slice(0, 10);
    const monthPrefix = now.toISOString().slice(0, 7);
    let dailyCollections = 0;
    let monthlyCollections = 0;

    const txItems: Array<{
      id: string;
      studentName: string;
      admissionNumber: string;
      reason: string;
      amount: number;
      timestamp: string;
      action: string;
      feeRecord: StudentFeeRecord;
    }> = [];

    for (const r of feeRecords) {
      for (const entry of r.auditTrail || []) {
        const delta = Math.max(0, (entry.newPaid || 0) - (entry.previousPaid || 0));
        if (entry.timestamp?.startsWith(todayPrefix)) {
          dailyCollections += delta;
        }
        if (entry.timestamp?.startsWith(monthPrefix)) {
          monthlyCollections += delta;
        }
        txItems.push({
          id: entry.id,
          studentName: r.studentName,
          admissionNumber: r.admissionNumber,
          reason: entry.reason || entry.action.replace(/_/g, ' '),
          amount: delta,
          timestamp: entry.timestamp || '',
          action: entry.action,
          feeRecord: r,
        });
      }
    }

    txItems.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

    return {
      totalBilled,
      totalCollected,
      totalOutstanding,
      paidCount,
      partialCount,
      unpaidCount,
      clearanceRate,
      dailyCollections,
      monthlyCollections,
      txItems,
    };
  }, [feeRecords]);

  const openFeeRegister = () => {
    connectivityDriver.setUiIntent('MOD-02', 'open_fee_register');
    onNavigateToModule('MOD-02');
  };

  const primaryReceiptRecord = feeRecords.find((r) => r.amountPaid > 0) || feeRecords[0] || null;

  const stats: M2StatItem[] = [
    {
      id: 'collected',
      label: 'Total Fees Collected',
      value: isLoading ? '—' : `$${metrics.totalCollected.toLocaleString()}`,
      detail: `${metrics.clearanceRate}% of $${metrics.totalBilled.toLocaleString()} billed`,
      icon: 'wallet',
      tone: 'emerald',
      onClick: openFeeRegister,
      testId: 'bursar-stat-collected',
    },
    {
      id: 'outstanding',
      label: 'Outstanding Payments',
      value: isLoading ? '—' : `$${metrics.totalOutstanding.toLocaleString()}`,
      detail: `${metrics.unpaidCount} unpaid · ${metrics.partialCount} partial`,
      icon: 'alert',
      tone: metrics.totalOutstanding > 0 ? 'rose' : 'emerald',
      onClick: openFeeRegister,
      testId: 'bursar-stat-outstanding',
    },
    {
      id: 'paid-unpaid',
      label: 'Paid / Unpaid Students',
      value: isLoading ? '—' : `${metrics.paidCount} / ${metrics.unpaidCount}`,
      detail: `${feeRecords.length} total fee accounts`,
      icon: 'users',
      tone: 'cyan',
      testId: 'bursar-stat-settlement',
    },
    {
      id: 'period-collections',
      label: 'Daily / Monthly Collections',
      value: isLoading ? '—' : `$${metrics.dailyCollections.toLocaleString()}`,
      detail: `This month: $${metrics.monthlyCollections.toLocaleString()}`,
      icon: 'trendingUp',
      tone: 'amber',
      testId: 'bursar-stat-period',
    },
  ];

  const quickActions: M2QuickActionItem[] = [
    {
      id: 'payment-register',
      label: 'Payment Register',
      description: 'Inspect term fee ledger',
      icon: 'creditCard',
      variant: 'primary',
      onClick: openFeeRegister,
      testId: 'bursar-action-register',
    },
    {
      id: 'record-payment',
      label: 'Record Payment',
      description: canWriteFees ? 'Post verified student payment' : 'Read-only per server policy',
      icon: 'dollar',
      disabled: !canWriteFees,
      disabledReason: 'Write authority is currently restricted by server RBAC policy to School Admin.',
      onClick: openFeeRegister,
      testId: 'bursar-action-record-payment',
    },
    {
      id: 'generate-receipt',
      label: 'Generate Receipt',
      description: 'Printable official fee receipt',
      icon: 'receipt',
      disabled: !primaryReceiptRecord,
      disabledReason: 'No fee records available yet',
      onClick: () => {
        if (primaryReceiptRecord) {
          setOfficialDoc({ kind: 'fee_receipt', feeRecord: primaryReceiptRecord });
        }
      },
      testId: 'bursar-action-receipt',
    },
    {
      id: 'outstanding-fees',
      label: 'Outstanding Fees',
      description: `${metrics.unpaidCount + metrics.partialCount} accounts due`,
      icon: 'fileSpreadsheet',
      onClick: openFeeRegister,
    },
    {
      id: 'financial-reports',
      label: 'Financial Reports',
      description: 'Term collection summary',
      icon: 'analytics',
      onClick: openFeeRegister,
    },
    {
      id: 'admin-messages',
      label: 'Admin Messages',
      description: 'Escalate ledger updates',
      icon: 'message',
      onClick: () => onNavigateToModule('MOD-06'),
    },
  ];

  const recentTransactions: M2ActivityItem[] = metrics.txItems.slice(0, 6).map((tx) => ({
    id: tx.id,
    title: `${tx.studentName} · ${tx.admissionNumber}`,
    meta: `${tx.action.replace(/_/g, ' ')} · ${tx.reason}`,
    timestamp: tx.timestamp ? tx.timestamp.slice(0, 10) : '—',
    icon: 'receipt',
    tone: tx.action.includes('payment') ? 'success' : 'info',
    onClick: () => setOfficialDoc({ kind: 'fee_receipt', feeRecord: tx.feeRecord }),
  }));

  const notifications: M2NotificationItem[] = [
    ...(!canWriteFees
      ? [
          {
            id: 'rbac-policy-note',
            title: 'Payment write policy notice',
            detail:
              'This account currently has read-only access under the active server RBAC policy. Coordinate adjustments with School Admin.',
            severity: 'info' as const,
            actionLabel: 'Message Admin',
            onAction: () => onNavigateToModule('MOD-06'),
          },
        ]
      : []),
    ...(metrics.unpaidCount > 0
      ? [
          {
            id: 'unpaid-alert',
            title: `${metrics.unpaidCount} unpaid student account(s)`,
            detail: `Total outstanding balance: $${metrics.totalOutstanding.toLocaleString()} for ${currentSession}.`,
            severity: 'warning' as const,
            actionLabel: 'Open Register',
            onAction: openFeeRegister,
          },
        ]
      : []),
    ...(metrics.unpaidCount === 0 && canWriteFees
      ? [
          {
            id: 'all-cleared',
            title: 'No unpaid balances recorded',
            detail: `All ${feeRecords.length} fee accounts are settled for Term 1.`,
            severity: 'success' as const,
          },
        ]
      : []),
  ];

  const navLinks: M2RoleNavLink[] = [
    { id: 'home', label: 'Home', icon: 'home', active: true, onClick: () => onNavigateToModule('MOD-01') },
    { id: 'register', label: 'Payment Register', icon: 'creditCard', onClick: openFeeRegister },
    { id: 'chat', label: 'Messages', icon: 'message', onClick: () => onNavigateToModule('MOD-06') },
    { id: 'library', label: 'Library', icon: 'book', onClick: () => onNavigateToModule('MOD-13') },
    { id: 'profile', label: 'Profile', icon: 'userCircle', onClick: () => onNavigateToModule('MOD-12') },
  ];

  return (
    <M2RoleDashboardEngine role="bursar" testId="bursar-dashboard-root" navigationLinks={navLinks}>
      <M2WelcomeCard
        roleLabel="Bursar"
        greetingName={userSession?.fullName || 'School Bursar'}
        institutionName={activeTenant.name}
        identifierText={userSession?.staffId || userSession?.username}
        avatarUrl={userSession?.avatarUrl}
        icon="dollar"
        roleSkin={roleSkin}
        meta={[
          { label: 'School Code', value: activeTenant.code },
          { label: 'Session', value: currentSession },
          { label: 'Access', value: canWriteFees ? 'Read & Write' : 'Read-Only Oversight' },
        ]}
        primaryActions={
          <button
            type="button"
            onClick={openFeeRegister}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${tokens.primaryButton}`}
          >
            Payment Register
          </button>
        }
      />

      <M2StatisticsGrid items={stats} roleSkin={roleSkin} />

      <M2QuickActions
        title="Financial Operations"
        actions={quickActions}
        roleSkin={roleSkin}
        columnsClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="lg:col-span-2">
          <M2RecentActivities
            title="Recent Transactions"
            items={recentTransactions}
            emptyMessage="No recorded payment transactions found for this term."
            roleSkin={roleSkin}
            actionLabel="Full Register"
            onAction={openFeeRegister}
          />
        </div>
        <M2NotificationPanel
          title="Financial Alerts"
          items={notifications}
          roleSkin={roleSkin}
        />
      </div>

      <M2DashboardWidgets
        title={`Active Term Fee Register (${currentSession} · Term 1)`}
        subtitle="Click Receipt on any row to preview a printable official receipt"
        icon="fileText"
        roleSkin={roleSkin}
        headerAction={
          <button
            type="button"
            onClick={openFeeRegister}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tokens.secondaryButton}`}
          >
            View All Accounts
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className={`border-b ${tokens.divider} text-slate-400`}>
              <tr>
                <th className="py-2 pr-3 font-medium">Student</th>
                <th className="py-2 px-3 font-medium">Class</th>
                <th className="py-2 px-3 font-medium text-right">Paid / Billed</th>
                <th className="py-2 px-3 font-medium text-right">Balance</th>
                <th className="py-2 px-3 font-medium">Status</th>
                <th className="py-2 pl-3 font-medium text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {feeRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-slate-400">
                    No fee records available for this term.
                  </td>
                </tr>
              ) : (
                feeRecords.slice(0, 6).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-900/40 transition-colors">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-white">{r.studentName}</div>
                      <div className={`text-[11px] font-mono ${tokens.accentText}`}>
                        {r.admissionNumber}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{r.classLevel}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-white">
                      ${r.amountPaid.toLocaleString()} / ${r.totalSchoolFees.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-300">
                      ${r.outstandingBalance.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-medium">
                      <span
                        className={
                          r.paymentStatus === 'PAID'
                            ? 'text-emerald-300'
                            : r.paymentStatus === 'PARTIALLY_PAID'
                            ? 'text-amber-300'
                            : 'text-rose-300'
                        }
                      >
                        {r.paymentStatus === 'PARTIALLY_PAID' ? 'Partial' : r.paymentStatus === 'PAID' ? 'Paid' : 'Unpaid'}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => setOfficialDoc({ kind: 'fee_receipt', feeRecord: r })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${tokens.secondaryButton}`}
                      >
                        Receipt
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </M2DashboardWidgets>

      <OfficialDocumentModal
        document={officialDoc}
        school={activeTenant}
        onClose={() => setOfficialDoc(null)}
      />
    </M2RoleDashboardEngine>
  );
};
