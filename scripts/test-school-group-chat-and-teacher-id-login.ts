/**
 * Live Verification Suite:
 * 1. School Chat Group (group-school-<tenantId>) visible & accessible STRICTLY to School Admin and Teachers of that school
 *    - Hidden and HTTP 403 blocked for Super Admin, Head Teacher, Bursar, Registrar, Clerk, Student, and Cross-Tenant users
 * 2. Direct messaging matrix preserved:
 *    - Teacher <-> School Admin: ALLOWED
 *    - Super Admin <-> School Admin ONLY: ALLOWED
 *    - Super Admin -> Teacher / Bursar / Student: BLOCKED (403)
 *    - Teacher <-> Teacher 1-on-1: BLOCKED (403)
 * 3. Auto-Generated Teacher ID & Teacher-ID-Only Authentication:
 *    - GET /api/teachers/next-id generates unique TCH-<PREFIX>-<SEQ> for School Admin (403 for non-School-Admin)
 *    - POST /api/teachers with blank/omitted staffId automatically generates Teacher ID
 *    - Teachers can log in ONLY with their Teacher ID (+ password); username / email / name logins fail with 401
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
  console.log('M2 SCHOOLS — SCHOOL CHAT GROUP + TEACHER-ID AUTH + AUTO ID VERIFICATION');
  console.log('========================================================================\n');

  // -------------------------------------------------------------------------
  // SECTION 1: Teacher-ID-Only Authentication Enforcement
  // -------------------------------------------------------------------------
  console.log('--- 1. Teacher-ID-Only Authentication Enforcement ---');

  for (const [blockedIdentifier, pwd] of [
    ['teacher', '12345'],
    ['teacher@apexacademy.edu', '12345'],
    ['teacher.sarah', 'Teacher@2025!'],
    ['s.jenkins@apexacademy.edu', 'Teacher@2025!'],
    ['summit.teacher', '12345'],
    ['teacher@summitprep.edu', '12345'],
  ] as const) {
    const attempt = await tryLogin(blockedIdentifier, pwd);
    assert(
      attempt.status === 401,
      `Teacher login with non-ID identifier '${blockedIdentifier}' rejected (HTTP ${attempt.status})`
    );
  }

  const apexTeacher = await mustLogin('STAFF-AAH-01', '12345');
  assert(apexTeacher.user?.role === 'teacher', `Seeded Apex Teacher signs in with STAFF-AAH-01`);

  const sarahTeacher = await mustLogin('STAFF-AAH-02', 'Teacher@2025!');
  assert(sarahTeacher.user?.role === 'teacher', `Second Apex Teacher signs in with STAFF-AAH-02`);

  const summitTeacher = await mustLogin('STAFF-SUMMIT-01', '12345');
  assert(
    summitTeacher.user?.role === 'teacher' && summitTeacher.tenantId === 'summit-prep',
    `Summit Teacher signs in with STAFF-SUMMIT-01 bound to summit-prep`
  );

  // -------------------------------------------------------------------------
  // SECTION 2: Automatic Teacher ID Generation on Teacher Registration
  // -------------------------------------------------------------------------
  console.log('\n--- 2. Automatic Teacher ID Generation during Registration ---');

  const superAdmin = await mustLogin('superadmin', '12345');
  const apexAdmin = await mustLogin('admin.aah', 'Admin@AAH2026!');
  const summitAdmin = await mustLogin('summit.admin', '12345');
  const headTeacher = await mustLogin('headteacher', '12345');
  const bursar = await mustLogin('bursar', '12345');
  const registrar = await mustLogin('registrar', '12345');
  const clerk = await mustLogin('clerk.david', 'Clerk@2025!');
  const student = await mustLogin('student', '12345');

  const nextIdByTeacher = await api(apexTeacher, 'GET', '/api/teachers/next-id?tenantId=apex-high');
  assert(nextIdByTeacher.status === 403, `Teacher blocked from GET /api/teachers/next-id (HTTP ${nextIdByTeacher.status})`);

  const nextIdRes = await api(apexAdmin, 'GET', '/api/teachers/next-id?tenantId=apex-high');
  assert(
    nextIdRes.status === 200 && /^Staff-\d{4}-\d{3,}$/.test(nextIdRes.data?.teacherId || ''),
    `School Admin retrieves next auto Teacher ID: ${nextIdRes.data?.teacherId}`
  );

  const uniqueSuffix = Date.now().toString().slice(-5);
  const defaultPass = '12345';
  const teacherEmail = `malam.bello.${uniqueSuffix}@apexacademy.edu`;

  const createAutoTeacher = await api(apexAdmin, 'POST', '/api/teachers', {
    tenantId: 'apex-high',
    requireCompleteProfile: true,
    staffId: '',
    fullName: 'Mallam Bello Danjuma',
    gender: 'Male',
    dateOfBirth: '1988-03-14',
    nationalIdNumber: `NIN-TCH-${uniqueSuffix}`,
    residentialAddress: '15 Civic Center Road, Kano',
    email: teacherEmail,
    phone: '+234 803 444 9988',
    emergencyContactName: 'Hajiya Hauwa Danjuma',
    emergencyContactPhone: '+234 802 111 6677',
    qualification: 'B.Sc Education Mathematics',
    yearsOfExperience: 6,
    specialization: 'Pure Mathematics',
    sectionCategory: 'Secondary',
    assignedGrades: ['SS1', 'SS2'],
    employmentType: 'Full-Time',
    hiredDate: '2026-09-01',
    customUsername: `m.bello${uniqueSuffix}`,
  });
  assert(
    createAutoTeacher.status === 201 &&
      /^Staff-\d{4}-\d{3,}$/.test(createAutoTeacher.data?.teacher?.staffId || '') &&
      createAutoTeacher.data?.credentials?.staffId === createAutoTeacher.data?.teacher?.staffId &&
      createAutoTeacher.data?.credentials?.username === createAutoTeacher.data?.teacher?.staffId &&
      !createAutoTeacher.data?.credentials?.initialPassword,
    `POST /api/teachers auto-generated Teacher ID (${createAutoTeacher.data?.teacher?.staffId}) without plaintext password exposure`
  );

  const autoStaffId = createAutoTeacher.data?.teacher?.staffId as string;

  const newTeacherEmailAttempt = await tryLogin(teacherEmail, defaultPass);
  assert(
    newTeacherEmailAttempt.status === 401,
    `Newly created teacher CANNOT log in with email (${newTeacherEmailAttempt.status})`
  );

  const newTeacherAliasAttempt = await tryLogin(`m.bello${uniqueSuffix}`, defaultPass);
  assert(
    newTeacherAliasAttempt.status === 401,
    `Newly created teacher CANNOT log in with non-ID custom alias (${newTeacherAliasAttempt.status})`
  );

  const newTeacherIdLogin = await mustLogin(autoStaffId, defaultPass);
  assert(
    newTeacherIdLogin.user?.role === 'teacher' && newTeacherIdLogin.user?.staffId === autoStaffId,
    `Newly created teacher logs in strictly via auto-generated Teacher ID ${autoStaffId} with default password 12345`
  );

  // -------------------------------------------------------------------------
  // SECTION 3: School Chat Group Exclusivity (School Admin + Teachers Only)
  // -------------------------------------------------------------------------
  console.log('\n--- 3. School Chat Group Exclusivity (School Admin & Teachers Only) ---');
  const APEX_GROUP_ID = 'group-school-apex-high';

  // Admin & Teachers see group-school-apex-high
  for (const [label, sess] of [
    ['School Admin', apexAdmin],
    ['Seeded Teacher (STAFF-AAH-01)', apexTeacher],
    ['Second Teacher (STAFF-AAH-02)', sarahTeacher],
    [`New Teacher (${autoStaffId})`, newTeacherIdLogin],
  ] as const) {
    const convsRes = await api(sess, 'GET', '/api/chat/conversations?tenantId=apex-high');
    assert(
      convsRes.status === 200 && convsRes.data?.conversations?.some((c: any) => c.id === APEX_GROUP_ID && c.type === 'group'),
      `${label} sees School Chat Group '${APEX_GROUP_ID}'`
    );
  }

  // Disallowed roles & foreign tenants do NOT see Apex School Chat Group and get 403 on read/send
  for (const [label, sess] of [
    ['Super Admin', superAdmin],
    ['Head Teacher', headTeacher],
    ['Bursar', bursar],
    ['Registrar', registrar],
    ['Clerk', clerk],
    ['Student', student],
    ['Foreign School Admin (Summit)', summitAdmin],
    ['Foreign Teacher (STAFF-SUMMIT-01)', summitTeacher],
  ] as const) {
    const convsRes = await api(sess, 'GET', '/api/chat/conversations?tenantId=apex-high');
    const seesGroup = Array.isArray(convsRes.data?.conversations)
      ? convsRes.data.conversations.some((c: any) => c.id === APEX_GROUP_ID)
      : false;
    assert(!seesGroup, `${label} does NOT see '${APEX_GROUP_ID}' in conversation list`);

    const readAttempt = await api(sess, 'GET', `/api/chat/conversations/${APEX_GROUP_ID}/messages?tenantId=apex-high`);
    assert(readAttempt.status === 403, `${label} blocked (403) from reading '${APEX_GROUP_ID}' (got ${readAttempt.status})`);

    const sendAttempt = await api(sess, 'POST', `/api/chat/conversations/${APEX_GROUP_ID}/messages`, {
      tenantId: 'apex-high',
      text: `Unauthorized group probe by ${label}`,
    });
    assert(sendAttempt.status === 403, `${label} blocked (403) from posting to '${APEX_GROUP_ID}' (got ${sendAttempt.status})`);
  }

  // Authorized end-to-end messaging inside School Chat Group
  const groupMsgText = `Staff briefing update at ${uniqueSuffix}: CA batch upload opens Friday.`;
  const adminGroupPost = await api(apexAdmin, 'POST', `/api/chat/conversations/${APEX_GROUP_ID}/messages`, {
    tenantId: 'apex-high',
    text: groupMsgText,
  });
  assert(
    adminGroupPost.status === 200 && adminGroupPost.data?.message?.text === groupMsgText,
    `School Admin posted announcement to School Chat Group (${adminGroupPost.status})`
  );

  const teacherReplyText = `Copy that Admin — Science & Math teachers confirmed (${autoStaffId}).`;
  const newTeacherGroupReply = await api(newTeacherIdLogin, 'POST', `/api/chat/conversations/${APEX_GROUP_ID}/messages`, {
    tenantId: 'apex-high',
    text: teacherReplyText,
  });
  assert(
    newTeacherGroupReply.status === 200 && newTeacherGroupReply.data?.message?.text === teacherReplyText,
    `Newly registered teacher posted in School Chat Group (${newTeacherGroupReply.status})`
  );

  const sarahReadGroup = await api(sarahTeacher, 'GET', `/api/chat/conversations/${APEX_GROUP_ID}/messages?tenantId=apex-high`);
  assert(
    sarahReadGroup.status === 200 &&
      sarahReadGroup.data?.messages?.some((m: any) => m.text === groupMsgText) &&
      sarahReadGroup.data?.messages?.some((m: any) => m.text === teacherReplyText),
    'Other Apex Teacher reads both School Admin & Teacher messages inside School Chat Group'
  );

  // -------------------------------------------------------------------------
  // SECTION 4: Direct Communication Matrix
  // -------------------------------------------------------------------------
  console.log('\n--- 4. Direct Messaging Rules Preserved ---');

  // Teacher <-> School Admin allowed
  const teacherDirectAdmin = await api(apexTeacher, 'POST', '/api/chat/conversations', {
    tenantId: 'apex-high',
    recipientId: apexAdmin.user.id,
  });
  assert(
    teacherDirectAdmin.status === 200 && Boolean(teacherDirectAdmin.data?.conversation?.id),
    `Teacher <-> School Admin direct conversation allowed (HTTP ${teacherDirectAdmin.status})`
  );

  // Super Admin <-> School Admin ONLY allowed
  const superAdminDirectAdmin = await api(superAdmin, 'POST', '/api/chat/conversations', {
    tenantId: 'apex-high',
    recipientId: apexAdmin.user.id,
  });
  assert(
    superAdminDirectAdmin.status === 200 && Boolean(superAdminDirectAdmin.data?.conversation?.id),
    `Super Admin <-> School Admin direct conversation allowed (HTTP ${superAdminDirectAdmin.status})`
  );

  // Super Admin -> Teacher / Bursar / Student blocked (403)
  for (const [label, targetId] of [
    ['Teacher', apexTeacher.user.id],
    ['Bursar', bursar.user.id],
    ['Student', student.user.id],
  ] as const) {
    const blocked = await api(superAdmin, 'POST', '/api/chat/conversations', {
      tenantId: 'apex-high',
      recipientId: targetId,
    });
    assert(blocked.status === 403, `Super Admin -> ${label} direct chat blocked (HTTP ${blocked.status})`);
  }

  // Teacher <-> Teacher 1-on-1 blocked (403)
  const teacherPeerBlocked = await api(apexTeacher, 'POST', '/api/chat/conversations', {
    tenantId: 'apex-high',
    recipientId: sarahTeacher.user.id,
  });
  assert(
    teacherPeerBlocked.status === 403,
    `Teacher <-> Teacher 1-on-1 direct chat blocked (HTTP ${teacherPeerBlocked.status})`
  );

  // Super Admin contacts contain ONLY School Admins
  const saContactsRes = await api(superAdmin, 'GET', '/api/chat/contacts');
  assert(
    saContactsRes.status === 200 &&
      (saContactsRes.data?.contacts?.length || 0) > 0 &&
      saContactsRes.data?.contacts?.every((c: any) => c.role === 'school_admin'),
    'Super Admin contacts directory strictly restricted to School Admins only'
  );

  console.log('\n========================================================================');
  console.log(`SCHOOL GROUP CHAT & TEACHER-ID AUTH SUITE: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================');
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
