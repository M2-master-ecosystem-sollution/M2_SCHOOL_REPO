/**
 * Verification Suite: Paystack & Flutterwave Payment Gateway + WhatsApp/SMS/Email Notifications
 */

import assert from 'node:assert';
import fs from 'node:fs';
import { PaymentGatewayService } from '../src/server/payment-gateway-service';
import { NotificationDispatchService } from '../src/server/notification-service';

async function runTests() {
  const paySvc = PaymentGatewayService.getInstance();
  const notifSvc = NotificationDispatchService.getInstance();

  // 1. Validate zero/negative payment amounts are rejected
  const invalidAmt = await paySvc.initializeCheckout({
    gateway: 'paystack',
    tenantId: 'school_a',
    recordId: 'fee_1',
    studentId: 'stu_1',
    studentName: 'Amina Bello',
    academicSession: '2026/2027',
    academicTerm: 'Term 1',
    amount: 0,
    customerEmail: 'parent@example.com',
    actorUserId: 'usr_1',
  });
  assert.strictEqual(invalidAmt.success, false, 'Zero amount should be rejected');

  // 2. Validate invalid email rejected
  const invalidEmail = await paySvc.initializeCheckout({
    gateway: 'flutterwave',
    tenantId: 'school_a',
    recordId: 'fee_1',
    studentId: 'stu_1',
    studentName: 'Amina Bello',
    academicSession: '2026/2027',
    academicTerm: 'Term 1',
    amount: 15000,
    customerEmail: 'not-an-email',
    actorUserId: 'usr_1',
  });
  assert.strictEqual(invalidEmail.success, false, 'Invalid email should be rejected');

  // 3. Paystack & Flutterwave intent initialization & reference formats
  const psk = await paySvc.initializeCheckout({
    gateway: 'paystack',
    tenantId: 'school_a',
    recordId: 'fee_1',
    studentId: 'stu_1',
    studentName: 'Amina Bello',
    academicSession: '2026/2027',
    academicTerm: 'Term 1',
    amount: 25000,
    customerEmail: 'parent@example.com',
    customerPhone: '+2348012345678',
    actorUserId: 'usr_1',
  });
  assert.strictEqual(psk.success, true);
  assert.ok(psk.intent?.reference.startsWith('M2-PSK-'));

  const flw = await paySvc.initializeCheckout({
    gateway: 'flutterwave',
    tenantId: 'school_a',
    recordId: 'fee_2',
    studentId: 'stu_2',
    studentName: 'Yusuf Musa',
    academicSession: '2026/2027',
    academicTerm: 'Term 1',
    amount: 32000,
    customerEmail: 'musa@example.com',
    actorUserId: 'usr_2',
  });
  assert.strictEqual(flw.success, true);
  assert.ok(flw.intent?.reference.startsWith('M2-FLW-'));

  // 4. Cross-tenant payment verification must fail
  const crossTenant = await paySvc.verifyCheckout({
    reference: psk.intent!.reference,
    tenantId: 'school_other',
  });
  assert.strictEqual(crossTenant.success, false, 'Cross-tenant verification must fail');

  // 5. Same-tenant verification marks intent verified & subsequent verify is idempotent
  const verified1 = await paySvc.verifyCheckout({
    reference: psk.intent!.reference,
    tenantId: 'school_a',
  });
  assert.strictEqual(verified1.success, true);
  assert.strictEqual(verified1.intent?.status, 'verified');
  assert.ok(!verified1.alreadyVerified);

  const verified2 = await paySvc.verifyCheckout({
    reference: psk.intent!.reference,
    tenantId: 'school_a',
  });
  assert.strictEqual(verified2.success, true);
  assert.strictEqual(verified2.alreadyVerified, true, 'Replay verify must flag alreadyVerified');

  // 6. Automated notifications (WhatsApp / SMS / Email)
  const badEmailDispatch = await notifSvc.dispatchReceiptNotifications({
    tenantId: 'school_a',
    schoolName: 'Al-Amanah Model School',
    studentName: 'Amina Bello',
    admissionNumber: 'AAH-2026-001',
    receiptNumber: 'M2-RCPT-101',
    amountPaid: 25000,
    outstandingBalance: 0,
    paymentStatus: 'PAID',
    email: 'bad-email',
    phone: '',
    channels: ['email', 'sms', 'whatsapp'],
  });

  const emailRes = badEmailDispatch.find((r) => r.channel === 'email');
  const smsRes = badEmailDispatch.find((r) => r.channel === 'sms');
  const waRes = badEmailDispatch.find((r) => r.channel === 'whatsapp');

  assert.strictEqual(emailRes?.deliveryStatus, 'failed', 'Invalid email must fail cleanly');
  assert.strictEqual(smsRes?.deliveryStatus, 'failed', 'Missing phone for SMS must fail cleanly');
  assert.ok(
    waRes?.whatsappShareUrl?.startsWith('https://wa.me/'),
    'WhatsApp share link must start with https://wa.me/'
  );

  const validDispatch = await notifSvc.dispatchReceiptNotifications({
    tenantId: 'school_a',
    schoolName: 'Al-Amanah Model School',
    studentName: 'Amina Bello',
    admissionNumber: 'AAH-2026-001',
    receiptNumber: 'M2-RCPT-102',
    amountPaid: 25000,
    outstandingBalance: 0,
    paymentStatus: 'PAID',
    email: 'parent@example.com',
    phone: '08012345678',
    channels: ['whatsapp', 'sms', 'email'],
  });
  assert.strictEqual(validDispatch.length, 3);
  for (const r of validDispatch) {
    assert.ok(
      r.deliveryStatus === 'sent' || r.deliveryStatus === 'manual_link',
      `Valid channel ${r.channel} should be sent or manual_link`
    );
  }
  assert.ok(notifSvc.getLogs('school_a').length >= 6, 'Notification logs should persist per tenant');

  // 7. Environment & Config Sanity Check
  const envExample = fs.readFileSync('.env.example', 'utf8');
  for (const key of [
    'PAYSTACK_SECRET_KEY',
    'FLUTTERWAVE_SECRET_KEY',
    'WHATSAPP_CLOUD_TOKEN',
    'TWILIO_ACCOUNT_SID',
    'SMTP_HOST',
  ]) {
    assert.ok(envExample.includes(`${key}=`), `.env.example must document ${key}`);
  }

  console.log('[PASS] Payment Gateway (Paystack & Flutterwave), Notification Dispatch (WhatsApp/SMS/Email), and Security Checks verified.');
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
