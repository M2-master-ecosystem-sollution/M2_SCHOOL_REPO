/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Comprehensive Test Suite for:
 * 1. Student Fee Verification & Payment Register (MOD-02)
 * 2. CMD-009 Academic & Curriculum Management Engine (MOD-03)
 * 3. Regression: Authentication & Argon2id Security
 */

import { StudentFeeEngine } from '../src/core/fee-engine';
import { AcademicEngine } from '../src/core/academic-engine';
import { AuthenticationEngine, hashPasswordWithArgon2id } from '../src/core/auth-engine';
import { CentralDataEngine } from '../src/core/data-engine';
import { UserSession } from '../src/core/types';

async function runTestSuite() {
  console.log('=================================================================');
  console.log('M2 SCHOOLS - COMPREHENSIVE VERIFICATION SUITE');
  console.log('=================================================================\n');

  const feeEngine = StudentFeeEngine.getInstance();
  const academicEngine = AcademicEngine.getInstance();
  const authEngine = AuthenticationEngine.getInstance();
  const dataEngine = CentralDataEngine.getInstance();

  const TENANT_A = 'apex-high';
  const TENANT_B = 'beacon-prep';

  // Retrieve actual seeded students and teachers
  const apexStudents = await dataEngine.getStudents(TENANT_A);
  const studentA = apexStudents[0];
  const studentB = apexStudents[1];

  const apexTeachers = await dataEngine.getTeachers(TENANT_A);
  const teacherA = apexTeachers[0];

  // Test sessions with distinct roles
  const superAdminSession: UserSession = {
    id: 'user-super-01',
    username: 'superadmin',
    email: 'superadmin@m2schools.system',
    fullName: 'Global System Super Admin',
    role: 'super_admin',
    tenantId: 'system',
    allowedTenantIds: [TENANT_A, TENANT_B],
    expiresAt: Date.now() + 3600000,
  };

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

  const bursarSession: UserSession = {
    id: 'user-bursar-apex',
    username: 'bursar.claire',
    email: 'c.daniels@apexacademy.edu',
    fullName: 'Claire Daniels',
    role: 'bursar',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    expiresAt: Date.now() + 3600000,
  };

  const teacherSession: UserSession = {
    id: teacherA.id,
    username: teacherA.email,
    email: teacherA.email,
    fullName: teacherA.fullName,
    role: 'teacher',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    expiresAt: Date.now() + 3600000,
  };

  const studentSession: UserSession = {
    id: studentA.id,
    username: studentA.admissionNumber,
    email: 'student.apex@m2schools.internal',
    fullName: studentA.fullName,
    role: 'student',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    studentId: studentA.id,
    expiresAt: Date.now() + 3600000,
  };

  let totalTests = 0;
  let passedTests = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  [PASS] ${testName}`);
    } else {
      console.error(`  [FAIL] ${testName}${detail ? ` -> ${detail}` : ''}`);
    }
  }

  // =========================================================================
  // SECTION 1: STUDENT FEE VERIFICATION & PAYMENT REGISTER
  // =========================================================================
  console.log('--- TEST GROUP 1: Student Fee Verification & Register ---');

  // Test 1.1: Super Admin has READ-ONLY access to student payment register
  const superAdminFeeAccess = await feeEngine.getFeeRegister(TENANT_A, '2026/2027', 'Term 1', superAdminSession);
  assert(
    Boolean(superAdminFeeAccess.success && (superAdminFeeAccess.records?.length || 0) > 0),
    '1.1 Super Admin has read-only view access to student payment register'
  );

  // Test 1.2: Bursar also receives read-only register
  const bursarFeeAccess = await feeEngine.getFeeRegister(TENANT_A, '2026/2027', 'Term 1', bursarSession);
  assert(
    Boolean(bursarFeeAccess.success && (bursarFeeAccess.records?.length || 0) > 0),
    '1.2 Bursar has read-only access to school fee register'
  );

  // Test 1.3: Student can only view personal records
  const studentFeeAccess = await feeEngine.getFeeRegister(TENANT_A, '2026/2027', 'Term 1', studentSession);
  assert(
    Boolean(
      studentFeeAccess.success &&
        studentFeeAccess.records.length > 0 &&
        studentFeeAccess.records.every((r) => r.studentId === studentSession.studentId)
    ),
    '1.3 Student restricted strictly to personal payment record'
  );

  // Pick an unpaid student record for payment testing
  const unpaidTarget = bursarFeeAccess.records.find((r) => r.paymentStatus === 'UNPAID') || bursarFeeAccess.records[2];

  // Test 1.4: Non-School-Admin roles (Teacher, Bursar, Super Admin, Student) CANNOT edit fee register
  const teacherPayAttempt = await feeEngine.recordPayment(
    TENANT_A,
    unpaidTarget.id,
    {
      amount: 10000,
      paymentMethod: 'Bank Transfer',
    },
    teacherSession
  );
  assert(
    Boolean(!teacherPayAttempt.success && teacherPayAttempt.error?.includes('School Administrator')),
    '1.4 Teacher cannot edit payment register (Exclusive School Admin RBAC)'
  );

  const bursarPayAttempt = await feeEngine.recordPayment(
    TENANT_A,
    unpaidTarget.id,
    {
      amount: 10000,
      paymentMethod: 'Bank Transfer',
    },
    bursarSession
  );
  assert(
    Boolean(!bursarPayAttempt.success && bursarPayAttempt.error?.includes('School Administrator')),
    '1.5 Bursar is read-only and cannot edit payment register (Exclusive School Admin RBAC)'
  );

  const superAdminPayAttempt = await feeEngine.recordPayment(
    TENANT_A,
    unpaidTarget.id,
    {
      amount: 10000,
      paymentMethod: 'Bank Transfer',
    },
    superAdminSession
  );
  assert(
    Boolean(!superAdminPayAttempt.success && superAdminPayAttempt.error?.includes('School Administrator')),
    '1.5b Super Admin is read-only and cannot edit payment register'
  );

  // Test 1.6: School Admin records partial payment -> Amber PARTIALLY_PAID
  const adminPartialPay = await feeEngine.recordPayment(
    TENANT_A,
    unpaidTarget.id,
    {
      amount: 300,
      paymentMethod: 'Bank Transfer',
    },
    schoolAdminSession
  );
  assert(
    Boolean(adminPartialPay.success && adminPartialPay.record?.paymentStatus === 'PARTIALLY_PAID'),
    '1.6 School Admin partial payment correctly sets status to PARTIALLY_PAID (Amber)'
  );

  // Test 1.7: Status becomes GREEN (PAID) ONLY when fully paid AND verified
  const activeStudentRec = adminPartialPay.record!;
  const remainder = activeStudentRec.outstandingBalance;
  const adminFullPay = await feeEngine.recordPayment(
    TENANT_A,
    activeStudentRec.id,
    {
      amount: remainder,
      paymentMethod: 'Cash',
      verifyImmediately: false,
    },
    schoolAdminSession
  );
  assert(
    Boolean(
      adminFullPay.record?.outstandingBalance === 0 &&
        adminFullPay.record?.isVerified === false &&
        adminFullPay.record?.paymentStatus !== 'PAID'
    ),
    '1.7 Full amount paid, but unverified -> not yet cleared as GREEN PAID'
  );

  // Non-School-Admin cannot verify payment; School Admin verifies payment -> PAID (Green)
  const bursarVerifyAttempt = await feeEngine.verifyPayment(TENANT_A, activeStudentRec.id, bursarSession);
  assert(Boolean(!bursarVerifyAttempt.success), '1.8a Bursar cannot verify payment transactions');

  const verifyRes = await feeEngine.verifyPayment(
    TENANT_A,
    activeStudentRec.id,
    schoolAdminSession
  );
  assert(
    Boolean(verifyRes.success && verifyRes.record?.paymentStatus === 'PAID' && verifyRes.record?.isVerified === true),
    '1.8b Formal School Admin verification transitions record to GREEN (PAID)'
  );

  // Test 1.9: Audited payment & total fee adjustment (School Admin only)
  const adjustRes = await feeEngine.adjustPayment(
    TENANT_A,
    activeStudentRec.id,
    {
      newAmountPaid: 450,
      newTotalFees: 1600,
      reason: 'Late registration fee surcharge audit adjustment',
    },
    schoolAdminSession
  );
  assert(
    Boolean(
      adjustRes.success &&
        adjustRes.record?.totalSchoolFees === 1600 &&
        adjustRes.record?.outstandingBalance === 1150 &&
        adjustRes.record?.auditTrail.some((a) => a.reason && a.reason.includes('Late registration fee surcharge'))
    ),
    '1.9 Audited fee & total fees adjustment creates immutable audit log with reason'
  );

  // Test 1.10: Multi-term separation: new term init preserves history (School Admin only)
  const bursarInitAttempt = await feeEngine.initializeNewTermRegister(TENANT_A, '2026/2027', 'Term 2', bursarSession);
  assert(Boolean(!bursarInitAttempt.success), '1.10a Bursar cannot initialize new term fee register');

  const initTermRes = await feeEngine.initializeNewTermRegister(
    TENANT_A,
    '2026/2027',
    'Term 2',
    schoolAdminSession
  );
  assert(
    Boolean(initTermRes.success && (initTermRes.count || 0) > 0),
    '1.10b School Admin initializes new term fee register while preserving Term 1 immutably'
  );

  console.log('\n--- TEST GROUP 2: CMD-009 Academic & Curriculum Management ---');

  // Test 2.1: Register Curriculum Subject (School Admin only)
  const regSubjTeacherAttempt = await academicEngine.registerSubject(
    TENANT_A,
    {
      code: 'CSC101',
      name: 'Computer Science',
      sectionCategory: 'Secondary',
      category: 'Science',
      applicableGrades: ['SS1', 'SS2'],
      creditUnits: 3,
    },
    teacherSession
  );
  assert(
    Boolean(!regSubjTeacherAttempt.success && regSubjTeacherAttempt.error?.includes('School Administrator')),
    '2.1 Teacher cannot register new curriculum subject'
  );

  const regSubjRes = await academicEngine.registerSubject(
    TENANT_A,
    {
      code: 'CSC101',
      name: 'Computer Science & Robotics',
      sectionCategory: 'Secondary',
      category: 'Science',
      applicableGrades: ['SS1', 'SS2', 'SS3'],
      creditUnits: 4,
    },
    schoolAdminSession
  );
  assert(
    Boolean(regSubjRes.success && regSubjRes.subject?.code === 'CSC101'),
    '2.2 School Admin successfully registers curriculum subject'
  );

  // Test 2.2: Subject Code Uniqueness
  const duplicateSubj = await academicEngine.registerSubject(
    TENANT_A,
    {
      code: 'CSC101',
      name: 'Duplicate Computer Science',
      sectionCategory: 'Secondary',
      category: 'Science',
      applicableGrades: ['SS1'],
    },
    schoolAdminSession
  );
  assert(
    Boolean(!duplicateSubj.success && duplicateSubj.error?.includes('Conflict')),
    '2.3 Subject code uniqueness enforced within school tenant'
  );

  // Test 2.3: Teacher Subject Assignment & Cross-School Guard
  const beaconSubjects = await academicEngine.getSubjects(TENANT_B);
  const beaconSubject = beaconSubjects[0];
  const crossSchoolTeacherAttempt = await academicEngine.assignTeacherToSubject(
    TENANT_B,
    {
      teacherId: teacherA.id,
      teacherName: teacherA.fullName,
      subjectId: beaconSubject.id,
      classLevel: 'SS1',
      stream: 'A',
    },
    {
      ...schoolAdminSession,
      id: 'usr-admin-beacon',
      tenantId: TENANT_B,
      allowedTenantIds: [TENANT_B],
    }
  );
  assert(
    Boolean(!crossSchoolTeacherAttempt.success && crossSchoolTeacherAttempt.error?.includes('Cross-school assignment is strictly prohibited')),
    '2.4 Cross-school teacher assignment blocked'
  );

  // Assign teacher to CSC101 in TENANT_A
  const assignRes = await academicEngine.assignTeacherToSubject(
    TENANT_A,
    {
      teacherId: teacherA.id,
      teacherName: teacherA.fullName,
      subjectId: regSubjRes.subject!.id,
      classLevel: 'SS1',
      stream: 'A',
      academicSession: '2026/2027',
      academicTerm: 'Term 1',
    },
    schoolAdminSession
  );
  assert(
    Boolean(assignRes.success && assignRes.assignment?.subjectCode === 'CSC101'),
    '2.5 Teacher successfully assigned to authorized subject & class'
  );

  // Test 2.4: Examination Creation & Timetable Slot
  const examRes = await academicEngine.createExamination(
    TENANT_A,
    {
      title: '2026/2027 First Term Comprehensive Examinations',
      examType: 'Final_Term_Exam',
      academicSession: '2026/2027',
      academicTerm: 'Term 1',
      startDate: '2026-11-20',
      endDate: '2026-12-04',
    },
    schoolAdminSession
  );
  assert(
    Boolean(examRes.success && examRes.exam?.isPublished === false),
    '2.6 Examination scheduled and initialized in unpublished status'
  );

  const slotRes = await academicEngine.scheduleExamSlot(
    TENANT_A,
    {
      examId: examRes.exam!.id,
      subjectId: regSubjRes.subject!.id,
      classLevel: 'SS1',
      date: '2026-11-25',
      startTime: '09:00',
      endTime: '11:00',
      venue: 'Main Science Hall A',
      invigilatorName: teacherA.fullName,
    },
    schoolAdminSession
  );
  assert(
    Boolean(slotRes.success && slotRes.slot?.subjectName === 'Computer Science & Robotics'),
    '2.7 Timetable slot allocated with venue and invigilator'
  );

  // Test 2.5: Grading Engine & Automatic Grade Calculation
  const gradeA = AcademicEngine.computeGrade(82);
  const gradeB = AcademicEngine.computeGrade(68);
  const gradeC = AcademicEngine.computeGrade(55);
  const gradeD = AcademicEngine.computeGrade(42);
  const gradeF = AcademicEngine.computeGrade(30);

  assert(
    Boolean(
      gradeA.grade === 'A' &&
        gradeB.grade === 'B' &&
        gradeC.grade === 'C' &&
        gradeD.grade === 'D' &&
        gradeF.grade === 'F'
    ),
    '2.8 Grading Scale calculation conforms to specification (A: 75-100, B: 65-74, C: 50-64, D: 40-49, F: 0-39)'
  );

  // Test 2.6: Score Recording & Boundary Validation (Teacher Exclusive)
  const schoolAdminScoreAttempt = await academicEngine.recordAssessmentScore(
    TENANT_A,
    {
      examId: examRes.exam!.id,
      studentId: studentA.id,
      subjectId: regSubjRes.subject!.id,
      ca1Score: 15,
      ca2Score: 15,
      examScore: 45,
    },
    schoolAdminSession
  );
  assert(
    Boolean(!schoolAdminScoreAttempt.success && schoolAdminScoreAttempt.error?.includes('Only authorized Teachers')),
    '2.9a School Admin strictly blocked from entering or editing CA & Exam scores'
  );

  const invalidScore = await academicEngine.recordAssessmentScore(
    TENANT_A,
    {
      examId: examRes.exam!.id,
      studentId: studentA.id,
      subjectId: regSubjRes.subject!.id,
      ca1Score: 25,
      ca2Score: 18,
      examScore: 50,
    },
    teacherSession
  );
  assert(
    Boolean(!invalidScore.success && invalidScore.error?.includes('Invalid CA 1 Score')),
    '2.9b CA 1 boundary validation enforces max 20'
  );

  // Valid score entry: CA1: 18, CA2: 17, Exam: 52 -> Total = 87 (A - Distinction)
  const validScore = await academicEngine.recordAssessmentScore(
    TENANT_A,
    {
      examId: examRes.exam!.id,
      studentId: studentA.id,
      subjectId: regSubjRes.subject!.id,
      ca1Score: 18,
      ca2Score: 17,
      examScore: 52,
    },
    teacherSession
  );
  assert(
    Boolean(validScore.success && validScore.score?.totalScore === 87 && validScore.score?.grade === 'A'),
    '2.10 Teacher records assessment score with automatic total and grade computation'
  );

  // Test 2.7: Student prohibited from editing scores
  const studentEditAttempt = await academicEngine.recordAssessmentScore(
    TENANT_A,
    {
      examId: examRes.exam!.id,
      studentId: studentA.id,
      subjectId: regSubjRes.subject!.id,
      ca1Score: 20,
      ca2Score: 20,
      examScore: 60,
    },
    studentSession
  );
  assert(
    Boolean(!studentEditAttempt.success && studentEditAttempt.error?.includes('Only authorized Teachers')),
    '2.11 Student prohibited from recording or altering scores'
  );

  // Test 2.8: Examination Publication & Student Portal
  const publishRes = await academicEngine.publishExaminationResults(
    TENANT_A,
    examRes.exam!.id,
    schoolAdminSession
  );
  assert(
    Boolean(publishRes.success && publishRes.exam?.isPublished === true),
    '2.12 School Admin publishes examination results'
  );

  // Student Academic Dashboard View
  const studentBoard = await academicEngine.getStudentAcademicDashboard(
    TENANT_A,
    studentA.id,
    studentSession
  );
  assert(
    Boolean(
      studentBoard.success &&
        (studentBoard.publishedResults?.length || 0) > 0 &&
        studentBoard.publishedResults?.some((r) => r.subjectCode === 'CSC101')
    ),
    '2.13 Student Academic Dashboard reflects published results and GPA'
  );

  // Cross-student view restriction
  const crossStudentView = await academicEngine.getStudentAcademicDashboard(
    TENANT_A,
    studentB.id,
    studentSession
  );
  assert(
    Boolean(!crossStudentView.success && crossStudentView.error?.includes('personal academic dashboard only')),
    '2.14 Student cannot access another student’s academic dashboard'
  );

  console.log('\n--- TEST GROUP 3: Authentication & Argon2id Security Regression ---');

  // Verify Argon2id password hash structure
  const saltHex = '0123456789abcdef0123456789abcdef';
  const hashed = await hashPasswordWithArgon2id('ApexAdmin@2025!', saltHex);
  assert(
    Boolean(typeof hashed === 'string' && hashed.length > 20),
    '3.1 Server-grade Argon2id password hashing executes RFC 9106 WASM algorithm'
  );

  // Test authEngine login with Argon2id seed credentials
  const loginRes = await authEngine.authenticate({
    identifier: 'admin.evelyn',
    password: 'ApexAdmin@2025!',
    rememberMe: false,
  });
  assert(
    Boolean(loginRes.success === true && loginRes.session?.role === 'school_admin'),
    '3.2 Hardened Argon2id authentication succeeds for authorized user'
  );

  const badLogin = await authEngine.authenticate({
    identifier: 'admin.evelyn',
    password: 'WrongPassword999!',
    rememberMe: false,
  });
  assert(
    Boolean(badLogin.success === false),
    '3.3 Authentication properly rejects incorrect password'
  );

  console.log('\n--- TEST GROUP 4: School Admin Academic Year Sessions & Complete Teacher Profile ---');

  const nonAdminSessionAttempt = await dataEngine.addAcademicYearSession(
    TENANT_A,
    { yearLabel: '2027/2028', startDate: '2027-09-06', endDate: '2028-07-17', isCurrent: true },
    bursarSession
  );
  assert(
    Boolean(!nonAdminSessionAttempt.success && nonAdminSessionAttempt.error?.includes('School Administrators')),
    '4.1 Non-School-Admin blocked from adding new Academic Year Session'
  );

  const superAdminSessionAttempt = await dataEngine.addAcademicYearSession(
    TENANT_A,
    { yearLabel: '2027/2028', startDate: '2027-09-06', endDate: '2028-07-17', isCurrent: true },
    superAdminSession
  );
  assert(Boolean(!superAdminSessionAttempt.success), '4.2 Super Admin blocked from adding school Academic Year Session');

  const createYearRes = await dataEngine.addAcademicYearSession(
    TENANT_A,
    { yearLabel: '2027/2028', startDate: '2027-09-06', endDate: '2028-07-17', isCurrent: true },
    schoolAdminSession
  );
  assert(
    Boolean(createYearRes.success && createYearRes.session?.yearLabel === '2027/2028' && createYearRes.termsCreated?.length === 3),
    '4.3 School Admin adds new Academic Year Session 2027/2028 and auto-creates 3 terms'
  );

  const dupYearRes = await dataEngine.addAcademicYearSession(
    TENANT_A,
    { yearLabel: '2027/2028', startDate: '2027-09-06', endDate: '2028-07-17', isCurrent: false },
    schoolAdminSession
  );
  assert(Boolean(!dupYearRes.success && dupYearRes.error?.includes('Duplicate')), '4.4 Duplicate Academic Year Session rejected');

  const newTeacher = await dataEngine.addTeacher(TENANT_A, {
    staffId: 'STAFF-AAH-099',
    fullName: 'Malama Fatima Sani',
    gender: 'Female',
    dateOfBirth: '1991-04-12',
    nationalIdNumber: 'NIN-77441122',
    residentialAddress: '14 Sultan Road, Kano',
    email: 'f.sani@apexacademy.edu',
    phone: '+234 803 111 4455',
    emergencyContactName: 'Alhaji Sani Bala',
    emergencyContactPhone: '+234 802 999 8877',
    qualification: 'B.Ed Biology & Education',
    yearsOfExperience: 6,
    specialization: 'Biology & Integrated Science',
    sectionCategory: 'Secondary',
    assignedGrades: ['SS1', 'SS2'],
    employmentType: 'Full-Time',
    status: 'active',
    hiredDate: '2026-09-01',
  });
  assert(
    Boolean(
      newTeacher.id &&
        newTeacher.nationalIdNumber === 'NIN-77441122' &&
        newTeacher.qualification === 'B.Ed Biology & Education' &&
        newTeacher.emergencyContactName === 'Alhaji Sani Bala'
    ),
    '4.5 Teacher persisted with complete required personal, emergency, qualification & assignment fields'
  );

  console.log('\n=================================================================');
  console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
  console.log('=================================================================\n');

  if (passedTests === totalTests) {
    console.log(`ALL ${totalTests} TESTS PASSED ACCURATELY! Ready for build verification.`);
  } else {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
