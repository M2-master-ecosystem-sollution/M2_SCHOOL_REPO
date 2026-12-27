/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: Universal Reference Generator (ID Center)
 * Operation: CMD-009 (Architecture, Dual Identity & Naming Foundation)
 * 
 * M2 PUBLIC IDENTIFIER STANDARD:
 * Maintains strict separation between internal database UUIDs and external public identifiers.
 * Guarantees atomic issuance, collision prevention, tenant scoping, and comprehensive audit history.
 * 
 * Public ID Formats:
 * - School:            M2-SCH-000001
 * - Student:           M2-STU-000001
 * - Teacher:           M2-TCH-000001
 * - Staff:             M2-STF-000001
 * - Receipt:           M2-RCP-000001
 * - Payment:           M2-PAY-000001
 * - Admission:         M2-ADM-000001
 * - Application:       M2-APP-000001
 * - Library:           M2-LIB-000001
 * - Certificate:       M2-CERT-000001
 * - General reference: M2-REF-000001
 */

import { PublicEntityType, PublicIdPrefix, PublicReferenceRecord, TenantId, UserSession } from './types';
import { SecurityAuditEngine } from './audit-engine';
import { DatabaseAbstractionLayer } from './database-layer';
import { universalIdentityEngine } from './identity-engine';

export const PUBLIC_ID_PREFIXES: Record<PublicEntityType, PublicIdPrefix> = {
  school: 'M2-SCH',
  student: 'M2-STU',
  teacher: 'M2-TCH',
  staff: 'M2-STF',
  receipt: 'M2-RCP',
  payment: 'M2-PAY',
  admission: 'M2-ADM',
  application: 'M2-APP',
  library: 'M2-LIB',
  certificate: 'M2-CERT',
  reference: 'M2-REF',
  app_tracking: 'M2-TRK',
  app_backup: 'M2-BKP',
  app_update: 'M2-UPD',
};

export const PREFIX_TO_ENTITY_TYPE: Record<PublicIdPrefix, PublicEntityType> = {
  'M2-SCH': 'school',
  'M2-STU': 'student',
  'M2-TCH': 'teacher',
  'M2-STF': 'staff',
  'M2-RCP': 'receipt',
  'M2-PAY': 'payment',
  'M2-ADM': 'admission',
  'M2-APP': 'application',
  'M2-LIB': 'library',
  'M2-CERT': 'certificate',
  'M2-REF': 'reference',
  'M2-TRK': 'app_tracking',
  'M2-BKP': 'app_backup',
  'M2-UPD': 'app_update',
};

export class UniversalReferenceGenerator {
  private static instance: UniversalReferenceGenerator | null = null;
  private auditEngine: SecurityAuditEngine;
  private dal: DatabaseAbstractionLayer;

  // In-memory sequential sequence counters per partition
  // Key format: `${scope}:${prefix}` where scope is tenantId or 'global'
  private sequenceCounters: Map<string, number> = new Map();

  // Bi-directional mappings for Dual Identity: internal UUID <-> public identifier
  private internalToPublicMap: Map<string, string> = new Map();
  private publicToInternalMap: Map<string, string> = new Map();

  // Registry of all issued records for collision prevention and audit history
  private issuedRegistry: Map<string, PublicReferenceRecord> = new Map();

  // Mutex lock simulation to guarantee atomic issuance
  private isProcessing: boolean = false;

  private constructor() {
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.dal = DatabaseAbstractionLayer.getInstance();
    this.seedDefaultReferences();
  }

  public static getInstance(): UniversalReferenceGenerator {
    if (!UniversalReferenceGenerator.instance) {
      UniversalReferenceGenerator.instance = new UniversalReferenceGenerator();
    }
    return UniversalReferenceGenerator.instance;
  }

