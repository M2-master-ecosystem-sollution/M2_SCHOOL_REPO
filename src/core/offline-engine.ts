/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Invisible Offline-First Engine (Background-Only Infrastructure)
 *
 * Internal application service managing durable local persistence (IndexedDB
 * with transparent localStorage fallback), form draft preservation, pending
 * operation outbox, idempotency keys, conflict resolution, session/permission
 * enforcement, incremental sync metadata, and event-driven online recovery.
 *
 * ZERO UI EXPOSURE: This module renders no UI, exposes no controls, and never
 * logs credentials, session tokens, CSRF tokens, or sensitive payloads.
 */

import { TenantId, UserRole, UserSession } from './types';

export type OfflineHttpMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type OfflineOperationStatus =
  | 'pending'
  | 'in_flight'
  | 'synced'
  | 'failed_terminal'
  | 'conflict_resolved';

export type ConflictStrategy =
  | 'latest_timestamp_wins'
  | 'server_wins'
  | 'local_wins'
  | 'merge_non_empty';

export interface QueuedOperation {
  id: string;
  idempotencyKey: string;
  tenantId: TenantId;
  actorId: string;
  actorRole: UserRole;
  allowedRoles?: UserRole[];
  entityType: string;
  entityId: string;
  method: OfflineHttpMethod;
  endpoint: string;
  payload: unknown;
  status: OfflineOperationStatus;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: number;
  createdAt: string;
  updatedAt: string;
  lastErrorCode?: number | string;
}

export interface EnqueueOperationInput {
  tenantId: TenantId;
  entityType: string;
  entityId: string;
  method: OfflineHttpMethod;
  endpoint: string;
  payload: unknown;
  allowedRoles?: UserRole[];
  session?: UserSession | null;
  maxAttempts?: number;
  coalesce?: boolean;
}

export interface SyncDraftRecord<T = unknown> {
  key: string;
  tenantId: TenantId;
  userId: string;
  data: T;
  updatedAt: string;
}

export interface TenantSyncCursor {
  tenantId: TenantId;
  lastSyncedAt: string;
  processedKeys: string[];
}

export interface FlushSummary {
  attempted: number;
  synced: number;
  requeued: number;
  discarded: number;
  conflictsResolved: number;
  skippedOffline: boolean;
  skippedNoSession: boolean;
  skippedLocked: boolean;
}

export interface OfflineStorageBackend {
  get<T>(store: OfflineStoreName, key: string): Promise<T | null>;
  set<T>(store: OfflineStoreName, key: string, value: T): Promise<void>;
  delete(store: OfflineStoreName, key: string): Promise<void>;
  getAll<T>(store: OfflineStoreName): Promise<Array<{ key: string; value: T }>>;
}

export type OfflineStoreName = 'kv' | 'outbox' | 'drafts' | 'sync_meta';

const IDB_NAME = 'm2_offline_db_v1';
const IDB_VERSION = 1;
const STORE_NAMES: OfflineStoreName[] = ['kv', 'outbox', 'drafts', 'sync_meta'];

const MAX_PROCESSED_KEYS = 250;
const MAX_DRAFT_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_TERMINAL_OP_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 6;
const BASE_BACKOFF_MS = 1500;
const MAX_BACKOFF_MS = 60_000;
const FLUSH_DEBOUNCE_MS = 350;

const SENSITIVE_KEY_PATTERN =
  /pass(word|code|phrase)?|secret|token|cookie|authorization|credential|api[-_]?key|csrf|session[-_]?id|pin/i;

// ---------------------------------------------------------------------------
// Pure, Deterministic, Unit-Testable Helpers
// ---------------------------------------------------------------------------

/**
 * Computes a compact deterministic FNV-1a hex hash for payload fingerprinting.
 */
export function stableHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Recursively strips sensitive keys before storing metadata or diagnostics.
 */
export function redactSensitiveData<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Computes a deterministic idempotency key so retries never create duplicates.
 */
