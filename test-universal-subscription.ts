/**
 * Comprehensive verification suite for M2 Universal Annual Subscription Engine
 * Command: M2-UAS-FULL-BUILD-INTEGRATION-033
 * Runs strictly in-memory without modifying persistent /data files.
 */

import assert from 'assert';
import {
  addCalendarMonthsUtc,
  addCalendarDaysUtc,
  evaluateSubscriptionState,
  calculateRenewalWindow,
  getSubscriptionAdapter,
  ALL_SUBSCRIPTION_NOTIFICATION_EVENTS,
} from './src/core/subscription-engine.ts';
import { UniversalSubscriptionService } from './src/server/subscription-service.ts';
import { UserPermissionEngine } from './src/core/permission-engine.ts';
import { ModuleRegistryEngine } from './src/core/module-registry.ts';
import { ModuleLifecycleEngine } from './src/core/module-lifecycle-engine.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

const superAdmin = { id: 'sa-1', fullName: 'Global Super Admin', role: 'super_admin' as const, email: 'sa@m2.test' };
const schoolAdmin = { id: 'adm-1', fullName: 'Apex Admin', role: 'school_admin' as const, email: 'adm@apex.test' };

// 1. Calendar-month leap-year clamping
test('UTC addCalendarMonthsUtc handles leap years and month boundaries cleanly', () => {
  assert.strictEqual(addCalendarMonthsUtc('2024-02-29T00:00:00.000Z', 12).toISOString(), '2025-02-28T00:00:00.000Z');
  assert.strictEqual(addCalendarMonthsUtc('2026-01-31T00:00:00.000Z', 1).toISOString(), '2026-02-28T00:00:00.000Z');
  assert.strictEqual(addCalendarMonthsUtc('2026-03-15T12:00:00.000Z', 12).toISOString(), '2027-03-15T12:00:00.000Z');
});

// 2. First-registration 15-day period
test('New organization gets exactly 15 calendar days registration period then restricts ONLY admin', () => {
  const reg = new Date('2026-01-01T00:00:00.000Z');
  const regEnd = addCalendarDaysUtc(reg, 15);
  const rec = {
    registeredAt: reg.toISOString(),
    registrationPeriodEndsAt: regEnd.toISOString(),
    startDate: null,
    expiryDate: null,
    gracePeriodEndsAt: null,
  };

  const day10 = evaluateSubscriptionState(rec, '2026-01-11T00:00:00.000Z');
  assert.strictEqual(day10.status, 'registration_period');
  assert.strictEqual(day10.isAdminRestricted, false);
  assert.strictEqual(day10.daysRemaining, 5);

  const day16 = evaluateSubscriptionState(rec, '2026-01-17T00:00:00.000Z');
  assert.strictEqual(day16.status, 'restricted');
  assert.strictEqual(day16.isAdminRestricted, true);

  const adapter = getSubscriptionAdapter('m2-schools')!;
  assert.strictEqual(adapter.mapAccessDecision('school_admin', day16).redirectToRecoveryPortal, true);
  assert.strictEqual(adapter.mapAccessDecision('teacher', day16).allowed, true);
  assert.strictEqual(adapter.mapAccessDecision('student', day16).allowed, true);
  assert.strictEqual(adapter.mapAccessDecision('school_oos', day16).allowed, true);
});

// 3. Post-expiry 15-day grace period
test('Existing subscriber receives 15-day grace period before restricting admin only', () => {
  const rec = {
    registeredAt: '2025-01-01T00:00:00.000Z',
    registrationPeriodEndsAt: '2025-01-16T00:00:00.000Z',
    startDate: '2025-01-05T00:00:00.000Z',
    expiryDate: '2026-01-05T00:00:00.000Z',
    gracePeriodEndsAt: '2026-01-20T00:00:00.000Z',
  };

  const graceDay5 = evaluateSubscriptionState(rec, '2026-01-10T00:00:00.000Z');
  assert.strictEqual(graceDay5.status, 'grace_period');
  assert.strictEqual(graceDay5.isAdminRestricted, false);
  assert.strictEqual(graceDay5.daysRemaining, 10);

  const afterGrace = evaluateSubscriptionState(rec, '2026-01-21T00:00:00.000Z');
  assert.strictEqual(afterGrace.status, 'restricted');
  assert.strictEqual(afterGrace.isAdminRestricted, true);
});

