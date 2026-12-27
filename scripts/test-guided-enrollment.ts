/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Guided Student Enrollment Verification Suite
 * Validates personal details, guardian contacts, academic prerequisites,
 * client engine admission flow, and server HTTP POST /api/students enforcement.
 */

import {
  AdmitStudentPayload,
  SECTION_PREREQUISITE_SUBJECTS,
  StudentInformationEngine,
} from '../src/core/student-engine';
import { UserSession } from '../src/core/types';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

const registrarSession: UserSession = {
  id: 'usr-test-registrar',
  username: 'registrar',
  email: 'registrar@apexacademy.edu',
  fullName: 'David Keller',
  role: 'registrar',
  tenantId: 'apex-high',
  allowedTenantIds: ['apex-high'],
};

const teacherSession: UserSession = {
  id: 'usr-test-teacher',
  username: 'teacher',
  email: 'teacher@apexacademy.edu',
  fullName: 'Dr. Sarah Al-Hassan',
  role: 'teacher',
  tenantId: 'apex-high',
  allowedTenantIds: ['apex-high'],
};

function makeValidSecondaryPayload(admissionNumber: string): AdmitStudentPayload {
  return {
    admissionNumber,
    firstName: 'Zainab',
    surname: 'Bello',
    gender: 'Female' as const,
    dateOfBirth: '2010-05-14',
    admissionDate: '2026-09-01',
    academicStartingYear: '2026/2027',
    sectionCategory: 'Secondary' as const,
    gradeLevel: 'SSS 1 (Grade 10)',
    stream: 'Science A',
    guardians: [
      {
        fullName: 'Alhaji Musa Bello',
        relationship: 'Father',
        phone: '+234 803 555 0199',
        alternativePhone: '+234 802 555 0100',
        email: 'musa.bello@example.org',
        address: '14 Ahmadu Bello Way, Kano',
        isEmergencyContact: true,
      },
    ],
    academicPrerequisites: {
      isFirstTimeEntrant: false,
      previousSchoolName: 'Crescent Junior Academy',
      lastCompletedClass: 'JSS 3 (Grade 9)',
      transferCertificateNumber: 'TC-KANO-2026-771',
      previousReportAverage: 84.5,
      placementAssessmentPassed: true,
      immunizationAndBirthCertVerified: true,
      prerequisiteSubjectClearance: [...SECTION_PREREQUISITE_SUBJECTS.Secondary],
      specialAcademicNotes: 'Strong STEM placement',
    },
    requireGuidedValidation: true,
    totalTuitionDue: 3500,
  };
}