export function computeIdempotencyKey(params: {
  tenantId: string;
  method: string;
  endpoint: string;
  entityType: string;
  entityId: string;
  payload: unknown;
}): string {
  const safePayload = stableStringify(params.payload);
  const digest = stableHash(
    `${params.tenantId}|${params.method.toUpperCase()}|${params.endpoint}|${params.entityType}|${params.entityId}|${safePayload}`
  );
  return `m2-idem-${params.tenantId.slice(0, 12)}-${params.entityType.slice(0, 16)}-${digest}`;
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/**
 * Exponential backoff delay with bounded cap (respects battery & network).
 */
export function computeBackoffDelayMs(attempts: number, jitterRatio = 0): number {
  const safeAttempts = Math.max(0, Math.min(attempts, 12));
  const raw = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, safeAttempts));
  const clampedJitter = Math.max(-0.2, Math.min(0.2, jitterRatio));
  return Math.round(raw * (1 + clampedJitter));
}

/**
 * Determines whether an HTTP status (or 0 for network error) should be retried.
 */
export function isRetryableHttpStatus(status: number): boolean {
  if (status === 0 || status === 408 || status === 425 || status === 429) return true;
  if (status >= 500 && status <= 599) return true;
  return false;
}

/**
 * Restricts queued endpoints strictly to safe relative `/api/` routes.
 */
export function isSafeApiEndpoint(endpoint: string): boolean {
  if (!endpoint || typeof endpoint !== 'string') return false;
  if (!endpoint.startsWith('/api/')) return false;
  if (endpoint.startsWith('//') || endpoint.includes('..') || endpoint.includes('\\')) return false;
  if (/^\/api\/auth\/(login|logout|reset-password|forgot-password|change-password|firebase-google)/i.test(endpoint)) {
    return false;
  }
  return true;
}

/**
 * Enforces session presence, tenant isolation, role rules, and safe endpoint
 * before any queued mutation is dispatched to the server.
 */
export function validateQueuedOperationSecurity(
  op: QueuedOperation,
  session: UserSession | null
): { allowed: boolean; reason?: string } {
  if (!isSafeApiEndpoint(op.endpoint)) {
    return { allowed: false, reason: 'unsafe_endpoint' };
  }
  if (!session) {
    return { allowed: false, reason: 'no_session' };
  }
  if (session.role !== 'super_admin' && !session.allowedTenantIds.includes(op.tenantId)) {
    return { allowed: false, reason: 'tenant_mismatch' };
  }
  if (op.allowedRoles && op.allowedRoles.length > 0 && !op.allowedRoles.includes(session.role)) {
    return { allowed: false, reason: 'role_forbidden' };
  }
  if (op.actorId && session.id !== op.actorId && session.role !== 'super_admin') {
    return { allowed: false, reason: 'actor_mismatch' };
  }
  return { allowed: true };
}

function extractTimestampMs(record: Record<string, unknown> | null | undefined): number {
  if (!record) return 0;
  const candidates = [record.updatedAt, record.markedAt, record.publishedAt, record.createdAt];
  for (const val of candidates) {
    if (typeof val === 'string' && val.length > 0) {
      const parsed = Date.parse(val);
      if (Number.isFinite(parsed)) return parsed;
    }
    if (typeof val === 'number' && Number.isFinite(val)) return val;
  }
  return 0;
}

/**
 * Resolves conflicts between a local cached/pending record and a server record
 * while keeping `tenantId` immutable and preferring non-destructive merges.
 */