  /**
   * Pre-populates authoritative reference counters and known seed entities
   */
  private seedDefaultReferences(): void {
    // Seed initial school tenants
    const seedSchools = [
      { internalId: 'apex-high', name: 'Apex High School' },
      { internalId: 'beacon-prep', name: 'Beacon Preparatory' },
      { internalId: 'st-jude', name: 'St. Jude Academy' },
      { internalId: 'summit-stem', name: 'Summit STEM Institute' },
    ];

    seedSchools.forEach((s) => {
      this.issuePublicId('school', s.internalId, undefined, {
        id: 'sys-bootstrap',
        name: 'System Bootstrapper',
        role: 'system',
      });
    });

    // Seed initial students
    const seedStudents = [
      { internalId: 'stu-AAH-101', tenantId: 'apex-high' },
      { internalId: 'std-apex-001', tenantId: 'apex-high' },
      { internalId: 'std-apex-002', tenantId: 'apex-high' },
      { internalId: 'stu-BPS-101', tenantId: 'beacon-prep' },
      { internalId: 'stu-SJG-101', tenantId: 'st-jude' },
    ];

    seedStudents.forEach((st) => {
      this.issuePublicId('student', st.internalId, st.tenantId, {
        id: 'sys-bootstrap',
        name: 'System Bootstrapper',
        role: 'system',
      });
    });
  }

  /**
   * Atomically issues a unique, sequential public identifier adhering to M2 format
   * Ensures idempotency: requesting a public ID for an already-mapped internalId returns the existing ID.
   */
  public issuePublicId(
    entityType: PublicEntityType,
    internalId: string,
    tenantId?: TenantId,
    actor?: { id: string; name: string; role: string }
  ): string {
    // 1. Idempotency Check: if this internal UUID already has a public identifier, return it
    const existing = this.internalToPublicMap.get(internalId);
    if (existing) {
      return existing;
    }

    const prefix = PUBLIC_ID_PREFIXES[entityType];
    if (!prefix) {
      throw new Error(`Reference Generator Error: Unsupported entity type '${entityType}'.`);
    }

    // Determine sequence scope and school-specific UID prefix hierarchy
    // Schools remain global (M2-SCH-000001); all tenant entities use {SCH}-{TYPE}-000001
    const isGlobalScope = entityType === 'school' || !tenantId || tenantId === 'global' || tenantId === 'system';
    const scope = isGlobalScope ? 'global' : tenantId;
    const typeToken = prefix.replace(/^M2-/, '');
    const schoolPrefix = isGlobalScope
      ? 'M2'
      : universalIdentityEngine.getSchoolPrefix(tenantId, tenantId);
    const displayPrefix = `${schoolPrefix}-${typeToken}`;
    const counterKey = `${scope}:${displayPrefix}`;

    let sequence = (this.sequenceCounters.get(counterKey) || 0) + 1;
    let candidate = `${displayPrefix}-${String(sequence).padStart(6, '0')}`;

    // 2. Collision Prevention Loop: ensure candidate does not already exist
    while (this.issuedRegistry.has(candidate)) {
      sequence++;
      candidate = `${displayPrefix}-${String(sequence).padStart(6, '0')}`;
    }

    // Commit counter
    this.sequenceCounters.set(counterKey, sequence);

    // 3. Record Issued Reference
    const record: PublicReferenceRecord = {
      publicId: candidate,
      internalId,
      entityType,
      prefix,
      sequenceNumber: sequence,
      tenantId,
      issuedAt: new Date().toISOString(),
      actorId: actor?.id || 'system',
      actorRole: actor?.role || 'system',
    };

    this.issuedRegistry.set(candidate, record);
    this.internalToPublicMap.set(internalId, candidate);
    this.publicToInternalMap.set(candidate, internalId);

    // 4. Audit Log
    try {
      this.auditEngine.recordLog({
        tenantId: tenantId || 'global',
        actorId: actor?.id || 'system',
        actorName: actor?.name || 'System Reference Engine',
        actorRole: (actor?.role === 'system' ? 'clerk' : actor?.role || 'clerk') as any,
        action: 'reference:issued',
        targetType: (entityType === 'school' ? 'tenant' : entityType === 'student' ? 'student' : entityType === 'teacher' ? 'teacher' : entityType === 'payment' ? 'payment' : 'module') as any,
        targetId: candidate,
        details: `Issued authoritative public identifier ${candidate} for internal entity (${internalId}).`,
        severity: 'info',
      });
    } catch {
      // Audit engine non-fatal
    }

    return candidate;
  }

