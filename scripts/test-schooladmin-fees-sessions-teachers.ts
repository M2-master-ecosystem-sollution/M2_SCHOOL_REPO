/**
 * Live HTTP Verification Suite:
 * 1. School Admin EXCLUSIVE student payment register editing + Read-Only view for Super Admin & all other roles
 * 2. School Admin adding new Academic Year Sessions (POST/GET /api/academic/year-sessions)
 * 3. School Admin adding new Teachers with all required profile information (POST/GET /api/teachers)
 */

const BASE_URL = 'http://localhost:3000';

interface HttpSession {
  cookies: string;
  csrfToken: string;
  user?: any;
  tenantId?: string;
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

  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookies1,
      'X-CSRF-Token': d1.csrfToken,
    },
    body: JSON.stringify({ identifier, password }),
  });
  const loginBody = (await loginRes.json().catch(() => ({}))) as any;
  if (loginRes.status !== 200) {
    throw new Error(`Login failed for ${identifier}: HTTP ${loginRes.status} ${JSON.stringify(loginBody)}`);
  }

  let cookies = mergeCookies(cookies1, loginRes.headers.getSetCookie?.() || []);
  const csrf2 = await fetch(`${BASE_URL}/api/auth/csrf`, { headers: { Cookie: cookies } });
  cookies = mergeCookies(cookies, csrf2.headers.getSetCookie?.() || []);
  const d2 = (await csrf2.json()) as { csrfToken: string };

  return {
    cookies,
    csrfToken: d2.csrfToken,
    user: loginBody.user,
    tenantId: loginBody.tenantId,
  };
}

async function api(session: HttpSession, method: string, path: string, body?: any) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Cookie: session.cookies,
      'X-CSRF-Token': session.csrfToken,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as any;
  return { status: res.status, data };
}

