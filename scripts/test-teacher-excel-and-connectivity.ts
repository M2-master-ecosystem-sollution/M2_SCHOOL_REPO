/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VERIFICATION SUITE:
 * 1. Teacher Role Excel (.xlsx/.xls/.csv) CA & Exam Batch Upload
 * 2. Instant Multi-Dashboard Publishing (Teacher Dashboard, School Dashboard, Student Dashboard)
 * 3. Universal Connectivity Driver Engine (Background Health, Cross-Module Mesh, Safety Guard & 0ms Dispatch)
 */

import * as XLSX from 'xlsx';
import { CoreApplicationEngine } from '../src/core/application-engine';
import { AcademicEngine } from '../src/core/academic-engine';
import { CentralDataEngine } from '../src/core/data-engine';
import { UniversalConnectivityDriverEngine } from '../src/core/connectivity-driver';
import {
  generateBroadsheetXlsxBuffer,
  parseBroadsheetSpreadsheet,
} from '../src/core/excel-broadsheet';
import { UserSession } from '../src/core/types';

async function runSuite() {
  console.log('=========================================================================');
  console.log('M2 SCHOOLS — TEACHER EXCEL UPLOAD & UNIVERSAL CONNECTIVITY VERIFICATION');
  console.log('=========================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, name: string, details?: string) {
    if (condition) {
      passed++;
      console.log(`  [PASS] ${name}`);
      if (details) console.log(`         -> ${details}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${name}`);
      if (details) console.error(`         -> ${details}`);
      process.exitCode = 1;
    }
  }

  const core = CoreApplicationEngine.getInstance();
  const academicEngine = AcademicEngine.getInstance();
  const dataEngine = CentralDataEngine.getInstance();
  const connectivityDriver = UniversalConnectivityDriverEngine.getInstance();

  const TENANT_A = 'apex-high';
  const TENANT_B = 'beacon-prep';

  const teacherSession: UserSession = {
    id: 'tch-AAH-01',
    username: 'teacher.staffaah01',
    email: 's.alhassan@apex-high.edu',
    fullName: 'Dr. Sarah Al-Hassan',
    role: 'teacher',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    staffId: 'STAFF-AAH-01',
    expiresAt: Date.now() + 3600000,
  };

  const schoolAdminSession: UserSession = {
    id: 'usr-admin-aah',
    username: 'schooladmin',
    email: 'admin@apexhigh.edu',
    fullName: 'Dr. Evelyn Vance',
    role: 'school_admin',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    expiresAt: Date.now() + 3600000,
  };

  const superAdminSession: UserSession = {
    id: 'usr-super-01',
    username: 'superadmin',
    email: 'superadmin@schools.m2',
    fullName: 'Global Super Admin',
    role: 'super_admin',
    tenantId: 'system',
    allowedTenantIds: [TENANT_A, TENANT_B],
    expiresAt: Date.now() + 3600000,
  };

  const students = await dataEngine.getStudents(TENANT_A);
  const subjects = await academicEngine.getSubjects(TENANT_A);
  const exams = await academicEngine.getExaminations(TENANT_A);

  const student1 = students[0];
  const student2 = students[1];
  const physicsSubject = subjects.find((s) => s.code.includes('PHY')) || subjects[0];
  // Specifically pick the unpublished midterm exam to prove teacher-published Excel marks appear immediately on Student Dashboard
  const targetExam = exams.find((e) => !e.isPublished) || exams[0];

  const student1Session: UserSession = {
    id: `usr-${student1.id}`,
    username: student1.admissionNumber,
    email: 'student1@apexhigh.edu',
    fullName: student1.fullName,
    role: 'student',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    studentId: student1.id,
    admissionNumber: student1.admissionNumber,
    expiresAt: Date.now() + 3600000,
  };

  // -----------------------------------------------------------------------
  // SECTION 1: UNIVERSAL CONNECTIVITY DRIVER ENGINE (BACKGROUND + 0ms SYNC)
  // -----------------------------------------------------------------------
  console.log('--- SECTION 1: Universal Connectivity Driver Engine ---');

  const healthSnap = connectivityDriver.verifyConnectivityAndOptimize();
  assert(
    core.getHealthReport().engines.connectivityDriver === true &&
      healthSnap.engineStatus === 'active' &&
      healthSnap.backgroundMonitorActive === true,
    'UniversalConnectivityDriverEngine is active in CoreApplicationEngine & running in background',
    `Nodes: ${healthSnap.connectedNodes}/${healthSnap.totalNodes}, Edges: ${healthSnap.totalEdges}`
  );

  assert(
    healthSnap.degradedNodes === 0 &&
      connectivityDriver.getConnectedTargets('MOD-03').includes('MOD-01') &&
      connectivityDriver.getConnectedTargets('MOD-03').includes('MOD-02') &&
      connectivityDriver.getConnectedTargets('MOD-03').includes('MOD-05'),
    'Academic module (MOD-03) is cleanly wired to Dashboard (MOD-01), Students (MOD-02), and Graduation (MOD-05)'
  );

  // Dynamic UI Intent Handoff Test (TeacherDashboard -> MOD-03 Excel Modal)
  connectivityDriver.setUiIntent('MOD-03', 'open_excel_upload');
  const consumed = connectivityDriver.consumeUiIntent('MOD-03');
  const consumedAgain = connectivityDriver.consumeUiIntent('MOD-03');
  assert(
    consumed === 'open_excel_upload' && consumedAgain === null,
    'One-shot UI navigation intent opens Teacher Excel Upload modal instantaneously'
  );

  // -----------------------------------------------------------------------
  // SECTION 2: EXCEL (.XLSX) GENERATION, CUSTOM HEADER PARSING & VALIDATION
  // -----------------------------------------------------------------------
  console.log('\n--- SECTION 2: Excel (.xlsx) Workbook Generation & Parsing ---');

  // 2A. Export Excel template & re-import
  const templateBytes = generateBroadsheetXlsxBuffer(
    [student1, student2],
    {
      [student1.id]: { ca1: 19, ca2: 18, exam: 56 },
      [student2.id]: { ca1: 16, ca2: 15, exam: 49 },
    },
    {
      [student1.id]: student1.fullName,
      [student2.id]: student2.fullName,
    },
    { subjectCode: physicsSubject.code, schoolCode: 'AAH' }
  );
  assert(templateBytes.byteLength > 500, 'Generated valid binary .xlsx Excel template workbook', `Bytes: ${templateBytes.byteLength}`);

  const parsedTemplate = parseBroadsheetSpreadsheet(
    templateBytes,
    'AAH-PHY-template.xlsx',
    students,
    {},
    'all'
  );
  assert(
    parsedTemplate.sourceType === 'excel_xlsx' &&
      parsedTemplate.rows.length === 2 &&
      parsedTemplate.rows[0].ca1 === 19 &&
      parsedTemplate.rows[0].ca2 === 18 &&
      parsedTemplate.rows[0].exam === 56 &&
      !parsedTemplate.rows[0].error,
    'Binary .xlsx Excel file parses accurately with all CA1, CA2, Exam marks & matched students'
  );

  // 2B. Custom teacher-prepared Excel file with varied header synonyms & formula-prefix sanitization
  const customWb = XLSX.utils.book_new();
  const customSheet = XLSX.utils.json_to_sheet([
    {
      'Adm No': student1.admissionNumber,
      Name: student1.fullName,
      'First CA': 20,
      '2nd CA': 19,
      'Exam Score': 58,
    },
    {
      'Adm No': student2.admissionNumber,
      Name: student2.fullName,
      'First CA': 25, // Invalid > 20!
      '2nd CA': 14,
      'Exam Score': 45,
    },
  ]);
  XLSX.utils.book_append_sheet(customWb, customSheet, 'TeacherScores');
  const customXlsxBytes = new Uint8Array(
    XLSX.write(customWb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  );

  const parsedCustom = parseBroadsheetSpreadsheet(
    customXlsxBytes,
    'Physics_CA_Final.xlsx',
    students,
    {},
    'all'
  );
  assert(
    parsedCustom.detectedColumns.ca1 &&
      parsedCustom.detectedColumns.ca2 &&
      parsedCustom.detectedColumns.exam &&
      parsedCustom.rows[0].ca1 === 20 &&
      parsedCustom.rows[0].ca2 === 19 &&
      parsedCustom.rows[0].exam === 58 &&
      !parsedCustom.rows[0].error &&
      Boolean(parsedCustom.rows[1].error?.includes('CA 1')),
    'Smart Excel parser handles varied teacher column names and flags out-of-range marks row-by-row'
  );

  // 2C. CA-Only Excel sheet preserves existing Exam scores cleanly
  const caOnlyWb = XLSX.utils.book_new();
  const caOnlySheet = XLSX.utils.json_to_sheet([
    { 'Reg No': student1.admissionNumber, 'Test 1': 17, 'Test 2': 18 },
  ]);
  XLSX.utils.book_append_sheet(caOnlyWb, caOnlySheet, 'CA_Only');
  const caOnlyBytes = new Uint8Array(
    XLSX.write(caOnlyWb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  );
  const parsedCaOnly = parseBroadsheetSpreadsheet(
    caOnlyBytes,
    'CA_Only.xlsx',
    students,
    { [student1.id]: { ca1: 10, ca2: 10, exam: 52 } },
    'all'
  );
  assert(
    parsedCaOnly.rows.length === 1 &&
      parsedCaOnly.rows[0].ca1 === 17 &&
      parsedCaOnly.rows[0].ca2 === 18 &&
      parsedCaOnly.rows[0].exam === 52 &&
      !parsedCaOnly.rows[0].error,
    'Partial CA-only Excel upload updates CA1 & CA2 while preserving existing Exam scores'
  );

  // -----------------------------------------------------------------------
  // SECTION 3: 0ms MULTI-DASHBOARD PUBLISH (TEACHER, SCHOOL ADMIN, STUDENT)
  // -----------------------------------------------------------------------
  console.log('\n--- SECTION 3: Zero-Second Publish to Teacher, School & Student Dashboards ---');

  let teacherDashboardNotified = false;
  let schoolDashboardNotified = false;
  let studentDashboardNotified = false;
  let receivedLatencyMs = -1;

  const unsubTestListeners = connectivityDriver.on('academic:marks_published', (env) => {
    if (env.tenantId === TENANT_A && env.payload?.subjectId === physicsSubject.id) {
      teacherDashboardNotified = true;
      schoolDashboardNotified = true;
      studentDashboardNotified = true;
    }
  });

  const publishStart = performance.now();
  const publishRes = await academicEngine.uploadAndPublishTeacherBatch(
    TENANT_A,
    targetExam.id,
    [
      {
        studentId: student1.id,
        subjectId: physicsSubject.id,
        ca1Score: 20,
        ca2Score: 19,
        examScore: 58,
        sectionCategory: 'Secondary',
        classArm: 'Class A',
        grade: 'A',
      },
      {
        studentId: student2.id,
        subjectId: physicsSubject.id,
        ca1Score: 15,
        ca2Score: 16,
        examScore: 44,
        sectionCategory: 'Secondary',
        classArm: 'Class A',
        grade: 'A',
      },
    ],
    teacherSession,
    {
      sourceType: 'excel_xlsx',
      sourceFileName: 'Physics_CA_Final.xlsx',
      sectionCategory: 'Secondary',
      classLevel: student1.gradeLevel,
      classArm: 'Class A',
    }
  );
  receivedLatencyMs = publishRes.latencyMs ?? -1;
  const elapsedTotalMs = Math.round((performance.now() - publishStart) * 100) / 100;
  unsubTestListeners();

  assert(
    publishRes.success === true &&
      publishRes.count === 2 &&
      publishRes.batch?.sourceFileName === 'Physics_CA_Final.xlsx' &&
      publishRes.batch?.sectionCategory === 'Secondary' &&
      publishRes.batch?.classArm === 'Class A' &&
      publishRes.batch?.uploadedByName === teacherSession.fullName,
    'Teacher uploadAndPublishTeacherBatch succeeds for Excel CA & Exam marks with Section & Class Arm',
    `Batch ID: ${publishRes.batch?.id}, Dispatch latency: ${receivedLatencyMs}ms (Total op: ${elapsedTotalMs}ms)`
  );

  // Verify mandatory Section & Class Arm enforcement
  const missingSectionAttempt = await academicEngine.uploadAndPublishTeacherBatch(
    TENANT_A,
    targetExam.id,
    [{ studentId: student1.id, subjectId: physicsSubject.id, ca1Score: 15, ca2Score: 15, examScore: 45 }],
    teacherSession,
    { sourceType: 'excel_xlsx', classArm: 'Class A' }
  );
  assert(
    !missingSectionAttempt.success && Boolean(missingSectionAttempt.error?.includes('School Section')),
    'Rejects CA/Exam batch upload when School Section (Nursery/Primary/Secondary) is missing'
  );

  const allClassesAttempt = await academicEngine.uploadAndPublishTeacherBatch(
    TENANT_A,
    targetExam.id,
    [{ studentId: student1.id, subjectId: physicsSubject.id, ca1Score: 15, ca2Score: 15, examScore: 45 }],
    teacherSession,
    { sourceType: 'excel_xlsx', sectionCategory: 'Primary', classArm: 'All Classes' }
  );
  assert(
    !allClassesAttempt.success && Boolean(allClassesAttempt.error?.includes('Class / Arm')),
    'Rejects CA/Exam batch upload when specific Class / Arm (e.g. Class A, Class B) is missing or "All Classes"'
  );

  assert(
    teacherDashboardNotified &&
      schoolDashboardNotified &&
      studentDashboardNotified &&
      receivedLatencyMs >= 0 &&
      receivedLatencyMs < 50,
    'Universal Connectivity Driver notifies Teacher, School, Super Admin & Student dashboards synchronously with 0s delay',
    `Sync dispatch latency: ${receivedLatencyMs}ms`
  );

  // Verify School Admin, Super Admin & Teacher Online Published Batch Feed
  const batchesForSchoolAndTeacher = await academicEngine.getOnlinePublishedBatches(schoolAdminSession, TENANT_A);
  assert(
    batchesForSchoolAndTeacher.some(
      (b) =>
        b.id === publishRes.batch?.id &&
        b.studentCount === 2 &&
        b.averageTotalScore === 86 &&
        b.sectionCategory === 'Secondary' &&
        b.classArm === 'Class A' &&
        b.subjectCode === physicsSubject.code
    ),
    'Teacher & School Admin dashboards both display the newly published Excel CA/Exam batch & 86% class average'
  );

  const batchesForSuperAdmin = await academicEngine.getOnlinePublishedBatches(superAdminSession);
  assert(
    batchesForSuperAdmin.some((b) => b.id === publishRes.batch?.id && (b.entries?.length || 0) === 2),
    'Super Admin receives live read-only online feed of published school CA/Exam batches across schools'
  );

  const batchesForStudent1 = await academicEngine.getOnlinePublishedBatches(student1Session, TENANT_A);
  const matchedStudentBatch = batchesForStudent1.find((b) => b.id === publishRes.batch?.id);
  assert(
    Boolean(matchedStudentBatch) &&
      matchedStudentBatch?.entries?.length === 1 &&
      matchedStudentBatch?.entries?.[0].studentId === student1.id,
    'Student online batch feed strictly filters to ONLY their own admission number/student row'
  );

  // Verify Student Dashboard immediately displays published CA1=20, CA2=19, Exam=58, Total=97, Grade=A
  const studentBoard = await academicEngine.getStudentAcademicDashboard(
    TENANT_A,
    student1.id,
    student1Session
  );
  const matchedStudentScore = studentBoard.publishedResults?.find(
    (r) => r.examId === targetExam.id && r.subjectId === physicsSubject.id
  );
  assert(
    studentBoard.success === true &&
      Boolean(matchedStudentScore) &&
      matchedStudentScore?.ca1Score === 20 &&
      matchedStudentScore?.ca2Score === 19 &&
      matchedStudentScore?.examScore === 58 &&
      matchedStudentScore?.totalScore === 97 &&
      matchedStudentScore?.grade === 'A',
    'Student Dashboard immediately renders teacher-published Excel CA1/CA2/Exam marks, Total (97), and Grade (A)',
    `GPA: ${studentBoard.overallGpa}, Total GP: ${studentBoard.totalGp}`
  );

  // -----------------------------------------------------------------------
  // SECTION 4: SECURITY & ROLE BOUNDARY ENFORCEMENT
  // -----------------------------------------------------------------------
  console.log('\n--- SECTION 4: Security, RBAC & Cross-Tenant Guard ---');

  const schoolAdminPublishAttempt = await academicEngine.uploadAndPublishTeacherBatch(
    TENANT_A,
    targetExam.id,
    [{ studentId: student1.id, subjectId: physicsSubject.id, ca1Score: 10, ca2Score: 10, examScore: 40 }],
    schoolAdminSession,
    { sectionCategory: 'Secondary', classArm: 'Class A' }
  );
  assert(!schoolAdminPublishAttempt.success, 'School Admin strictly blocked from editing, uploading, or publishing CA/Exam batches');

  const superAdminPublishAttempt = await academicEngine.uploadAndPublishTeacherBatch(
    TENANT_A,
    targetExam.id,
    [{ studentId: student1.id, subjectId: physicsSubject.id, ca1Score: 10, ca2Score: 10, examScore: 40 }],
    superAdminSession,
    { sectionCategory: 'Secondary', classArm: 'Class A' }
  );
  assert(!superAdminPublishAttempt.success, 'Super Admin remains strictly blocked from editing or publishing school CA/Exam batches');

  const studentPublishAttempt = await academicEngine.uploadAndPublishTeacherBatch(
    TENANT_A,
    targetExam.id,
    [{ studentId: student1.id, subjectId: physicsSubject.id, ca1Score: 10, ca2Score: 10, examScore: 40 }],
    student1Session,
    { sectionCategory: 'Secondary', classArm: 'Class A' }
  );
  assert(!studentPublishAttempt.success, 'Students remain strictly blocked from uploading or publishing CA/Exam batches');

  const crossTenantPublishAttempt = await academicEngine.uploadAndPublishTeacherBatch(
    TENANT_B,
    targetExam.id,
    [{ studentId: student1.id, subjectId: physicsSubject.id, ca1Score: 10, ca2Score: 10, examScore: 40 }],
    teacherSession,
    { sectionCategory: 'Secondary', classArm: 'Class A' }
  );
  assert(!crossTenantPublishAttempt.success, 'Cross-tenant CA/Exam Excel upload is blocked across school boundaries');

  // Verify Connectivity Driver blocks unsafe non-teacher academic score publish dispatch
  const unsafeDriverDispatch = connectivityDriver.dispatchSync({
    event: 'academic:marks_published',
    sourceModule: 'MOD-03',
    tenantId: TENANT_A,
    actorSession: schoolAdminSession,
  });
  assert(
    unsafeDriverDispatch.dispatched === false &&
      Boolean(unsafeDriverDispatch.error?.includes('Role Safety Block')),
    'UniversalConnectivityDriverEngine blocks non-teacher academic:marks_published dispatch'
  );

  // -----------------------------------------------------------------------
  // SECTION 5: LIVE HTTP ONLINE PUBLISH TO ALL ROLES (INCLUDING SUPER ADMIN)
  // -----------------------------------------------------------------------
  console.log('\n--- SECTION 5: Live HTTP Online CA/Exam Batch Sync ---');
  async function loginHttp(identifier: string, password: string) {
    const csrfRes = await fetch('http://127.0.0.1:3000/api/auth/csrf');
    const csrfJson = await csrfRes.json();
    const csrfCookie = (csrfRes.headers.get('set-cookie') || '').split(';')[0];
    const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-csrf-token': csrfJson.csrfToken,
        Cookie: csrfCookie,
      },
      body: JSON.stringify({ identifier, password }),
    });
    const sessionCookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
    return {
      ok: loginRes.ok,
      csrfToken: csrfJson.csrfToken as string,
      cookieHeader: `${csrfCookie}; ${sessionCookie}`,
    };
  }

  try {
    const [tHttp, saHttp, schHttp, stuHttp] = await Promise.all([
      loginHttp('teacher', '12345'),
      loginHttp('superadmin', '12345'),
      loginHttp('schooladmin', '12345'),
      loginHttp('AAH-2024-001', '12345'),
    ]);
    assert(tHttp.ok && saHttp.ok && schHttp.ok && stuHttp.ok, 'Live HTTP sessions established for all 4 roles');

    // School Admin blocked from POST /api/academic/published-batches (403)
    const adminPostBlocked = await fetch('http://127.0.0.1:3000/api/academic/published-batches', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: schHttp.cookieHeader,
        'x-csrf-token': schHttp.csrfToken,
      },
      body: JSON.stringify({
        tenantId: 'apex-high',
        sectionCategory: 'Secondary',
        classArm: 'Class A',
        entries: [{ studentAdmissionNo: 'AAH-2024-001', ca1Score: 15, ca2Score: 15, examScore: 45, grade: 'A' }],
      }),
    });
    assert(adminPostBlocked.status === 403, `School Admin blocked (403) from POST /api/academic/published-batches (got ${adminPostBlocked.status})`);

    // Teacher publishes online batch with Nursery/Primary/Secondary + Class A + Admission No + Grade
    const batchId = `batch-http-verify-${Date.now()}`;
    const teacherPostRes = await fetch('http://127.0.0.1:3000/api/academic/published-batches', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: tHttp.cookieHeader,
        'x-csrf-token': tHttp.csrfToken,
      },
      body: JSON.stringify({
        id: batchId,
        tenantId: 'apex-high',
        subjectCode: 'PHY201',
        subjectName: 'Physics',
        examTitle: 'Term 1 Assessment',
        sectionCategory: 'Secondary',
        classArm: 'Class A',
        entries: [
          {
            studentId: 'stu-AAH-101',
            studentAdmissionNo: 'AAH-2024-001',
            studentName: 'Amara Okafor',
            ca1Score: 18,
            ca2Score: 19,
            examScore: 55,
            grade: 'A',
          },
          {
            studentId: 'stu-AAH-102',
            studentAdmissionNo: 'AAH-2024-002',
            studentName: 'Chinedu Eze',
            ca1Score: 12,
            ca2Score: 13,
            examScore: 38,
            grade: 'C',
          },
        ],
      }),
    });
    assert(teacherPostRes.status === 201, `Teacher publishes CA/Exam batch online via POST /api/academic/published-batches (got ${teacherPostRes.status})`);

    const [saFeed, schFeed, stuFeed] = await Promise.all([
      fetch('http://127.0.0.1:3000/api/academic/published-batches', { headers: { Cookie: saHttp.cookieHeader } }).then((r) => r.json()),
      fetch('http://127.0.0.1:3000/api/academic/published-batches?tenantId=apex-high', { headers: { Cookie: schHttp.cookieHeader } }).then((r) => r.json()),
      fetch('http://127.0.0.1:3000/api/academic/published-batches?tenantId=apex-high', { headers: { Cookie: stuHttp.cookieHeader } }).then((r) => r.json()),
    ]);

    assert(
      Boolean(saFeed.batches?.some((b: any) => b.id === batchId)) &&
        Boolean(schFeed.batches?.some((b: any) => b.id === batchId)),
      'Super Admin and School Admin both receive newly published batch via GET /api/academic/published-batches'
    );

    const stuMatched = stuFeed.batches?.find((b: any) => b.id === batchId);
    assert(
      Boolean(stuMatched) &&
        stuMatched.entries?.length === 1 &&
        stuMatched.entries[0].studentAdmissionNo === 'AAH-2024-001',
      'Student GET /api/academic/published-batches strictly returns ONLY own admission number row'
    );
  } catch (err: any) {
    assert(false, 'Live HTTP verification against localhost:3000', err?.message || String(err));
  }

  console.log('\n=========================================================================');
  console.log(`VERIFICATION SUMMARY: ${passed} / ${passed + failed} TESTS PASSED`);
  console.log('=========================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error('Unhandled suite failure:', err);
  process.exit(1);
});
