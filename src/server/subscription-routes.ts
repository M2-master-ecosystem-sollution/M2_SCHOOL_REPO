/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Express Router: M2 Universal Annual Subscription API (/api/subscriptions)
 * Strictly restricted to SUPER_ADMIN and Organization Admin (school_admin).
 * Never trusts client-provided prices, currencies, roles, organizationIds, or statuses.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { ServerAuthService } from './auth-service.ts';
import { ServerSchoolService } from './school-service.ts';
import { UniversalSubscriptionService } from './subscription-service.ts';
import { M2ApplicationId, getSubscriptionAdapter } from '../core/subscription-engine.ts';
import type { AuthUser } from '../core/types.ts';

interface AuthedSubContext {
  user: AuthUser;
  tenantId: string;
}

function parseAppId(raw: unknown): M2ApplicationId {
  const val = String(raw || 'm2-schools').trim().toLowerCase();
  const adapter = getSubscriptionAdapter(val);
  return adapter ? adapter.applicationId : 'm2-schools';
}

export function createSubscriptionRouter(
  authService: ServerAuthService,
  schoolService: ServerSchoolService,
  requireCsrf: (req: Request, res: Response, next: NextFunction) => void
): Router {
  const router = Router();
  const subService = UniversalSubscriptionService.getInstance();

  const resolveAuth = (
    req: Request,
    res: Response,
    allowedRoles: Array<'super_admin' | 'school_admin'>
  ): AuthedSubContext | null => {
    const rawToken = req.cookies?.['m2_session'];
    if (!rawToken) {
      res.status(401).json({ success: false, error: 'Authentication required.' });
      return null;
    }
    const { valid, user, session } = authService.validateSessionToken(rawToken);
    if (!valid || !user || !session) {
      res.status(401).json({ success: false, error: 'Invalid or expired session.' });
      return null;
    }
    if (!allowedRoles.includes(user.role as any)) {
      res.status(403).json({
        success: false,
        error: 'Subscriptions are accessible strictly to Super Admin and School Admin only.',
      });
      return null;
    }
    // For school_admin, ALWAYS derive organizationId from server-verified session/allowedTenantIds (never trust client body/query!)
    const tenantId =
      user.role === 'super_admin'
        ? String(req.query.organizationId || req.body?.organizationId || session.schoolId || 'apex-high')
        : user.allowedTenantIds[0] || session.schoolId;

    if (!tenantId) {
      res.status(400).json({ success: false, error: 'No organization assigned to this account.' });
      return null;
    }
    return { user, tenantId };
  };

  const getSchoolMeta = (tenantId: string) => {
    const s = schoolService.getSchoolById(tenantId);
    return {
      name: s?.name || tenantId,
      createdAt: (s as any)?.createdAt,
    };
  };

  /**
   * GET /api/subscriptions/my-status
   * Compact dashboard status for school_admin (or super_admin check).
   * Intentionally OMITS bank details until the admin opens the Payment/Recovery page.
   */
  router.get('/my-status', (req: Request, res: Response) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'super_admin']);
    if (!ctx) return;

    if (ctx.user.role === 'super_admin') {
      res.json({
        success: true,
        subscription: {
          applicationId: 'm2-schools',
          organizationId: 'platform',
          organizationName: 'M2 Global Platform',
          planName: 'Annual Subscription',
          durationMonths: 12,
          status: 'active',
          isAdminRestricted: false,
          daysRemaining: 365,
          windowLabel: 'Platform Owner — Unrestricted',
          pendingRequestsCount: 0,
          notifications: [],
        },
      });
      return;
    }

    const meta = getSchoolMeta(ctx.tenantId);
    const compact = subService.getCompactStatus(
      'm2-schools',
      ctx.tenantId,
      meta.name,
      new Date(),
      meta.createdAt
    );
    res.json({ success: true, subscription: compact });
  });

  /**
   * GET /api/subscriptions/payment-details
   * Reveals protected bank details & authoritative server price when School Admin opens
   * the Subscription/Payment page or Recovery Portal.
   */
  router.get('/payment-details', (req: Request, res: Response) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'super_admin']);
    if (!ctx) return;
    const meta = getSchoolMeta(ctx.tenantId);
    const details = subService.getPaymentDetailsForOrg('m2-schools', ctx.tenantId, meta.name);
    res.json({ success: true, details });
  });

  /**
   * POST /api/subscriptions/payment-requests
   * School Admin submits manual bank payment proof.
   * Server strictly ignores any client-provided price, currency, role, organizationId, or status.
   */
  router.post('/payment-requests', requireCsrf, (req: Request, res: Response) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;

    const meta = getSchoolMeta(ctx.tenantId);
    const { transactionReference, paymentDate, note, receipt, idempotencyKey } = req.body || {};

    try {
      const created = subService.submitPaymentRequest({
        applicationId: 'm2-schools',
        organizationId: ctx.tenantId,
        organizationName: meta.name,
        actor: {
          id: ctx.user.id,
          fullName: ctx.user.fullName,
          role: ctx.user.role,
          email: ctx.user.email,
        },
        transactionReference: String(transactionReference || ''),
        paymentDate: String(paymentDate || ''),
        note: note ? String(note) : undefined,
        receipt:
          receipt && receipt.base64Data && receipt.mimeType
            ? {
                base64Data: String(receipt.base64Data),
                mimeType: String(receipt.mimeType),
                originalFilename: String(receipt.originalFilename || 'receipt'),
              }
            : null,
        idempotencyKey: idempotencyKey ? String(idempotencyKey) : undefined,
      });

      authService.logAuditEvent({
        tenantId: ctx.tenantId,
        actorId: ctx.user.id,
        actorName: ctx.user.fullName,
        actorRole: ctx.user.role,
        action: 'subscription:payment_request_submitted',
        targetType: 'subscription_payment',
        targetId: created.id,
        details: `Submitted manual bank transfer proof (${created.transactionReference}) for ${created.currency} ${created.amount}.`,
        severity: 'info',
      });

      res.status(201).json({
        success: true,
        request: {
          ...created,
          receipt: created.receipt
            ? {
                originalFilename: created.receipt.originalFilename,
                mimeType: created.receipt.mimeType,
                sizeBytes: created.receipt.sizeBytes,
                uploadedAt: created.receipt.uploadedAt,
              }
            : null,
        },
      });
    } catch (err: any) {
      const msg = String(err?.message || 'Failed to submit payment request.');
      const status = msg.startsWith('DUPLICATE:') ? 409 : 400;
      res.status(status).json({ success: false, error: msg });
    }
  });

  /**
   * GET /api/subscriptions/receipts/:requestId
   * Authenticated receipt preview/download for Super Admin or owning School Admin ONLY.
   */
  router.get('/receipts/:requestId', (req: Request, res: Response) => {
    const ctx = resolveAuth(req, res, ['super_admin', 'school_admin']);
    if (!ctx) return;

    try {
      const file = subService.readReceiptFile(
        req.params.requestId,
        { id: ctx.user.id, fullName: ctx.user.fullName, role: ctx.user.role },
        ctx.user.allowedTenantIds
      );
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${file.filename.replace(/["\r\n]/g, '_')}"`
      );
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(file.buffer);
    } catch (err: any) {
      const msg = String(err?.message || 'Receipt unavailable.');
      const status = msg.startsWith('FORBIDDEN:') ? 403 : 404;
      res.status(status).json({ success: false, error: msg });
    }
  });

  // =========================================================================
  // SUPER ADMIN EXCLUSIVE ROUTES
  // =========================================================================

  /**
   * GET /api/subscriptions/admin/overview
   */
  router.get('/admin/overview', (req: Request, res: Response) => {
    const ctx = resolveAuth(req, res, ['super_admin']);
    if (!ctx) return;

    const appFilterRaw = String(req.query.applicationId || 'all').trim().toLowerCase();
    const appFilter: M2ApplicationId | 'all' =
      appFilterRaw === 'all' ? 'all' : parseAppId(appFilterRaw);
    const schools = schoolService.getAllSchools().map((s) => ({
      id: s.id,
      name: s.name,
      createdAt: (s as any).createdAt,
    }));
    const overview = subService.getSuperAdminOverview(appFilter, schools);
    res.json({ success: true, ...overview });
  });

  /**
   * PUT /api/subscriptions/admin/config
   */
  router.put('/admin/config', requireCsrf, (req: Request, res: Response) => {
    const ctx = resolveAuth(req, res, ['super_admin']);
    if (!ctx) return;

    const applicationId = parseAppId(req.body?.applicationId);
    try {
      const updated = subService.updateConfig(
        applicationId,
        {
          annualPrice: req.body?.annualPrice,
          currency: req.body?.currency,
          bankDetails: req.body?.bankDetails,
          superAdminContactEmail: req.body?.superAdminContactEmail,
          superAdminContactPhone: req.body?.superAdminContactPhone,
        },
        {
          id: ctx.user.id,
          fullName: ctx.user.fullName,
          role: ctx.user.role,
          email: ctx.user.email,
        }
      );

      authService.logAuditEvent({
        tenantId: 'system',
        actorId: ctx.user.id,
        actorName: ctx.user.fullName,
        actorRole: ctx.user.role,
        action: 'subscription:config_updated',
        targetType: 'subscription_config',
        targetId: applicationId,
        details: `Updated annual plan configuration for ${applicationId} (${updated.currency} ${updated.annualPrice}).`,
        severity: 'security',
      });

      res.json({ success: true, config: updated });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || 'Failed to update configuration.' });
    }
  });

  /**
   * POST /api/subscriptions/admin/requests/:requestId/approve
   */
  router.post('/admin/requests/:requestId/approve', requireCsrf, (req: Request, res: Response) => {
    const ctx = resolveAuth(req, res, ['super_admin']);
    if (!ctx) return;

    try {
      const result = subService.approvePaymentRequest(req.params.requestId, {
        id: ctx.user.id,
        fullName: ctx.user.fullName,
        role: ctx.user.role,
        email: ctx.user.email,
      });

      authService.logAuditEvent({
        tenantId: result.subscription.organizationId,
        actorId: ctx.user.id,
        actorName: ctx.user.fullName,
        actorRole: ctx.user.role,
        action: 'subscription:payment_approved',
        targetType: 'subscription_payment',
        targetId: result.request.id,
        details: `Approved payment ref ${result.request.transactionReference}. Active until ${result.subscription.expiryDate}.`,
        severity: 'security',
      });

      res.json({ success: true, ...result });
    } catch (err: any) {
      const msg = String(err?.message || 'Approval failed.');
      const status =
        msg.startsWith('DUPLICATE:') || msg.startsWith('CONFLICT:')
          ? 409
          : msg.startsWith('NOT_FOUND:')
          ? 404
          : msg.startsWith('FORBIDDEN:')
          ? 403
          : 400;
      res.status(status).json({ success: false, error: msg });
    }
  });

  /**
   * POST /api/subscriptions/admin/requests/:requestId/reject
   */
  router.post('/admin/requests/:requestId/reject', requireCsrf, (req: Request, res: Response) => {
    const ctx = resolveAuth(req, res, ['super_admin']);
    if (!ctx) return;

    try {
      const rejected = subService.rejectPaymentRequest(
        req.params.requestId,
        String(req.body?.reason || ''),
        {
          id: ctx.user.id,
          fullName: ctx.user.fullName,
          role: ctx.user.role,
          email: ctx.user.email,
        }
      );

      authService.logAuditEvent({
        tenantId: rejected.organizationId,
        actorId: ctx.user.id,
        actorName: ctx.user.fullName,
        actorRole: ctx.user.role,
        action: 'subscription:payment_rejected',
        targetType: 'subscription_payment',
        targetId: rejected.id,
        details: `Rejected payment ref ${rejected.transactionReference}: ${rejected.rejectionReason}`,
        severity: 'warning',
      });

      res.json({ success: true, request: rejected });
    } catch (err: any) {
      const msg = String(err?.message || 'Rejection failed.');
      const status = msg.startsWith('DUPLICATE:')
        ? 409
        : msg.startsWith('NOT_FOUND:')
        ? 404
        : 400;
      res.status(status).json({ success: false, error: msg });
    }
  });

  /**
   * POST /api/subscriptions/admin/organizations/:orgId/activate-or-renew
   */
  router.post(
    '/admin/organizations/:orgId/activate-or-renew',
    requireCsrf,
    (req: Request, res: Response) => {
      const ctx = resolveAuth(req, res, ['super_admin']);
      if (!ctx) return;

      const applicationId = parseAppId(req.body?.applicationId);
      const orgId = req.params.orgId;
      const meta = getSchoolMeta(orgId);

      try {
        const subscription = subService.directActivateOrRenew({
          applicationId,
          organizationId: orgId,
          organizationName: String(req.body?.organizationName || meta.name),
          actor: {
            id: ctx.user.id,
            fullName: ctx.user.fullName,
            role: ctx.user.role,
            email: ctx.user.email,
          },
          note: req.body?.note ? String(req.body.note) : undefined,
          idempotencyKey: req.body?.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
        });

        authService.logAuditEvent({
          tenantId: orgId,
          actorId: ctx.user.id,
          actorName: ctx.user.fullName,
          actorRole: ctx.user.role,
          action: 'subscription:direct_renew_or_activate',
          targetType: 'subscription',
          targetId: subscription.id,
          details: `Direct activation/renewal completed for ${subscription.organizationName}. Expiry: ${subscription.expiryDate}.`,
          severity: 'security',
        });

        res.json({ success: true, subscription });
      } catch (err: any) {
        res.status(400).json({ success: false, error: err?.message || 'Activation failed.' });
      }
    }
  );

  return router;
}