async function main() {
  let passed = 0;
  let failed = 0;
  const assert = (cond: boolean, label: string, detail?: string) => {
    if (cond) {
      passed++;
      console.log(`  [PASS] ${label}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${label}${detail ? ` -> ${detail}` : ''}`);
    }
  };

  console.log('================================================================');
  console.log('M2 SCHOOLS — HTTP RBAC VERIFICATION: FEES, SESSIONS & TEACHERS');
  console.log('================================================================\n');

  const superAdmin = await login('superadmin', '12345');
  const apexAdmin = await login('admin.aah', 'Admin@AAH2026!');
  const summitAdmin = await login('summit.admin', '12345');
  const bursar = await login('bursar', '12345');
  const teacher = await login('STAFF-AAH-01', '12345');
  const student = await login('student', '12345');

  const TENANT = 'apex-high';
  const suffix = Date.now().toString().slice(-5);

  // -------------------------------------------------------------------------
  // 1. Payment Register Read-Only vs School Admin Exclusive Edit
  // -------------------------------------------------------------------------
  console.log('--- 1. Payment Register Read-Only vs School Admin Exclusive Edit ---');

  const saFeesGet = await api(superAdmin, 'GET', `/api/fees/register?tenantId=${TENANT}&session=2026/2027&term=Term%201`);
  assert(
    saFeesGet.status === 200 && saFeesGet.data?.canEdit === false && (saFeesGet.data?.records?.length || 0) > 0,
    `Super Admin can READ payment register with canEdit=false (HTTP ${saFeesGet.status})`
  );

  const bursarFeesGet = await api(bursar, 'GET', `/api/fees/register?tenantId=${TENANT}&session=2026/2027&term=Term%201`);
  assert(
    bursarFeesGet.status === 200 && bursarFeesGet.data?.canEdit === false && (bursarFeesGet.data?.records?.length || 0) > 0,
    `Bursar can READ payment register with canEdit=false (HTTP ${bursarFeesGet.status})`
  );

  const studentFeesGet = await api(student, 'GET', `/api/fees/register?tenantId=${TENANT}&session=2026/2027&term=Term%201`);
  assert(
    studentFeesGet.status === 200 &&
      studentFeesGet.data?.canEdit === false &&
      studentFeesGet.data?.records?.length === 1 &&
      studentFeesGet.data?.records?.[0]?.admissionNumber === 'AAH-2024-001',
    `Student sees ONLY own payment record (read-only) (HTTP ${studentFeesGet.status})`
  );

  const adminFeesGet = await api(apexAdmin, 'GET', `/api/fees/register?tenantId=${TENANT}&session=2026/2027&term=Term%201`);
  assert(
    adminFeesGet.status === 200 && adminFeesGet.data?.canEdit === true,
    `School Admin receives canEdit=true on payment register (HTTP ${adminFeesGet.status})`
  );

  const targetFee = adminFeesGet.data.records.find((r: any) => r.paymentStatus !== 'PAID') || adminFeesGet.data.records[1];

  for (const [roleLabel, sess] of [
    ['Super Admin', superAdmin],
    ['Bursar', bursar],
    ['Teacher', teacher],
    ['Student', student],
    ['Foreign School Admin', summitAdmin],
  ] as const) {
    const attempt = await api(sess, 'POST', '/api/fees/payments', {
      tenantId: TENANT,
      recordId: targetFee.id,
      amount: 100,
      paymentMethod: 'Cash',
    });
    assert(attempt.status === 403, `${roleLabel} blocked from editing payment register (HTTP ${attempt.status})`);
  }

  const adminPayRes = await api(apexAdmin, 'POST', '/api/fees/payments', {
    tenantId: TENANT,
    recordId: targetFee.id,
    amount: 250,
    paymentMethod: 'Bank Transfer',
    verifyImmediately: false,
  });
  assert(
    adminPayRes.status === 200 && adminPayRes.data?.success === true && adminPayRes.data?.record?.amountPaid === targetFee.amountPaid + 250,
    `School Admin recorded payment successfully (HTTP ${adminPayRes.status})`
  );

  const bursarAdjustAttempt = await api(bursar, 'PATCH', '/api/fees/adjust', {
    tenantId: TENANT,
    recordId: targetFee.id,
    newAmountPaid: 999,
    reason: 'Unauthorized adjustment attempt by Bursar',
  });
  assert(bursarAdjustAttempt.status === 403, `Bursar blocked from PATCH /api/fees/adjust (HTTP ${bursarAdjustAttempt.status})`);

  const adminAdjustRes = await api(apexAdmin, 'PATCH', '/api/fees/adjust', {
    tenantId: TENANT,
    recordId: targetFee.id,
    newAmountPaid: targetFee.amountPaid + 300,
    newTotalFees: 1650,
    reason: 'School Admin tuition schedule & installment adjustment',
  });
  assert(
    adminAdjustRes.status === 200 && adminAdjustRes.data?.record?.totalSchoolFees === 1650,
    `School Admin adjusted totalSchoolFees & amountPaid (HTTP ${adminAdjustRes.status})`
  );

  // Confirm Super Admin sees live updated figure immediately on read-only oversight fetch
  const saFeesAfter = await api(superAdmin, 'GET', `/api/fees/register?tenantId=${TENANT}&session=2026/2027&term=Term%201`);
  const saUpdatedRec = saFeesAfter.data?.records?.find((r: any) => r.id === targetFee.id);
  assert(
    saUpdatedRec?.totalSchoolFees === 1650 && saUpdatedRec?.amountPaid === targetFee.amountPaid + 300,
    'Super Admin immediately observes updated School Admin fee edits in read-only register'
  );

  // -------------------------------------------------------------------------
  // 2. Academic Year Sessions (School Admin Exclusive)
  // -------------------------------------------------------------------------
  console.log('\n--- 2. Academic Year Sessions (School Admin Exclusive) ---');
  const yearLabel = `203${suffix.slice(-1)}/203${Number(suffix.slice(-1)) + 1}`;

  for (const [roleLabel, sess] of [
    ['Super Admin', superAdmin],
    ['Bursar', bursar],
    ['Teacher', teacher],
    ['Student', student],
    ['Foreign School Admin', summitAdmin],
  ] as const) {
    const attempt = await api(sess, 'POST', '/api/academic/year-sessions', {
      tenantId: TENANT,
      yearLabel,
      startDate: '2030-09-01',
      endDate: '2031-07-15',
      isCurrent: false,
    });
    assert(attempt.status === 403, `${roleLabel} blocked from POST /api/academic/year-sessions (HTTP ${attempt.status})`);
  }

  const adminYearRes = await api(apexAdmin, 'POST', '/api/academic/year-sessions', {
    tenantId: TENANT,
    yearLabel,
    startDate: '2030-09-01',
    endDate: '2031-07-15',
    isCurrent: false,
    createDefaultTerms: true,
  });
  assert(
    adminYearRes.status === 201 && adminYearRes.data?.session?.yearLabel === yearLabel && adminYearRes.data?.termsCreated?.length === 3,
    `School Admin created Academic Year Session ${yearLabel} with 3 terms (HTTP ${adminYearRes.status})`
  );

  const listYearsRes = await api(teacher, 'GET', `/api/academic/year-sessions?tenantId=${TENANT}`);
  assert(
    listYearsRes.status === 200 && listYearsRes.data?.sessions?.some((s: any) => s.yearLabel === yearLabel),
    `Academic Year Session ${yearLabel} synced across GET /api/academic/year-sessions`
  );

  // -------------------------------------------------------------------------
  // 3. Complete Teacher Profile Enforcement (School Admin Exclusive)
  // -------------------------------------------------------------------------
  console.log('\n--- 3. Complete Teacher Profile Enforcement ---');

  const incompleteTeacherRes = await api(apexAdmin, 'POST', '/api/teachers', {
    tenantId: TENANT,
    requireCompleteProfile: true,
    staffId: `STAFF-INC-${suffix}`,
    fullName: 'Incomplete Teacher',
    email: `inc.${suffix}@apexacademy.edu`,
    phone: '+234 800 000 0001',
  });
  assert(
    incompleteTeacherRes.status === 400,
    `Incomplete teacher profile rejected with 400 when requireCompleteProfile=true (HTTP ${incompleteTeacherRes.status})`
  );

  const completeStaffId = `STAFF-FULL-${suffix}`;
  const teacherUsername = `t.full${suffix}`;
  const teacherPassword = `FullTeach#${suffix}!`;
  const completeTeacherRes = await api(apexAdmin, 'POST', '/api/teachers', {
    tenantId: TENANT,
    requireCompleteProfile: true,
    staffId: completeStaffId,
    fullName: 'Mallam Ibrahim Garba',
    gender: 'Male',
    dateOfBirth: '1989-07-21',
    nationalIdNumber: `NIN-9988${suffix}`,
    residentialAddress: '22 Ahmadu Bello Way, Kano',
    email: `i.garba.${suffix}@apexacademy.edu`,
    phone: '+234 803 777 8899',
    emergencyContactName: 'Hajiya Amina Garba',
    emergencyContactPhone: '+234 802 111 3344',
    qualification: 'M.Sc Chemistry & PGDE',
    yearsOfExperience: 8,
    specialization: 'Organic & Analytical Chemistry',
    sectionCategory: 'Secondary',
    assignedGrades: ['SS1', 'SS2', 'SS3'],
    employmentType: 'Full-Time',
    hiredDate: '2026-09-01',
    customUsername: teacherUsername,
    customPassword: teacherPassword,
  });
  assert(
    completeTeacherRes.status === 201 &&
      completeTeacherRes.data?.teacher?.nationalIdNumber === `NIN-9988${suffix}` &&
      completeTeacherRes.data?.teacher?.qualification === 'M.Sc Chemistry & PGDE' &&
      completeTeacherRes.data?.teacher?.emergencyContactName === 'Hajiya Amina Garba',
    `School Admin created Teacher with ALL required profile details (HTTP ${completeTeacherRes.status})`
  );

  const teachersListRes = await api(apexAdmin, 'GET', `/api/teachers?tenantId=${TENANT}`);
  assert(
    teachersListRes.status === 200 &&
      teachersListRes.data?.teachers?.some(
        (t: any) => t.staffId === completeStaffId && t.residentialAddress === '22 Ahmadu Bello Way, Kano'
      ),
    `GET /api/teachers returns complete persisted teacher profile`
  );

  console.log('\n================================================================');
  console.log(`HTTP RBAC AUDIT COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal HTTP test error:', err);
  process.exit(1);
});
