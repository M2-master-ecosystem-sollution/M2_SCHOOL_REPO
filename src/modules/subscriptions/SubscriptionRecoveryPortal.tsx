/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Subscription Recovery Portal
 * Shown exclusively to Organization Administrators (school_admin) when their
 * 15-day registration period or 15-day post-expiry grace period has ended.
 * Ordinary users (teachers, students, School OOS, etc.) NEVER see this screen.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  LogOut,
  Mail,
  Phone,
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
import { formatUtcDate, requestStatusColor } from './SubscriptionShared';

interface SubscriptionRecoveryPortalProps {
  onLogout: () => void;
  onSubscriptionRestored: () => void;
}

export const SubscriptionRecoveryPortal: React.FC<SubscriptionRecoveryPortalProps> = ({
  onLogout,
  onSubscriptionRestored,
}) => {
  const [details, setDetails] = useState<OrgPaymentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [transactionReference, setTransactionReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrgPaymentDetails();
      setDetails(data);
      if (!data.isAdminRestricted) {
        onSubscriptionRestored();
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load recovery portal.');
    } finally {
      setLoading(false);
    }
  }, [onSubscriptionRestored]);

  useEffect(() => {
    load();
  }, [load]);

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
        'Payment proof submitted. Administrator access will be restored automatically once Super Admin verifies and approves your payment.'
      );
      await load();
    } catch (err: any) {
      setError(err?.message || 'Failed to submit payment receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyAccount = async () => {
    if (!details?.bankDetails?.accountNumber) return;
    try {
      await navigator.clipboard.writeText(details.bankDetails.accountNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#020617] text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="text-xs text-rose-300 font-medium">
              M2 Schools · Subscription Recovery Portal
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
              {details?.organizationName || 'Organization Administrator Access Paused'}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Your administrator account remains active and all school data is preserved. Teachers, students, and staff continue normal access.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={load}
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Check Status</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {loading && !details ? (
          <div className="p-8 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-center gap-2 text-sm text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            <span>Checking subscription status...</span>
          </div>
        ) : (
          details && (
            <>
              <div className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <span className="text-slate-400">Status</span>
                  <div className="text-rose-300 font-bold text-sm">Expired / Restricted</div>
                </div>
                <div>
                  <span className="text-slate-400">Application</span>
                  <div className="text-white font-semibold">M2 Schools</div>
                </div>
                <div>
                  <span className="text-slate-400">Expiry Date</span>
                  <div className="text-white font-mono tabular-nums">
                    {formatUtcDate(details.expiryDate || details.registrationPeriodEndsAt)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Annual Fee</span>
                  <div className="text-white font-mono font-bold tabular-nums">
                    {formatCurrencyAmount(details.annualPrice, details.currency)}
                  </div>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              {success && (
                <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{success}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                {/* Bank Details */}
                <section className="md:col-span-5 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-3 text-xs">
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-sky-400" />
                    <span>Bank Transfer Details</span>
                  </h2>
                  {details.bankDetails.bankName && details.bankDetails.accountNumber ? (
                    <dl className="space-y-2.5">
                      <div>
                        <dt className="text-slate-400">Bank</dt>
                        <dd className="text-white font-semibold">{details.bankDetails.bankName}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Account Name</dt>
                        <dd className="text-white font-semibold">{details.bankDetails.accountName}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Account Number</dt>
                        <dd className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-white text-base tabular-nums">
                            {details.bankDetails.accountNumber}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyAccount}
                            className="px-2 py-1 rounded bg-slate-800 text-slate-200 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copied ? 'Copied' : 'Copy'}</span>
                          </button>
                        </dd>
                      </div>
                      {details.bankDetails.instructions && (
                        <p className="text-slate-400 pt-1 leading-relaxed">{details.bankDetails.instructions}</p>
                      )}
                    </dl>
                  ) : (
                    <p className="text-amber-200">
                      Bank details are pending configuration by Super Admin. Please contact Super Admin below.
                    </p>
                  )}

                  <div className="pt-3 border-t border-slate-800 space-y-1.5">
                    <div className="font-semibold text-slate-200">Contact Super Admin</div>
                    {details.superAdminContactEmail && (
                      <a
                        href={`mailto:${details.superAdminContactEmail}`}
                        className="flex items-center gap-2 text-sky-400 hover:underline"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{details.superAdminContactEmail}</span>
                      </a>
                    )}
                    {details.superAdminContactPhone && (
                      <div className="flex items-center gap-2 text-slate-300 font-mono tabular-nums">
                        <Phone className="w-3.5 h-3.5" />
                        <span>{details.superAdminContactPhone}</span>
                      </div>
                    )}
                  </div>
                </section>

                {/* Submit Receipt */}
                <section className="md:col-span-7 rounded-xl bg-slate-900/70 border border-slate-800 p-5 space-y-4 text-xs">
                  <h2 className="text-sm font-semibold text-white">Submit Payment Receipt</h2>
                  <form onSubmit={handleSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-300 mb-1">Transaction Reference</label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={transactionReference}
                          onChange={(e) => setTransactionReference(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-300 mb-1">Payment Date</label>
                        <input
                          type="date"
                          required
                          value={paymentDate}
                          onChange={(e) => setPaymentDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
                        />
                      </div>
                    </div>
                    <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-slate-600 bg-slate-950/60 hover:border-sky-400 text-slate-300 cursor-pointer">
                      <Upload className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="truncate">
                        {receiptFile ? receiptFile.name : 'Upload receipt (PNG, JPG, WEBP, PDF)'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        className="hidden"
                        onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Optional note for Super Admin"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full sm:w-auto px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Submit Payment Request</span>
                    </button>
                  </form>

                  {details.requests.length > 0 && (
                    <div className="pt-3 border-t border-slate-800 space-y-2">
                      <div className="font-semibold text-slate-200">Recent Payment Requests</div>
                      {details.requests.slice(0, 4).map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-2 py-2 border-b border-slate-800/60 last:border-b-0"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-white truncate">{r.transactionReference}</div>
                            <div className="text-[11px] text-slate-400">
                              {r.paymentDate}
                              {r.receipt ? ' · Receipt attached' : ''}
                              {r.rejectionReason ? ` · ${r.rejectionReason}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            {r.receipt && (
                              <a
                                href={`/api/subscriptions/receipts/${encodeURIComponent(r.id)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sky-400 hover:underline"
                                title="View receipt"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <span className={`font-semibold capitalize ${requestStatusColor(r.status)}`}>
                              {r.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
};
