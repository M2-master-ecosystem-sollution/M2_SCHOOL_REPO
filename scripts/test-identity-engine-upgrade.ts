/**
 * Live End-to-End Verification Suite:
 * M2 SCHOOLS — UNIVERSAL ROLE IDENTITY & ACCOUNT PROVISIONING UPGRADE
 * (COMMAND: M2-SCHOOLS-IDENTITY-ENGINE-UPGRADE-001)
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

async function tryLogin(identifier: string, password: string): Promise<{ status: number; data: any; session?: HttpSession }> {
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
  const data = (await res.json().catch(() => ({}))) as any;
  if (res.status !== 200) {
    return { status: res.status, data };
  }

  let cookies = mergeCookies(cookies1, res.headers.getSetCookie?.() || []);
  const csrf2 = await fetch(`${BASE_URL}/api/auth/csrf`, { headers: { Cookie: cookies } });
  cookies = mergeCookies(cookies, csrf2.headers.getSetCookie?.() || []);
  const d2 = (await csrf2.json()) as { csrfToken: string };

  return {
    status: res.status,
    data,
    session: {
      cookies,
      csrfToken: d2.csrfToken,
      user: data.user,
      tenantId: data.tenantId,
    },
  };
}

async function mustLogin(identifier: string, password: string): Promise<HttpSession> {
  const res = await tryLogin(identifier, password);
  if (res.status !== 200 || !res.session) {
    throw new Error(`Expected login success for '${identifier}', got HTTP ${res.status}: ${JSON.stringify(res.data)}`);
  }
  return res.session;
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

function hasNoSensitiveCredentialFields(obj: unknown): boolean {
  const serialized = JSON.stringify(obj || {});
  return (
    !serialized.includes('"initialPassword"') &&
    !serialized.includes('"passwordHash"') &&
    !serialized.includes('"salt"')
  );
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

  console.log('========================================================================');
  console.log('M2 SCHOOLS — UNIVERSAL IDENTITY ENGINE UPGRADE LIVE VERIFICATION');
  console.log('========================================================================\n');

  const stamp = Date.now().toString().slice(-5);
  const year = new Date().getFullYear();

  const superAdmin = await mustLogin('superadmin', '12345');

  // -------------------------------------------------------------------------
  // 1. Dynamic 3-Letter School Prefix & Collision-Safe Student IDs
  // -------------------------------------------------------------------------
  console.log('--- 1. School Prefix Derivation, Collision Safety & Default School Admin Login ---');

  const schoolsToCreate = [
    { name: 'M2 Academy', code: `M2A-${stamp}`, expectedPrefix: 'M2A' },
    { name: 'Daylight Academy', code: `DAY-${stamp}`, expectedPrefix: 'DAY' },
    { name: 'Science Academy', code: `SCI-${stamp}`, expectedPrefix: 'SCI' },
    { name: 'Science Mastery Institute', code: `SMI-${stamp}`, expectedNotPrefix: 'SCI' },
  ];

  const createdSchools: Array<{ id: string; prefix: string; adminUsername: string; name: string }> = [];

  for (const item of schoolsToCreate) {
    const res = await api(superAdmin, 'POST', '/api/schools', {
      name: item.name,
      code: item.code,
      curriculum: 'National & STEM',
      establishedYear: year,
      contactEmail: `admin.${item.code.toLowerCase()}@example.edu`,
      phone: '+234 800 555 0000',
      address: '10 Academic Way',
      schoolType: 'k12',
    });

    const prefix = res.data?.school?.configuration?.studentIdPrefix;
    const creds = res.data?.credentials;
    assert(
      res.status === 201 && Boolean(res.data?.school?.id) && hasNoSensitiveCredentialFields(res.data),
      `School '${item.name}' provisioned cleanly with zero plaintext password/hash exposure (Prefix: ${prefix})`
    );
    if (item.expectedPrefix) {
      assert(prefix === item.expectedPrefix, `'${item.name}' prefix equals '${item.expectedPrefix}' (got '${prefix}')`);
    }
    if (item.expectedNotPrefix) {
      assert(
        Boolean(prefix && prefix.length === 3 && prefix !== item.expectedNotPrefix),
        `Collision-safe unique 3-letter prefix assigned to '${item.name}' ('${prefix}' != '${item.expectedNotPrefix}')`
      );
    }
    assert(
      Boolean(creds?.username && new RegExp(`^ADM-${prefix}-${year}-\\d{3,}$`).test(creds.username)),
      `School Admin ID uses ADM-${prefix}-${year}-001 format (${creds?.username})`
    );

    createdSchools.push({
      id: res.data.school.id,
      prefix,
      adminUsername: creds.username,
      name: item.name,
    });
  }

  const m2School = createdSchools[0];
  const daySchool = createdSchools[1];
  const sciSchool = createdSchools[2];

  const m2Admin = await mustLogin(m2School.adminUsername, '12345');
  assert(
    m2Admin.user?.role === 'school_admin' && m2Admin.tenantId === m2School.id,
    `Newly created M2 Academy School Admin logs in with ${m2School.adminUsername} and default password '12345'`
  );
  const dayAdmin = await mustLogin(daySchool.adminUsername, '12345');
  const sciAdmin = await mustLogin(sciSchool.adminUsername, '12345');

  // Admit sequential students per school
  const m2Next1 = await api(m2Admin, 'GET', `/api/students/next-id?tenantId=${encodeURIComponent(m2School.id)}`);
  assert(
    m2Next1.status === 200 && m2Next1.data?.studentId === `M2A-${year}-001`,
    `M2 Academy first Student ID is M2A-${year}-001 (got ${m2Next1.data?.studentId})`
  );

  const admitStudentPayload = (fullName: string, email: string, tenantId: string) => ({
    tenantId,
    fullName,
    gender: 'Female' as const,
    dateOfBirth: '2012-05-14',
    admissionDate: `${year}-01-10`,
    academicStartingYear: `${year}/${year + 1}`,
    sectionCategory: 'Secondary' as const,
    gradeLevel: 'JSS 1',
    stream: 'A',
    guardians: [
      {
        fullName: 'Guardian Name',
        relationship: 'Parent',
        phone: '+234 803 222 1111',
        email,
        address: '10 Academic Avenue, Kano',
        isEmergencyContact: true,
      },
    ],
    academicPrerequisites: {
      isFirstTimeEntrant: false,
      previousSchoolName: 'Foundation Primary School',
      lastCompletedClass: 'Primary 6',
      transferCertificateNumber: `TC-${stamp}`,
      previousReportAverage: 82,
      prerequisiteSubjectClearance: ['English Language', 'Mathematics', 'General Science Readiness'],
      placementAssessmentPassed: true,
      immunizationAndBirthCertVerified: true,
    },
    totalTuitionDue: 2500,
    admissionNumber: '',
  });

  const m2Stu1Res = await api(m2Admin, 'POST', '/api/students', admitStudentPayload('Amina Bello', `amina1.${stamp}@example.com`, m2School.id));
  const m2Stu2Res = await api(m2Admin, 'POST', '/api/students', admitStudentPayload('Zainab Musa', `zainab2.${stamp}@example.com`, m2School.id));
  const dayStu1Res = await api(dayAdmin, 'POST', '/api/students', admitStudentPayload('Yusuf Sani', `yusuf1.${stamp}@example.com`, daySchool.id));
  const sciStu1Res = await api(sciAdmin, 'POST', '/api/students', admitStudentPayload('Hauwa Umar', `hauwa1.${stamp}@example.com`, sciSchool.id));

  assert(
    m2Stu1Res.status === 201 &&
      m2Stu1Res.data?.student?.admissionNumber === `M2A-${year}-001` &&
      hasNoSensitiveCredentialFields(m2Stu1Res.data),
    `M2 Academy Student 1 auto-ID: ${m2Stu1Res.data?.student?.admissionNumber}`,
    JSON.stringify(m2Stu1Res.data)
  );
  assert(
    m2Stu2Res.status === 201 && m2Stu2Res.data?.student?.admissionNumber === `M2A-${year}-002`,
    `M2 Academy Student 2 auto-ID incremented sequentially: ${m2Stu2Res.data?.student?.admissionNumber}`
  );
  assert(
    dayStu1Res.status === 201 && dayStu1Res.data?.student?.admissionNumber === `DAY-${year}-001`,
    `Daylight Academy independent Student 1 auto-ID: ${dayStu1Res.data?.student?.admissionNumber}`
  );
  assert(
    sciStu1Res.status === 201 && sciStu1Res.data?.student?.admissionNumber === `SCI-${year}-001`,
    `Science Academy independent Student 1 auto-ID: ${sciStu1Res.data?.student?.admissionNumber}`
  );

  const m2Stu1Id = m2Stu1Res.data.student.admissionNumber as string;
  const m2StudentSession = await mustLogin(m2Stu1Id, '12345');
  assert(
    m2StudentSession.user?.role === 'student' && m2StudentSession.user?.admissionNumber === m2Stu1Id,
    `Student logs in using Student ID ${m2Stu1Id} and default password '12345'`
  );

  // -------------------------------------------------------------------------
  // 2. Concurrent Automatic Teacher ID Generator (Staff-YEAR-001)
  // -------------------------------------------------------------------------
  console.log('\n--- 2. Sequential & Concurrency-Safe Teacher ID Generator ---');

  const teacherPayload = (idx: number) => ({
    tenantId: m2School.id,
    requireCompleteProfile: true,
    staffId: '',
    fullName: `Instructor Batch ${idx} ${stamp}`,
    gender: 'Male',
    dateOfBirth: '1989-07-10',
    nationalIdNumber: `NIN-${stamp}-${idx}`,
    residentialAddress: '22 Knowledge Road',
    email: `tch.${stamp}.${idx}@m2academy.edu`,
    phone: `+234 809 300 000${idx}`,
    emergencyContactName: 'Contact Person',
    emergencyContactPhone: '+234 809 400 0000',
    qualification: 'B.Sc Ed',
    yearsOfExperience: 5,
    specialization: 'Mathematics',
    sectionCategory: 'Secondary',
    assignedGrades: ['JSS 1'],
    employmentType: 'Full-Time',
    hiredDate: `${year}-01-15`,
  });

  const concurrentTeachers = await Promise.all([
    api(m2Admin, 'POST', '/api/teachers', teacherPayload(1)),
    api(m2Admin, 'POST', '/api/teachers', teacherPayload(2)),
    api(m2Admin, 'POST', '/api/teachers', teacherPayload(3)),
  ]);

  const generatedTeacherIds = concurrentTeachers.map((r) => r.data?.teacher?.staffId).filter(Boolean) as string[];
  const uniqueTeacherIds = new Set(generatedTeacherIds);
  assert(
    concurrentTeachers.every((r) => r.status === 201 && hasNoSensitiveCredentialFields(r.data)) &&
      uniqueTeacherIds.size === 3 &&
      generatedTeacherIds.every((id) => new RegExp(`^Staff-${year}-\\d{3,}$`).test(id)),
    `3 concurrent Teacher creations produced 3 unique Staff-${year}-NNN IDs without race duplicates: [${generatedTeacherIds.join(', ')}]`
  );

  const firstStaffId = generatedTeacherIds[0];
  let teacherSession = await mustLogin(firstStaffId, '12345');
  assert(
    teacherSession.user?.role === 'teacher' && teacherSession.user?.staffId === firstStaffId,
    `Teacher logs in strictly with ${firstStaffId} and default password '12345'`
  );

  // -------------------------------------------------------------------------
  // 3. Universal Account Activation Controls (School-Scoped + Super Admin Global)
  // -------------------------------------------------------------------------
  console.log('\n--- 3. Account Activation Controls & Existing Account Preservation ---');

  // Cross-tenant activation toggle must be blocked (403)
  const crossTenantToggle = await api(dayAdmin, 'PATCH', '/api/identity/activation', {
    tenantId: m2School.id,
    teacherRegistrationEnabled: false,
  });
  assert(crossTenantToggle.status === 403, `Cross-tenant School Admin activation toggle rejected (${crossTenantToggle.status})`);

  // Disable Teacher & Student registration for M2 Academy
  const disableRegRes = await api(m2Admin, 'PATCH', '/api/identity/activation', {
    tenantId: m2School.id,
    teacherRegistrationEnabled: false,
    studentRegistrationEnabled: false,
  });
  assert(
    disableRegRes.status === 200 &&
      disableRegRes.data?.settings?.teacherRegistrationEnabled === false &&
      disableRegRes.data?.settings?.studentRegistrationEnabled === false,
    `M2 Academy School Admin disabled Teacher and Student registration`
  );

  const blockedTeacherCreate = await api(m2Admin, 'POST', '/api/teachers', teacherPayload(99));
  assert(blockedTeacherCreate.status === 403, `Disabled Teacher registration rejects POST /api/teachers (HTTP ${blockedTeacherCreate.status})`);

  const blockedStudentCreate = await api(m2Admin, 'POST', '/api/students', admitStudentPayload('Blocked Stu', `blk.${stamp}@example.com`, m2School.id));
  assert(blockedStudentCreate.status === 403, `Disabled Student registration rejects POST /api/students (HTTP ${blockedStudentCreate.status})`);

  // Existing accounts remain intact and active
  const existingTeacherRelogin = await mustLogin(firstStaffId, '12345');
  const existingStudentRelogin = await mustLogin(m2Stu1Id, '12345');
  assert(
    existingTeacherRelogin.user?.staffId === firstStaffId && existingStudentRelogin.user?.admissionNumber === m2Stu1Id,
    `Existing Teacher & Student accounts remain intact when registration is disabled`
  );

  // Super Admin re-enables registration globally
  const superReenable = await api(superAdmin, 'PATCH', '/api/identity/activation', {
    tenantId: m2School.id,
    teacherRegistrationEnabled: true,
    studentRegistrationEnabled: true,
  });
  assert(
    superReenable.status === 200 &&
      superReenable.data?.settings?.teacherRegistrationEnabled === true &&
      superReenable.data?.settings?.studentRegistrationEnabled === true,
    `Super Admin retains global authority to re-enable Teacher & Student registration`
  );

  // Account activation / deactivation toggle for specific user
  const m2AccountsRes = await api(m2Admin, 'GET', `/api/identity/accounts?tenantId=${encodeURIComponent(m2School.id)}`);
  const teacherAcct = (m2AccountsRes.data?.accounts || []).find((a: any) => a.username === firstStaffId);
  const studentAcct = (m2AccountsRes.data?.accounts || []).find((a: any) => a.username === m2Stu1Id);
  assert(Boolean(teacherAcct?.id) && Boolean(studentAcct?.id), `School Admin retrieves scoped accounts for ${m2School.name}`);

  const deactivateTeacherRes = await api(m2Admin, 'POST', `/api/identity/accounts/${teacherAcct.id}/status`, {
    isActive: false,
  });
  assert(deactivateTeacherRes.status === 200 && deactivateTeacherRes.data?.account?.isActive === false, `School Admin deactivated ${firstStaffId}`);
  const disabledLoginAttempt = await tryLogin(firstStaffId, '12345');
  assert(disabledLoginAttempt.status === 401, `Deactivated Teacher account blocked from signing in (${disabledLoginAttempt.status})`);

  const reactivateTeacherRes = await api(m2Admin, 'POST', `/api/identity/accounts/${teacherAcct.id}/status`, {
    isActive: true,
  });
  assert(reactivateTeacherRes.status === 200 && reactivateTeacherRes.data?.account?.isActive === true, `School Admin reactivated ${firstStaffId}`);
  teacherSession = await mustLogin(firstStaffId, '12345');

  // -------------------------------------------------------------------------
  // 4. Super Admin Provisioning + Password & Username Immutability Policy
  // -------------------------------------------------------------------------
  console.log('\n--- 4. Password Change Rules & Immutable Username / Role ID Enforcement ---');

  const provSuperRes = await api(superAdmin, 'POST', '/api/identity/super-admins', {
    fullName: `Dr. Governance ${stamp}`,
    email: `gov.${stamp}@schools.m2`,
    phone: '+234 800 111 2222',
  });
  const provSuperId = provSuperRes.data?.account?.username as string;
  assert(
    provSuperRes.status === 201 &&
      Boolean(provSuperId && new RegExp(`^SUP-${year}-\\d{3,}$`).test(provSuperId)) &&
      hasNoSensitiveCredentialFields(provSuperRes.data),
    `Super Admin provisioned with sequential SUP-${year}-NNN Role ID: ${provSuperId}`
  );

  const newSuperSession = await mustLogin(provSuperId, '12345');
  const superPwdChange = await api(newSuperSession, 'POST', '/api/auth/change-password', {
    currentPassword: '12345',
    newPassword: `SuperNew#${stamp}`,
  });
  assert(superPwdChange.status === 200 && superPwdChange.data?.success, `Super Admin CAN change own password`);
  await mustLogin(provSuperId, `SuperNew#${stamp}`);

  const superUsernameTamper = await api(newSuperSession, 'PUT', '/api/profile/me', {
    fullName: newSuperSession.user.fullName,
    email: newSuperSession.user.email,
    username: `hijack_${stamp}`,
    staffId: 'HACK-001',
  });
  assert(superUsernameTamper.status === 403, `Super Admin CANNOT change generated username/Role ID (${superUsernameTamper.status})`);

  // School Admin password change allowed, username tamper blocked
  const m2AdminPwdChange = await api(m2Admin, 'POST', '/api/auth/change-password', {
    currentPassword: '12345',
    newPassword: `AdminNew#${stamp}`,
  });
  assert(m2AdminPwdChange.status === 200 && m2AdminPwdChange.data?.success, `School Admin CAN change own password`);
  const m2AdminRelogin = await mustLogin(m2School.adminUsername, `AdminNew#${stamp}`);

  const adminUsernameTamper = await api(m2AdminRelogin, 'PUT', '/api/profile/me', {
    fullName: m2AdminRelogin.user.fullName,
    email: m2AdminRelogin.user.email,
    username: `changed_admin_${stamp}`,
    schoolId: 'WRONG-ID',
  });
  assert(adminUsernameTamper.status === 403, `School Admin CANNOT change generated username/Role ID (${adminUsernameTamper.status})`);

  // Teacher & Student self-password change, forgot-password, and username mutation all BLOCKED (403)
  for (const [roleLabel, sess] of [
    ['Teacher', teacherSession],
    ['Student', m2StudentSession],
  ] as const) {
    const chg = await api(sess, 'POST', '/api/auth/change-password', {
      currentPassword: '12345',
      newPassword: 'MyOwnPassword123',
    });
    assert(chg.status === 403, `${roleLabel} self-password change blocked (${chg.status})`);

    const forgot = await api(sess, 'POST', '/api/auth/forgot-password', {
      identifier: sess.user.username,
    });
    assert(forgot.status === 403, `${roleLabel} forgot-password self-reset blocked (${forgot.status})`);

    const usernameTamper = await api(sess, 'PUT', '/api/profile/me', {
      fullName: sess.user.fullName,
      email: sess.user.email,
      username: 'tampered_user',
      staffId: 'FAKE-999',
      admissionNumber: 'FAKE-999',
    });
    assert(usernameTamper.status === 403, `${roleLabel} username/Role ID edit blocked (${usernameTamper.status})`);
  }

  // -------------------------------------------------------------------------
  // 5. Authorized Admin Password Reset + Cross-Tenant Block + Audit Log
  // -------------------------------------------------------------------------
  console.log('\n--- 5. Authorized Admin Password Reset, Lockout Clear & Audit Trail ---');

  // Lock teacher out with 5 failed login attempts
  for (let i = 0; i < 5; i++) {
    await tryLogin(firstStaffId, 'WrongPass999!');
  }
  const lockedAttempt = await tryLogin(firstStaffId, '12345');
  assert(lockedAttempt.status === 423, `Teacher locked after 5 failed attempts (HTTP ${lockedAttempt.status})`);

  // Foreign School Admin cannot reset M2 teacher's password
  const crossReset = await api(dayAdmin, 'POST', `/api/identity/accounts/${teacherAcct.id}/reset-password`, {});
  assert(crossReset.status === 403, `Cross-tenant School Admin password reset blocked (${crossReset.status})`);

  // M2 Academy School Admin resets Teacher password (clears lockout, resets to default 12345)
  const adminTeacherReset = await api(m2AdminRelogin, 'POST', `/api/identity/accounts/${teacherAcct.id}/reset-password`, {});
  assert(adminTeacherReset.status === 200 && adminTeacherReset.data?.success, `M2 School Admin reset locked Teacher password`);

  const postResetTeacherLogin = await mustLogin(firstStaffId, '12345');
  assert(postResetTeacherLogin.user?.staffId === firstStaffId, `Teacher logs in immediately after Admin reset with default '12345'`);

  // Verify audit records generated for activation toggles and password resets
  const auditRes = await api(superAdmin, 'GET', '/api/auth/audit-logs');
  const auditActions = new Set((auditRes.data?.events || []).map((l: any) => l.action));
  assert(
    auditActions.has('identity:activation_updated') && auditActions.has('identity:admin_password_reset'),
    `Audit trail recorded identity activation & admin password reset events`
  );

  console.log('\n========================================================================');
  console.log(`IDENTITY ENGINE UPGRADE VERIFICATION COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================');
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
