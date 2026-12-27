/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMD-007 Verification Suite: School & Tenant Management Engine
 * Tests all requirements: School Creation, Uniqueness, Profile Editing,
 * Configuration (Nursery/Primary/Secondary/Terms/Levels), Lifecycle Statuses,
 * Tenant Isolation, RBAC Cross-School Access, User Bindings, and Regression Tests.
 */

import { MultiTenantEngine } from './src/core/tenant-engine.ts';
import { ServerSchoolService } from './src/server/school-service.ts';
import { ServerAuthService } from './src/server/auth-service.ts';
import { UserSession } from './src/core/types.ts';

async function runCMD007Tests() {
  console.log('=====================================================');
  console.log('M2 SCHOOLS - CMD-007 SCHOOL & TENANT ENGINE TESTS');
  console.log('=====================================================\n');

  const tenantEngine = MultiTenantEngine.getInstance();
  const serverSchoolService = ServerSchoolService.getInstance();
  const authService = ServerAuthService.getInstance();

  // Allow async Argon2id credential hashing bootstrap to complete
  await new Promise((r) => setTimeout(r, 400));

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

  // Mock sessions for RBAC testing
  const superAdminSession: UserSession = {
    id: 'usr-superadmin-01',
    username: 'superadmin',
    fullName: 'Alexander Sterling',
    email: 'sysadmin@schools.m2',
    role: 'super_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high', 'beacon-prep', 'st-jude'],
  };

  const schoolAdminSession: UserSession = {
    id: 'usr-admin-01',
    username: 'admin.evelyn',
    fullName: 'Dr. Evelyn Vance',
    email: 'e.vance@apexacademy.edu',
    role: 'school_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  const teacherSession: UserSession = {
    id: 'usr-teacher-01',
    username: 'teacher.sarah',
    fullName: 'Sarah Jenkins',
    email: 's.jenkins@apexacademy.edu',
    role: 'teacher',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };

  // -----------------------------------------------------------------
  // TEST GROUP 1: CENTRALIZED SCHOOL REGISTRY & DEFAULT SCHOOLS
  // -----------------------------------------------------------------
  console.log('--- TEST GROUP 1: SCHOOL REGISTRY INITIALIZATION ---');
  const initialSchools = tenantEngine.getAllTenants(superAdminSession);
  assert(initialSchools.length >= 3, 'Default schools initialized (at least 3 schools registered)', `Count: ${initialSchools.length}`);
  const apex = tenantEngine.getTenant('apex-high');
  assert(Boolean(apex && apex.name === 'Apex Academy High'), 'Apex Academy High registered with canonical ID apex-high');
  assert(Boolean(apex?.code === 'AAH-001'), 'Apex Academy has unique registration code AAH-001');
  assert(Boolean(apex?.configuration?.hasSecondary === true), 'Apex Academy configured with Secondary section');

  // -----------------------------------------------------------------
  // TEST GROUP 2: CREATING MULTIPLE INDEPENDENT SCHOOLS
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 2: CREATING INDEPENDENT SCHOOLS ---');
  const createResult = tenantEngine.createSchool(
    {
      id: 'summit-stem',
      code: 'SSA-004',
      name: 'Summit STEM Academy',
      curriculum: 'Advanced Robotics & Pure Mathematics',
      establishedYear: 2021,
      contactEmail: 'admissions@summitstem.org',
      phone: '+1 (555) 789-0123',
      address: '77 Innovation Way, Tech Corridor',
      schoolType: 'secondary',
      configuration: {
        hasNursery: false,
        hasPrimary: false,
        hasSecondary: true,
        academicTerms: ['Term 1 (Alpha)', 'Term 2 (Beta)', 'Term 3 (Gamma)'],
        classLevels: ['Year 9', 'Year 10', 'Year 11', 'Year 12'],
      },
    },
    superAdminSession
  );
  assert(createResult.success === true, 'Super Admin successfully creates new school tenant summit-stem');
  assert(tenantEngine.getTenant('summit-stem') !== undefined, 'New school summit-stem retrieved from tenant registry');

  // Unauthorized creation attempt by Teacher
  const teacherCreate = tenantEngine.createSchool(
    {
      code: 'UNAUTH-01',
      name: 'Rogue Unauthorized Academy',
      curriculum: 'None',
      establishedYear: 2024,
      contactEmail: 'rogue@rogue.com',
      phone: '000',
      address: 'Nowhere',
    },
    teacherSession
  );
  assert(teacherCreate.success === false, 'Unauthorized teacher school creation rejected');

  // -----------------------------------------------------------------
  // TEST GROUP 3: UNIQUE SCHOOL CODES & IDS VALIDATION
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 3: UNIQUE ID & CODE CONSTRAINTS ---');
  const duplicateCodeResult = tenantEngine.createSchool(
    {
      code: 'AAH-001', // duplicate code of apex-high
      name: 'Duplicate Apex Copy',
      curriculum: 'Cambridge',
      establishedYear: 2024,
      contactEmail: 'copy@apex.com',
      phone: '123',
      address: 'Copy lane',
    },
    superAdminSession
  );
  assert(duplicateCodeResult.success === false, 'Duplicate school code AAH-001 rejected');

  const duplicateIdResult = tenantEngine.createSchool(
    {
      id: 'summit-stem', // duplicate ID
      code: 'DIFF-999',
      name: 'Duplicate ID School',
      curriculum: 'Cambridge',
      establishedYear: 2024,
      contactEmail: 'diff@school.com',
      phone: '123',
      address: 'Lane',
    },
    superAdminSession
  );
  assert(duplicateIdResult.success === false, 'Duplicate school ID summit-stem rejected');

  // -----------------------------------------------------------------
  // TEST GROUP 4: EDITING SCHOOL PROFILE
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 4: EDITING SCHOOL PROFILE ---');
  const updateResult = tenantEngine.updateSchoolProfile(
    'summit-stem',
    {
      name: 'Summit STEM International Academy',
      phone: '+1 (555) 789-9999',
    },
    superAdminSession
  );
  assert(updateResult.success === true, 'School profile updated successfully');
  const updatedSummit = tenantEngine.getTenant('summit-stem');
  assert(updatedSummit?.name === 'Summit STEM International Academy', 'Updated school name persisted');
  assert(updatedSummit?.phone === '+1 (555) 789-9999', 'Updated phone persisted');

  // Unauthorized profile edit: Teacher cannot edit school profile
  const teacherEdit = tenantEngine.updateSchoolProfile('summit-stem', { name: 'Hacked Name' }, teacherSession);
  assert(teacherEdit.success === false, 'Teacher unauthorized profile edit rejected');

  // -----------------------------------------------------------------
  // TEST GROUP 5: INDEPENDENT SECTIONS & ACADEMIC CONFIGURATION
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 5: SCHOOL CONFIGURATION (SECTIONS & TERMS) ---');
  const configUpdate = tenantEngine.updateSchoolConfiguration(
    'summit-stem',
    {
      hasNursery: false,
      hasPrimary: true,
      hasSecondary: true,
      hasVocational: true,
      currentAcademicYear: '2025/2026',
      academicTerms: ['Semester 1', 'Semester 2'],
      classLevels: ['Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'],
    },
    superAdminSession
  );
  assert(configUpdate.success === true, 'School sections and academic calendar updated');
  const configuredSchool = tenantEngine.getTenant('summit-stem');
  assert(configuredSchool?.configuration?.hasPrimary === true, 'Primary section enabled');
  assert(configuredSchool?.configuration?.hasVocational === true, 'Vocational section enabled');
  assert(configuredSchool?.configuration?.currentAcademicYear === '2025/2026', 'Academic year set to 2025/2026');
  assert(configuredSchool?.configuration?.academicTerms.length === 2, '2 terms configured (Semester 1, 2)');

  // -----------------------------------------------------------------
  // TEST GROUP 6: SCHOOL LIFECYCLE MANAGEMENT (STATUSES)
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 6: SCHOOL LIFECYCLE (ACTIVE, SUSPENDED, ARCHIVED) ---');
  // Suspend school
  const suspendRes = tenantEngine.setSchoolStatus('summit-stem', 'suspended', superAdminSession);
  assert(suspendRes.success === true, 'School summit-stem suspended by Super Admin');
  assert(tenantEngine.getTenant('summit-stem')?.status === 'suspended', 'Status confirmed suspended');
  assert(tenantEngine.getTenant('summit-stem')?.isActive === false, 'isActive set to false upon suspension');

  // Archive school
  const archiveRes = tenantEngine.setSchoolStatus('summit-stem', 'archived', superAdminSession);
  assert(archiveRes.success === true, 'School summit-stem archived by Super Admin');
  assert(tenantEngine.getTenant('summit-stem')?.status === 'archived', 'Status confirmed archived');

  // Restore school
  const restoreRes = tenantEngine.setSchoolStatus('summit-stem', 'active', superAdminSession);
  assert(restoreRes.success === true, 'Archived school restored to active status');
  assert(tenantEngine.getTenant('summit-stem')?.status === 'active', 'Status confirmed active');
  assert(tenantEngine.getTenant('summit-stem')?.isActive === true, 'isActive restored to true');

  // Non-super admin cannot change status
  const unauthorizedStatusChange = tenantEngine.setSchoolStatus('summit-stem', 'suspended', schoolAdminSession);
  assert(unauthorizedStatusChange.success === false, 'Non-super-admin cannot change school lifecycle status');

  // -----------------------------------------------------------------
  // TEST GROUP 7: TENANT ISOLATION & ACCESS CONTROL
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 7: TENANT ISOLATION & CROSS-TENANT ACCESS ---');
  // Record owned by apex-high accessed from apex-high -> passes
  let isolationErrorOccurred = false;
  try {
    tenantEngine.assertTenantAccess('apex-high', 'apex-high');
  } catch {
    isolationErrorOccurred = true;
  }
  assert(!isolationErrorOccurred, 'Same-tenant record access succeeds without isolation violation');

  // Record owned by beacon-prep accessed from apex-high context -> throws isolation breach
  try {
    tenantEngine.assertTenantAccess('beacon-prep', 'apex-high');
    isolationErrorOccurred = false;
  } catch (err: any) {
    isolationErrorOccurred = true;
    assert(err.message.includes('TENANT ISOLATION BREACH'), 'Cross-tenant breach detected and intercepted');
  }
  assert(isolationErrorOccurred, 'Cross-tenant record mismatch throws strict isolation exception');

  // -----------------------------------------------------------------
  // TEST GROUP 8: TENANT USER BINDING (m2_user_tenants)
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 8: USER TENANT MEMBERSHIPS ---');
  const assignResult = tenantEngine.assignUserToSchool(
    'summit-stem',
    'usr-teacher-01',
    'teacher',
    false,
    superAdminSession
  );
  assert(assignResult.success === true, 'Teacher usr-teacher-01 assigned membership to summit-stem');
  const memberships = tenantEngine.getUserMemberships('usr-teacher-01');
  assert(memberships.some((m) => m.schoolId === 'summit-stem'), 'User membership in summit-stem verified');

  // Revoke membership
  const revokeResult = tenantEngine.revokeUserFromSchool('summit-stem', 'usr-teacher-01', superAdminSession);
  assert(revokeResult.success === true, 'Teacher membership revoked from summit-stem');
  const postRevokeMemberships = tenantEngine.getUserMemberships('usr-teacher-01');
  assert(!postRevokeMemberships.some((m) => m.schoolId === 'summit-stem'), 'User membership removed');

  // -----------------------------------------------------------------
  // TEST GROUP 9: SERVER SCHOOL SERVICE & RBAC
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 9: SERVER SERVICE RBAC VALIDATION ---');
  const serverUserSA = {
    id: 'usr-superadmin-01',
    username: 'superadmin',
    email: 'sysadmin@schools.m2',
    fullName: 'Alexander Sterling',
    role: 'super_admin' as const,
    allowedTenantIds: ['apex-high', 'beacon-prep', 'st-jude'],
    isActive: true,
  };
  const serverUserTeacher = {
    id: 'usr-teacher-01',
    username: 'teacher.sarah',
    email: 's.jenkins@apexacademy.edu',
    fullName: 'Sarah Jenkins',
    role: 'teacher' as const,
    allowedTenantIds: ['apex-high'],
    isActive: true,
  };

  const allSchools = serverSchoolService.getAllSchools(serverUserSA);
  assert(allSchools.length >= 3, 'Server service returns full school registry to Super Admin');

  const teacherSchools = serverSchoolService.getAllSchools(serverUserTeacher);
  assert(teacherSchools.length === 1 && teacherSchools[0].id === 'apex-high', 'Server service restricts teacher to authorized school only');

  const serverUnauthCreate = serverSchoolService.createSchool(
    {
      code: 'UNAUTH-02',
      name: 'Unauth School',
      curriculum: 'None',
      establishedYear: 2024,
      contactEmail: 'a@a.com',
      phone: '000',
      address: 'None',
    },
    serverUserTeacher
  );
  assert(serverUnauthCreate.status === 403, 'Server service returns 403 Forbidden for non-super-admin school creation');

  // -----------------------------------------------------------------
  // TEST GROUP 10: REGRESSION TESTING (ARGON2ID AUTH & SESSION SECURITY)
  // -----------------------------------------------------------------
  console.log('\n--- TEST GROUP 10: AUTHENTICATION REGRESSION TESTS ---');
  const authLogin = await authService.login('superadmin', 'SuperAdmin@2025!', '127.0.0.1');
  assert(authLogin.success === true, 'Argon2id authentication continues functioning without regression');
  assert(Boolean(authLogin.rawSessionToken), 'Cryptographically secure session token issued');
  const tokenValidation = authService.validateSessionToken(authLogin.rawSessionToken!);
  assert(tokenValidation.valid === true, 'Session token validated against SHA-256 hashed token storage');

  console.log('\n=====================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('=====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runCMD007Tests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
