/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unit tests for M2 Invisible Offline-First Engine
 * Covers durability across restarts, online auto-recovery, duplicate prevention,
 * conflict resolution, draft preservation, security/tenant isolation, and backoff.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  InMemoryOfflineBackend,
  OfflineFirstEngine,
  coalescePendingOperations,
  computeBackoffDelayMs,
  computeIdempotencyKey,
  isRetryableHttpStatus,
  isSafeApiEndpoint,
  recoverInterruptedOperations,
  redactSensitiveData,
  resolveConflict,
  validateQueuedOperationSecurity,
} from './offline-engine';
import type { UserSession } from './types';

function makeSession(overrides?: Partial<UserSession>): UserSession {
  return {
    id: 'usr-admin-1',
    username: 'schooladmin',
    fullName: 'Ada Admin',
    email: 'admin@apex.edu',
    role: 'school_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    isAuthenticated: true,
    loginAt: '2027-01-01T00:00:00Z',
    ...overrides,
  } as UserSession;
}

test('computeIdempotencyKey is deterministic across object key ordering', () => {
  const k1 = computeIdempotencyKey({
    tenantId: 'apex-high',
    method: 'POST',
    endpoint: '/api/attendance/apex-high',
    entityType: 'attendance_roll_call',
    entityId: '2027-01-01:JSS 1',
    payload: { a: 1, b: 2 },
  });
  const k2 = computeIdempotencyKey({
    tenantId: 'apex-high',
    method: 'POST',
    endpoint: '/api/attendance/apex-high',
    entityType: 'attendance_roll_call',
    entityId: '2027-01-01:JSS 1',
    payload: { b: 2, a: 1 },
  });
  assert.equal(k1, k2);
});

test('redactSensitiveData strips credentials, tokens, secrets, and pins', () => {
  const clean = redactSensitiveData({
    studentName: 'Amina',
    password: 'super-secret-value',
    nested: { csrfToken: 'abc123', apiKey: 'sk-test', note: 'present' },
  });
  assert.equal(clean.studentName, 'Amina');
  assert.equal(clean.password, '[REDACTED]');
  assert.equal(clean.nested.csrfToken, '[REDACTED]');
  assert.equal(clean.nested.apiKey, '[REDACTED]');
  assert.equal(clean.nested.note, 'present');
});

test('isSafeApiEndpoint allows relative /api/ paths and blocks unsafe routes', () => {
  assert.equal(isSafeApiEndpoint('/api/attendance/apex-high'), true);
  assert.equal(isSafeApiEndpoint('/api/fees/records/fee-1'), true);
  assert.equal(isSafeApiEndpoint('https://evil.example/api/steal'), false);
  assert.equal(isSafeApiEndpoint('//evil.example/api/steal'), false);
  assert.equal(isSafeApiEndpoint('/api/../admin/secret'), false);
  assert.equal(isSafeApiEndpoint('/api/auth/login'), false);
  assert.equal(isSafeApiEndpoint('/api/auth/reset-password'), false);
});

test('computeBackoffDelayMs scales exponentially and caps at 60 seconds', () => {
  assert.equal(computeBackoffDelayMs(0, 0), 1500);
  assert.equal(computeBackoffDelayMs(1, 0), 3000);
  assert.equal(computeBackoffDelayMs(2, 0), 6000);
  assert.equal(computeBackoffDelayMs(10, 0), 60_000);
});

test('isRetryableHttpStatus classifies transient vs permanent statuses accurately', () => {
  assert.equal(isRetryableHttpStatus(0), true);
  assert.equal(isRetryableHttpStatus(429), true);
  assert.equal(isRetryableHttpStatus(503), true);
  assert.equal(isRetryableHttpStatus(400), false);
  assert.equal(isRetryableHttpStatus(401), false);
  assert.equal(isRetryableHttpStatus(403), false);
  assert.equal(isRetryableHttpStatus(404), false);
});

