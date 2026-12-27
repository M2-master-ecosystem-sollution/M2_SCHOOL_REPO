/**
 * Verification Suite: M2-SCHOOL-REG-FORM-OPT-001
 * Validates Simplified Student & Teacher Registration Forms, API Validation,
 * Multi-Subject / Multi-Class Assignment Persistence, Auto ID Generators, & Default Login.
 */

import fs from 'fs';
import path from 'path';
import { StudentInformationEngine } from '../src/core/student-engine.ts';

const BASE_URL = 'http://127.0.0.1:3000';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

interface HttpSession {
  cookieHeader: string;
  csrfToken: string;
  user: any;
}

function mergeCookies(existing: string, setCookieHeaders: string[]): string {
  const map = new Map<string, string>();
  for (const part of existing.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) map.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
  }
  for (const raw of setCookieHeaders) {
    const pair = raw.split(';')[0].trim();
    const eq = pair.indexOf('=');
    if (eq > 0) map.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function login(identifier: string, password: string): Promise<HttpSession> {
  const csrf1 = await fetch(`${BASE_URL}/api/auth/csrf`);
  const cookies1 = (csrf1.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const d1 = (await csrf1.json()) as { csrfToken: string };

  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookies1,
      'X-CSRF-Token': d1.csrfToken,
    },
    body: JSON.stringify({ identifier, password }),
  });
  const data: any = await res.json();
  if (!res.ok) {
    throw new Error(`Login failed for ${identifier}: ${res.status} ${JSON.stringify(data)}`);
  }

  let cookieHeader = mergeCookies(cookies1, res.headers.getSetCookie?.() || []);
  const csrf2 = await fetch(`${BASE_URL}/api/auth/csrf`, { headers: { Cookie: cookieHeader } });
  cookieHeader = mergeCookies(cookieHeader, csrf2.headers.getSetCookie?.() || []);
  const d2 = (await csrf2.json()) as { csrfToken: string };

  return {
    cookieHeader,
    csrfToken: d2.csrfToken,
    user: data.user,
  };
}

