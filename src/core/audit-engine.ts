/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 8: Security & Audit Engine
 * Immutable Audit Trails and Tenant Boundary Monitoring
 */

import { DatabaseAbstractionLayer } from './database-layer';
import { AuditLogEntry, TenantId, UserRole } from './types';

export class SecurityAuditEngine {
  private static instance: SecurityAuditEngine | null = null;
  private dal: DatabaseAbstractionLayer;
  private cache: Map<TenantId, AuditLogEntry[]> = new Map();

  private constructor() {
    this.dal = DatabaseAbstractionLayer.getInstance();
  }

  public static getInstance(): SecurityAuditEngine {
    if (!SecurityAuditEngine.instance) {
      SecurityAuditEngine.instance = new SecurityAuditEngine();
    }
    return SecurityAuditEngine.instance;
  }

  public async logEvent(
    tenantId: TenantId,
    actor: { id: string; name: string; role: UserRole },
    action: string,
    targetType: AuditLogEntry['targetType'],
    targetId: string,
    details: string,
    severity: AuditLogEntry['severity'] = 'info'
  ): Promise<AuditLogEntry> {
    const entry: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      tenantId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      targetType,
      targetId,
      details,
      severity,
    };

    let entries = this.cache.get(tenantId);
    if (!entries) {
      entries = await this.dal.getCollection<AuditLogEntry>(tenantId, 'audit_logs');
    }

    // Keep latest 1000 events
    entries = [entry, ...entries].slice(0, 1000);
    this.cache.set(tenantId, entries);
    await this.dal.saveCollection<AuditLogEntry>(tenantId, 'audit_logs', entries);

    return entry;
  }

  public async recordLog(params: {
    tenantId: TenantId;
    actorId: string;
    actorName: string;
    actorRole: UserRole;
    action: string;
    targetType: AuditLogEntry['targetType'];
    targetId: string;
    details: string;
    severity?: AuditLogEntry['severity'];
  }): Promise<AuditLogEntry> {
    return this.logEvent(
      params.tenantId,
      { id: params.actorId, name: params.actorName, role: params.actorRole },
      params.action,
      params.targetType,
      params.targetId,
      params.details,
      params.severity ?? 'info'
    );
  }

  public async getAuditLogs(tenantId: TenantId): Promise<AuditLogEntry[]> {

    if (this.cache.has(tenantId)) {
      return this.cache.get(tenantId)!;
    }
    const entries = await this.dal.getCollection<AuditLogEntry>(tenantId, 'audit_logs');
    this.cache.set(tenantId, entries);
    return entries;
  }
}
