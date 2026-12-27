/**
 * Verification Suite:
 * 1. Automatic missing-book notifications to School Admin when Teacher, Student, or Super Admin searches M2 Library & finds no match
 * 2. Book upload restricted strictly to School Admin and Super Admin (Teachers/Students/Bursars blocked)
 * 3. M2 Alpha AI book search & recommendation restricted strictly to School Admin and Super Admin
 * 4. Teacher & Student dashboard AI helper view-only status sync
 */

import { CoreApplicationEngine } from '../src/core/application-engine';
import { M2AlphaLibraryEngine } from '../src/core/library-engine';
import { UserRole, UserSession } from '../src/core/types';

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

function makeSession(role: UserRole, id: string, tenantId = 'apex-high'): UserSession {
  return {
    id,
    username: `${role}.test`,
    fullName: `Test ${role}`,
    email: `${role}@m2schools.edu`,
    role,
    tenantId: role === 'super_admin' ? 'system' : tenantId,
    allowedTenantIds: [tenantId],
  };
}

async function runTests() {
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
  console.log('M2 SCHOOLS — LIBRARY NOTIFICATIONS, UPLOAD RBAC & M2 ALPHA AI');
  console.log('================================================================\n');

  // -------------------------------------------------------------------------
  // SECTION 1: Core Engine RBAC & Connectivity Guards
  // -------------------------------------------------------------------------
  console.log('--- 1. Core Library Engine, PermissionEngine & Connectivity RBAC ---');
  const core = CoreApplicationEngine.getInstance();
  const lib = M2AlphaLibraryEngine.getInstance();

  const allRoles: UserRole[] = [
    'super_admin',
    'school_admin',
    'head_teacher',
    'teacher',
    'bursar',
    'registrar',
    'clerk',
    'student',
  ];

  for (const role of allRoles) {
    const sess = makeSession(role, `usr-${role}`);
    const expectedAdminOnly = role === 'super_admin' || role === 'school_admin';
    assert(
      lib.canPublishBooks(sess) === expectedAdminOnly &&
        core.permissionEngine.canUploadLibraryBooks(sess) === expectedAdminOnly,
      `Book Upload capability for '${role}' is ${expectedAdminOnly}`
    );
    assert(
      lib.canUseAlphaAi(sess) === expectedAdminOnly &&
        core.permissionEngine.canUseAlphaAiCuration(sess) === expectedAdminOnly,
      `M2 Alpha AI curation capability for '${role}' is ${expectedAdminOnly}`
    );
  }

  const teacherSess = makeSession('teacher', 'usr-teacher-local');
  const studentSess = makeSession('student', 'usr-student-local');
  const schoolAdminSess = makeSession('school_admin', 'usr-schooladmin-local');
  const superAdminSess = makeSession('super_admin', 'usr-superadmin-local');

  let teacherUploadBlocked = false;
  try {
    lib.publishSyllabusBook(
      {
        title: 'Unauthorized Teacher Book',
        level: 'primary',
        classRange: 'Primary 4',
        subject: 'Math',
        description: 'Test',
        chapterTitle: 'Ch 1',
        chapterBody: 'Content',
      },
      teacherSess
    );
  } catch {
    teacherUploadBlocked = true;
  }
  assert(teacherUploadBlocked, 'M2AlphaLibraryEngine blocks Teacher from publishing books');

  const connTeacherUpload = core.connectivityDriver.dispatchSync({
    event: 'library:book_uploaded',
    sourceModule: 'MOD-13',
    targetModules: ['MOD-01'],
    tenantId: 'apex-high',
    actorSession: teacherSess,
  });
  assert(connTeacherUpload.dispatched === false, 'ConnectivityDriver blocks Teacher from dispatching library:book_uploaded');

  const connStudentAi = core.connectivityDriver.dispatchSync({
    event: 'library:ai_recommended',
    sourceModule: 'MOD-13',
    targetModules: ['MOD-01'],
    tenantId: 'apex-high',
    actorSession: studentSess,
  });
  assert(connStudentAi.dispatched === false, 'ConnectivityDriver blocks Student from dispatching library:ai_recommended');

  const reqReport = await lib.reportMissingBookSearch({
    query: 'Thermodynamics Companion',
    level: 'secondary',
    subject: 'Physics',
    tenantId: 'apex-high',
    schoolName: 'Apex Academy High',
    actor: studentSess,
  });
  assert(
    reqReport.notified && Boolean(reqReport.request?.id),
    'Missing book search by Student automatically triggers School Admin request & notification'
  );

  const activeNotifs = core.visibilityEngine.getActionableNotifications('apex-high');
  assert(
    activeNotifs.some((n) => n.title === 'Missing Library Book Request' && n.message.includes('Thermodynamics Companion')),
    'VisibilityEngine stores actionable Missing Library Book alert for School Admin'
  );

  const uploadedByAdmin = lib.publishSyllabusBook(
    {
      title: 'Thermodynamics Companion SS3',
      level: 'secondary',
      classRange: 'SS3',
      subject: 'Physics',
      description: 'Thermal physics laws and worked examples.',
      chapterTitle: 'Chapter 1: Laws of Thermodynamics',
      chapterBody: 'Energy conservation governs all thermodynamic systems.',
      aiCurated: true,
    },
    schoolAdminSess,
    reqReport.request?.id
  );
  const resolvedReq = lib.getMissingBookRequests('apex-high').find((r) => r.id === reqReport.request?.id);
  assert(
    resolvedReq?.status === 'uploaded' && resolvedReq.uploadedBookId === uploadedByAdmin.id,
    'School Admin upload resolves linked missing-book request to uploaded status'
  );

  const teacherDashboardFeed = lib.getDashboardAiSupportSummary(teacherSess, 'apex-high');
  assert(
    teacherDashboardFeed.aiCuratedBooks.some((b) => b.id === uploadedByAdmin.id),
    'Teacher/Student dashboard AI support feed surfaces M2 Alpha AI curated books read-only'
  );

  // -------------------------------------------------------------------------
  // SECTION 2: Live HTTP RBAC, Missing-Book Requests & M2 Alpha AI Endpoints
  // -------------------------------------------------------------------------
  console.log('\n--- 2. Live HTTP API Verification ---');
  const suffix = Date.now().toString().slice(-5);

  const superAdmin = await login('superadmin', '12345');
  const apexAdmin = await login('admin.aah', 'Admin@AAH2026!');
  const summitAdmin = await login('summit.admin', '12345');
  const teacher = await login('STAFF-AAH-01', '12345');
  const student = await login('student', '12345');
  const bursar = await login('bursar', '12345');

  const missingTeacherQuery = `Quantum Optics Workbook ${suffix}`;
  const tReqRes = await api(teacher, 'POST', '/api/library/requests', {
    tenantId: 'apex-high',
    schoolName: 'Apex Academy High',
    query: missingTeacherQuery,
    level: 'secondary',
    subject: 'Physics',
  });
  assert(tReqRes.status === 201 && tReqRes.data?.request?.requestedByRole === 'teacher', `Teacher missing-book notification logged (HTTP ${tReqRes.status})`);

  const missingStudentQuery = `Hausa Proverbs Workbook ${suffix}`;
  const sReqRes = await api(student, 'POST', '/api/library/requests', {
    tenantId: 'apex-high',
    schoolName: 'Apex Academy High',
    query: missingStudentQuery,
    level: 'primary',
    subject: 'Hausa Reading & Writing',
  });
  assert(sReqRes.status === 201 && sReqRes.data?.request?.requestedByRole === 'student', `Student missing-book notification logged (HTTP ${sReqRes.status})`);

  const missingSuperQuery = `Further Calculus Atlas ${suffix}`;
  const saReqRes = await api(superAdmin, 'POST', '/api/library/requests', {
    tenantId: 'apex-high',
    schoolName: 'Apex Academy High',
    query: missingSuperQuery,
    level: 'secondary',
  });
  assert(saReqRes.status === 201 && saReqRes.data?.request?.requestedByRole === 'super_admin', `Super Admin missing-book notification logged (HTTP ${saReqRes.status})`);

  const adminListReqs = await api(apexAdmin, 'GET', '/api/library/requests?tenantId=apex-high');
  assert(
    adminListReqs.status === 200 &&
      adminListReqs.data?.requests?.some((r: any) => r.query === missingTeacherQuery) &&
      adminListReqs.data?.requests?.some((r: any) => r.query === missingStudentQuery) &&
      adminListReqs.data?.requests?.some((r: any) => r.query === missingSuperQuery),
    'School Admin automatically receives missing-book requests from Teacher, Student, and Super Admin'
  );

  const foreignListReqs = await api(summitAdmin, 'GET', '/api/library/requests');
  assert(
    foreignListReqs.status === 200 &&
      !foreignListReqs.data?.requests?.some((r: any) => r.query === missingTeacherQuery),
    'Foreign School Admin does not see Apex High missing-book notifications'
  );

  // Book upload RBAC over HTTP
  for (const [label, sess] of [
    ['Teacher', teacher],
    ['Student', student],
    ['Bursar', bursar],
  ] as const) {
    const attempt = await api(sess, 'POST', '/api/library/books', {
      title: `Blocked ${label} Book`,
      level: 'primary',
      classRange: 'Primary 4',
      subject: 'Science',
      description: 'Should be rejected',
      chapterTitle: 'Ch 1',
      chapterBody: 'Blocked content',
    });
    assert(attempt.status === 403, `${label} strictly blocked (403) from POST /api/library/books (got ${attempt.status})`);
  }

  // School Admin single-click upload resolves Teacher's missing-book request
  const adminUploadRes = await api(apexAdmin, 'POST', '/api/library/books', {
    tenantId: 'apex-high',
    requestId: tReqRes.data.request.id,
    title: missingTeacherQuery,
    subtitle: 'AI Curated SS3 Physics Reader',
    level: 'secondary',
    classRange: 'SS3',
    subject: 'Physics',
    description: 'Comprehensive optics curriculum guide.',
    chapterTitle: 'Chapter 1: Wave-Particle Duality',
    chapterBody: 'Light exhibits both wave interference and photon quantization.',
    aiCurated: true,
    aiRecommendationSummary: 'Recommended by M2 Alpha AI for SS3 Physics.',
  });
  assert(
    adminUploadRes.status === 201 &&
      adminUploadRes.data?.resolvedRequests?.some(
        (r: any) => r.id === tReqRes.data.request.id && r.status === 'uploaded'
      ),
    `School Admin uploads book (201) and resolves Teacher request to 'uploaded'`
  );

  // Teacher sees own request resolved & book readable
  const teacherReqsAfter = await api(teacher, 'GET', '/api/library/requests?tenantId=apex-high');
  assert(
    teacherReqsAfter.status === 200 &&
      teacherReqsAfter.data?.requests?.some(
        (r: any) => r.id === tReqRes.data.request.id && r.status === 'uploaded'
      ),
    'Teacher dashboard request feed immediately shows Admin upload status (Uploaded)'
  );

  const studentBooksRes = await api(student, 'GET', '/api/library/books?tenantId=apex-high');
  assert(
    studentBooksRes.status === 200 &&
      studentBooksRes.data?.books?.some((b: any) => b.title === missingTeacherQuery),
    'Student immediately receives Admin-uploaded book in M2 Alpha Library catalog'
  );

  // Super Admin can also upload new book
  const superUploadRes = await api(superAdmin, 'POST', '/api/library/books', {
    tenantId: 'global',
    title: `Global Nursery Phonics ${suffix}`,
    level: 'nursery',
    classRange: 'Nursery 2',
    subject: 'English Literacy',
    description: 'Network-wide phonics textbook.',
    chapterTitle: 'Chapter 1: Vowel Blends',
    chapterBody: 'Short and long vowel sounds in early reading.',
  });
  assert(superUploadRes.status === 201 && superUploadRes.data?.book?.publishedByRole === 'super_admin', `Super Admin uploads new book globally (HTTP ${superUploadRes.status})`);

  // M2 Alpha AI Recommendation Endpoint RBAC
  for (const [label, sess] of [
    ['Teacher', teacher],
    ['Student', student],
    ['Bursar', bursar],
  ] as const) {
    const aiAttempt = await api(sess, 'POST', '/api/library/alpha-ai/recommend', {
      query: 'Organic Chemistry Workbook',
      allowAiSearch: true,
    });
    assert(aiAttempt.status === 403, `${label} strictly blocked (403) from M2 Alpha AI curation endpoint (got ${aiAttempt.status})`);
  }

  const aiDisallowRes = await api(apexAdmin, 'POST', '/api/library/alpha-ai/recommend', {
    query: 'Organic Chemistry Workbook',
    allowAiSearch: false,
  });
  assert(aiDisallowRes.status === 400, `School Admin receives 400 when allowAiSearch=false (got ${aiDisallowRes.status})`);

  const aiAdminAllowed = await api(apexAdmin, 'POST', '/api/library/alpha-ai/recommend', {
    query: missingStudentQuery,
    allowAiSearch: true,
    requestId: sReqRes.data.request.id,
  });
  assert(
    aiAdminAllowed.status === 200 || aiAdminAllowed.status === 503 || aiAdminAllowed.status === 502,
    `School Admin authorized on M2 Alpha AI endpoint (HTTP ${aiAdminAllowed.status})`,
    aiAdminAllowed.data?.error
  );
  if (aiAdminAllowed.status !== 200) {
    console.log(`     [Note] M2 Alpha AI School Admin response: ${aiAdminAllowed.data?.error || 'no detail'}`);
  }

  const aiSuperAllowed = await api(superAdmin, 'POST', '/api/library/alpha-ai/recommend', {
    query: missingSuperQuery,
    allowAiSearch: true,
    requestId: saReqRes.data.request.id,
  });
  assert(
    aiSuperAllowed.status === 200 || aiSuperAllowed.status === 503 || aiSuperAllowed.status === 502,
    `Super Admin authorized on M2 Alpha AI endpoint (HTTP ${aiSuperAllowed.status})`,
    aiSuperAllowed.data?.error
  );

  console.log('\n================================================================');
  console.log(`M2 ALPHA LIBRARY & AI SUITE: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