export function resolveConflict<T extends Record<string, any>>(
  localRecord: T | null | undefined,
  serverRecord: T | null | undefined,
  strategy: ConflictStrategy = 'latest_timestamp_wins',
  hasPendingLocalMutation = false
): { resolved: T; winner: 'local' | 'server' | 'merged' } {
  if (!localRecord && serverRecord) return { resolved: serverRecord, winner: 'server' };
  if (localRecord && !serverRecord) return { resolved: localRecord, winner: 'local' };
  if (!localRecord && !serverRecord) {
    throw new Error('Cannot resolve conflict with two empty records.');
  }

  const local = localRecord as T;
  const server = serverRecord as T;
  const lockedTenant = server.tenantId ?? local.tenantId;

  if (strategy === 'server_wins') {
    return { resolved: { ...server, ...(lockedTenant ? { tenantId: lockedTenant } : {}) }, winner: 'server' };
  }

  if (strategy === 'local_wins') {
    return { resolved: { ...local, ...(lockedTenant ? { tenantId: lockedTenant } : {}) }, winner: 'local' };
  }

  if (strategy === 'merge_non_empty') {
    const merged: Record<string, unknown> = { ...server };
    for (const [k, v] of Object.entries(local)) {
      if (k === 'tenantId') continue;
      if (v !== undefined && v !== null && v !== '') {
        merged[k] = v;
      }
    }
    if (lockedTenant) merged.tenantId = lockedTenant;
    return { resolved: merged as T, winner: 'merged' };
  }

  // latest_timestamp_wins: if local has an unsynced pending edit with equal/newer timestamp, preserve it
  const localTs = extractTimestampMs(local);
  const serverTs = extractTimestampMs(server);
  if (hasPendingLocalMutation && localTs >= serverTs) {
    return { resolved: { ...server, ...local, ...(lockedTenant ? { tenantId: lockedTenant } : {}) }, winner: 'local' };
  }
  if (localTs > serverTs) {
    return { resolved: { ...server, ...local, ...(lockedTenant ? { tenantId: lockedTenant } : {}) }, winner: 'local' };
  }
  return { resolved: { ...local, ...server, ...(lockedTenant ? { tenantId: lockedTenant } : {}) }, winner: 'server' };
}

/**
 * Coalesces repeated pending operations targeting the same logical entity so
 * offline bursts send only the latest validated snapshot with no duplicates.
 */
export function coalescePendingOperations(
  existingQueue: QueuedOperation[],
  incoming: QueuedOperation
): { nextQueue: QueuedOperation[]; action: 'added' | 'coalesced' | 'duplicate_skipped' } {
  // Exact idempotency match against any existing active operation
  const exactMatch = existingQueue.find(
    (op) =>
      op.idempotencyKey === incoming.idempotencyKey &&
      op.tenantId === incoming.tenantId &&
      (op.status === 'pending' || op.status === 'in_flight' || op.status === 'synced')
  );
  if (exactMatch) {
    return { nextQueue: existingQueue, action: 'duplicate_skipped' };
  }

  // Coalesce pending (not yet in-flight) mutations for the same entity + endpoint + method
  const pendingIdx = existingQueue.findIndex(
    (op) =>
      op.status === 'pending' &&
      op.tenantId === incoming.tenantId &&
      op.entityType === incoming.entityType &&
      op.entityId === incoming.entityId &&
      op.method === incoming.method &&
      op.endpoint === incoming.endpoint
  );

  if (pendingIdx >= 0) {
    const nextQueue = [...existingQueue];
    nextQueue[pendingIdx] = {
      ...nextQueue[pendingIdx],
      payload: incoming.payload,
      idempotencyKey: incoming.idempotencyKey,
      updatedAt: incoming.updatedAt,
      nextRetryAt: incoming.nextRetryAt,
    };
    return { nextQueue, action: 'coalesced' };
  }

  return { nextQueue: [...existingQueue, incoming], action: 'added' };
}

/**
 * Recovers operations interrupted mid-flight (e.g. tab close or restart).
 */
export function recoverInterruptedOperations(queue: QueuedOperation[]): QueuedOperation[] {
  let changed = false;
  const next = queue.map((op) => {
    if (op.status === 'in_flight') {
      changed = true;
      return {
        ...op,
        status: 'pending' as OfflineOperationStatus,
        nextRetryAt: 0,
        updatedAt: new Date().toISOString(),
      };
    }
    return op;
  });
  return changed ? next : queue;
}

// ---------------------------------------------------------------------------
// Storage Backends: IndexedDB (Primary Durable) + localStorage (Fallback)
// ---------------------------------------------------------------------------

class LocalStorageFallbackBackend implements OfflineStorageBackend {
  private prefix(store: OfflineStoreName): string {
    return `m2_off_${store}:`;
  }

