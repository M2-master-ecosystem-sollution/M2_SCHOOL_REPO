/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 12: Backup & Recovery Architecture
 * Tenant Data Preservation, Snapshot Export, and Disaster Recovery
 */

import { CentralDataEngine } from './data-engine';
import { DatabaseAbstractionLayer } from './database-layer';
import { SecurityAuditEngine } from './audit-engine';
import { TenantId, UserSession } from './types';

export interface TenantSnapshot {
  tenantId: TenantId;
  version: string;
  exportedAt: string;
  checksum: string;
  payload: {
    studentsCount: number;
    teachersCount: number;
    paymentsCount: number;
    termsCount: number;
    students: any[];
    teachers: any[];
    payments: any[];
    terms: any[];
  };
}

export class BackupRecoveryEngine {
  private static instance: BackupRecoveryEngine | null = null;
  private dataEngine: CentralDataEngine;
  private dal: DatabaseAbstractionLayer;
  private auditEngine: SecurityAuditEngine;

  private constructor() {
    this.dataEngine = CentralDataEngine.getInstance();
    this.dal = DatabaseAbstractionLayer.getInstance();
    this.auditEngine = SecurityAuditEngine.getInstance();
  }

  public static getInstance(): BackupRecoveryEngine {
    if (!BackupRecoveryEngine.instance) {
      BackupRecoveryEngine.instance = new BackupRecoveryEngine();
    }
    return BackupRecoveryEngine.instance;
  }

  public async exportTenantSnapshot(tenantId: TenantId, actor: UserSession): Promise<TenantSnapshot> {
    const students = await this.dataEngine.getStudents(tenantId);
    const teachers = await this.dataEngine.getTeachers(tenantId);
    const payments = await this.dataEngine.getPayments(tenantId);
    const terms = await this.dataEngine.getTerms(tenantId);

    const snapshot: TenantSnapshot = {
      tenantId,
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      checksum: `snap-${tenantId}-${Date.now().toString(36)}`,
      payload: {
        studentsCount: students.length,
        teachersCount: teachers.length,
        paymentsCount: payments.length,
        termsCount: terms.length,
        students,
        teachers,
        payments,
        terms,
      },
    };

    await this.auditEngine.logEvent(
      tenantId,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'TENANT_BACKUP_EXPORTED',
      'backup',
      snapshot.checksum,
      `Full institutional backup snapshot generated: ${students.length} students, ${teachers.length} teachers, ${payments.length} ledger records.`
    );

    return snapshot;
  }

  public async restoreTenantSnapshot(snapshot: TenantSnapshot, actor: UserSession): Promise<{ success: boolean; message: string }> {
    if (!snapshot || !snapshot.tenantId || !snapshot.payload) {
      throw new Error('Invalid snapshot structure: Cannot restore corrupt backup payload.');
    }

    const { tenantId, payload } = snapshot;

    await this.dal.saveCollection(tenantId, 'students', payload.students || []);
    await this.dal.saveCollection(tenantId, 'teachers', payload.teachers || []);
    await this.dal.saveCollection(tenantId, 'payment_history', payload.payments || []);
    await this.dal.saveCollection(tenantId, 'terms', payload.terms || []);

    await this.auditEngine.logEvent(
      tenantId,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'TENANT_BACKUP_RESTORED',
      'backup',
      snapshot.checksum,
      `Institutional restore completed from snapshot checksum ${snapshot.checksum}.`,
      'security'
    );

    return {
      success: true,
      message: `Tenant data restored: ${payload.studentsCount} students, ${payload.teachersCount} teachers, ${payload.paymentsCount} payments.`,
    };
  }
}
