import assert from 'node:assert';
import { AcademicEngine } from '../src/core/academic-engine';
import { CentralDataEngine } from '../src/core/data-engine';
import { UserSession } from '../src/core/types';

async function runBroadsheetAndGpVerification() {
  console.log('--- STARTING BROADSHEET RESULTS & TOTAL GP AUDIT ---');

  const dataEngine = CentralDataEngine.getInstance();
  const academicEngine = AcademicEngine.getInstance();

  const TENANT_A = 'apex-high';

  const students = await dataEngine.getStudents(TENANT_A);
  const studentA = students[0];
  const studentB = students[1];

  const subjects = await academicEngine.getSubjects(TENANT_A);
  const subject1 = subjects[0];
  const subject2 = subjects[1];

  const exams = await academicEngine.getExaminations(TENANT_A);
  const targetExam = exams[0];

  const schoolAdminSession: UserSession = {
    id: 'user-admin-apex',
    username: 'admin.evelyn',
    email: 'e.vance@apexacademy.edu',
    fullName: 'Dr. Evelyn Vance',
    role: 'school_admin',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    expiresAt: Date.now() + 3600000,
  };

  const studentSessionA: UserSession = {
    id: studentA.id,
    username: studentA.admissionNumber,
    email: `${studentA.admissionNumber.toLowerCase()}@apexacademy.edu`,
    fullName: studentA.fullName,
    role: 'student',
    studentId: studentA.id,
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    expiresAt: Date.now() + 3600000,
  };

  const studentSessionB: UserSession = {
    id: studentB.id,
    username: studentB.admissionNumber,
    email: `${studentB.admissionNumber.toLowerCase()}@apexacademy.edu`,
    fullName: studentB.fullName,
    role: 'student',
    studentId: studentB.id,
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    expiresAt: Date.now() + 3600000,
  };

  const teacherSession: UserSession = {
    id: 'tch-test-01',
    username: 'teacher.shehu',
    email: 'shehu@apexacademy.edu',
    fullName: 'Malam Shehu Umar',
    role: 'teacher',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    expiresAt: Date.now() + 3600000,
  };

  console.log(`[PASS] Environment ready: Tenant ${TENANT_A}, Exam ${targetExam.id}, Subject1 ${subject1.id}, Subject2 ${subject2.id}`);

  // 1. Only Teacher can batch-record broadsheet scores (School Admin must be rejected)
  const schoolAdminBroadsheetBlocked = await academicEngine.recordBatchBroadsheet(
    TENANT_A,
    targetExam.id,
    [
      {
        studentId: studentA.id,
        subjectId: subject1.id,
        ca1Score: 18,
        ca2Score: 19,
        examScore: 56,
      },
    ],
    schoolAdminSession,
    true
  );
  assert(!schoolAdminBroadsheetBlocked.success, 'School Admin must be blocked from entering or editing CA & Exam broadsheet marks');
  console.log(`[PASS] School Admin blocked from editing CA & Exam broadsheet marks.`);

  const batchResult = await academicEngine.recordBatchBroadsheet(
    TENANT_A,
    targetExam.id,
    [
      {
        studentId: studentA.id,
        subjectId: subject1.id,
        ca1Score: 18,
        ca2Score: 19,
        examScore: 56, // Total = 93 -> Grade A, GP = 5.0
        reason: 'First Term Broadsheet Submission',
      },
      {
        studentId: studentA.id,
        subjectId: subject2.id,
        ca1Score: 16,
        ca2Score: 18,
        examScore: 50, // Total = 84 -> Grade A, GP = 5.0
        reason: 'First Term Broadsheet Submission',
      },
      {
        studentId: studentB.id,
        subjectId: subject1.id,
        ca1Score: 12,
        ca2Score: 14,
        examScore: 40, // Total = 66 -> Grade B, GP = 4.0
        reason: 'First Term Broadsheet Submission',
      },
    ],
    teacherSession,
    true // autoPublish
  );

  assert(batchResult.success, 'Teacher batch broadsheet entry should succeed');
  assert.strictEqual(batchResult.count, 3, 'Should have saved 3 scores');
  console.log(`[PASS] Teacher recorded and published broadsheet for 3 entries successfully.`);

  // 2. Student A logs in and accesses their personal academic dashboard
  const stdADashboard = await academicEngine.getStudentAcademicDashboard(
    TENANT_A,
    studentA.id,
    studentSessionA
  );

  assert(stdADashboard.success, 'Student A dashboard query should succeed');
  assert(stdADashboard.publishedResults && stdADashboard.publishedResults.length >= 2, 'Student A must have at least 2 results');

  // Verify Student A sees ONLY their own records
  for (const r of stdADashboard.publishedResults!) {
    assert.strictEqual(r.studentId, studentA.id, `Violation: Student A saw record belonging to ${r.studentId}`);
  }
  console.log(`[PASS] Student A sees ONLY their own broadsheet results (${stdADashboard.publishedResults!.length} records)`);

  // Verify Total GP and Cumulative GPA are computed and returned
  assert(stdADashboard.totalGp !== undefined && stdADashboard.totalGp > 0, 'Total GP must be defined and > 0');
  assert(stdADashboard.overallGpa !== undefined && stdADashboard.overallGpa > 0, 'Overall GPA must be defined and > 0');
  console.log(`[PASS] Student A Total GP: ${stdADashboard.totalGp} GP, Cumulative GPA: ${stdADashboard.overallGpa} / 5.00`);

  // 3. Strict Student Isolation: Student A CANNOT access Student B's dashboard
  const intrusionAttempt = await academicEngine.getStudentAcademicDashboard(
    TENANT_A,
    studentB.id,
    studentSessionA // Student A trying to view Student B
  );
  assert(!intrusionAttempt.success, 'Student A must not be allowed to view Student B records');
  assert(intrusionAttempt.error?.includes('Access Denied'), 'Must reject cross-student query with Access Denied');
  console.log(`[PASS] Cross-student access blocked with Access Denied boundary`);

  // 4. Student B logs in and sees ONLY Student B records
  const stdBDashboard = await academicEngine.getStudentAcademicDashboard(
    TENANT_A,
    studentB.id,
    studentSessionB
  );
  assert(stdBDashboard.success, 'Student B dashboard query should succeed');
  for (const r of stdBDashboard.publishedResults!) {
    assert.strictEqual(r.studentId, studentB.id, `Violation: Student B saw record belonging to ${r.studentId}`);
  }
  assert(stdBDashboard.totalGp !== undefined, 'Student B Total GP must be defined');
  console.log(`[PASS] Student B sees exclusively their own records. Total GP: ${stdBDashboard.totalGp} GP, GPA: ${stdBDashboard.overallGpa}`);

  // 5. Teachers cannot publish exam broadsheets (School Admin exclusive authority)
  const teacherPublishAttempt = await academicEngine.publishExaminationResults(
    TENANT_A,
    targetExam.id,
    teacherSession
  );
  assert(!teacherPublishAttempt.success, 'Teacher publish attempt must be forbidden');
  console.log(`[PASS] Teacher publish attempt forbidden under authoritative role separation`);

  console.log('--- ALL BROADSHEET AND TOTAL GP AUDIT CHECKS PASSED (100%) ---');
  process.exit(0);
}

runBroadsheetAndGpVerification().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
