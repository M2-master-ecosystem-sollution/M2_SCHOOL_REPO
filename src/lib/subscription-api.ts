/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client API helper for M2 Universal Annual Subscription Engine (/api/subscriptions)
 */

import type {
  M2ApplicationId,
  SubscriptionApplicationAdapter,
  SubscriptionAuditLog,
  SubscriptionBankDetails,
  SubscriptionConfig,
  SubscriptionHistoryEntry,
  SubscriptionLifecycleStatus,
  SubscriptionNotification,
} from '../core/subscription-engine';

function getCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

async function subFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const csrf = getCsrfToken();
  if (csrf && options.method && options.method !== 'GET') {
    headers['X-CSRF-Token'] = csrf;
  }

  const res = await fetch(`/api/subscriptions${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface CompactSubscriptionStatus {
  applicationId: M2ApplicationId;
  organizationId: string;
  organizationName: string;
  planName: string;
  durationMonths: number;
  status: SubscriptionLifecycleStatus;
  isAdminRestricted: boolean;
  registeredAt?: string;
  registrationPeriodEndsAt?: string;
  startDate: string | null;
  expiryDate: string | null;
  gracePeriodEndsAt?: string | null;
  daysRemaining: number;
  windowLabel: string;
  pendingRequestsCount: number;
  superAdminContactEmail?: string;
  superAdminContactPhone?: string;
  notifications: SubscriptionNotification[];
}

export interface ClientPaymentRequest {
  id: string;
  applicationId: M2ApplicationId;
  organizationId: string;
  organizationName: string;
  submittedByName: string;
  amount: number;
  currency: string;
  transactionReference: string;
  paymentDate: string;
  note?: string;
  receipt: {
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    sha256?: string;
    uploadedAt: string;
  } | null;
  status: 'pending' | 'approved' | 'rejected';
  requestType: 'initial_activation' | 'renewal';
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  resultingStartDate?: string;
  resultingExpiryDate?: string;
  createdAt: string;
}

export interface OrgPaymentDetails {
  applicationId: M2ApplicationId;
  organizationId: string;
  organizationName: string;
  planName: string;
  durationMonths: number;
  annualPrice: number;
  currency: string;
  bankDetails: SubscriptionBankDetails;
  superAdminContactEmail: string;
  superAdminContactPhone: string;
  status: SubscriptionLifecycleStatus;
  isAdminRestricted: boolean;
  startDate: string | null;
  expiryDate: string | null;
  registrationPeriodEndsAt: string;
  gracePeriodEndsAt: string | null;
  daysRemaining: number;
  windowLabel: string;
  requests: ClientPaymentRequest[];
  history: SubscriptionHistoryEntry[];
}

export interface SuperAdminSubscriptionRow {
  id: string;
  applicationId: M2ApplicationId;
  organizationId: string;
  organizationName: string;
  registeredAt: string;
  registrationPeriodEndsAt: string;
  status: SubscriptionLifecycleStatus;
  startDate: string | null;
  expiryDate: string | null;
  gracePeriodEndsAt: string | null;
  isAdminRestricted: boolean;
  daysRemaining: number;
  windowLabel: string;
  renewalCount: number;
  lastActivatedBy: string | null;
}

export interface SuperAdminSubscriptionOverview {
  adapters: SubscriptionApplicationAdapter[];
  configs: SubscriptionConfig[];
  subscriptions: SuperAdminSubscriptionRow[];
  paymentRequests: ClientPaymentRequest[];
  history: SubscriptionHistoryEntry[];
  auditLogs: SubscriptionAuditLog[];
  notifications: SubscriptionNotification[];
  stats: {
    totalOrganizations: number;
    activeCount: number;
    registrationPeriodCount: number;
    gracePeriodCount: number;
    restrictedCount: number;
    pendingRequestsCount: number;
  };
}

export async function fetchMySubscriptionStatus(): Promise<CompactSubscriptionStatus> {
  const res = await subFetch<{ success: true; subscription: CompactSubscriptionStatus }>('/my-status');
  return res.subscription;
}

export async function fetchOrgPaymentDetails(): Promise<OrgPaymentDetails> {
  const res = await subFetch<{ success: true; details: OrgPaymentDetails }>('/payment-details');
  return res.details;
}

export async function submitSubscriptionPaymentRequest(payload: {
  transactionReference: string;
  paymentDate: string;
  note?: string;
  receipt?: { base64Data: string; mimeType: string; originalFilename: string } | null;
  idempotencyKey?: string;
}): Promise<ClientPaymentRequest> {
  const res = await subFetch<{ success: true; request: ClientPaymentRequest }>('/payment-requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.request;
}

export async function fetchSuperAdminSubscriptionOverview(
  applicationId: M2ApplicationId | 'all' = 'all'
): Promise<SuperAdminSubscriptionOverview> {
  const query = applicationId === 'all' ? '' : `?applicationId=${encodeURIComponent(applicationId)}`;
  return subFetch<SuperAdminSubscriptionOverview>(`/admin/overview${query}`);
}

export async function updateSuperAdminSubscriptionConfig(payload: {
  applicationId: M2ApplicationId;
  annualPrice: number;
  currency: string;
  bankDetails: SubscriptionBankDetails;
  superAdminContactEmail: string;
  superAdminContactPhone: string;
}): Promise<SubscriptionConfig> {
  const res = await subFetch<{ success: true; config: SubscriptionConfig }>('/admin/config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res.config;
}

export async function approveSubscriptionPaymentRequest(requestId: string) {
  return subFetch<{ success: true; request: ClientPaymentRequest; subscription: SuperAdminSubscriptionRow }>(
    `/admin/requests/${encodeURIComponent(requestId)}/approve`,
    { method: 'POST', body: JSON.stringify({}) }
  );
}

export async function rejectSubscriptionPaymentRequest(requestId: string, reason: string) {
  return subFetch<{ success: true; request: ClientPaymentRequest }>(
    `/admin/requests/${encodeURIComponent(requestId)}/reject`,
    { method: 'POST', body: JSON.stringify({ reason }) }
  );
}

export async function directActivateOrRenewOrg(
  organizationId: string,
  payload: { applicationId: M2ApplicationId; organizationName?: string; note?: string; idempotencyKey?: string }
) {
  return subFetch<{ success: true; subscription: SuperAdminSubscriptionRow }>(
    `/admin/organizations/${encodeURIComponent(organizationId)}/activate-or-renew`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
}

export async function fileToReceiptPayload(file: File): Promise<{
  base64Data: string;
  mimeType: string;
  originalFilename: string;
}> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Receipt file must be 5 MB or smaller.');
  }
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, WEBP image or PDF receipt.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        base64Data: String(reader.result || ''),
        mimeType: file.type,
        originalFilename: file.name,
      });
    };
    reader.onerror = () => reject(new Error('Could not read the selected receipt file.'));
    reader.readAsDataURL(file);
  });
}