// 4. Early, grace-period, and post-grace renewal date rules
test('Renewal date rules: early & grace extend from previous expiry; post-grace starts fresh', () => {
  const rec = {
    registeredAt: '2025-01-01T00:00:00.000Z',
    registrationPeriodEndsAt: '2025-01-16T00:00:00.000Z',
    startDate: '2025-01-05T00:00:00.000Z',
    expiryDate: '2026-01-05T00:00:00.000Z',
    gracePeriodEndsAt: '2026-01-20T00:00:00.000Z',
  };

  const early = calculateRenewalWindow(rec, '2025-12-20T00:00:00.000Z');
  assert.strictEqual(early.historyEventType, 'renewed_early');
  assert.strictEqual(early.expiryDate, '2027-01-05T00:00:00.000Z');

  const grace = calculateRenewalWindow(rec, '2026-01-12T00:00:00.000Z');
  assert.strictEqual(grace.historyEventType, 'renewed_during_grace');
  assert.strictEqual(grace.expiryDate, '2027-01-05T00:00:00.000Z');

  const postGrace = calculateRenewalWindow(rec, '2026-02-10T00:00:00.000Z');
  assert.strictEqual(postGrace.historyEventType, 'renewed_after_grace');
  assert.strictEqual(postGrace.startDate, '2026-02-10T00:00:00.000Z');
  assert.strictEqual(postGrace.expiryDate, '2027-02-10T00:00:00.000Z');
});

// 5. Protected bank details, manual approval, duplicate prevention, cross-tenant & cross-app isolation
test('Service protects bank details, enforces server price, blocks duplicate approval, and isolates apps/tenants', () => {
  const svc = UniversalSubscriptionService.createInMemoryForTest();
  svc.updateConfig(
    'm2-schools',
    {
      annualPrice: 300000,
      currency: 'NGN',
      bankDetails: {
        bankName: 'First M2 Bank',
        accountName: 'M2 Schools Ltd',
        accountNumber: '0123456789',
        instructions: 'Manual transfer only',
      },
      superAdminContactEmail: 'billing@m2.test',
      superAdminContactPhone: '+2348000000000',
    },
    superAdmin
  );

  // Compact dashboard status MUST NOT include bankDetails
  const compact = svc.getCompactStatus('m2-schools', 'apex-high', 'Apex High School');
  assert.strictEqual('bankDetails' in compact, false);

  // Payment details page reveals bank details
  const details = svc.getPaymentDetailsForOrg('m2-schools', 'apex-high', 'Apex High School');
  assert.strictEqual(details.bankDetails.accountNumber, '0123456789');

  // Non-super-admin cannot change config
  assert.throws(() => svc.updateConfig('m2-schools', { annualPrice: 1 }, schoolAdmin), /FORBIDDEN/);

  // Submit valid PNG receipt (magic bytes validated)
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const req = svc.submitPaymentRequest({
    applicationId: 'm2-schools',
    organizationId: 'apex-high',
    organizationName: 'Apex High School',
    actor: schoolAdmin,
    transactionReference: 'TRX-TEST-001',
    paymentDate: '2026-03-01',
    receipt: {
      base64Data: pngBytes.toString('base64'),
      mimeType: 'image/png',
      originalFilename: 'receipt.png',
    },
  });
  // Price always derived from server config
  assert.strictEqual(req.amount, 300000);
  assert.strictEqual(req.currency, 'NGN');
  assert.strictEqual(req.status, 'pending');

  // Invalid spoofed receipt magic bytes MUST be rejected
  assert.throws(
    () =>
      svc.submitPaymentRequest({
        applicationId: 'm2-schools',
        organizationId: 'apex-high',
        organizationName: 'Apex High School',
        actor: schoolAdmin,
        transactionReference: 'TRX-FAKE-002',
        paymentDate: '2026-03-01',
        receipt: {
          base64Data: Buffer.from('not-a-real-png').toString('base64'),
          mimeType: 'image/png',
          originalFilename: 'fake.png',
        },
      }),
    /do not match/
  );

  // Duplicate transaction reference blocked
  assert.throws(
    () =>
      svc.submitPaymentRequest({
        applicationId: 'm2-schools',
        organizationId: 'apex-high',
        organizationName: 'Apex High School',
        actor: schoolAdmin,
        transactionReference: 'TRX-TEST-001',
        paymentDate: '2026-03-01',
      }),
    /DUPLICATE/
  );

  // Non-super-admin cannot approve own payment
  assert.throws(() => svc.approvePaymentRequest(req.id, schoolAdmin), /FORBIDDEN/);

  // Super Admin approves once; second approval blocked
  const approved = svc.approvePaymentRequest(req.id, superAdmin, '2026-03-02T00:00:00.000Z');
  assert.strictEqual(approved.subscription.status, 'active');
  assert.strictEqual(approved.subscription.expiryDate, '2027-03-02T00:00:00.000Z');
  assert.throws(() => svc.approvePaymentRequest(req.id, superAdmin), /DUPLICATE/);

  // Cross-application & cross-tenant isolation
  const otherAppStatus = svc.getCompactStatus('m2-hotels', 'apex-high', 'Apex Hotel');
  assert.strictEqual(otherAppStatus.status, 'registration_period');
  const otherTenantStatus = svc.getCompactStatus('m2-schools', 'meridian-intl', 'Meridian School');
  assert.strictEqual(otherTenantStatus.status, 'registration_period');

  // Notifications recorded
  const overview = svc.getSuperAdminOverview('m2-schools', []);
  assert.ok(overview.notifications.some((n) => n.type === 'payment_request_submitted'));
  assert.ok(overview.notifications.some((n) => n.type === 'payment_approved'));
  assert.ok(overview.notifications.some((n) => n.type === 'subscription_activated'));
  assert.strictEqual(ALL_SUBSCRIPTION_NOTIFICATION_EVENTS.length, 10);
});