  /**
   * Resolves public identifier from internal database UUID
   */
  public getPublicId(internalId: string): string | undefined {
    return this.internalToPublicMap.get(internalId);
  }

  /**
   * Resolves internal database UUID from public identifier
   */
  public getInternalId(publicId: string): string | undefined {
    return this.publicToInternalMap.get(publicId);
  }

  /**
   * Validates whether a string matches the authoritative Public Identifier regex
   * Format: <M2|SCH>-<TYPE>-<6 DIGITS>
   */
  public static isValidFormat(id: string): boolean {
    if (!id || typeof id !== 'string') return false;
    const regex = /^(M2|[A-Z0-9]{3})-(SCH|STU|TCH|STF|RCP|PAY|ADM|APP|LIB|CERT|REF|TRK|BKP|UPD)-\d{6}$/;
    return regex.test(id);
  }

  public isValidPublicId(id: string): boolean {
    return UniversalReferenceGenerator.isValidFormat(id);
  }

  public resolveEntityTypeFromPublicId(publicId: string): PublicEntityType | undefined {
    const parsed = this.parsePublicId(publicId);
    return parsed.entityType;
  }

  /**
   * Parses public identifier into its constituent components
   */
  public parsePublicId(publicId: string): {
    isValid: boolean;
    prefix?: PublicIdPrefix;
    schoolPrefix?: string;
    entityType?: PublicEntityType;
    sequence?: number;
    sequenceNumber?: number;
    error?: string;
  } {
    if (!UniversalReferenceGenerator.isValidFormat(publicId)) {
      return { isValid: false, error: `Invalid Public Identifier format: '${publicId}'. Expected format: <SCH>-<PREFIX>-000001.` };
    }

    const parts = publicId.split('-');
    const schoolPrefix = parts[0];
    const prefix = `M2-${parts[1]}` as PublicIdPrefix;
    const sequence = parseInt(parts[2], 10);
    const entityType = PREFIX_TO_ENTITY_TYPE[prefix];

    return {
      isValid: true,
      prefix,
      schoolPrefix,
      entityType,
      sequence,
      sequenceNumber: sequence,
    };
  }

  /**
   * Retrieves complete audit history of issued public identifiers
   */
  public getAuditHistory(entityType?: PublicEntityType, tenantId?: TenantId): PublicReferenceRecord[] {
    let list = Array.from(this.issuedRegistry.values());
    if (entityType) {
      list = list.filter((r) => r.entityType === entityType);
    }
    if (tenantId) {
      list = list.filter((r) => r.tenantId === tenantId);
    }
    return list.sort((a, b) => b.sequenceNumber - a.sequenceNumber);
  }

  /**
   * Helper to ensure an entity has a public identifier attached for clean UI presentation
   */
  public ensureStudentPublicId(studentId: string, tenantId?: TenantId): string {
    return this.issuePublicId('student', studentId, tenantId);
  }

  public ensureSchoolPublicId(schoolId: string): string {
    return this.issuePublicId('school', schoolId);
  }

  public ensurePaymentPublicId(paymentId: string, tenantId?: TenantId): string {
    return this.issuePublicId('payment', paymentId, tenantId);
  }

  public ensureReceiptPublicId(receiptId: string, tenantId?: TenantId): string {
    return this.issuePublicId('receipt', receiptId, tenantId);
  }

  public ensureAdmissionPublicId(admissionId: string, tenantId?: TenantId): string {
    return this.issuePublicId('admission', admissionId, tenantId);
  }
}
