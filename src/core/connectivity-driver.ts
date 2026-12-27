/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Universal Connectivity Driver Engine
 * Always-On Background Cross-Module Orchestrator, Safety Guard & Zero-Delay Event Bus
 *
 * Responsibilities:
 * 1. Maintains an authoritative topology connecting every active module to its partner modules.
 * 2. Executes cross-module commands & events synchronously with 0ms UI dispatch delay.
 * 3. Enforces role & tenant safety boundaries on every cross-module command.
 * 4. Runs silent background health, dependency self-healing, and optimization sweeps.
 */

import { SecurityAuditEngine } from './audit-engine';
import { ModuleRegistryEngine } from './module-registry';
import {
  ConnectivityEventRecord,
  ConnectivityHealthSnapshot,
  ModuleConnectivityNode,
  ModuleId,
  TenantId,
  UserRole,
  UserSession,
} from './types';

export type ConnectivityEventName =
  | 'academic:marks_published'
  | 'academic:scores_updated'
  | 'academic:exam_updated'
  | 'academic:subject_registered'
  | 'academic:classes_updated'
  | 'academic:curriculum_updated'
  | 'academic:teacher_assigned'
  | 'school:configuration_updated'
  | 'student:created'
  | 'student:updated'
  | 'student:deleted'
  | 'teacher:created'
  | 'payment:recorded'
  | 'communication:sent'
  | 'module:lifecycle_changed'
  | 'tenant:switched'
  | 'navigation:open_excel_upload'
  | 'library:book_requested'
  | 'library:book_uploaded'
  | 'library:ai_recommended'
  | 'knowledge:research_completed'
  | 'knowledge:memory_indexed'
  | 'knowledge:domain_registered'
  | 'identity:activation_updated'
  | 'identity:account_updated'
  | (string & {});

export interface ConnectivityDispatchEnvelope<T = any> {
  event: ConnectivityEventName;
  sourceModule: ModuleId | 'SYSTEM';
  targetModules?: ModuleId[];
  tenantId: TenantId;
  actorSession?: UserSession | null;
  payload?: T;
}

export interface ConnectivitySafetyCheckResult {
  allowed: boolean;
  reason?: string;
}

type ConnectivityListener<T = any> = (envelope: ConnectivityDispatchEnvelope<T>) => void;

const AUTHORITATIVE_MODULE_LINKS: Record<string, ModuleId[]> = {
  'MOD-01': ['MOD-02', 'MOD-03', 'MOD-04', 'MOD-05', 'MOD-06', 'MOD-07', 'MOD-08', 'MOD-12', 'MOD-13', 'MOD-14', 'MOD-15', 'MOD-16', 'MOD-17', 'MOD-18', 'MOD-19', 'MOD-20', 'MOD-21', 'MOD-22', 'MOD-23'],
  'MOD-02': ['MOD-01', 'MOD-03', 'MOD-04', 'MOD-05', 'MOD-15', 'MOD-18', 'MOD-23'],
  'MOD-03': ['MOD-01', 'MOD-02', 'MOD-05', 'MOD-08', 'MOD-13', 'MOD-19', 'MOD-20'],
  'MOD-04': ['MOD-01', 'MOD-02', 'MOD-03', 'MOD-08', 'MOD-15'],
  'MOD-05': ['MOD-01', 'MOD-02', 'MOD-03', 'MOD-18'],
  'MOD-06': ['MOD-01', 'MOD-02', 'MOD-08', 'MOD-21'],
  'MOD-07': ['MOD-01', 'MOD-10', 'MOD-11', 'MOD-14', 'MOD-15', 'MOD-16', 'MOD-17', 'MOD-18', 'MOD-19', 'MOD-20', 'MOD-21', 'MOD-22', 'MOD-23'],
  'MOD-08': ['MOD-01', 'MOD-03', 'MOD-06', 'MOD-17'],
  'MOD-10': ['MOD-07', 'MOD-11'],
  'MOD-11': ['MOD-07', 'MOD-10'],
  'MOD-12': ['MOD-01'],
  'MOD-13': ['MOD-01', 'MOD-03'],
  'MOD-14': ['MOD-01', 'MOD-07'],
  'MOD-15': ['MOD-01', 'MOD-02', 'MOD-21'],
  'MOD-16': ['MOD-01', 'MOD-07'],
  'MOD-17': ['MOD-01', 'MOD-08'],
  'MOD-18': ['MOD-01', 'MOD-02', 'MOD-08'],
  'MOD-19': ['MOD-01', 'MOD-03'],
  'MOD-20': ['MOD-01', 'MOD-03'],
  'MOD-21': ['MOD-01', 'MOD-06'],
  'MOD-22': ['MOD-01', 'MOD-07'],
  'MOD-23': ['MOD-01', 'MOD-02'],
  'MOD-24': ['MOD-01', 'MOD-07', 'MOD-22'],
  'MOD-25': ['MOD-01', 'MOD-07'],
  'MOD-26': ['MOD-01', 'MOD-07'],
  'MOD-27': ['MOD-01', 'MOD-07'],
  'MOD-28': ['MOD-01', 'MOD-07'],
  'MOD-29': ['MOD-01', 'MOD-07'],
};

