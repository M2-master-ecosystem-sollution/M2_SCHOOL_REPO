/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Annual Subscription Engine (Shared Core + Application Adapters)
 * Command: M2-UAS-FULL-BUILD-INTEGRATION-033
 *
 * One reusable engine for all M2 applications:
 * - Single plan: Annual Subscription (12 calendar months, unlimited organization users)
 * - Manual bank transfer only; activation & renewal by Super Admin approval only
 * - No automatic renewal; no automatic activation on receipt upload
 * - 15 calendar days registration period for new organizations
 * - 15 calendar days post-expiry grace period for existing subscribers
 * - Restricts ONLY organization administrator accounts after grace/registration ends
 * - Ordinary authorized users keep full uninterrupted access
 */

export const SUBSCRIPTION_PLAN_ID = 'M2_ANNUAL_UNLIMITED' as const;
export const SUBSCRIPTION_PLAN_NAME = 'Annual Subscription' as const;
export const SUBSCRIPTION_DURATION_MONTHS = 12;
export const REGISTRATION_PERIOD_DAYS = 15;
export const GRACE_PERIOD_DAYS = 15;

export type M2ApplicationId = 'm2-schools' | 'm2-hotels' | 'm2-ledgerbook';

export type SubscriptionLifecycleStatus =
  | 'registration_period'
  | 'active'
  | 'grace_period'
  | 'restricted';

export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export type SubscriptionNotificationType =
  | 'subscription_activated'
  | 'expiry_approaching'
  | 'subscription_expired'
  | 'grace_period_started'
  | 'grace_period_ending'
  | 'admin_access_restricted'
  | 'payment_request_submitted'
  | 'payment_approved'
  | 'payment_rejected'
  | 'subscription_renewed';

export interface SubscriptionBankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  branchOrSortCode?: string;
  instructions: string;
}

