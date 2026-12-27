/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Express Router for M2 Schools Operational Modules (MOD-15 to MOD-23)
 * Enforces server-side authentication, CSRF validation, strict RBAC, and tenant isolation.
 */

import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { ServerAuthService } from './auth-service.ts';
import { ServerSchoolService } from './school-service.ts';
import { serverIdentityService } from './identity-service.ts';
import {
  SchoolOperationsStore,
  gradeFromPct,
  OpsCbtQuestion,
  OpsTimetableSlot,
} from './school-operations-store.ts';
import { UniversalSubscriptionService } from './subscription-service.ts';
import { getSubscriptionAdapter } from '../core/subscription-engine.ts';
import type { AuthUser, UserRole } from '../core/types.ts';

interface AuthedContext {
  user: AuthUser;
  tenantId: string;
}

export function createSchoolOperationsRouter(
  authService: ServerAuthService,
  schoolService: ServerSchoolService,
  requireCsrf: (req: Request, res: Response, next: NextFunction) => void
): Router {
  const router = Router();
  const store = SchoolOperationsStore.getInstance();

  const resolveAuth = (
    req: Request,
    res: Response,
    allowedRoles?: UserRole[]
  ): AuthedContext | null => {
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
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      res.status(403).json({
        success: false,
        error: `Forbidden: Role '${user.role}' is not authorized for this module.`,
      });
      return null;
    }
    const requestedTenant = String(req.query.tenantId || req.body?.tenantId || session.schoolId || '');
    const tenantId = requestedTenant || session.schoolId;
    if (user.role !== 'super_admin' && !user.allowedTenantIds.includes(tenantId)) {
      res.status(403).json({
        success: false,
        error: 'Cross-tenant access denied.',
      });
      return null;
    }
    // Enforce Universal Annual Subscription restriction ONLY for organization administrators (school_admin)
    // Ordinary authorized users (teacher, student, school_oos, etc.) continue uninterrupted.
    const adapter = getSubscriptionAdapter('m2-schools');
    if (adapter && adapter.adminRoles.includes(user.role)) {
      const school = schoolService.getSchoolById(tenantId);
      const { evaluated } = UniversalSubscriptionService.getInstance().evaluateAndSyncOrganization(
        'm2-schools',
        tenantId,
        school?.name || tenantId,
        new Date(),
        (school as any)?.createdAt
      );
      const decision = adapter.mapAccessDecision(user.role, evaluated);
      if (!decision.allowed) {
        res.status(402).json({
          success: false,
          code: 'SUBSCRIPTION_RESTRICTED',
          redirectToRecoveryPortal: true,
          error: decision.reason || 'Administrator access is paused pending annual subscription renewal.',
        });
        return null;
      }
    }
    return { user, tenantId };
  };

  const getSchoolName = (tenantId: string): string => {
    return schoolService.getSchoolById(tenantId)?.name || tenantId;
  };

  const getSchoolPrefix = (tenantId: string): string => {
    return serverIdentityService.getSchoolPrefix(tenantId, getSchoolName(tenantId));
  };

  const nextUid = (tenantId: string, entityCode: string, year?: number): string => {
    return store.nextSerialUid(tenantId, getSchoolPrefix(tenantId), entityCode, year);
  };

  // Live UID Hierarchy overview for the authenticated school
  router.get('/uid-hierarchy', (req, res) => {
    const ctx = resolveAuth(req, res);
    if (!ctx) return;
    const prefix = getSchoolPrefix(ctx.tenantId);
    const year = new Date().getFullYear();
    res.json({
      success: true,
      tenantId: ctx.tenantId,
      schoolName: getSchoolName(ctx.tenantId),
      schoolPrefix: prefix,
      year,
      formats: {
        schoolAdmin: `ADM-${prefix}-${year}-001`,
        student: `${prefix}-${year}-001`,
        teacherStaff: `${prefix}-STF-${year}-001`,
        guardian: `${prefix}-GRD-${year}-001`,
        expense: `${prefix}-EXP-${year}-001`,
        payroll: `${prefix}-PSL-${year}-001`,
        leaveRequest: `${prefix}-LVR-${year}-001`,
        cbtExam: `${prefix}-CBT-${year}-001`,
        cbtSubmission: `${prefix}-SUB-${year}-001`,
        timetable: `${prefix}-TT-${year}-001`,
        whatsappAlert: `${prefix}-WA-${year}-001`,
        inventory: `${prefix}-INV-${year}-001`,
        hostelRoom: `${prefix}-HRM-${year}-001`,
        hostelReceipt: `${prefix}-HST-${year}-001`,
        paymentRef: `${prefix}-PAY-${year}-001`,
        schoolOos: `${prefix}-OOS-${year}-001`,
        request: `${prefix}-REQ-${year}-001`,
        procurement: `${prefix}-PRC-${year}-001`,
        maintenance: `${prefix}-MNT-${year}-001`,
        activity: `${prefix}-ACT-${year}-001`,
      },
      counters: store.getSerialSummary(ctx.tenantId),
    });
  });

  const audit = (
    ctx: AuthedContext,
    action: string,
    targetType: string,
    targetId: string,
    details: string,
    severity: 'info' | 'warning' | 'security' = 'info'
  ) => {
    authService.logAuditEvent({
      tenantId: ctx.tenantId,
      actorId: ctx.user.id,
      actorName: ctx.user.fullName,
      actorRole: ctx.user.role,
      action,
      targetType: targetType as any,
      targetId,
      details,
      severity,
    });
  };

  // =========================================================================
  // MOD-15: Parent & Guardian Portal (School Admin & Student ONLY)
  // =========================================================================
  router.get('/guardians', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'student']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const records =
      ctx.user.role === 'student'
        ? state.guardians.filter(
            (g) =>
              g.studentId === ctx.user.id ||
              (ctx.user.admissionNumber && g.admissionNumber === ctx.user.admissionNumber) ||
              (ctx.user.studentId && g.studentId === ctx.user.studentId)
          )
        : state.guardians;
    res.json({ success: true, guardians: records });
  });

  router.post('/guardians', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const guardianName = String(req.body?.guardianName || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const studentName = String(req.body?.studentName || '').trim();
    if (!guardianName || !phone || !studentName) {
      res.status(400).json({ success: false, error: 'Guardian name, phone, and student name are required.' });
      return;
    }
    const now = new Date().toISOString();
    const record = {
      id: nextUid(ctx.tenantId, 'GRD'),
      tenantId: ctx.tenantId,
      studentId: String(req.body?.studentId || '').trim() || `STU-${crypto.randomBytes(3).toString('hex')}`,
      studentName,
      admissionNumber: String(req.body?.admissionNumber || '').trim(),
      classLevel: String(req.body?.classLevel || '').trim(),
      guardianName,
      relationship: String(req.body?.relationship || 'Parent').trim(),
      phone,
      email: String(req.body?.email || '').trim() || undefined,
      address: String(req.body?.address || '').trim() || undefined,
      isEmergencyContact: req.body?.isEmergencyContact !== false,
      notes: String(req.body?.notes || '').trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    const state = store.getTenant(ctx.tenantId);
    state.guardians.unshift(record);
    store.save();
    audit(ctx, 'guardian:created', 'guardian', record.id, `Linked guardian ${guardianName} to student ${studentName}.`);
    res.status(201).json({ success: true, guardian: record });
  });

  router.delete('/guardians/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const before = state.guardians.length;
    state.guardians = state.guardians.filter((g) => g.id !== req.params.id);
    if (state.guardians.length === before) {
      res.status(404).json({ success: false, error: 'Guardian link not found.' });
      return;
    }
    store.save();
    audit(ctx, 'guardian:deleted', 'guardian', req.params.id, 'Removed guardian link.');
    res.json({ success: true });
  });

  // =========================================================================
  // MOD-16: Expenses & Budgeting (Reassigned to SCHOOL_OOS; School Admin retains oversight/approval/budget/delete)
  // =========================================================================
  router.get('/expenses', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    res.json({
      success: true,
      expenses: state.expenses,
      expenseBudgetMonthly: state.expenseBudgetMonthly,
    });
  });

  router.put('/expenses/budget', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const budget = Number(req.body?.expenseBudgetMonthly);
    if (!Number.isFinite(budget) || budget < 0) {
      res.status(400).json({ success: false, error: 'Valid positive monthly budget amount required.' });
      return;
    }
    const state = store.getTenant(ctx.tenantId);
    state.expenseBudgetMonthly = budget;
    store.save();
    audit(ctx, 'expense:budget_updated', 'expense', ctx.tenantId, `Updated monthly expense budget to ${budget}.`);
    res.json({ success: true, expenseBudgetMonthly: budget });
  });

  router.post('/expenses', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos']);
    if (!ctx) return;
    const title = String(req.body?.title || '').trim();
    const amount = Number(req.body?.amount);
    const vendor = String(req.body?.vendor || '').trim();
    if (!title || !Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ success: false, error: 'Expense title and positive amount are required.' });
      return;
    }
    const validCategories = ['Utilities', 'Maintenance', 'Supplies', 'Salaries', 'Academic', 'Events', 'Other'];
    const category = validCategories.includes(req.body?.category) ? req.body.category : 'Other';
    const validMethods = ['Cash', 'Bank Transfer', 'POS', 'Mobile Money'];
    const paymentMethod = validMethods.includes(req.body?.paymentMethod) ? req.body.paymentMethod : 'Bank Transfer';
    const onBehalfOfName = String(req.body?.onBehalfOfName || '').trim() || undefined;
    const department = String(req.body?.department || '').trim() || undefined;
    const now = new Date().toISOString();

    // SECURITY: School OOS cannot self-approve expenses — forced server-side to 'pending'
    const isOos = ctx.user.role === 'school_oos';
    if (isOos && req.body?.status === 'approved') {
      audit(
        ctx,
        'expense:self_approval_blocked',
        'expense',
        ctx.tenantId,
        `Blocked self-approval attempt by School OOS (${ctx.user.fullName}) on new expense '${title}' (${amount}). Saved as pending.`,
        'security'
      );
    }
    const enforcedStatus: 'approved' | 'pending' = isOos
      ? 'pending'
      : req.body?.status === 'pending'
      ? 'pending'
      : 'approved';

    const record = {
      id: nextUid(ctx.tenantId, 'EXP'),
      reference: nextUid(ctx.tenantId, 'EXR'),
      tenantId: ctx.tenantId,
      title,
      category,
      amount,
      vendor: vendor || 'School Vendor',
      date: String(req.body?.date || now.slice(0, 10)),
      status: enforcedStatus,
      paymentMethod,
      notes: String(req.body?.notes || '').trim() || undefined,
      recordedBy: ctx.user.fullName,
      recordedById: ctx.user.id,
      recordedByRole: ctx.user.role,
      onBehalfOfName,
      department,
      submittedForApprovalAt: enforcedStatus === 'pending' ? now : undefined,
      approvedById: enforcedStatus === 'approved' ? ctx.user.id : undefined,
      approvedByName: enforcedStatus === 'approved' ? ctx.user.fullName : undefined,
      approvedAt: enforcedStatus === 'approved' ? now : undefined,
      updatedAt: now,
      createdAt: now,
    };
    const state = store.getTenant(ctx.tenantId);
    state.expenses.unshift(record);
    store.save();
    const behalfNote = onBehalfOfName || department ? ` [On behalf of: ${onBehalfOfName || 'N/A'}${department ? ` / ${department}` : ''}]` : '';
    audit(
      ctx,
      isOos ? 'expense:submitted_for_approval' : 'expense:recorded',
      'expense',
      record.reference,
      `Recorded expense '${title}' (${amount}, status=${enforcedStatus})${behalfNote}.`
    );
    res.status(201).json({ success: true, expense: record });
  });

  router.patch('/expenses/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const target = state.expenses.find((e) => e.id === req.params.id);
    if (!target) {
      res.status(404).json({ success: false, error: 'Expense record not found.' });
      return;
    }
    if (ctx.user.role === 'school_oos' && target.status === 'approved') {
      res.status(403).json({
        success: false,
        error: 'Forbidden: Approved expenses cannot be modified by School OOS.',
      });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) target.title = req.body.title.trim();
    if (req.body?.amount !== undefined) {
      const nextAmount = Number(req.body.amount);
      if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
        res.status(400).json({ success: false, error: 'Amount must be a positive number.' });
        return;
      }
      target.amount = nextAmount;
    }
    const validCategories = ['Utilities', 'Maintenance', 'Supplies', 'Salaries', 'Academic', 'Events', 'Other'];
    if (validCategories.includes(req.body?.category)) target.category = req.body.category;
    const validMethods = ['Cash', 'Bank Transfer', 'POS', 'Mobile Money'];
    if (validMethods.includes(req.body?.paymentMethod)) target.paymentMethod = req.body.paymentMethod;
    if (typeof req.body?.vendor === 'string') target.vendor = req.body.vendor.trim() || 'School Vendor';
    if (typeof req.body?.date === 'string' && req.body.date.trim()) target.date = req.body.date.trim();
    if (typeof req.body?.notes === 'string') target.notes = req.body.notes.trim() || undefined;
    if (typeof req.body?.onBehalfOfName === 'string') target.onBehalfOfName = req.body.onBehalfOfName.trim() || undefined;
    if (typeof req.body?.department === 'string') target.department = req.body.department.trim() || undefined;
    if (req.body?.submitForApproval === true && target.status === 'rejected') {
      target.status = 'pending';
      target.submittedForApprovalAt = new Date().toISOString();
    }
    target.updatedAt = new Date().toISOString();
    store.save();
    audit(
      ctx,
      'expense:updated',
      'expense',
      target.reference,
      `Updated expense '${target.title}' (${target.amount})${target.onBehalfOfName || target.department ? ` [On behalf of: ${target.onBehalfOfName || 'N/A'}${target.department ? ` / ${target.department}` : ''}]` : ''}.`
    );
    res.json({ success: true, expense: target });
  });

  router.patch('/expenses/:id/status', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const status = req.body?.status;
    if (!['approved', 'pending', 'rejected'].includes(status)) {
      res.status(400).json({ success: false, error: 'Invalid status.' });
      return;
    }
    const state = store.getTenant(ctx.tenantId);
    const target = state.expenses.find((e) => e.id === req.params.id);
    if (!target) {
      res.status(404).json({ success: false, error: 'Expense record not found.' });
      return;
    }
    // SECURITY: Prevent self-approval of pending expenses by the same creator
    if (status === 'approved' && target.status === 'pending' && target.recordedById && target.recordedById === ctx.user.id) {
      audit(
        ctx,
        'expense:self_approval_blocked',
        'expense',
        target.reference,
        `Blocked self-approval attempt by ${ctx.user.fullName} on own pending expense ${target.reference}.`,
        'security'
      );
      res.status(403).json({
        success: false,
        error: 'Self-approval is forbidden: another authorized School Administrator must approve this pending expense.',
      });
      return;
    }
    target.status = status;
    target.updatedAt = new Date().toISOString();
    if (status === 'approved') {
      target.approvedById = ctx.user.id;
      target.approvedByName = ctx.user.fullName;
      target.approvedAt = target.updatedAt;
    }
    store.save();
    audit(ctx, 'expense:status_updated', 'expense', target.reference, `Expense status changed to ${status} by ${ctx.user.fullName}.`);
    res.json({ success: true, expense: target });
  });

  router.delete('/expenses/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const before = state.expenses.length;
    state.expenses = state.expenses.filter((e) => e.id !== req.params.id);
    if (state.expenses.length === before) {
      res.status(404).json({ success: false, error: 'Expense record not found.' });
      return;
    }
    store.save();
    audit(ctx, 'expense:deleted', 'expense', req.params.id, `Deleted expense record ${req.params.id}.`, 'warning');
    res.json({ success: true });
  });

  // =========================================================================
  // MOD-17: Staff Payroll & Leave Management (School Admin & Teacher ONLY)
  // =========================================================================
  const formatStaffRoleTitle = (role: string): string => {
    const labels: Record<string, string> = {
      school_admin: 'School Administrator',
      head_teacher: 'Head Teacher',
      teacher: 'Teacher',
      school_oos: 'School Operations Officer (OOS)',
      bursar: 'Bursar',
      registrar: 'Registrar',
      clerk: 'Clerk',
    };
    return labels[role] || role.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
  };

  router.get('/payroll/sheet', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;

    const state = store.getTenant(ctx.tenantId);
    const savedRows = Array.isArray(state.payrollSheet) ? state.payrollSheet : [];
    const savedByUserId = new Map<string, (typeof savedRows)[number]>();
    savedRows.forEach((row) => {
      if (row.staffUserId) savedByUserId.set(row.staffUserId, row);
    });

    const tenantStaff = authService
      .getUsersByTenant(ctx.tenantId)
      .filter((u) => u.role !== 'student' && u.role !== 'super_admin');

    const nowIso = new Date().toISOString();
    const syncedRows = tenantStaff.map((u) => {
      const prev = savedByUserId.get(u.id);
      const profileBankName = String(u.bankName || '').trim();
      const profileAccountNo = String(u.bankAccountNumber || '').trim();
      const profileAccountName = String(u.bankAccountName || '').trim();
      return {
        id: prev?.id || `row-${u.id}`,
        staffUserId: u.id,
        staffId: u.staffId || u.schoolId || u.username,
        staffName: prev?.staffName?.trim() || u.fullName,
        jobTitle: prev?.jobTitle?.trim() || formatStaffRoleTitle(u.role),
        role: u.role,
        bankName: profileBankName || prev?.bankName || '',
        bankAccountNumber: profileAccountNo || prev?.bankAccountNumber || '',
        bankAccountName: profileAccountName || prev?.bankAccountName || '',
        // Salary stays intentionally empty ('') until School Admin enters it
        salary: prev?.salary !== undefined ? String(prev.salary) : '',
        paymentDate: prev?.paymentDate ? String(prev.paymentDate) : '',
        isCustom: false,
        updatedAt: prev?.updatedAt || nowIso,
      };
    });

    const customRows = savedRows.filter((r) => r.isCustom || (!r.staffUserId && !syncedRows.some((s) => s.id === r.id)));
    const rows = [...syncedRows, ...customRows];

    res.json({
      success: true,
      rows,
      stats: {
        totalStaff: rows.length,
        withBankDetails: rows.filter((r) => Boolean(r.bankName.trim() && r.bankAccountNumber.trim())).length,
        salarySetCount: rows.filter((r) => r.salary.trim() !== '' && Number(r.salary) >= 0).length,
      },
    });
  });

  router.put('/payroll/sheet', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;

    const rawRows = req.body?.rows;
    if (!Array.isArray(rawRows)) {
      res.status(400).json({ success: false, error: 'rows must be an array.' });
      return;
    }
    if (rawRows.length > 500) {
      res.status(400).json({ success: false, error: 'Payroll sheet cannot exceed 500 staff rows.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const validTenantUserIds = new Set(
      authService
        .getUsersByTenant(ctx.tenantId)
        .filter((u) => u.role !== 'student' && u.role !== 'super_admin')
        .map((u) => u.id)
    );

    const sanitized = rawRows.map((item: any, idx: number) => {
      const staffUserIdRaw = item?.staffUserId ? String(item.staffUserId).trim() : undefined;
      // Ensure referenced staffUserId actually belongs to this tenant (no cross-tenant injection)
      const safeStaffUserId =
        staffUserIdRaw && validTenantUserIds.has(staffUserIdRaw) ? staffUserIdRaw : undefined;

      const rawSalary = String(item?.salary ?? '').replace(/,/g, '').trim();
      let cleanSalary = '';
      if (rawSalary !== '') {
        const parsed = Number(rawSalary);
        if (Number.isFinite(parsed) && parsed >= 0) {
          cleanSalary = String(parsed);
        }
      }

      const rawDate = String(item?.paymentDate ?? '').trim();
      const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';

      return {
        id: String(item?.id || `custom-${Date.now()}-${idx}`).trim().slice(0, 80),
        staffUserId: safeStaffUserId,
        staffId: item?.staffId ? String(item.staffId).trim().slice(0, 64) : undefined,
        staffName: String(item?.staffName || '').trim().slice(0, 120),
        jobTitle: String(item?.jobTitle || '').trim().slice(0, 120),
        role: String(item?.role || 'staff').trim().slice(0, 48),
        bankName: String(item?.bankName || '').trim().slice(0, 120),
        bankAccountNumber: String(item?.bankAccountNumber || '')
          .replace(/[^\dA-Za-z\s-]/g, '')
          .trim()
          .slice(0, 34),
        bankAccountName: item?.bankAccountName
          ? String(item.bankAccountName).trim().slice(0, 120)
          : undefined,
        salary: cleanSalary,
        paymentDate: cleanDate,
        isCustom: !safeStaffUserId,
        updatedAt: nowIso,
      };
    });

    const filtered = sanitized.filter((r) => r.staffName.length > 0 || r.staffUserId);
    const state = store.getTenant(ctx.tenantId);
    state.payrollSheet = filtered;
    store.save();

    audit(
      ctx,
      'payroll:sheet_saved',
      'payroll',
      ctx.tenantId,
      `Saved payroll sheet with ${filtered.length} staff rows.`
    );

    res.json({
      success: true,
      rows: filtered,
      stats: {
        totalStaff: filtered.length,
        withBankDetails: filtered.filter((r) => Boolean(r.bankName.trim() && r.bankAccountNumber.trim())).length,
        salarySetCount: filtered.filter((r) => r.salary.trim() !== '' && Number(r.salary) >= 0).length,
      },
    });
  });

  router.get('/payroll', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'teacher']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const isTeacher = ctx.user.role === 'teacher';
    const payslips = isTeacher
      ? state.payroll.filter(
          (p) =>
            p.staffUserId === ctx.user.id ||
            (ctx.user.staffId && p.staffId.toLowerCase() === ctx.user.staffId.toLowerCase()) ||
            p.staffName.toLowerCase() === ctx.user.fullName.toLowerCase()
        )
      : state.payroll;
    const leaveRequests = isTeacher
      ? state.leaveRequests.filter((l) => l.staffUserId === ctx.user.id)
      : state.leaveRequests;
    res.json({ success: true, payroll: payslips, leaveRequests });
  });

  router.post('/payroll', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const staffName = String(req.body?.staffName || '').trim();
    const staffId = String(req.body?.staffId || '').trim();
    const month = String(req.body?.month || new Date().toISOString().slice(0, 7));
    const basicSalary = Number(req.body?.basicSalary);
    const allowances = Math.max(0, Number(req.body?.allowances) || 0);
    const deductions = Math.max(0, Number(req.body?.deductions) || 0);
    if (!staffName || !Number.isFinite(basicSalary) || basicSalary <= 0) {
      res.status(400).json({ success: false, error: 'Staff name and valid basic salary are required.' });
      return;
    }
    const netPay = Math.max(0, basicSalary + allowances - deductions);
    const status = req.body?.status === 'paid' ? 'paid' : 'pending';
    const record = {
      id: nextUid(ctx.tenantId, 'PAY'),
      reference: nextUid(ctx.tenantId, 'PSL'),
      tenantId: ctx.tenantId,
      staffId: staffId || nextUid(ctx.tenantId, 'STF'),
      staffName,
      staffUserId: req.body?.staffUserId ? String(req.body.staffUserId) : undefined,
      roleLabel: String(req.body?.roleLabel || 'Teacher').trim(),
      month,
      basicSalary,
      allowances,
      deductions,
      netPay,
      status: status as 'paid' | 'pending',
      paidAt: status === 'paid' ? new Date().toISOString() : undefined,
      notes: String(req.body?.notes || '').trim() || undefined,
      createdBy: ctx.user.fullName,
      createdAt: new Date().toISOString(),
    };
    const state = store.getTenant(ctx.tenantId);
    state.payroll.unshift(record);
    store.save();
    audit(ctx, 'payroll:created', 'payroll', record.reference, `Created payslip for ${staffName} (${month}, net ${netPay}).`);
    res.status(201).json({ success: true, payslip: record });
  });

  router.patch('/payroll/:id/mark-paid', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const target = state.payroll.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ success: false, error: 'Payslip not found.' });
      return;
    }
    target.status = 'paid';
    target.paidAt = new Date().toISOString();
    store.save();
    audit(ctx, 'payroll:paid', 'payroll', target.reference, `Marked payslip for ${target.staffName} as paid.`);
    res.json({ success: true, payslip: target });
  });

  router.post('/leave', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'teacher']);
    if (!ctx) return;
    const startDate = String(req.body?.startDate || '').trim();
    const endDate = String(req.body?.endDate || '').trim();
    const reason = String(req.body?.reason || '').trim();
    if (!startDate || !endDate || !reason) {
      res.status(400).json({ success: false, error: 'Start date, end date, and reason are required.' });
      return;
    }
    const validTypes = ['Annual', 'Sick', 'Personal', 'Emergency', 'Study'];
    const leaveType = validTypes.includes(req.body?.leaveType) ? req.body.leaveType : 'Personal';
    const record = {
      id: nextUid(ctx.tenantId, 'LVR'),
      tenantId: ctx.tenantId,
      staffUserId: ctx.user.id,
      staffId: ctx.user.staffId || ctx.user.username,
      staffName: ctx.user.fullName,
      leaveType,
      startDate,
      endDate,
      reason,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    const state = store.getTenant(ctx.tenantId);
    state.leaveRequests.unshift(record);
    store.save();
    audit(ctx, 'payroll:leave_requested', 'payroll', record.id, `${ctx.user.fullName} requested ${leaveType} leave (${startDate} to ${endDate}).`);
    res.status(201).json({ success: true, leaveRequest: record });
  });

  router.patch('/leave/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const status = req.body?.status;
    if (!['approved', 'rejected'].includes(status)) {
      res.status(400).json({ success: false, error: 'Status must be approved or rejected.' });
      return;
    }
    const state = store.getTenant(ctx.tenantId);
    const target = state.leaveRequests.find((l) => l.id === req.params.id);
    if (!target) {
      res.status(404).json({ success: false, error: 'Leave request not found.' });
      return;
    }
    target.status = status;
    target.reviewedBy = ctx.user.fullName;
    target.reviewedAt = new Date().toISOString();
    target.reviewNote = String(req.body?.reviewNote || '').trim() || undefined;
    store.save();
    audit(ctx, `payroll:leave_${status}`, 'payroll', target.id, `${status} leave request for ${target.staffName}.`);
    res.json({ success: true, leaveRequest: target });
  });

  // =========================================================================
  // MOD-19: CBT Exams & Homework (Visible to ALL roles)
  // =========================================================================
  router.get('/cbt', (req, res) => {
    const ctx = resolveAuth(req, res);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const isAuthor = ['school_admin', 'teacher', 'head_teacher'].includes(ctx.user.role);
    const isStudent = ctx.user.role === 'student';

    const exams = state.cbtExams
      .filter((exam) => isAuthor || exam.isPublished)
      .map((exam) => {
        if (!isStudent) return exam;
        const mySub = state.cbtSubmissions.find(
          (s) => s.examId === exam.id && s.studentUserId === ctx.user.id
        );
        // Hide answer key until student has submitted
        return {
          ...exam,
          questions: exam.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options,
            marks: q.marks,
            correctIndex: mySub ? q.correctIndex : -1,
          })),
        };
      });

    const submissions = isStudent
      ? state.cbtSubmissions.filter((s) => s.studentUserId === ctx.user.id)
      : state.cbtSubmissions;

    res.json({ success: true, exams, submissions });
  });

  router.post('/cbt', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'teacher', 'head_teacher']);
    if (!ctx) return;
    const title = String(req.body?.title || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const classLevel = String(req.body?.classLevel || 'All Classes').trim();
    const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];
    if (!title || !subject || rawQuestions.length === 0) {
      res.status(400).json({ success: false, error: 'Title, subject, and at least one question are required.' });
      return;
    }
    const questions: OpsCbtQuestion[] = rawQuestions.map((q: any, idx: number) => {
      const opts = Array.isArray(q?.options) ? q.options : ['', '', '', ''];
      return {
        id: `Q-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
        prompt: String(q?.prompt || '').trim(),
        options: [
          String(opts[0] || '').trim(),
          String(opts[1] || '').trim(),
          String(opts[2] || '').trim(),
          String(opts[3] || '').trim(),
        ],
        correctIndex: Math.min(3, Math.max(0, Number(q?.correctIndex) || 0)),
        marks: Math.max(1, Number(q?.marks) || 1),
      };
    }).filter((q: OpsCbtQuestion) => q.prompt.length > 0 && q.options.every((o) => o.length > 0));

    if (questions.length === 0) {
      res.status(400).json({ success: false, error: 'Each question must have a prompt and all 4 options filled in.' });
      return;
    }

    const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
    const examKind = ['CBT Exam', 'Quiz', 'Homework'].includes(req.body?.examKind) ? req.body.examKind : 'CBT Exam';
    const exam = {
      id: nextUid(ctx.tenantId, 'CBT'),
      reference: nextUid(ctx.tenantId, 'EXM'),
      tenantId: ctx.tenantId,
      title,
      examKind,
      subject,
      classLevel,
      durationMinutes: Math.max(1, Number(req.body?.durationMinutes) || 20),
      dueDate: String(req.body?.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)),
      instructions: String(req.body?.instructions || '').trim() || undefined,
      isPublished: req.body?.isPublished !== false,
      questions,
      totalMarks,
      createdById: ctx.user.id,
      createdByName: ctx.user.fullName,
      createdAt: new Date().toISOString(),
    };
    const state = store.getTenant(ctx.tenantId);
    state.cbtExams.unshift(exam);
    store.save();
    audit(ctx, 'cbt:created', 'cbt', exam.reference, `Created ${examKind} '${title}' (${subject}, ${questions.length} questions).`);
    res.status(201).json({ success: true, exam });
  });

  router.patch('/cbt/:id/publish', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'teacher', 'head_teacher']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const exam = state.cbtExams.find((e) => e.id === req.params.id);
    if (!exam) {
      res.status(404).json({ success: false, error: 'Exam not found.' });
      return;
    }
    exam.isPublished = Boolean(req.body?.isPublished);
    store.save();
    res.json({ success: true, exam });
  });

  router.delete('/cbt/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'teacher', 'head_teacher']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const before = state.cbtExams.length;
    state.cbtExams = state.cbtExams.filter((e) => e.id !== req.params.id);
    if (state.cbtExams.length === before) {
      res.status(404).json({ success: false, error: 'Exam not found.' });
      return;
    }
    state.cbtSubmissions = state.cbtSubmissions.filter((s) => s.examId !== req.params.id);
    store.save();
    res.json({ success: true });
  });

  router.post('/cbt/:id/submit', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['student']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const exam = state.cbtExams.find((e) => e.id === req.params.id && e.isPublished);
    if (!exam) {
      res.status(404).json({ success: false, error: 'Published exam not found.' });
      return;
    }
    const existing = state.cbtSubmissions.find(
      (s) => s.examId === exam.id && s.studentUserId === ctx.user.id
    );
    if (existing) {
      res.status(409).json({ success: false, error: 'You have already submitted this assessment.' });
      return;
    }
    const answersRaw = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const answers: Record<string, number> = {};
    let score = 0;
    for (const q of exam.questions) {
      const picked = Number(answersRaw[q.id]);
      if (Number.isInteger(picked) && picked >= 0 && picked <= 3) {
        answers[q.id] = picked;
        if (picked === q.correctIndex) {
          score += q.marks;
        }
      }
    }
    const percentage = exam.totalMarks > 0 ? Math.round((score / exam.totalMarks) * 100) : 0;
    const submission = {
      id: nextUid(ctx.tenantId, 'SUB'),
      examId: exam.id,
      tenantId: ctx.tenantId,
      studentUserId: ctx.user.id,
      studentId: ctx.user.admissionNumber || ctx.user.studentId || ctx.user.username,
      studentName: ctx.user.fullName,
      answers,
      score,
      totalMarks: exam.totalMarks,
      percentage,
      grade: gradeFromPct(percentage),
      submittedAt: new Date().toISOString(),
    };
    state.cbtSubmissions.unshift(submission);
    store.save();
    audit(ctx, 'cbt:submitted', 'cbt', exam.reference, `${ctx.user.fullName} scored ${score}/${exam.totalMarks} (${percentage}%).`);
    res.status(201).json({ success: true, submission, exam });
  });

  // =========================================================================
  // MOD-20: School Timetable Builder with Conflict Detection (ALL roles)
  // =========================================================================
  router.get('/timetable', (req, res) => {
    const ctx = resolveAuth(req, res);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    res.json({ success: true, slots: state.timetable });
  });

  router.post('/timetable', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'head_teacher']);
    if (!ctx) return;
    const validDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const day = req.body?.day as OpsTimetableSlot['day'];
    const startTime = String(req.body?.startTime || '').trim();
    const endTime = String(req.body?.endTime || '').trim();
    const classLevel = String(req.body?.classLevel || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const teacherName = String(req.body?.teacherName || '').trim();
    const teacherId = String(req.body?.teacherId || teacherName).trim();
    const room = String(req.body?.room || 'Main Room').trim();

    if (!validDays.includes(day) || !startTime || !endTime || !classLevel || !subject || !teacherName) {
      res.status(400).json({ success: false, error: 'Day, start/end time, class, subject, and teacher are required.' });
      return;
    }
    if (startTime >= endTime) {
      res.status(400).json({ success: false, error: 'End time must be after start time.' });
      return;
    }

    const state = store.getTenant(ctx.tenantId);
    const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
      aStart < bEnd && bStart < aEnd;

    const classConflict = state.timetable.find(
      (s) =>
        s.day === day &&
        s.classLevel.toLowerCase() === classLevel.toLowerCase() &&
        overlaps(s.startTime, s.endTime, startTime, endTime)
    );
    if (classConflict) {
      res.status(409).json({
        success: false,
        error: `Class conflict: ${classLevel} already has ${classConflict.subject} (${classConflict.startTime}–${classConflict.endTime}) on ${day}.`,
      });
      return;
    }

    const teacherConflict = state.timetable.find(
      (s) =>
        s.day === day &&
        s.teacherName.toLowerCase() === teacherName.toLowerCase() &&
        overlaps(s.startTime, s.endTime, startTime, endTime)
    );
    if (teacherConflict) {
      res.status(409).json({
        success: false,
        error: `Teacher conflict: ${teacherName} is already teaching ${teacherConflict.classLevel} (${teacherConflict.startTime}–${teacherConflict.endTime}) on ${day}.`,
      });
      return;
    }

    const slot: OpsTimetableSlot = {
      id: nextUid(ctx.tenantId, 'TT'),
      tenantId: ctx.tenantId,
      day,
      startTime,
      endTime,
      classLevel,
      subject,
      teacherId,
      teacherName,
      room,
      createdBy: ctx.user.fullName,
      createdAt: new Date().toISOString(),
    };
    state.timetable.push(slot);
    store.save();
    audit(ctx, 'timetable:slot_added', 'timetable', slot.id, `Scheduled ${subject} for ${classLevel} on ${day} ${startTime}-${endTime}.`);
    res.status(201).json({ success: true, slot });
  });

  router.delete('/timetable/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'head_teacher']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const before = state.timetable.length;
    state.timetable = state.timetable.filter((s) => s.id !== req.params.id);
    if (state.timetable.length === before) {
      res.status(404).json({ success: false, error: 'Timetable slot not found.' });
      return;
    }
    store.save();
    res.json({ success: true });
  });

  // =========================================================================
  // MOD-21: WhatsApp Alerts Hub (ALL roles)
  // =========================================================================
  router.get('/whatsapp', (req, res) => {
    const ctx = resolveAuth(req, res);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const logs =
      ctx.user.role === 'student'
        ? state.whatsappLogs.filter(
            (l) =>
              l.sentById === ctx.user.id ||
              l.targetStudentId === ctx.user.id ||
              (ctx.user.admissionNumber && l.targetStudentId === ctx.user.admissionNumber) ||
              l.recipientRole === 'All Students'
          )
        : state.whatsappLogs;
    const school = schoolService.getSchoolById(ctx.tenantId);
    res.json({
      success: true,
      logs,
      schoolPhone: school?.phone || '',
      schoolName: school?.name || ctx.tenantId,
    });
  });

  router.post('/whatsapp', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res);
    if (!ctx) return;
    const recipientName = String(req.body?.recipientName || '').trim();
    const recipientPhone = String(req.body?.recipientPhone || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!recipientName || !message) {
      res.status(400).json({ success: false, error: 'Recipient name and message are required.' });
      return;
    }
    const validCats = ['Absence Alert', 'Fee Reminder', 'Result Published', 'Announcement', 'Hostel Receipt', 'General'];
    const category = validCats.includes(req.body?.category) ? req.body.category : 'General';
    const record = {
      id: nextUid(ctx.tenantId, 'WA'),
      reference: nextUid(ctx.tenantId, 'MSG'),
      tenantId: ctx.tenantId,
      recipientName,
      recipientPhone,
      recipientRole: String(req.body?.recipientRole || 'Parent / Guardian').trim(),
      category,
      message,
      targetStudentId: req.body?.targetStudentId ? String(req.body.targetStudentId) : undefined,
      sentById: ctx.user.id,
      sentByName: ctx.user.fullName,
      sentByRole: ctx.user.role,
      status: 'prepared' as const,
      createdAt: new Date().toISOString(),
    };
    const state = store.getTenant(ctx.tenantId);
    state.whatsappLogs.unshift(record);
    store.save();
    audit(ctx, 'whatsapp:alert_logged', 'whatsapp', record.reference, `Prepared ${category} alert for ${recipientName}.`);
    res.status(201).json({ success: true, log: record });
  });

  // =========================================================================
  // MOD-22: Inventory & Stock Management (Reassigned to SCHOOL_OOS; School Admin retains read & delete oversight)
  // =========================================================================
  router.get('/inventory', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    res.json({ success: true, items: state.inventory, logs: state.inventoryLogs });
  });

  router.post('/inventory', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos']);
    if (!ctx) return;
    const name = String(req.body?.name || '').trim();
    const quantity = Math.max(0, Math.floor(Number(req.body?.quantity) || 0));
    const minStock = Math.max(0, Math.floor(Number(req.body?.minStock) || 5));
    const unitValue = Math.max(0, Number(req.body?.unitValue) || 0);
    if (!name) {
      res.status(400).json({ success: false, error: 'Item name is required.' });
      return;
    }
    const validCats = ['Furniture', 'Electronics', 'Lab Equipment', 'Textbooks', 'Uniforms', 'Sports', 'Stationery', 'Other'];
    const category = validCats.includes(req.body?.category) ? req.body.category : 'Other';
    const validCond = ['New', 'Good', 'Fair', 'Needs Repair'];
    const condition = validCond.includes(req.body?.condition) ? req.body.condition : 'Good';
    const onBehalfOfName = String(req.body?.onBehalfOfName || '').trim() || undefined;
    const department = String(req.body?.department || '').trim() || undefined;
    const now = new Date().toISOString();
    const item = {
      id: nextUid(ctx.tenantId, 'INV'),
      reference: nextUid(ctx.tenantId, 'AST'),
      tenantId: ctx.tenantId,
      name,
      category,
      quantity,
      minStock,
      unitValue,
      condition,
      location: String(req.body?.location || 'Main Store').trim(),
      onBehalfOfName,
      department,
      updatedBy: ctx.user.fullName,
      updatedByRole: ctx.user.role,
      createdAt: now,
      updatedAt: now,
    };
    const state = store.getTenant(ctx.tenantId);
    state.inventory.unshift(item);
    state.inventoryLogs.unshift({
      id: nextUid(ctx.tenantId, 'INVL'),
      tenantId: ctx.tenantId,
      itemId: item.id,
      itemName: item.name,
      action: 'created',
      quantityDelta: quantity,
      resultingQuantity: quantity,
      reason: 'Initial stock registration',
      onBehalfOfName,
      department,
      actorName: ctx.user.fullName,
      actorRole: ctx.user.role,
      createdAt: now,
    });
    store.save();
    const behalfNote = onBehalfOfName || department ? ` [On behalf of: ${onBehalfOfName || 'N/A'}${department ? ` / ${department}` : ''}]` : '';
    audit(ctx, 'inventory:created', 'inventory', item.reference, `Added inventory item '${name}' (qty ${quantity})${behalfNote}.`);
    res.status(201).json({ success: true, item });
  });

  router.patch('/inventory/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const item = state.inventory.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ success: false, error: 'Inventory item not found.' });
      return;
    }
    const validCats = ['Furniture', 'Electronics', 'Lab Equipment', 'Textbooks', 'Uniforms', 'Sports', 'Stationery', 'Other'];
    const validCond = ['New', 'Good', 'Fair', 'Needs Repair'];
    if (typeof req.body?.name === 'string' && req.body.name.trim()) item.name = req.body.name.trim();
    if (validCats.includes(req.body?.category)) item.category = req.body.category;
    if (validCond.includes(req.body?.condition)) item.condition = req.body.condition;
    if (req.body?.minStock !== undefined) item.minStock = Math.max(0, Math.floor(Number(req.body.minStock) || 0));
    if (req.body?.unitValue !== undefined) item.unitValue = Math.max(0, Number(req.body.unitValue) || 0);
    if (typeof req.body?.location === 'string' && req.body.location.trim()) item.location = req.body.location.trim();
    if (typeof req.body?.onBehalfOfName === 'string') item.onBehalfOfName = req.body.onBehalfOfName.trim() || undefined;
    if (typeof req.body?.department === 'string') item.department = req.body.department.trim() || undefined;
    item.updatedAt = new Date().toISOString();
    item.updatedBy = ctx.user.fullName;
    item.updatedByRole = ctx.user.role;
    const log = {
      id: nextUid(ctx.tenantId, 'INVL'),
      tenantId: ctx.tenantId,
      itemId: item.id,
      itemName: item.name,
      action: 'updated' as const,
      quantityDelta: 0,
      resultingQuantity: item.quantity,
      reason: 'Updated item metadata',
      onBehalfOfName: item.onBehalfOfName,
      department: item.department,
      actorName: ctx.user.fullName,
      actorRole: ctx.user.role,
      createdAt: item.updatedAt,
    };
    state.inventoryLogs.unshift(log);
    store.save();
    audit(ctx, 'inventory:updated', 'inventory', item.reference, `Updated inventory item '${item.name}'.`);
    res.json({ success: true, item, log });
  });

  router.post('/inventory/:id/adjust', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos']);
    if (!ctx) return;
    const action = req.body?.action === 'out' ? 'out' : 'in';
    const delta = Math.floor(Number(req.body?.quantity) || 0);
    const reason = String(req.body?.reason || 'Stock adjustment').trim();
    const onBehalfOfName = String(req.body?.onBehalfOfName || '').trim() || undefined;
    const department = String(req.body?.department || '').trim() || undefined;
    if (delta <= 0) {
      res.status(400).json({ success: false, error: 'Quantity adjustment must be at least 1.' });
      return;
    }
    const state = store.getTenant(ctx.tenantId);
    const item = state.inventory.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ success: false, error: 'Inventory item not found.' });
      return;
    }
    if (action === 'out' && item.quantity < delta) {
      res.status(400).json({ success: false, error: `Insufficient stock: only ${item.quantity} available.` });
      return;
    }
    item.quantity = action === 'in' ? item.quantity + delta : item.quantity - delta;
    item.updatedAt = new Date().toISOString();
    item.updatedBy = ctx.user.fullName;
    item.updatedByRole = ctx.user.role;
    const log = {
      id: nextUid(ctx.tenantId, 'INVL'),
      tenantId: ctx.tenantId,
      itemId: item.id,
      itemName: item.name,
      action: action as 'in' | 'out',
      quantityDelta: action === 'in' ? delta : -delta,
      resultingQuantity: item.quantity,
      reason,
      onBehalfOfName,
      department,
      actorName: ctx.user.fullName,
      actorRole: ctx.user.role,
      createdAt: item.updatedAt,
    };
    state.inventoryLogs.unshift(log);
    store.save();
    const behalfNote = onBehalfOfName || department ? ` [On behalf of: ${onBehalfOfName || 'N/A'}${department ? ` / ${department}` : ''}]` : '';
    audit(ctx, `inventory:stock_${action}`, 'inventory', item.reference, `Stock ${action.toUpperCase()} ${delta} for '${item.name}' (bal=${item.quantity})${behalfNote}.`);
    res.json({ success: true, item, log });
  });

  router.delete('/inventory/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const before = state.inventory.length;
    state.inventory = state.inventory.filter((i) => i.id !== req.params.id);
    if (state.inventory.length === before) {
      res.status(404).json({ success: false, error: 'Inventory item not found.' });
      return;
    }
    store.save();
    audit(ctx, 'inventory:deleted', 'inventory', req.params.id, `Removed inventory item ${req.params.id}.`, 'warning');
    res.json({ success: true });
  });

  // =========================================================================
  // School OOS Operational Workspaces (School Admin & School OOS ONLY)
  // Requests, Procurement, Maintenance, School Activities, Operations Reports
  // =========================================================================

  // --- Request Management ---
  router.get('/requests', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    res.json({ success: true, requests: state.requests || [] });
  });

  router.post('/requests', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const onBehalfOfName = String(req.body?.onBehalfOfName || '').trim() || ctx.user.fullName;
    const department = String(req.body?.department || '').trim() || 'General Operations';
    if (!title || !description) {
      res.status(400).json({ success: false, error: 'Request title and description are required.' });
      return;
    }
    const validTypes = ['Supplies', 'Equipment', 'Repair', 'Logistics', 'Funding', 'Other'];
    const validPrio = ['Low', 'Medium', 'High', 'Urgent'];
    const now = new Date().toISOString();
    const requestedStatus = req.body?.status === 'draft' ? 'draft' : 'submitted';
    const record = {
      id: nextUid(ctx.tenantId, 'REQ'),
      reference: nextUid(ctx.tenantId, 'RQR'),
      tenantId: ctx.tenantId,
      title,
      requestType: (validTypes.includes(req.body?.requestType) ? req.body.requestType : 'Supplies') as any,
      priority: (validPrio.includes(req.body?.priority) ? req.body.priority : 'Medium') as any,
      quantity: req.body?.quantity !== undefined ? Math.max(0, Math.floor(Number(req.body.quantity) || 0)) : undefined,
      estimatedCost: req.body?.estimatedCost !== undefined ? Math.max(0, Number(req.body.estimatedCost) || 0) : undefined,
      description,
      status: requestedStatus as 'draft' | 'submitted',
      onBehalfOfName,
      department,
      recordedById: ctx.user.id,
      recordedByName: ctx.user.fullName,
      recordedByRole: ctx.user.role,
      createdAt: now,
      updatedAt: now,
    };
    const state = store.getTenant(ctx.tenantId);
    state.requests!.unshift(record);
    store.save();
    audit(ctx, 'ops_request:created', 'operations', record.reference, `Recorded request '${title}' [On behalf of: ${onBehalfOfName} / ${department}] (status=${requestedStatus}).`);
    res.status(201).json({ success: true, request: record });
  });

  router.patch('/requests/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const target = state.requests!.find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ success: false, error: 'Request not found.' });
      return;
    }
    if (req.body?.status === 'approved' || req.body?.status === 'rejected') {
      if (ctx.user.role !== 'school_admin') {
        audit(ctx, 'ops_request:self_approval_blocked', 'operations', target.reference, `Blocked approval attempt by School OOS on request ${target.reference}.`, 'security');
        res.status(403).json({ success: false, error: 'Forbidden: Only School Admin can approve or reject requests.' });
        return;
      }
      if (req.body.status === 'approved' && target.recordedById === ctx.user.id) {
        audit(ctx, 'ops_request:self_approval_blocked', 'operations', target.reference, `Blocked self-approval attempt by ${ctx.user.fullName} on request ${target.reference}.`, 'security');
        res.status(403).json({ success: false, error: 'Self-approval is forbidden on requests.' });
        return;
      }
      target.status = req.body.status;
      target.reviewedById = ctx.user.id;
      target.reviewedByName = ctx.user.fullName;
      target.reviewedAt = new Date().toISOString();
      target.reviewNote = String(req.body?.reviewNote || '').trim() || undefined;
    } else if (req.body?.status === 'submitted' || req.body?.status === 'fulfilled') {
      if (req.body.status === 'fulfilled' && target.status !== 'approved' && ctx.user.role === 'school_oos') {
        res.status(403).json({ success: false, error: 'Request must be approved by School Admin before marking as fulfilled.' });
        return;
      }
      target.status = req.body.status;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) target.title = req.body.title.trim();
    if (typeof req.body?.description === 'string' && req.body.description.trim()) target.description = req.body.description.trim();
    if (typeof req.body?.onBehalfOfName === 'string' && req.body.onBehalfOfName.trim()) target.onBehalfOfName = req.body.onBehalfOfName.trim();
    if (typeof req.body?.department === 'string' && req.body.department.trim()) target.department = req.body.department.trim();
    target.updatedAt = new Date().toISOString();
    store.save();
    audit(ctx, 'ops_request:updated', 'operations', target.reference, `Updated request '${target.title}' -> status=${target.status}.`);
    res.json({ success: true, request: target });
  });

  // --- Procurement Management ---
  router.get('/procurement', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    res.json({ success: true, orders: state.procurement || [] });
  });

  router.post('/procurement', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const itemName = String(req.body?.itemName || '').trim();
    const vendor = String(req.body?.vendor || '').trim();
    const quantity = Math.max(1, Math.floor(Number(req.body?.quantity) || 1));
    const unitCost = Math.max(0, Number(req.body?.unitCost) || 0);
    if (!itemName || !vendor) {
      res.status(400).json({ success: false, error: 'Item name and vendor are required.' });
      return;
    }
    const onBehalfOfName = String(req.body?.onBehalfOfName || '').trim() || undefined;
    const department = String(req.body?.department || '').trim() || undefined;
    const now = new Date().toISOString();
    // School OOS always submits as draft or pending_approval (no self-approval)
    const status =
      ctx.user.role === 'school_oos'
        ? req.body?.status === 'draft'
          ? 'draft'
          : 'pending_approval'
        : req.body?.status === 'approved'
        ? 'approved'
        : 'pending_approval';
    const order = {
      id: nextUid(ctx.tenantId, 'PRC'),
      reference: nextUid(ctx.tenantId, 'PO'),
      tenantId: ctx.tenantId,
      itemName,
      vendor,
      quantity,
      unitCost,
      totalCost: quantity * unitCost,
      expectedDate: String(req.body?.expectedDate || '').trim() || undefined,
      status: status as any,
      notes: String(req.body?.notes || '').trim() || undefined,
      onBehalfOfName,
      department,
      recordedById: ctx.user.id,
      recordedByName: ctx.user.fullName,
      recordedByRole: ctx.user.role,
      approvedById: status === 'approved' ? ctx.user.id : undefined,
      approvedByName: status === 'approved' ? ctx.user.fullName : undefined,
      approvedAt: status === 'approved' ? now : undefined,
      createdAt: now,
      updatedAt: now,
    };
    const state = store.getTenant(ctx.tenantId);
    state.procurement!.unshift(order);
    store.save();
    audit(ctx, 'procurement:created', 'operations', order.reference, `Created procurement order '${itemName}' x${quantity} from ${vendor} (${order.totalCost}) [status=${status}].`);
    res.status(201).json({ success: true, order });
  });

  router.patch('/procurement/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const order = state.procurement!.find((p) => p.id === req.params.id);
    if (!order) {
      res.status(404).json({ success: false, error: 'Procurement order not found.' });
      return;
    }
    const nextStatus = req.body?.status;
    if (nextStatus === 'approved' || nextStatus === 'rejected') {
      if (ctx.user.role !== 'school_admin') {
        audit(ctx, 'procurement:self_approval_blocked', 'operations', order.reference, `Blocked approval attempt by School OOS on ${order.reference}.`, 'security');
        res.status(403).json({ success: false, error: 'Forbidden: Only School Admin can approve or reject procurement orders.' });
        return;
      }
      if (nextStatus === 'approved' && order.recordedById === ctx.user.id) {
        audit(ctx, 'procurement:self_approval_blocked', 'operations', order.reference, `Blocked self-approval attempt by ${ctx.user.fullName} on procurement order ${order.reference}.`, 'security');
        res.status(403).json({ success: false, error: 'Self-approval is forbidden on procurement orders.' });
        return;
      }
      order.status = nextStatus;
      order.approvedById = ctx.user.id;
      order.approvedByName = ctx.user.fullName;
      order.approvedAt = new Date().toISOString();
    } else if (['draft', 'pending_approval', 'ordered', 'received'].includes(nextStatus)) {
      if ((nextStatus === 'ordered' || nextStatus === 'received') && order.status === 'pending_approval' && ctx.user.role === 'school_oos') {
        res.status(403).json({ success: false, error: 'Procurement order must be approved by School Admin before ordering/receiving.' });
        return;
      }
      order.status = nextStatus;
    }
    if (typeof req.body?.notes === 'string') order.notes = req.body.notes.trim() || undefined;
    if (typeof req.body?.vendor === 'string' && req.body.vendor.trim()) order.vendor = req.body.vendor.trim();
    if (req.body?.quantity !== undefined && req.body?.unitCost !== undefined) {
      order.quantity = Math.max(1, Math.floor(Number(req.body.quantity) || order.quantity));
      order.unitCost = Math.max(0, Number(req.body.unitCost) || 0);
      order.totalCost = order.quantity * order.unitCost;
    }
    order.updatedAt = new Date().toISOString();
    store.save();
    audit(ctx, 'procurement:updated', 'operations', order.reference, `Updated procurement order ${order.reference} -> status=${order.status}.`);
    res.json({ success: true, order });
  });

  // --- Maintenance Management ---
  router.get('/maintenance', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    res.json({ success: true, tickets: state.maintenance || [] });
  });

  router.post('/maintenance', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const title = String(req.body?.title || '').trim();
    const location = String(req.body?.location || '').trim();
    const description = String(req.body?.description || '').trim();
    if (!title || !location) {
      res.status(400).json({ success: false, error: 'Maintenance title and location are required.' });
      return;
    }
    const validCats = ['Electrical', 'Plumbing', 'Furniture', 'IT / Equipment', 'Building', 'Grounds', 'Other'];
    const validPrio = ['Low', 'Medium', 'High', 'Critical'];
    const now = new Date().toISOString();
    const onBehalfOfName = String(req.body?.onBehalfOfName || '').trim() || undefined;
    const department = String(req.body?.department || '').trim() || undefined;
    const ticket = {
      id: nextUid(ctx.tenantId, 'MNT'),
      reference: nextUid(ctx.tenantId, 'WKO'),
      tenantId: ctx.tenantId,
      title,
      location,
      category: (validCats.includes(req.body?.category) ? req.body.category : 'Building') as any,
      priority: (validPrio.includes(req.body?.priority) ? req.body.priority : 'Medium') as any,
      estimatedCost: req.body?.estimatedCost !== undefined ? Math.max(0, Number(req.body.estimatedCost) || 0) : undefined,
      assignedTo: String(req.body?.assignedTo || '').trim() || undefined,
      status: (ctx.user.role === 'school_oos'
        ? 'pending_approval'
        : ['reported', 'in_progress', 'pending_approval'].includes(req.body?.status)
        ? req.body.status
        : 'reported') as any,
      description: description || title,
      onBehalfOfName,
      department,
      recordedById: ctx.user.id,
      recordedByName: ctx.user.fullName,
      recordedByRole: ctx.user.role,
      createdAt: now,
      updatedAt: now,
    };
    const state = store.getTenant(ctx.tenantId);
    state.maintenance!.unshift(ticket);
    store.save();
    audit(ctx, 'maintenance:created', 'operations', ticket.reference, `Logged maintenance ticket '${title}' at ${location} (status=${ticket.status}).`);
    res.status(201).json({ success: true, ticket });
  });

  router.patch('/maintenance/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const ticket = state.maintenance!.find((m) => m.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ success: false, error: 'Maintenance ticket not found.' });
      return;
    }
    const nextStatus = req.body?.status;
    if (nextStatus === 'approved' || nextStatus === 'rejected') {
      if (ctx.user.role !== 'school_admin') {
        audit(ctx, 'maintenance:self_approval_blocked', 'operations', ticket.reference, `Blocked approval attempt by School OOS on ${ticket.reference}.`, 'security');
        res.status(403).json({ success: false, error: 'Forbidden: Only School Admin can approve or reject maintenance tickets.' });
        return;
      }
      ticket.status = nextStatus;
      ticket.reviewedById = ctx.user.id;
      ticket.reviewedByName = ctx.user.fullName;
      ticket.reviewedAt = new Date().toISOString();
      ticket.reviewNote = String(req.body?.reviewNote || '').trim() || undefined;
    } else if (['reported', 'in_progress', 'pending_approval', 'completed'].includes(nextStatus)) {
      if (nextStatus === 'completed' && ticket.status === 'pending_approval' && ctx.user.role === 'school_oos') {
        res.status(403).json({ success: false, error: 'Ticket must be approved by School Admin before marking as completed.' });
        return;
      }
      ticket.status = nextStatus;
      if (ticket.status === 'completed') ticket.completedAt = new Date().toISOString();
    }
    if (typeof req.body?.assignedTo === 'string') ticket.assignedTo = req.body.assignedTo.trim() || undefined;
    if (typeof req.body?.description === 'string') ticket.description = req.body.description.trim() || ticket.description;
    ticket.updatedAt = new Date().toISOString();
    store.save();
    audit(ctx, 'maintenance:updated', 'operations', ticket.reference, `Updated maintenance ticket ${ticket.reference} -> ${ticket.status}.`);
    res.json({ success: true, ticket });
  });

  // --- School Activities ---
  router.get('/activities', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    res.json({ success: true, activities: state.activities || [] });
  });

  router.post('/activities', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const title = String(req.body?.title || '').trim();
    const activityDate = String(req.body?.activityDate || '').trim();
    const venue = String(req.body?.venue || '').trim();
    if (!title || !activityDate) {
      res.status(400).json({ success: false, error: 'Activity title and date are required.' });
      return;
    }
    const validCats = ['Assembly', 'Sports', 'Exam Logistics', 'PTA / Meeting', 'Ceremony', 'Facility', 'Other'];
    const now = new Date().toISOString();
    const activity = {
      id: nextUid(ctx.tenantId, 'ACT'),
      reference: nextUid(ctx.tenantId, 'EVT'),
      tenantId: ctx.tenantId,
      title,
      category: (validCats.includes(req.body?.category) ? req.body.category : 'Other') as any,
      activityDate,
      venue: venue || 'School Campus',
      status: (ctx.user.role === 'school_oos'
        ? 'submitted'
        : ['planned', 'submitted', 'in_progress', 'completed'].includes(req.body?.status)
        ? req.body.status
        : 'planned') as any,
      estimatedBudget: req.body?.estimatedBudget !== undefined ? Math.max(0, Number(req.body.estimatedBudget) || 0) : undefined,
      notes: String(req.body?.notes || '').trim() || undefined,
      onBehalfOfName: String(req.body?.onBehalfOfName || '').trim() || undefined,
      department: String(req.body?.department || '').trim() || undefined,
      recordedById: ctx.user.id,
      recordedByName: ctx.user.fullName,
      recordedByRole: ctx.user.role,
      createdAt: now,
      updatedAt: now,
    };
    const state = store.getTenant(ctx.tenantId);
    state.activities!.unshift(activity);
    store.save();
    audit(ctx, 'activity:created', 'operations', activity.reference, `Scheduled school activity '${title}' on ${activityDate} (status=${activity.status}).`);
    res.status(201).json({ success: true, activity });
  });

  router.patch('/activities/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const activity = state.activities!.find((a) => a.id === req.params.id);
    if (!activity) {
      res.status(404).json({ success: false, error: 'Activity not found.' });
      return;
    }
    const nextStatus = req.body?.status;
    if (nextStatus === 'approved' || nextStatus === 'rejected') {
      if (ctx.user.role !== 'school_admin') {
        audit(ctx, 'activity:self_approval_blocked', 'operations', activity.reference, `Blocked approval attempt by School OOS on ${activity.reference}.`, 'security');
        res.status(403).json({ success: false, error: 'Forbidden: Only School Admin can approve or reject school activities.' });
        return;
      }
      activity.status = nextStatus;
      activity.reviewedById = ctx.user.id;
      activity.reviewedByName = ctx.user.fullName;
      activity.reviewedAt = new Date().toISOString();
      activity.reviewNote = String(req.body?.reviewNote || '').trim() || undefined;
    } else if (['planned', 'submitted', 'in_progress', 'completed', 'cancelled'].includes(nextStatus)) {
      activity.status = nextStatus;
    }
    if (typeof req.body?.notes === 'string') activity.notes = req.body.notes.trim() || undefined;
    if (typeof req.body?.venue === 'string' && req.body.venue.trim()) activity.venue = req.body.venue.trim();
    activity.updatedAt = new Date().toISOString();
    store.save();
    audit(ctx, 'activity:updated', 'operations', activity.reference, `Updated activity ${activity.reference} -> ${activity.status}.`);
    res.json({ success: true, activity });
  });

  // --- Operations Reports (Aggregated across all 8 assigned domains) ---
  router.get('/reports', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const requests = state.requests || [];
    const procurement = state.procurement || [];
    const maintenance = state.maintenance || [];
    const activities = state.activities || [];

    const summary = {
      generatedAt: new Date().toISOString(),
      tenantId: ctx.tenantId,
      schoolName: getSchoolName(ctx.tenantId),
      generatedBy: `${ctx.user.fullName} (${ctx.user.role})`,
      inventory: {
        totalItems: state.inventory.length,
        totalUnits: state.inventory.reduce((s, i) => s + i.quantity, 0),
        totalValue: state.inventory.reduce((s, i) => s + i.quantity * i.unitValue, 0),
        lowStockItems: state.inventory.filter((i) => i.quantity <= i.minStock).length,
      },
      stockMovements: {
        totalLogs: state.inventoryLogs.length,
        stockIn: state.inventoryLogs.filter((l) => l.action === 'in').reduce((s, l) => s + l.quantityDelta, 0),
        stockOut: state.inventoryLogs.filter((l) => l.action === 'out').reduce((s, l) => s + Math.abs(l.quantityDelta), 0),
      },
      requests: {
        total: requests.length,
        submitted: requests.filter((r) => r.status === 'submitted').length,
        approved: requests.filter((r) => r.status === 'approved').length,
        fulfilled: requests.filter((r) => r.status === 'fulfilled').length,
      },
      procurement: {
        totalOrders: procurement.length,
        pendingApproval: procurement.filter((p) => p.status === 'pending_approval').length,
        totalCommittedCost: procurement.reduce((s, p) => s + p.totalCost, 0),
      },
      expenses: {
        totalRecords: state.expenses.length,
        approvedTotal: state.expenses.filter((e) => e.status === 'approved').reduce((s, e) => s + e.amount, 0),
        pendingTotal: state.expenses.filter((e) => e.status === 'pending').reduce((s, e) => s + e.amount, 0),
        monthlyBudget: state.expenseBudgetMonthly,
      },
      maintenance: {
        totalTickets: maintenance.length,
        open: maintenance.filter((m) => m.status !== 'completed' && m.status !== 'rejected').length,
        completed: maintenance.filter((m) => m.status === 'completed').length,
      },
      activities: {
        total: activities.length,
        upcoming: activities.filter((a) => a.status === 'planned' || a.status === 'submitted' || a.status === 'approved' || a.status === 'in_progress').length,
        completed: activities.filter((a) => a.status === 'completed').length,
      },
      hostel: {
        totalRooms: state.hostelRooms.length,
        totalCapacity: state.hostelRooms.reduce((s, r) => s + r.capacity, 0),
        confirmedBookings: state.hostelBookings.filter((b) => b.bookingStatus === 'confirmed').length,
        revenueCollected: state.hostelBookings.filter((b) => b.bookingStatus === 'confirmed' && b.paymentStatus === 'paid').reduce((s, b) => s + b.amountPaid, 0),
      },
      submittedReportsCount: (state.submittedReports || []).length,
    };
    audit(ctx, 'operations:report_generated', 'operations', ctx.tenantId, `Generated Operations Report for ${summary.schoolName}.`);
    res.json({ success: true, report: summary, submittedReports: state.submittedReports || [] });
  });

  // --- Submit Operations Report directly to School Admin ---
  router.post('/reports/submit', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos', 'school_admin']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const title = String(req.body?.title || `Operations Summary Report`).trim();
    const periodLabel = String(req.body?.periodLabel || new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })).trim();
    const notes = String(req.body?.notes || '').trim() || undefined;
    const now = new Date().toISOString();
    const requests = state.requests || [];
    const procurement = state.procurement || [];
    const maintenance = state.maintenance || [];
    const activities = state.activities || [];
    const summary = {
      schoolName: getSchoolName(ctx.tenantId),
      generatedAt: now,
      inventoryItems: state.inventory.length,
      inventoryUnits: state.inventory.reduce((s, i) => s + i.quantity, 0),
      lowStockItems: state.inventory.filter((i) => i.quantity <= i.minStock).length,
      expensesApproved: state.expenses.filter((e) => e.status === 'approved').reduce((s, e) => s + e.amount, 0),
      expensesPending: state.expenses.filter((e) => e.status === 'pending').reduce((s, e) => s + e.amount, 0),
      requestsTotal: requests.length,
      requestsPending: requests.filter((r) => r.status === 'submitted').length,
      procurementTotal: procurement.length,
      procurementCost: procurement.reduce((s, p) => s + p.totalCost, 0),
      maintenanceOpen: maintenance.filter((m) => m.status !== 'completed').length,
      activitiesTotal: activities.length,
      hostelConfirmed: state.hostelBookings.filter((b) => b.bookingStatus === 'confirmed').length,
      hostelRevenue: state.hostelBookings.filter((b) => b.bookingStatus === 'confirmed' && b.paymentStatus === 'paid').reduce((s, b) => s + b.amountPaid, 0),
    };
    const reportRecord = {
      id: nextUid(ctx.tenantId, 'RPT'),
      reference: nextUid(ctx.tenantId, 'OPR'),
      tenantId: ctx.tenantId,
      title,
      periodLabel,
      notes,
      summary,
      status: 'submitted' as const,
      recordedById: ctx.user.id,
      recordedByName: ctx.user.fullName,
      recordedByRole: ctx.user.role,
      createdAt: now,
      updatedAt: now,
    };
    state.submittedReports!.unshift(reportRecord);
    store.save();
    audit(ctx, 'operations:report_submitted', 'operations', reportRecord.reference, `Submitted operations report '${title}' (${periodLabel}) to School Admin for approval.`);
    res.status(201).json({ success: true, submittedReport: reportRecord });
  });

  // =========================================================================
  // Unified OOS -> School Admin Approvals Inbox
  // =========================================================================
  router.get('/approvals', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin', 'school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);

    const items: Array<{
      id: string;
      reference: string;
      domain: 'expense' | 'request' | 'procurement' | 'maintenance' | 'activity' | 'report';
      domainLabel: string;
      title: string;
      summary: string;
      amount?: number;
      status: string;
      pendingApproval: boolean;
      onBehalfOfName?: string;
      department?: string;
      recordedByName: string;
      reviewedByName?: string;
      reviewedAt?: string;
      reviewNote?: string;
      createdAt: string;
      raw: any;
    }> = [];

    for (const e of state.expenses) {
      items.push({
        id: e.id,
        reference: e.reference,
        domain: 'expense',
        domainLabel: 'Expense',
        title: e.title,
        summary: `${e.category} · ${e.vendor || 'Vendor N/A'} · ${e.paymentMethod}`,
        amount: e.amount,
        status: e.status,
        pendingApproval: e.status === 'pending',
        onBehalfOfName: e.onBehalfOfName,
        department: e.department,
        recordedByName: e.recordedBy || 'School OOS',
        reviewedByName: e.approvedByName,
        reviewedAt: e.updatedAt,
        reviewNote: e.notes,
        createdAt: e.createdAt,
        raw: e,
      });
    }

    for (const r of state.requests || []) {
      items.push({
        id: r.id,
        reference: r.reference,
        domain: 'request',
        domainLabel: 'Request',
        title: r.title,
        summary: `${r.requestType} · Priority: ${r.priority} · ${r.description}`,
        amount: r.estimatedCost,
        status: r.status,
        pendingApproval: r.status === 'submitted',
        onBehalfOfName: r.onBehalfOfName,
        department: r.department,
        recordedByName: r.recordedByName,
        reviewedByName: r.reviewedByName,
        reviewedAt: r.reviewedAt,
        reviewNote: r.reviewNote,
        createdAt: r.createdAt,
        raw: r,
      });
    }

    for (const p of state.procurement || []) {
      items.push({
        id: p.id,
        reference: p.reference,
        domain: 'procurement',
        domainLabel: 'Procurement',
        title: `${p.itemName} (×${p.quantity})`,
        summary: `Vendor: ${p.vendor} · Unit: ${p.unitCost}${p.notes ? ` · ${p.notes}` : ''}`,
        amount: p.totalCost,
        status: p.status,
        pendingApproval: p.status === 'pending_approval',
        onBehalfOfName: p.onBehalfOfName,
        department: p.department,
        recordedByName: p.recordedByName,
        reviewedByName: p.reviewedByName || p.approvedByName,
        reviewedAt: p.reviewedAt || p.approvedAt,
        reviewNote: p.reviewNote,
        createdAt: p.createdAt,
        raw: p,
      });
    }

    for (const m of state.maintenance || []) {
      items.push({
        id: m.id,
        reference: m.reference,
        domain: 'maintenance',
        domainLabel: 'Maintenance',
        title: m.title,
        summary: `${m.category} · ${m.location} · Priority: ${m.priority}`,
        amount: m.estimatedCost,
        status: m.status,
        pendingApproval: m.status === 'pending_approval' || m.status === 'reported',
        onBehalfOfName: m.onBehalfOfName,
        department: m.department,
        recordedByName: m.recordedByName,
        reviewedByName: m.reviewedByName,
        reviewedAt: m.reviewedAt,
        reviewNote: m.reviewNote,
        createdAt: m.createdAt,
        raw: m,
      });
    }

    for (const a of state.activities || []) {
      items.push({
        id: a.id,
        reference: a.reference,
        domain: 'activity',
        domainLabel: 'School Activity',
        title: a.title,
        summary: `${a.category} · ${a.activityDate} · ${a.venue}`,
        amount: a.estimatedBudget,
        status: a.status,
        pendingApproval: a.status === 'submitted',
        onBehalfOfName: a.onBehalfOfName,
        department: a.department,
        recordedByName: a.recordedByName,
        reviewedByName: a.reviewedByName,
        reviewedAt: a.reviewedAt,
        reviewNote: a.reviewNote,
        createdAt: a.createdAt,
        raw: a,
      });
    }

    for (const rp of state.submittedReports || []) {
      items.push({
        id: rp.id,
        reference: rp.reference,
        domain: 'report',
        domainLabel: 'Operations Report',
        title: rp.title,
        summary: `Period: ${rp.periodLabel}${rp.notes ? ` · ${rp.notes}` : ''}`,
        status: rp.status,
        pendingApproval: rp.status === 'submitted',
        recordedByName: rp.recordedByName,
        reviewedByName: rp.reviewedByName,
        reviewedAt: rp.reviewedAt,
        reviewNote: rp.reviewNote,
        createdAt: rp.createdAt,
        raw: rp,
      });
    }

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
      success: true,
      schoolName: getSchoolName(ctx.tenantId),
      counts: {
        total: items.length,
        pending: items.filter((i) => i.pendingApproval).length,
        approved: items.filter((i) => i.status === 'approved' || i.status === 'fulfilled' || i.status === 'ordered' || i.status === 'received' || i.status === 'completed').length,
        rejected: items.filter((i) => i.status === 'rejected').length,
      },
      items,
    });
  });

  router.patch('/approvals/:domain/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_admin']);
    if (!ctx) return;
    const domain = String(req.params.domain || '').toLowerCase();
    const id = String(req.params.id || '');
    const decision = req.body?.status === 'rejected' ? 'rejected' : req.body?.status === 'approved' ? 'approved' : null;
    if (!decision) {
      res.status(400).json({ success: false, error: "Decision status must be 'approved' or 'rejected'." });
      return;
    }
    const reviewNote = String(req.body?.reviewNote || '').trim() || undefined;
    const now = new Date().toISOString();
    const state = store.getTenant(ctx.tenantId);

    const denySelf = (recordedById: string | undefined, ref: string) => {
      if (decision === 'approved' && recordedById && recordedById === ctx.user.id) {
        audit(ctx, 'approval:self_approval_blocked', 'operations', ref, `Blocked self-approval attempt by ${ctx.user.fullName} on ${ref}.`, 'security');
        res.status(403).json({ success: false, error: 'Self-approval is strictly forbidden.' });
        return true;
      }
      return false;
    };

    let record: any = null;
    if (domain === 'expense') {
      record = state.expenses.find((e) => e.id === id);
      if (record) {
        if (denySelf(record.recordedById, record.reference)) return;
        record.status = decision;
        record.approvedByName = ctx.user.fullName;
        if (reviewNote) record.notes = record.notes ? `${record.notes} [Review: ${reviewNote}]` : reviewNote;
        record.updatedAt = now;
      }
    } else if (domain === 'request') {
      record = (state.requests || []).find((r) => r.id === id);
      if (record) {
        if (denySelf(record.recordedById, record.reference)) return;
        record.status = decision;
        record.reviewedById = ctx.user.id;
        record.reviewedByName = ctx.user.fullName;
        record.reviewedAt = now;
        record.reviewNote = reviewNote;
        record.updatedAt = now;
      }
    } else if (domain === 'procurement') {
      record = (state.procurement || []).find((p) => p.id === id);
      if (record) {
        if (denySelf(record.recordedById, record.reference)) return;
        record.status = decision;
        record.approvedById = ctx.user.id;
        record.approvedByName = ctx.user.fullName;
        record.approvedAt = now;
        record.reviewedById = ctx.user.id;
        record.reviewedByName = ctx.user.fullName;
        record.reviewedAt = now;
        record.reviewNote = reviewNote;
        record.updatedAt = now;
      }
    } else if (domain === 'maintenance') {
      record = (state.maintenance || []).find((m) => m.id === id);
      if (record) {
        if (denySelf(record.recordedById, record.reference)) return;
        record.status = decision;
        record.reviewedById = ctx.user.id;
        record.reviewedByName = ctx.user.fullName;
        record.reviewedAt = now;
        record.reviewNote = reviewNote;
        record.updatedAt = now;
      }
    } else if (domain === 'activity') {
      record = (state.activities || []).find((a) => a.id === id);
      if (record) {
        if (denySelf(record.recordedById, record.reference)) return;
        record.status = decision;
        record.reviewedById = ctx.user.id;
        record.reviewedByName = ctx.user.fullName;
        record.reviewedAt = now;
        record.reviewNote = reviewNote;
        record.updatedAt = now;
      }
    } else if (domain === 'report') {
      record = (state.submittedReports || []).find((rp) => rp.id === id);
      if (record) {
        if (denySelf(record.recordedById, record.reference)) return;
        record.status = decision;
        record.reviewedById = ctx.user.id;
        record.reviewedByName = ctx.user.fullName;
        record.reviewedAt = now;
        record.reviewNote = reviewNote;
        record.updatedAt = now;
      }
    } else {
      res.status(400).json({ success: false, error: `Unsupported approval domain '${domain}'.` });
      return;
    }

    if (!record) {
      res.status(404).json({ success: false, error: 'Submission record not found.' });
      return;
    }

    store.save();
    audit(ctx, `approval:${decision}`, 'operations', record.reference || id, `School Admin ${decision} ${domain} '${record.title || record.itemName || record.reference}'${reviewNote ? ` (${reviewNote})` : ''}.`);
    res.json({ success: true, domain, status: decision, record });
  });

  // =========================================================================
  // MOD-23: Hostel Management, Booking & Receipts (School OOS & Student ONLY)
  // =========================================================================
  router.get('/hostel', (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos', 'student']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);

    const occupiedByRoom: Record<string, number> = {};
    for (const b of state.hostelBookings) {
      if (b.bookingStatus === 'confirmed') {
        occupiedByRoom[b.roomId] = (occupiedByRoom[b.roomId] || 0) + 1;
      }
    }

    const rooms = state.hostelRooms.map((r) => ({
      ...r,
      occupiedBeds: occupiedByRoom[r.id] || 0,
      availableBeds: Math.max(0, r.capacity - (occupiedByRoom[r.id] || 0)),
    }));

    const bookings =
      ctx.user.role === 'student'
        ? state.hostelBookings.filter((b) => b.studentUserId === ctx.user.id)
        : state.hostelBookings;

    res.json({
      success: true,
      rooms,
      bookings,
      schoolName: getSchoolName(ctx.tenantId),
    });
  });

  router.post('/hostel/rooms', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos']);
    if (!ctx) return;
    const hostelName = String(req.body?.hostelName || '').trim();
    const roomNumber = String(req.body?.roomNumber || '').trim();
    const capacity = Math.max(1, Math.floor(Number(req.body?.capacity) || 4));
    const feePerTerm = Number(req.body?.feePerTerm);
    if (!hostelName || !roomNumber || !Number.isFinite(feePerTerm) || feePerTerm <= 0) {
      res.status(400).json({ success: false, error: 'Hostel block name, room number, and valid term fee are required.' });
      return;
    }
    const gender = ['Male', 'Female', 'Mixed'].includes(req.body?.gender) ? req.body.gender : 'Mixed';
    const room = {
      id: nextUid(ctx.tenantId, 'HRM'),
      tenantId: ctx.tenantId,
      hostelName,
      roomNumber,
      gender,
      capacity,
      feePerTerm,
      amenities: String(req.body?.amenities || 'Bunk bed, wardrobe, study desk, fan').trim(),
      status: 'available' as const,
      createdAt: new Date().toISOString(),
    };
    const state = store.getTenant(ctx.tenantId);
    state.hostelRooms.unshift(room);
    store.save();
    audit(ctx, 'hostel:room_created', 'hostel', room.id, `Added ${hostelName} Room ${roomNumber} (${capacity} beds, fee ${feePerTerm}).`);
    res.status(201).json({ success: true, room: { ...room, occupiedBeds: 0, availableBeds: capacity } });
  });

  router.delete('/hostel/rooms/:id', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const hasConfirmed = state.hostelBookings.some(
      (b) => b.roomId === req.params.id && b.bookingStatus === 'confirmed'
    );
    if (hasConfirmed) {
      res.status(409).json({ success: false, error: 'Cannot delete a room that has active student bookings.' });
      return;
    }
    state.hostelRooms = state.hostelRooms.filter((r) => r.id !== req.params.id);
    store.save();
    res.json({ success: true });
  });

  router.post('/hostel/bookings', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['student', 'school_oos']);
    if (!ctx) return;
    const roomId = String(req.body?.roomId || '').trim();
    const state = store.getTenant(ctx.tenantId);
    const room = state.hostelRooms.find((r) => r.id === roomId && r.status === 'available');
    if (!room) {
      res.status(404).json({ success: false, error: 'Selected hostel room is not available.' });
      return;
    }

    const activeForRoom = state.hostelBookings.filter(
      (b) => b.roomId === room.id && b.bookingStatus === 'confirmed'
    );
    if (activeForRoom.length >= room.capacity) {
      res.status(409).json({ success: false, error: 'This room is currently full. Please choose another room.' });
      return;
    }

    const targetStudentUserId =
      ctx.user.role === 'student' ? ctx.user.id : String(req.body?.studentUserId || ctx.user.id);
    const targetStudentName =
      ctx.user.role === 'student' ? ctx.user.fullName : String(req.body?.studentName || '').trim();
    const targetStudentId =
      ctx.user.role === 'student'
        ? ctx.user.admissionNumber || ctx.user.studentId || ctx.user.username
        : String(req.body?.studentId || '').trim();

    if (!targetStudentName) {
      res.status(400).json({ success: false, error: 'Student name is required.' });
      return;
    }

    const alreadyBooked = state.hostelBookings.find(
      (b) =>
        b.bookingStatus === 'confirmed' &&
        b.termLabel === String(req.body?.termLabel || 'Current Term') &&
        b.studentUserId === targetStudentUserId &&
        ctx.user.role === 'student'
    );
    if (alreadyBooked) {
      res.status(409).json({
        success: false,
        error: `You already have an active hostel booking (${alreadyBooked.hostelName} Room ${alreadyBooked.roomNumber}).`,
      });
      return;
    }

    const usedBeds = new Set(activeForRoom.map((b) => b.bedNumber));
    let assignedBed = `Bed 1`;
    for (let i = 1; i <= room.capacity; i++) {
      const candidate = `Bed ${i}`;
      if (!usedBeds.has(candidate)) {
        assignedBed = candidate;
        break;
      }
    }

    const validMethods = ['Bank Transfer', 'Card', 'Mobile Money', 'Cash'];
    const paymentMethod = validMethods.includes(req.body?.paymentMethod) ? req.body.paymentMethod : 'Bank Transfer';
    const now = new Date().toISOString();
    const payRef = String(req.body?.paymentReference || '').trim() || nextUid(ctx.tenantId, 'PAY');

    const booking = {
      id: nextUid(ctx.tenantId, 'HBK'),
      receiptNumber: nextUid(ctx.tenantId, 'HST'),
      tenantId: ctx.tenantId,
      schoolName: getSchoolName(ctx.tenantId),
      roomId: room.id,
      hostelName: room.hostelName,
      roomNumber: room.roomNumber,
      bedNumber: assignedBed,
      studentUserId: targetStudentUserId,
      studentId: targetStudentId || targetStudentUserId,
      studentName: targetStudentName,
      classLevel: String(req.body?.classLevel || 'Boarding Student').trim(),
      termLabel: String(req.body?.termLabel || 'Current Term').trim(),
      amountDue: room.feePerTerm,
      amountPaid: room.feePerTerm,
      paymentMethod,
      paymentReference: payRef,
      paymentStatus: 'paid' as const,
      bookingStatus: 'confirmed' as const,
      bookedAt: now,
      paidAt: now,
    };

    state.hostelBookings.unshift(booking);
    store.save();
    audit(
      ctx,
      'hostel:booked_and_paid',
      'hostel',
      booking.receiptNumber,
      `${booking.studentName} booked ${room.hostelName} Room ${room.roomNumber} (${assignedBed}) and paid ${room.feePerTerm}.`
    );
    res.status(201).json({ success: true, booking });
  });

  router.patch('/hostel/bookings/:id/cancel', requireCsrf, (req, res) => {
    const ctx = resolveAuth(req, res, ['school_oos', 'student']);
    if (!ctx) return;
    const state = store.getTenant(ctx.tenantId);
    const booking = state.hostelBookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ success: false, error: 'Booking not found.' });
      return;
    }
    if (ctx.user.role === 'student' && booking.studentUserId !== ctx.user.id) {
      res.status(403).json({ success: false, error: 'You can only cancel your own booking.' });
      return;
    }
    booking.bookingStatus = 'cancelled';
    store.save();
    audit(ctx, 'hostel:booking_cancelled', 'hostel', booking.receiptNumber, `Cancelled hostel booking ${booking.receiptNumber}.`);
    res.json({ success: true, booking });
  });

  return router;
}
