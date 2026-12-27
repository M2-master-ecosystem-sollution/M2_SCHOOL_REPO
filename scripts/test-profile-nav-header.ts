/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Verification Suite: Profile Module (MOD-12), Role Navbar Access & Super Admin Monitoring
 */

import { UserPermissionEngine } from '../src/core/permission-engine';
import { ModuleRegistryEngine } from '../src/core/module-registry';
import { UserProfileEngine } from '../src/core/profile-engine';
import { UserRole, UserSession } from '../src/core/types';

async function runTests() {
  let passed = 0;
  let failed = 0;

  function assert(name: string, cond: boolean) {
    if (cond) {
      console.log(`  [PASS] ${name}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${name}`);
      failed++;
    }
  }

  const pe = UserPermissionEngine.getInstance();
  const reg = ModuleRegistryEngine.getInstance();
  const profileEngine = UserProfileEngine.getInstance();

  console.log('=== M2 SCHOOLS: PROFILE MODULE & ROLE NAVBAR VERIFICATION ===\n');

  const mod12 = reg.getModule('MOD-12');
  assert('MOD-12 Profile module is registered and installed', Boolean(mod12 && mod12.status === 'installed' && mod12.displayName === 'Profile'));

  const allRoles: UserRole[] = [
    'super_admin',
    'school_admin',
    'head_teacher',
    'teacher',
    'bursar',
    'registrar',
    'clerk',
    'student',
  ];

  console.log('\n[1. Every Role Sees & Has Access to All Role Modules]');
  for (const role of allRoles) {
    const allowed = UserPermissionEngine.ROLE_ALLOWED_MODULES[role];
    const session: UserSession = {
      id: `test-${role}`,
      username: role,
      fullName: `Test ${role}`,
      email: `${role}@m2schools.edu`,
      role,
      tenantId: role === 'super_admin' ? 'system' : 'apex-high',
      allowedTenantIds: ['apex-high'],
    };

    const allAccessible = allowed.every((m) => pe.canAccessModule(m, session, 'apex-high'));
    assert(`${role} includes MOD-12 and can access all ${allowed.length} navbar modules`, allowed.includes('MOD-12') && allAccessible);
  }

  console.log('\n[2. Self-Service Profile Creation & Role-Specific IDs]');
  const teacherSession: UserSession = {
    id: 'user-teacher-01',
    username: 'teacher',
    fullName: 'Mal. Ibrahim Musa',
    email: 'teacher@apexhigh.edu',
    role: 'teacher',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };
  const teacherRec = await profileEngine.saveProfile(teacherSession, {
    fullName: 'Mal. Ibrahim Musa PhD',
    email: 'ibrahim.musa@apexhigh.edu',
    phone: '+2348011223344',
    staffId: 'TCH-AAH-099',
    avatarUrl: 'data:image/jpeg;base64,TESTDATA',
  });
  assert('Teacher updates Full Name, Teacher ID No, Email, Phone, Photo', teacherRec.isProfileCreated && teacherRec.staffId === 'TCH-AAH-099' && teacherRec.phone === '+2348011223344');

  const studentSession: UserSession = {
    id: 'user-student-01',
    username: 'student',
    fullName: 'Amara Okafor',
    email: 'student@apexhigh.edu',
    role: 'student',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };
  const studentRec = await profileEngine.saveProfile(studentSession, {
    fullName: 'Amara Okafor',
    email: 'amara.okafor@apexhigh.edu',
    phone: '+2348099887766',
    admissionNumber: 'AAH-2024-001',
  });
  assert('Student updates Full Name, Student Admission No, Email, Phone', studentRec.isProfileCreated && studentRec.admissionNumber === 'AAH-2024-001');

  const schoolAdminSession: UserSession = {
    id: 'user-admin-apex',
    username: 'schooladmin',
    fullName: 'Apex School Admin',
    email: 'admin@apexhigh.edu',
    role: 'school_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };
  const adminRec = await profileEngine.saveProfile(schoolAdminSession, {
    fullName: 'Dr. Amina Bello',
    email: 'amina.bello@apexhigh.edu',
    phone: '+2348022334455',
    schoolId: 'SCH-AAH-001',
  });
  assert('School Admin updates Full Name, School ID, Email, Phone', adminRec.isProfileCreated && adminRec.schoolId === 'SCH-AAH-001');

  console.log('\n[3. Super Admin Monitoring & RBAC Enforcement]');
  const superAdminSession: UserSession = {
    id: 'user-super-01',
    username: 'superadmin',
    fullName: 'Global Super Admin',
    email: 'super@m2schools.edu',
    role: 'super_admin',
    tenantId: 'system',
    allowedTenantIds: ['apex-high', 'beacon-prep'],
  };
  const monitor = profileEngine.getAllProfilesForSuperAdmin(superAdminSession);
  assert('Super Admin monitors all user profiles and completed counts', monitor.stats.totalUsers > 0 && monitor.stats.completedProfiles >= 3);

  let nonSuperBlocked = false;
  try {
    profileEngine.getAllProfilesForSuperAdmin(teacherSession);
  } catch {
    nonSuperBlocked = true;
  }
  assert('Non-Super-Admin cannot access Super Admin profile monitor directory', nonSuperBlocked);

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
