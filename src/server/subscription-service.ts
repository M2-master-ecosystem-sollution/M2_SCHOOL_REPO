/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Annual Subscription Service (Persistent Server Store)
 * Command: M2-UAS-FULL-BUILD-INTEGRATION-033
 *
 * Guarantees:
 * - Atomic file-backed persistence under /data/universal-subscriptions.json
 * - Secure receipt storage strictly inside /data/subscription-receipts/ with MIME + magic-byte validation
 * - Protected bank details (never returned in compact status summary)
 * - Server-derived pricing & currency (ignores client-supplied price/currency/status/orgId)
 * - Duplicate payment approval prevention & duplicate transaction reference rejection
 * - Idempotent activation and renewal using exact UTC calendar-month/day rules
 * - Immutable subscription history, audit trail, and lifecycle notifications
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  M2ApplicationId,
  OrganizationSubscriptionRecord,
  ReceiptMetadata,
  REGISTRATION_PERIOD_DAYS,
  GRACE_PERIOD_DAYS,
  SUBSCRIPTION_DURATION_MONTHS,
  SUBSCRIPTION_PLAN_ID,
  SUBSCRIPTION_PLAN_NAME,
  SubscriptionAuditLog,
  SubscriptionBankDetails,
  SubscriptionConfig,
  SubscriptionHistoryEntry,
  SubscriptionNotification,
  SubscriptionNotificationType,
  SubscriptionPaymentRequest,
  addCalendarDaysUtc,
  calculateRenewalWindow,
  evaluateSubscriptionState,
  listSubscriptionAdapters,
  formatCurrencyAmount,
} from '../core/subscription-engine.ts';

interface SubscriptionStoreState {
  configs: Record<string, SubscriptionConfig>;
  subscriptions: Record<string, OrganizationSubscriptionRecord>; // key: `${appId}::${orgId}`
  paymentRequests: SubscriptionPaymentRequest[];
  history: SubscriptionHistoryEntry[];
  auditLogs: SubscriptionAuditLog[];
  notifications: SubscriptionNotification[];
  appliedIdempotencyKeys: string[];
}

export interface ActorContext {
  id: string;
  fullName: string;
  role: string;
  email?: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'universal-subscriptions.json');
const RECEIPTS_DIR = path.resolve(DATA_DIR, 'subscription-receipts');

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_RECEIPT_MIME = new Map<string, string>([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['application/pdf', '.pdf'],
]);