const READ_ONLY_EVENT_EXCEPTIONS = new Set<string>([
  'tenant:switched',
  'navigation:open_excel_upload',
  'module:lifecycle_changed',
  'library:book_requested',
  'knowledge:research_completed',
]);

const SCHOOL_OPERATIONAL_WRITE_EVENTS = new Set<string>([
  'academic:marks_published',
  'academic:scores_updated',
  'academic:exam_updated',
  'academic:subject_registered',
  'academic:classes_updated',
  'academic:curriculum_updated',
  'academic:teacher_assigned',
  'academic:year_session_added',
  'school:configuration_updated',
  'student:created',
  'student:updated',
  'student:deleted',
  'teacher:created',
  'payment:recorded',
  'fee:register_updated',
  'identity:activation_updated',
  'identity:account_updated',
]);

export class UniversalConnectivityDriverEngine {
  private static instance: UniversalConnectivityDriverEngine | null = null;

  private registry: ModuleRegistryEngine;
  private auditEngine: SecurityAuditEngine;

  private listeners: Map<string, Set<ConnectivityListener>> = new Map();
  private wildcardListeners: Set<ConnectivityListener> = new Set();
  private nodesMap: Map<ModuleId, ModuleConnectivityNode> = new Map();
  private recentEvents: ConnectivityEventRecord[] = [];
  private commandPayloadCache: Map<string, { value: any; updatedAt: number }> = new Map();
  private pendingUiIntents: Map<ModuleId, string> = new Map();

  private isRunning: boolean = false;
  private monitorTimer: ReturnType<typeof setInterval> | null = null;
  private totalEventsDispatched: number = 0;
  private blockedUnsafeDispatches: number = 0;
  private cumulativeLatencyMs: number = 0;
  private lastOptimizationAt: string = new Date().toISOString();
  private revision: number = 0;

  private constructor() {
    this.registry = ModuleRegistryEngine.getInstance();
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.rebuildConnectivityTopology();
    this.registry.subscribe(() => {
      this.rebuildConnectivityTopology();
      this.emitSync({
        event: 'module:lifecycle_changed',
        sourceModule: 'MOD-07',
        targetModules: ['MOD-01'],
        tenantId: 'system',
        payload: { moduleCount: this.registry.getAllModules().length },
      });
    });
    this.startBackgroundMonitor();
  }

  public static getInstance(): UniversalConnectivityDriverEngine {
    if (!UniversalConnectivityDriverEngine.instance) {
      UniversalConnectivityDriverEngine.instance = new UniversalConnectivityDriverEngine();
    }
    return UniversalConnectivityDriverEngine.instance;
  }

