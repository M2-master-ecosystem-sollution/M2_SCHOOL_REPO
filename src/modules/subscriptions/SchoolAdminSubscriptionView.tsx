/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Organization Administrator Subscription & Payment Page (MOD-30 for school_admin)
 * Shows bank details ONLY after the administrator opens this page.
 * Never allows self-activation or client-supplied pricing.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  OrgPaymentDetails,
  fetchOrgPaymentDetails,
  fileToReceiptPayload,
  submitSubscriptionPaymentRequest,
} from '../../lib/subscription-api';
import { formatCurrencyAmount } from '../../core/subscription-engine';
import { formatUtcDate, requestStatusColor, statusColorClasses } from './SubscriptionShared';

export const SchoolAdminSubscriptionView: React.FC = () => {
  const [details, setDetails] = useState<OrgPaymentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [transactionReference, setTransactionReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrgPaymentDetails();
      setDetails(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load subscription details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCopyAccount = async () => {
    if (!details?.bankDetails?.accountNumber) return;
    try {
      await navigator.clipboard.writeText(details.bankDetails.accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const receipt = receiptFile ? await fileToReceiptPayload(receiptFile) : null;
      await submitSubscriptionPaymentRequest({
        transactionReference: transactionReference.trim(),
        paymentDate,
        note: note.trim() || undefined,
        receipt,
      });
      setTransactionReference('');
      setNote('');
      setReceiptFile(null);
      setSuccess(
        'Payment request submitted. Your subscription will be activated or renewed after Super Admin verification.'
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Could not submit payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !details) {
    return (
      <div className="p-6 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center gap-3 text-sm text-slate-300">
        <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
        <span>Loading annual subscription details...</span>
      </div>
    );
  }

  if (!details) {
    return (
      <div className="p-6 rounded-xl bg-rose-950/40 border border-rose-500/40 text-sm text-rose-200 flex items-center justify-between gap-4">
        <span>{error || 'Subscription details are currently unavailable.'}</span>
        <button
          type="button"
          onClick={load}
          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const tone = statusColorClasses(details.status);
  const bankConfigured = Boolean(
    details.bankDetails.bankName && details.bankDetails.accountNumber
  );

  return (
    <div className="space-y-6">
      {/* Status Summary Row */}
      <div className={`rounded-xl border p-5 ${tone.surface}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-400">
              {details.organizationName} · {details.planName} ({details.durationMonths} Months · Unlimited Users)
            </div>
            <div className="flex items-baseline gap-3">
              <h2 className={`text-xl font-bold ${tone.text}`}>{tone.label}</h2>
              <span className="text-xs text-slate-300 font-mono tabular-nums">
                {details.daysRemaining} day{details.daysRemaining === 1 ? '' : 's'} remaining
              </span>
            </div>
            <p className="text-xs text-slate-300">{details.windowLabel}</p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
            <div>
              <div className="text-slate-400 text-[11px] font-sans">Start Date</div>
              <div className="text-white font-semibold">{formatUtcDate(details.startDate)}</div>
            </div>
            <div>
              <div className="text-slate-400 text-[11px] font-sans">Expiry Date</div>
              <div className="text-white font-semibold">
                {formatUtcDate(details.expiryDate || details.registrationPeriodEndsAt)}
              </div>
            </div>
            <div>
              <div className="text-slate-400 text-[11px] font-sans">Annual Fee</div>
              <div className="text-white font-bold">
                {formatCurrencyAmount(details.annualPrice, details.currency)}
              </div>
            </div>
            <button
              type="button"
              onClick={load}
              className="p-2 rounded-lg bg-slate-900/80 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              title="Refresh subscription status"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Bank Details (Revealed ONLY on this page) */}
        <section className="lg:col-span-5 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-400" />
              <span>Bank Transfer Details</span>
            </h3>
            <span className="text-[11px] text-slate-400">Manual transfer only</span>
          </div>

          {bankConfigured ? (
            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-slate-400">Bank Name</dt>
                <dd className="text-white font-semibold mt-0.5">{details.bankDetails.bankName}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Account Name</dt>
                <dd className="text-white font-semibold mt-0.5">{details.bankDetails.accountName}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Account Number</dt>
                <dd className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-base font-mono font-bold text-white tabular-nums">
                    {details.bankDetails.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedAccount ? 'Copied' : 'Copy'}</span>
                  </button>
                </dd>
              </div>
              {details.bankDetails.branchOrSortCode && (
                <div>
                  <dt className="text-slate-400">Sort / Branch Code</dt>
                  <dd className="text-slate-200 font-mono mt-0.5">
                    {details.bankDetails.branchOrSortCode}
                  </dd>
                </div>
              )}
              <div className="pt-2 border-t border-slate-800">
                <dt className="text-slate-400">Amount Due</dt>
                <dd className="text-lg font-mono font-bold text-emerald-300 tabular-nums mt-0.5">
                  {formatCurrencyAmount(details.annualPrice, details.currency)}
                </dd>
              </div>
              {details.bankDetails.instructions && (
                <p className="text-slate-400 leading-relaxed pt-1">{details.bankDetails.instructions}</p>
              )}
            </dl>
          ) : (
            <p className="text-xs text-amber-200">
              Bank transfer details have not been published by Super Admin yet. Please contact Super Admin for payment instructions.
            </p>
          )}

          {(details.superAdminContactEmail || details.superAdminContactPhone) && (
            <div className="pt-3 border-t border-slate-800 text-xs text-slate-400 space-y-1">
              <div className="font-medium text-slate-300">Super Admin Support</div>
              {details.superAdminContactEmail && <div>{details.superAdminContactEmail}</div>}
              {details.superAdminContactPhone && (
                <div className="font-mono tabular-nums">{details.superAdminContactPhone}</div>
              )}
            </div>
          )}
        </section>

        {/* Payment Proof Submission Form */}
        <section className="lg:col-span-7 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-white">Submit Payment Request</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Upload your bank transfer receipt. Activation or renewal occurs only after Super Admin verification.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1.5">Transaction Reference</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={transactionReference}
                  onChange={(e) => setTransactionReference(e.target.value)}
                  placeholder="e.g. TRX-2026-98123"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1.5">Payment Date</label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 mb-1.5">Payment Receipt (PNG, JPG, WEBP, or PDF · max 5 MB)</label>
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-slate-600 bg-slate-950/60 hover:border-sky-400 text-slate-300 cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="truncate">
                  {receiptFile ? receiptFile.name : 'Choose receipt file'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="hidden"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div>
              <label className="block text-slate-300 mb-1.5">Note (Optional)</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Account name used for transfer or any note for Super Admin"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400 resize-none"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                Official amount: {formatCurrencyAmount(details.annualPrice, details.currency)}
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? 'Submitting...' : 'Submit Payment Request'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Payment Requests Table */}
      <section className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Payment Requests</h3>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {details.requests.length} total
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400 font-medium">
                <th className="py-2.5 px-4">Reference</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Receipt</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Review Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-200">
              {details.requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No payment requests submitted yet.
                  </td>
                </tr>
              ) : (
                details.requests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-950/40">
                    <td className="py-2.5 px-4 font-mono text-white">{req.transactionReference}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                      {req.paymentDate}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-white">
                      {formatCurrencyAmount(req.amount, req.currency)}
                    </td>
                    <td className="py-2.5 px-4">
                      {req.receipt ? (
                        <a
                          href={`/api/subscriptions/receipts/${encodeURIComponent(req.id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[140px]">{req.receipt.originalFilename}</span>
                        </a>
                      ) : (
                        <span className="text-slate-500">None</span>
                      )}
                    </td>
                    <td className={`py-2.5 px-4 font-semibold capitalize ${requestStatusColor(req.status)}`}>
                      {req.status}
                    </td>
                    <td className="py-2.5 px-4 text-slate-400">
                      {req.rejectionReason || (req.resultingExpiryDate ? `Active to ${formatUtcDate(req.resultingExpiryDate)}` : 'Awaiting verification')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
