/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 SCHOOLS — TEACHER STUDENT NAME EDITING & CA / EXAM UPLOAD VERIFICATION
 */

import { PermissionEngine } from '../src/core/permission-engine';
import { StudentInformationEngine } from '../src/core/student-engine';
import { AcademicEngine } from '../src/core/academic-engine';
import { CentralDataEngine } from '../src/core/data-engine';
import { UserSession } from '../src/core/types';

const BASE_URL = 'http://127.0.0.1:3000';

let passed = 0;
let failed = 0;

function assert(cond: boolean, name: string, detail?: string) {
  if (cond) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}${detail ? ` -> ${detail}` : ''}`);
    failed++;
  }
}

async function loginAs(identifier: string, password: string) {
  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`);
  const csrfData = await csrfRes.json();
  const csrfCookie = (csrfRes.headers.get('set-cookie') || '').split(';')[0];

  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-csrf-token': csrfData.csrfToken,
      Cookie: csrfCookie,
    },
    body: JSON.stringify({ identifier, password }),
  });

  const sessionCookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
  return {
    status: loginRes.status,
    csrfToken: csrfData.csrfToken as string,
    cookieHeader: `${csrfCookie}; ${sessionCookie}`,
  };
}

async function main() {
  console.log('========================================================================');
  console.log('TEACHER NAME EDITING & CA / EXAM MARKS UPLOAD VERIFICATION');
  console.log('========================================================================\n');

  const perm = PermissionEngine.getInstance();
  const studentEngine = StudentInformationEngine.getInstance();
  const academicEngine = AcademicEngine.getInstance();
  const dataEngine = CentralDataEngine.getInstance();

  const teacherSession: UserSession = {
    id: 'usr-teacher-apex',
    username: 'teacher',
    email: 'teacher@apexhigh.edu',
    fullName: 'Senior Teacher',
    role: 'teacher',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    expiresAt: Date.now() + 3600000,
  };

  const crossTenantTeacher: UserSession = {
    ...teacherSession,
    id: 'usr-teacher-beacon',
    tenantId: 'beacon-prep',
    allowedTenantIds: ['beacon-prep'],
  };

  const studentSession: UserSession = {
    id: 'usr-student-apex',
    username: 'AAH-2024-001',
    email: 'amara@apexhigh.edu',
    fullName: 'Amara Okafor',
    role: 'student',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    studentId: 'stu-AAH-101',
    expiresAt: Date.now() + 3600000,
  };

  const superAdminSession: UserSession = {
    id: 'usr-superadmin',
    username: 'superadmin',
    email: 'super@m2schools.internal',
    fullName: 'Super Admin',
    role: 'super_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high', 'beacon-prep'],
    expiresAt: Date.now() + 3600000,
  };

  // 1. Permission Engine checks
  assert(perm.canEditStudentNames(teacherSession) === true, 'Teacher has canEditStudentNames permission');
  assert(perm.canRecordAcademicScores(teacherSession) === true, 'Teacher has canRecordAcademicScores permission');
  assert(perm.canEditStudentRecords(teacherSession) === false, 'Teacher still blocked from admissions/transfers (canEditStudentRecords=false)');
  assert(perm.canRecordFees(teacherSession) === false, 'Teacher still blocked from recording fees');
  assert(perm.canEditStudentNames(studentSession) === false, 'Student cannot edit student names');
  assert(perm.canRecordAcademicScores(superAdminSession) === false, 'Super Admin cannot record academic scores');

  // 2. Engine: Teacher edits single student name & batch student names
  const studentsBefore = await dataEngine.getStudents('apex-high');
  const targetStu = studentsBefore[0];
  const originalName = targetStu.fullName;

  const renameRes = await studentEngine.updateStudentName(
    'apex-high',
    targetStu.id,
    { fullName: 'Amara Zainab Okafor' },
    teacherSession
  );
  assert(renameRes.success && renameRes.student?.fullName === 'Amara Zainab Okafor', 'Teacher updates student full name');

  const studentRenameAttempt = await studentEngine.updateStudentName(
    'apex-high',
    targetStu.id,
    { fullName: 'Hacked Name' },
    studentSession
  );
  assert(!studentRenameAttempt.success, 'Student rejected from editing student name');

  const crossTenantRenameAttempt = await studentEngine.updateStudentName(
    'apex-high',
    targetStu.id,
    { fullName: 'Cross Tenant Name' },
    crossTenantTeacher
  );
  assert(!crossTenantRenameAttempt.success, 'Cross-tenant teacher rejected from editing student name');

  const batchNameRes = await studentEngine.batchUpdateStudentNames(
    'apex-high',
    [{ studentId: targetStu.id, fullName: originalName }],
    teacherSession
  );
  assert(batchNameRes.success && batchNameRes.updatedCount === 1, 'Teacher batch updates student names (and restores cleanly)');

  // 3. Engine: Teacher records single and batch CA1, CA2, Exam marks
  const subjects = await academicEngine.getSubjects('apex-high');
  const exams = await academicEngine.getExaminations('apex-high');
  const targetExam = exams[0];
  const targetSubject = subjects[0];

  const batchScoreRes = await academicEngine.recordBatchBroadsheet(
    'apex-high',
    targetExam.id,
    [
      {
        studentId: targetStu.id,
        subjectId: targetSubject.id,
        ca1Score: 19,
        ca2Score: 18,
        examScore: 55,
      },
    ],
    teacherSession,
    false
  );
  assert(batchScoreRes.success && batchScoreRes.count === 1, 'Teacher batch-uploads CA1, CA2, and Exam marks');

  const invalidCaAttempt = await academicEngine.recordAssessmentScore(
    'apex-high',
    {
      examId: targetExam.id,
      studentId: targetStu.id,
      subjectId: targetSubject.id,
      ca1Score: 25, // invalid > 20
      ca2Score: 18,
      examScore: 50,
    },
    teacherSession
  );
  assert(!invalidCaAttempt.success, 'Rejects CA score above 20');

  const invalidExamAttempt = await academicEngine.recordAssessmentScore(
    'apex-high',
    {
      examId: targetExam.id,
      studentId: targetStu.id,
      subjectId: targetSubject.id,
      ca1Score: 15,
      ca2Score: 15,
      examScore: 70, // invalid > 60
    },
    teacherSession
  );
  assert(!invalidExamAttempt.success, 'Rejects Exam score above 60');

  const teacherPublishAllowed = await academicEngine.recordBatchBroadsheet(
    'apex-high',
    targetExam.id,
    [
      {
        studentId: targetStu.id,
        subjectId: targetSubject.id,
        ca1Score: 18,
        ca2Score: 18,
        examScore: 52,
      },
    ],
    teacherSession,
    true
  );
  assert(
    teacherPublishAllowed.success && teacherPublishAllowed.count === 1,
    'Teacher CAN publish CA & Exam broadsheet marks to school and student dashboards'
  );

  // School Admin & Head Teacher blocked from editing CA/Exam marks in AcademicEngine
  const schoolAdminEngineSession: UserSession = {
    id: 'usr-admin-apex',
    username: 'schooladmin',
    email: 'admin@apexhigh.edu',
    fullName: 'Dr. Evelyn Vance',
    role: 'school_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    expiresAt: Date.now() + 3600000,
  };
  const schoolAdminScoreBlocked = await academicEngine.recordAssessmentScore(
    'apex-high',
    {
      examId: targetExam.id,
      studentId: targetStu.id,
      subjectId: targetSubject.id,
      ca1Score: 10,
      ca2Score: 10,
      examScore: 40,
    },
    schoolAdminEngineSession
  );
  assert(
    !schoolAdminScoreBlocked.success && perm.canRecordAcademicScores(schoolAdminEngineSession) === false,
    'School Admin strictly blocked from recording or editing CA / Exam marks'
  );

  // 4. Live Server HTTP API Verification
  console.log('\n--- LIVE HTTP API TESTS ---');
  const [teacherAuth, studentAuth, superAdminAuth, schoolAdminAuth] = await Promise.all([
    loginAs('teacher', '12345'),
    loginAs('AAH-2024-001', '12345'),
    loginAs('superadmin', '12345'),
    loginAs('schooladmin', '12345'),
  ]);

  assert(
    teacherAuth.status === 200 &&
      studentAuth.status === 200 &&
      superAdminAuth.status === 200 &&
      schoolAdminAuth.status === 200,
    'HTTP auth sessions established for teacher, student, superadmin, schooladmin'
  );

  // Teacher updates student name over HTTP
  const patchNameTeacher = await fetch(`${BASE_URL}/api/students/${targetStu.id}/name`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: teacherAuth.cookieHeader,
      'x-csrf-token': teacherAuth.csrfToken,
    },
    body: JSON.stringify({ tenantId: 'apex-high', fullName: 'Amara K. Okafor' }),
  });
  assert(patchNameTeacher.status === 200, `PATCH /api/students/:id/name succeeds for teacher (got ${patchNameTeacher.status})`);

  // Student and Super Admin rejected (403)
  const patchNameStudent = await fetch(`${BASE_URL}/api/students/${targetStu.id}/name`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: studentAuth.cookieHeader,
      'x-csrf-token': studentAuth.csrfToken,
    },
    body: JSON.stringify({ tenantId: 'apex-high', fullName: 'Blocked Student Edit' }),
  });
  const patchNameSuperAdmin = await fetch(`${BASE_URL}/api/students/${targetStu.id}/name`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: superAdminAuth.cookieHeader,
      'x-csrf-token': superAdminAuth.csrfToken,
    },
    body: JSON.stringify({ tenantId: 'apex-high', fullName: 'Blocked SuperAdmin Edit' }),
  });
  assert(patchNameStudent.status === 403 && patchNameSuperAdmin.status === 403, 'Student and Super Admin rejected (403) on PATCH /api/students/:id/name');

  // Teacher uploads CA/Exam batch scores over HTTP
  const postScoresTeacher = await fetch(`${BASE_URL}/api/academic/scores`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: teacherAuth.cookieHeader,
      'x-csrf-token': teacherAuth.csrfToken,
    },
    body: JSON.stringify({
      tenantId: 'apex-high',
      entries: [
        { studentId: targetStu.id, ca1Score: 19, ca2Score: 18, examScore: 54 },
      ],
    }),
  });
  assert(postScoresTeacher.status === 200, `POST /api/academic/scores succeeds for teacher batch upload (got ${postScoresTeacher.status})`);

  // Out-of-bounds score over HTTP rejected (400)
  const postBadScoreTeacher = await fetch(`${BASE_URL}/api/academic/scores`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: teacherAuth.cookieHeader,
      'x-csrf-token': teacherAuth.csrfToken,
    },
    body: JSON.stringify({
      tenantId: 'apex-high',
      ca1Score: 25,
      ca2Score: 10,
      examScore: 50,
    }),
  });
  assert(postBadScoreTeacher.status === 400, `Out-of-bounds CA score rejected with 400 (got ${postBadScoreTeacher.status})`);

  // Student, Super Admin, and School Admin rejected (403) on POST /api/academic/scores
  const postScoresStudent = await fetch(`${BASE_URL}/api/academic/scores`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: studentAuth.cookieHeader,
      'x-csrf-token': studentAuth.csrfToken,
    },
    body: JSON.stringify({ tenantId: 'apex-high', ca1Score: 20, ca2Score: 20, examScore: 60 }),
  });
  const postScoresSchoolAdmin = await fetch(`${BASE_URL}/api/academic/scores`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: schoolAdminAuth.cookieHeader,
      'x-csrf-token': schoolAdminAuth.csrfToken,
    },
    body: JSON.stringify({ tenantId: 'apex-high', ca1Score: 15, ca2Score: 15, examScore: 45 }),
  });
  assert(
    postScoresStudent.status === 403 && postScoresSchoolAdmin.status === 403,
    `Student and School Admin rejected (403) on POST /api/academic/scores (got student=${postScoresStudent.status}, admin=${postScoresSchoolAdmin.status})`
  );

  // Student GET /api/students returns ONLY logged-in student's own record
  const getStudentsForStudent = await fetch(`${BASE_URL}/api/students?tenantId=apex-high`, {
    headers: { Cookie: studentAuth.cookieHeader },
  });
  const getStudentsJson = await getStudentsForStudent.json();
  assert(
    getStudentsForStudent.status === 200 &&
      Array.isArray(getStudentsJson.students) &&
      getStudentsJson.students.length === 1 &&
      getStudentsJson.students[0].admissionNumber === 'AAH-2024-001',
    'GET /api/students returns strictly ONLY the logged-in student own record'
  );

  console.log('\n========================================================================');
  console.log(`TEACHER NAME & CA/EXAM SUITE: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('========================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