test('resolveConflict preserves newer local pending edits and locks tenantId', () => {
  const local = {
    id: 'fee-1',
    tenantId: 'apex-high',
    amountPaid: 50000,
    updatedAt: '2027-01-01T10:05:00Z',
  };
  const olderServer = {
    id: 'fee-1',
    tenantId: 'apex-high',
    amountPaid: 20000,
    updatedAt: '2027-01-01T10:00:00Z',
  };
  const r1 = resolveConflict(local, olderServer, 'latest_timestamp_wins', true);
  assert.equal(r1.winner, 'local');
  assert.equal(r1.resolved.amountPaid, 50000);
  assert.equal(r1.resolved.tenantId, 'apex-high');

  const newerServer = {
    id: 'fee-1',
    tenantId: 'apex-high',
    amountPaid: 75000,
    updatedAt: '2027-01-01T10:10:00Z',
  };
  const r2 = resolveConflict(local, newerServer, 'latest_timestamp_wins', true);
  assert.equal(r2.winner, 'server');
  assert.equal(r2.resolved.amountPaid, 75000);
});

test('coalescePendingOperations merges repeated offline edits and skips exact duplicates', () => {
  const base = {
    id: 'op-1',
    idempotencyKey: 'k1',
    tenantId: 'apex-high',
    actorId: 'usr-admin-1',
    actorRole: 'school_admin' as const,
    entityType: 'attendance_roll_call',
    entityId: '2027-01-01:JSS 1',
    method: 'POST' as const,
    endpoint: '/api/attendance/apex-high',
    payload: { count: 1 },
    status: 'pending' as const,
    attempts: 0,
    maxAttempts: 6,
    nextRetryAt: 0,
    createdAt: '2027-01-01T08:00:00Z',
    updatedAt: '2027-01-01T08:00:00Z',
  };

  const dup = coalescePendingOperations([base], { ...base, id: 'op-2' });
  assert.equal(dup.action, 'duplicate_skipped');
  assert.equal(dup.nextQueue.length, 1);

  const updated = coalescePendingOperations([base], {
    ...base,
    id: 'op-3',
    idempotencyKey: 'k2',
    payload: { count: 2 },
    updatedAt: '2027-01-01T08:01:00Z',
  });
  assert.equal(updated.action, 'coalesced');
  assert.equal(updated.nextQueue.length, 1);
  assert.deepEqual(updated.nextQueue[0].payload, { count: 2 });
  assert.equal(updated.nextQueue[0].idempotencyKey, 'k2');
});