  async get<T>(store: OfflineStoreName, key: string): Promise<T | null> {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      const raw = window.localStorage.getItem(`${this.prefix(store)}${key}`);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async set<T>(store: OfflineStoreName, key: string, value: T): Promise<void> {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(`${this.prefix(store)}${key}`, JSON.stringify(value));
    } catch {
      // Respect quota errors silently without breaking app flows
    }
  }

  async delete(store: OfflineStoreName, key: string): Promise<void> {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.removeItem(`${this.prefix(store)}${key}`);
    } catch {
      // Ignore storage access errors
    }
  }

  async getAll<T>(store: OfflineStoreName): Promise<Array<{ key: string; value: T }>> {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return [];
      const pfx = this.prefix(store);
      const out: Array<{ key: string; value: T }> = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const fullKey = window.localStorage.key(i);
        if (!fullKey || !fullKey.startsWith(pfx)) continue;
        const raw = window.localStorage.getItem(fullKey);
        if (!raw) continue;
        try {
          out.push({ key: fullKey.slice(pfx.length), value: JSON.parse(raw) as T });
        } catch {
          // Skip corrupt record
        }
      }
      return out;
    } catch {
      return [];
    }
  }
}

class IndexedDbBackend implements OfflineStorageBackend {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private fallback = new LocalStorageFallbackBackend();

  private open(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          for (const store of STORE_NAMES) {
            if (!db.objectStoreNames.contains(store)) {
              db.createObjectStore(store);
            }
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async get<T>(store: OfflineStoreName, key: string): Promise<T | null> {
    const db = await this.open();
    if (!db) return this.fallback.get<T>(store, key);

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).get(key);
        req.onsuccess = () => resolve((req.result as T) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async set<T>(store: OfflineStoreName, key: string, value: T): Promise<void> {
    const db = await this.open();
    if (!db) {
      await this.fallback.set(store, key, value);
      return;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          void this.fallback.set(store, key, value).finally(resolve);
        };
      } catch {
        void this.fallback.set(store, key, value).finally(resolve);
      }
    });
  }

  async delete(store: OfflineStoreName, key: string): Promise<void> {
    const db = await this.open();
    if (!db) {
      await this.fallback.delete(store, key);
      return;
    }

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async getAll<T>(store: OfflineStoreName): Promise<Array<{ key: string; value: T }>> {
    const db = await this.open();
    if (!db) return this.fallback.getAll<T>(store);

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(store, 'readonly');
        const objectStore = tx.objectStore(store);
        const results: Array<{ key: string; value: T }> = [];
        const req = objectStore.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve(results);
            return;
          }
          results.push({ key: String(cursor.key), value: cursor.value as T });
          cursor.continue();
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }
}

export class InMemoryOfflineBackend implements OfflineStorageBackend {
  private stores: Record<OfflineStoreName, Map<string, unknown>> = {
    kv: new Map(),
    outbox: new Map(),
    drafts: new Map(),
    sync_meta: new Map(),
  };

  async get<T>(store: OfflineStoreName, key: string): Promise<T | null> {
    return (this.stores[store].get(key) as T) ?? null;
  }

  async set<T>(store: OfflineStoreName, key: string, value: T): Promise<void> {
    this.stores[store].set(key, value);
  }

  async delete(store: OfflineStoreName, key: string): Promise<void> {
    this.stores[store].delete(key);
  }

  async getAll<T>(store: OfflineStoreName): Promise<Array<{ key: string; value: T }>> {
    return Array.from(this.stores[store].entries()).map(([key, value]) => ({
      key,
      value: value as T,
    }));
  }
}

// ---------------------------------------------------------------------------
// Background Offline-First Engine Singleton
// ---------------------------------------------------------------------------

export type SyncCompletionListener = (summary: FlushSummary, syncedOps: QueuedOperation[]) => void;

