/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools - Automated Notification & Receipt Dispatch Service
 * Supports WhatsApp Cloud API, Twilio SMS API, and Nodemailer SMTP Email,
 * keeping all credentials strictly server-side in process.env.
 */

import nodemailer from 'nodemailer';

export type NotificationChannel = 'whatsapp' | 'sms' | 'email';

export interface NotificationDispatchResult {
  id: string;
  tenantId: string;
  channel: NotificationChannel;
  recipient: string;
  recipientLabel: string;
  subject: string;
  deliveryStatus: 'sent' | 'manual_link' | 'failed';
  detail: string;
  whatsappShareUrl?: string;
  timestamp: string;
}

export class NotificationDispatchService {
  private static instance: NotificationDispatchService | null = null;
  private logs: Map<string, NotificationDispatchResult[]> = new Map();

  private constructor() {}

  public static getInstance(): NotificationDispatchService {
    if (!NotificationDispatchService.instance) {
      NotificationDispatchService.instance = new NotificationDispatchService();
    }
    return NotificationDispatchService.instance;
  }

  public getChannelStatus() {
    return {
      whatsappApiConfigured: Boolean(
        process.env.WHATSAPP_CLOUD_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
      ),
      smsApiConfigured: Boolean(
        process.env.TWILIO_ACCOUNT_SID?.trim() &&
          process.env.TWILIO_AUTH_TOKEN?.trim() &&
          process.env.TWILIO_FROM_NUMBER?.trim()
      ),
      emailSmtpConfigured: Boolean(
        process.env.SMTP_HOST?.trim() &&
          process.env.SMTP_USER?.trim() &&
          process.env.SMTP_PASS?.trim()
      ),
    };
  }

  public getLogs(tenantId: string): NotificationDispatchResult[] {
    return [...(this.logs.get(tenantId) || [])];
  }

  private recordLog(tenantId: string, entry: NotificationDispatchResult) {
    const list = this.logs.get(tenantId) || [];
    list.unshift(entry);
    this.logs.set(tenantId, list.slice(0, 100));
  }

  private normalizePhoneDigits(phone: string): string {
    return (phone || '').replace(/[^\d+]/g, '').replace(/^0/, '234');
  }

  public async dispatchReceiptNotifications(params: {
    tenantId: string;
    schoolName: string;
    studentName: string;
    admissionNumber: string;
    receiptNumber: string;
    amountPaid: number;
    outstandingBalance: number;
    paymentStatus: string;
    email?: string;
    phone?: string;
    channels: NotificationChannel[];
  }): Promise<NotificationDispatchResult[]> {
    const results: NotificationDispatchResult[] = [];
    const subject = `${params.schoolName} Receipt ${params.receiptNumber} (${params.studentName})`;
    const messageBody = [
      `${params.schoolName} — Official Fee Receipt`,
      `Student: ${params.studentName} (${params.admissionNumber})`,
      `Receipt No: ${params.receiptNumber}`,
      `Amount Paid: ${params.amountPaid.toLocaleString()}`,
      `Balance Due: ${params.outstandingBalance.toLocaleString()}`,
      `Status: ${params.paymentStatus}`,
    ].join('\n');

    for (const channel of params.channels) {
      const now = new Date().toISOString();
      const id = `NTF-${channel.toUpperCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      if (channel === 'email') {
        const toEmail = (params.email || '').trim();
        if (!toEmail || !toEmail.includes('@')) {
          const r: NotificationDispatchResult = {
            id,
            tenantId: params.tenantId,
            channel: 'email',
            recipient: toEmail || 'No email',
            recipientLabel: params.studentName,
            subject,
            deliveryStatus: 'failed',
            detail: 'Valid email address is required.',
            timestamp: now,
          };
          this.recordLog(params.tenantId, r);
          results.push(r);
          continue;
        }

        const smtpHost = process.env.SMTP_HOST?.trim();
        const smtpUser = process.env.SMTP_USER?.trim();
        const smtpPass = process.env.SMTP_PASS?.trim();
        const smtpPort = Number(process.env.SMTP_PORT || 587);
        const fromEmail = process.env.SMTP_FROM_EMAIL?.trim() || smtpUser || 'noreply@m2schools.edu';

        if (smtpHost && smtpUser && smtpPass) {
          try {
            const transporter = nodemailer.createTransport({
              host: smtpHost,
              port: smtpPort,
              secure: smtpPort === 465,
              auth: { user: smtpUser, pass: smtpPass },
            });
            await transporter.sendMail({
              from: fromEmail,
              to: toEmail,
              subject,
              text: messageBody,
            });
            const r: NotificationDispatchResult = {
              id,
              tenantId: params.tenantId,
              channel: 'email',
              recipient: toEmail,
              recipientLabel: params.studentName,
              subject,
              deliveryStatus: 'sent',
              detail: `Sent via SMTP to ${toEmail}`,
              timestamp: now,
            };
            this.recordLog(params.tenantId, r);
            results.push(r);
          } catch (err: any) {
            const r: NotificationDispatchResult = {
              id,
              tenantId: params.tenantId,
              channel: 'email',
              recipient: toEmail,
              recipientLabel: params.studentName,
              subject,
              deliveryStatus: 'failed',
              detail: err?.message || 'SMTP delivery failed.',
              timestamp: now,
            };
            this.recordLog(params.tenantId, r);
            results.push(r);
          }
        } else {
          const mailto = `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageBody)}`;
          const r: NotificationDispatchResult = {
            id,
            tenantId: params.tenantId,
            channel: 'email',
            recipient: toEmail,
            recipientLabel: params.studentName,
            subject,
            deliveryStatus: 'manual_link',
            detail: 'SMTP not configured in Secrets — one-tap Email draft ready.',
            whatsappShareUrl: mailto,
            timestamp: now,
          };
          this.recordLog(params.tenantId, r);
          results.push(r);
        }
      }

      if (channel === 'whatsapp') {
        const cleanDigits = this.normalizePhoneDigits(params.phone || '');
        const waShare = cleanDigits
          ? `https://wa.me/${cleanDigits.replace(/\+/g, '')}?text=${encodeURIComponent(messageBody)}`
          : `https://wa.me/?text=${encodeURIComponent(messageBody)}`;
        const waToken = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
        const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

