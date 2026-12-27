/**
 * Automated verification for:
 * 1. DailyAttendanceEngine RBAC, roll-call recording, tenant isolation & summary %
 * 2. StudentInformationEngine bulk class promotion & graduation cohort workflow
 * 3. Cross-platform PWA PNG icon assets on disk
 */

import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { DailyAttendanceEngine } from '../src/core/attendance-engine';
import { StudentInformationEngine } from '../src/core/student-engine';
import { EnrollmentHistoryRecord, UserSession } from '../src/core/types';

function makeSession(overrides: Partial<UserSession>): UserSession {
  return {
    id: overrides.id || 'usr-test',
    username: overrides.username || 'testuser',
    fullName: overrides.fullName || 'Test Actor',
    email: overrides.email || 'test@m2schools.edu',
    role: overrides.role || 'school_admin',
    tenantId: overrides.tenantId || 'tenant-aah',
    allowedTenantIds: overrides.allowedTenantIds || ['tenant-aah'],
    ...overrides,
  };
}

async function runTests() {
  console.log('--- M2 Attendance, Bulk Promotion & PWA Asset Verification ---');

  // 1. Verify PNG PWA Icon files exist and have valid PNG magic headers
  const pngIcons = [
    'public/apple-touch-icon.png',
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-512x512.png',
  ];
  for (const relPath of pngIcons) {
    const abs = path.resolve(process.cwd(), relPath);
    assert(fs.existsSync(abs), `Missing PWA PNG icon: ${relPath}`);
    const header = fs.readFileSync(abs).subarray(0, 4);
    assert(
      header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47,
      `Invalid PNG header in ${relPath}`
    );
  }
  console.log('[PASS] Cross-platform PWA PNG icons verified (180, 192, 512, maskable 512)');

  // 2. Initialize engines & test actors
  const studentEngine = StudentInformationEngine.getInstance();
  const attendanceEngine = DailyAttendanceEngine.getInstance();
  const tenantId = 'tenant-aah';

  const adminSession = makeSession({
    id: 'usr-admin-aah',
    role: 'school_admin',
    fullName: 'Dr. Aisha Abdullahi',
    tenantId,
    allowedTenantIds: [tenantId],
  });
  const teacherSession = makeSession({
    id: 'usr-teacher-aah',
    role: 'teacher',
    fullName: 'Mallam Ibrahim Musa',
    tenantId,
    allowedTenantIds: [tenantId],
  });
  const headTeacherSession = makeSession({
    id: 'usr-ht-aah',
    role: 'head_teacher',
    fullName: 'Hajiya Zainab Bello',
    tenantId,
    allowedTenantIds: [tenantId],
  });
  const superAdminSession = makeSession({
    id: 'usr-super',
    role: 'super_admin',
    fullName: 'Super Admin',
    tenantId: 'system',
    allowedTenantIds: ['system'],
  });
  const foreignAdmin = makeSession({
    id: 'usr-foreign',
    role: 'school_admin',
    fullName: 'Foreign Admin',
    tenantId: 'tenant-other',
    allowedTenantIds: ['tenant-other'],
  });

  const students = await studentEngine.getStudents(tenantId, { status: 'active' }, adminSession);
  assert(students.length >= 2, 'Expected at least 2 seeded active students in tenant-aah');
  const s1 = students[0];
  const s2 = students[1];

  const studentSelfSession = makeSession({
    id: `usr-stu-${s1.id}`,
    role: 'student',
    fullName: s1.fullName,
    studentId: s1.id,
    admissionNumber: s1.admissionNumber,
    tenantId,
    allowedTenantIds: [tenantId],
  });

  // 3. Daily Attendance RBAC & Roll Call Tests
  const deniedStuWrite = await attendanceEngine.saveClassRollCall(
    tenantId,
    '2026-10-05',
    s1.gradeLevel,
    [{ studentId: s1.id, studentName: s1.fullName, admissionNumber: s1.admissionNumber, status: 'present' }],
    studentSelfSession
  );
  assert.strictEqual(deniedStuWrite.success, false, 'Student must NOT be allowed to mark attendance');

  const deniedCrossTenant = await attendanceEngine.saveClassRollCall(
    tenantId,
    '2026-10-05',
    s1.gradeLevel,
    [{ studentId: s1.id, studentName: s1.fullName, admissionNumber: s1.admissionNumber, status: 'present' }],
    foreignAdmin
  );
  assert.strictEqual(deniedCrossTenant.success, false, 'Cross-tenant attendance write must fail');

  const day1Save = await attendanceEngine.saveClassRollCall(
    tenantId,
    '2026-10-05',
    s1.gradeLevel,
    [
      { studentId: s1.id, studentName: s1.fullName, admissionNumber: s1.admissionNumber, status: 'present', note: 'On time' },
      { studentId: s2.id, studentName: s2.fullName, admissionNumber: s2.admissionNumber, status: 'absent', note: 'Medical excuse' },
    ],
    teacherSession
  );
  assert.strictEqual(day1Save.success, true, 'Teacher should save roll call');

  const day2Save = await attendanceEngine.saveClassRollCall(
    tenantId,
    '2026-10-06',
    s1.gradeLevel,
    [
      { studentId: s1.id, studentName: s1.fullName, admissionNumber: s1.admissionNumber, status: 'late' },
      { studentId: s2.id, studentName: s2.fullName, admissionNumber: s2.admissionNumber, status: 'present' },
    ],
    headTeacherSession
  );
  assert.strictEqual(day2Save.success, true, 'Head Teacher should save roll call');

  // Verify student self-only read filter
  const stuVisible = attendanceEngine.getTenantEntries(tenantId, studentSelfSession);
  assert(
    stuVisible.length === 2 && stuVisible.every((e) => e.studentId === s1.id),
    'Student read scope must only expose own attendance rows'
  );

  const s1Summary = attendanceEngine.getStudentSummary(tenantId, s1.id, studentSelfSession, s1.admissionNumber);
  assert.strictEqual(s1Summary.totalDays, 2);
  assert.strictEqual(s1Summary.attendanceRate, 100, 'Present + Late counts as 100% attended');

  const s2Summary = attendanceEngine.getStudentSummary(tenantId, s2.id, adminSession, s2.admissionNumber);
  assert.strictEqual(s2Summary.totalDays, 2);
  assert.strictEqual(s2Summary.attendanceRate, 50, '1 present + 1 absent = 50% attendance rate');
  console.log('[PASS] DailyAttendanceEngine RBAC, roll-call saving & KPI calculation verified');

  // 4. Bulk Class Promotion & Graduation Tests
  const deniedTeacherPromo = await studentEngine.promoteClassCohort(
    tenantId,
    { studentIds: [s1.id], targetClassLevel: 'SS3' },
    teacherSession
  );
  assert.strictEqual(deniedTeacherPromo.success, false, 'Regular teacher must not bulk promote cohort');

  const deniedSuperAdminPromo = await studentEngine.promoteClassCohort(
    tenantId,
    { studentIds: [s1.id], targetClassLevel: 'SS3' },
    superAdminSession
  );
  assert.strictEqual(deniedSuperAdminPromo.success, false, 'Super Admin must not mutate school cohort');

  const promoRes = await studentEngine.promoteClassCohort(
    tenantId,
    { studentIds: [s1.id], targetClassLevel: 'SS2', academicYear: '2026/2027' },
    headTeacherSession
  );
  assert.strictEqual(promoRes.success, true, 'Head Teacher can bulk promote cohort');
  assert.strictEqual(promoRes.promotedCount, 1);

  const updatedS1 = await studentEngine.getStudentProfile(tenantId, s1.id);
  assert.strictEqual(updatedS1?.gradeLevel, 'SS2');
  assert(
    updatedS1?.enrollmentHistory?.some(
      (e: EnrollmentHistoryRecord) => e.eventType === 'promotion' && e.classLevel === 'SS2'
    ),
    'Promotion enrollment history entry should be appended'
  );

  // Graduate second test student via School Admin
  const gradRes = await studentEngine.promoteClassCohort(
    tenantId,
    { studentIds: [s2.id], targetClassLevel: 'GRADUATE', academicYear: '2026/2027' },
    adminSession
  );
  assert.strictEqual(gradRes.success, true, 'School Admin can graduate cohort');
  assert.strictEqual(gradRes.graduatedCount, 1);

  const updatedS2 = await studentEngine.getStudentProfile(tenantId, s2.id);
  assert.strictEqual(updatedS2?.status, 'graduated');
  assert(Boolean(updatedS2?.graduatedDate), 'Graduated date should be set for MOD-05 list');
  console.log('[PASS] Bulk Class Promotion & Graduation cohort workflow verified');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
