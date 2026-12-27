/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 SCHOOLS — SUPER ADMIN MONITOR CRUD, EXCLUSIVE M2 TRACKING PERMISSION,
 * ASK-ONCE CONSENT LIFECYCLE & FATHER API TRACKING ADDRESS VERIFICATION
 * Mode: DEVELOP ONLY
 */

import { AuthenticationEngine } from '../src/core/auth-engine';
import { MasterTrackingConsentEngine } from '../src/core/master-tracking-consent';
import { UserProfileEngine } from '../src/core/profile-engine';
import { ServerAuthService } from '../src/server/auth-service';
import type { UserSession } from '../src/core/types';

const BASE_URL = 'http://127.0.0.1:3000';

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

async function runSuite() {
  console.log('========================================================================');
  console.log('M2 SCHOOLS — SUPER ADMIN MONITOR ACCOUNT & M2 TRACKING VERIFICATION');
  console.log('========================================================================\n');

  // --------------------------------------------------------------------------
  // 1. ENGINE CHECKS: ASK-ONCE CONSENT & FATHER API TRACKING ADDRESS
  // --------------------------------------------------------------------------
  console.log('--- 1. MASTER TRACKING CONSENT & FATHER API URL ENGINE CHECKS ---');
  const invalidEmpty = MasterTrackingConsentEngine.validateFatherTrackingUrl('   ');
  const invalidScheme = MasterTrackingConsentEngine.validateFatherTrackingUrl('ftp://bad.host/api');
  const invalidGarbage = MasterTrackingConsentEngine.validateFatherTrackingUrl('not-a-valid-url');
  const validHttps = MasterTrackingConsentEngine.validateFatherTrackingUrl(
    'https://master.m2.ai/api/father/monitor'
  );
  const validRelative = MasterTrackingConsentEngine.validateFatherTrackingUrl(
    '/api/m2-master/father/monitor'
  );

  check(!invalidEmpty.valid, 'Rejects blank Father API Tracking Address');
  check(!invalidScheme.valid, 'Rejects non-HTTP/HTTPS Father API Tracking Address');
  check(!invalidGarbage.valid, 'Rejects malformed URL string');
  check(
    validHttps.valid && validHttps.normalized === 'https://master.m2.ai/api/father/monitor',
    'Accepts HTTPS Father API Tracking Address'
  );
  check(
    validRelative.valid && validRelative.normalized === '/api/m2-master/father/monitor',
    'Accepts relative /api/... Father API Tracking Address'
  );

  const consentEngine = MasterTrackingConsentEngine.getInstance();
  const initialState = consentEngine.getState();
  check(
    initialState.hasPromptedOnce === false && initialState.consentStatus === 'pending',
    'Fresh MasterTrackingConsentEngine starts with hasPromptedOnce=false & consentStatus=pending'
  );

  const superAdminSession: UserSession = {
    id: 'usr-superadmin-1',
    username: 'superadmin',
    email: 'superadmin@m2schools.system',
    fullName: 'Alhaji Musa Ibrahim (Super Admin)',
    role: 'super_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high', 'beacon-prep'],
  };

  const teacherSession: UserSession = {
    id: 'usr-teacher-apex',
    username: 'teacher',
    email: 'teacher@apexacademy.edu',
    fullName: 'David Keller',
    role: 'teacher',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  const savedFatherRes = await consentEngine.saveFatherTrackingAddressOnly(
    'https://master.m2.ai/api/father/monitor',
    superAdminSession,
    'App Tracking'
  );
  const afterSaveState = consentEngine.getState();
  check(
    savedFatherRes.success &&
      afterSaveState.hasPromptedOnce === true &&
      afterSaveState.consentStatus === 'granted' &&
      afterSaveState.fatherTrackingApiAddress === 'https://master.m2.ai/api/father/monitor',
    'Saving Father API Tracking Address marks hasPromptedOnce=true & consentStatus=granted'
  );

  // Even after simulated re-login (resetSessionDismissal), hasPromptedOnce stays true
  consentEngine.resetSessionDismissal();
  check(
    consentEngine.getState().hasPromptedOnce === true,
    'hasPromptedOnce remains true across subsequent sessions (ask only ONCE)'
  );

  // --------------------------------------------------------------------------
  // 2. ENGINE CHECKS: MONITOR ACCOUNT UPDATE & DELETE (CLIENT + SERVER)
  // --------------------------------------------------------------------------
  console.log('\n--- 3. MONITOR ACCOUNT CRUD ENGINE CHECKS ---');
  const authEngine = AuthenticationEngine.getInstance();
  const profileEngine = UserProfileEngine.getInstance();

  const clientMonitorClerk = profileEngine
    .getAllProfilesForSuperAdmin(superAdminSession)
    .profiles.find((p) => p.role === 'clerk')!;
  check(Boolean(clientMonitorClerk), 'Super Admin retrieves clerk monitor profile dynamically');

  let teacherBlocked = false;
  try {
    await profileEngine.updateMonitoredAccount(
      clientMonitorClerk.userId,
      {
        fullName: 'Unauthorized Attempt',
        email: clientMonitorClerk.email,
        role: 'clerk',
        tenantId: clientMonitorClerk.tenantId,
        isActive: true,
      },
      teacherSession
    );
  } catch {
    teacherBlocked = true;
  }
  check(teacherBlocked, 'Non-Super-Admin blocked from updateMonitoredAccount');

  let selfDeleteBlocked = false;
  const selfSaRecord = profileEngine
    .getAllProfilesForSuperAdmin(superAdminSession)
    .profiles.find((p) => p.role === 'super_admin');
  const selfSaId = selfSaRecord?.userId || 'usr-superadmin-01';
  try {
    await profileEngine.deleteMonitoredAccount(selfSaId, {
      ...superAdminSession,
      id: selfSaId,
    });
  } catch {
    selfDeleteBlocked = true;
  }
  check(selfDeleteBlocked, 'Safety guard blocks Super Admin from deleting own active account');

  const updatedProfile = await profileEngine.updateMonitoredAccount(
    clientMonitorClerk.userId,
    {
      fullName: 'Updated Clerk Monitor',
      email: clientMonitorClerk.email,
      phone: '+234 800 555 0101',
      role: 'clerk',
      tenantId: clientMonitorClerk.tenantId,
      isActive: true,
    },
    superAdminSession
  );
  check(
    updatedProfile.fullName === 'Updated Clerk Monitor' &&
      updatedProfile.phone === '+234 800 555 0101',
    'UserProfileEngine.updateMonitoredAccount updates user account cleanly'
  );

  await profileEngine.deleteMonitoredAccount(clientMonitorClerk.userId, superAdminSession);
  const allAfterDelete = profileEngine.getAllProfilesForSuperAdmin(superAdminSession);
  check(
    !allAfterDelete.profiles.some((p) => p.userId === clientMonitorClerk.userId) &&
      !authEngine.getUserById(clientMonitorClerk.userId),
    'UserProfileEngine.deleteMonitoredAccount removes account cleanly from profiles and auth engine'
  );

  // ServerAuthService unit guard check
  const serverAuth = ServerAuthService.getInstance();
  const srvSaUser = serverAuth.getAllUsers().find((u) => u.role === 'super_admin')!;
  const srvSelfDel = serverAuth.deleteMonitorAccount(srvSaUser.id, {
    id: srvSaUser.id,
    fullName: srvSaUser.fullName,
    role: 'super_admin',
  });
  check(
    srvSelfDel.deleted === false && Boolean(srvSelfDel.reason?.includes('Safety Guard')),
    'ServerAuthService.deleteMonitorAccount rejects self-deletion with Safety Guard'
  );

  // --------------------------------------------------------------------------
  // 4. LIVE HTTP API CHECKS (RUNNING SERVER ON PORT 3000)
  // --------------------------------------------------------------------------
  console.log('\n--- 4. LIVE HTTP API CHECKS (RBAC, FATHER API & MONITOR CRUD) ---');
  const [saAuth, adminAuth, teacherAuth, studentAuth] = await Promise.all([
    loginAs('superadmin', '12345'),
    loginAs('schooladmin', '12345'),
    loginAs('STAFF-AAH-01', '12345'),
    loginAs('student', '12345'),
  ]);
  check(
    saAuth.status === 200 &&
      adminAuth.status === 200 &&
      teacherAuth.status === 200 &&
      studentAuth.status === 200,
    'HTTP sessions authenticated for superadmin, schooladmin, teacher, student'
  );

  // RBAC: monitor-accounts strictly Super Admin only
  const getMonitorSA = await fetch(`${BASE_URL}/api/admin/monitor-accounts`, {
    headers: { Cookie: saAuth.cookieJar },
  });
  const getMonitorAdmin = await fetch(`${BASE_URL}/api/admin/monitor-accounts`, {
    headers: { Cookie: adminAuth.cookieJar },
  });
  const getMonitorTeacher = await fetch(`${BASE_URL}/api/admin/monitor-accounts`, {
    headers: { Cookie: teacherAuth.cookieJar },
  });
  const getMonitorStudent = await fetch(`${BASE_URL}/api/admin/monitor-accounts`, {
    headers: { Cookie: studentAuth.cookieJar },
  });

  check(getMonitorSA.status === 200, `GET /api/admin/monitor-accounts allowed for superadmin (got ${getMonitorSA.status})`);
  check(getMonitorAdmin.status === 403, `GET /api/admin/monitor-accounts returns 403 for schooladmin (got ${getMonitorAdmin.status})`);
  check(getMonitorTeacher.status === 403, `GET /api/admin/monitor-accounts returns 403 for teacher (got ${getMonitorTeacher.status})`);
  check(getMonitorStudent.status === 403, `GET /api/admin/monitor-accounts returns 403 for student (got ${getMonitorStudent.status})`);

  // Monitor account HTTP PUT + DELETE + self-delete guard
  const monitorPayload = await getMonitorSA.json();
  const superAdminAcct = monitorPayload.accounts.find((a: any) => a.role === 'super_admin');
  const delSelfHttp = await fetch(
    `${BASE_URL}/api/admin/monitor-accounts/${encodeURIComponent(superAdminAcct.userId)}`,
    {
      method: 'DELETE',
      headers: {
        Cookie: saAuth.cookieJar,
        'x-csrf-token': saAuth.csrfToken,
      },
    }
  );
  check(
    delSelfHttp.status === 400,
    `DELETE /api/admin/monitor-accounts/:self returns 400 Safety Guard (got ${delSelfHttp.status})`
  );

  const clerkAcct = monitorPayload.accounts.find((a: any) => a.role === 'clerk');
  check(Boolean(clerkAcct), 'Server monitor-accounts lists clerk account dynamically');
  const putClerkTeacher = await fetch(
    `${BASE_URL}/api/admin/monitor-accounts/${encodeURIComponent(clerkAcct.userId)}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: teacherAuth.cookieJar,
        'x-csrf-token': teacherAuth.csrfToken,
      },
      body: JSON.stringify({ fullName: 'Teacher Hack' }),
    }
  );
  check(putClerkTeacher.status === 403, `PUT /api/admin/monitor-accounts/:id returns 403 for teacher`);

  const putClerkSA = await fetch(
    `${BASE_URL}/api/admin/monitor-accounts/${encodeURIComponent(clerkAcct.userId)}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: saAuth.cookieJar,
        'x-csrf-token': saAuth.csrfToken,
      },
      body: JSON.stringify({ fullName: 'Sarah Jenkins (Verified)', phone: '+234 800 777 8888' }),
    }
  );
  const putClerkJson = await putClerkSA.json();
  check(
    putClerkSA.status === 200 && putClerkJson.account.fullName === 'Sarah Jenkins (Verified)',
    `PUT /api/admin/monitor-accounts/:id succeeds for superadmin`
  );

  // Restore original fullName on clerk if not deleting clerk OR test delete and confirm 200
  const delClerkSA = await fetch(
    `${BASE_URL}/api/admin/monitor-accounts/${encodeURIComponent(clerkAcct.userId)}`,
    {
      method: 'DELETE',
      headers: {
        Cookie: saAuth.cookieJar,
        'x-csrf-token': saAuth.csrfToken,
      },
    }
  );
  check(
    delClerkSA.status === 200,
    `DELETE /api/admin/monitor-accounts/:id removes non-self account (200)`
  );

  const delClerkAgain = await fetch(
    `${BASE_URL}/api/admin/monitor-accounts/${encodeURIComponent(clerkAcct.userId)}`,
    {
      method: 'DELETE',
      headers: {
        Cookie: saAuth.cookieJar,
        'x-csrf-token': saAuth.csrfToken,
      },
    }
  );
  check(
    delClerkAgain.status === 404,
    `Deleted monitor account no longer exists (404 on repeat DELETE)`
  );

  console.log('\n========================================================================');
  console.log(`VERIFICATION SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('========================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