function makeKey(applicationId: string, organizationId: string): string {
  return `${applicationId}::${organizationId}`;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function defaultConfigFor(applicationId: M2ApplicationId): SubscriptionConfig {
  const now = new Date().toISOString();
  return {
    applicationId,
    planId: SUBSCRIPTION_PLAN_ID,
    planName: SUBSCRIPTION_PLAN_NAME,
    durationMonths: SUBSCRIPTION_DURATION_MONTHS,
    registrationPeriodDays: REGISTRATION_PERIOD_DAYS,
    gracePeriodDays: GRACE_PERIOD_DAYS,
    annualPrice: 250000,
    currency: 'NGN',
    bankDetails: {
      bankName: '',
      accountName: '',
      accountNumber: '',
      branchOrSortCode: '',
      instructions:
        'Transfer the exact annual fee and enter your bank transaction reference along with the receipt image or PDF. Activation occurs only after Super Admin verification.',
    },
    superAdminContactEmail: process.env.SUPER_ADMIN_CONTACT_EMAIL || '',
    superAdminContactPhone: process.env.SUPER_ADMIN_CONTACT_PHONE || '',
    updatedAt: now,
  };
}

export class UniversalSubscriptionService {
  private static instance: UniversalSubscriptionService | null = null;
  private state: SubscriptionStoreState;
  private storageDisabled = false;
  private approvalLocks = new Set<string>();

  private constructor() {
    this.state = {
      configs: {},
      subscriptions: {},
      paymentRequests: [],
      history: [],
      auditLogs: [],
      notifications: [],
      appliedIdempotencyKeys: [],
    };
    this.load();
    for (const adapter of listSubscriptionAdapters()) {
      if (!this.state.configs[adapter.applicationId]) {
        this.state.configs[adapter.applicationId] = defaultConfigFor(adapter.applicationId);
      }
    }
  }

  public static getInstance(): UniversalSubscriptionService {
    if (!UniversalSubscriptionService.instance) {
      UniversalSubscriptionService.instance = new UniversalSubscriptionService();
    }
    return UniversalSubscriptionService.instance;
  }

  /** Helper for isolated automated unit tests (in-memory only, never writes to disk). */
  public static createInMemoryForTest(): UniversalSubscriptionService {
    const svc = Object.create(UniversalSubscriptionService.prototype) as UniversalSubscriptionService;
    svc.storageDisabled = true;
    svc.approvalLocks = new Set<string>();
    svc.state = {
      configs: {},
      subscriptions: {},
      paymentRequests: [],
      history: [],
      auditLogs: [],
      notifications: [],
      appliedIdempotencyKeys: [],
    };
    for (const adapter of listSubscriptionAdapters()) {
      svc.state.configs[adapter.applicationId] = defaultConfigFor(adapter.applicationId);
    }
    return svc;
  }

  private ensureDirs(): void {
    if (this.storageDisabled) return;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(RECEIPTS_DIR)) fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
  }

  private load(): void {
    try {
      if (!fs.existsSync(STORE_PATH)) return;
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SubscriptionStoreState>;
      this.state = {
        configs: parsed.configs || {},
        subscriptions: parsed.subscriptions || {},
        paymentRequests: Array.isArray(parsed.paymentRequests) ? parsed.paymentRequests : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        appliedIdempotencyKeys: Array.isArray(parsed.appliedIdempotencyKeys)
          ? parsed.appliedIdempotencyKeys
          : [],
      };
    } catch (err) {
      console.error('[UniversalSubscriptionService] Failed to load state:', err);
    }
  }

  public save(): void {
    if (this.storageDisabled) return;
    try {
      this.ensureDirs();
      const tmp = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmp, STORE_PATH);
    } catch (err) {
      console.error('[UniversalSubscriptionService] Failed to save state:', err);
    }
  }

  private addAudit(entry: Omit<SubscriptionAuditLog, 'id' | 'createdAt'>): void {
    this.state.auditLogs.unshift({
      ...entry,
      id: uid('SUB-AUD'),
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 1000) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 1000);
    }
  }

  private addHistory(entry: Omit<SubscriptionHistoryEntry, 'id' | 'createdAt'>): void {
    this.state.history.unshift({
      ...entry,
      id: uid('SUB-HIS'),
      createdAt: new Date().toISOString(),
    });
    if (this.state.history.length > 2000) {
      this.state.history = this.state.history.slice(0, 2000);
    }
  }

  private emitNotification(params: {
    applicationId: M2ApplicationId;
    organizationId: string;
    recipientScope: 'org_admin' | 'super_admin' | 'both';
    type: SubscriptionNotificationType;
    title: string;
    message: string;
    dedupeKey: string;
  }): boolean {
    if (this.state.notifications.some((n) => n.dedupeKey === params.dedupeKey)) {
      return false;
    }
    this.state.notifications.unshift({
      id: uid('SUB-NTF'),
      applicationId: params.applicationId,
      organizationId: params.organizationId,
      recipientScope: params.recipientScope,
      type: params.type,
      title: params.title,
      message: params.message,
      dedupeKey: params.dedupeKey,
      isReadByAdmin: false,
      isReadBySuperAdmin: false,
      createdAt: new Date().toISOString(),
    });
    if (this.state.notifications.length > 2000) {
      this.state.notifications = this.state.notifications.slice(0, 2000);
    }
    return true;
  }

  public getConfig(applicationId: M2ApplicationId = 'm2-schools'): SubscriptionConfig {
    if (!this.state.configs[applicationId]) {
      this.state.configs[applicationId] = defaultConfigFor(applicationId);
    }
    return this.state.configs[applicationId];
  }

  public updateConfig(
    applicationId: M2ApplicationId,
    patch: {
      annualPrice?: number;
      currency?: string;
      bankDetails?: Partial<SubscriptionBankDetails>;
      superAdminContactEmail?: string;
      superAdminContactPhone?: string;
    },
    actor: ActorContext
  ): SubscriptionConfig {
    if (actor.role !== 'super_admin') {
      throw new Error('FORBIDDEN: Only Super Admin can configure subscription pricing and bank details.');
    }
    const current = this.getConfig(applicationId);
    const nextPrice =
      patch.annualPrice !== undefined ? Number(patch.annualPrice) : current.annualPrice;
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      throw new Error('Annual price must be a positive number.');
    }
    const nextCurrency = String(patch.currency || current.currency)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 6);
    if (!nextCurrency || nextCurrency.length < 3) {
      throw new Error('Please provide a valid 3-letter currency code (e.g., NGN, USD, GBP).');
    }

    const updated: SubscriptionConfig = {
      ...current,
      planId: SUBSCRIPTION_PLAN_ID,
      planName: SUBSCRIPTION_PLAN_NAME,
      durationMonths: SUBSCRIPTION_DURATION_MONTHS,
      registrationPeriodDays: REGISTRATION_PERIOD_DAYS,
      gracePeriodDays: GRACE_PERIOD_DAYS,
      annualPrice: Math.round(nextPrice * 100) / 100,
      currency: nextCurrency,
      bankDetails: {
        bankName: String(patch.bankDetails?.bankName ?? current.bankDetails.bankName).trim().slice(0, 120),
        accountName: String(patch.bankDetails?.accountName ?? current.bankDetails.accountName).trim().slice(0, 120),
        accountNumber: String(patch.bankDetails?.accountNumber ?? current.bankDetails.accountNumber).trim().slice(0, 60),
        branchOrSortCode: String(
          patch.bankDetails?.branchOrSortCode ?? current.bankDetails.branchOrSortCode ?? ''
        )
          .trim()
          .slice(0, 60),
        instructions: String(patch.bankDetails?.instructions ?? current.bankDetails.instructions).trim().slice(0, 600),
      },
      superAdminContactEmail: String(
        patch.superAdminContactEmail ?? current.superAdminContactEmail
      )
        .trim()
        .slice(0, 140),
      superAdminContactPhone: String(
        patch.superAdminContactPhone ?? current.superAdminContactPhone
      )
        .trim()
        .slice(0, 40),
      updatedAt: new Date().toISOString(),
      updatedBy: actor.fullName,
    };

    this.state.configs[applicationId] = updated;
    this.addAudit({
      applicationId,
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SUBSCRIPTION_CONFIG_UPDATED',
      targetType: 'config',
      targetId: applicationId,
      details: `Updated annual plan to ${updated.currency} ${updated.annualPrice} and bank details (${updated.bankDetails.bankName || 'unset'}).`,
      severity: 'info',
    });
    this.save();
    return updated;
  }

  public ensureOrganizationSubscription(
    applicationId: M2ApplicationId,
    organizationId: string,
    organizationName: string,
    registeredAtInput?: string | Date
  ): OrganizationSubscriptionRecord {
    const key = makeKey(applicationId, organizationId);
    const existing = this.state.subscriptions[key];
    if (existing) {
      if (organizationName && existing.organizationName !== organizationName) {
        existing.organizationName = organizationName;
      }
      return existing;
    }

    const registeredAtDate = registeredAtInput ? new Date(registeredAtInput) : new Date();
    const safeRegAt = Number.isNaN(registeredAtDate.getTime()) ? new Date() : registeredAtDate;
    const regEndsAt = addCalendarDaysUtc(safeRegAt, REGISTRATION_PERIOD_DAYS);
    const created: OrganizationSubscriptionRecord = {
      id: uid('SUB'),
      applicationId,
      organizationId,
      organizationName: organizationName || organizationId,
      registeredAt: safeRegAt.toISOString(),
      registrationPeriodEndsAt: regEndsAt.toISOString(),
      status: 'registration_period',
      startDate: null,
      expiryDate: null,
      gracePeriodEndsAt: null,
      isAdminRestricted: false,
      lastApprovedRequestId: null,
      lastActivatedAt: null,
      lastActivatedBy: null,
      renewalCount: 0,
      updatedAt: new Date().toISOString(),
    };
    this.state.subscriptions[key] = created;
    this.addHistory({
      applicationId,
      organizationId,
      organizationName: created.organizationName,
      eventType: 'organization_registered',
      newStatus: 'registration_period',
      startDate: null,
      expiryDate: null,
      actorId: 'system',
      actorName: 'Subscription Engine',
      actorRole: 'system',
      note: `Organization registered with ${REGISTRATION_PERIOD_DAYS}-day registration period.`,
    });
    this.save();
    return created;
  }

  /**
   * Synchronizes evaluated UTC state and emits lifecycle notifications exactly once per window.
   */
  public evaluateAndSyncOrganization(
    applicationId: M2ApplicationId,
    organizationId: string,
    organizationName: string,
    nowInput: Date | string = new Date(),
    registeredAtInput?: string | Date
  ) {
    const record = this.ensureOrganizationSubscription(
      applicationId,
      organizationId,
      organizationName,
      registeredAtInput
    );
    const prevStatus = record.status;
    const evaluated = evaluateSubscriptionState(record, nowInput);
    let dirty = false;

    if (record.status !== evaluated.status || record.isAdminRestricted !== evaluated.isAdminRestricted) {
      record.status = evaluated.status;
      record.isAdminRestricted = evaluated.isAdminRestricted;
      record.updatedAt = new Date().toISOString();
      dirty = true;

      if (evaluated.status === 'grace_period' && prevStatus !== 'grace_period') {
        this.addHistory({
          applicationId,
          organizationId,
          organizationName: record.organizationName,
          eventType: 'grace_started',
          previousStatus: prevStatus,
          newStatus: 'grace_period',
          startDate: record.startDate,
          expiryDate: record.expiryDate,
          actorId: 'system',
          actorName: 'Subscription Engine',
          actorRole: 'system',
          note: `Subscription expired. ${GRACE_PERIOD_DAYS}-day grace period started.`,
        });
      }

      if (evaluated.status === 'restricted' && prevStatus !== 'restricted') {
        this.addHistory({
          applicationId,
          organizationId,
          organizationName: record.organizationName,
          eventType: 'admin_restricted',
          previousStatus: prevStatus,
          newStatus: 'restricted',
          startDate: record.startDate,
          expiryDate: record.expiryDate,
          actorId: 'system',
          actorName: 'Subscription Engine',
          actorRole: 'system',
          note: 'Administrator access restricted after period ended. Ordinary users remain unaffected.',
        });
      }
    }

    const cycleTag = record.expiryDate || record.registrationPeriodEndsAt;
    if (evaluated.expiryApproaching && evaluated.status === 'active') {
      dirty =
        this.emitNotification({
          applicationId,
          organizationId,
          recipientScope: 'org_admin',
          type: 'expiry_approaching',
          title: 'Annual Subscription Expiring Soon',
          message: `Your annual subscription for ${record.organizationName} expires in ${evaluated.daysRemaining} day(s). Submit renewal early to extend from your existing expiry date.`,
          dedupeKey: `exp-soon:${applicationId}:${organizationId}:${cycleTag}`,
        }) || dirty;
    }

    if (evaluated.status === 'grace_period') {
      dirty =
        this.emitNotification({
          applicationId,
          organizationId,
          recipientScope: 'org_admin',
          type: 'subscription_expired',
          title: 'Subscription Expired',
          message: `Your annual subscription for ${record.organizationName} has expired. You are now in the ${GRACE_PERIOD_DAYS}-day grace period.`,
          dedupeKey: `expired:${applicationId}:${organizationId}:${cycleTag}`,
        }) || dirty;
      dirty =
        this.emitNotification({
          applicationId,
          organizationId,
          recipientScope: 'org_admin',
          type: 'grace_period_started',
          title: 'Grace Period Started',
          message: `${record.organizationName} has ${evaluated.daysRemaining} grace day(s) remaining before administrator access is paused.`,
          dedupeKey: `grace-start:${applicationId}:${organizationId}:${cycleTag}`,
        }) || dirty;
      if (evaluated.graceEndingSoon) {
        dirty =
          this.emitNotification({
            applicationId,
            organizationId,
            recipientScope: 'org_admin',
            type: 'grace_period_ending',
            title: 'Grace Period Ending Soon',
            message: `Only ${evaluated.daysRemaining} day(s) left in grace period for ${record.organizationName}. Submit payment proof now to avoid administrator restriction.`,
            dedupeKey: `grace-end:${applicationId}:${organizationId}:${cycleTag}`,
          }) || dirty;
      }
    }

    if (evaluated.status === 'restricted') {
      dirty =
        this.emitNotification({
          applicationId,
          organizationId,
          recipientScope: 'both',
          type: 'admin_access_restricted',
          title: 'Administrator Access Restricted',
          message: `Administrator access for ${record.organizationName} is paused pending annual subscription renewal. Ordinary users keep full access.`,
          dedupeKey: `restricted:${applicationId}:${organizationId}:${cycleTag}`,
        }) || dirty;
    }

    if (dirty) this.save();
    return { record, evaluated };
  }

  public getCompactStatus(
    applicationId: M2ApplicationId,
    organizationId: string,
    organizationName: string,
    nowInput: Date | string = new Date(),
    registeredAtInput?: string | Date
  ) {
    const config = this.getConfig(applicationId);
    const { record, evaluated } = this.evaluateAndSyncOrganization(
      applicationId,
      organizationId,
      organizationName,
      nowInput,
      registeredAtInput
    );
    const pendingCount = this.state.paymentRequests.filter(
      (r) =>
        r.applicationId === applicationId &&
        r.organizationId === organizationId &&
        r.status === 'pending'
    ).length;
    const notifications = this.state.notifications
      .filter(
        (n) =>
          n.applicationId === applicationId &&
          n.organizationId === organizationId &&
          (n.recipientScope === 'org_admin' || n.recipientScope === 'both')
      )
      .slice(0, 15);

    // Intentionally excludes bankDetails — revealed ONLY on the Payment / Recovery Portal endpoint
    return {
      applicationId,
      organizationId,
      organizationName: record.organizationName,
      planName: config.planName,
      durationMonths: config.durationMonths,
      status: evaluated.status,
      isAdminRestricted: evaluated.isAdminRestricted,
      registeredAt: record.registeredAt,
      registrationPeriodEndsAt: record.registrationPeriodEndsAt,
      startDate: record.startDate,
      expiryDate: record.expiryDate,
      gracePeriodEndsAt: record.gracePeriodEndsAt,
      daysRemaining: evaluated.daysRemaining,
      windowLabel: evaluated.windowLabel,
      pendingRequestsCount: pendingCount,
      superAdminContactEmail: config.superAdminContactEmail,
      superAdminContactPhone: config.superAdminContactPhone,
      notifications,
    };
  }

  public getPaymentDetailsForOrg(
    applicationId: M2ApplicationId,
    organizationId: string,
    organizationName: string,
    nowInput: Date | string = new Date()
  ) {
    const config = this.getConfig(applicationId);
    const { record, evaluated } = this.evaluateAndSyncOrganization(
      applicationId,
      organizationId,
      organizationName,
      nowInput
    );
    const requests = this.state.paymentRequests
      .filter((r) => r.applicationId === applicationId && r.organizationId === organizationId)
      .map((r) => ({
        ...r,
        receipt: r.receipt
          ? {
              originalFilename: r.receipt.originalFilename,
              mimeType: r.receipt.mimeType,
              sizeBytes: r.receipt.sizeBytes,
              uploadedAt: r.receipt.uploadedAt,
            }
          : null,
      }));
    const history = this.state.history
      .filter((h) => h.applicationId === applicationId && h.organizationId === organizationId)
      .slice(0, 30);

    return {
      applicationId,
      organizationId,
      organizationName: record.organizationName,
      planName: config.planName,
      durationMonths: config.durationMonths,
      annualPrice: config.annualPrice,
      currency: config.currency,
      bankDetails: config.bankDetails,
      superAdminContactEmail: config.superAdminContactEmail,
      superAdminContactPhone: config.superAdminContactPhone,
      status: evaluated.status,
      isAdminRestricted: evaluated.isAdminRestricted,
      startDate: record.startDate,
      expiryDate: record.expiryDate,
      registrationPeriodEndsAt: record.registrationPeriodEndsAt,
      gracePeriodEndsAt: record.gracePeriodEndsAt,
      daysRemaining: evaluated.daysRemaining,
      windowLabel: evaluated.windowLabel,
      requests,
      history,
    };
  }

  private storeReceiptSecurely(params: {
    base64Data: string;
    mimeType: string;
    originalFilename: string;
  }): ReceiptMetadata {
    const normalizedMime = String(params.mimeType || '').trim().toLowerCase();
    const ext = ALLOWED_RECEIPT_MIME.get(normalizedMime);
    if (!ext) {
      throw new Error('Invalid receipt format. Only PNG, JPG, WEBP, and PDF files are allowed.');
    }

    const cleanedBase64 = String(params.base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleanedBase64) {
      throw new Error('Receipt file content is empty.');
    }

    const buffer = Buffer.from(cleanedBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_RECEIPT_BYTES) {
      throw new Error('Receipt file size must be between 1 byte and 5 MB.');
    }
    if (!verifyMagicBytes(buffer, normalizedMime)) {
      throw new Error('Receipt file contents do not match the declared file type.');
    }

    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const storageKey = `rcpt-${Date.now()}-${crypto.randomUUID()}${ext}`;
    const safeFilename = path
      .basename(String(params.originalFilename || `receipt${ext}`))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 80);

    if (!this.storageDisabled) {
      this.ensureDirs();
      const targetPath = path.resolve(RECEIPTS_DIR, storageKey);
      if (!targetPath.startsWith(RECEIPTS_DIR + path.sep)) {
        throw new Error('Invalid receipt storage path.');
      }
      fs.writeFileSync(targetPath, buffer);
    }

    return {
      storageKey,
      originalFilename: safeFilename || `receipt${ext}`,
      mimeType: normalizedMime,
      sizeBytes: buffer.length,
      sha256,
      uploadedAt: new Date().toISOString(),
    };
  }

  public readReceiptFile(
    requestId: string,
    actor: ActorContext,
    actorOrganizationIds: string[]
  ): { buffer: Buffer; mimeType: string; filename: string } {
    const reqRecord = this.state.paymentRequests.find((r) => r.id === requestId);
    if (!reqRecord || !reqRecord.receipt) {
      throw new Error('NOT_FOUND: Receipt not found.');
    }
    if (actor.role !== 'super_admin' && !actorOrganizationIds.includes(reqRecord.organizationId)) {
      throw new Error('FORBIDDEN: Cross-tenant receipt access denied.');
    }
    const resolved = path.resolve(RECEIPTS_DIR, reqRecord.receipt.storageKey);
    if (!resolved.startsWith(RECEIPTS_DIR + path.sep) || !fs.existsSync(resolved)) {
      throw new Error('NOT_FOUND: Receipt file unavailable on disk.');
    }
    return {
      buffer: fs.readFileSync(resolved),
      mimeType: reqRecord.receipt.mimeType,
      filename: reqRecord.receipt.originalFilename,
    };
  }

  public submitPaymentRequest(params: {
    applicationId: M2ApplicationId;
    organizationId: string;
    organizationName: string;
    actor: ActorContext;
    transactionReference: string;
    paymentDate: string;
    note?: string;
    receipt?: { base64Data: string; mimeType: string; originalFilename: string } | null;
    idempotencyKey?: string;
  }): SubscriptionPaymentRequest {
    const ref = String(params.transactionReference || '').trim().slice(0, 120);
    if (ref.length < 3) {
      throw new Error('Please enter a valid bank transaction reference (minimum 3 characters).');
    }

    const payDate = String(params.paymentDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate)) {
      throw new Error('Please select a valid payment date (YYYY-MM-DD).');
    }

    const duplicate = this.state.paymentRequests.find(
      (r) =>
        r.applicationId === params.applicationId &&
        r.organizationId === params.organizationId &&
        r.transactionReference.toLowerCase() === ref.toLowerCase() &&
        r.status !== 'rejected'
    );
    if (duplicate) {
      throw new Error(
        `DUPLICATE: Transaction reference '${ref}' has already been submitted (${duplicate.status}).`
      );
    }

    if (params.idempotencyKey) {
      const existingByKey = this.state.paymentRequests.find(
        (r) =>
          r.applicationId === params.applicationId &&
          r.organizationId === params.organizationId &&
          r.idempotencyKey === params.idempotencyKey
      );
      if (existingByKey) return existingByKey;
    }

    // Always derive authoritative price & currency from server config (NEVER trust client)
    const config = this.getConfig(params.applicationId);
    const { record } = this.evaluateAndSyncOrganization(
      params.applicationId,
      params.organizationId,
      params.organizationName
    );
    const receiptMeta = params.receipt ? this.storeReceiptSecurely(params.receipt) : null;
    const now = new Date().toISOString();

    const created: SubscriptionPaymentRequest = {
      id: uid('SUB-PAY'),
      applicationId: params.applicationId,
      organizationId: params.organizationId,
      organizationName: record.organizationName,
      submittedByUserId: params.actor.id,
      submittedByName: params.actor.fullName,
      submittedByEmail: params.actor.email,
      amount: config.annualPrice,
      currency: config.currency,
      transactionReference: ref,
      paymentDate: payDate,
      note: params.note ? String(params.note).trim().slice(0, 500) : undefined,
      receipt: receiptMeta,
      status: 'pending',
      requestType: record.expiryDate ? 'renewal' : 'initial_activation',
      idempotencyKey: params.idempotencyKey ? String(params.idempotencyKey).slice(0, 120) : undefined,
      createdAt: now,
      updatedAt: now,
    };

    this.state.paymentRequests.unshift(created);
    this.emitNotification({
      applicationId: params.applicationId,
      organizationId: params.organizationId,
      recipientScope: 'both',
      type: 'payment_request_submitted',
      title: 'Payment Request Submitted',
      message: `${record.organizationName} submitted manual bank payment proof (${ref}) for ${formatCurrencyAmount(created.amount, created.currency)}. Pending Super Admin verification.`,
      dedupeKey: `pay-submit:${created.id}`,
    });
    this.addAudit({
      applicationId: params.applicationId,
      organizationId: params.organizationId,
      actorId: params.actor.id,
      actorName: params.actor.fullName,
      actorRole: params.actor.role,
      action: 'PAYMENT_REQUEST_SUBMITTED',
      targetType: 'payment_request',
      targetId: created.id,
      details: `Submitted ${created.requestType} request ref=${ref}, server amount=${created.currency} ${created.amount}.`,
      severity: 'info',
    });
    this.save();
    return created;
  }

  public approvePaymentRequest(
    requestId: string,
    actor: ActorContext,
    nowInput: Date | string = new Date()
  ): { request: SubscriptionPaymentRequest; subscription: OrganizationSubscriptionRecord } {
    if (actor.role !== 'super_admin') {
      throw new Error('FORBIDDEN: Only Super Admin can approve payment requests.');
    }

    if (this.approvalLocks.has(requestId)) {
      throw new Error('DUPLICATE: Payment approval is already in progress.');
    }
    this.approvalLocks.add(requestId);
    try {
      const reqRecord = this.state.paymentRequests.find((r) => r.id === requestId);
      if (!reqRecord) {
        throw new Error('NOT_FOUND: Payment request not found.');
      }
      if (reqRecord.status === 'approved') {
        throw new Error('DUPLICATE: This payment request has already been approved.');
      }
      if (reqRecord.status === 'rejected') {
        throw new Error('CONFLICT: Cannot approve a rejected payment request.');
      }

      const sub = this.ensureOrganizationSubscription(
        reqRecord.applicationId,
        reqRecord.organizationId,
        reqRecord.organizationName
      );
      if (sub.lastApprovedRequestId === reqRecord.id) {
        throw new Error('DUPLICATE: Subscription already updated from this payment request.');
      }

      const config = this.getConfig(reqRecord.applicationId);
      const activation = nowInput instanceof Date ? nowInput : new Date(nowInput);
      const prevStatus = sub.status;
      const wasRestricted = sub.isAdminRestricted;
      const nextWindow = calculateRenewalWindow(
        sub,
        activation,
        config.durationMonths,
        config.gracePeriodDays
      );

      sub.startDate = nextWindow.startDate;
      sub.expiryDate = nextWindow.expiryDate;
      sub.gracePeriodEndsAt = nextWindow.gracePeriodEndsAt;
      sub.status = 'active';
      sub.isAdminRestricted = false;
      sub.lastApprovedRequestId = reqRecord.id;
      sub.lastActivatedAt = activation.toISOString();
      sub.lastActivatedBy = actor.fullName;
      if (nextWindow.historyEventType !== 'activated') {
        sub.renewalCount += 1;
      }
      sub.updatedAt = activation.toISOString();

      reqRecord.status = 'approved';
      reqRecord.verifiedByUserId = actor.id;
      reqRecord.verifiedByName = actor.fullName;
      reqRecord.verifiedAt = activation.toISOString();
      reqRecord.reviewedByUserId = actor.id;
      reqRecord.reviewedByName = actor.fullName;
      reqRecord.reviewedAt = activation.toISOString();
      reqRecord.resultingStartDate = nextWindow.startDate;
      reqRecord.resultingExpiryDate = nextWindow.expiryDate;
      reqRecord.updatedAt = activation.toISOString();

      this.addHistory({
        applicationId: reqRecord.applicationId,
        organizationId: reqRecord.organizationId,
        organizationName: reqRecord.organizationName,
        eventType: nextWindow.historyEventType,
        previousStatus: prevStatus,
        newStatus: 'active',
        startDate: nextWindow.startDate,
        expiryDate: nextWindow.expiryDate,
        amount: reqRecord.amount,
        currency: reqRecord.currency,
        requestId: reqRecord.id,
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        note: `Approved payment ref ${reqRecord.transactionReference} (${nextWindow.historyEventType.replace(/_/g, ' ')}).`,
      });

      if (wasRestricted) {
        this.addHistory({
          applicationId: reqRecord.applicationId,
          organizationId: reqRecord.organizationId,
          organizationName: reqRecord.organizationName,
          eventType: 'admin_restored',
          previousStatus: 'restricted',
          newStatus: 'active',
          startDate: nextWindow.startDate,
          expiryDate: nextWindow.expiryDate,
          requestId: reqRecord.id,
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          note: 'Administrator access restored after verified renewal.',
        });
      }

      this.emitNotification({
        applicationId: reqRecord.applicationId,
        organizationId: reqRecord.organizationId,
        recipientScope: 'both',
        type: 'payment_approved',
        title: 'Payment Approved',
        message: `Payment ref ${reqRecord.transactionReference} (${formatCurrencyAmount(reqRecord.amount, reqRecord.currency)}) for ${reqRecord.organizationName} has been verified and approved by ${actor.fullName}.`,
        dedupeKey: `pay-approved:${reqRecord.id}`,
      });

      this.emitNotification({
        applicationId: reqRecord.applicationId,
        organizationId: reqRecord.organizationId,
        recipientScope: 'org_admin',
        type: nextWindow.historyEventType === 'activated' ? 'subscription_activated' : 'subscription_renewed',
        title:
          nextWindow.historyEventType === 'activated'
            ? 'Annual Subscription Activated'
            : 'Annual Subscription Renewed',
        message: `${reqRecord.organizationName} is active until ${new Date(nextWindow.expiryDate).toUTCString().slice(0, 16)}.`,
        dedupeKey: `sub-evt:${reqRecord.id}:${nextWindow.historyEventType}`,
      });

      this.addAudit({
        applicationId: reqRecord.applicationId,
        organizationId: reqRecord.organizationId,
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'PAYMENT_REQUEST_APPROVED',
        targetType: 'payment_request',
        targetId: reqRecord.id,
        details: `Approved ref=${reqRecord.transactionReference} (${nextWindow.historyEventType}), new expiry=${nextWindow.expiryDate}.`,
        severity: 'security',
      });

      this.save();
      return { request: reqRecord, subscription: sub };
    } finally {
      this.approvalLocks.delete(requestId);
    }
  }

  public rejectPaymentRequest(
    requestId: string,
    reason: string,
    actor: ActorContext
  ): SubscriptionPaymentRequest {
    if (actor.role !== 'super_admin') {
      throw new Error('FORBIDDEN: Only Super Admin can reject payment requests.');
    }
    const cleanReason = String(reason || '').trim().slice(0, 500);
    if (cleanReason.length < 3) {
      throw new Error('A clear rejection reason is required (minimum 3 characters).');
    }

    const reqRecord = this.state.paymentRequests.find((r) => r.id === requestId);
    if (!reqRecord) {
      throw new Error('NOT_FOUND: Payment request not found.');
    }
    if (reqRecord.status !== 'pending') {
      throw new Error(`DUPLICATE: Payment request is already ${reqRecord.status}.`);
    }

    const now = new Date().toISOString();
    reqRecord.status = 'rejected';
    reqRecord.reviewedByUserId = actor.id;
    reqRecord.reviewedByName = actor.fullName;
    reqRecord.reviewedAt = now;
    reqRecord.rejectionReason = cleanReason;
    reqRecord.updatedAt = now;

    this.emitNotification({
      applicationId: reqRecord.applicationId,
      organizationId: reqRecord.organizationId,
      recipientScope: 'org_admin',
      type: 'payment_rejected',
      title: 'Payment Request Rejected',
      message: `Payment ref ${reqRecord.transactionReference} for ${reqRecord.organizationName} was rejected: ${cleanReason}`,
      dedupeKey: `pay-rejected:${reqRecord.id}`,
    });

    this.addAudit({
      applicationId: reqRecord.applicationId,
      organizationId: reqRecord.organizationId,
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'PAYMENT_REQUEST_REJECTED',
      targetType: 'payment_request',
      targetId: reqRecord.id,
      details: `Rejected ref=${reqRecord.transactionReference}. Reason: ${cleanReason}`,
      severity: 'warning',
    });

    this.save();
    return reqRecord;
  }

  public directActivateOrRenew(params: {
    applicationId: M2ApplicationId;
    organizationId: string;
    organizationName: string;
    actor: ActorContext;
    note?: string;
    idempotencyKey?: string;
    now?: Date | string;
  }): OrganizationSubscriptionRecord {
    if (params.actor.role !== 'super_admin') {
      throw new Error('FORBIDDEN: Only Super Admin can activate or renew subscriptions.');
    }
    if (params.idempotencyKey && this.state.appliedIdempotencyKeys.includes(params.idempotencyKey)) {
      return this.ensureOrganizationSubscription(
        params.applicationId,
        params.organizationId,
        params.organizationName
      );
    }

    const sub = this.ensureOrganizationSubscription(
      params.applicationId,
      params.organizationId,
      params.organizationName
    );
    const config = this.getConfig(params.applicationId);
    const activation = params.now ? new Date(params.now) : new Date();
    const prevStatus = sub.status;
    const wasRestricted = sub.isAdminRestricted;
    const nextWindow = calculateRenewalWindow(
      sub,
      activation,
      config.durationMonths,
      config.gracePeriodDays
    );

    sub.startDate = nextWindow.startDate;
    sub.expiryDate = nextWindow.expiryDate;
    sub.gracePeriodEndsAt = nextWindow.gracePeriodEndsAt;
    sub.status = 'active';
    sub.isAdminRestricted = false;
    sub.lastActivatedAt = activation.toISOString();
    sub.lastActivatedBy = params.actor.fullName;
    if (nextWindow.historyEventType !== 'activated') {
      sub.renewalCount += 1;
    }
    sub.updatedAt = activation.toISOString();

    if (params.idempotencyKey) {
      this.state.appliedIdempotencyKeys.unshift(params.idempotencyKey);
      if (this.state.appliedIdempotencyKeys.length > 500) {
        this.state.appliedIdempotencyKeys = this.state.appliedIdempotencyKeys.slice(0, 500);
      }
    }

    this.addHistory({
      applicationId: params.applicationId,
      organizationId: params.organizationId,
      organizationName: sub.organizationName,
      eventType: nextWindow.historyEventType,
      previousStatus: prevStatus,
      newStatus: 'active',
      startDate: nextWindow.startDate,
      expiryDate: nextWindow.expiryDate,
      amount: config.annualPrice,
      currency: config.currency,
      actorId: params.actor.id,
      actorName: params.actor.fullName,
      actorRole: params.actor.role,
      note:
        params.note?.trim() ||
        `Direct Super Admin ${nextWindow.historyEventType.replace(/_/g, ' ')}.`,
    });

    if (wasRestricted) {
      this.addHistory({
        applicationId: params.applicationId,
        organizationId: params.organizationId,
        organizationName: sub.organizationName,
        eventType: 'admin_restored',
        previousStatus: 'restricted',
        newStatus: 'active',
        startDate: nextWindow.startDate,
        expiryDate: nextWindow.expiryDate,
        actorId: params.actor.id,
        actorName: params.actor.fullName,
        actorRole: params.actor.role,
        note: 'Administrator access restored by Super Admin.',
      });
    }

    this.emitNotification({
      applicationId: params.applicationId,
      organizationId: params.organizationId,
      recipientScope: 'org_admin',
      type: nextWindow.historyEventType === 'activated' ? 'subscription_activated' : 'subscription_renewed',
      title:
        nextWindow.historyEventType === 'activated'
          ? 'Annual Subscription Activated'
          : 'Annual Subscription Renewed',
      message: `${sub.organizationName} annual subscription is now active until ${new Date(nextWindow.expiryDate).toUTCString().slice(0, 16)}.`,
      dedupeKey: `direct:${params.applicationId}:${params.organizationId}:${nextWindow.expiryDate}:${activation.getTime()}`,
    });

    this.addAudit({
      applicationId: params.applicationId,
      organizationId: params.organizationId,
      actorId: params.actor.id,
      actorName: params.actor.fullName,
      actorRole: params.actor.role,
      action: 'DIRECT_SUBSCRIPTION_ACTIVATION_OR_RENEWAL',
      targetType: 'subscription',
      targetId: sub.id,
      details: `${nextWindow.historyEventType} for ${sub.organizationName}. New expiry=${nextWindow.expiryDate}.`,
      severity: 'security',
    });

    this.save();
    return sub;
  }

  public getSuperAdminOverview(
    applicationId: M2ApplicationId | 'all',
    schools: Array<{ id: string; name: string; createdAt?: string }>
  ) {
    // Sync all M2 Schools organizations without overwriting existing subscriptions
    for (const school of schools) {
      this.evaluateAndSyncOrganization('m2-schools', school.id, school.name, new Date(), school.createdAt);
    }

    const adapters = listSubscriptionAdapters();
    const filterApp = (appId: string) => applicationId === 'all' || appId === applicationId;

    const subscriptions = Object.values(this.state.subscriptions)
      .filter((s) => filterApp(s.applicationId))
      .map((s) => {
        const evaluated = evaluateSubscriptionState(s);
        return {
          ...s,
          status: evaluated.status,
          isAdminRestricted: evaluated.isAdminRestricted,
          daysRemaining: evaluated.daysRemaining,
          windowLabel: evaluated.windowLabel,
        };
      });

    const paymentRequests = this.state.paymentRequests
      .filter((r) => filterApp(r.applicationId))
      .map((r) => ({
        ...r,
        receipt: r.receipt
          ? {
              originalFilename: r.receipt.originalFilename,
              mimeType: r.receipt.mimeType,
              sizeBytes: r.receipt.sizeBytes,
              sha256: r.receipt.sha256,
              uploadedAt: r.receipt.uploadedAt,
            }
          : null,
      }));

    const configs = adapters.map((a) => this.getConfig(a.applicationId));
    const history = this.state.history.filter((h) => filterApp(h.applicationId)).slice(0, 120);
    const auditLogs = this.state.auditLogs.filter((a) => filterApp(a.applicationId)).slice(0, 120);
    const notifications = this.state.notifications
      .filter((n) => filterApp(n.applicationId))
      .slice(0, 80);

    return {
      adapters,
      configs,
      subscriptions,
      paymentRequests,
      history,
      auditLogs,
      notifications,
      stats: {
        totalOrganizations: subscriptions.length,
        activeCount: subscriptions.filter((s) => s.status === 'active').length,
        registrationPeriodCount: subscriptions.filter((s) => s.status === 'registration_period').length,
        gracePeriodCount: subscriptions.filter((s) => s.status === 'grace_period').length,
        restrictedCount: subscriptions.filter((s) => s.status === 'restricted').length,
        pendingRequestsCount: paymentRequests.filter((r) => r.status === 'pending').length,
      },
    };
  }
}
