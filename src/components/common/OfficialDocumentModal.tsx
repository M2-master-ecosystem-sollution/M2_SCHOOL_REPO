/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Official Printable Report Card & School Fee Payment Receipt Modal
 * Includes deterministic verification code & SVG verification matrix for PDF/Print output.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageSquare,
  Phone,
  Printer,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AssessmentScoreRecord, SchoolTenant, StudentFeeRecord } from '../../core/types';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';
import { useAppLanguage } from '../../core/i18n';
import { FirebaseCloudSync } from '../../core/firebase-cloud-sync';

export type OfficialDocumentPayload =
  | {
      kind: 'report_card';
      studentName: string;
      admissionNumber: string;
      classLevel: string;
      stream?: string;
      academicSession: string;
      academicTerm: string;
      results: AssessmentScoreRecord[];
      totalGp: number;
      overallGpa: number;
      attendanceSummary?: {
        presentDays: number;
        totalDays: number;
        attendanceRate: number;
      };
    }
  | {
      kind: 'fee_receipt';
      feeRecord: StudentFeeRecord;
    };

interface OfficialDocumentModalProps {
  document: OfficialDocumentPayload | null;
  school: SchoolTenant;
  onClose: () => void;
}

interface DispatchPreviewResult {
  id: string;
  channel: 'whatsapp' | 'sms' | 'email';
  recipientLabel: string;
  subject: string;
  deliveryStatus: 'sent' | 'manual_link' | 'failed';
  detail: string;
  whatsappShareUrl?: string;
}

function getCookieCsrf(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

function isSafeShareUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'sms:'
    );
  } catch {
    return false;
  }
}

function buildVerificationCode(seedInput: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seedInput.length; i++) {
    const ch = seedInput.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  const partB = (h2 >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `M2-VER-${partA}-${partB}`;
}

const VerificationMatrixSvg: React.FC<{ code: string }> = ({ code }) => {
  const size = 21;
  const cells = useMemo(() => {
    const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

    const drawFinder = (startR: number, startC: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
          const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[startR + r][startC + c] = isOuter || isInner;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    let hash = 2166136261;
    for (let i = 0; i < code.length; i++) {
      hash ^= code.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= size - 8;
        const inBottomLeft = r >= size - 8 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;

        hash ^= (r * 31 + c * 17 + 7) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[r][c] = (hash & 1) === 1;
      }
    }
    return grid;
  }, [code]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-20 h-20 border border-slate-300 bg-white p-1 rounded"
      aria-label={`Verification matrix ${code}`}
    >
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null
        )
      )}
    </svg>
  );
};

