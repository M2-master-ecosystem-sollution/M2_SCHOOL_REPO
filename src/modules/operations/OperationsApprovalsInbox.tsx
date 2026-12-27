/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared School OOS -> School Admin Approvals Inbox & Live Status Tracker
 * - mode="admin": School Admin reviews, approves/rejects (with note), downloads CSV/report, and shares.
 * - mode="oos":   School OOS tracks live approval status, reviewer name, date, review note, and downloads/shares.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  RefreshCw,
  Share2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  buildWhatsAppHref,
  downloadCsvFile,
  downloadTextFile,
  formatMoney,
  opsRequest,
  shareRecordText,
} from '../../lib/ops-api';

export interface UnifiedApprovalItem {
  id: string;
  reference: string;
  domain: 'expense' | 'request' | 'procurement' | 'maintenance' | 'activity' | 'report';
  domainLabel: string;
  title: string;
  summary: string;
  amount?: number;
  status: string;
  pendingApproval: boolean;
  onBehalfOfName?: string;
  department?: string;
  recordedByName: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  raw: any;
}

interface ApprovalsCounts {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

interface OperationsApprovalsInboxProps {
  mode: 'admin' | 'oos';
  tenantId: string;
  schoolName: string;
  schoolCode?: string;
  onStatusChanged?: () => void;
}

const DOMAIN_BADGE_CLASSES: Record<UnifiedApprovalItem['domain'], string> = {
  expense: 'bg-amber-950/70 border-amber-500/40 text-amber-300',
  request: 'bg-sky-950/70 border-sky-500/40 text-sky-300',
  procurement: 'bg-violet-950/70 border-violet-500/40 text-violet-300',
  maintenance: 'bg-orange-950/70 border-orange-500/40 text-orange-300',
  activity: 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300',
  report: 'bg-cyan-950/70 border-cyan-500/40 text-cyan-300',
};

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    pending: 'Pending Approval',
    pending_approval: 'Pending Approval',
    submitted: 'Submitted — Pending',
    reported: 'Pending Approval',
    approved: 'Approved',
    rejected: 'Rejected',
    fulfilled: 'Fulfilled',
    ordered: 'Ordered',
    received: 'Received',
    in_progress: 'In Progress',
    completed: 'Completed',
    planned: 'Planned',
    cancelled: 'Cancelled',
  };
  return map[status] || status.replace(/_/g, ' ');
}

function statusPillClass(status: string): string {
  if (status === 'rejected' || status === 'cancelled') {
    return 'bg-rose-950/80 border-rose-500/50 text-rose-300';
  }
  if (
    status === 'approved' ||
    status === 'fulfilled' ||
    status === 'ordered' ||
    status === 'received' ||
    status === 'completed'
  ) {
    return 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300';
  }
  return 'bg-amber-950/80 border-amber-500/50 text-amber-300';
}

function formatRecordForShare(item: UnifiedApprovalItem, schoolName: string): string {
  const lines = [
    `${schoolName} — ${item.domainLabel} Submission`,
    `Reference: ${item.reference}`,
    `Title: ${item.title}`,
    `Details: ${item.summary}`,
  ];
  if (typeof item.amount === 'number' && item.amount > 0) {
    lines.push(`Amount: ${formatMoney(item.amount)}`);
  }
  if (item.onBehalfOfName || item.department) {
    lines.push(`On Behalf Of: ${item.onBehalfOfName || 'N/A'} (${item.department || 'General'})`);
  }
  lines.push(`Submitted By: ${item.recordedByName}`);
  lines.push(`Status: ${statusLabel(item.status)}`);
  if (item.reviewedByName) {
    lines.push(`Reviewed By: ${item.reviewedByName}${item.reviewedAt ? ` on ${new Date(item.reviewedAt).toLocaleString()}` : ''}`);
  }
  if (item.reviewNote) {
    lines.push(`Review Note: ${item.reviewNote}`);
  }
  return lines.join('\n');
}

