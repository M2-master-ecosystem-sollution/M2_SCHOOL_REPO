/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Online Payment Checkout Modal (Paystack & Flutterwave)
 * Initializes payment on server, supports live checkout link or sandbox completion,
 * verifies settlement on server, and triggers automatic WhatsApp / SMS / Email receipts.
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { StudentFeeRecord } from '../../core/fee-engine';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';
import { useM2Core } from '../../hooks/useM2Core';
import { FirebaseCloudSync } from '../../core/firebase-cloud-sync';

interface OnlinePaymentModalProps {
  feeRecord: StudentFeeRecord | null;
  schoolName: string;
  defaultEmail?: string;
  defaultPhone?: string;
  onClose: () => void;
  onPaymentVerified: (updatedRecord: StudentFeeRecord, dispatchResults: any[]) => void;
}

type GatewayChoice = 'paystack' | 'flutterwave';

function getCookieCsrf(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

function isSafeHttpsUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const OnlinePaymentModal: React.FC<OnlinePaymentModalProps> = ({
  feeRecord,
  schoolName,
  defaultEmail = '',
  defaultPhone = '',
  onClose,
  onPaymentVerified,
}) => {
  const { activeTenant } = useM2Core();
  const [gateway, setGateway] = useState<GatewayChoice>('paystack');
  const [amount, setAmount] = useState('');
  const [email, setEmail] = useState(defaultEmail);
  const [phone, setPhone] = useState(defaultPhone);
  const [sendEmail, setSendEmail] = useState(true);
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [sendSms, setSendSms] = useState(false);

  const [gatewayStatus, setGatewayStatus] = useState<{
    paystackConfigured: boolean;
    flutterwaveConfigured: boolean;
  } | null>(null);

  const [activeIntent, setActiveIntent] = useState<{
    reference: string;
    mode: 'live' | 'preview_sandbox';
    checkoutUrl?: string;
    gateway: GatewayChoice;
  } | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useBackLayer({
    id: 'online-payment-gateway-modal',
    priority: 'modal',
    isOpen: Boolean(feeRecord),
    onClose,
    label: 'Online Payment',
    isTransactionPending: () => isProcessing,
    pendingTransactionMessage:
      'Online gateway transaction is currently verifying. Please wait until confirmation completes.',
  });

  useEffect(() => {
    if (!feeRecord) return;
    setAmount(
      feeRecord.outstandingBalance > 0
        ? String(feeRecord.outstandingBalance)
        : String(feeRecord.totalSchoolFees || 500)
    );
    setEmail(defaultEmail || '');
    setPhone(defaultPhone || '');
    setActiveIntent(null);
    setErrorMsg(null);

    fetch('/api/payments/gateways/status', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.gateways) {
          setGatewayStatus(d.gateways);
        }
      })
      .catch(() => {});
  }, [feeRecord, defaultEmail, defaultPhone]);

  if (!feeRecord) return null;

  const fetchCsrf = async (): Promise<string> => {
    const existing = getCookieCsrf();
    if (existing) return existing;
    const res = await fetch('/api/auth/csrf', { credentials: 'include' });
    const d = await res.json();
    return String(d?.csrfToken || '');
  };

  const handleInitialize = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const csrf = await fetchCsrf();
      const res = await fetch('/api/payments/initialize', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify({
          gateway,
          tenantId: activeTenant.id,
          recordId: feeRecord.id,
          academicSession: feeRecord.academicSession,
          academicTerm: feeRecord.academicTerm,
          amount: Number(amount),
          customerEmail: email.trim(),
          customerPhone: phone.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.intent) {
        setErrorMsg(data?.error || 'Could not initialize gateway checkout.');
        setIsProcessing(false);
        return;
      }

      setActiveIntent({
        reference: data.intent.reference,
        mode: data.intent.mode,
        checkoutUrl: data.intent.checkoutUrl,
        gateway: data.intent.gateway,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Payment initialization network error.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVerifyAndSettle = async () => {
    if (!activeIntent) return;
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const csrf = await fetchCsrf();
      const channels = [
        sendWhatsApp ? 'whatsapp' : null,
        sendSms ? 'sms' : null,
        sendEmail ? 'email' : null,
      ].filter(Boolean);

      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify({
          tenantId: activeTenant.id,
          reference: activeIntent.reference,
          channels,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.record) {
        setErrorMsg(data?.error || 'Gateway payment verification failed.');
        setIsProcessing(false);
        return;
      }

      // Sync settled fee record & notification logs to Firebase Firestore if verified user active
      const sync = FirebaseCloudSync.getInstance();
      void sync
        .pushFeeRecord(activeTenant.id, schoolName, data.record, activeIntent.gateway)
        .catch(() => {});
      if (Array.isArray(data.notifications)) {
        for (const n of data.notifications) {
          void sync
            .pushNotificationLog(activeTenant.id, schoolName, {
              id: n.id,
              channel: n.channel,
              recipientLabel: n.recipientLabel,
              subject: n.subject,
              deliveryStatus: n.deliveryStatus,
            })
            .catch(() => {});
        }
      }

      onPaymentVerified(data.record, data.notifications || []);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Verification error.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Paystack and Flutterwave Online Checkout"
      data-testid="online-payment-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-md bg-[#0a1322] rounded-2xl shadow-2xl border border-sky-500/35 p-6 space-y-4 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-sky-400" />
            <span>Online Fee Payment (Paystack / Flutterwave)</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs space-y-1">
          <div className="font-semibold text-white">{feeRecord.studentName}</div>
          <div className="font-mono text-sky-300">
            {feeRecord.admissionNumber} · {feeRecord.academicSession} ({feeRecord.academicTerm})
          </div>
          <div className="text-slate-300 font-mono">
            Outstanding: <strong className="text-amber-300">${feeRecord.outstandingBalance.toLocaleString()}</strong>
          </div>
        </div>

        {!activeIntent ? (
          <form onSubmit={handleInitialize} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1.5">Select Gateway</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGateway('paystack')}
                  data-testid="gateway-paystack-btn"
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    gateway === 'paystack'
                      ? 'bg-sky-600/30 border-sky-400 text-white'
                      : 'bg-slate-900/70 border-slate-700 text-slate-300'
                  }`}
                >
                  <div className="font-bold">Paystack</div>
                  <div className="text-[10px] text-slate-400">
                    {gatewayStatus?.paystackConfigured ? 'Live API Key Active' : 'Preview Ready'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setGateway('flutterwave')}
                  data-testid="gateway-flutterwave-btn"
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    gateway === 'flutterwave'
                      ? 'bg-amber-600/30 border-amber-400 text-white'
                      : 'bg-slate-900/70 border-slate-700 text-slate-300'
                  }`}
                >
                  <div className="font-bold">Flutterwave</div>
                  <div className="text-[10px] text-slate-400">
                    {gatewayStatus?.flutterwaveConfigured ? 'Live API Key Active' : 'Preview Ready'}
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-slate-300 mb-1">Amount *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">WhatsApp / SMS Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+2348012345678"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 mb-1">Payer Receipt Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="parent@email.com"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="pt-1 space-y-1.5">
              <div className="text-[11px] text-slate-400">Auto-send verified receipt via:</div>
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendWhatsApp}
                    onChange={(e) => setSendWhatsApp(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                  <span>WhatsApp</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendSms}
                    onChange={(e) => setSendSms(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <Phone className="w-3.5 h-3.5 text-sky-400" />
                  <span>SMS</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <Mail className="w-3.5 h-3.5 text-amber-400" />
                  <span>Email</span>
                </label>
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-950/75 border border-rose-500/45 text-rose-200 text-xs">
                {errorMsg}
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessing}
                data-testid="initialize-gateway-btn"
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                {isProcessing ? 'Initializing...' : `Continue with ${gateway === 'paystack' ? 'Paystack' : 'Flutterwave'}`}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/35 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                <span>Checkout Reference Created</span>
              </div>
              <div className="font-mono text-white">{activeIntent.reference}</div>
              <div className="text-slate-300">
                {activeIntent.mode === 'live'
                  ? 'Complete payment on the secure gateway page, then verify below to settle fee ledger & send receipt.'
                  : 'Gateway API keys are not set in Secrets yet — verify below to test live ledger settlement & automated receipt dispatch.'}
              </div>
            </div>

            {activeIntent.mode === 'live' && isSafeHttpsUrl(activeIntent.checkoutUrl) && (
              <a
                href={activeIntent.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center justify-center gap-2"
              >
                <span>Open Secure Checkout</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-950/75 border border-rose-500/45 text-rose-200 text-xs">
                {errorMsg}
              </div>
            )}

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveIntent(null)}
                disabled={isProcessing}
                className="px-3 py-2 text-slate-300 hover:text-white cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleVerifyAndSettle}
                disabled={isProcessing}
                data-testid="verify-gateway-payment-btn"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isProcessing ? 'Verifying...' : 'Verify & Send Receipt'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
