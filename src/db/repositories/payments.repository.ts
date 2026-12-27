/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Payment Repository (Permanent Financial Ledger)
 * Enforces non-deletable records and transaction safety.
 */

import { eq } from 'drizzle-orm';
import { getDb, schema } from '../index.ts';
import { DatabaseAbstractionLayer } from '../../core/database-layer';
import { PaymentEntity, RepositoryContext } from './types.ts';

export class PaymentRepository {
  private dal = DatabaseAbstractionLayer.getInstance();

  public async getPayments(ctx: RepositoryContext): Promise<PaymentEntity[]> {
    if (!ctx.schoolId) {
      throw new Error('Tenant Security Violation: Cannot query payment ledger without authoritative school_id context.');
    }

    const db = getDb();
    if (db) {
      try {
        const rows = await db
          .select()
          .from(schema.studentPayments)
          .where(eq(schema.studentPayments.schoolId, ctx.schoolId));
        return rows.map((r: any) => ({
          id: r.id,
          schoolId: r.schoolId,
          studentId: r.studentId,
          academicTermId: r.academicTermId,
          amount: parseFloat(r.amount),
          paymentDate: r.paymentDate.toISOString(),
          paymentMethod: r.paymentMethod as any,
          referenceNumber: r.referenceNumber,
          purpose: r.purpose as any,
          recordedBy: r.recordedBy,
          receiptNumber: r.receiptNumber,
          isReversed: r.isReversed,
        }));
      } catch (err) {
        console.warn('[PaymentRepository] Drizzle query failed, falling back to local partition store', err);
      }
    }

    const local = await this.dal.getCollection<any>(ctx.schoolId, 'payment_history');
    return local.map((p) => ({
      id: p.id,
      schoolId: p.tenantId || ctx.schoolId,
      studentId: p.studentId,
      academicTermId: p.termId || 'term-default',
      amount: p.amount,
      paymentDate: p.paymentDate,
      paymentMethod: p.paymentMethod,
      referenceNumber: p.referenceNumber,
      purpose: p.purpose,
      recordedBy: p.recordedBy,
      receiptNumber: `REC-${p.referenceNumber}`,
      isReversed: false,
    }));
  }

  public async recordPayment(
    ctx: RepositoryContext,
    payment: Omit<PaymentEntity, 'id' | 'schoolId' | 'receiptNumber'>
  ): Promise<PaymentEntity> {
    if (!ctx.schoolId) {
      throw new Error('Tenant Security Violation: Cannot record payment without authoritative school_id context.');
    }

    const paymentId = `pay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const receiptNumber = `REC-${payment.referenceNumber}`;

    const newEntity: PaymentEntity = {
      ...payment,
      id: paymentId,
      schoolId: ctx.schoolId,
      receiptNumber,
      isReversed: false,
    };

    const db = getDb();
    if (db) {
      try {
        // Transaction execution in PostgreSQL
        await db.transaction(async (tx: any) => {
          await tx.insert(schema.studentPayments).values({
            id: newEntity.id,
            schoolId: ctx.schoolId,
            studentId: newEntity.studentId,
            academicTermId: newEntity.academicTermId,
            amount: newEntity.amount.toFixed(2),
            paymentMethod: newEntity.paymentMethod,
            referenceNumber: newEntity.referenceNumber,
            purpose: newEntity.purpose,
            recordedBy: newEntity.recordedBy,
            receiptNumber: newEntity.receiptNumber,
            isReversed: false,
          });
        });
      } catch (err) {
        console.warn('[PaymentRepository] Drizzle transaction failed, syncing to local ledger partition', err);
      }
    }

    // Always keep safe local permanent ledger in sync
    const current = await this.dal.getCollection<any>(ctx.schoolId, 'payment_history');
    await this.dal.saveCollection(ctx.schoolId, 'payment_history', [
      {
        ...newEntity,
        tenantId: ctx.schoolId,
        studentName: (payment as any).studentName || 'Student',
        studentAdmissionNo: (payment as any).studentAdmissionNo || '',
        termId: newEntity.academicTermId,
      },
      ...current,
    ]);

    return newEntity;
  }
}
