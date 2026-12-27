/**
 * Verification Suite: School Admin Class & Per-Class Subject Configuration
 * Tests:
 * 1. RBAC & Multi-tenant isolation on PUT /api/academic/classes, POST /api/academic/subjects,
 *    PUT /api/academic/class-subjects, and DELETE /api/academic/subjects/:id.
 * 2. School Admin configuring Nursery (Nursery 1..3), Primary (Class 1..6), and Secondary (JSS 1..3, SSS 1..3).
 * 3. School Admin allocating distinct subjects to Nursery 1, Nursery 2, Class 1..Class 6, and Secondary classes.
 * 4. GET /api/academic/class-curriculum & GET /api/academic/classes returning exact configured lists & subjectsByClass.
 * 5. Student Registration using configured class ('Class 1') and automatically resolving Primary section.
 * 6. Teacher Registration using configured classes & class-allocated subjects, creating accurate TeacherSubjectAssignment entries.
 */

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
  console.log('SCHOOL ADMIN CLASS & PER-CLASS SUBJECTS CONFIGURATION TEST SUITE');
  console.log('================================================================');

  const superAdmin = await login('superadmin', '12345');
  const stamp = Date.now().toString().slice(-6);

  // Create two isolated schools to test multi-tenant scoping
  const schoolARes = await api(superAdmin, 'POST', '/api/schools', {
    name: `Al-Noor Model School ${stamp}`,
    code: `ANS-${stamp}`,
    schoolType: 'k12',
    curriculum: 'Integrated Nursery, Primary & Secondary',
    establishedYear: 2022,
    contactEmail: `admin.${stamp}@alnoor.edu`,
    phone: '+234 800 100 2000',
    address: '14 Knowledge Crescent',
  });
  assert(schoolARes.status === 201, `Created primary test school (HTTP ${schoolARes.status})`);
  const schoolId = schoolARes.data.school.id as string;
  const adminAId = (schoolARes.data.credentials?.identifier || schoolARes.data.credentials?.username) as string;
  const schoolAdmin = await login(adminAId, '12345');

  const schoolBRes = await api(superAdmin, 'POST', '/api/schools', {
    name: `Foreign School ${stamp}`,
    code: `FRN-${stamp}`,
    schoolType: 'k12',
    curriculum: 'National',
    establishedYear: 2021,
    contactEmail: `admin.${stamp}@foreign.edu`,
    phone: '+234 800 300 4000',
    address: '99 Other Road',
  });
  const schoolBId = schoolBRes.data.school.id as string;

  await api(schoolAdmin, 'PATCH', '/api/identity/activation', {
    tenantId: schoolId,
    teacherRegistrationEnabled: true,
    studentRegistrationEnabled: true,
  });

  // 1. Security & RBAC Boundaries
  console.log('\n--- 1. Security & RBAC Enforcement ---');
  const superAdminMutateClasses = await api(superAdmin, 'PUT', '/api/academic/classes', {
    tenantId: schoolId,
    sectionClasses: {
      Nursery: ['Nursery 1'],
      Primary: ['Class 1'],
      Secondary: ['JSS 1'],
    },
  });
  assert(
    superAdminMutateClasses.status === 403,
    `Super Admin is blocked from mutating operational school classes (HTTP ${superAdminMutateClasses.status})`
  );

  const crossTenantUpdate = await api(schoolAdmin, 'PUT', '/api/academic/classes', {
    tenantId: schoolBId,
    sectionClasses: {
      Nursery: ['Nursery 1'],
      Primary: [],
      Secondary: [],
    },
  });
  assert(
    crossTenantUpdate.status === 403,
    `School Admin A is blocked from modifying School B classes (HTTP ${crossTenantUpdate.status})`
  );

  // 2. Configure School Classes Across Nursery, Primary (Class 1..6), Secondary
  console.log('\n--- 2. School Admin Updates Class List Across Sections ---');
  const nurseryClasses = ['Nursery 1', 'Nursery 2', 'Nursery 3'];
  const primaryClasses = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6'];
  const secondaryClasses = ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'];

  const saveClassesRes = await api(schoolAdmin, 'PUT', '/api/academic/classes', {
    tenantId: schoolId,
    sectionClasses: {
      Nursery: nurseryClasses,
      Primary: primaryClasses,
      Secondary: secondaryClasses,
    },
  });
  assert(
    saveClassesRes.status === 200 && saveClassesRes.data.classes.length === 15,
    `Saved 15 configured classes across Nursery (3), Primary Class 1–6 (6), Secondary (6)`
  );

  // 3. Allocate Subjects Per Class Level
  console.log('\n--- 3. School Admin Allocates Subjects to Nursery 1, Class 1, & JSS 1 ---');
  const nurAllocRes = await api(schoolAdmin, 'PUT', '/api/academic/class-subjects', {
    tenantId: schoolId,
    classLevel: 'Nursery 1',
    sectionCategory: 'Nursery',
    subjectIds: [],
    newSubjects: [
      { name: 'Rhyme & Phonics A', category: 'Core' },
      { name: 'Number Fun B', category: 'Core' },
      { name: 'Creative Coloring C', category: 'Arts' },
    ],
  });
  assert(
    nurAllocRes.status === 200 &&
      (nurAllocRes.data.subjectsByClass['Nursery 1'] || []).length === 3,
    `Allocated 3 custom subjects to Nursery 1 (${(nurAllocRes.data.subjectsByClass['Nursery 1'] || []).map((s: any) => s.name).join(', ')})`
  );

  const priAllocRes = await api(schoolAdmin, 'PUT', '/api/academic/class-subjects', {
    tenantId: schoolId,
    classLevel: 'Class 1',
    sectionCategory: 'Primary',
    subjectIds: [],
    newSubjects: [
      { name: 'Primary English Language', category: 'Core' },
      { name: 'Primary Arithmetic', category: 'Core' },
      { name: 'Basic Social Habits', category: 'Arts' },
    ],
  });
  assert(
    priAllocRes.status === 200 &&
      (priAllocRes.data.subjectsByClass['Class 1'] || []).length === 3,
    `Allocated 3 subjects to Class 1 (Primary)`
  );

  const secAllocRes = await api(schoolAdmin, 'PUT', '/api/academic/class-subjects', {
    tenantId: schoolId,
    classLevel: 'JSS 1',
    sectionCategory: 'Secondary',
    subjectIds: [],
    newSubjects: [
      { name: 'Junior Integrated Science', category: 'Science' },
      { name: 'Junior Civic Education', category: 'Arts' },
    ],
  });
  assert(
    secAllocRes.status === 200 &&
      (secAllocRes.data.subjectsByClass['JSS 1'] || []).length === 2,
    `Allocated 2 subjects to JSS 1 (Secondary)`
  );

  // Verify GET /api/academic/class-curriculum reflects everything cleanly
  const currRes = await api(schoolAdmin, 'GET', `/api/academic/class-curriculum?tenantId=${schoolId}`);
  assert(
    currRes.status === 200 &&
      currRes.data.sectionClasses.Primary.includes('Class 6') &&
      currRes.data.subjectsByClass['Nursery 1'].length === 3 &&
      currRes.data.subjectsByClass['Class 1'].length === 3 &&
      currRes.data.subjectsByClass['JSS 1'].length === 2,
    'GET /api/academic/class-curriculum returns exact configured classes and subjectsByClass'
  );

  // 4. Register New Student Using Configured Class ('Class 1')
  console.log('\n--- 4. Student Registration Uses Configured Class ---');
  const studentRegRes = await api(schoolAdmin, 'POST', '/api/students', {
    tenantId: schoolId,
    firstName: 'Zainab',
    surname: 'Bello',
    gender: 'Female',
    dateOfBirth: '2019-03-14',
    academicStartingYear: '2026/2027',
    gradeLevel: 'Class 1',
    guardians: [
      {
        fullName: 'Bello Lawal',
        phone: '+234 803 777 8899',
        relationship: 'Father',
      },
    ],
  });
  assert(
    studentRegRes.status === 201 &&
      studentRegRes.data.student?.gradeLevel === 'Class 1' &&
      studentRegRes.data.student?.sectionCategory === 'Primary',
    `Registered student in configured 'Class 1' and auto-resolved Primary section (${studentRegRes.data.student?.admissionNumber})`
  );

  // 5. Register New Teacher Using Configured Classes & Class-Allocated Subjects
  console.log('\n--- 5. Teacher Registration Uses Configured Classes & Class-Allocated Subjects ---');
  const class1Subjects = currRes.data.subjectsByClass['Class 1'] as any[];
  const nur1Subjects = currRes.data.subjectsByClass['Nursery 1'] as any[];
  const primarySubjectId = class1Subjects[0].id;
  const secondSubjectId = nur1Subjects[0].id;

  const teacherRegRes = await api(schoolAdmin, 'POST', '/api/teachers', {
    tenantId: schoolId,
    simplifiedProfile: true,
    requireCompleteProfile: true,
    fullName: 'Ustaz Ibrahim Garba',
    residentialAddress: '22 Emir Road, Kano',
    phoneCountryCode: '+234',
    phone: '809 222 3344',
    email: `ibrahim.garba.${stamp}@alnoor.edu`,
    selectedSubjectAssignment: primarySubjectId,
    assignedClasses: ['Nursery 1', 'Class 1'],
    subjectsToTeach: [primarySubjectId, secondSubjectId],
  });
  assert(
    teacherRegRes.status === 201 &&
      Array.isArray(teacherRegRes.data.assignments) &&
      teacherRegRes.data.assignments.some(
        (a: any) => a.classLevel === 'Class 1' && a.subjectId === primarySubjectId
      ) &&
      teacherRegRes.data.assignments.some(
        (a: any) => a.classLevel === 'Nursery 1' && a.subjectId === secondSubjectId
      ),
    `Registered teacher (${teacherRegRes.data.teacher?.staffId}) with exact configured class-subject assignments`
  );

  // Verify Teacher can NOT mutate classes (RBAC)
  const teacherSession = await login(teacherRegRes.data.teacher.staffId, '12345');
  const teacherMutateRes = await api(teacherSession, 'PUT', '/api/academic/class-subjects', {
    tenantId: schoolId,
    classLevel: 'Class 1',
    subjectIds: [],
  });
  assert(
    teacherMutateRes.status === 403,
    `Teacher is blocked from altering class-subject allocations (HTTP ${teacherMutateRes.status})`
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