export const OfficialDocumentModal: React.FC<OfficialDocumentModalProps> = ({
  document: docPayload,
  school,
  onClose,
}) => {
  const { t } = useAppLanguage();
  const [showSendDrawer, setShowSendDrawer] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [useWhatsApp, setUseWhatsApp] = useState(true);
  const [useSms, setUseSms] = useState(false);
  const [useEmail, setUseEmail] = useState(true);
  const [sending, setSending] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const [dispatchResults, setDispatchResults] = useState<DispatchPreviewResult[]>([]);

  useBackLayer({
    id: 'official-printable-document-modal',
    priority: 'fullscreen',
    isOpen: Boolean(docPayload),
    onClose,
    label: docPayload?.kind === 'fee_receipt' ? t('feeReceipt') : t('reportCard'),
    ignoreModuleActive: true,
  });

  useEffect(() => {
    setShowSendDrawer(false);
    setDispatchError(null);
    setDispatchResults([]);
  }, [docPayload]);

  const verificationCode = useMemo(() => {
    if (!docPayload) return '';
    if (docPayload.kind === 'report_card') {
      const avgSum = docPayload.results.reduce((acc, r) => acc + r.totalScore, 0);
      return buildVerificationCode(
        `${school.id}|${docPayload.admissionNumber}|${docPayload.academicSession}|${docPayload.academicTerm}|${avgSum}|${docPayload.overallGpa}`
      );
    }
    const fr = docPayload.feeRecord;
    return buildVerificationCode(
      `${school.id}|${fr.admissionNumber}|${fr.receiptNumber || fr.id}|${fr.amountPaid}|${fr.paymentStatus}|${fr.academicSession}`
    );
  }, [docPayload, school.id]);

  if (!docPayload) return null;

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const handleDispatchNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setDispatchError(null);
    setDispatchResults([]);

    const channels = [
      useWhatsApp ? 'whatsapp' : null,
      useSms ? 'sms' : null,
      useEmail ? 'email' : null,
    ].filter(Boolean) as Array<'whatsapp' | 'sms' | 'email'>;

    if (channels.length === 0) {
      setDispatchError('Select at least one channel (WhatsApp, SMS, or Email).');
      return;
    }

    setSending(true);
    try {
      let csrf = getCookieCsrf();
      if (!csrf) {
        const csrfRes = await fetch('/api/auth/csrf', { credentials: 'include' });
        const csrfData = await csrfRes.json().catch(() => ({}));
        csrf = String(csrfData?.csrfToken || '');
      }

      const payload =
        docPayload.kind === 'fee_receipt'
          ? {
              tenantId: school.id,
              schoolName: school.name,
              studentName: docPayload.feeRecord.studentName,
              admissionNumber: docPayload.feeRecord.admissionNumber,
              receiptNumber: docPayload.feeRecord.receiptNumber || verificationCode,
              amountPaid: docPayload.feeRecord.amountPaid,
              outstandingBalance: docPayload.feeRecord.outstandingBalance,
              paymentStatus: docPayload.feeRecord.paymentStatus,
              email: recipientEmail.trim() || undefined,
              phone: recipientPhone.trim() || undefined,
              channels,
            }
          : {
              tenantId: school.id,
              schoolName: school.name,
              studentName: docPayload.studentName,
              admissionNumber: docPayload.admissionNumber,
              receiptNumber: verificationCode,
              amountPaid: Number(docPayload.overallGpa || 0),
              outstandingBalance: 0,
              paymentStatus: `REPORT_CARD_${docPayload.academicSession}_${docPayload.academicTerm}`,
              email: recipientEmail.trim() || undefined,
              phone: recipientPhone.trim() || undefined,
              channels,
            };

      const res = await fetch('/api/notifications/send-receipt', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setDispatchError(data?.error || 'Could not dispatch receipt notification.');
        return;
      }

      const list: DispatchPreviewResult[] = Array.isArray(data.results) ? data.results : [];
      setDispatchResults(list);

      const sync = FirebaseCloudSync.getInstance();
      for (const item of list) {
        void sync
          .pushNotificationLog(school.id, school.name, {
            id: item.id,
            channel: item.channel,
            recipientLabel: item.recipientLabel,
            subject: item.subject,
            deliveryStatus: item.deliveryStatus,
          })
          .catch(() => {});
      }
    } catch (err: any) {
      setDispatchError(err?.message || 'Network error while dispatching notification.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-md flex flex-col items-center justify-start overflow-y-auto p-3 sm:p-6 m2-print-overlay"
      role="dialog"
      aria-modal="true"
      data-testid="official-document-modal"
    >
      {/* Floating Screen Toolbar (Hidden when printing) */}
      <div className="no-print w-full max-w-3xl mb-3 flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-100 shadow-xl">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs sm:text-sm font-semibold truncate">
            {docPayload.kind === 'report_card' ? t('officialReportTitle') : t('officialReceiptTitle')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSendDrawer((prev) => !prev)}
            data-testid="toggle-send-receipt-bar-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t('sendReceipt')}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            data-testid="print-official-document-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('printPdf')}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-official-document-btn"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>{t('close')}</span>
          </button>
        </div>
      </div>

      {showSendDrawer && (
        <form
          onSubmit={handleDispatchNotification}
          data-testid="receipt-dispatch-drawer"
          className="no-print w-full max-w-3xl mb-3 bg-slate-900/95 border border-emerald-500/40 rounded-xl p-4 text-xs text-slate-100 shadow-xl space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-emerald-300">
              Send Automatic Receipt / Confirmation (WhatsApp · SMS · Email)
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useWhatsApp}
                  onChange={(e) => setUseWhatsApp(e.target.checked)}
                  className="accent-emerald-500"
                />
                <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                <span>WhatsApp</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSms}
                  onChange={(e) => setUseSms(e.target.checked)}
                  className="accent-sky-500"
                />
                <Phone className="w-3.5 h-3.5 text-sky-400" />
                <span>SMS</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useEmail}
                  onChange={(e) => setUseEmail(e.target.checked)}
                  className="accent-amber-500"
                />
                <Mail className="w-3.5 h-3.5 text-amber-400" />
                <span>Email</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="tel"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="Parent WhatsApp / SMS (+234...)"
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-400"
            />
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="Parent Email (optional override)"
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={sending}
              data-testid="send-receipt-submit-btn"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Sending...' : 'Send Now'}</span>
            </button>
          </div>

          {dispatchError && (
            <div className="p-2 rounded-lg bg-rose-950/75 border border-rose-500/45 text-rose-200">
              {dispatchError}
            </div>
          )}

          {dispatchResults.length > 0 && (
            <div className="space-y-1.5 pt-1" data-testid="receipt-dispatch-results">
              {dispatchResults.map((res) => (
                <div
                  key={res.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-slate-950/80 border border-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        res.deliveryStatus === 'sent'
                          ? 'text-emerald-400'
                          : res.deliveryStatus === 'manual_link'
                          ? 'text-sky-400'
                          : 'text-rose-400'
                      }`}
                    />
                    <span className="font-mono uppercase text-[11px] font-bold text-slate-300">
                      {res.channel}
                    </span>
                    <span className="text-slate-300 truncate">{res.detail}</span>
                  </div>
                  {isSafeShareUrl(res.whatsappShareUrl) && (
                    <a
                      href={res.whatsappShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-700 hover:bg-sky-600 text-white text-[11px] font-semibold shrink-0"
                    >
                      <span>Open {res.channel.toUpperCase()}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>
      )}

      {/* Crisp A4 Black-on-White Official Document Sheet */}
      <div
        id="m2-print-sheet"
        className="w-full max-w-3xl bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300 p-6 sm:p-10 space-y-6"
      >
        {/* School Letterhead */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div className="space-y-1">
            <div className="text-lg sm:text-xl font-black tracking-tight text-slate-950 uppercase">
              {school.name}
            </div>
            <div className="text-xs text-slate-600">
              {school.address} · {school.contactEmail} · {school.phone}
            </div>
            <div className="text-xs font-semibold text-slate-800 pt-1">
              {docPayload.kind === 'report_card'
                ? t('officialReportTitle')
                : t('officialReceiptTitle')}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-start">
            <VerificationMatrixSvg code={verificationCode} />
          </div>
        </div>

        {/* Report Card Content */}
        {docPayload.kind === 'report_card' && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-slate-200 rounded-lg p-3.5 bg-slate-50">
              <div>
                <div className="text-[11px] text-slate-500">{t('studentName')}</div>
                <div className="font-bold text-slate-950 mt-0.5">{docPayload.studentName}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('admissionNo')}</div>
                <div className="font-mono font-bold text-slate-950 mt-0.5">
                  {docPayload.admissionNumber}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('classArm')}</div>
                <div className="font-semibold text-slate-950 mt-0.5">
                  {docPayload.classLevel} {docPayload.stream ? `(${docPayload.stream})` : ''}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('sessionTerm')}</div>
                <div className="font-mono font-semibold text-slate-950 mt-0.5">
                  {docPayload.academicSession} · {docPayload.academicTerm}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                    <th className="py-2 px-3 font-semibold border-r border-slate-300">
                      {t('subject')}
                    </th>
                    <th className="py-2 px-2 text-center font-semibold border-r border-slate-300">
                      CA1 (20)
                    </th>
                    <th className="py-2 px-2 text-center font-semibold border-r border-slate-300">
                      CA2 (20)
                    </th>
                    <th className="py-2 px-2 text-center font-semibold border-r border-slate-300">
                      Exam (60)
                    </th>
                    <th className="py-2 px-2 text-center font-semibold border-r border-slate-300">
                      {t('total')}
                    </th>
                    <th className="py-2 px-2 text-center font-semibold border-r border-slate-300">
                      {t('grade')}
                    </th>
                    <th className="py-2 px-2 text-center font-semibold border-r border-slate-300">
                      GP
                    </th>
                    <th className="py-2 px-3 font-semibold">{t('remarks')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {docPayload.results.map((pr) => {
                    const gp =
                      pr.gradePoint !== undefined
                        ? pr.gradePoint
                        : pr.grade === 'A'
                        ? 5.0
                        : pr.grade === 'B'
                        ? 4.0
                        : pr.grade === 'C'
                        ? 3.0
                        : pr.grade === 'D'
                        ? 2.0
                        : 0.0;
                    return (
                      <tr key={pr.id}>
                        <td className="py-2 px-3 font-medium text-slate-950 border-r border-slate-200">
                          <span className="font-mono text-slate-600 mr-1.5">{pr.subjectCode}</span>
                          {pr.subjectName}
                        </td>
                        <td className="py-2 px-2 text-center font-mono tabular-nums border-r border-slate-200">
                          {pr.ca1Score}
                        </td>
                        <td className="py-2 px-2 text-center font-mono tabular-nums border-r border-slate-200">
                          {pr.ca2Score}
                        </td>
                        <td className="py-2 px-2 text-center font-mono tabular-nums border-r border-slate-200">
                          {pr.examScore}
                        </td>
                        <td className="py-2 px-2 text-center font-mono font-bold tabular-nums border-r border-slate-200">
                          {pr.totalScore}
                        </td>
                        <td className="py-2 px-2 text-center font-mono font-bold border-r border-slate-200">
                          {pr.grade}
                        </td>
                        <td className="py-2 px-2 text-center font-mono tabular-nums border-r border-slate-200">
                          {gp.toFixed(1)}
                        </td>
                        <td className="py-2 px-3 text-slate-700">{pr.gradeRemark || 'Good'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div
              className={`grid gap-3 text-xs pt-2 ${
                docPayload.attendanceSummary && docPayload.attendanceSummary.totalDays > 0
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              <div className="p-3 rounded-lg border border-slate-300 bg-slate-50">
                <div className="text-[11px] text-slate-500">Subjects Graded</div>
                <div className="font-mono font-bold text-base text-slate-950 tabular-nums">
                  {docPayload.results.length}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-300 bg-slate-50">
                <div className="text-[11px] text-slate-500">Total Grade Points (GP)</div>
                <div className="font-mono font-bold text-base text-slate-950 tabular-nums">
                  {Number(docPayload.totalGp).toFixed(1)}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-300 bg-slate-50">
                <div className="text-[11px] text-slate-500">Cumulative GPA</div>
                <div className="font-mono font-black text-base text-slate-950 tabular-nums">
                  {Number(docPayload.overallGpa).toFixed(2)}
                </div>
              </div>
              {docPayload.attendanceSummary && docPayload.attendanceSummary.totalDays > 0 && (
                <div className="p-3 rounded-lg border border-emerald-600/35 bg-emerald-50">
                  <div className="text-[11px] text-emerald-800">{t('attendance')}</div>
                  <div className="font-mono font-black text-base text-emerald-950 tabular-nums">
                    {docPayload.attendanceSummary.attendanceRate}%{' '}
                    <span className="text-[11px] font-medium text-emerald-800">
                      ({docPayload.attendanceSummary.presentDays}/{docPayload.attendanceSummary.totalDays})
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Official Fee Payment Receipt Content */}
        {docPayload.kind === 'fee_receipt' && (
          <>
            <div className="grid grid-cols-2 gap-4 text-xs border border-slate-200 rounded-lg p-4 bg-slate-50">
              <div>
                <div className="text-[11px] text-slate-500">{t('studentName')}</div>
                <div className="font-bold text-slate-950 mt-0.5">
                  {docPayload.feeRecord.studentName}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('admissionNo')}</div>
                <div className="font-mono font-bold text-slate-950 mt-0.5">
                  {docPayload.feeRecord.admissionNumber}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('classArm')}</div>
                <div className="font-semibold text-slate-950 mt-0.5">
                  {docPayload.feeRecord.classLevel} ({docPayload.feeRecord.stream})
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('sessionTerm')}</div>
                <div className="font-mono font-semibold text-slate-950 mt-0.5">
                  {docPayload.feeRecord.academicSession} · {docPayload.feeRecord.academicTerm}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('receiptNo')}</div>
                <div className="font-mono font-bold text-slate-950 mt-0.5">
                  {docPayload.feeRecord.receiptNumber || 'PENDING-RECEIPT'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">{t('paymentStatus')}</div>
                <div className="font-bold text-slate-950 mt-0.5">
                  {docPayload.feeRecord.paymentStatus}
                  {docPayload.feeRecord.isVerified ? ' · VERIFIED' : ' · PENDING VERIFICATION'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-lg border border-slate-300 bg-slate-50">
                <div className="text-[11px] text-slate-500">{t('amountBilled')}</div>
                <div className="font-mono font-bold text-base text-slate-950 tabular-nums mt-0.5">
                  ${docPayload.feeRecord.totalSchoolFees.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 rounded-lg border border-emerald-600/40 bg-emerald-50">
                <div className="text-[11px] text-emerald-800">{t('amountPaid')}</div>
                <div className="font-mono font-bold text-base text-emerald-950 tabular-nums mt-0.5">
                  ${docPayload.feeRecord.amountPaid.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5 rounded-lg border border-slate-300 bg-slate-50">
                <div className="text-[11px] text-slate-500">{t('balanceDue')}</div>
                <div className="font-mono font-bold text-base text-slate-950 tabular-nums mt-0.5">
                  ${docPayload.feeRecord.outstandingBalance.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="text-xs border border-slate-200 rounded-lg p-3.5 space-y-1 text-slate-700">
              <div>
                Payment Method:{' '}
                <strong className="text-slate-950">
                  {docPayload.feeRecord.paymentMethod || 'Recorded'}
                </strong>
              </div>
              <div>
                Reference Number:{' '}
                <span className="font-mono text-slate-950">
                  {docPayload.feeRecord.referenceNumber || '—'}
                </span>
              </div>
              <div>
                {t('verifiedBy')}:{' '}
                <span className="font-mono text-slate-950">
                  {docPayload.feeRecord.recordingBursarName ||
                    docPayload.feeRecord.recordingBursarId ||
                    'School Bursary'}
                </span>
              </div>
            </div>
          </>
        )}

        {/* Footer Signature & Verification Stamp */}
        <div className="pt-4 border-t border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[11px] text-slate-600">
          <div>
            <div className="font-semibold text-slate-900">{t('verificationSeal')}</div>
            <div className="font-mono text-slate-800 font-bold">{verificationCode}</div>
          </div>
          <div className="text-left sm:text-right">
            <div>Generated: {new Date().toLocaleDateString()}</div>
            <div className="font-medium text-slate-800">Principal / School Admin Authorization</div>
          </div>
        </div>
      </div>
    </div>
  );
};