export interface SubscriptionConfig {
  applicationId: M2ApplicationId;
  planId: typeof SUBSCRIPTION_PLAN_ID;
  planName: typeof SUBSCRIPTION_PLAN_NAME;
  durationMonths: number;
  registrationPeriodDays: number;
  gracePeriodDays: number;
  annualPrice: number;
  currency: string;
  bankDetails: SubscriptionBankDetails;
  superAdminContactEmail: string;
  superAdminContactPhone: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface OrganizationSubscriptionRecord {
  id: string;
  applicationId: M2ApplicationId;
  organizationId: string;
  organizationName: string;
  registeredAt: string; // UTC ISO
  registrationPeriodEndsAt: string; // UTC ISO (+15 calendar days)
  status: SubscriptionLifecycleStatus;
  startDate: string | null; // UTC ISO
  expiryDate: string | null; // UTC ISO
  gracePeriodEndsAt: string | null; // UTC ISO (+15 calendar days after expiry)
  isAdminRestricted: boolean;
  lastApprovedRequestId: string | null;
  lastActivatedAt: string | null;
  lastActivatedBy: string | null;
  renewalCount: number;
  updatedAt: string;
}

export interface ReceiptMetadata {
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
}

export interface SubscriptionPaymentRequest {
  id: string;
  applicationId: M2ApplicationId;
  organizationId: string;
  organizationName: string;
  submittedByUserId: string;
  submittedByName: string;
  submittedByEmail?: string;
  amount: number; // Always server-derived from authoritative config
  currency: string; // Always server-derived from authoritative config
  transactionReference: string;
  paymentDate: string; // YYYY-MM-DD UTC date
  note?: string;
  receipt: ReceiptMetadata | null;
  status: PaymentRequestStatus;
  requestType: 'initial_activation' | 'renewal';
  verifiedByUserId?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  resultingStartDate?: string;
  resultingExpiryDate?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionHistoryEntry {
  id: string;
  applicationId: M2ApplicationId;
  organizationId: string;
  organizationName: string;
  eventType:
    | 'organization_registered'
    | 'activated'
    | 'renewed_early'
    | 'renewed_during_grace'
    | 'renewed_after_grace'
    | 'grace_started'
    | 'admin_restricted'
    | 'admin_restored';
  previousStatus?: SubscriptionLifecycleStatus;
  newStatus: SubscriptionLifecycleStatus;
  startDate: string | null;
  expiryDate: string | null;
  amount?: number;
  currency?: string;
  requestId?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  note: string;
  createdAt: string;
}

export interface SubscriptionAuditLog {
  id: string;
  applicationId: M2ApplicationId;
  organizationId?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: 'config' | 'subscription' | 'payment_request' | 'receipt';
  targetId: string;
  details: string;
  severity: 'info' | 'warning' | 'security';
  createdAt: string;
}

export interface SubscriptionNotification {
  id: string;
  applicationId: M2ApplicationId;
  organizationId: string;
  recipientScope: 'org_admin' | 'super_admin' | 'both';
  type: SubscriptionNotificationType;
  title: string;
  message: string;
  dedupeKey: string;
  isReadByAdmin: boolean;
  isReadBySuperAdmin: boolean;
  createdAt: string;
}

export interface ComputedSubscriptionState {
  status: SubscriptionLifecycleStatus;
  isAdminRestricted: boolean;
  daysRemaining: number;
  windowLabel: string;
  effectiveDeadline: string | null;
  expiryApproaching: boolean;
  graceEndingSoon: boolean;
  nextRenewalType: 'initial_activation' | 'early' | 'during_grace' | 'after_grace';
}

export interface SubscriptionApplicationAdapter {
  applicationId: M2ApplicationId;
  displayName: string;
  integrationStatus: 'VERIFIED' | 'IMPLEMENTED_UNVERIFIED' | 'PARTIAL' | 'BLOCKED' | 'NOT_INTEGRATED';
  integrationReason?: string;
  organizationLabel: string;
  adminRoles: readonly string[];
  ordinaryRoles: readonly string[];
  notificationEvents: readonly SubscriptionNotificationType[];
  mapAccessDecision: (role: string, evaluated: ComputedSubscriptionState) => {
    allowed: boolean;
    redirectToRecoveryPortal: boolean;
    reason?: string;
  };
}

export const ALL_SUBSCRIPTION_NOTIFICATION_EVENTS: readonly SubscriptionNotificationType[] = [
  'subscription_activated',
  'expiry_approaching',
  'subscription_expired',
  'grace_period_started',
  'grace_period_ending',
  'admin_access_restricted',
  'payment_request_submitted',
  'payment_approved',
  'payment_rejected',
  'subscription_renewed',
] as const;

function createStandardAdapter(
  applicationId: M2ApplicationId,
  displayName: string,
  organizationLabel: string,
  adminRoles: readonly string[],
  ordinaryRoles: readonly string[],
  integrationStatus: SubscriptionApplicationAdapter['integrationStatus'],
  integrationReason?: string
): SubscriptionApplicationAdapter {
  return {
    applicationId,
    displayName,
    integrationStatus,
    integrationReason,
    organizationLabel,
    adminRoles,
    ordinaryRoles,
    notificationEvents: ALL_SUBSCRIPTION_NOTIFICATION_EVENTS,
    mapAccessDecision(role, evaluated) {
      const isOrgAdmin = adminRoles.includes(role);
      if (isOrgAdmin && evaluated.isAdminRestricted) {
        return {
          allowed: false,
          redirectToRecoveryPortal: true,
          reason:
            evaluated.status === 'restricted'
              ? 'Administrator access paused until the annual subscription is renewed by Super Admin.'
              : undefined,
        };
      }
      return {
        allowed: true,
        redirectToRecoveryPortal: false,
      };
    },
  };
}

export const SUBSCRIPTION_APP_ADAPTERS: Record<M2ApplicationId, SubscriptionApplicationAdapter> = {
  'm2-schools': createStandardAdapter(
    'm2-schools',
    'M2 Schools',
    'School',
    ['school_admin'],
    ['head_teacher', 'teacher', 'bursar', 'registrar', 'clerk', 'school_oos', 'student'],
    'IMPLEMENTED_UNVERIFIED'
  ),
  'm2-hotels': createStandardAdapter(
    'm2-hotels',
    'M2 Hotels',
    'Hotel',
    ['hotel_manager', 'hotel_admin'],
    ['receptionist', 'housekeeping', 'accountant', 'staff'],
    'NOT_INTEGRATED',
    'M2 Hotels source code is not present in this workspace; reusable adapter contract is registered and ready.'
  ),
  'm2-ledgerbook': createStandardAdapter(
    'm2-ledgerbook',
    'M2 LedgerBook',
    'Organization',
    ['team_admin', 'org_admin'],
    ['accountant', 'clerk', 'viewer', 'staff'],
    'NOT_INTEGRATED',
    'M2 LedgerBook source code is not present in this workspace; reusable adapter contract is registered and ready.'
  ),
};

export function getSubscriptionAdapter(applicationId: string): SubscriptionApplicationAdapter | null {
  return (SUBSCRIPTION_APP_ADAPTERS as Record<string, SubscriptionApplicationAdapter>)[applicationId] || null;
}

export function listSubscriptionAdapters(): SubscriptionApplicationAdapter[] {
  return Object.values(SUBSCRIPTION_APP_ADAPTERS);
}

// ============================================================================
// Pure UTC Calendar-Month & Calendar-Day Date Calculations
// ============================================================================

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function toUtcDate(value: Date | string): Date {
  const d = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid UTC timestamp: ${String(value)}`);
  }
  return d;
}

/**
 * Adds exact calendar months in UTC, clamping end-of-month dates cleanly
 * (e.g., 2024-02-29 + 12 months => 2025-02-28).
 */
export function addCalendarMonthsUtc(baseInput: Date | string, months: number): Date {
  const base = toUtcDate(baseInput);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();
  const day = base.getUTCDate();
  const targetMonthIndex = month + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDayInTarget = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInTarget);
  return new Date(
    Date.UTC(
      targetYear,
      normalizedMonth,
      clampedDay,
      base.getUTCHours(),
      base.getUTCMinutes(),
      base.getUTCSeconds(),
      base.getUTCMilliseconds()
    )
  );
}

export function addCalendarDaysUtc(baseInput: Date | string, days: number): Date {
  const base = toUtcDate(baseInput);
  return new Date(base.getTime() + days * MS_PER_DAY);
}

/**
 * Computes remaining whole calendar days until deadline (ceil when in future, 0 when past).
 */
export function computeDaysRemainingUtc(deadlineInput: Date | string | null, nowInput: Date | string = new Date()): number {
  if (!deadlineInput) return 0;
  const deadline = toUtcDate(deadlineInput).getTime();
  const now = toUtcDate(nowInput).getTime();
  const diff = deadline - now;
  if (diff <= 0) return 0;
  return Math.ceil(diff / MS_PER_DAY);
}

/**
 * Evaluates an organization's subscription status purely from UTC timestamps.
 */
export function evaluateSubscriptionState(
  record: Pick<
    OrganizationSubscriptionRecord,
    'registeredAt' | 'registrationPeriodEndsAt' | 'startDate' | 'expiryDate' | 'gracePeriodEndsAt'
  >,
  nowInput: Date | string = new Date()
): ComputedSubscriptionState {
  const now = toUtcDate(nowInput);
  const nowMs = now.getTime();

  // Case A: Organization has never had an activated annual subscription
  if (!record.expiryDate || !record.startDate) {
    const regEnd = record.registrationPeriodEndsAt
      ? toUtcDate(record.registrationPeriodEndsAt)
      : addCalendarDaysUtc(record.registeredAt, REGISTRATION_PERIOD_DAYS);
    const daysLeft = computeDaysRemainingUtc(regEnd, now);
    if (nowMs <= regEnd.getTime()) {
      return {
        status: 'registration_period',
        isAdminRestricted: false,
        daysRemaining: daysLeft,
        windowLabel: `${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining in registration period`,
        effectiveDeadline: regEnd.toISOString(),
        expiryApproaching: daysLeft <= 5,
        graceEndingSoon: false,
        nextRenewalType: 'initial_activation',
      };
    }
    return {
      status: 'restricted',
      isAdminRestricted: true,
      daysRemaining: 0,
      windowLabel: 'Registration period ended — administrator access restricted',
      effectiveDeadline: regEnd.toISOString(),
      expiryApproaching: false,
      graceEndingSoon: false,
      nextRenewalType: 'initial_activation',
    };
  }

  // Case B: Organization has an annual subscription record
  const expiry = toUtcDate(record.expiryDate);
  const graceEnd = record.gracePeriodEndsAt
    ? toUtcDate(record.gracePeriodEndsAt)
    : addCalendarDaysUtc(expiry, GRACE_PERIOD_DAYS);

  if (nowMs <= expiry.getTime()) {
    const daysLeft = computeDaysRemainingUtc(expiry, now);
    return {
      status: 'active',
      isAdminRestricted: false,
      daysRemaining: daysLeft,
      windowLabel: `${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`,
      effectiveDeadline: expiry.toISOString(),
      expiryApproaching: daysLeft <= 30,
      graceEndingSoon: false,
      nextRenewalType: 'early',
    };
  }

  if (nowMs <= graceEnd.getTime()) {
    const daysLeft = computeDaysRemainingUtc(graceEnd, now);
    return {
      status: 'grace_period',
      isAdminRestricted: false,
      daysRemaining: daysLeft,
      windowLabel: `${daysLeft} grace day${daysLeft === 1 ? '' : 's'} remaining`,
      effectiveDeadline: graceEnd.toISOString(),
      expiryApproaching: false,
      graceEndingSoon: daysLeft <= 5,
      nextRenewalType: 'during_grace',
    };
  }

  return {
    status: 'restricted',
    isAdminRestricted: true,
    daysRemaining: 0,
    windowLabel: 'Subscription & grace period expired — administrator access restricted',
    effectiveDeadline: graceEnd.toISOString(),
    expiryApproaching: false,
    graceEndingSoon: false,
    nextRenewalType: 'after_grace',
  };
}

/**
 * Authoritative renewal & activation date calculator.
 * - Initial activation (never activated): starts at activationTime, expires +12 calendar months.
 * - Early renewal (before expiry): keeps startDate, extends expiryDate by +12 calendar months from existing expiryDate.
 * - Grace-period renewal (during 15-day grace): extends expiryDate by +12 calendar months from previous expiryDate.
 * - Post-grace renewal (after grace ended): starts a brand-new 12-month subscription from activationTime.
 */
export function calculateRenewalWindow(
  record: Pick<
    OrganizationSubscriptionRecord,
    'registeredAt' | 'registrationPeriodEndsAt' | 'startDate' | 'expiryDate' | 'gracePeriodEndsAt'
  >,
  activationInput: Date | string = new Date(),
  durationMonths: number = SUBSCRIPTION_DURATION_MONTHS,
  graceDays: number = GRACE_PERIOD_DAYS
): {
  startDate: string;
  expiryDate: string;
  gracePeriodEndsAt: string;
  historyEventType: 'activated' | 'renewed_early' | 'renewed_during_grace' | 'renewed_after_grace';
} {
  const activation = toUtcDate(activationInput);
  const evaluated = evaluateSubscriptionState(record, activation);

  if (!record.expiryDate || !record.startDate || evaluated.nextRenewalType === 'initial_activation') {
    const newExpiry = addCalendarMonthsUtc(activation, durationMonths);
    const newGraceEnd = addCalendarDaysUtc(newExpiry, graceDays);
    return {
      startDate: activation.toISOString(),
      expiryDate: newExpiry.toISOString(),
      gracePeriodEndsAt: newGraceEnd.toISOString(),
      historyEventType: 'activated',
    };
  }

  if (evaluated.nextRenewalType === 'early') {
    const extendedExpiry = addCalendarMonthsUtc(record.expiryDate, durationMonths);
    const newGraceEnd = addCalendarDaysUtc(extendedExpiry, graceDays);
    return {
      startDate: toUtcDate(record.startDate).toISOString(),
      expiryDate: extendedExpiry.toISOString(),
      gracePeriodEndsAt: newGraceEnd.toISOString(),
      historyEventType: 'renewed_early',
    };
  }

  if (evaluated.nextRenewalType === 'during_grace') {
    const extendedExpiry = addCalendarMonthsUtc(record.expiryDate, durationMonths);
    const newGraceEnd = addCalendarDaysUtc(extendedExpiry, graceDays);
    return {
      startDate: toUtcDate(record.startDate).toISOString(),
      expiryDate: extendedExpiry.toISOString(),
      gracePeriodEndsAt: newGraceEnd.toISOString(),
      historyEventType: 'renewed_during_grace',
    };
  }

  // Post-grace renewal starts fresh from activation date
  const freshExpiry = addCalendarMonthsUtc(activation, durationMonths);
  const freshGraceEnd = addCalendarDaysUtc(freshExpiry, graceDays);
  return {
    startDate: activation.toISOString(),
    expiryDate: freshExpiry.toISOString(),
    gracePeriodEndsAt: freshGraceEnd.toISOString(),
    historyEventType: 'renewed_after_grace',
  };
}

export function formatSubscriptionStatusLabel(status: SubscriptionLifecycleStatus): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'registration_period':
      return 'Registration Period';
    case 'grace_period':
      return 'Grace Period';
    case 'restricted':
      return 'Expired / Restricted';
    default:
      return status;
  }
}

export function formatCurrencyAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'NGN',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || 'NGN'} ${Number(amount || 0).toLocaleString()}`;
  }
}