test('offline enqueue persists across restart and auto-syncs cleanly when back online', async () => {
  const sharedBackend = new InMemoryOfflineBackend();
  const session = makeSession();
  const calls: Array<{ url: string; idem: string | null; body: string }> = [];
  let online = false;

  // Instance 1 (before app restart, offline)
  const engineBeforeRestart = new OfflineFirstEngine({
    backend: sharedBackend,
    isOnline: () => online,
    sessionProvider: () => session,
    autoBindLifecycle: false,
    fetchImpl: async () => {
      throw new Error('Should not fetch while offline');
    },
  });

  const q1 = await engineBeforeRestart.enqueueOperation({
    tenantId: 'apex-high',
    entityType: 'attendance_roll_call',
    entityId: '2027-01-01:JSS 1',
    method: 'POST',
    endpoint: '/api/attendance/apex-high',
    payload: { date: '2027-01-01', status: 'present' },
    allowedRoles: ['school_admin', 'head_teacher', 'teacher'],
    session,
  });
  assert.equal(q1.queued, true);
  assert.equal(q1.action, 'added');

  // Coalesce a second offline update for the same class/date
  const q2 = await engineBeforeRestart.enqueueOperation({
    tenantId: 'apex-high',
    entityType: 'attendance_roll_call',
    entityId: '2027-01-01:JSS 1',
    method: 'POST',
    endpoint: '/api/attendance/apex-high',
    payload: { date: '2027-01-01', status: 'late' },
    allowedRoles: ['school_admin', 'head_teacher', 'teacher'],
    session,
  });
  assert.equal(q2.action, 'coalesced');
  assert.equal((await engineBeforeRestart.getPendingOperations('apex-high')).length, 1);

  // Instance 2 (simulating fresh app boot after restart, now online)
  online = true;
  const engineAfterRestart = new OfflineFirstEngine({
    backend: sharedBackend,
    isOnline: () => online,
    sessionProvider: () => session,
    autoBindLifecycle: false,
    fetchImpl: async (input, init) => {
      const url = String(input);
      if (url === '/api/auth/csrf') {
        return new Response(JSON.stringify({ csrfToken: 'test-csrf' }), { status: 200 });
      }
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        idem: headers.get('X-Idempotency-Key'),
        body: String(init?.body || ''),
      });
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    },
  });

  const pendingAfterBoot = await engineAfterRestart.getPendingOperations('apex-high');
  assert.equal(pendingAfterBoot.length, 1);

  const summary = await engineAfterRestart.flushQueue(session);
  assert.equal(summary.synced, 1);
  assert.equal(summary.requeued, 0);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].idem?.startsWith('m2-idem-apex-high'));
  assert.equal(JSON.parse(calls[0].body).status, 'late');
  assert.equal((await engineAfterRestart.getPendingOperations('apex-high')).length, 0);

  // Re-enqueuing the exact same confirmed payload is skipped to prevent duplicates
  const dup = await engineAfterRestart.enqueueOperation({
    tenantId: 'apex-high',
    entityType: 'attendance_roll_call',
    entityId: '2027-01-01:JSS 1',
    method: 'POST',
    endpoint: '/api/attendance/apex-high',
    payload: { date: '2027-01-01', status: 'late' },
    allowedRoles: ['school_admin', 'head_teacher', 'teacher'],
    session,
  });
  assert.equal(dup.queued, false);
  assert.equal(dup.action, 'duplicate_skipped');
});

test('interrupted in_flight operations recover back to pending on restart', () => {
  const recovered = recoverInterruptedOperations([
    {
      id: 'op-stuck',
      idempotencyKey: 'k-stuck',
      tenantId: 'apex-high',
      actorId: 'usr-admin-1',
      actorRole: 'school_admin',
      entityType: 'fee_record',
      entityId: 'fee-9',
      method: 'PUT',
      endpoint: '/api/fees/records/fee-9',
      payload: {},
      status: 'in_flight',
      attempts: 1,
      maxAttempts: 6,
      nextRetryAt: Date.now() + 99999,
      createdAt: '2027-01-01T08:00:00Z',
      updatedAt: '2027-01-01T08:00:00Z',
    },
  ]);
  assert.equal(recovered[0].status, 'pending');
  assert.equal(recovered[0].nextRetryAt, 0);
});

test('security validation blocks cross-tenant and forbidden-role replay', () => {
  const op = {
    id: 'op-sec',
    idempotencyKey: 'k-sec',
    tenantId: 'apex-high',
    actorId: 'usr-admin-1',
    actorRole: 'school_admin' as const,
    allowedRoles: ['school_admin' as const],
    entityType: 'fee_record',
    entityId: 'fee-1',
    method: 'PUT' as const,
    endpoint: '/api/fees/records/fee-1',
    payload: {},
    status: 'pending' as const,
    attempts: 0,
    maxAttempts: 6,
    nextRetryAt: 0,
    createdAt: '2027-01-01T08:00:00Z',
    updatedAt: '2027-01-01T08:00:00Z',
  };

  assert.equal(validateQueuedOperationSecurity(op, makeSession()).allowed, true);
  assert.equal(
    validateQueuedOperationSecurity(op, makeSession({ allowedTenantIds: ['beacon-prep'] })).allowed,
    false
  );
  assert.equal(
    validateQueuedOperationSecurity(op, makeSession({ role: 'teacher' })).allowed,
    false
  );
  assert.equal(validateQueuedOperationSecurity(op, null).allowed, false);
});