export class OfflineFirstEngine {
  private static instance: OfflineFirstEngine | null = null;
  private backend: OfflineStorageBackend;
  private sessionProvider: (() => UserSession | null) | null = null;
  private fetchImpl: typeof fetch | null = null;
  private onlineOverride: (() => boolean) | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private queue: QueuedOperation[] = [];
  private isFlushing = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private lifecycleBound = false;
  private listeners: Set<SyncCompletionListener> = new Set();

  public constructor(options?: {
    backend?: OfflineStorageBackend;
    fetchImpl?: typeof fetch;
    isOnline?: () => boolean;
    sessionProvider?: () => UserSession | null;
    autoBindLifecycle?: boolean;
  }) {
    this.backend = options?.backend || new IndexedDbBackend();
    this.fetchImpl = options?.fetchImpl || null;
    this.onlineOverride = options?.isOnline || null;
    this.sessionProvider = options?.sessionProvider || null;

    if (options?.autoBindLifecycle !== false) {
      this.bindLifecycleEvents();
    }
  }

  public static getInstance(): OfflineFirstEngine {
    if (!OfflineFirstEngine.instance) {
      OfflineFirstEngine.instance = new OfflineFirstEngine();
    }
    return OfflineFirstEngine.instance;
  }

  public setSessionProvider(provider: () => UserSession | null): void {
    this.sessionProvider = provider;
  }

