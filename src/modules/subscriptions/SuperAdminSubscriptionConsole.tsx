/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Super Admin Universal Annual Subscription Console (MOD-30 for super_admin)
 * Manage annual price, currency, bank details, organizations, pending payment requests,
 * secure receipt preview, approval/rejection with reasons, direct renewal, history & audit trail.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  ClientPaymentRequest,
  SuperAdminSubscriptionOverview,
  approveSubscriptionPaymentRequest,
  directActivateOrRenewOrg,
  fetchSuperAdminSubscriptionOverview,
  rejectSubscriptionPaymentRequest,
  updateSuperAdminSubscriptionConfig,
} from '../../lib/subscription-api';
import { M2ApplicationId, formatCurrencyAmount } from '../../core/subscription-engine';
import { formatUtcDate, requestStatusColor, statusColorClasses } from './SubscriptionShared';

export const SuperAdminSubscriptionConsole: React.FC = () => {
  const [overview, setOverview] = useState<SuperAdminSubscriptionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [tab, setTab] = useState<'requests' | 'organizations' | 'config' | 'history' | 'audit'>(
    'requests'
  );
  const [appFilter, setAppFilter] = useState<M2ApplicationId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Config form state
  const [configAppId, setConfigAppId] = useState<M2ApplicationId>('m2-schools');
  const [annualPrice, setAnnualPrice] = useState('250000');
  const [currency, setCurrency] = useState('NGN');
  const [bankName, setBankName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [branchOrSortCode, setBranchOrSortCode] = useState('');
  const [instructions, setInstructions] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Receipt preview & reject modal state
  const [previewReq, setPreviewReq] = useState<ClientPaymentRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ClientPaymentRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSuperAdminSubscriptionOverview(appFilter);
      setOverview(data);
      const selectedCfg = data.configs.find((c) => c.applicationId === configAppId) || data.configs[0];
      if (selectedCfg) {
        setAnnualPrice(String(selectedCfg.annualPrice));
        setCurrency(selectedCfg.currency);
        setBankName(selectedCfg.bankDetails.bankName || '');
        setAccountName(selectedCfg.bankDetails.accountName || '');
        setAccountNumber(selectedCfg.bankDetails.accountNumber || '');
        setBranchOrSortCode(selectedCfg.bankDetails.branchOrSortCode || '');
        setInstructions(selectedCfg.bankDetails.instructions || '');
        setContactEmail(selectedCfg.superAdminContactEmail || '');
        setContactPhone(selectedCfg.superAdminContactPhone || '');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load subscription console.');
    } finally {
      setLoading(false);
    }
  }, [appFilter, configAppId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusyId('config');
    try {
      await updateSuperAdminSubscriptionConfig({
        applicationId: configAppId,
        annualPrice: Number(annualPrice),
        currency: currency.trim().toUpperCase(),
        bankDetails: {
          bankName,
          accountName,
          accountNumber,
          branchOrSortCode,
          instructions,
        },
        superAdminContactEmail: contactEmail,
        superAdminContactPhone: contactPhone,
      });
      setSuccess(`Saved annual subscription plan & bank details for ${configAppId}.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to save configuration.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (req: ClientPaymentRequest) => {
    setError(null);
    setSuccess(null);
    setBusyId(req.id);
    try {
      const res = await approveSubscriptionPaymentRequest(req.id);
      setSuccess(
        `Approved ${req.transactionReference}. ${req.organizationName} is active until ${formatUtcDate(res.subscription.expiryDate)}.`
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setError(null);
    setSuccess(null);
    setBusyId(rejectTarget.id);
    try {
      await rejectSubscriptionPaymentRequest(rejectTarget.id, rejectReason);
      setSuccess(`Rejected payment request ${rejectTarget.transactionReference}.`);
      setRejectTarget(null);
      setRejectReason('');
      await load();
    } catch (err: any) {
      setError(err?.message || 'Rejection failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDirectRenew = async (orgId: string, appId: M2ApplicationId, orgName: string) => {
    setError(null);
    setSuccess(null);
    setBusyId(`${appId}:${orgId}`);
    try {
      const res = await directActivateOrRenewOrg(orgId, {
        applicationId: appId,
        organizationName: orgName,
        note: 'Manual activation/renewal from Super Admin Subscription Console',
        idempotencyKey: `ui-${appId}-${orgId}-${Date.now()}`,
      });
      setSuccess(`${orgName} activated/renewed until ${formatUtcDate(res.subscription.expiryDate)}.`);
      await load();
    } catch (err: any) {
      setError(err?.message || 'Direct renewal failed.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredOrgs = useMemo(() => {
    if (!overview) return [];
    const q = searchQuery.trim().toLowerCase();
    return overview.subscriptions.filter((s) => {
      const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
      const matchesQuery =
        !q ||
        s.organizationName.toLowerCase().includes(q) ||
        s.organizationId.toLowerCase().includes(q) ||
        s.applicationId.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [overview, searchQuery, statusFilter]);

  const filteredRequests = useMemo(() => {
    if (!overview) return [];
    const q = searchQuery.trim().toLowerCase();
    return overview.paymentRequests.filter((r) => {
      const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
      const matchesQuery =
        !q ||
        r.organizationName.toLowerCase().includes(q) ||
        r.transactionReference.toLowerCase().includes(q) ||
        r.submittedByName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [overview, searchQuery, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Header & Summary Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-white">Universal Annual Subscriptions</h2>
          <p className="text-xs text-slate-400">
            Single annual plan (12 months · unlimited users) · Manual bank transfer · Super Admin verification only
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={appFilter}
            onChange={(e) => setAppFilter(e.target.value as M2ApplicationId | 'all')}
            className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
          >
            <option value="all">All Applications</option>
            <option value="m2-schools">M2 Schools</option>
            <option value="m2-hotels">M2 Hotels (Adapter)</option>
            <option value="m2-ledgerbook">M2 LedgerBook (Adapter)</option>
          </select>
          <button
            type="button"
            onClick={load}
            className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          {[
            { label: 'Organizations', val: overview.stats.totalOrganizations, color: 'text-white' },
            { label: 'Active', val: overview.stats.activeCount, color: 'text-emerald-300' },
            { label: 'Registration (15d)', val: overview.stats.registrationPeriodCount, color: 'text-amber-300' },
            { label: 'Grace (15d)', val: overview.stats.gracePeriodCount, color: 'text-amber-300' },
            { label: 'Restricted Admins', val: overview.stats.restrictedCount, color: 'text-rose-300' },
            { label: 'Pending Requests', val: overview.stats.pendingRequestsCount, color: 'text-amber-300' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">{stat.label}</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${stat.color}`}>
                {stat.val}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Application Adapter Coverage */}
      {overview && (
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
          {overview.adapters.map((a) => (
            <span key={a.applicationId}>
              <strong className="text-slate-200">{a.displayName}</strong>:{' '}
              <span className={a.applicationId === 'm2-schools' ? 'text-emerald-300' : 'text-amber-300'}>
                {a.applicationId === 'm2-schools' ? 'Integrated' : 'Adapter Ready (Source Absent)'}
              </span>
            </span>
          ))}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg w-fit flex-wrap">
        {(
          [
            { id: 'requests', label: `Payment Requests (${overview?.stats.pendingRequestsCount ?? 0})` },
            { id: 'organizations', label: 'Organizations' },
            { id: 'config', label: 'Pricing & Bank Details' },
            { id: 'history', label: 'History' },
            { id: 'audit', label: 'Audit Trail' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setStatusFilter('all');
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              tab === item.id ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Shared Search & Filter for Requests / Organizations */}
      {(tab === 'requests' || tab === 'organizations') && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                tab === 'requests'
                  ? 'Search organization, transaction reference, or submitter...'
                  : 'Search organization name or ID...'
              }
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-400"
          >
            <option value="all">All Statuses</option>
            {tab === 'requests' ? (
              <>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </>
            ) : (
              <>
                <option value="active">Active</option>
                <option value="registration_period">Registration Period</option>
                <option value="grace_period">Grace Period</option>
                <option value="restricted">Restricted</option>
              </>
            )}
          </select>
        </div>
      )}

      {/* TAB 1: PAYMENT REQUESTS */}
      {tab === 'requests' && (
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
                  <th className="py-2.5 px-4">Organization</th>
                  <th className="py-2.5 px-4">Reference</th>
                  <th className="py-2.5 px-4">Payment Date</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4">Receipt</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-200">
                {filteredRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No payment requests match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-950/40">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-white">{req.organizationName}</div>
                        <div className="text-[11px] text-slate-400">
                          {req.applicationId} · By {req.submittedByName}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-white">{req.transactionReference}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                        {req.paymentDate}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-white">
                        {formatCurrencyAmount(req.amount, req.currency)}
                      </td>
                      <td className="py-2.5 px-4">
                        {req.receipt ? (
                          <button
                            type="button"
                            onClick={() => setPreviewReq(req)}
                            className="inline-flex items-center gap-1 text-sky-400 hover:underline cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
                        ) : (
                          <span className="text-slate-500">None</span>
                        )}
                      </td>
                      <td className={`py-2.5 px-4 font-semibold capitalize ${requestStatusColor(req.status)}`}>
                        {req.status}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {req.status === 'pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleApprove(req)}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => {
                                setRejectTarget(req);
                                setRejectReason('');
                              }}
                              className="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {req.reviewedByName || 'Processed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ORGANIZATIONS */}
      {tab === 'organizations' && (
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
                  <th className="py-2.5 px-4">Organization</th>
                  <th className="py-2.5 px-4">Application</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Start Date</th>
                  <th className="py-2.5 px-4">Expiry / Deadline</th>
                  <th className="py-2.5 px-4 text-right">Days Left</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-200">
                {filteredOrgs.map((org) => {
                  const tone = statusColorClasses(org.status);
                  const rowBusy = busyId === `${org.applicationId}:${org.organizationId}`;
                  return (
                    <tr key={org.id} className="hover:bg-slate-950/40">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-white">{org.organizationName}</div>
                        <div className="text-[11px] font-mono text-slate-400">{org.organizationId}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-300">{org.applicationId}</td>
                      <td className={`py-2.5 px-4 font-semibold ${tone.text}`}>{tone.label}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                        {formatUtcDate(org.startDate)}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                        {formatUtcDate(org.expiryDate || org.registrationPeriodEndsAt)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-white">
                        {org.daysRemaining}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() =>
                            handleDirectRenew(org.organizationId, org.applicationId, org.organizationName)
                          }
                          className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {rowBusy ? 'Updating...' : org.expiryDate ? 'Renew +12m' : 'Activate 12m'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PRICING & BANK CONFIG */}
      {tab === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4 max-w-2xl text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Application</label>
              <select
                value={configAppId}
                onChange={(e) => setConfigAppId(e.target.value as M2ApplicationId)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400"
              >
                <option value="m2-schools">M2 Schools</option>
                <option value="m2-hotels">M2 Hotels</option>
                <option value="m2-ledgerbook">M2 LedgerBook</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Annual Price</label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={annualPrice}
                onChange={(e) => setAnnualPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono tabular-nums focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Currency Code</label>
              <input
                type="text"
                required
                maxLength={6}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                placeholder="NGN"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
            <div>
              <label className="block text-slate-300 mb-1">Bank Name</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Account Name</label>
              <input
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Account Number</label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Branch / Sort Code</label>
              <input
                type="text"
                value={branchOrSortCode}
                onChange={(e) => setBranchOrSortCode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Payment Instructions</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
            <div>
              <label className="block text-slate-300 mb-1">Super Admin Support Email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Super Admin Support Phone</label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busyId === 'config'}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            {busyId === 'config' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save Plan &amp; Bank Details</span>
          </button>
        </form>
      )}

      {/* TAB 4: HISTORY */}
      {tab === 'history' && overview && (
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
                <th className="py-2.5 px-4">Date (UTC)</th>
                <th className="py-2.5 px-4">Organization</th>
                <th className="py-2.5 px-4">Event</th>
                <th className="py-2.5 px-4">New Expiry</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-200">
              {overview.history.map((h) => (
                <tr key={h.id}>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                    {formatUtcDate(h.createdAt)}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-white">{h.organizationName}</td>
                  <td className="py-2.5 px-4 capitalize text-slate-300">
                    {h.eventType.replace(/_/g, ' ')}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                    {formatUtcDate(h.expiryDate)}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300">{h.actorName}</td>
                  <td className="py-2.5 px-4 text-slate-400">{h.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: AUDIT TRAIL */}
      {tab === 'audit' && overview && (
        <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400">
                <th className="py-2.5 px-4">Date (UTC)</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-200">
              {overview.auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    No subscription audit events recorded yet.
                  </td>
                </tr>
              ) : (
                overview.auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                      {formatUtcDate(a.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-white">{a.action}</td>
                    <td className="py-2.5 px-4 text-slate-300">{a.actorName}</td>
                    <td className="py-2.5 px-4 text-slate-400">{a.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {previewReq && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-700 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="text-xs">
                <div className="font-bold text-white">{previewReq.organizationName}</div>
                <div className="text-slate-400 font-mono">
                  {previewReq.transactionReference} · {formatCurrencyAmount(previewReq.amount, previewReq.currency)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReq(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-slate-900/60">
              {previewReq.receipt?.mimeType === 'application/pdf' ? (
                <iframe
                  title="Payment Receipt PDF"
                  src={`/api/subscriptions/receipts/${encodeURIComponent(previewReq.id)}`}
                  className="w-full h-[65vh] rounded border border-slate-800"
                />
              ) : (
                <img
                  src={`/api/subscriptions/receipts/${encodeURIComponent(previewReq.id)}`}
                  alt={`Payment receipt for ${previewReq.transactionReference}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[65vh] object-contain rounded border border-slate-800"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Request Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReject}
            className="bg-slate-950 border border-rose-500/40 rounded-xl w-full max-w-md p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Reject Payment Request</h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-300">
              Reference <span className="font-mono text-white">{rejectTarget.transactionReference}</span> for{' '}
              {rejectTarget.organizationName}. Provide a clear reason for the administrator.
            </p>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Receipt amount does not match annual subscription fee."
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-rose-400 resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
