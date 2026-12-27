import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BOOTSTRAP_OWNER_EMAIL,
  BOOTSTRAP_OWNER_ID,
  CANONICAL_ROLES,
  ServerAuthService,
  resolveBootstrapOwnerRole,
} from '../src/server/auth-service.ts';

async function runTests() {
  const results: Array<{ name: string; status: 'PASS' | 'FAIL'; error?: string }> = [];

  const test = async (name: string, fn: () => void | Promise<void>) => {
    try {
      await fn();
      results.push({ name, status: 'PASS' });
      console.log(`PASS: ${name}`);
    } catch (err: any) {
      results.push({ name, status: 'FAIL', error: err?.message || String(err) });
      console.error(`FAIL: ${name} -> ${err?.message || err}`);
    }
  };

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm2-bootstrap-test-'));
  const tempCredFile = path.join(tempDir, 'bootstrap-owner-credential.json');
  const ephemSecret = `Test-${crypto.randomBytes(12).toString('hex')}!`;
  const rotatedSecret = `Rotated-${crypto.randomBytes(12).toString('hex')}!`;
  const resetSecret = `Reset-${crypto.randomBytes(12).toString('hex')}!`;

  const authService = ServerAuthService.getInstance();
  // Ensure initial boot finishes first
  await authService.getCredentialByUserId('usr-dev-superadmin');

  try {
    await test('Canonical RBAC role detection maps 8 roles -> super_admin', () => {
      assert.equal(CANONICAL_ROLES.length, 8);
      assert.equal(resolveBootstrapOwnerRole(CANONICAL_ROLES), 'super_admin');
    });

    await test('Canonical RBAC role detection maps 2 roles -> admin and rejects ambiguous sets', () => {
      assert.equal(resolveBootstrapOwnerRole(['admin', 'user']), 'admin');
      assert.throws(() => resolveBootstrapOwnerRole(['only_one']), /AMBIGUOUS_RBAC_ROLES/);
      assert.throws(() => resolveBootstrapOwnerRole(['owner', 'member']), /AMBIGUOUS_RBAC_ROLES/);
      assert.throws(() => resolveBootstrapOwnerRole(['manager', 'staff', 'guest']), /AMBIGUOUS_RBAC_ROLES/);
    });

    await test('Bootstrap owner exists once with super_admin role and no credential hash when secret missing', async () => {
      const missingRes = await authService.ensureBootstrapOwnerProvisioned({
        credentialFilePath: tempCredFile,
        secretOverride: '',
      });
      assert.equal(missingRes.email, BOOTSTRAP_OWNER_EMAIL);
      assert.equal(missingRes.role, 'super_admin');
      assert.equal(missingRes.credentialStatus, 'missing_secret');

      const matching = authService
        .getAllUsers()
        .filter((u) => u.email.toLowerCase() === BOOTSTRAP_OWNER_EMAIL);
      assert.equal(matching.length, 1);
      assert.equal(matching[0].id, BOOTSTRAP_OWNER_ID);
      assert.equal(matching[0].role, 'super_admin');
      assert.equal(matching[0].isProtectedOwner, true);
      assert.equal(matching[0].isDevSeed, false);

      const failedLogin = await authService.login(BOOTSTRAP_OWNER_EMAIL, 'anything', '10.10.0.1');
      assert.equal(failedLogin.success, false);
      assert.equal(failedLogin.status, 401);
    });

    await test('Provisions Argon2id hash from secret without persisting plaintext password', async () => {
      const provRes = await authService.ensureBootstrapOwnerProvisioned({
        credentialFilePath: tempCredFile,
        secretOverride: ephemSecret,
      });
      assert.equal(provRes.credentialStatus, 'provisioned_from_env');
      assert.equal(fs.existsSync(tempCredFile), true);

      const rawFile = fs.readFileSync(tempCredFile, 'utf8');
      assert.equal(rawFile.includes(ephemSecret), false, 'Plaintext secret must never be written to disk');

      const parsed = JSON.parse(rawFile);
      assert.equal(parsed.algorithm, 'Argon2id');
      assert.equal(parsed.accountId, BOOTSTRAP_OWNER_ID);
      assert.equal(parsed.email, BOOTSTRAP_OWNER_EMAIL);
      assert.equal(parsed.role, 'super_admin');
      assert.equal(parsed.passwordSource, 'env_secret');
      assert.match(parsed.salt, /^[0-9a-f]{32}$/);
      assert.match(parsed.passwordHash, /^[0-9a-f]{64}$/);
    });

    await test('Repeated bootstrap is idempotent and does not duplicate or overwrite persisted hash', async () => {
      const beforeRaw = fs.readFileSync(tempCredFile, 'utf8');
      const again = await authService.ensureBootstrapOwnerProvisioned({
        credentialFilePath: tempCredFile,
        secretOverride: `Different-${crypto.randomBytes(8).toString('hex')}!`,
      });
      assert.equal(again.credentialStatus, 'loaded_persisted');
      const afterRaw = fs.readFileSync(tempCredFile, 'utf8');
      assert.equal(afterRaw, beforeRaw);

      const matching = authService
        .getAllUsers()
        .filter((u) => u.email.toLowerCase() === BOOTSTRAP_OWNER_EMAIL);
      assert.equal(matching.length, 1);
    });

    await test('Email login works via existing login flow with hashed session token', async () => {
      const bad = await authService.login(BOOTSTRAP_OWNER_EMAIL, 'wrong-password', '10.10.0.2');
      assert.equal(bad.success, false);
      assert.equal(bad.status, 401);

      const ok = await authService.login(BOOTSTRAP_OWNER_EMAIL, ephemSecret, '10.10.0.3');
      assert.equal(ok.success, true);
      assert.equal(ok.status, 200);
      assert.equal(ok.sanitizedUser?.email, BOOTSTRAP_OWNER_EMAIL);
      assert.equal(ok.sanitizedUser?.role, 'super_admin');
      assert.ok(ok.rawSessionToken && ok.rawSessionToken.length === 64);

      const validated = authService.validateSessionToken(ok.rawSessionToken!);
      assert.equal(validated.valid, true);
      assert.equal(validated.user?.id, BOOTSTRAP_OWNER_ID);
    });

    await test('Status helper returns safe flags without exposing password, hash, salt, or email', () => {
      const status = authService.getBootstrapOwnerStatus();
      assert.equal(status.emailConfigured, true);
      assert.equal(status.role, 'super_admin');
      assert.equal(status.hasCredentialHash, true);
      assert.equal(status.protected, true);
      assert.equal(status.accountActive, true);
      const serialized = JSON.stringify(status);
      assert.equal(serialized.includes(ephemSecret), false);
      assert.equal(serialized.includes(BOOTSTRAP_OWNER_EMAIL), false);
      assert.equal('passwordHash' in status, false);
      assert.equal('salt' in status, false);
    });

    await test('Blocks ordinary registration and provisioning from claiming protected owner identity', async () => {
      await assert.rejects(
        () =>
          authService.registerUserWithCredentials(
            {
              id: 'usr-hijack',
              username: BOOTSTRAP_OWNER_EMAIL,
              email: BOOTSTRAP_OWNER_EMAIL,
              fullName: 'Hijacker',
              role: 'student',
              allowedTenantIds: ['apex-high'],
              isActive: true,
            },
            'fake12345'
          ),
        /PROTECTED_OWNER/
      );

      await assert.rejects(
        () => authService.provisionSuperAdminAccount({ fullName: 'Fake Admin', email: BOOTSTRAP_OWNER_EMAIL }),
        /PROTECTED_OWNER/
      );

      await assert.rejects(
        () =>
          authService.provisionSchoolAdmin({
            id: 'fake-sch',
            code: 'FK',
            name: 'Fake School',
            contactEmail: BOOTSTRAP_OWNER_EMAIL,
          }),
        /PROTECTED_OWNER/
      );

      await assert.rejects(
        () =>
          authService.provisionTeacherAccount('apex-high', 'AAH', {
            id: 'fake-t',
            staffId: 'STAFF-999',
            fullName: 'Fake Teacher',
            email: BOOTSTRAP_OWNER_EMAIL,
          }),
        /PROTECTED_OWNER/
      );

      await assert.rejects(
        () =>
          authService.provisionStudentAccount('apex-high', 'AAH', {
            id: 'fake-s',
            admissionNumber: 'AAH-2099-999',
            fullName: 'Fake Student',
            guardianEmail: BOOTSTRAP_OWNER_EMAIL,
          }),
        /PROTECTED_OWNER/
      );
    });

    await test('Blocks privilege downgrade, deactivation, deletion, email hijack, and other-admin password reset', async () => {
      const otherSuperAdmin = authService.getUserById('usr-dev-superadmin')!;
      const schoolAdmin = authService.getUserById('usr-dev-schooladmin')!;

      assert.throws(
        () =>
          authService.updateUserProfile(schoolAdmin.id, {
            email: BOOTSTRAP_OWNER_EMAIL,
          }),
        /PROTECTED_OWNER/
      );

      assert.throws(
        () =>
          authService.updateUserProfile(BOOTSTRAP_OWNER_ID, {
            email: 'attacker@example.com',
          }),
        /IMMUTABLE_IDENTITY/
      );

      assert.throws(
        () =>
          authService.updateMonitorAccount(
            BOOTSTRAP_OWNER_ID,
            { role: 'school_admin' },
            { id: otherSuperAdmin.id, fullName: otherSuperAdmin.fullName, role: otherSuperAdmin.role }
          ),
        /PROTECTED_OWNER/
      );

      assert.throws(
        () =>
          authService.updateMonitorAccount(
            BOOTSTRAP_OWNER_ID,
            { isActive: false },
            { id: otherSuperAdmin.id, fullName: otherSuperAdmin.fullName, role: otherSuperAdmin.role }
          ),
        /PROTECTED_OWNER/
      );

      const deactRes = authService.setUserActivationByAdmin(otherSuperAdmin, BOOTSTRAP_OWNER_ID, false);
      assert.equal(deactRes.success, false);
      assert.equal(deactRes.status, 403);

      const resetBySchoolAdmin = await authService.adminResetUserPassword(
        schoolAdmin,
        BOOTSTRAP_OWNER_ID,
        'Reset999!'
      );
      assert.equal(resetBySchoolAdmin.success, false);
      assert.equal(resetBySchoolAdmin.status, 403);

      const resetByOtherSuper = await authService.adminResetUserPassword(
        otherSuperAdmin,
        BOOTSTRAP_OWNER_ID,
        'Reset999!'
      );
      assert.equal(resetByOtherSuper.success, false);
      assert.equal(resetByOtherSuper.status, 403);

      const delMonitor = authService.deleteMonitorAccount(BOOTSTRAP_OWNER_ID, {
        id: otherSuperAdmin.id,
        fullName: otherSuperAdmin.fullName,
        role: otherSuperAdmin.role,
      });
      assert.equal(delMonitor.deleted, false);

      assert.equal(authService.removeUserAccount(BOOTSTRAP_OWNER_ID), false);
      authService.revokeUsersForTenant('summit-prep');
      assert.ok(authService.getUserById(BOOTSTRAP_OWNER_ID));
    });

    await test('Owner self-service password change persists Argon2id hash and survives re-bootstrap', async () => {
      const chRes = await authService.changePassword(BOOTSTRAP_OWNER_ID, ephemSecret, rotatedSecret);
      assert.equal(chRes.success, true);

      const persisted = JSON.parse(fs.readFileSync(tempCredFile, 'utf8'));
      assert.equal(persisted.passwordSource, 'user_changed');
      assert.equal(JSON.stringify(persisted).includes(rotatedSecret), false);

      // Re-run bootstrap with old env secret — must NOT overwrite rotated password
      await authService.ensureBootstrapOwnerProvisioned({
        credentialFilePath: tempCredFile,
        secretOverride: ephemSecret,
      });

      const oldLogin = await authService.login(BOOTSTRAP_OWNER_EMAIL, ephemSecret, '10.10.0.4');
      assert.equal(oldLogin.success, false);

      const newLogin = await authService.login(BOOTSTRAP_OWNER_EMAIL, rotatedSecret, '10.10.0.5');
      assert.equal(newLogin.success, true);
    });

    await test('Authorized secret rotation works and invalidates old sessions', async () => {
      const beforeSession = await authService.login(BOOTSTRAP_OWNER_EMAIL, rotatedSecret, '10.10.0.6');
      assert.equal(beforeSession.success, true);

      const rotRes = await authService.rotateBootstrapOwnerPasswordFromEnv({
        credentialFilePath: tempCredFile,
        secretOverride: resetSecret,
      });
      assert.equal(rotRes.success, true);

      assert.equal(authService.validateSessionToken(beforeSession.rawSessionToken!).valid, false);
      const afterLogin = await authService.login(BOOTSTRAP_OWNER_EMAIL, resetSecret, '10.10.0.7');
      assert.equal(afterLogin.success, true);
    });

    await test('Google verified email sign-in resolves to protected owner without creating duplicate', async () => {
      const gRes = await authService.loginWithVerifiedGoogleEmail({
        uid: 'google-uid-owner-check',
        email: BOOTSTRAP_OWNER_EMAIL.toUpperCase(),
        displayName: 'M2 Owner',
        ipAddress: '10.10.0.8',
      });
      assert.equal(gRes.success, true);
      assert.equal(gRes.sanitizedUser?.id, BOOTSTRAP_OWNER_ID);
      assert.equal(gRes.sanitizedUser?.role, 'super_admin');

      const matching = authService
        .getAllUsers()
        .filter((u) => u.email.toLowerCase() === BOOTSTRAP_OWNER_EMAIL);
      assert.equal(matching.length, 1);
    });

    await test('5-attempt lockout protects bootstrap owner account', async () => {
      let lastStatus = 0;
      for (let i = 0; i < 5; i++) {
        const res = await authService.login(BOOTSTRAP_OWNER_EMAIL, 'bad-guess', `10.10.1.${i}`);
        lastStatus = res.status;
      }
      assert.equal(lastStatus, 423);
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  console.log(`\nSUMMARY: ${passed}/${results.length} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
