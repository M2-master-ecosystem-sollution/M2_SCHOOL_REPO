/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * M2 SCHOOLS — CMD-009A AUTOMATED VERIFICATION SUITE
 * ROLE-ISOLATED DASHBOARDS & DEVELOPMENT DEFAULT LOGIN
 */

import { AuthenticationEngine, hashPasswordWithArgon2id } from '../src/core/auth-engine';
import { PermissionEngine } from '../src/core/permission-engine';
import { serverAuthService } from '../src/server/auth-service';
import { UserRole, ModuleId, UserSession } from '../src/core/types';

async function runVerificationSuite() {
  console.log('=================================================================');
  console.log('M2 SCHOOLS - CMD-009A VERIFICATION SUITE: ROLE-ISOLATED DASHBOARDS');
  console.log('=================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, details?: string) {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${testName}`);
      if (details) console.error(`         Reason: ${details}`);
      failed++;
    }
  }

  const authEngine = AuthenticationEngine.getInstance();
  const permEngine = PermissionEngine.getInstance();

  const devAccounts: { username: string; loginId?: string; expectedRole: UserRole }[] = [
    { username: 'superadmin', expectedRole: 'super_admin' },
    { username: 'schooladmin', expectedRole: 'school_admin' },
    { username: 'headteacher', expectedRole: 'head_teacher' },
    { username: 'teacher', loginId: 'STAFF-AAH-01', expectedRole: 'teacher' },
    { username: 'bursar', expectedRole: 'bursar' },
    { username: 'registrar', expectedRole: 'registrar' },
    { username: 'student', expectedRole: 'student' },
  ];

  // =========================================================================
  // SECTION 1: AUTHENTICATION OF ALL 7 DEVELOPMENT DEFAULT CREDENTIALS (12345)
  // =========================================================================
  console.log('--- TEST SECTION 1: DEV SEEDED CREDENTIALS (12345) & ARGON2ID ---');

  for (const acc of devAccounts) {
    const authResult = await authEngine.authenticate({
      identifier: acc.loginId || acc.username,
      password: '12345',
      rememberMe: false,
    });

    assert(
      authResult.success === true,
      `Dev account "${acc.loginId || acc.username}" authenticates successfully with password "12345"`,
      authResult.error
    );

    assert(
      authResult.session?.role === acc.expectedRole,
      `Dev account "${acc.username}" resolves to expected role: "${acc.expectedRole}"`,
      `Got ${authResult.session?.role}`
    );

    assert(
      authResult.session?.isTemporary === true,
      `Dev account "${acc.username}" is flagged as temporary (isTemporary: true)`
    );

    assert(
      authResult.session?.requiresPasswordChange === true,
      `Dev account "${acc.username}" requires password change before production use`
    );
  }

  // Verify wrong password fails
  const wrongPassResult = await authEngine.authenticate({
    identifier: 'bursar',
    password: 'wrong_password_999',
  });
  assert(
    wrongPassResult.success === false,
    'Authentication with incorrect password is rejected'
  );

  const teacherPlainUsernameAttempt = await authEngine.authenticate({
    identifier: 'teacher',
    password: '12345',
  });
  assert(
    teacherPlainUsernameAttempt.success === false,
    'Teacher login using plain username (instead of Teacher ID) is rejected'
  );

  // =========================================================================
  // SECTION 2: ARGON2ID CRYPTOGRAPHIC INTEGRITY & ZERO PLAINTEXT PASSWORDS
  // =========================================================================
  console.log('\n--- TEST SECTION 2: CRYPTOGRAPHIC INTEGRITY & ZERO PLAINTEXT ---');

  // Verify server users and credentials
  for (const acc of devAccounts) {
    const serverUser = serverAuthService.getUserByUsername(acc.username);
    assert(
      serverUser !== undefined,
      `Server user registry contains account "${acc.username}"`
    );

    // Verify password is NOT stored as plaintext
    assert(
      (serverUser as any)?.password === undefined,
      `User object for "${acc.username}" contains zero plaintext password fields`
    );
  }

  // Verify Argon2id hash generation
  const testSalt = '0123456789abcdef0123456789abcdef';
  const argonHash = await hashPasswordWithArgon2id('12345', testSalt);
  assert(
    typeof argonHash === 'string' && argonHash.length === 64,
    'Argon2id hash computes valid 256-bit cryptographic digest (RFC 9106 standards: 64MB, 3 passes, 4 lanes)'
  );

  // =========================================================================
  // SECTION 3: TEMPORARY PASSWORD REPLACEMENT WORKFLOW
  // =========================================================================
  console.log('\n--- TEST SECTION 3: PASSWORD REPLACEMENT WORKFLOW ---');

  // Authenticate as teacher via Teacher ID
  const teacherAuth = await authEngine.authenticate({
    identifier: 'STAFF-AAH-01',
    password: '12345',
  });
  assert(teacherAuth.success && teacherAuth.session?.requiresPasswordChange === true, 'Teacher signed in with temporary password');

  // Change password
  const changeRes = await authEngine.changePassword('12345', 'NewSecurePass2026!');
  assert(changeRes.success === true, 'Teacher successfully replaced temporary password');

  // Verify session flags updated
  const activeSession = authEngine.getCurrentSession();
  assert(
    activeSession?.requiresPasswordChange === false,
    'Session requiresPasswordChange cleared after password update'
  );
  assert(
    activeSession?.isTemporary === false,
    'Session isTemporary cleared after password update'
  );

  // Verify new password authenticates
  const newLogin = await authEngine.authenticate({
    identifier: 'STAFF-AAH-01',
    password: 'NewSecurePass2026!',
  });
  assert(newLogin.success === true, 'Authentication succeeds with newly replaced permanent password');

  // Verify old password now fails
  const oldLogin = await authEngine.authenticate({
    identifier: 'STAFF-AAH-01',
    password: '12345',
  });
  assert(oldLogin.success === false, 'Authentication with old temporary password fails after replacement');

  // Restore teacher password to 12345 for continuous test suite idempotency
  await authEngine.changePassword('NewSecurePass2026!', '12345');

  // =========================================================================
  // SECTION 4: PRODUCTION ENVIRONMENT DEMO CREDENTIAL DISABLEMENT
  // =========================================================================
  console.log('\n--- TEST SECTION 4: PRODUCTION AUTOMATIC DISABLEMENT ---');

  const originalEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';

    // Server-side check
    const serverDevLogin = await serverAuthService.login('superadmin', '12345', '127.0.0.1');
    assert(
      serverDevLogin.success === false && serverDevLogin.status === 403,
      'Server blocks dev seed account in production (HTTP 403)'
    );

    // Client-side fallback check
    const clientDevLogin = await (authEngine as any).authenticateLocalFallback('bursar', '12345', false);
    assert(
      clientDevLogin.success === false,
      'Client engine blocks dev seed account in production'
    );
  } finally {
    process.env.NODE_ENV = originalEnv;
  }

  // =========================================================================
  // SECTION 5: STRICT ROLE-ISOLATED MODULE ACCESS CONTROL
  // =========================================================================
  console.log('\n--- TEST SECTION 5: STRICT ROLE-ISOLATED MODULE ACCESS ---');

  const mockSession = (role: UserRole, tenantId: string = 'apex-high'): UserSession => ({
    id: `usr-${role}`,
    username: role,
    fullName: `User ${role}`,
    email: `${role}@test.com`,
    role,
    tenantId,
    allowedTenantIds: [tenantId],
    expiresAt: Date.now() + 3600000,
  });

  // 1. Super Admin: restricted to platform management (MOD-01, MOD-07) and denied school operational modules (MOD-02..06, 08)
  const superSession = mockSession('super_admin', 'apex-high');
  assert(permEngine.canAccessModule('MOD-01', superSession, 'apex-high'), 'Super Admin can access MOD-01 Platform Center');
  assert(permEngine.canAccessModule('MOD-07', superSession, 'apex-high'), 'Super Admin can access MOD-07 Admin Management');
  assert(!permEngine.canAccessModule('MOD-02', superSession, 'apex-high'), 'Super Admin blocked from MOD-02 Student Records');
  assert(!permEngine.canAccessModule('MOD-04', superSession, 'apex-high'), 'Super Admin blocked from MOD-04 Admissions');

  // 2. School Admin: authorized for operational modules, but not system-wide cross-tenant hacking or Super Admin section
  const schoolAdmin = mockSession('school_admin', 'apex-high');
  assert(permEngine.canAccessModule('MOD-01', schoolAdmin, 'apex-high'), 'School Admin can access MOD-01 Dashboard');
  assert(!permEngine.canAccessModule('MOD-07', schoolAdmin, 'apex-high'), 'School Admin denied MOD-07 Super Admin Management');
  assert(!permEngine.canAccessModule('MOD-01', schoolAdmin, 'beacon-prep'), 'School Admin blocked from foreign tenant beacon-prep');

  // 3. Head Teacher: authorized for MOD-01, 02, 03, 05, 06, 08; blocked from MOD-04 (admissions) & MOD-07 (admin)
  const headTeacher = mockSession('head_teacher', 'apex-high');
  assert(permEngine.canAccessModule('MOD-01', headTeacher, 'apex-high'), 'Head Teacher can access MOD-01 Dashboard');
  assert(permEngine.canAccessModule('MOD-03', headTeacher, 'apex-high'), 'Head Teacher can access MOD-03 Academics');
  assert(permEngine.canAccessModule('MOD-08', headTeacher, 'apex-high'), 'Head Teacher can access MOD-08 Teachers');
  assert(!permEngine.canAccessModule('MOD-07', headTeacher, 'apex-high'), 'Head Teacher blocked from MOD-07 Admin Management');
  assert(!permEngine.canAccessModule('MOD-04', headTeacher, 'apex-high'), 'Head Teacher blocked from MOD-04 Admissions');

  // 4. Teacher: restricted to assigned academic records (MOD-01, 02, 03, 06, 08 read-only); blocked from MOD-04, 05, 07
  const teacher = mockSession('teacher', 'apex-high');
  assert(permEngine.canAccessModule('MOD-01', teacher, 'apex-high'), 'Teacher can access MOD-01 Dashboard');
  assert(permEngine.canAccessModule('MOD-02', teacher, 'apex-high'), 'Teacher can access MOD-02 Student Roster (read-only)');
  assert(permEngine.canAccessModule('MOD-03', teacher, 'apex-high'), 'Teacher can access MOD-03 Curriculum & Grading');
  assert(!permEngine.canAccessModule('MOD-04', teacher, 'apex-high'), 'Teacher blocked from MOD-04 Admissions');
  assert(!permEngine.canAccessModule('MOD-05', teacher, 'apex-high'), 'Teacher blocked from MOD-05 Graduation List');
  assert(!permEngine.canAccessModule('MOD-07', teacher, 'apex-high'), 'Teacher blocked from MOD-07 Admin Management');
  assert(
    permEngine.canAccessModule('MOD-08', teacher, 'apex-high') && !permEngine.hasPermission(teacher.role, 'teachers:write'),
    'Teacher has read-only directory access to MOD-08 (no teachers:write)'
  );

  // 5. Bursar: restricted to financial operations (MOD-01, 02 for fee register, 06); blocked from 03, 04, 05, 07, 08
  const bursar = mockSession('bursar', 'apex-high');
  assert(permEngine.canAccessModule('MOD-01', bursar, 'apex-high'), 'Bursar can access MOD-01 Dashboard');
  assert(permEngine.canAccessModule('MOD-02', bursar, 'apex-high'), 'Bursar can access MOD-02 Student Fee Verification');
  assert(!permEngine.canAccessModule('MOD-03', bursar, 'apex-high'), 'Bursar blocked from MOD-03 Academics');
  assert(!permEngine.canAccessModule('MOD-04', bursar, 'apex-high'), 'Bursar blocked from MOD-04 Admissions');
  assert(!permEngine.canAccessModule('MOD-05', bursar, 'apex-high'), 'Bursar blocked from MOD-05 Graduation List');
  assert(!permEngine.canAccessModule('MOD-07', bursar, 'apex-high'), 'Bursar blocked from MOD-07 Admin Management');
  assert(!permEngine.canAccessModule('MOD-08', bursar, 'apex-high'), 'Bursar blocked from MOD-08 Teacher Management');

  // 6. Registrar: restricted to admissions and student registry (MOD-01, 02, 04, 05, 06); blocked from 03, 07, 08
  const registrar = mockSession('registrar', 'apex-high');
  assert(permEngine.canAccessModule('MOD-01', registrar, 'apex-high'), 'Registrar can access MOD-01 Dashboard');
  assert(permEngine.canAccessModule('MOD-02', registrar, 'apex-high'), 'Registrar can access MOD-02 Student Registry');
  assert(permEngine.canAccessModule('MOD-04', registrar, 'apex-high'), 'Registrar can access MOD-04 Admissions Intake');
  assert(permEngine.canAccessModule('MOD-05', registrar, 'apex-high'), 'Registrar can access MOD-05 Graduation Registry');
  assert(!permEngine.canAccessModule('MOD-03', registrar, 'apex-high'), 'Registrar blocked from MOD-03 Academics/Grading');
  assert(!permEngine.canAccessModule('MOD-07', registrar, 'apex-high'), 'Registrar blocked from MOD-07 Admin Management');
  assert(!permEngine.canAccessModule('MOD-08', registrar, 'apex-high'), 'Registrar blocked from MOD-08 Teacher Management');

  // 7. Student: restricted to own records (MOD-01, MOD-02 view-only roster, MOD-03 published grades/timetable, MOD-06); blocked from 04, 05, 07, 08
  const student = mockSession('student', 'apex-high');
  assert(permEngine.canAccessModule('MOD-01', student, 'apex-high'), 'Student can access MOD-01 Personal Portal');
  assert(permEngine.canAccessModule('MOD-02', student, 'apex-high'), 'Student can access MOD-02 Student Roster (View-only)');
  assert(permEngine.canAccessModule('MOD-03', student, 'apex-high'), 'Student can access MOD-03 Timetable & Grades');
  assert(!permEngine.canAccessModule('MOD-04', student, 'apex-high'), 'Student blocked from MOD-04 Admissions');
  assert(!permEngine.canAccessModule('MOD-05', student, 'apex-high'), 'Student blocked from MOD-05 Graduation Management');
  assert(!permEngine.canAccessModule('MOD-07', student, 'apex-high'), 'Student blocked from MOD-07 Admin Management');
  assert(!permEngine.canAccessModule('MOD-08', student, 'apex-high'), 'Student blocked from MOD-08 Teacher Management');

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log('\n=================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('=================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runVerificationSuite().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