test('transient 503 requeues with backoff, 401 preserves pending, 409 resolves duplicate safely', async () => {
  const backend = new InMemoryOfflineBackend();
  const session = makeSession();
  let mode: '503' | '401' | '409' = '503';

  const engine = new OfflineFirstEngine({
    backend,
    isOnline: () => true,
    sessionProvider: () => session,
    autoBindLifecycle: false,
    fetchImpl: async (input) => {
      if (String(input) === '/api/auth/csrf') {
        return new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 });
      }
      if (mode === '503') return new Response('{}', { status: 503 });
      if (mode === '401') return new Response('{}', { status: 401 });
      return new Response('{}', { status: 409 });
    },
  });

  await engine.enqueueOperation({
    tenantId: 'apex-high',
    entityType: 'academic_subject',
    entityId: 'subj-math',
    method: 'POST',
    endpoint: '/api/academic/subjects',
    payload: { code: 'MTH101' },
    allowedRoles: ['school_admin'],
    session,
  });

  // 1) 503 -> requeued, preserved locally
  const s503 = await engine.flushQueue(session);
  assert.equal(s503.requeued, 1);
  assert.equal((await engine.getPendingOperations('apex-high')).length, 1);

  // Reset retry timestamp to simulate elapsed backoff
  const ops = await backend.getAll<any>('outbox');
  ops[0].value.nextRetryAt = 0;
  await backend.set('outbox', ops[0].key, ops[0].value);
  const engine2 = new OfflineFirstEngine({
    backend,
    isOnline: () => true,
    sessionProvider: () => session,
    autoBindLifecycle: false,
    fetchImpl: async (input) => {
      if (String(input) === '/api/auth/csrf') {
        return new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 });
      }
      if (mode === '401') return new Response('{}', { status: 401 });
      return new Response('{}', { status: 409 });
    },
  });

  // 2) 401 -> preserved pending until re-authentication
  mode = '401';
  const s401 = await engine2.flushQueue(session);
  assert.equal(s401.skippedNoSession, true);
  assert.equal((await engine2.getPendingOperations('apex-high')).length, 1);

  // 3) 409 -> conflict safely resolved, removed from pending queue
  const ops2 = await backend.getAll<any>('outbox');
  ops2[0].value.nextRetryAt = 0;
  await backend.set('outbox', ops2[0].key, ops2[0].value);
  const engine3 = new OfflineFirstEngine({
    backend,
    isOnline: () => true,
    sessionProvider: () => session,
    autoBindLifecycle: false,
    fetchImpl: async (input) => {
      if (String(input) === '/api/auth/csrf') {
        return new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 });
      }
      return new Response('{}', { status: 409 });
    },
  });
  const s409 = await engine3.flushQueue(session);
  assert.equal(s409.conflictsResolved, 1);
  assert.equal((await engine3.getPendingOperations('apex-high')).length, 0);
});

test('draft preservation saves, restores, redacts secrets, and clears cleanly', async () => {
  const engine = new OfflineFirstEngine({
    backend: new InMemoryOfflineBackend(),
    autoBindLifecycle: false,
  });

  await engine.saveDraft('apex-high', 'usr-1', 'new-student', {
    fullName: 'Musa Bello',
    password: 'hidden',
  });
  const draft = await engine.getDraft<{ fullName: string; password: string }>(
    'apex-high',
    'usr-1',
    'new-student'
  );
  assert.ok(draft);
  assert.equal(draft.data.fullName, 'Musa Bello');
  assert.equal(draft.data.password, '[REDACTED]');

  // Tenant isolation on drafts
  const otherTenantDraft = await engine.getDraft('beacon-prep', 'usr-1', 'new-student');
  assert.equal(otherTenantDraft, null);

  await engine.clearDraft('apex-high', 'usr-1', 'new-student');
  const cleared = await engine.getDraft('apex-high', 'usr-1', 'new-student');
  assert.equal(cleared, null);
});
