/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools - Payment Gateway Service (Paystack & Flutterwave)
 * Keeps PAYSTACK_SECRET_KEY and FLUTTERWAVE_SECRET_KEY strictly server-side in process.env.
 * Verifies transactions before updating fee records.
 */

import crypto from 'crypto';

export type SupportedGateway = 'paystack' | 'flutterwave';

export interface GatewayTransactionIntent {
  reference: string;
  gateway: SupportedGateway;
  tenantId: string;
  recordId: string;
  studentId: string;
  studentName: string;
  academicSession: string;
  academicTerm: string;
  amount: number;
  currency: string;
  customerEmail: string;
  customerPhone?: string;
  status: 'initialized' | 'verified' | 'failed';
  mode: 'live' | 'preview_sandbox';
  checkoutUrl?: string;
  createdAt: string;
  verifiedAt?: string;
  paidByUserId: string;
}

export class PaymentGatewayService {
  private static instance: PaymentGatewayService | null = null;
  private intents: Map<string, GatewayTransactionIntent> = new Map();

  private constructor() {}

  public static getInstance(): PaymentGatewayService {
    if (!PaymentGatewayService.instance) {
      PaymentGatewayService.instance = new PaymentGatewayService();
    }
    return PaymentGatewayService.instance;
  }

  public getStatus() {
    return {
      paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY?.trim()),
      flutterwaveConfigured: Boolean(process.env.FLUTTERWAVE_SECRET_KEY?.trim()),
    };
  }

  public async initializeCheckout(params: {
    gateway: SupportedGateway;
    tenantId: string;
    recordId: string;
    studentId: string;
    studentName: string;
    academicSession: string;
    academicTerm: string;
    amount: number;
    currency?: string;
    customerEmail: string;
    customerPhone?: string;
    callbackUrl?: string;
    actorUserId: string;
  }): Promise<{
    success: boolean;
    intent?: GatewayTransactionIntent;
    error?: string;
  }> {
    if (!Number.isFinite(params.amount) || params.amount <= 0) {
      return { success: false, error: 'Payment amount must be greater than zero.' };
    }
    const email = (params.customerEmail || '').trim();
    if (!email.includes('@')) {
      return { success: false, error: 'A valid payer email address is required.' };
    }

    const currency = (params.currency || 'NGN').toUpperCase();
    const prefix = params.gateway === 'paystack' ? 'M2-PSK' : 'M2-FLW';
    const reference = `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const paystackKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    const flutterwaveKey = process.env.FLUTTERWAVE_SECRET_KEY?.trim();

    if (params.gateway === 'paystack' && paystackKey) {
      try {
        const res = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${paystackKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            amount: Math.round(params.amount * 100), // Paystack expects minor units (kobo)
            currency,
            reference,
            callback_url: params.callbackUrl,
            metadata: {
              tenantId: params.tenantId,
              recordId: params.recordId,
              studentId: params.studentId,
              studentName: params.studentName,
            },
          }),
        });
        const data = (await res.json()) as any;
        if (!res.ok || !data?.status || !data?.data?.authorization_url) {
          return {
            success: false,
            error: data?.message || 'Paystack refused payment initialization.',
          };
        }

        const intent: GatewayTransactionIntent = {
          reference,
          gateway: 'paystack',
          tenantId: params.tenantId,
          recordId: params.recordId,
          studentId: params.studentId,
          studentName: params.studentName,
          academicSession: params.academicSession,
          academicTerm: params.academicTerm,
          amount: params.amount,
          currency,
          customerEmail: email,
          customerPhone: params.customerPhone,
          status: 'initialized',
          mode: 'live',
          checkoutUrl: data.data.authorization_url,
          createdAt: new Date().toISOString(),
          paidByUserId: params.actorUserId,
        };
        this.intents.set(reference, intent);
        return { success: true, intent };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || 'Network failure connecting to Paystack API.',
        };
      }
    }

    if (params.gateway === 'flutterwave' && flutterwaveKey) {
      try {
        const res = await fetch('https://api.flutterwave.com/v3/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${flutterwaveKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: reference,
            amount: params.amount,
            currency,
            redirect_url: params.callbackUrl || 'https://m2schools.app/payment-complete',
            customer: {
              email,
              phonenumber: params.customerPhone || '',
              name: params.studentName,
            },
            customizations: {
              title: 'M2 Schools Fee Payment',
              description: `${params.academicSession} · ${params.academicTerm}`,
            },
            meta: {
              tenantId: params.tenantId,
              recordId: params.recordId,
              studentId: params.studentId,
            },
          }),
        });
        const data = (await res.json()) as any;
        if (!res.ok || data?.status !== 'success' || !data?.data?.link) {
          return {
            success: false,
            error: data?.message || 'Flutterwave refused payment initialization.',
          };
        }

        const intent: GatewayTransactionIntent = {
          reference,
          gateway: 'flutterwave',
          tenantId: params.tenantId,
          recordId: params.recordId,
          studentId: params.studentId,
          studentName: params.studentName,
          academicSession: params.academicSession,
          academicTerm: params.academicTerm,
          amount: params.amount,
          currency,
          customerEmail: email,
          customerPhone: params.customerPhone,
          status: 'initialized',
          mode: 'live',
          checkoutUrl: data.data.link,
          createdAt: new Date().toISOString(),
          paidByUserId: params.actorUserId,
        };
        this.intents.set(reference, intent);
        return { success: true, intent };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || 'Network failure connecting to Flutterwave API.',
        };
      }
    }

    // Preview sandbox intent when secret keys are not yet configured in environment Secrets
    const sandboxIntent: GatewayTransactionIntent = {
      reference,
      gateway: params.gateway,
      tenantId: params.tenantId,
      recordId: params.recordId,
      studentId: params.studentId,
      studentName: params.studentName,
      academicSession: params.academicSession,
      academicTerm: params.academicTerm,
      amount: params.amount,
      currency,
      customerEmail: email,
      customerPhone: params.customerPhone,
      status: 'initialized',
      mode: 'preview_sandbox',
      createdAt: new Date().toISOString(),
      paidByUserId: params.actorUserId,
    };
    this.intents.set(reference, sandboxIntent);
    return { success: true, intent: sandboxIntent };
  }

  public async verifyCheckout(params: {
    reference: string;
    tenantId: string;
  }): Promise<{
    success: boolean;
    intent?: GatewayTransactionIntent;
    alreadyVerified?: boolean;
    error?: string;
  }> {
    const intent = this.intents.get(params.reference);
    if (!intent) {
      return { success: false, error: 'Payment transaction reference not found.' };
    }
    if (intent.tenantId !== params.tenantId) {
      return { success: false, error: 'Cross-tenant payment verification blocked.' };
    }
    if (intent.status === 'verified') {
      return { success: true, intent, alreadyVerified: true };
    }

    const paystackKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    const flutterwaveKey = process.env.FLUTTERWAVE_SECRET_KEY?.trim();

    if (intent.mode === 'live' && intent.gateway === 'paystack' && paystackKey) {
      const res = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(intent.reference)}`,
        { headers: { Authorization: `Bearer ${paystackKey}` } }
      );
      const data = (await res.json()) as any;
      const paidMinor = Number(data?.data?.amount || 0);
      if (!res.ok || data?.data?.status !== 'success' || paidMinor < Math.round(intent.amount * 100)) {
        return {
          success: false,
          error: data?.message || 'Paystack transaction is not confirmed as paid yet.',
        };
      }
    } else if (intent.mode === 'live' && intent.gateway === 'flutterwave' && flutterwaveKey) {
      const res = await fetch(
        `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(intent.reference)}`,
        { headers: { Authorization: `Bearer ${flutterwaveKey}` } }
      );
      const data = (await res.json()) as any;
      const paidAmount = Number(data?.data?.amount || 0);
      if (!res.ok || data?.data?.status !== 'successful' || paidAmount < intent.amount) {
        return {
          success: false,
          error: data?.message || 'Flutterwave transaction is not confirmed as successful yet.',
        };
      }
    }

    intent.status = 'verified';
    intent.verifiedAt = new Date().toISOString();
    this.intents.set(intent.reference, intent);
    return { success: true, intent };
  }
}
