/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-17: Staff Payroll Sheet, Payslips & Leave Management
 * - School Admin: Editable Payroll Sheet auto-synced with staff profile bank details
 *   (Name, Job Title, Bank Name, Account No, empty Salary column, Payment Date column),
 *   multi-format export (Excel .xlsx, CSV, JSON, TXT, PDF/Print), sharing,
 *   plus Payslips and Leave Requests.
 * - Teacher: View own payslips and submit/track leave requests.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Banknote,
  CalendarOff,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Share2,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { formatMoney, opsRequest } from '../../lib/ops-api';

interface Payslip {
  id: string;
  reference: string;
  staffId: string;
  staffName: string;
  roleLabel: string;
  month: string;
  basicSalary: number;
  allowances: number;
  deductions: number;
  netPay: number;
  status: 'paid' | 'pending';
  paidAt?: string;
}

interface LeaveRequest {
  id: string;
  staffId: string;
  staffName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
}

interface PayrollSheetRow {
  id: string;
  staffUserId?: string;
  staffId?: string;
  staffName: string;
  jobTitle: string;
  role: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName?: string;
  salary: string;
  paymentDate: string;
  isCustom?: boolean;
  updatedAt?: string;
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFileSlug(name: string): string {
  return String(name || 'school')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'school';
}

export const PayrollModule: React.FC = () => {
  const { activeTenant, userSession } = useM2Core();
  const isAdmin = userSession?.role === 'school_admin';
  const isTeacher = userSession?.role === 'teacher';

  const [tab, setTab] = useState<'sheet' | 'payroll' | 'leave'>(isAdmin ? 'sheet' : 'payroll');
  const [sheetRows, setSheetRows] = useState<PayrollSheetRow[]>([]);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [sheetSaving, setSheetSaving] = useState(false);
  const [sheetDirty, setSheetDirty] = useState(false);
  const [bulkDate, setBulkDate] = useState('');
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Payslip form
  const [staffName, setStaffName] = useState('');
  const [staffId, setStaffId] = useState('');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [basicSalary, setBasicSalary] = useState('');
  const [allowances, setAllowances] = useState('0');
  const [deductions, setDeductions] = useState('0');
  const [status, setStatus] = useState<'pending' | 'paid'>('pending');

  // Leave form
  const [leaveType, setLeaveType] = useState('Annual');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!isAdmin && tab === 'sheet') {
      setTab('payroll');
    }
  }, [isAdmin, tab]);

  const loadSheet = useCallback(async () => {
    if (!isAdmin) return;
    setSheetLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ rows: PayrollSheetRow[] }>(
        `/api/ops/payroll/sheet?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setSheetRows(Array.isArray(data.rows) ? data.rows : []);
      setSheetDirty(false);
    } catch (err: any) {
      setError(err.message || 'Failed to load payroll sheet.');
    } finally {
      setSheetLoading(false);
    }
  }, [activeTenant.id, isAdmin]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ payroll: Payslip[]; leaveRequests: LeaveRequest[] }>(
        `/api/ops/payroll?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setPayslips(data.payroll || []);
      setLeaveRequests(data.leaveRequests || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load payroll data.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void loadData();
    if (isAdmin) {
      void loadSheet();
    }
  }, [loadData, loadSheet, isAdmin]);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  // --- Payroll Sheet Mutations ---
  const handleRowChange = (id: string, field: keyof PayrollSheetRow, value: string) => {
    setSheetRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        if (field === 'salary') {
          const clean = value.replace(/[^\d.]/g, '');
          return { ...row, salary: clean };
        }
        if (field === 'bankAccountNumber') {
          const clean = value.replace(/[^\dA-Za-z\s-]/g, '').slice(0, 34);
          return { ...row, bankAccountNumber: clean };
        }
        return { ...row, [field]: value };
      })
    );
    setSheetDirty(true);
  };

  const handleAddRow = () => {
    const newRow: PayrollSheetRow = {
      id: `custom-${Date.now()}`,
      staffName: '',
      jobTitle: '',
      role: 'staff',
      bankName: '',
      bankAccountNumber: '',
      salary: '', // Intentionally empty for School Admin to fill
      paymentDate: bulkDate || '',
      isCustom: true,
    };
    setSheetRows((prev) => [...prev, newRow]);
    setSheetDirty(true);
  };

  const handleRemoveRow = (id: string) => {
    setSheetRows((prev) => prev.filter((row) => row.id !== id));
    setSheetDirty(true);
  };

  const handleApplyDateToAll = () => {
    if (!bulkDate) return;
    setSheetRows((prev) => prev.map((row) => ({ ...row, paymentDate: bulkDate })));
    setSheetDirty(true);
    showNotice('success', `Applied payment date ${bulkDate} to all rows.`);
  };

  const handleSaveSheet = async () => {
    setSheetSaving(true);
    setError(null);
    try {
      const res = await opsRequest<{ rows: PayrollSheetRow[] }>('/api/ops/payroll/sheet', {
        method: 'PUT',
        body: {
          tenantId: activeTenant.id,
          rows: sheetRows,
        },
      });
      setSheetRows(Array.isArray(res.rows) ? res.rows : []);
      setSheetDirty(false);
      showNotice('success', 'Payroll sheet saved successfully.');
    } catch (err: any) {
      setError(err.message || 'Failed to save payroll sheet.');
    } finally {
      setSheetSaving(false);
    }
  };

  // --- Computed Summary ---
  const sheetStats = useMemo(() => {
    let totalSalary = 0;
    let withBank = 0;
    let withSalary = 0;
    for (const r of sheetRows) {
      if (r.bankName.trim() && r.bankAccountNumber.trim()) withBank += 1;
      const num = Number(r.salary);
      if (r.salary.trim() !== '' && Number.isFinite(num) && num >= 0) {
        totalSalary += num;
        withSalary += 1;
      }
    }
    return {
      totalStaff: sheetRows.length,
      withBank,
      withSalary,
      totalSalary,
    };
  }, [sheetRows]);

  // --- Export Helpers (CSV, Excel .xlsx, JSON, TXT, PDF/Print) ---
  const exportFileBase = `${sanitizeFileSlug(activeTenant.name)}-payroll-${new Date().toISOString().slice(0, 10)}`;

  const getExportRecords = () =>
    sheetRows.map((r, idx) => ({
      'S/N': idx + 1,
      'Staff Name': r.staffName,
      'Job Title': r.jobTitle,
      'Bank Name': r.bankName,
      'Account Number': r.bankAccountNumber,
      Salary: r.salary.trim() !== '' ? Number(r.salary) : '',
      'Payment Date': r.paymentDate,
    }));

  const buildTextSummary = () => {
    const header = `${activeTenant.name} — Staff Payroll Sheet\nGenerated: ${new Date().toISOString().slice(0, 10)}\nTotal Staff: ${sheetStats.totalStaff} | Total Salary: ${formatMoney(sheetStats.totalSalary)}\n`;
    const divider = '-'.repeat(92);
    const cols = ['#', 'Staff Name', 'Job Title', 'Bank Name', 'Account No', 'Salary', 'Payment Date'].join(' | ');
    const lines = sheetRows.map((r, i) =>
      [
        i + 1,
        r.staffName || '-',
        r.jobTitle || '-',
        r.bankName || '-',
        r.bankAccountNumber || '-',
        r.salary.trim() !== '' ? formatMoney(Number(r.salary)) : '',
        r.paymentDate || '-',
      ].join(' | ')
    );
    return `${header}${divider}\n${cols}\n${divider}\n${lines.join('\n')}\n${divider}\nTotal Salary: ${formatMoney(sheetStats.totalSalary)}\n`;
  };

  const handleDownloadCsv = () => {
    const headers = ['S/N', 'Staff Name', 'Job Title', 'Bank Name', 'Account Number', 'Salary', 'Payment Date'];
    const records = getExportRecords();
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...records.map((rec) =>
        headers.map((h) => escapeCsvCell((rec as Record<string, string | number>)[h])).join(',')
      ),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `${exportFileBase}.csv`);
    setShowDownloadMenu(false);
    showNotice('success', 'Downloaded payroll sheet as CSV.');
  };

  const handleDownloadExcel = () => {
    const records = getExportRecords();
    const ws = XLSX.utils.json_to_sheet(records);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 24 },
      { wch: 20 },
      { wch: 18 },
      { wch: 14 },
      { wch: 15 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Payroll Sheet');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerDownload(blob, `${exportFileBase}.xlsx`);
    setShowDownloadMenu(false);
    showNotice('success', 'Downloaded payroll sheet as Excel (.xlsx).');
  };

  const handleDownloadJson = () => {
    const payload = {
      school: activeTenant.name,
      exportedAt: new Date().toISOString(),
      totalStaff: sheetStats.totalStaff,
      totalSalary: sheetStats.totalSalary,
      rows: getExportRecords(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    triggerDownload(blob, `${exportFileBase}.json`);
    setShowDownloadMenu(false);
    showNotice('success', 'Downloaded payroll sheet as JSON.');
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([buildTextSummary()], { type: 'text/plain;charset=utf-8;' });
    triggerDownload(blob, `${exportFileBase}.txt`);
    setShowDownloadMenu(false);
    showNotice('success', 'Downloaded payroll sheet as TXT.');
  };

  const handlePrintPdf = () => {
    setShowDownloadMenu(false);
    setTimeout(() => window.print(), 100);
  };

  // --- Share Helpers ---
  const handleNativeShare = async () => {
    setShowShareMenu(false);
    const text = buildTextSummary();
    try {
      const headers = ['S/N', 'Staff Name', 'Job Title', 'Bank Name', 'Account Number', 'Salary', 'Payment Date'];
      const records = getExportRecords();
      const csv = [
        headers.map(escapeCsvCell).join(','),
        ...records.map((rec) =>
          headers.map((h) => escapeCsvCell((rec as Record<string, string | number>)[h])).join(',')
        ),
      ].join('\r\n');
      const file = new File([csv], `${exportFileBase}.csv`, { type: 'text/csv' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `${activeTenant.name} Payroll Sheet`,
          text: `${activeTenant.name} Staff Payroll Sheet (${sheetStats.totalStaff} staff)`,
          files: [file],
        });
        return;
      }
      if (navigator.share) {
        await navigator.share({
          title: `${activeTenant.name} Payroll Sheet`,
          text,
        });
        return;
      }
      await navigator.clipboard.writeText(text);
      showNotice('success', 'Share not supported on this browser — copied payroll summary instead.');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        showNotice('error', 'Could not share payroll sheet.');
      }
    }
  };

  const whatsappShareUrl = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(buildTextSummary())}`,
    [sheetRows, sheetStats.totalStaff, sheetStats.totalSalary, activeTenant.name]
  );

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildTextSummary());
      setCopiedSummary(true);
      setShowShareMenu(false);
      showNotice('success', 'Payroll summary copied to clipboard.');
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      showNotice('error', 'Unable to copy to clipboard.');
    }
  };

  // --- Payslip & Leave Handlers ---
  const handleCreatePayslip = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await opsRequest<{ payslip: Payslip }>('/api/ops/payroll', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          staffName,
          staffId,
          roleLabel: 'Teacher',
          month,
          basicSalary: Number(basicSalary),
          allowances: Number(allowances) || 0,
          deductions: Number(deductions) || 0,
          status,
        },
      });
      setPayslips((prev) => [res.payslip, ...prev]);
      setStaffName('');
      setStaffId('');
      setBasicSalary('');
      setAllowances('0');
      setDeductions('0');
    } catch (err: any) {
      setError(err.message || 'Failed to generate payslip.');
    }
  };

  const handleMarkPaid = async (id: string) => {
    try {
      const res = await opsRequest<{ payslip: Payslip }>(`/api/ops/payroll/${id}/mark-paid`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id },
      });
      setPayslips((prev) => prev.map((p) => (p.id === id ? res.payslip : p)));
    } catch (err: any) {
      setError(err.message || 'Failed to mark paid.');
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await opsRequest<{ leaveRequest: LeaveRequest }>('/api/ops/leave', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          leaveType,
          startDate,
          endDate,
          reason,
        },
      });
      setLeaveRequests((prev) => [res.leaveRequest, ...prev]);
      setReason('');
    } catch (err: any) {
      setError(err.message || 'Failed to submit leave request.');
    }
  };

  const handleReviewLeave = async (id: string, nextStatus: 'approved' | 'rejected') => {
    try {
      const res = await opsRequest<{ leaveRequest: LeaveRequest }>(`/api/ops/leave/${id}`, {
        method: 'PATCH',
        body: { tenantId: activeTenant.id, status: nextStatus },
      });
      setLeaveRequests((prev) => prev.map((l) => (l.id === id ? res.leaveRequest : l)));
    } catch (err: any) {
      setError(err.message || 'Failed to update leave request.');
    }
  };

  if (!isAdmin && !isTeacher) {
    return (
      <div className="m2-glass-card rounded-2xl p-6 text-center text-rose-300 border border-rose-500/40">
        Access Restricted: Staff Payroll &amp; Leave is available only to School Admin and Teacher accounts.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Banknote className="w-5 h-5 text-cyan-400" />
            Staff Payroll &amp; Leave
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            {isAdmin
              ? `Prepare staff payroll with synced bank accounts, export in any format, manage payslips and leave for ${activeTenant.name}.`
              : 'View your personal payslips and submit or track leave requests.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-cyan-400/60 text-cyan-100 text-xs font-semibold cursor-pointer shrink-0"
        >
          <Printer className="w-4 h-4" /> Print / PDF
        </button>
      </div>

      {/* Tabs */}
      <div className="no-print flex flex-wrap gap-2">
        {isAdmin && (
          <button
            type="button"
            onClick={() => setTab('sheet')}
            className={`px-4 py-2 rounded-xl border-2 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'sheet'
                ? 'bg-blue-600 border-blue-300/70 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" /> Payroll Sheet ({sheetRows.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('payroll')}
          className={`px-4 py-2 rounded-xl border-2 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
            tab === 'payroll'
              ? 'bg-blue-600 border-blue-300/70 text-white'
              : 'bg-slate-900 border-slate-700 text-slate-300'
          }`}
        >
          <Banknote className="w-4 h-4" /> Payslips ({payslips.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('leave')}
          className={`px-4 py-2 rounded-xl border-2 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
            tab === 'leave'
              ? 'bg-blue-600 border-blue-300/70 text-white'
              : 'bg-slate-900 border-slate-700 text-slate-300'
          }`}
        >
          <CalendarOff className="w-4 h-4" /> Leave Requests ({leaveRequests.length})
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {notice && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-medium border flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* TAB 1: SCHOOL ADMIN PAYROLL SHEET */}
      {isAdmin && tab === 'sheet' && (
        <div className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700/70">
              <div className="text-slate-400 font-medium">Total Staff</div>
              <div className="text-xl font-black text-white font-mono tabular-nums mt-0.5">
                {sheetStats.totalStaff}
              </div>
            </div>
            <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700/70">
              <div className="text-slate-400 font-medium flex items-center gap-1">
                <Landmark className="w-3.5 h-3.5 text-emerald-400" /> Bank Details Ready
              </div>
              <div className="text-xl font-black text-emerald-400 font-mono tabular-nums mt-0.5">
                {sheetStats.withBank} / {sheetStats.totalStaff}
              </div>
            </div>
            <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700/70">
              <div className="text-slate-400 font-medium">Salaries Entered</div>
              <div className="text-xl font-black text-cyan-300 font-mono tabular-nums mt-0.5">
                {sheetStats.withSalary} / {sheetStats.totalStaff}
              </div>
            </div>
            <div className="m2-glass-card rounded-xl p-3.5 border border-slate-700/70">
              <div className="text-slate-400 font-medium">Total Salary</div>
              <div className="text-xl font-black text-white font-mono tabular-nums mt-0.5 truncate">
                {formatMoney(sheetStats.totalSalary)}
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="no-print m2-glass-card rounded-2xl p-3.5 border border-slate-700/70 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadSheet}
                disabled={sheetLoading}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-600 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${sheetLoading ? 'animate-spin' : ''}`} />
                Sync Staff Profiles
              </button>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                Add Staff Row
              </button>
              <div className="flex items-center gap-1.5 bg-slate-950/70 border border-slate-700 rounded-xl px-2 py-1">
                <input
                  type="date"
                  value={bulkDate}
                  onChange={(e) => setBulkDate(e.target.value)}
                  className="bg-transparent text-xs text-white focus:outline-none"
                  aria-label="Bulk payment date"
                />
                <button
                  type="button"
                  onClick={handleApplyDateToAll}
                  disabled={!bulkDate}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-cyan-200 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  Apply Date to All
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveSheet}
                disabled={sheetSaving}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/60 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {sheetSaving ? 'Saving...' : sheetDirty ? 'Save Sheet *' : 'Save Sheet'}
              </button>

              {/* Download Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowDownloadMenu((v) => !v);
                    setShowShareMenu(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-300/60 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                {showDownloadMenu && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-slate-950 border border-slate-700 shadow-2xl py-1.5 z-30 text-xs">
                    <button
                      type="button"
                      onClick={handleDownloadExcel}
                      className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" /> CSV (.csv)
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-amber-400" /> JSON (.json)
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTxt}
                      className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-300" /> Text (.txt)
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintPdf}
                      className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-rose-400" /> PDF / Print
                    </button>
                  </div>
                )}
              </div>

              {/* Share Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowShareMenu((v) => !v);
                    setShowDownloadMenu(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-400/60 text-xs font-bold text-cyan-100 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
                {showShareMenu && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-slate-950 border border-slate-700 shadow-2xl py-1.5 z-30 text-xs">
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-sky-400" /> Share File / App
                    </button>
                    <a
                      href={whatsappShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowShareMenu(false)}
                      className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-emerald-400" /> WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="w-full px-3.5 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      {copiedSummary ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-300" />
                      )}
                      Copy Summary
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Editable Payroll Sheet Table */}
          <div className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <h3 className="text-sm font-bold text-white">
                {activeTenant.name} — Staff Payroll Sheet
              </h3>
              <span className="text-[11px] text-slate-400">
                Bank details sync automatically from staff profiles. Salary starts empty for your entry.
              </span>
            </div>

            {sheetLoading ? (
              <div className="py-10 text-center text-xs text-slate-400">Syncing school staff profiles...</div>
            ) : sheetRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No staff rows yet. Click &quot;Sync Staff Profiles&quot; or &quot;Add Staff Row&quot;.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-950/90 text-slate-300 uppercase text-[11px] font-semibold border-b-2 border-slate-800">
                    <tr>
                      <th className="py-2.5 px-2.5 w-10">#</th>
                      <th className="py-2.5 px-2.5 min-w-[170px]">Staff Name</th>
                      <th className="py-2.5 px-2.5 min-w-[165px]">Job Title / Role</th>
                      <th className="py-2.5 px-2.5 min-w-[140px]">Bank Name</th>
                      <th className="py-2.5 px-2.5 min-w-[140px]">Account No</th>
                      <th className="py-2.5 px-2.5 min-w-[130px]">Salary</th>
                      <th className="py-2.5 px-2.5 min-w-[145px]">Payment Date</th>
                      <th className="py-2.5 px-2 no-print w-10 text-right">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {sheetRows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-slate-900/40">
                        <td className="py-2 px-2.5 font-mono tabular-nums text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={row.staffName}
                            onChange={(e) => handleRowChange(row.id, 'staffName', e.target.value)}
                            placeholder="Staff full name"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-700/80 text-white text-xs focus:border-sky-400 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={row.jobTitle}
                            onChange={(e) => handleRowChange(row.id, 'jobTitle', e.target.value)}
                            placeholder="e.g. Teacher / OOS"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-700/80 text-slate-100 text-xs focus:border-sky-400 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={row.bankName}
                            onChange={(e) => handleRowChange(row.id, 'bankName', e.target.value)}
                            placeholder="Not set"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-700/80 text-slate-200 text-xs focus:border-sky-400 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={row.bankAccountNumber}
                            onChange={(e) => handleRowChange(row.id, 'bankAccountNumber', e.target.value)}
                            placeholder="Not set"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-700/80 text-cyan-200 font-mono tabular-nums text-xs focus:border-sky-400 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.salary}
                            onChange={(e) => handleRowChange(row.id, 'salary', e.target.value)}
                            placeholder=""
                            aria-label={`Salary for ${row.staffName || 'staff'}`}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-emerald-500/40 text-emerald-200 font-mono tabular-nums text-xs font-semibold focus:border-emerald-400 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="date"
                            value={row.paymentDate}
                            onChange={(e) => handleRowChange(row.id, 'paymentDate', e.target.value)}
                            aria-label={`Payment date for ${row.staffName || 'staff'}`}
                            className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700/80 text-white text-xs font-mono focus:border-sky-400 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-2 no-print text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            title="Remove row"
                            aria-label="Remove row"
                            className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-500/40 text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-950/90 border-t-2 border-slate-800 text-xs font-bold">
                    <tr>
                      <td colSpan={5} className="py-2.5 px-3 text-right text-slate-300">
                        Total Payroll ({sheetStats.totalStaff} staff):
                      </td>
                      <td className="py-2.5 px-2.5 font-mono tabular-nums text-emerald-300">
                        {formatMoney(sheetStats.totalSalary)}
                      </td>
                      <td colSpan={2} className="py-2.5 px-2.5 text-[11px] font-normal text-slate-400">
                        {sheetDirty ? 'Unsaved changes' : 'All changes saved'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PAYSLIPS */}
      {tab === 'payroll' && (
        <div className={`grid grid-cols-1 ${isAdmin ? 'lg:grid-cols-3' : ''} gap-4`}>
          {isAdmin && (
            <form onSubmit={handleCreatePayslip} className="no-print m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-cyan-400" /> Create Payslip
              </h3>
              {sheetRows.length > 0 && (
                <select
                  onChange={(e) => {
                    const s = sheetRows.find((x) => x.id === e.target.value);
                    if (s) {
                      setStaffName(s.staffName);
                      setStaffId(s.staffId || '');
                      if (s.salary.trim() !== '') setBasicSalary(s.salary);
                    }
                  }}
                  defaultValue=""
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="">Pick staff from payroll directory (optional)</option>
                  {sheetRows.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.staffName} — {s.jobTitle || s.role}
                    </option>
                  ))}
                </select>
              )}
              <input
                required
                placeholder="Staff Full Name"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Staff ID"
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <input
                required
                type="number"
                min={1}
                placeholder="Basic Salary"
                value={basicSalary}
                onChange={(e) => setBasicSalary(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder="Allowances"
                  value={allowances}
                  onChange={(e) => setAllowances(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Deductions"
                  value={deductions}
                  onChange={(e) => setDeductions(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'pending' | 'paid')}
                className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="pending">Pending Payment</option>
                <option value="paid">Mark Paid Immediately</option>
              </select>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer"
              >
                Generate Payslip
              </button>
            </form>
          )}

          <div className={`${isAdmin ? 'lg:col-span-2' : ''} m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3`}>
            <h3 className="text-sm font-bold text-white">Salary Payslips</h3>
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">Loading payslips...</div>
            ) : payslips.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {isAdmin ? 'No payslips created yet.' : 'No payslips have been issued to your account yet.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Ref</th>
                      <th className="py-2 pr-3">Staff</th>
                      <th className="py-2 pr-3">Month</th>
                      <th className="py-2 pr-3 text-right">Basic / Allow / Ded</th>
                      <th className="py-2 pr-3 text-right">Net Pay</th>
                      <th className="py-2 pr-3">Status</th>
                      {isAdmin && <th className="py-2 no-print text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {payslips.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-900/40">
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-cyan-300">{p.reference}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-white">{p.staffName}</div>
                          <div className="text-[11px] text-slate-400">{p.staffId}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-300">{p.month}</td>
                        <td className="py-2.5 pr-3 text-right text-[11px] text-slate-400 whitespace-nowrap">
                          {formatMoney(p.basicSalary)} / +{formatMoney(p.allowances)} / −{formatMoney(p.deductions)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold text-white whitespace-nowrap">
                          {formatMoney(p.netPay)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`text-[11px] font-semibold capitalize ${p.status === 'paid' ? 'text-emerald-300' : 'text-amber-300'}`}>
                            {p.status}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 no-print text-right">
                            {p.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => handleMarkPaid(p.id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/60 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Mark Paid
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LEAVE REQUESTS */}
      {tab === 'leave' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSubmitLeave} className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
            <h3 className="text-sm font-bold text-white">Submit Leave Request</h3>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              <option>Annual</option>
              <option>Sick</option>
              <option>Personal</option>
              <option>Emergency</option>
              <option>Study</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Reason for leave..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer"
            >
              Submit Request
            </button>
          </form>

          <div className="lg:col-span-2 m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
            <h3 className="text-sm font-bold text-white">Leave Requests Log</h3>
            {leaveRequests.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">No leave requests submitted yet.</div>
            ) : (
              <div className="space-y-2.5">
                {leaveRequests.map((l) => (
                  <div key={l.id} className="rounded-xl bg-slate-950/70 border border-slate-700/80 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white">
                        {l.staffName} · <span className="text-cyan-300">{l.leaveType}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {l.startDate} to {l.endDate} — {l.reason}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-bold capitalize ${
                          l.status === 'approved'
                            ? 'text-emerald-300'
                            : l.status === 'rejected'
                            ? 'text-rose-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {l.status}
                      </span>
                      {isAdmin && l.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReviewLeave(l.id, 'approved')}
                            className="p-1.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/50 text-emerald-300 cursor-pointer"
                            title="Approve"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewLeave(l.id, 'rejected')}
                            className="p-1.5 rounded-lg bg-rose-950 hover:bg-rose-900 border border-rose-500/50 text-rose-300 cursor-pointer"
                            title="Reject"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