        if (waToken && waPhoneId && cleanDigits) {
          try {
            const res = await fetch(
              `https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${waToken}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  to: cleanDigits.replace(/\+/g, ''),
                  type: 'text',
                  text: { body: messageBody },
                }),
              }
            );
            if (!res.ok) {
              throw new Error(`WhatsApp Cloud API HTTP ${res.status}`);
            }
            const r: NotificationDispatchResult = {
              id,
              tenantId: params.tenantId,
              channel: 'whatsapp',
              recipient: cleanDigits,
              recipientLabel: params.studentName,
              subject,
              deliveryStatus: 'sent',
              detail: `Sent automatically via WhatsApp Cloud API to ${cleanDigits}`,
              whatsappShareUrl: waShare,
              timestamp: now,
            };
            this.recordLog(params.tenantId, r);
            results.push(r);
          } catch (err: any) {
            const r: NotificationDispatchResult = {
              id,
              tenantId: params.tenantId,
              channel: 'whatsapp',
              recipient: cleanDigits || 'WhatsApp',
              recipientLabel: params.studentName,
              subject,
              deliveryStatus: 'manual_link',
              detail: err?.message || 'Fallback WhatsApp share link generated.',
              whatsappShareUrl: waShare,
              timestamp: now,
            };
            this.recordLog(params.tenantId, r);
            results.push(r);
          }
        } else {
          const r: NotificationDispatchResult = {
            id,
            tenantId: params.tenantId,
            channel: 'whatsapp',
            recipient: cleanDigits || 'WhatsApp Share',
            recipientLabel: params.studentName,
            subject,
            deliveryStatus: 'manual_link',
            detail: 'WhatsApp direct receipt message link ready.',
            whatsappShareUrl: waShare,
            timestamp: now,
          };
          this.recordLog(params.tenantId, r);
          results.push(r);
        }
      }

      if (channel === 'sms') {
        const cleanPhone = this.normalizePhoneDigits(params.phone || '');
        const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
        const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
        const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();

        if (!cleanPhone) {
          const r: NotificationDispatchResult = {
            id,
            tenantId: params.tenantId,
            channel: 'sms',
            recipient: 'No phone',
            recipientLabel: params.studentName,
            subject,
            deliveryStatus: 'failed',
            detail: 'Recipient phone number is required for SMS.',
            timestamp: now,
          };
          this.recordLog(params.tenantId, r);
          results.push(r);
          continue;
        }

        if (sid && authToken && fromNumber) {
          try {
            const formattedTo = cleanPhone.startsWith('+') ? cleanPhone : `+${cleanPhone}`;
            const form = new URLSearchParams({
              To: formattedTo,
              From: fromNumber,
              Body: messageBody,
            });
            const res = await fetch(
              `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
                  'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: form.toString(),
              }
            );
            if (!res.ok) {
              throw new Error(`Twilio SMS HTTP ${res.status}`);
            }
            const r: NotificationDispatchResult = {
              id,
              tenantId: params.tenantId,
              channel: 'sms',
              recipient: formattedTo,
              recipientLabel: params.studentName,
              subject,
              deliveryStatus: 'sent',
              detail: `SMS delivered via Twilio to ${formattedTo}`,
              timestamp: now,
            };
            this.recordLog(params.tenantId, r);
            results.push(r);
          } catch (err: any) {
            const r: NotificationDispatchResult = {
              id,
              tenantId: params.tenantId,
              channel: 'sms',
              recipient: cleanPhone,
              recipientLabel: params.studentName,
              subject,
              deliveryStatus: 'failed',
              detail: err?.message || 'SMS gateway error.',
              timestamp: now,
            };
            this.recordLog(params.tenantId, r);
            results.push(r);
          }
        } else {
          const smsUri = `sms:${encodeURIComponent(cleanPhone)}?body=${encodeURIComponent(messageBody)}`;
          const r: NotificationDispatchResult = {
            id,
            tenantId: params.tenantId,
            channel: 'sms',
            recipient: cleanPhone,
            recipientLabel: params.studentName,
            subject,
            deliveryStatus: 'manual_link',
            detail: 'Twilio SMS not configured in Secrets — device SMS composer link ready.',
            whatsappShareUrl: smsUri,
            timestamp: now,
          };
          this.recordLog(params.tenantId, r);
          results.push(r);
        }
      }
    }

    return results;
  }
}