async function runEngineTests() {
  console.log('\n[1/2] Testing StudentInformationEngine Guided Enrollment Validation...');
  const engine = StudentInformationEngine.getInstance();

  // 1. Personal details validation failures
  const badPersonal = makeValidSecondaryPayload('BAD');
  badPersonal.firstName = '';
  badPersonal.surname = 'A';
  badPersonal.dateOfBirth = '2099-01-01';
  badPersonal.academicStartingYear = '2026';

  const resPersonal = StudentInformationEngine.validateEnrollmentInput(badPersonal, []);
  assert(!resPersonal.valid, 'Rejects invalid personal details');
  assert(Boolean(resPersonal.fieldErrors.admissionNumber), 'Flags short/invalid admissionNumber');
  assert(Boolean(resPersonal.fieldErrors.firstName), 'Flags empty firstName');
  assert(Boolean(resPersonal.fieldErrors.surname), 'Flags short surname');
  assert(Boolean(resPersonal.fieldErrors.dateOfBirth), 'Flags future dateOfBirth');
  assert(Boolean(resPersonal.fieldErrors.academicStartingYear), 'Flags invalid academicStartingYear format');

  // 2. Guardian contact validation failures
  const badGuardian = makeValidSecondaryPayload('APEX-SEC-2026-901');
  badGuardian.guardians = [
    {
      fullName: 'X',
      relationship: '',
      phone: '123',
      alternativePhone: '45',
      email: 'not-an-email',
      address: 'No',
      isEmergencyContact: false,
    },
  ];
  const resGuardian = StudentInformationEngine.validateEnrollmentInput(badGuardian, []);
  assert(!resGuardian.valid, 'Rejects incomplete/invalid guardian contacts');
  assert(Boolean(resGuardian.fieldErrors.guardianName), 'Flags short guardian name');
  assert(Boolean(resGuardian.fieldErrors.guardianRelationship), 'Flags missing relationship');
  assert(Boolean(resGuardian.fieldErrors.guardianPhone), 'Flags short guardian phone (<7 digits)');
  assert(Boolean(resGuardian.fieldErrors.guardianEmail), 'Flags malformed guardian email');
  assert(Boolean(resGuardian.fieldErrors.guardianAddress), 'Flags missing/short residential address');
  assert(Boolean(resGuardian.fieldErrors.isEmergencyContact), 'Flags missing emergency contact designation');

  // 3. Academic prerequisites validation failures
  const badPrereq = makeValidSecondaryPayload('APEX-SEC-2026-902');
  badPrereq.academicPrerequisites = {
    isFirstTimeEntrant: true, // Ignored for Secondary!
    previousSchoolName: '',
    lastCompletedClass: '',
    transferCertificateNumber: '',
    previousReportAverage: 140,
    placementAssessmentPassed: false,
    immunizationAndBirthCertVerified: false,
    prerequisiteSubjectClearance: ['English Language'],
  };
  const resPrereq = StudentInformationEngine.validateEnrollmentInput(badPrereq, []);
  assert(!resPrereq.valid, 'Rejects missing academic prerequisites in Secondary');
  assert(Boolean(resPrereq.fieldErrors.previousSchoolName), 'Requires previousSchoolName for Secondary transfer');
  assert(Boolean(resPrereq.fieldErrors.transferCertificateNumber), 'Requires transferCertificateNumber for Secondary');
  assert(Boolean(resPrereq.fieldErrors.previousReportAverage), 'Rejects >100 previousReportAverage');
  assert(Boolean(resPrereq.fieldErrors.prerequisiteSubjectClearance), 'Requires all section prerequisite subjects');
  assert(Boolean(resPrereq.fieldErrors.placementAssessmentPassed), 'Requires placementAssessmentPassed');
  assert(Boolean(resPrereq.fieldErrors.immunizationAndBirthCertVerified), 'Requires immunizationAndBirthCertVerified');

  // 4. Valid Nursery first-time entrant
  const nurseryAdm = `APEX-NUR-2026-${Math.floor(100 + Math.random() * 899)}`;
  const validNursery = {
    admissionNumber: nurseryAdm,
    firstName: 'Kemi',
    surname: 'Adeyemi',
    gender: 'Female' as const,
    dateOfBirth: '2022-03-10',
    admissionDate: '2026-09-01',
    academicStartingYear: '2026/2027',
    sectionCategory: 'Nursery' as const,
    gradeLevel: 'Nursery 1',
    stream: 'Sunshine A',
    guardians: [
      {
        fullName: 'Mrs. Folake Adeyemi',
        relationship: 'Mother',
        phone: '+234 809 333 4411',
        email: 'folake@example.org',
        address: '8 Victoria Island Close, Lagos',
        isEmergencyContact: true,
      },
    ],
    academicPrerequisites: {
      isFirstTimeEntrant: true,
      previousSchoolName: '',
      lastCompletedClass: 'Home Early Readiness',
      placementAssessmentPassed: true,
      immunizationAndBirthCertVerified: true,
      prerequisiteSubjectClearance: [...SECTION_PREREQUISITE_SUBJECTS.Nursery],
    },
    requireGuidedValidation: true,
    totalTuitionDue: 1800,
  };

  const nurseryRes = await engine.admitStudent('apex-high', validNursery, registrarSession);
  assert(nurseryRes.success && Boolean(nurseryRes.student), 'Admits valid Nursery first-time entrant with prerequisites');
  assert(
    Boolean(nurseryRes.student?.academicPrerequisites?.verifiedAt),
    'Records verifiedAt timestamp on saved academicPrerequisites'
  );
  assert(Boolean(nurseryRes.credentials?.initialPassword), 'Issues student portal credentials upon guided enrollment');

  // 5. Valid Secondary admission + duplicate check + RBAC check
  const secAdm = `APEX-SEC-2026-${Math.floor(100 + Math.random() * 899)}`;
  const secRes = await engine.admitStudent('apex-high', makeValidSecondaryPayload(secAdm), registrarSession);
  assert(secRes.success && Boolean(secRes.student), 'Admits valid Secondary transfer student');

  const dupRes = await engine.admitStudent('apex-high', makeValidSecondaryPayload(secAdm), registrarSession);
  assert(!dupRes.success && Boolean(dupRes.fieldErrors?.admissionNumber), 'Blocks duplicate admissionNumber');

  const teacherAttempt = await engine.admitStudent(
    'apex-high',
    makeValidSecondaryPayload(`APEX-SEC-2026-${Math.floor(100 + Math.random() * 899)}`),
    teacherSession
  );
  assert(!teacherAttempt.success, 'Rejects teacher attempt to admit student');
}

