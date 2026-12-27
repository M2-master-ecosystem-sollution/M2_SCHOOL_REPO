/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 SCHOOLS — REMEDIATION-001 SECURITY & CONNECTION READINESS VERIFICATION
 * Mode: DEVELOP ONLY
 */

import fs from 'node:fs';
import path from 'node:path';
import { ServerAuthService } from '../src/server/auth-service';
import { DatabaseHealthService } from '../src/db/health';

const BASE_URL = 'http://localhost:3000';

let passed = 0;
let failed = 0;

function check(cond: boolean, name: string, detail?: string) {
  if (cond) {
    console.log(`  ✅ [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  ❌ [FAIL] ${name}${detail ? ` -> ${detail}` : ''}`);
    failed++;
  }
}

async function fetchWithCookies(url: string, opts: RequestInit = {}, cookieJar?: string) {
  const headers = new Headers(opts.headers || {});
  if (cookieJar) headers.set('Cookie', cookieJar);
  return fetch(url, { ...opts, headers });
}

async function loginAs(identifier: string, password: string) {
  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`);
  const csrfData = await csrfRes.json();
  const csrfCookie = (csrfRes.headers.get('set-cookie') || '').split(';')[0];

  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrfData.csrfToken,
      Cookie: csrfCookie,
    },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await res.json();
  const sessionCookie = (res.headers.get('set-cookie') || '').split(';')[0];
  return {
    status: res.status,
    data,
    csrfToken: csrfData.csrfToken as string,
    cookieJar: `${csrfCookie}; ${sessionCookie}`,
  };
}

async function runRemediationChecks() {
  console.log('========================================================================');
  console.log('M2 SCHOOLS — REMEDIATION-001 VERIFICATION SUITE');
  console.log('========================================================================\n');

  // 1. DATABASE & MIGRATION VERIFICATION
  console.log('--- 1. DATABASE & MIGRATIONS ---');
  check(fs.existsSync(path.resolve('drizzle.config.ts')), 'Authoritative root drizzle.config.ts exists');
  check(!fs.existsSync(path.resolve('src/db/drizzle.config.ts')), 'Duplicate src/db/drizzle.config.ts removed');

  const schemaSrc = fs.readFileSync(path.resolve('src/db/schema.ts'), 'utf8');
  const schemaTableMatches = schemaSrc.match(/pgTable\(/g) || [];
  check(schemaTableMatches.length === 25, `src/db/schema.ts declares 25 tables (found ${schemaTableMatches.length})`);

  const migrationFiles = fs.readdirSync(path.resolve('drizzle')).filter((f) => f.endsWith('.sql'));
  const combinedSql = migrationFiles
    .map((f) => fs.readFileSync(path.resolve('drizzle', f), 'utf8'))
    .join('\n');

  const required5 = [
    'school_configurations',
    'user_tenants',
    'auth_credentials',
    'user_sessions',
    'student_class_transfers',
  ];
  for (const tbl of required5) {
    check(
      combinedSql.includes(`CREATE TABLE "${tbl}"`),
      `SQL migration contains unmigrated table '${tbl}'`
    );
  }
  check(!/\bDROP TABLE\b|\bTRUNCATE\b/i.test(combinedSql), 'Migrations contain zero destructive DROP TABLE / TRUNCATE statements');

  const dbHealth = await DatabaseHealthService.getInstance().checkHealth();
  check(dbHealth.schemaTablesCount === 25, `DatabaseHealthService reports 25 tables (got ${dbHealth.schemaTablesCount})`);

  // 2. SERVER-SIDE PASSWORD RESET UNIT FLOW
  console.log('\n--- 2. PASSWORD RESET SERVICE LOGIC ---');
  const authSvc = ServerAuthService.getInstance();
  const bursarRes = await authSvc.login('bursar', '12345', '127.0.0.1', 'test-agent');
  check(bursarRes.success && Boolean(bursarRes.rawSessionToken), 'Seed bursar authentication succeeds');

  const forgotUnknown = authSvc.requestPasswordReset('nonexistent-user-xyz@invalid.test');
  const forgotKnown = authSvc.requestPasswordReset('bursar');
  check(
    forgotUnknown.success &&
      forgotKnown.success &&
      forgotUnknown.message === forgotKnown.message &&
      !(forgotKnown as any).token &&
      !(forgotKnown as any).resetToken,
    'requestPasswordReset enforces anti-enumeration and returns no token'
  );

  const issuedToken = authSvc.issueResetTokenForTest('bursar');
  check(Boolean(issuedToken && issuedToken.length >= 32), 'Server reset token issued for test redemption');

  const resetOut = await authSvc.completePasswordReset(issuedToken!, 'NewStrongPass!99');
  check(resetOut.success, 'completePasswordReset succeeds with valid token');

  const oldSessValidation = authSvc.validateSessionToken(bursarRes.rawSessionToken!);
  check(!oldSessValidation.valid, 'Existing user session revoked after password reset');

  const replayReset = await authSvc.completePasswordReset(issuedToken!, 'AnotherPass!99');
  check(!replayReset.success, 'Single-use reset token replay strictly rejected');

  const newLogin = await authSvc.login('bursar', 'NewStrongPass!99', '127.0.0.1', 'test-agent');
  check(newLogin.success, 'Login succeeds with newly reset Argon2id password');

  // Restore original password cleanly so baseline tests continue working
  const restoreToken = authSvc.issueResetTokenForTest('bursar');
  await authSvc.completePasswordReset(restoreToken!, '12345');

  // 3. LIVE HTTP SECURITY ENDPOINT CHECKS
  console.log('\n--- 3. LIVE HTTP AUTH, TRACKING & TENANT SECURITY ---');
  const csrfInit = await fetch(`${BASE_URL}/api/auth/csrf`);
  const csrfJson = await csrfInit.json();
  const anonCookie = (csrfInit.headers.get('set-cookie') || '').split(';')[0];

  const unauthChecks = await Promise.all([
    fetch(`${BASE_URL}/api/child-connector/state`),
    fetch(`${BASE_URL}/api/child-connector/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfJson.csrfToken, Cookie: anonCookie },
      body: JSON.stringify({}),
    }),
    fetch(`${BASE_URL}/api/auth/audit-logs`),
    fetch(`${BASE_URL}/api/schools`),
    fetch(`${BASE_URL}/api/schools/apex-high`),
    fetch(`${BASE_URL}/api/communication/ai-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfJson.csrfToken, Cookie: anonCookie },
      body: JSON.stringify({ message: 'ping' }),
    }),
  ]);

  const unauthStatuses = unauthChecks.map((r) => r.status);
  check(
    unauthStatuses.every((s) => s === 401),
    `All 6 protected endpoints reject unauthenticated calls with 401 (got: ${unauthStatuses.join(',')})`
  );

  // Demo login disabled & zero defaultPass in dev-accounts
  const demoLoginRes = await fetch(`${BASE_URL}/api/auth/demo-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfJson.csrfToken, Cookie: anonCookie },
    body: JSON.stringify({ role: 'super_admin' }),
  });
  check(demoLoginRes.status === 403, `POST /api/auth/demo-login disabled with 403 (got ${demoLoginRes.status})`);

  const devAccountsRes = await fetch(`${BASE_URL}/api/auth/dev-accounts`);
  const devAccountsText = await devAccountsRes.text();
  check(
    devAccountsRes.ok && !devAccountsText.includes('defaultPass') && !devAccountsText.includes('"12345"'),
    'GET /api/auth/dev-accounts exposes zero hardcoded passwords'
  );

  // Forgot-password HTTP anti-enumeration
  const forgotHttp = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfJson.csrfToken, Cookie: anonCookie },
    body: JSON.stringify({ identifier: 'superadmin' }),
  });
  const forgotHttpBody = await forgotHttp.text();
  check(
    forgotHttp.ok && !forgotHttpBody.includes('token'),
    'POST /api/auth/forgot-password responds safely without leaking reset token'
  );

  // Role Logins
  const superAdmin = await loginAs('superadmin', '12345');
  const schoolAdmin = await loginAs('schooladmin', '12345');
  const teacher = await loginAs('teacher', '12345');
  const student = await loginAs('AAH-2024-001', '12345');

  check(
    superAdmin.status === 200 && schoolAdmin.status === 200 && teacher.status === 200 && student.status === 200,
    'All 4 role logins succeed with legitimate server sessions'
  );

  // M2 Child Tracking role protection & legacy MOD-09 removal verification
  const studentConnectorForbidden = await fetchWithCookies(
    `${BASE_URL}/api/child-connector/state`,
    {},
    student.cookieJar
  );
  const schoolAdminConnectorForbidden = await fetchWithCookies(
    `${BASE_URL}/api/child-connector/state`,
    {},
    schoolAdmin.cookieJar
  );
  const superAdminConnectorOk = await fetchWithCookies(
    `${BASE_URL}/api/child-connector/state`,
    {},
    superAdmin.cookieJar
  );
  const uninstalledLegacyOverview = await fetchWithCookies(
    `${BASE_URL}/api/tracking/overview`,
    {},
    superAdmin.cookieJar
  );
  check(
    studentConnectorForbidden.status === 403 &&
      schoolAdminConnectorForbidden.status === 403 &&
      superAdminConnectorOk.status === 200 &&
      uninstalledLegacyOverview.status === 404,
    'Only Super Admin accesses /api/child-connector/state (200 vs 403), and uninstalled MOD-09 /api/tracking/* returns 404'
  );

  // Chat & Tenant Security over HTTP
  const studentChatChecks = await Promise.all([
    fetchWithCookies(`${BASE_URL}/api/chat/contacts`, {}, student.cookieJar),
    fetchWithCookies(`${BASE_URL}/api/chat/conversations`, {}, student.cookieJar),
    fetchWithCookies(`${BASE_URL}/api/chat/search?q=test`, {}, student.cookieJar),
    fetchWithCookies(
      `${BASE_URL}/api/chat/conversations`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': student.csrfToken },
        body: JSON.stringify({ recipientId: 'usr-dev-teacher', tenantId: 'apex-high' }),
      },
      student.cookieJar
    ),
    fetchWithCookies(
      `${BASE_URL}/api/communication/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': student.csrfToken },
        body: JSON.stringify({ subject: 'Probe', content: 'Hi', recipientGroup: 'Teachers' }),
      },
      student.cookieJar
    ),
    fetchWithCookies(
      `${BASE_URL}/api/communication/ai-chat`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': student.csrfToken },
        body: JSON.stringify({ message: 'Hi' }),
      },
      student.cookieJar
    ),
  ]);
  check(
    studentChatChecks.every((r) => r.status === 403),
    `All 6 Student chat/messaging HTTP endpoints blocked with 403 (got ${studentChatChecks.map((r) => r.status).join(',')})`
  );

  const crossTenantChatCheck = await fetchWithCookies(
    `${BASE_URL}/api/chat/contacts?tenantId=summit-prep`,
    {},
    schoolAdmin.cookieJar
  );
  const teacherChatContactsOk = await fetchWithCookies(
    `${BASE_URL}/api/chat/contacts?tenantId=apex-high`,
    {},
    teacher.cookieJar
  );
  const schoolAdminContactsOk = await fetchWithCookies(
    `${BASE_URL}/api/chat/contacts?tenantId=apex-high`,
    {},
    schoolAdmin.cookieJar
  );
  check(
    crossTenantChatCheck.status === 403 &&
      teacherChatContactsOk.status === 200 &&
      schoolAdminContactsOk.status === 200,
    'Chat enforces 403 on cross-tenant query while permitting own-tenant staff directory reads'
  );

  // Confirm Student Audit Logs blocked (403)
  const studentAuditForbidden = await fetchWithCookies(`${BASE_URL}/api/auth/audit-logs`, {}, student.cookieJar);
  check(studentAuditForbidden.status === 403, `GET /api/auth/audit-logs blocks student with 403 (got ${studentAuditForbidden.status})`);

  console.log('\n========================================================================');
  console.log(`REMEDIATION TEST SUMMARY: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('========================================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runRemediationChecks().catch((err) => {
  console.error('REMEDIATION TEST SUITE ERROR:', err);
  process.exit(1);
});