  public onSyncCompleted(listener: SyncCompletionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public isOnline(): boolean {
    if (this.onlineOverride) return this.onlineOverride();
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
    return true;
  }

  private getFetch(): typeof fetch | null {
    if (this.fetchImpl) return this.fetchImpl;
    if (typeof fetch === 'function') return fetch;
    return null;
  }

  /**
   * Event-driven lifecycle binding (zero continuous polling).
   */
  private bindLifecycleEvents(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const triggerRecoveryFlush = () => {
      if (!this.isOnline()) return;
      this.scheduleFlush(150);
    };

    window.addEventListener('online', triggerRecoveryFlush);
    window.addEventListener('focus', triggerRecoveryFlush);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          triggerRecoveryFlush();
        }
      });
    }
  }

  public async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const storedOps = await this.backend.getAll<QueuedOperation>('outbox');
      const loaded = storedOps
        .map((entry) => entry.value)
        .filter((op): op is QueuedOperation => Boolean(op && op.id && op.endpoint));

      loaded.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      const recovered = recoverInterruptedOperations(loaded);
      this.queue = recovered;

      // Persist any recovered operations cleanly back to durable storage
      if (recovered !== loaded) {
        for (const op of recovered) {
          if (op.status === 'pending') {
            await this.backend.set('outbox', op.id, op);
          }
        }
      }

      await this.pruneExpiredData();
      this.initialized = true;
    })();

    return this.initPromise;
  }

  // --- Durable KV Mirror (used quietly by DAL alongside localStorage) ---

  public async writeDurableValue<T>(key: string, value: T): Promise<void> {
    await this.backend.set('kv', key, value);
  }

  public async readDurableValue<T>(key: string): Promise<T | null> {
    return this.backend.get<T>('kv', key);
  }

  public async deleteDurableValue(key: string): Promise<void> {
    await this.backend.delete('kv', key);
  }

  // --- Automatic Draft Preservation ---

  public async saveDraft<T>(
    tenantId: TenantId,
    userId: string,
    draftKey: string,
    data: T
  ): Promise<void> {
    const safeKey = `draft:${tenantId}:${userId}:${draftKey}`;
    const record: SyncDraftRecord<T> = {
      key: safeKey,
      tenantId,
      userId,
      data: redactSensitiveData(data),
      updatedAt: new Date().toISOString(),
    };
    await this.backend.set('drafts', safeKey, record);
  }

  public async getDraft<T>(
    tenantId: TenantId,
    userId: string,
    draftKey: string
  ): Promise<SyncDraftRecord<T> | null> {
    const safeKey = `draft:${tenantId}:${userId}:${draftKey}`;
    return this.backend.get<SyncDraftRecord<T>>('drafts', safeKey);
  }

  public async clearDraft(tenantId: TenantId, userId: string, draftKey: string): Promise<void> {
    const safeKey = `draft:${tenantId}:${userId}:${draftKey}`;
    await this.backend.delete('drafts', safeKey);
  }

  // --- Pending Operation Outbox ---

  public async hasPendingForEntity(
    tenantId: TenantId,
    entityType: string,
    entityId?: string
  ): Promise<boolean> {
    await this.ensureInitialized();
    return this.queue.some(
      (op) =>
        op.tenantId === tenantId &&
        op.entityType === entityType &&
        (entityId ? op.entityId === entityId : true) &&
        (op.status === 'pending' || op.status === 'in_flight')
    );
  }

  public async getPendingOperations(tenantId?: TenantId): Promise<QueuedOperation[]> {
    await this.ensureInitialized();
    return this.queue.filter(
      (op) =>
        (!tenantId || op.tenantId === tenantId) &&
        (op.status === 'pending' || op.status === 'in_flight')
    );
  }

  /**
   * Queues a validated local mutation for guaranteed background sync.
   * Immediately triggers an async non-blocking flush when online.
   */
  public async enqueueOperation(input: EnqueueOperationInput): Promise<{
    queued: boolean;
    action: 'added' | 'coalesced' | 'duplicate_skipped' | 'rejected';
    operationId?: string;
  }> {
    await this.ensureInitialized();
    const session = input.session ?? this.sessionProvider?.() ?? null;

    if (!isSafeApiEndpoint(input.endpoint)) {
      return { queued: false, action: 'rejected' };
    }
    if (!session) {
      return { queued: false, action: 'rejected' };
    }

    const now = new Date().toISOString();
    const idempotencyKey = computeIdempotencyKey({
      tenantId: input.tenantId,
      method: input.method,
      endpoint: input.endpoint,
      entityType: input.entityType,
      entityId: input.entityId,
      payload: input.payload,
    });

    // Skip if already confirmed synced for this tenant in incremental cursor
    const meta = await this.getSyncCursor(input.tenantId);
    if (meta.processedKeys.includes(idempotencyKey)) {
      return { queued: false, action: 'duplicate_skipped' };
    }

    const op: QueuedOperation = {
      id: `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      idempotencyKey,
      tenantId: input.tenantId,
      actorId: session.id,
      actorRole: session.role,
      allowedRoles: input.allowedRoles,
      entityType: input.entityType,
      entityId: input.entityId,
      method: input.method,
      endpoint: input.endpoint,
      payload: input.payload,
      status: 'pending',
      attempts: 0,
      maxAttempts: input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
      nextRetryAt: 0,
      createdAt: now,
      updatedAt: now,
    };

    const sec = validateQueuedOperationSecurity(op, session);
    if (!sec.allowed) {
      return { queued: false, action: 'rejected' };
    }

    if (input.coalesce !== false) {
      const { nextQueue, action } = coalescePendingOperations(this.queue, op);
      this.queue = nextQueue;
      if (action === 'duplicate_skipped') {
        return { queued: false, action: 'duplicate_skipped' };
      }
      const target =
        action === 'coalesced'
          ? nextQueue.find(
              (item) =>
                item.status === 'pending' &&
                item.tenantId === op.tenantId &&
                item.entityType === op.entityType &&
                item.entityId === op.entityId &&
                item.method === op.method &&
                item.endpoint === op.endpoint
            ) || op
          : op;

      await this.backend.set('outbox', target.id, target);
      if (this.isOnline()) {
        this.scheduleFlush(FLUSH_DEBOUNCE_MS);
      }
      return { queued: true, action, operationId: target.id };
    }

    this.queue.push(op);
    await this.backend.set('outbox', op.id, op);
    if (this.isOnline()) {
      this.scheduleFlush(FLUSH_DEBOUNCE_MS);
    }
    return { queued: true, action: 'added', operationId: op.id };
  }

  public scheduleFlush(delayMs = FLUSH_DEBOUNCE_MS): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushQueue();
    }, delayMs);
  }

  private scheduleRetryIfNeeded(): void {
    if (this.retryTimer || !this.isOnline()) return;
    const now = Date.now();
    const pending = this.queue.filter((op) => op.status === 'pending' && op.nextRetryAt > now);
    if (pending.length === 0) return;

    const earliest = Math.min(...pending.map((op) => op.nextRetryAt));
    const waitMs = Math.max(1000, Math.min(earliest - now, MAX_BACKOFF_MS));

    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.isOnline()) {
        void this.flushQueue();
      }
    }, waitMs);
  }

  private async readCsrfHeader(fetchFn: typeof fetch): Promise<Record<string, string>> {
    try {
      if (typeof document !== 'undefined') {
        const match = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
        if (match && match[1]) {
          return { 'X-CSRF-Token': decodeURIComponent(match[1]) };
        }
      }
      const res = await fetchFn('/api/auth/csrf', { method: 'GET', credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (data?.csrfToken) {
          return { 'X-CSRF-Token': String(data.csrfToken) };
        }
      }
    } catch {
      // Transient offline / CSRF fetch failure will retry safely later
    }
    return {};
  }

  /**
   * Flushes pending queued operations sequentially in FIFO order.
   * Never marks an operation synced without server HTTP confirmation.
   */
  public async flushQueue(sessionOverride?: UserSession | null): Promise<FlushSummary> {
    await this.ensureInitialized();

    const summary: FlushSummary = {
      attempted: 0,
      synced: 0,
      requeued: 0,
      discarded: 0,
      conflictsResolved: 0,
      skippedOffline: false,
      skippedNoSession: false,
      skippedLocked: false,
    };

    if (this.isFlushing) {
      summary.skippedLocked = true;
      return summary;
    }

    if (!this.isOnline()) {
      summary.skippedOffline = true;
      return summary;
    }

    const fetchFn = this.getFetch();
    if (!fetchFn) {
      summary.skippedOffline = true;
      return summary;
    }

    const session = sessionOverride ?? this.sessionProvider?.() ?? null;
    if (!session) {
      summary.skippedNoSession = true;
      return summary;
    }

    this.isFlushing = true;
    const syncedOps: QueuedOperation[] = [];

    try {
      const now = Date.now();
      const due = this.queue.filter(
        (op) => op.status === 'pending' && op.nextRetryAt <= now
      );

      if (due.length === 0) {
        return summary;
      }

      const csrfHeader = await this.readCsrfHeader(fetchFn);

      for (const op of due) {
        // Re-check online state before each mutation
        if (!this.isOnline()) {
          summary.skippedOffline = true;
          break;
        }

        // Strict tenant/role/actor validation before dispatch
        const sec = validateQueuedOperationSecurity(op, session);
        if (!sec.allowed) {
          // Preserve ops belonging to a different signed-in account or tenant
          if (sec.reason === 'tenant_mismatch' || sec.reason === 'actor_mismatch') {
            continue;
          }
          // Permanently unsafe or forbidden endpoints are quarantined cleanly
          op.status = 'failed_terminal';
          op.lastErrorCode = sec.reason;
          op.updatedAt = new Date().toISOString();
          await this.backend.set('outbox', op.id, op);
          summary.discarded++;
          continue;
        }

        summary.attempted++;
        op.status = 'in_flight';
        op.attempts += 1;
        op.updatedAt = new Date().toISOString();
        await this.backend.set('outbox', op.id, op);

        try {
          const res = await fetchFn(op.endpoint, {
            method: op.method,
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Idempotency-Key': op.idempotencyKey,
              ...csrfHeader,
            },
            body: op.payload !== undefined ? JSON.stringify(op.payload) : undefined,
          });

          if (res.ok) {
            op.status = 'synced';
            op.updatedAt = new Date().toISOString();
            await this.recordProcessedKey(op.tenantId, op.idempotencyKey);
            await this.backend.delete('outbox', op.id);
            this.queue = this.queue.filter((q) => q.id !== op.id);
            syncedOps.push(op);
            summary.synced++;
          } else if (res.status === 409) {
            // Server already holds this record / duplicate conflict safely acknowledged
            op.status = 'conflict_resolved';
            op.lastErrorCode = 409;
            op.updatedAt = new Date().toISOString();
            await this.recordProcessedKey(op.tenantId, op.idempotencyKey);
            await this.backend.delete('outbox', op.id);
            this.queue = this.queue.filter((q) => q.id !== op.id);
            syncedOps.push(op);
            summary.conflictsResolved++;
          } else if (res.status === 401) {
            // Session expired — preserve pending record until re-authentication
            op.status = 'pending';
            op.lastErrorCode = 401;
            op.attempts = Math.max(0, op.attempts - 1);
            op.nextRetryAt = Date.now() + 15_000;
            op.updatedAt = new Date().toISOString();
            await this.backend.set('outbox', op.id, op);
            summary.skippedNoSession = true;
            break;
          } else if (isRetryableHttpStatus(res.status) && op.attempts < op.maxAttempts) {
            op.status = 'pending';
            op.lastErrorCode = res.status;
            op.nextRetryAt = Date.now() + computeBackoffDelayMs(op.attempts);
            op.updatedAt = new Date().toISOString();
            await this.backend.set('outbox', op.id, op);
            summary.requeued++;
          } else {
            // Permanent validation/authorization failure or retry limit exhausted
            op.status = 'failed_terminal';
            op.lastErrorCode = res.status;
            op.updatedAt = new Date().toISOString();
            await this.backend.set('outbox', op.id, op);
            summary.discarded++;
          }
        } catch {
          // Network failure mid-flight: preserve record for automatic recovery
          op.status = 'pending';
          op.lastErrorCode = 0;
          op.nextRetryAt = Date.now() + computeBackoffDelayMs(op.attempts);
          op.updatedAt = new Date().toISOString();
          await this.backend.set('outbox', op.id, op);
          summary.requeued++;
        }
      }
    } finally {
      this.isFlushing = false;
      this.scheduleRetryIfNeeded();
      if (syncedOps.length > 0) {
        this.listeners.forEach((listener) => {
          try {
            listener(summary, syncedOps);
          } catch {
            // Keep background engine resilient to listener exceptions
          }
        });
      }
    }

    return summary;
  }

  // --- Incremental Sync Cursors & Cache Hygiene ---

  public async getSyncCursor(tenantId: TenantId): Promise<TenantSyncCursor> {
    const existing = await this.backend.get<TenantSyncCursor>('sync_meta', tenantId);
    if (existing) return existing;
    return { tenantId, lastSyncedAt: '', processedKeys: [] };
  }

  private async recordProcessedKey(tenantId: TenantId, idempotencyKey: string): Promise<void> {
    const meta = await this.getSyncCursor(tenantId);
    if (!meta.processedKeys.includes(idempotencyKey)) {
      meta.processedKeys.push(idempotencyKey);
      if (meta.processedKeys.length > MAX_PROCESSED_KEYS) {
        meta.processedKeys = meta.processedKeys.slice(-MAX_PROCESSED_KEYS);
      }
    }
    meta.lastSyncedAt = new Date().toISOString();
    await this.backend.set('sync_meta', tenantId, meta);
  }

  public async pruneExpiredData(): Promise<void> {
    const now = Date.now();

    // Prune stale drafts
    const drafts = await this.backend.getAll<SyncDraftRecord>('drafts');
    for (const entry of drafts) {
      const ts = Date.parse(entry.value?.updatedAt || '');
      if (Number.isFinite(ts) && now - ts > MAX_DRAFT_AGE_MS) {
        await this.backend.delete('drafts', entry.key);
      }
    }

    // Prune expired terminal outbox entries
    const remaining: QueuedOperation[] = [];
    for (const op of this.queue) {
      if (op.status === 'failed_terminal') {
        const ts = Date.parse(op.updatedAt || '');
        if (Number.isFinite(ts) && now - ts > MAX_TERMINAL_OP_AGE_MS) {
          await this.backend.delete('outbox', op.id);
          continue;
        }
      }
      remaining.push(op);
    }
    this.queue = remaining;
  }
}