// 6. Verify MOD-30 RBAC, MOD-24..29 Active, Super Admin restrictions & freeze/unfreeze
test('RBAC: MOD-30 only for Super Admin & School Admin; MOD-24..29 active for School OOS; Super Admin blocked from school modules except MOD-13', () => {
  const perm = UserPermissionEngine.getInstance();
  const registry = ModuleRegistryEngine.getInstance();
  const lifecycle = ModuleLifecycleEngine.getInstance();

  const makeSession = (role: any) => ({
    id: `u-${role}`,
    username: role,
    fullName: role,
    email: `${role}@m2.test`,
    role,
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    isActive: true,
    loginAt: new Date().toISOString(),
  });

  // MOD-30 exclusive to super_admin and school_admin
  assert.strictEqual(perm.canAccessModule('MOD-30', makeSession('super_admin'), 'apex-high'), true);
  assert.strictEqual(perm.canAccessModule('MOD-30', makeSession('school_admin'), 'apex-high'), true);
  for (const role of ['school_oos', 'teacher', 'student', 'bursar', 'registrar', 'clerk', 'head_teacher']) {
    assert.strictEqual(perm.canAccessModule('MOD-30', makeSession(role), 'apex-high'), false, `${role} must not access MOD-30`);
  }

  // MOD-24..29 active v1.0.0 and restricted to school_oos
  for (const modId of ['MOD-24', 'MOD-25', 'MOD-26', 'MOD-27', 'MOD-28', 'MOD-29'] as const) {
    const mod = registry.getModule(modId);
    assert.ok(mod, `${modId} missing`);
    assert.strictEqual(mod!.status, 'installed');
    assert.strictEqual(perm.canAccessModule(modId, makeSession('school_oos'), 'apex-high'), true);
    assert.strictEqual(perm.canAccessModule(modId, makeSession('school_admin'), 'apex-high'), false);
    assert.strictEqual(perm.canAccessModule(modId, makeSession('super_admin'), 'apex-high'), false);
  }

  // Super Admin blocked from school operational modules, allowed MOD-13 (Alpha AI & Library)
  for (const modId of ['MOD-19', 'MOD-20', 'MOD-21', 'MOD-16', 'MOD-22', 'MOD-23'] as const) {
    assert.strictEqual(perm.canAccessModule(modId, makeSession('super_admin'), 'apex-high'), false);
  }
  assert.strictEqual(perm.canAccessModule('MOD-13', makeSession('super_admin'), 'apex-high'), true);

  // Freeze / Unfreeze blocks access across roles & protects core modules
  assert.throws(() => lifecycle.freezeModule('MOD-01', makeSession('super_admin')), /Core module/);
  lifecycle.freezeModule('MOD-24', makeSession('super_admin'), 'Maintenance check');
  assert.strictEqual(perm.canAccessModule('MOD-24', makeSession('school_oos'), 'apex-high'), false);
  lifecycle.unfreezeModule('MOD-24', makeSession('super_admin'));
  assert.strictEqual(perm.canAccessModule('MOD-24', makeSession('school_oos'), 'apex-high'), true);
});

console.log(`\nALL ${passed} SUBSCRIPTION & RBAC VERIFICATION CHECKS PASSED!`);