async function loginAndGetCookies(username: string, password: string): Promise<{ cookieHeader: string; csrfToken: string }> {
  const initRes = await fetch('http://127.0.0.1:3000/api/auth/session');
  const setCookiesInit = initRes.headers.getSetCookie?.() || [];
  let csrfToken = '';
  for (const c of setCookiesInit) {
    const m = c.match(/m2_csrf=([^;]+)/);
    if (m) csrfToken = m[1];
  }

  const loginRes = await fetch('http://127.0.0.1:3000/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(csrfToken ? { Cookie: `m2_csrf=${csrfToken}`, 'X-CSRF-Token': csrfToken } : {}),
    },
    body: JSON.stringify({ identifier: username, password }),
  });

  if (!loginRes.ok) {
    throw new Error(`HTTP login failed for ${username}: ${loginRes.status}`);
  }

  const setCookies = loginRes.headers.getSetCookie?.() || [];
  let sessionCookie = '';
  for (const c of setCookies) {
    const ms = c.match(/m2_session=([^;]+)/);
    if (ms) sessionCookie = ms[1];
    const mc = c.match(/m2_csrf=([^;]+)/);
    if (mc) csrfToken = mc[1];
  }

  return {
    cookieHeader: `m2_session=${sessionCookie}; m2_csrf=${csrfToken}`,
    csrfToken,
  };
}

async function runHttpTests() {
  console.log('\n[2/2] Testing Live HTTP POST /api/students Validation & Persistence...');
  try {
    const health = await fetch('http://127.0.0.1:3000/api/health');
    if (!health.ok) throw new Error('Server health check failed');
  } catch {
    console.error('  ❌ FAIL: Dev server is not reachable on http://127.0.0.1:3000');
    failed++;
    return;
  }

  const adminAuth = await loginAndGetCookies('schooladmin', '12345');

  // 1. Missing required fields -> 400 with fieldErrors
  const invalidHttpRes = await fetch('http://127.0.0.1:3000/api/students', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminAuth.cookieHeader,
      'X-CSRF-Token': adminAuth.csrfToken,
    },
    body: JSON.stringify({
      admissionNumber: 'X',
      firstName: '',
      surname: 'Tester',
      gender: 'Female',
      dateOfBirth: '2012-01-01',
      gradeLevel: 'JSS 1 (Grade 7)',
      stream: 'A',
    }),
  });
  const invalidJson = (await invalidHttpRes.json()) as any;
  assert(invalidHttpRes.status === 400, `POST /api/students rejects incomplete payload with 400 (got ${invalidHttpRes.status})`);
  assert(
    Boolean(invalidJson.fieldErrors?.academicPrerequisites || invalidJson.fieldErrors?.firstName),
    'Returns structured fieldErrors from server validation'
  );

  // 2. Valid complete enrollment -> 201
  const httpAdm = `AAH-SEC-2026-${Math.floor(100 + Math.random() * 899)}`;
  const validPayload = makeValidSecondaryPayload(httpAdm);
  const createRes = await fetch('http://127.0.0.1:3000/api/students', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminAuth.cookieHeader,
      'X-CSRF-Token': adminAuth.csrfToken,
    },
    body: JSON.stringify(validPayload),
  });
  const createJson = (await createRes.json()) as any;
  assert(createRes.status === 201 && createJson.success, `POST /api/students admits valid guided payload with 201 (got ${createRes.status})`);
  assert(
    Boolean(createJson.student?.academicPrerequisites?.verifiedAt),
    'Server persists academicPrerequisites.verifiedAt on admitted student'
  );

  // 3. Duplicate admission number rejected with 400
  const dupHttpRes = await fetch('http://127.0.0.1:3000/api/students', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminAuth.cookieHeader,
      'X-CSRF-Token': adminAuth.csrfToken,
    },
    body: JSON.stringify(validPayload),
  });
  assert(dupHttpRes.status === 400, `POST /api/students blocks duplicate admissionNumber with 400 (got ${dupHttpRes.status})`);

  // 4. GET /api/students returns newly created student
  const listRes = await fetch('http://127.0.0.1:3000/api/students', {
    headers: { Cookie: adminAuth.cookieHeader },
  });
  const listJson = (await listRes.json()) as any;
  assert(
    listRes.status === 200 &&
      Array.isArray(listJson.students) &&
      listJson.students.some((s: any) => s.admissionNumber === httpAdm),
    'GET /api/students lists newly enrolled student'
  );

  // 5. Teacher role forbidden from POST /api/students -> 403
  const teacherAuth = await loginAndGetCookies('STAFF-AAH-01', '12345');
  const teacherHttpRes = await fetch('http://127.0.0.1:3000/api/students', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: teacherAuth.cookieHeader,
      'X-CSRF-Token': teacherAuth.csrfToken,
    },
    body: JSON.stringify(makeValidSecondaryPayload(`AAH-SEC-2026-${Math.floor(100 + Math.random() * 899)}`)),
  });
  assert(teacherHttpRes.status === 403, `Teacher blocked from POST /api/students with 403 (got ${teacherHttpRes.status})`);
}

async function main() {
  await runEngineTests();
  await runHttpTests();

  console.log(`\nGuided Enrollment Verification Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Unhandled error in guided enrollment test:', err);
  process.exit(1);
});