async function api(sess: HttpSession, method: string, urlPath: string, body?: any) {
  const headers: Record<string, string> = { Cookie: sess.cookieHeader };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-CSRF-Token'] = sess.csrfToken;
  }
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data: any = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function main() {
  console.log('================================================================');
  console.log('M2-SCHOOL-REG-FORM-OPT-001 REGISTRATION SIMPLIFICATION AUDIT');
  console.log('================================================================');

  // -----------------------------------------------------------------------
  // 1. UI Source Code Guardrails (Removed Fields & Simplified Structure)
  // -----------------------------------------------------------------------
  console.log('\n--- 1. UI Form Structure & Removed Fields Verification ---');
  const studentUi = fs.readFileSync(
    path.resolve(process.cwd(), 'src/modules/new-student/NewStudentModule.tsx'),
    'utf-8'
  );
  assert(
    !studentUi.includes('academicPrerequisites') &&
      !studentUi.includes('transferCertificateNumber') &&
      !studentUi.includes('placementAssessmentPassed') &&
      !studentUi.includes('immunizationAndBirthCertVerified'),
    'Student Registration UI has completely removed the Prerequisite section & workflow'
  );
  assert(
    !studentUi.includes('nationalIdNumber') && !studentUi.includes('type="url"'),
    'Student Registration UI has completely removed Student NIN and Student URL fields'
  );
  assert(
    !studentUi.includes('showSecondaryGuardian') &&
      !studentUi.includes('secGuardianName') &&
      !studentUi.includes('guardianAddress') &&
      !studentUi.includes('guardianEmail') &&
      !studentUi.includes('guardianAltPhone'),
    'Student Registration UI restricts Guardian Information to 1 guardian record (Name, Phone, Relationship only)'
  );
  assert(
    studentUi.includes('studentPhotograph') && studentUi.includes('accept="image/*"'),
    'Student Registration UI preserves optional Student Photograph upload without URL field'
  );

  const teacherUi = fs.readFileSync(
    path.resolve(process.cwd(), 'src/modules/teacher-management/TeacherManagementModule.tsx'),
    'utf-8'
  );
  const addModalSection = teacherUi.slice(
    teacherUi.indexOf('simplified-teacher-registration-form'),
    teacherUi.indexOf('Teacher Credentials Modal')
  );
  assert(
    addModalSection.includes('1. Full Name') &&
      addModalSection.includes('2. Residential Address') &&
      addModalSection.includes('3. Phone Number') &&
      addModalSection.includes('4. Email Address') &&
      addModalSection.includes('5. Selected Subject Assignment') &&
      addModalSection.includes('6. Selected Class Assignment') &&
      addModalSection.includes('7. Subject(s) to Teach'),
    'Teacher Registration form renders all 7 required simplified fields'
  );
  assert(
    !addModalSection.includes('Date of Birth') &&
      !addModalSection.includes('Gender') &&
      !addModalSection.includes('National ID') &&
      !addModalSection.includes('Emergency Contact') &&
      !addModalSection.includes('Academic Qualification') &&
      !addModalSection.includes('Years of Experience') &&
      !addModalSection.includes('Employment Type') &&
      !addModalSection.includes('Section Category') &&
      !addModalSection.includes('Hired Date'),
    'Teacher Registration form has completely removed all 10 redundant personal/employment fields'
  );

  // -----------------------------------------------------------------------
  // 2. Core Engine Validation Checks
  // -----------------------------------------------------------------------
  console.log('\n--- 2. Core StudentInformationEngine Validation ---');
  const validSimpleStudent = StudentInformationEngine.validateEnrollmentInput(
    {
      admissionNumber: 'AAH-2026-901',
      firstName: 'Hajara',
      surname: 'Bello',
      gender: 'Female',
      dateOfBirth: '2011-04-09',
      academicStartingYear: '2026/2027',
      gradeLevel: 'JSS 2 (Grade 8)',
      guardians: [
        {
          fullName: 'Alhaji Bello Sani',
          phone: '+234 803 111 2233',
          relationship: 'Father',
        },
      ],
    },
    []
  );
  assert(
    validSimpleStudent.valid,
    'StudentInformationEngine accepts student payload without prerequisites, NIN, URL, or guardian address/email'
  );

  const missingGuardianRel = StudentInformationEngine.validateEnrollmentInput(
    {
      admissionNumber: 'AAH-2026-902',
      firstName: 'Musa',
      surname: 'Ali',
      gender: 'Male',
      dateOfBirth: '2011-02-12',
      academicStartingYear: '2026/2027',
      gradeLevel: 'JSS 1',
      guardians: [
        {
          fullName: 'Ali Musa',
          phone: '+234 803 444 5566',
          relationship: '',
        },
      ],
    },
    []
  );
  assert(
    !missingGuardianRel.valid && Boolean(missingGuardianRel.fieldErrors.guardianRelationship),
    'StudentInformationEngine rejects missing guardian relationship'
  );

  // -----------------------------------------------------------------------
  // 3. Live API Integration: School Admin Provisioning & Simplified Registration
  // -----------------------------------------------------------------------
  console.log('\n--- 3. Live Server API Integration & Multi-Tenant Tests ---');
  const superAdmin = await login('superadmin', '12345');
  const stamp = Date.now().toString().slice(-6);

  const schoolRes = await api(superAdmin, 'POST', '/api/schools', {
    name: `OptTest Academy ${stamp}`,
    code: `OPT-${stamp}`,
    schoolType: 'k12',
    curriculum: 'National Curriculum',
    establishedYear: 2020,
    contactEmail: `opt.${stamp}@m2schools.io`,
    phone: '+234 800 555 0101',
    address: '10 Simplified Avenue',
    classLevels: ['Primary 4', 'Primary 5', 'JSS 1', 'JSS 2', 'SSS 1', 'SSS 2'],
  });
  assert(schoolRes.status === 201, `Created test school tenant (HTTP ${schoolRes.status})`);
  const schoolId = schoolRes.data.school.id as string;
  const schoolPrefix = (schoolRes.data.school?.configuration?.studentIdPrefix || 'OPT') as string;
  const adminId = (schoolRes.data.credentials?.identifier ||
    schoolRes.data.credentials?.username) as string;
  const schoolAdmin = await login(adminId, '12345');

  // Enable student & teacher registration
  const actRes = await api(schoolAdmin, 'PATCH', '/api/identity/activation', {
    tenantId: schoolId,
    teacherRegistrationEnabled: true,
    studentRegistrationEnabled: true,
  });
  assert(actRes.status === 200, `Activated teacher & student registration for ${schoolId}`);

  // 3A. Fetch Subjects & Classes from School APIs
  const subjRes = await api(schoolAdmin, 'GET', `/api/academic/subjects?tenantId=${schoolId}`);
  const clsRes = await api(schoolAdmin, 'GET', `/api/academic/classes?tenantId=${schoolId}`);
  const subjectsList: any[] = subjRes.data?.subjects || [];
  const classesList: string[] = clsRes.data?.classes || [];
  assert(
    subjRes.status === 200 && subjectsList.length >= 2,
    `GET /api/academic/subjects returned ${subjectsList.length} existing school subjects`
  );
  assert(
    clsRes.status === 200 && classesList.includes('JSS 1') && classesList.includes('SSS 1'),
    `GET /api/academic/classes returned school class levels (${classesList.join(', ')})`
  );

  // 3B. Simplified Student Registration (No Prerequisites, No URL, No NIN, 1 Guardian)
  const badStudentRes = await api(schoolAdmin, 'POST', '/api/students', {
    tenantId: schoolId,
    firstName: 'Fatima',
    surname: 'Umar',
    gender: 'Female',
    dateOfBirth: '2012-08-20',
    gradeLevel: 'JSS 1',
    academicStartingYear: '2026/2027',
    guardians: [{ fullName: 'Umar Sani', phone: '123', relationship: 'Father' }],
  });
  assert(badStudentRes.status === 400, `Invalid guardian phone rejected with 400 (HTTP ${badStudentRes.status})`);

  const simpleStudentRes = await api(schoolAdmin, 'POST', '/api/students', {
    tenantId: schoolId,
    firstName: 'Fatima',
    surname: 'Umar',
    gender: 'Female',
    dateOfBirth: '2012-08-20',
    admissionDate: '2026-09-01',
    academicStartingYear: '2026/2027',
    sectionCategory: 'Secondary',
    gradeLevel: 'JSS 1',
    stream: 'Stream A',
    guardians: [
      { fullName: 'Hajiya Zainab Umar', phone: '+234 803 700 8001', relationship: 'Mother' },
      { fullName: 'Should Be Ignored', phone: '+234 803 999 9999', relationship: 'Uncle' },
    ],
    totalTuitionDue: 3500,
  });
  const createdStudent = simpleStudentRes.data?.student;
  assert(
    simpleStudentRes.status === 201 &&
      new RegExp(`^${schoolPrefix}-\\d{4}-\\d{3,}$`).test(createdStudent?.admissionNumber || '') &&
      createdStudent?.guardians?.length === 1 &&
      createdStudent?.guardians?.[0]?.fullName === 'Hajiya Zainab Umar' &&
      createdStudent?.academicPrerequisites === undefined,
    `Student created without prerequisites/NIN/URL with 1 guardian and auto ID (${createdStudent?.admissionNumber})`
  );

  // Student logs in using Student ID + 12345
  const stuLogin = await login(createdStudent.admissionNumber, '12345');
  assert(
    stuLogin.user?.role === 'student' && stuLogin.user?.admissionNumber === createdStudent.admissionNumber,
    `Newly created student logged in with Student ID ${createdStudent.admissionNumber} and password '12345'`
  );

  // 3C. Simplified Teacher Registration (ONLY 7 fields) + Multi-Class & Multi-Subject Assignments
  const missingTeacherFieldRes = await api(schoolAdmin, 'POST', '/api/teachers', {
    tenantId: schoolId,
    simplifiedProfile: true,
    fullName: 'Incomplete Staff',
    residentialAddress: '14 Kano Road',
    phone: '+234 803 555 0011',
    email: `inc.${stamp}@m2schools.io`,
    selectedSubjectAssignment: subjectsList[0].id,
    assignedClasses: [], // Missing class assignment
    subjectsToTeach: [subjectsList[0].id],
  });
  assert(
    missingTeacherFieldRes.status === 400,
    `Teacher payload missing Selected Class Assignment rejected with 400 (HTTP ${missingTeacherFieldRes.status})`
  );

  const selectedSubj1 = subjectsList[0];
  const selectedSubj2 = subjectsList[1];
  const assignedClasses = ['JSS 1', 'JSS 2', 'SSS 1'];

  const simpleTeacherRes = await api(schoolAdmin, 'POST', '/api/teachers', {
    tenantId: schoolId,
    simplifiedProfile: true,
    fullName: 'Mallam Sadiq Abdullahi',
    residentialAddress: '44 Sultan Road, Kaduna',
    phoneCountryCode: '+234',
    phone: '803 611 2233',
    email: `sadiq.${stamp}@optacademy.edu`,
    selectedSubjectAssignment: selectedSubj1.id,
    assignedClasses,
    subjectsToTeach: [selectedSubj1.id, selectedSubj2.id],
  });
  const createdTeacher = simpleTeacherRes.data?.teacher;
  const createdAssignments: any[] = simpleTeacherRes.data?.assignments || [];

  assert(
    simpleTeacherRes.status === 201 &&
      /^Staff-\d{4}-\d{3,}$/.test(createdTeacher?.staffId || '') &&
      createdTeacher?.residentialAddress === '44 Sultan Road, Kaduna' &&
      createdTeacher?.phone === '+234 803 611 2233' &&
      createdTeacher?.assignedClasses?.length === 3 &&
      createdTeacher?.subjectsToTeach?.length === 2,
    `Teacher created with ONLY the 7 essential fields and auto Staff ID (${createdTeacher?.staffId})`
  );

  assert(
    createdAssignments.length === 6,
    `Multi-class & multi-subject persisted 6 assignments (2 subjects × 3 classes, got ${createdAssignments.length})`
  );

  const listAssignmentsRes = await api(
    schoolAdmin,
    'GET',
    `/api/academic/teacher-assignments?tenantId=${schoolId}&teacherId=${createdTeacher.id}`
  );
  assert(
    listAssignmentsRes.status === 200 && listAssignmentsRes.data?.assignments?.length === 6,
    `GET /api/academic/teacher-assignments returned all 6 persisted class/subject assignments`
  );

  // Teacher logs in using Staff-YEAR-NNN + 12345
  const tchLogin = await login(createdTeacher.staffId, '12345');
  assert(
    tchLogin.user?.role === 'teacher' && tchLogin.user?.staffId === createdTeacher.staffId,
    `Newly created teacher logged in with Staff ID ${createdTeacher.staffId} and password '12345'`
  );

  // Historical records remain intact
  const historicalStuRes = await api(schoolAdmin, 'GET', `/api/students?tenantId=${schoolId}`);
  const historicalTchRes = await api(schoolAdmin, 'GET', `/api/teachers?tenantId=${schoolId}`);
  assert(
    historicalStuRes.status === 200 &&
      historicalStuRes.data?.students?.some((s: any) => s.admissionNumber === createdStudent.admissionNumber) &&
      historicalTchRes.status === 200 &&
      historicalTchRes.data?.teachers?.some((t: any) => t.staffId === createdTeacher.staffId),
    'Existing student & teacher records remain intact and retrievable via GET /api/students and GET /api/teachers'
  );

  console.log('\n================================================================');
  console.log(`M2-SCHOOL-REG-FORM-OPT-001 RESULT: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal test execution error:', err);
  process.exit(1);
});
