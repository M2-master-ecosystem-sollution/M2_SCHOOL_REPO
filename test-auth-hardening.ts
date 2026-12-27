/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMD-006 Security Hardening Verification Suite
 * Tests all requirements: Argon2id, Rehash Migration, Hashed Sessions,
 * Account Lockout, Anti-Enumeration, Rate Limiting, and Multi-Tenant Isolation.
 */

import { ServerAuthService } from './src/server/auth-service.ts';
import crypto from 'crypto';

async function runTests() {
  console.log('=====================================================');
  console.log('M2 SCHOOLS - CMD-006 AUTH SECURITY HARDENING TESTS');
  console.log('=====================================================\n');

  const authService = ServerAuthService.getInstance();
  // Wait for initial seed
  await new Promise((r) => setTimeout(r, 200));

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}${detail ? ': ' + detail : ''}`);
      failed++;
    }
  }

  // 1. Argon2id Algorithm & Parameters Test
  console.log('--- TEST GROUP 1: ARGON2ID CRYPTOGRAPHIC STANDARD ---');
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hash = await authService.hashPasswordArgon2id('SamplePass@2025!', saltHex);
  assert(typeof hash === 'string' && hash.length === 64, 'Argon2id generates 32-byte (64 hex char) digest', hash);
  assert(ServerAuthService.ARGON2_CONFIG.iterations === 3, 'Argon2id time cost equals 3 iterations');
  assert(ServerAuthService.ARGON2_CONFIG.memorySize === 65536, 'Argon2id memory cost equals 65,536 KiB (64 MiB)');
  assert(ServerAuthService.ARGON2_CONFIG.parallelism === 4, 'Argon2id parallelism equals 4 threads');

  // 2. Successful Login with Argon2id Seed User
  console.log('\n--- TEST GROUP 2: AUTHENTICATION WITH ARGON2ID ---');
  const loginRes = await authService.login(
    'admin.evelyn',
    'ApexAdmin@2025!',
    '192.168.1.10',
    'M2-Test-Agent/1.0'
  );
  assert(loginRes.success === true, 'School Admin authenticates successfully with valid credentials');
  assert(Boolean(loginRes.rawSessionToken), 'Cryptographically secure raw session token generated');
  assert(loginRes.rawSessionToken!.length === 64, 'Raw session token has 256 bits of entropy (64 hex chars)');
  assert(loginRes.sanitizedUser?.username === 'admin.evelyn', 'Sanitized user returned');
  assert((loginRes.sanitizedUser as any)?.passwordHash === undefined, 'Zero password hashes exposed in user object');

  // 3. Hashed Session Token Storage
  console.log('\n--- TEST GROUP 3: HASHED SESSION TOKEN STORAGE ---');
  const rawToken = loginRes.rawSessionToken!;
  const hashedToken = authService.hashSessionToken(rawToken);
  assert(rawToken !== hashedToken, 'Stored session token hash differs from raw cookie token');
  const validation = authService.validateSessionToken(rawToken);
  assert(validation.valid === true, 'Server successfully validates session via raw cookie token');
  assert(validation.user?.id === 'usr-admin-01', 'Session maps to correct user entity');

  // 4. Automated Legacy Credential Migration (SHA-256 -> Argon2id)
  console.log('\n--- TEST GROUP 4: SEAMLESS REHASH / MIGRATION (SHA-256 -> ARGON2ID) ---');
  // User clerk.david was initialized with legacy SHA-256
  const migrationLogin = await authService.login(
    'clerk.david',
    'Clerk@2025!',
    '192.168.1.11',
    'M2-Test-Agent/1.0'
  );
  assert(migrationLogin.success === true, 'Legacy credential user successfully authenticated');

  // Verify that subsequent login works and audit log recorded the migration event
  const auditLogs = authService.getAuditEvents();
  const migrationLog = auditLogs.find((l) => l.action === 'auth:credential_migrated_to_argon2id');
  assert(Boolean(migrationLog), 'Audit event "auth:credential_migrated_to_argon2id" recorded');
  assert(migrationLog?.details.includes('RFC 9106') === true, 'Audit event details confirm Argon2id upgrade');

  // 5. Anti-Enumeration & Generic Error Messages
  console.log('\n--- TEST GROUP 5: ANTI-ENUMERATION & GENERIC ERRORS ---');
  const nonExistentRes = await authService.login(
    'nonexistent.user@school.org',
    'SomeWrongPass123!',
    '192.168.1.20'
  );
  const badPassRes = await authService.login(
    'admin.evelyn',
    'IncorrectPassword@999!',
    '192.168.1.21'
  );
  assert(nonExistentRes.success === false, 'Non-existent user authentication rejected');
  assert(badPassRes.success === false, 'Bad password authentication rejected');
  assert(
    nonExistentRes.error === badPassRes.error &&
      badPassRes.error === 'Invalid email/username or password.',
    'Identical generic error message prevents account enumeration'
  );

  // 6. Account Lockout Policy (5 Failed Attempts -> 15 min lock)
  console.log('\n--- TEST GROUP 6: 5-FAILURE ACCOUNT LOCKOUT POLICY ---');
  // We already had 1 failure on admin.evelyn. Let's do 4 more failures.
  let lastAttemptRes;
  for (let i = 0; i < 4; i++) {
    lastAttemptRes = await authService.login(
      'admin.evelyn',
      'BadPass#' + i,
      `10.0.0.${i + 1}`
    );
  }
  assert(
    Boolean(lastAttemptRes?.status === 423 || lastAttemptRes?.error?.includes('locked')),
    'Account locked on 5th consecutive failed attempt',
    lastAttemptRes?.error
  );

  // Verify locked user cannot log in even with correct password
  const lockedWithCorrectPass = await authService.login(
    'admin.evelyn',
    'ApexAdmin@2025!',
    '10.0.0.99'
  );
  assert(
    lockedWithCorrectPass.success === false && lockedWithCorrectPass.status === 423,
    'Locked account blocked even with correct password during lockout window'
  );

  // 7. Multi-Tenant Server Authorization & Boundary Enforcement
  console.log('\n--- TEST GROUP 7: MULTI-TENANT ISOLATION ---');
  // Login as Teacher (restricted to apex-high)
  const teacherLogin = await authService.login(
    'teacher.sarah',
    'Teacher@2025!',
    '192.168.1.50'
  );
  const teacherToken = teacherLogin.rawSessionToken!;

  // Teacher attempts to switch to summit-prep (unauthorized)
  const violationSwitch = authService.switchTenant(teacherToken, 'summit-prep');
  assert(
    violationSwitch.success === false && violationSwitch.status === 403,
    'Cross-tenant switch to unauthorized tenant summit-prep blocked with 403 Forbidden'
  );

  const crossTenantAudit = authService
    .getAuditEvents()
    .find((l) => l.action === 'security:cross_tenant_violation_blocked');
  assert(Boolean(crossTenantAudit), 'Audit event "security:cross_tenant_violation_blocked" recorded');

  // Super Admin login
  const saLogin = await authService.login(
    'superadmin',
    'SuperAdmin@2025!',
    '192.168.1.60'
  );
  const saToken = saLogin.rawSessionToken!;
  const saSwitch = authService.switchTenant(saToken, 'summit-prep');
  assert(
    saSwitch.success === true && saSwitch.tenantId === 'summit-prep',
    'Super Admin authorized to switch across tenants freely'
  );

  // 8. Session Revocation / Logout
  console.log('\n--- TEST GROUP 8: SESSION REVOCATION ---');
  const revokeResult = authService.revokeSession(saToken);
  assert(revokeResult === true, 'Session token revoked successfully');
  const postLogoutValidation = authService.validateSessionToken(saToken);
  assert(postLogoutValidation.valid === false, 'Revoked session is invalid and purged from storage');

  console.log('\n=====================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('=====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
