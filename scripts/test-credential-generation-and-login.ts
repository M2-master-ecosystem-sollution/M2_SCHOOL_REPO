/**
 * Automated Verification: M2 Schools Credential Generation & Login Hierarchy
 * 
 * Verifies:
 * 1. Super Admin -> School Admin Credential Generation & Login
 * 2. School Admin -> Teacher Credential Generation & Login (Staff ID / Username)
 * 3. School Admin -> Student Intake & Direct Admission Number Login
 * 4. Pre-seeded Student Admission Number Login (e.g. AAH-2024-001)
 * 5. Multi-Tenant Isolation & Role Authorization
 */

import { AuthenticationEngine } from '../src/core/auth-engine';
import { MultiTenantEngine } from '../src/core/tenant-engine';
import { CentralDataEngine } from '../src/core/data-engine';
import { StudentInformationEngine } from '../src/core/student-engine';
import { ServerAuthService } from '../src/server/auth-service';

async function runCredentialHierarchyAudit() {
  console.log('================================================================');
  console.log('M2 SCHOOLS — CREDENTIAL GENERATION & LOGIN VERIFICATION');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${testName}${detail ? ` — ${detail}` : ''}`);
      failed++;
    }
  }

  const authEngine = AuthenticationEngine.getInstance();
  const tenantEngine = MultiTenantEngine.getInstance();
  const dataEngine = CentralDataEngine.getInstance();
  const studentEngine = StudentInformationEngine.getInstance();
  const serverAuth = ServerAuthService.getInstance();

  // Establish Super Admin Session
  const superAdminLogin = await authEngine.authenticate({
    identifier: 'superadmin',
    password: '12345',
  });
  assert(superAdminLogin.success && superAdminLogin.session?.role === 'super_admin', '1. Super Admin authenticated successfully');
  const superAdminSession = superAdminLogin.session!;

  // -------------------------------------------------------------------------
  // Test Section 1: Super Admin -> School Admin Credential Generation & Login
  // -------------------------------------------------------------------------
  console.log('\n--- Section 1: Super Admin -> School Admin Credential Provisioning ---');
  const uniqueCode = `KSA-${Date.now().toString().slice(-4)}`;
  const schoolRes = tenantEngine.createSchool(
    {
      name: 'Kano Science Academy',
      code: uniqueCode,
      curriculum: 'National & Cambridge International',
      establishedYear: 2026,
      contactEmail: 'admin@kanoscience.edu',
      phone: '+234 803 123 4567',
      address: 'Plot 44 Airport Road, Kano',
      schoolType: 'secondary',
    },
    superAdminSession
  );

  assert(schoolRes.success && Boolean(schoolRes.school), '2. School created by Super Admin');
  assert(Boolean(schoolRes.credentials), '3. School Admin credentials generated upon school creation');
  const adminCreds = schoolRes.credentials!;
  console.log(`     Generated Admin Username: ${adminCreds.username}`);
  console.log(`     Generated Admin Staff ID: ${adminCreds.staffId}`);

  assert(
    /^ADM-[A-Z0-9]{3}-\d{4}-\d{3,}$/.test(adminCreds.username) && adminCreds.username === adminCreds.staffId,
    '4. Admin username matches standard ADM-SCH-YEAR-001 format and Role ID'
  );
  assert(!adminCreds.initialPassword, '4b. Plaintext initialPassword is never exposed in credentials metadata');
  assert(adminCreds.role === 'school_admin', '5. Admin credential role is school_admin');

  // Log out super admin and log in with the newly generated School Admin credentials (default 12345)
  await authEngine.logout();
  const schoolAdminLogin = await authEngine.authenticate({
    identifier: adminCreds.username,
    password: '12345',
  });

  assert(schoolAdminLogin.success, '6. New School Admin logged in with ADM ID and default password 12345');
  assert(schoolAdminLogin.session?.role === 'school_admin', '7. Authenticated session role is school_admin');
  assert(schoolAdminLogin.session?.tenantId === schoolRes.school?.id, '8. Authenticated session bound to target school tenant');
  const schoolAdminSession = schoolAdminLogin.session!;

  // Test pre-configured official school admin account (admin.aah)
  await authEngine.logout();
  const apexAdminLogin = await authEngine.authenticate({
    identifier: 'admin.aah',
    password: 'Admin@AAH2026!',
  });
  assert(apexAdminLogin.success && apexAdminLogin.session?.role === 'school_admin', '9. Pre-configured admin.aah logged in with Admin@AAH2026!');

  // Also verify apex admin can log in with 12345 dev fallback
  const apexDevLogin = await authEngine.authenticate({
    identifier: 'schooladmin',
    password: '12345',
  });
  assert(apexDevLogin.success && apexDevLogin.session?.role === 'school_admin', '10. Seed schooladmin logged in with dev password');

  // -------------------------------------------------------------------------
  // Test Section 2: School Admin -> Teacher Credential Generation & Login
  // -------------------------------------------------------------------------
  console.log('\n--- Section 2: School Admin -> Teacher Credential Provisioning ---');
  // Log in as Apex High school admin
  await authEngine.authenticate({ identifier: 'admin.aah', password: 'Admin@AAH2026!' });
  const activeAdminSession = authEngine.getCurrentSession()!;

  const testStaffId = `STAFF-AAH-${Date.now().toString().slice(-4)}`;
  const newTeacher = await dataEngine.addTeacher('apex-high', {
    staffId: testStaffId,
    fullName: 'Malama Fatima Usman',
    email: `fatima.${Date.now()}@apexacademy.edu`,
    phone: '+234 802 555 1212',
    specialization: 'Further Mathematics & Robotics',
    assignedGrades: ['SSS 1', 'SSS 2'],
    status: 'active',
    hiredDate: '2026-02-01',
  });

  assert(Boolean(newTeacher.generatedCredentials), '11. Teacher credentials generated upon faculty registration');
  const teacherCreds = newTeacher.generatedCredentials!;
  console.log(`     Generated Teacher Staff ID: ${teacherCreds.staffId}`);
  console.log(`     Generated Teacher Username: ${teacherCreds.username}`);

  // Test login using Staff ID (Teacher ID) + default initial password '12345'
  await authEngine.logout();
  const teacherLoginByStaffId = await authEngine.authenticate({
    identifier: teacherCreds.staffId || testStaffId,
    password: '12345',
  });
  assert(teacherLoginByStaffId.success, '12. Teacher logged in using Staff ID (Teacher ID) and default password 12345');
  assert(teacherLoginByStaffId.session?.role === 'teacher', '13. Authenticated session role is teacher');
  assert(teacherLoginByStaffId.session?.fullName === 'Malama Fatima Usman', '14. Teacher session full name matches');
  assert(teacherCreds.username === teacherCreds.staffId, '15. Teacher credential login username matches Teacher ID strictly');

  // Teacher login via email must be rejected (Teacher ID only policy)
  await authEngine.logout();
  const teacherLoginByEmail = await authEngine.authenticate({
    identifier: newTeacher.email,
    password: '12345',
  });
  assert(!teacherLoginByEmail.success, '15b. Teacher login using email address is rejected (Teacher ID only)');

  // Test automatic Teacher ID generation when staffId is omitted (Staff-YEAR-001)
  await authEngine.authenticate({ identifier: 'admin.aah', password: 'Admin@AAH2026!' });
  const autoIdTeacher = await dataEngine.addTeacher('apex-high', {
    staffId: '',
    fullName: 'Ustaz Abdullahi Sani',
    email: `abdullahi.${Date.now()}@apexacademy.edu`,
    phone: '+234 803 111 4545',
    specialization: 'Arabic & Islamic Studies',
    assignedGrades: ['JSS 1', 'JSS 2'],
    status: 'active',
    hiredDate: '2026-02-01',
  });
  assert(
    Boolean(autoIdTeacher.staffId && /^Staff-\d{4}-\d{3,}$/.test(autoIdTeacher.staffId)),
    `15c. Auto-generated Teacher ID created automatically in Staff-YEAR-001 format (${autoIdTeacher.staffId})`
  );
  await authEngine.logout();
  const autoTeacherLogin = await authEngine.authenticate({
    identifier: autoIdTeacher.staffId,
    password: '12345',
  });
  assert(autoTeacherLogin.success && autoTeacherLogin.session?.role === 'teacher', '15d. Teacher signs in using auto-generated Teacher ID and default password 12345');

  // -------------------------------------------------------------------------
  // Test Section 3: School Admin -> Student Intake & Admission Number Login
  // -------------------------------------------------------------------------
  console.log('\n--- Section 3: School Admin -> Student Intake & Admission Number Login ---');
  // Log back in as School Admin
  await authEngine.authenticate({ identifier: 'admin.aah', password: 'Admin@AAH2026!' });

  const testAdmissionNo = `AAH-SEC-2026-${Date.now().toString().slice(-4)}`;
  const admitRes = await studentEngine.admitStudent(
    'apex-high',
    {
      admissionNumber: testAdmissionNo,
      fullName: 'Aliyu Sani Danbatta',
      gender: 'Male',
      dateOfBirth: '2010-04-12',
      gradeLevel: 'SSS 1 (Grade 10)',
      stream: 'Science A',
      guardianName: 'Alhaji Sani Danbatta',
      guardianPhone: '+234 809 111 2233',
      guardianEmail: 'sani.danbatta@example.com',
      totalTuitionDue: 3500,
    },
    authEngine.getCurrentSession()
  );

  assert(admitRes.success && Boolean(admitRes.student), '16. Student admitted by School Admin');
  assert(Boolean(admitRes.credentials), '17. Student credentials generated with admission number');
  const stuCreds = admitRes.credentials!;
  const assignedStudentId = stuCreds.admissionNumber || admitRes.student!.admissionNumber;
  console.log(`     Generated Admission Number (Login ID): ${assignedStudentId}`);

  // Test student login strictly using their Student ID / Admission Number + default '12345'
  await authEngine.logout();
  const studentLoginByAdm = await authEngine.authenticate({
    identifier: assignedStudentId,
    password: '12345',
  });

  assert(studentLoginByAdm.success, '18. Student logged in using exact generated Student ID');
  assert(studentLoginByAdm.session?.role === 'student', '19. Student session role is student');
  assert(studentLoginByAdm.session?.fullName === 'Aliyu Sani Danbatta', '20. Student session full name matches');

  // Test student login case-insensitivity (lowercase Student ID)
  await authEngine.logout();
  const studentLoginLower = await authEngine.authenticate({
    identifier: assignedStudentId.toLowerCase(),
    password: '12345',
  });
  assert(studentLoginLower.success, '21. Student logged in using lowercase Student ID');

  // -------------------------------------------------------------------------
  // Test Section 4: Pre-Seeded Student Admission Number Login
  // -------------------------------------------------------------------------
  console.log('\n--- Section 4: Pre-Seeded Student Admission Number Login ---');
  // In Apex High, dev student Ibrahim Musa has admission number AAH-2024-001
  await authEngine.logout();
  const preSeededStudentLogin = await authEngine.authenticate({
    identifier: 'AAH-2024-001',
    password: '12345',
  });
  assert(preSeededStudentLogin.success, '22. Pre-seeded student logged in using Admission Number (AAH-2024-001)');
  assert(preSeededStudentLogin.session?.role === 'student', '23. Pre-seeded student session role is student');

  // -------------------------------------------------------------------------
  // Test Section 5: Server-Side Auth Service Matching
  // -------------------------------------------------------------------------
  console.log('\n--- Section 5: Server-Side Auth Service Verification ---');
  const serverAdmCheck = await serverAuth.login('AAH-2024-001', '12345', '127.0.0.1');
  assert(serverAdmCheck.success, '24. ServerAuthService accepts Admission Number as login identifier');

  const serverAdminCheck = await serverAuth.login('admin.aah', 'Admin@AAH2026!', '127.0.0.1');
  assert(serverAdminCheck.success, '25. ServerAuthService accepts admin.aah login');

  const serverStaffCheck = await serverAuth.login('STAFF-AAH-01', '12345', '127.0.0.1');
  assert(serverStaffCheck.success, '26. ServerAuthService accepts teacher Staff ID as login identifier');

  // -------------------------------------------------------------------------
  // Test Section 6: Security Lockout & Invalid Credential Defense
  // -------------------------------------------------------------------------
  console.log('\n--- Section 6: Security Defense & Isolation ---');
  const badLogin = await authEngine.authenticate({
    identifier: testAdmissionNo,
    password: 'WrongPassword999!',
  });
  assert(!badLogin.success, '27. Rejected login with incorrect password');

  const unknownLogin = await authEngine.authenticate({
    identifier: 'NON-EXISTENT-ADMISSION-NO-999',
    password: 'Password123!',
  });
  assert(!unknownLogin.success, '28. Rejected non-existent student admission number');

  console.log('\n================================================================');
  console.log(`AUDIT COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runCredentialHierarchyAudit().catch((err) => {
  console.error('Audit execution error:', err);
  process.exit(1);
});