export const OperationsApprovalsInbox: React.FC<OperationsApprovalsInboxProps> = ({
  mode,
  tenantId,
  schoolName,
  schoolCode,
  onStatusChanged,
}) => {
  const [items, setItems] = useState<UnifiedApprovalItem[]>([]);
  const [counts, setCounts] = useState<ApprovalsCounts>({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>(
    mode === 'admin' ? 'pending' : 'all'
  );
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadApprovals = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await opsRequest<{
        items: UnifiedApprovalItem[];
        counts: ApprovalsCounts;
      }>(`/api/ops/approvals?tenantId=${encodeURIComponent(tenantId)}`);
      setItems(res.items || []);
      setCounts(res.counts || { total: 0, pending: 0, approved: 0, rejected: 0 });
    } catch (err: any) {
      setError(err.message || 'Unable to load School OOS submissions.');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void loadApprovals();
  }, [loadApprovals]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (domainFilter !== 'all' && item.domain !== domainFilter) return false;
      if (statusFilter === 'pending') return item.pendingApproval;
      if (statusFilter === 'rejected') return item.status === 'rejected';
      if (statusFilter === 'approved') {
        return ['approved', 'fulfilled', 'ordered', 'received', 'completed'].includes(item.status);
      }
      return true;
    });
  }, [items, statusFilter, domainFilter]);

  const handleDecision = async (item: UnifiedApprovalItem, status: 'approved' | 'rejected') => {
    const key = `${item.domain}:${item.id}`;
    setBusyKey(key);
    setError(null);
    setFeedback(null);
    try {
      const reviewNote = (reviewNotes[key] || '').trim();
      await opsRequest(`/api/ops/approvals/${item.domain}/${item.id}`, {
        method: 'PATCH',
        body: { tenantId, status, reviewNote },
      });
      setFeedback(`${item.domainLabel} ${item.reference} marked as ${status.toUpperCase()}. School OOS can now view this decision.`);
      setReviewNotes((prev) => ({ ...prev, [key]: '' }));
      await loadApprovals();
      onStatusChanged?.();
    } catch (err: any) {
      setError(err.message || `Failed to mark ${item.reference} as ${status}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportAllCsv = () => {
    const rows: Array<Array<string | number>> = [
      ['Reference', 'Domain', 'Title', 'Details', 'Amount', 'On Behalf Of', 'Department', 'Submitted By', 'Status', 'Reviewed By', 'Review Note', 'Created At'],
      ...filteredItems.map((i) => [
        i.reference,
        i.domainLabel,
        i.title,
        i.summary,
        typeof i.amount === 'number' ? i.amount : '',
        i.onBehalfOfName || '',
        i.department || '',
        i.recordedByName,
        statusLabel(i.status),
        i.reviewedByName || '',
        i.reviewNote || '',
        new Date(i.createdAt).toLocaleString(),
      ]),
    ];
    downloadCsvFile(`${schoolCode || 'school'}-oos-submissions-${statusFilter}.csv`, rows);
  };

  const handleDownloadSingle = (item: UnifiedApprovalItem) => {
    const text = formatRecordForShare(item, schoolName);
    downloadTextFile(`${schoolCode || 'school'}-${item.reference}.txt`, text);
    setFeedback(`Downloaded ${item.reference}.txt`);
  };

  const handleShareSingle = async (item: UnifiedApprovalItem) => {
    const result = await shareRecordText(
      `${item.domainLabel}: ${item.reference}`,
      formatRecordForShare(item, schoolName)
    );
    if (result === 'shared') setFeedback(`Shared ${item.reference}.`);
    else if (result === 'copied') setFeedback(`Copied ${item.reference} summary to clipboard.`);
    else setError('Could not share on this device. Try Download or WhatsApp.');
  };

  const isAdmin = mode === 'admin';

  return (
    <section
      data-testid={isAdmin ? 'admin-oos-approvals-inbox' : 'oos-approval-status-tracker'}
      className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-cyan-500/35 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />
            <h3 className="text-base font-bold text-white">
              {isAdmin ? 'School OOS Submissions & Approvals Inbox' : 'Submitted Forms & School Admin Approval Status'}
            </h3>
          </div>
          <p className="text-xs text-slate-300">
            {isAdmin
              ? `Review, approve or reject, download, and share forms submitted by School OOS for ${schoolName}.`
              : `Every form you submit goes directly to School Admin. Track approvals, review notes, downloads, and shares in real time.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadApprovals()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-400/60 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExportAllCsv}
            disabled={filteredItems.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-700/80 hover:bg-cyan-600 border border-cyan-300/60 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> Download CSV
          </button>
        </div>
      </div>

      {/* Summary Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
          <div className="text-slate-400 text-[11px]">Total Forms</div>
          <div className="text-xl font-bold text-white mt-0.5">{counts.total}</div>
        </div>
        <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/35">
          <div className="text-amber-300 text-[11px]">Pending Review</div>
          <div className="text-xl font-bold text-amber-200 mt-0.5">{counts.pending}</div>
        </div>
        <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/35">
          <div className="text-emerald-300 text-[11px]">Approved</div>
          <div className="text-xl font-bold text-emerald-200 mt-0.5">{counts.approved}</div>
        </div>
        <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/35">
          <div className="text-rose-300 text-[11px]">Rejected</div>
          <div className="text-xl font-bold text-rose-200 mt-0.5">{counts.rejected}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-lg border font-semibold capitalize cursor-pointer ${
                statusFilter === st
                  ? 'bg-cyan-700 border-cyan-300/70 text-white'
                  : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <select
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs"
        >
          <option value="all">All Domains</option>
          <option value="expense">Expenses</option>
          <option value="request">Requests</option>
          <option value="procurement">Procurement</option>
          <option value="maintenance">Maintenance</option>
          <option value="activity">School Activities</option>
          <option value="report">Operations Reports</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/75 border border-rose-500/50 px-3.5 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl bg-emerald-950/75 border border-emerald-500/50 px-3.5 py-2 text-xs text-emerald-200">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs text-slate-400">Loading School OOS submissions...</div>
      ) : filteredItems.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
          No {statusFilter === 'all' ? '' : statusFilter} submissions found.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[34rem] overflow-y-auto pr-1">
          {filteredItems.map((item) => {
            const key = `${item.domain}:${item.id}`;
            const isBusy = busyKey === key;
            return (
              <div
                key={key}
                data-testid={`approval-item-${item.reference}`}
                className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${DOMAIN_BADGE_CLASSES[item.domain]}`}>
                        {item.domainLabel}
                      </span>
                      <span className="font-mono text-cyan-300 font-semibold">{item.reference}</span>
                      <span className="font-bold text-white truncate">{item.title}</span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{item.summary}</p>
                    <div className="text-[11px] text-slate-400">
                      Submitted by <span className="text-slate-200 font-medium">{item.recordedByName}</span> · {new Date(item.createdAt).toLocaleString()}
                      {item.onBehalfOfName || item.department
                        ? ` · On behalf of: ${item.onBehalfOfName || 'N/A'} (${item.department || 'General'})`
                        : ''}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${statusPillClass(item.status)}`}>
                      {item.status === 'rejected' ? (
                        <XCircle className="w-3 h-3" />
                      ) : item.pendingApproval ? (
                        <Clock className="w-3 h-3" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                      {statusLabel(item.status)}
                    </span>
                    {typeof item.amount === 'number' && item.amount > 0 && (
                      <span className="text-sm font-bold text-emerald-300">{formatMoney(item.amount)}</span>
                    )}
                  </div>
                </div>

                {/* Reviewer decision display visible to BOTH School Admin & School OOS */}
                {(item.reviewedByName || item.reviewNote) && (
                  <div className="rounded-lg bg-slate-900/90 border border-slate-700/80 px-3 py-2 text-[11px] text-slate-200">
                    {item.reviewedByName && (
                      <span className="font-semibold text-cyan-300">
                        Reviewed by {item.reviewedByName}
                        {item.reviewedAt ? ` · ${new Date(item.reviewedAt).toLocaleString()}` : ''}:{' '}
                      </span>
                    )}
                    <span>{item.reviewNote || 'No additional comment.'}</span>
                  </div>
                )}

                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDownloadSingle(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium cursor-pointer"
                    >
                      <FileText className="w-3 h-3 text-cyan-400" /> Download
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareSingle(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium cursor-pointer"
                    >
                      <Share2 className="w-3 h-3 text-sky-400" /> Share
                    </button>
                    <a
                      href={buildWhatsAppHref('', formatRecordForShare(item, schoolName))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-500/45 text-emerald-300 font-medium"
                    >
                      WhatsApp
                    </a>
                  </div>

                  {isAdmin && item.pendingApproval && (
                    <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                      <input
                        type="text"
                        placeholder="Review note (optional)"
                        value={reviewNotes[key] || ''}
                        onChange={(e) => setReviewNotes((prev) => ({ ...prev, [key]: e.target.value }))}
                        className="flex-1 sm:w-44 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        data-testid={`approve-btn-${item.reference}`}
                        onClick={() => void handleDecision(item, 'approved')}
                        className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/60 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? '...' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        data-testid={`reject-btn-${item.reference}`}
                        onClick={() => void handleDecision(item, 'rejected')}
                        className="px-3 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 border border-rose-400/60 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? '...' : 'Reject'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