  /**
   * Builds and verifies bidirectional module connectivity across all built-in and custom modules.
   */
  public rebuildConnectivityTopology(): void {
    const allModules = this.registry.getAllModules();
    const installedIds = new Set(allModules.filter((m) => m.status === 'installed').map((m) => m.id));
    const moduleLookup = new Map(allModules.map((m) => [m.id, m]));
    const now = new Date().toISOString();

    const outboundMap = new Map<ModuleId, Set<ModuleId>>();
    const inboundMap = new Map<ModuleId, Set<ModuleId>>();

    for (const mod of allModules) {
      outboundMap.set(mod.id, new Set<ModuleId>());
      inboundMap.set(mod.id, new Set<ModuleId>());
    }

    for (const mod of allModules) {
      const configuredTargets = AUTHORITATIVE_MODULE_LINKS[mod.id] || ['MOD-01', 'MOD-07'];
      const candidateTargets = new Set<ModuleId>([...mod.dependencies, ...configuredTargets]);
      for (const target of candidateTargets) {
        if (target !== mod.id && moduleLookup.has(target)) {
          outboundMap.get(mod.id)?.add(target);
          inboundMap.get(target)?.add(mod.id);
        }
      }
    }

    this.nodesMap.clear();
    for (const mod of allModules) {
      const missingDependencies = mod.dependencies.filter((dep) => !installedIds.has(dep));
      const connectedTargets = Array.from(outboundMap.get(mod.id) || []).filter((target) =>
        installedIds.has(target)
      );
      const upstreamSources = Array.from(inboundMap.get(mod.id) || []).filter((src) =>
        installedIds.has(src)
      );

      let linkStatus: 'connected' | 'degraded' | 'isolated' = 'connected';
      if (mod.status !== 'installed') {
        linkStatus = 'isolated';
      } else if (missingDependencies.length > 0) {
        linkStatus = 'degraded';
      }

      this.nodesMap.set(mod.id, {
        moduleId: mod.id,
        name: mod.displayName || mod.currentName || mod.canonicalName,
        status: mod.status,
        connectedTargets,
        upstreamSources,
        linkStatus,
        missingDependencies,
        lastVerifiedAt: now,
      });
    }
  }

  /**
   * Starts the lightweight always-on background monitor & optimizer.
   * Uses unref() in Node runtimes so test processes exit cleanly without timers blocking.
   */
  public startBackgroundMonitor(intervalMs: number = 15000): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.verifyConnectivityAndOptimize();

    this.monitorTimer = setInterval(() => {
      this.verifyConnectivityAndOptimize();
    }, intervalMs);

