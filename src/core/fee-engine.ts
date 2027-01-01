/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: Student Fee Verification & Payment Register Engine
 * Operation: STUDENT FEE VERIFICATION & PAYMENT REGISTER
 * Strict Multi-Tenant Financial Partitioning, Exclusive Bursar Controls & Immutable Audit
 */

import { SchoolSectionCategory, TenantId, UserSession } from './types';
import { SecurityAuditEngine } from './audit-engine';
import { DatabaseAbstractionLayer } from './database-layer';
import { CentralDataEngine } from './data-engine';
import { OfflineFirstEngine, resolveConflict } from './offline-engine';

export type FeePaymentStatus = 'PAID' | 'PARTIALLY_PAID' | 'UNPAID';

export interface FeeAuditEntry {
  id: string;
  timestamp: string;
  action: 'payment_recorded' | 'payment_verified' | 'balance_adjusted' | 'term_initialized';
  bursarId: string;
  bursarName: string;
  previousPaid: number;
  newPaid: number;
  previousBalance: number;
  newBalance: number;
  receiptNumber?: string;
  referenceNumber?: string;
  reason?: string;
}

export interface StudentFeeRecord {
  id: string;
  tenantId: TenantId;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  sectionCategory: SchoolSectionCategory;
  classLevel: string;
  stream: string;
  academicSession: string; // e.g., '2026/2027'
  academicTerm: string;    // e.g., 'Term 1', 'Term 2', 'Term 3'
  totalSchoolFees: number;
  amountPaid: number;
  outstandingBalance: number;
  paymentStatus: FeePaymentStatus;
  isVerified: boolean;
  paymentDate?: string;
  receiptNumber?: string;
  referenceNumber?: string;
  paymentMethod?: 'Bank Transfer' | 'Cash' | 'Mobile Money' | 'POS';
  recordingBursarId?: string;
  recordingBursarName?: string;
  verifiedByBursarId?: string;
  verifiedAt?: string;
  auditTrail: FeeAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export class StudentFeeEngine {
  private static instance: StudentFeeEngine | null = null;
  private dal: DatabaseAbstractionLayer;
  private auditEngine: SecurityAuditEngine;
  private dataEngine: CentralDataEngine;
  private feeCache: Map<string, StudentFeeRecord[]> = new Map(); // key: `${tenantId}:${session}:${term}`

  private constructor() {
    this.dal = DatabaseAbstractionLayer.getInstance();
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.dataEngine = CentralDataEngine.getInstance();
  }

  public static getInstance(): StudentFeeEngine {
    if (!StudentFeeEngine.instance) {
      StudentFeeEngine.instance = new StudentFeeEngine();
    }
    return StudentFeeEngine.instance;
  }

  /**
   * Helper to derive fee payment status based on authoritative rules:
   * A student becomes GREEN (PAID) only when required fee has been fully paid AND transaction is verified!
   */
  public static calculateStatus(totalFees: number, amountPaid: number, isVerified: boolean): FeePaymentStatus {
    if (amountPaid >= totalFees && isVerified) {
      return 'PAID';
    }
    if (amountPaid > 0) {
      return 'PARTIALLY_PAID';
    }
    return 'UNPAID';
  }

  /**
   * Retrieves or initializes term fee register for a given tenant, session, and term with RBAC enforcement.
   * All authenticated roles (including Super Admin in read-only oversight mode) may view.
   * Students receive strictly ONLY their own personal payment record(s).
   */
  public async getFeeRegister(
    tenantId: TenantId,
    academicSession: string,
    academicTerm: string,
    userSession?: UserSession | null
  ): Promise<{ success: boolean; records: StudentFeeRecord[]; error?: string }> {
    // 1. RBAC Accessibility Check
    if (userSession) {
      // Super Admin has read-only visibility across all schools; school-scoped roles are restricted to allowed tenants
      if (userSession.role !== 'super_admin' && !userSession.allowedTenantIds.includes(tenantId)) {
        return {
          success: false,
          records: [],
          error: `Unauthorized: User session is not bound to school tenant '${tenantId}'.`,
        };
      }
    }

    const cacheKey = `${tenantId}:${academicSession}:${academicTerm}`;
    let records = this.feeCache.get(cacheKey);

    if (!records) {
      // Attempt to load from DAL persistence
      records =
        (await this.dal.getCollection<StudentFeeRecord>(
          tenantId,
          `fee_register_${academicSession}_${academicTerm}`
        )) || [];

      // If empty for this term, initialize from enrolled students baseline
      if (records.length === 0) {
        records = await this.seedTermFeeRecords(tenantId, academicSession, academicTerm);
        await this.dal.saveCollection(tenantId, `fee_register_${academicSession}_${academicTerm}`, records);
      }

      this.feeCache.set(cacheKey, records);
    }

    // Sync with Express server online when running in browser
    if (typeof window !== 'undefined' && typeof fetch === 'function' && userSession) {
      try {
        const res = await fetch(
          `/api/fees/register?tenantId=${encodeURIComponent(tenantId)}&session=${encodeURIComponent(
            academicSession
          )}&term=${encodeURIComponent(academicTerm)}`,
          { credentials: 'include' }
        );
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.records) && data.records.length > 0) {
            if (userSession.role === 'student') {
              return { success: true, records: data.records };
            }
            const offlineEngine = OfflineFirstEngine.getInstance();
            const mergedMap = new Map<string, StudentFeeRecord>();
            for (const r of records) mergedMap.set(r.id, r);
            for (const serverRec of data.records as StudentFeeRecord[]) {
              const localRec = mergedMap.get(serverRec.id);
              if (!localRec) {
                mergedMap.set(serverRec.id, serverRec);
              } else {
                const hasPending = await offlineEngine.hasPendingForEntity(
                  tenantId,
                  'fee_record',
                  serverRec.id
                );
                const { resolved } = resolveConflict(
                  localRec,
                  serverRec,
                  'latest_timestamp_wins',
                  hasPending
                );
                mergedMap.set(serverRec.id, resolved);
              }
            }
            records = Array.from(mergedMap.values());
            this.feeCache.set(cacheKey, records);
            await this.dal.saveCollection(tenantId, `fee_register_${academicSession}_${academicTerm}`, records);
          }
        }
      } catch {
        // Offline fallback cleanly uses local cache
      }
    }

    // 2. Student Role Filtering: Students can view their OWN payment records ONLY
    if (userSession && userSession.role === 'student') {
      const studentId = userSession.studentId;
      const ownAdmission = (userSession.admissionNumber || userSession.username || '').toLowerCase().trim();

      const personalRecords = records.filter(
        (r) =>
          (studentId && r.studentId === studentId) ||
          (ownAdmission.length > 0 && r.admissionNumber.toLowerCase() === ownAdmission)
      );

      return { success: true, records: personalRecords };
    }

    // School Admin (edit+view), Super Admin (view), Bursar (view), Teachers & Staff (view)
    return { success: true, records };
  }

  private async syncRecordOnline(tenantId: TenantId, record: StudentFeeRecord): Promise<void> {
    if (typeof window === 'undefined') return;
    await OfflineFirstEngine.getInstance().enqueueOperation({
      tenantId,
      entityType: 'fee_record',
      entityId: record.id,
      method: 'PUT',
      endpoint: `/api/fees/records/${encodeURIComponent(record.id)}`,
      payload: { tenantId, record },
      allowedRoles: ['school_admin'],
      coalesce: true,
    });
  }

  public async upsertSyncedRecord(
    tenantId: TenantId,
    record: StudentFeeRecord,
    adminSession: UserSession | null
  ): Promise<{ success: boolean; record?: StudentFeeRecord; error?: string }> {
    if (!adminSession || adminSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only an authorized School Administrator can update student fee register records.',
      };
    }
    if (!adminSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: School Admin is not authorized for school '${tenantId}'.`,
      };
    }

    const sessionLabel = record.academicSession || '2026/2027';
    const termLabel = record.academicTerm || 'Term 1';
    await this.getFeeRegister(tenantId, sessionLabel, termLabel, adminSession);
    const cacheKey = `${tenantId}:${sessionLabel}:${termLabel}`;
    const list = this.feeCache.get(cacheKey) || [];
    const safeRecord: StudentFeeRecord = {
      ...record,
      tenantId,
      updatedAt: new Date().toISOString(),
    };
    const idx = list.findIndex((r) => r.id === safeRecord.id);
    if (idx >= 0) {
      list[idx] = safeRecord;
    } else {
      list.push(safeRecord);
    }
    this.feeCache.set(cacheKey, list);
    await this.dal.saveCollection(tenantId, `fee_register_${sessionLabel}_${termLabel}`, list);
    return { success: true, record: safeRecord };
  }

  /**
   * Records a payment transaction — EXCLUSIVE SCHOOL ADMIN PERMISSION
   */
  public async recordPayment(
    tenantId: TenantId,
    recordId: string,
    payment: {
      amount: number;
      paymentMethod: 'Bank Transfer' | 'Cash' | 'Mobile Money' | 'POS';
      referenceNumber?: string;
      receiptNumber?: string;
      verifyImmediately?: boolean;
    },
    adminSession: UserSession | null
  ): Promise<{ success: boolean; record?: StudentFeeRecord; error?: string }> {
    // 1. Strict Server/Client-Side Role Enforcement: ONLY School Admin can edit the payment register
    if (!adminSession || adminSession.role !== 'school_admin') {
      return {
        success: false,
        error:
          'Forbidden: Only an authenticated School Administrator can edit the student payment register or record payments.',
      };
    }

    if (!adminSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: School Admin is not authorized for school '${tenantId}'.`,
      };
    }

    if (payment.amount <= 0) {
      return { success: false, error: 'Payment amount must be greater than zero.' };
    }

    // Locate record across cache or search active registers
    let targetRecord: StudentFeeRecord | null = null;
    let targetCacheKey = '';

    for (const [key, list] of this.feeCache.entries()) {
      if (key.startsWith(`${tenantId}:`)) {
        const found = list.find((r) => r.id === recordId);
        if (found) {
          targetRecord = found;
          targetCacheKey = key;
          break;
        }
      }
    }

    if (!targetRecord) {
      return { success: false, error: `Fee record '${recordId}' not found.` };
    }

    const previousPaid = targetRecord.amountPaid;
    const previousBalance = targetRecord.outstandingBalance;
    const newPaid = previousPaid + payment.amount;
    const newBalance = Math.max(0, targetRecord.totalSchoolFees - newPaid);
    const isVerified = Boolean(payment.verifyImmediately);
    const receiptNum =
      payment.receiptNumber || `REC-${tenantId.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    const refNum =
      payment.referenceNumber || `TXN-${tenantId.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const nowTimestamp = new Date().toISOString();

    const auditEntry: FeeAuditEntry = {
      id: `fa-${Date.now()}`,
      timestamp: nowTimestamp,
      action: isVerified ? 'payment_verified' : 'payment_recorded',
      bursarId: adminSession.id,
      bursarName: adminSession.fullName,
      previousPaid,
      newPaid,
      previousBalance,
      newBalance,
      receiptNumber: receiptNum,
      referenceNumber: refNum,
      reason: `School Admin recorded payment of $${payment.amount} via ${payment.paymentMethod}`,
    };

    targetRecord.amountPaid = newPaid;
    targetRecord.outstandingBalance = newBalance;
    targetRecord.paymentDate = nowTimestamp.split('T')[0];
    targetRecord.receiptNumber = receiptNum;
    targetRecord.referenceNumber = refNum;
    targetRecord.paymentMethod = payment.paymentMethod;
    targetRecord.recordingBursarId = adminSession.id;
    targetRecord.recordingBursarName = adminSession.fullName;
    targetRecord.isVerified = isVerified;
    if (isVerified) {
      targetRecord.verifiedByBursarId = adminSession.id;
      targetRecord.verifiedAt = nowTimestamp;
    }
    targetRecord.paymentStatus = StudentFeeEngine.calculateStatus(
      targetRecord.totalSchoolFees,
      newPaid,
      targetRecord.isVerified
    );
    targetRecord.auditTrail.push(auditEntry);
    targetRecord.updatedAt = nowTimestamp;

    // Persist to DAL & sync online
    const [, session, term] = targetCacheKey.split(':');
    await this.dal.saveCollection(
      tenantId,
      `fee_register_${session}_${term}`,
      this.feeCache.get(targetCacheKey) || []
    );
    await this.syncRecordOnline(tenantId, targetRecord);

    // Notify Central DataEngine to synchronize global payment ledger
    await this.dataEngine.recordPayment(tenantId, {
      studentId: targetRecord.studentId,
      studentAdmissionNo: targetRecord.admissionNumber,
      studentName: targetRecord.studentName,
      amount: payment.amount,
      paymentDate: nowTimestamp,
      paymentMethod: payment.paymentMethod,
      referenceNumber: refNum,
      termId: `term-${term.toLowerCase().replace(/\s+/g, '-')}`,
      purpose: 'Tuition',
      recordedBy: adminSession.fullName,
    });

    // Security Audit Log
    this.auditEngine.recordLog({
      tenantId,
      actorId: adminSession.id,
      actorName: adminSession.fullName,
      actorRole: 'school_admin',
      action: 'fee:payment_recorded',
      targetType: 'payment',
      targetId: targetRecord.id,
      details: `School Admin ${adminSession.fullName} recorded $${payment.amount} for student ${targetRecord.studentName} (${targetRecord.admissionNumber}). New Balance: $${newBalance}. Status: ${targetRecord.paymentStatus}. Receipt: ${receiptNum}.`,
      severity: 'info',
    });

    return { success: true, record: targetRecord };
  }

  /**
   * Verifies an existing payment transaction — EXCLUSIVE SCHOOL ADMIN PERMISSION
   * Turns student GREEN only if fully paid and verified
   */
  public async verifyPayment(
    tenantId: TenantId,
    recordId: string,
    adminSession: UserSession | null
  ): Promise<{ success: boolean; record?: StudentFeeRecord; error?: string }> {
    if (!adminSession || adminSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only an authorized School Administrator can verify payment transactions.',
      };
    }

    if (!adminSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: School Admin is not authorized for school '${tenantId}'.`,
      };
    }

    let targetRecord: StudentFeeRecord | null = null;
    let targetCacheKey = '';

    for (const [key, list] of this.feeCache.entries()) {
      if (key.startsWith(`${tenantId}:`)) {
        const found = list.find((r) => r.id === recordId);
        if (found) {
          targetRecord = found;
          targetCacheKey = key;
          break;
        }
      }
    }

    if (!targetRecord) {
      return { success: false, error: `Fee record '${recordId}' not found.` };
    }

    const nowTimestamp = new Date().toISOString();
    targetRecord.isVerified = true;
    targetRecord.verifiedByBursarId = adminSession.id;
    targetRecord.verifiedAt = nowTimestamp;
    targetRecord.paymentStatus = StudentFeeEngine.calculateStatus(
      targetRecord.totalSchoolFees,
      targetRecord.amountPaid,
      true
    );
    targetRecord.updatedAt = nowTimestamp;

    targetRecord.auditTrail.push({
      id: `fa-${Date.now()}`,
      timestamp: nowTimestamp,
      action: 'payment_verified',
      bursarId: adminSession.id,
      bursarName: adminSession.fullName,
      previousPaid: targetRecord.amountPaid,
      newPaid: targetRecord.amountPaid,
      previousBalance: targetRecord.outstandingBalance,
      newBalance: targetRecord.outstandingBalance,
      receiptNumber: targetRecord.receiptNumber,
      referenceNumber: targetRecord.referenceNumber,
      reason: 'Transaction formally verified and reconciled by School Admin.',
    });

    const [, session, term] = targetCacheKey.split(':');
    await this.dal.saveCollection(
      tenantId,
      `fee_register_${session}_${term}`,
      this.feeCache.get(targetCacheKey) || []
    );
    await this.syncRecordOnline(tenantId, targetRecord);

    this.auditEngine.recordLog({
      tenantId,
      actorId: adminSession.id,
      actorName: adminSession.fullName,
      actorRole: 'school_admin',
      action: 'fee:payment_verified',
      targetType: 'payment',
      targetId: targetRecord.id,
      details: `Payment verification completed by School Admin ${adminSession.fullName} for ${targetRecord.studentName} (${targetRecord.admissionNumber}). Status transitioned to ${targetRecord.paymentStatus}.`,
      severity: 'info',
    });

    return { success: true, record: targetRecord };
  }

  /**
   * Corrects or adjusts a payment record (amount paid and/or total fee) — EXCLUSIVE SCHOOL ADMIN PERMISSION
   */
  public async adjustPayment(
    tenantId: TenantId,
    recordId: string,
    adjustment: {
      newAmountPaid: number;
      newTotalFees?: number;
      reason: string;
    },
    adminSession: UserSession | null
  ): Promise<{ success: boolean; record?: StudentFeeRecord; error?: string }> {
    if (!adminSession || adminSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only an authorized School Administrator can edit or adjust the payment register.',
      };
    }

    if (!adminSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: School Admin is not authorized for school '${tenantId}'.`,
      };
    }

    if (!adjustment.reason || adjustment.reason.trim().length < 5) {
      return {
        success: false,
        error: 'Adjustment rejected: A formal audit reason (minimum 5 characters) is required for financial adjustments.',
      };
    }

    let targetRecord: StudentFeeRecord | null = null;
    let targetCacheKey = '';

    for (const [key, list] of this.feeCache.entries()) {
      if (key.startsWith(`${tenantId}:`)) {
        const found = list.find((r) => r.id === recordId);
        if (found) {
          targetRecord = found;
          targetCacheKey = key;
          break;
        }
      }
    }

    if (!targetRecord) {
      return { success: false, error: `Fee record '${recordId}' not found.` };
    }

    const previousPaid = targetRecord.amountPaid;
    const previousBalance = targetRecord.outstandingBalance;
    if (typeof adjustment.newTotalFees === 'number' && Number.isFinite(adjustment.newTotalFees) && adjustment.newTotalFees >= 0) {
      targetRecord.totalSchoolFees = adjustment.newTotalFees;
    }
    const newPaid = Math.max(0, adjustment.newAmountPaid);
    const newBalance = Math.max(0, targetRecord.totalSchoolFees - newPaid);
    const nowTimestamp = new Date().toISOString();

    targetRecord.amountPaid = newPaid;
    targetRecord.outstandingBalance = newBalance;
    targetRecord.paymentStatus = StudentFeeEngine.calculateStatus(
      targetRecord.totalSchoolFees,
      newPaid,
      targetRecord.isVerified
    );
    targetRecord.updatedAt = nowTimestamp;

    targetRecord.auditTrail.push({
      id: `fa-${Date.now()}`,
      timestamp: nowTimestamp,
      action: 'balance_adjusted',
      bursarId: adminSession.id,
      bursarName: adminSession.fullName,
      previousPaid,
      newPaid,
      previousBalance,
      newBalance,
      reason: `Audited Correction: ${adjustment.reason.trim()}`,
    });

    const [, session, term] = targetCacheKey.split(':');
    await this.dal.saveCollection(
      tenantId,
      `fee_register_${session}_${term}`,
      this.feeCache.get(targetCacheKey) || []
    );
    await this.syncRecordOnline(tenantId, targetRecord);

    this.auditEngine.recordLog({
      tenantId,
      actorId: adminSession.id,
      actorName: adminSession.fullName,
      actorRole: 'school_admin',
      action: 'fee:balance_adjusted',
      targetType: 'payment',
      targetId: targetRecord.id,
      details: `Audited financial adjustment by School Admin ${adminSession.fullName} for ${targetRecord.studentName}. Paid adjusted from $${previousPaid} to $${newPaid}. Reason: ${adjustment.reason}`,
      severity: 'warning',
    });

    return { success: true, record: targetRecord };
  }

  /**
   * Initializes a new academic term fee register, preserving all historical transactions — EXCLUSIVE SCHOOL ADMIN PERMISSION
   */
  public async initializeNewTermRegister(
    tenantId: TenantId,
    academicSession: string,
    newTerm: string,
    adminSession: UserSession | null
  ): Promise<{ success: boolean; count?: number; error?: string }> {
    if (!adminSession || adminSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only an authorized School Administrator can initialize a new term fee register.',
      };
    }

    if (!adminSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: School Admin is not authorized for school '${tenantId}'.`,
      };
    }

    const cacheKey = `${tenantId}:${academicSession}:${newTerm}`;
    if (this.feeCache.has(cacheKey)) {
      return { success: true, count: this.feeCache.get(cacheKey)?.length };
    }

    const records = await this.seedTermFeeRecords(tenantId, academicSession, newTerm);
    this.feeCache.set(cacheKey, records);
    await this.dal.saveCollection(tenantId, `fee_register_${academicSession}_${newTerm}`, records);

    this.auditEngine.recordLog({
      tenantId,
      actorId: adminSession.id,
      actorName: adminSession.fullName,
      actorRole: 'school_admin',
      action: 'fee:term_initialized',
      targetType: 'payment',
      targetId: cacheKey,
      details: `School Admin ${adminSession.fullName} initialized fee register for Session ${academicSession} - ${newTerm} with ${records.length} student records. Historical term records preserved.`,
      severity: 'info',
    });

    return { success: true, count: records.length };
  }

  /**
   * Internal generator to bind enrolled students to a new term fee register
   */
  private async seedTermFeeRecords(
    tenantId: TenantId,
    academicSession: string,
    academicTerm: string
  ): Promise<StudentFeeRecord[]> {
    const students = await this.dataEngine.getStudents(tenantId);
    const now = new Date().toISOString();

    return students.map((s, idx) => {
      const termFee = s.totalTuitionDue > 0 ? Math.round(s.totalTuitionDue / 3) : 1200;
      
      // For seed realism on Term 1, simulate first student fully paid & verified, second partial, third unpaid
      let initialPaid = 0;
      let isVerified = false;
      let paymentDate: string | undefined;
      let receiptNumber: string | undefined;
      let refNumber: string | undefined;

      if (academicTerm === 'Term 1') {
        if (idx === 0) {
          initialPaid = termFee;
          isVerified = true;
          paymentDate = '2026-01-15';
          receiptNumber = `REC-${tenantId.toUpperCase()}-001`;
          refNumber = `TXN-${tenantId.toUpperCase()}-90111`;
        } else if (idx === 1) {
          initialPaid = Math.round(termFee / 2);
          isVerified = false;
          paymentDate = '2026-01-20';
          receiptNumber = `REC-${tenantId.toUpperCase()}-002`;
          refNumber = `TXN-${tenantId.toUpperCase()}-90122`;
        }
      }

      const balance = Math.max(0, termFee - initialPaid);
      const status = StudentFeeEngine.calculateStatus(termFee, initialPaid, isVerified);

      return {
        id: `fee-${tenantId}-${academicSession.replace('/', '-')}-${academicTerm.replace(/\s+/g, '-')}-${s.id}`,
        tenantId,
        studentId: s.id,
        admissionNumber: s.admissionNumber,
        studentName: s.fullName,
        sectionCategory: s.sectionCategory || 'Secondary',
        classLevel: s.gradeLevel,
        stream: s.stream,
        academicSession,
        academicTerm,
        totalSchoolFees: termFee,
        amountPaid: initialPaid,
        outstandingBalance: balance,
        paymentStatus: status,
        isVerified,
        paymentDate,
        receiptNumber,
        referenceNumber: refNumber,
        paymentMethod: initialPaid > 0 ? 'Bank Transfer' : undefined,
        recordingBursarId: initialPaid > 0 ? 'usr-bursar-01' : undefined,
        recordingBursarName: initialPaid > 0 ? 'Claire Daniels' : undefined,
        verifiedByBursarId: isVerified ? 'usr-bursar-01' : undefined,
        verifiedAt: isVerified ? now : undefined,
        auditTrail: [
          {
            id: `fa-${s.id}-init`,
            timestamp: now,
            action: 'term_initialized',
            bursarId: 'usr-bursar-01',
            bursarName: 'Claire Daniels',
            previousPaid: 0,
            newPaid: initialPaid,
            previousBalance: termFee,
            newBalance: balance,
            reason: `Initialized fee baseline for ${academicSession} ${academicTerm}`,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
    });
  }
}