    if (typeof (this.monitorTimer as any)?.unref === 'function') {
      (this.monitorTimer as any).unref();
    }
  }

  public stopBackgroundMonitor(): void {
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
    this.isRunning = false;
  }

  /**
   * Performs a silent optimization and integrity check across all registered module links.
   */
  public verifyConnectivityAndOptimize(): ConnectivityHealthSnapshot {
    this.rebuildConnectivityTopology();
    this.lastOptimizationAt = new Date().toISOString();

    // Evict stale payload cache entries (> 10 minutes) to keep memory footprint lean
    const cutoff = Date.now() - 10 * 60 * 1000;
    for (const [k, entry] of this.commandPayloadCache.entries()) {
      if (entry.updatedAt < cutoff) {
        this.commandPayloadCache.delete(k);
      }
    }

    return this.getHealthSnapshot();
  }

  /**
   * Evaluates RBAC, tenant boundary, and source module status before dispatching a cross-module command.
   */
  public validateSafetyBoundary(envelope: ConnectivityDispatchEnvelope): ConnectivitySafetyCheckResult {
    const { event, sourceModule, tenantId, actorSession } = envelope;

    // Verify source module is installed (if not SYSTEM)
    if (sourceModule !== 'SYSTEM') {
      const srcMod = this.registry.getModule(sourceModule);
      if (!srcMod || srcMod.status !== 'installed') {
        return {
          allowed: false,
          reason: `Safety Block: Source module '${sourceModule}' is not installed or active.`,
        };
      }
    }

    if (READ_ONLY_EVENT_EXCEPTIONS.has(event) || !actorSession) {
      return { allowed: true };
    }

    // Tenant boundary verification for school-scoped actors
    if (
      actorSession.role !== 'super_admin' &&
      tenantId !== 'system' &&
      !actorSession.allowedTenantIds.includes(tenantId)
    ) {
      return {
        allowed: false,
        reason: `Cross-Tenant Safety Block: Actor '${actorSession.username}' cannot dispatch '${event}' into tenant '${tenantId}'.`,
      };
    }

    // Operational school write boundary: Super Admin & Students cannot mutate school operational records
    if (SCHOOL_OPERATIONAL_WRITE_EVENTS.has(event)) {
      if (actorSession.role === 'super_admin') {
        return {
          allowed: false,
          reason: `Role Safety Block: Super Admin is strictly prohibited from dispatching school operational write '${event}'.`,
        };
      }
      if (actorSession.role === 'student') {
        return {
          allowed: false,
          reason: `Role Safety Block: Student accounts are read-only and cannot dispatch '${event}'.`,
        };
      }
      if (
        (event === 'academic:scores_updated' || event === 'academic:marks_published') &&
        actorSession.role !== 'teacher'
      ) {
        return {
          allowed: false,
          reason: `Role Safety Block: Only Teacher accounts can enter, edit, or publish CA and Exam marks ('${event}').`,
        };
      }
      if (
        (event === 'payment:recorded' || event === 'fee:register_updated' || event === 'academic:year_session_added') &&
        actorSession.role !== 'school_admin'
      ) {
        return {
          allowed: false,
          reason: `Role Safety Block: Only School Admin can dispatch '${event}'.`,
        };
      }
    }

    if (event === 'library:book_uploaded' || event === 'library:ai_recommended') {
      if (actorSession.role !== 'school_admin' && actorSession.role !== 'super_admin') {
        return {
          allowed: false,
          reason: `Role Safety Block: Only School Admin or Super Admin can dispatch '${event}'.`,
        };
      }
    }

    return { allowed: true };
  }

  /**
   * Synchronously dispatches a cross-module event with 0ms queuing delay.
   * Immediately updates all connected dashboards and modules in the current frame.
   */
  public dispatchSync<T = any>(envelope: ConnectivityDispatchEnvelope<T>): {
    dispatched: boolean;
    latencyMs: number;
    error?: string;
  } {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const safety = this.validateSafetyBoundary(envelope);

    const targets =
      envelope.targetModules && envelope.targetModules.length > 0
        ? envelope.targetModules
        : envelope.sourceModule !== 'SYSTEM'
        ? this.nodesMap.get(envelope.sourceModule)?.connectedTargets || ['MOD-01']
        : ['MOD-01'];

    if (!safety.allowed) {
      this.blockedUnsafeDispatches++;
      const latencyMs = Math.max(0, Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start) * 1000) / 1000);
      this.recordEventTrace({
        event: envelope.event,
        sourceModule: envelope.sourceModule,
        targetModules: targets,
        tenantId: envelope.tenantId,
        actorRole: envelope.actorSession?.role,
        latencyMs,
        status: 'blocked',
        reason: safety.reason,
      });

      this.auditEngine.recordLog({
        tenantId: envelope.tenantId || 'system',
        actorId: envelope.actorSession?.id || 'system',
        actorName: envelope.actorSession?.fullName || 'Connectivity Guard',
        actorRole: (envelope.actorSession?.role || 'system') as UserRole,
        action: 'connectivity:safety_block',
        targetType: 'module',
        targetId: envelope.sourceModule,
        details: safety.reason || `Blocked unsafe cross-module event '${envelope.event}'.`,
        severity: 'security',
      });

      return { dispatched: false, latencyMs, error: safety.reason };
    }

    const normalizedEnvelope: ConnectivityDispatchEnvelope<T> = {
      ...envelope,
      targetModules: targets,
    };

    this.revision++;
    this.emitSync(normalizedEnvelope);

    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const latencyMs = Math.max(0, Math.round((end - start) * 1000) / 1000);
    this.totalEventsDispatched++;
    this.cumulativeLatencyMs += latencyMs;

    this.recordEventTrace({
      event: envelope.event,
      sourceModule: envelope.sourceModule,
      targetModules: targets,
      tenantId: envelope.tenantId,
      actorRole: envelope.actorSession?.role,
      latencyMs,
      status: 'dispatched',
    });

    return { dispatched: true, latencyMs };
  }

  /**
   * Executes a synchronous or asynchronous command immediately while enforcing safety checks
   * and publishing its completion event across connected modules.
   */
  public async executeCommand<TResult = any>(
    envelope: ConnectivityDispatchEnvelope,
    handler: () => Promise<TResult> | TResult
  ): Promise<{ success: boolean; result?: TResult; error?: string; latencyMs: number }> {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const safety = this.validateSafetyBoundary(envelope);
    if (!safety.allowed) {
      this.blockedUnsafeDispatches++;
      return {
        success: false,
        error: safety.reason,
        latencyMs: 0,
      };
    }

    const result = await handler();
    this.dispatchSync({
      ...envelope,
      payload: envelope.payload ?? result,
    });

    const latencyMs = Math.max(0, Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start) * 1000) / 1000);
    return { success: true, result, latencyMs };
  }

  private emitSync(envelope: ConnectivityDispatchEnvelope): void {
    const topicListeners = this.listeners.get(envelope.event);
    if (topicListeners) {
      for (const listener of topicListeners) {
        try {
          listener(envelope);
        } catch (err) {
          console.error(`[UniversalConnectivityDriver] Listener error for '${envelope.event}':`, err);
        }
      }
    }

    for (const listener of this.wildcardListeners) {
      try {
        listener(envelope);
      } catch (err) {
        console.error('[UniversalConnectivityDriver] Wildcard listener error:', err);
      }
    }
  }

  public on<T = any>(event: ConnectivityEventName | '*', listener: ConnectivityListener<T>): () => void {
    if (event === '*') {
      this.wildcardListeners.add(listener);
      return () => {
        this.wildcardListeners.delete(listener);
      };
    }

    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
    return () => {
      this.listeners.get(event)?.delete(listener);
    };
  }

  public subscribeMany(
    events: ConnectivityEventName[],
    listener: ConnectivityListener
  ): () => void {
    const unsubs = events.map((ev) => this.on(ev, listener));
    return () => {
      for (const unsub of unsubs) unsub();
    };
  }

  public setUiIntent(targetModule: ModuleId, action: string): void {
    this.pendingUiIntents.set(targetModule, action);
    this.dispatchSync({
      event: 'navigation:open_excel_upload',
      sourceModule: 'MOD-01',
      targetModules: [targetModule],
      tenantId: 'system',
      payload: { targetModule, action },
    });
  }

  public consumeUiIntent(targetModule: ModuleId): string | null {
    const action = this.pendingUiIntents.get(targetModule) || null;
    if (action) {
      this.pendingUiIntents.delete(targetModule);
    }
    return action;
  }

  public getRevision(): number {
    return this.revision;
  }

  public getConnectedTargets(moduleId: ModuleId): ModuleId[] {
    return this.nodesMap.get(moduleId)?.connectedTargets || [];
  }

  public getRecentEvents(limit: number = 25): ConnectivityEventRecord[] {
    return this.recentEvents.slice(0, limit);
  }

  public getHealthSnapshot(): ConnectivityHealthSnapshot {
    const nodes = Array.from(this.nodesMap.values());
    const connectedNodes = nodes.filter((n) => n.linkStatus === 'connected').length;
    const degradedNodes = nodes.filter((n) => n.linkStatus === 'degraded').length;
    const totalEdges = nodes.reduce((acc, n) => acc + n.connectedTargets.length, 0);
    const averageDispatchLatencyMs =
      this.totalEventsDispatched > 0
        ? Math.round((this.cumulativeLatencyMs / this.totalEventsDispatched) * 1000) / 1000
        : 0;

    return {
      engineStatus: this.isRunning ? 'active' : 'stopped',
      backgroundMonitorActive: this.isRunning,
      totalNodes: nodes.length,
      connectedNodes,
      degradedNodes,
      totalEdges,
      totalEventsDispatched: this.totalEventsDispatched,
      blockedUnsafeDispatches: this.blockedUnsafeDispatches,
      averageDispatchLatencyMs,
      lastOptimizationAt: this.lastOptimizationAt,
      nodes,
    };
  }

  private recordEventTrace(entry: Omit<ConnectivityEventRecord, 'id' | 'timestamp'>): void {
    this.recentEvents.unshift({
      ...entry,
      id: `con-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    });
    if (this.recentEvents.length > 50) {
      this.recentEvents.length = 50;
    }
  }
}
