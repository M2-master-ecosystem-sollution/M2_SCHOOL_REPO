/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Verification Suite: M2 Schools — Universal Role Dashboard Engine (V1.0)
 */

import fs from 'node:fs';
import path from 'node:path';
import { UserPermissionEngine } from '../src/core/permission-engine.ts';
import { getRoleSkinTheme } from '../src/core/theme-skins.ts';
import { getSkinVisualTokens } from '../src/modules/dashboard/universal/M2DashboardPrimitives.tsx';

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function check(name: string, passed: boolean, detail: string) {
  results.push({ name, passed, detail });
  const mark = passed ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name} — ${detail}`);
}

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

// 1. All 10 required universal components exported
const universalIndex = read('src/modules/dashboard/universal/index.ts');
const requiredComponents = [
  'M2RoleDashboardEngine',
  'M2DashboardHeader',
  'M2WelcomeCard',
  'M2StatisticsGrid',
  'M2QuickActions',
  'M2RecentActivities',
  'M2NotificationPanel',
  'M2RoleNavigation',
  'M2DashboardWidgets',
  'M2UniversalIconSystem',
];
for (const name of requiredComponents) {
  check(
    `Universal Export: ${name}`,
    universalIndex.includes(name),
    universalIndex.includes(name) ? 'Exported from universal/index.ts' : 'Missing export'
  );
}

// 2. DashboardModule dispatches all 6 independent roles + preserved 2 roles
const dashboardModule = read('src/modules/dashboard/DashboardModule.tsx');
const roleDispatches: Array<[string, string]> = [
  ["case 'super_admin':", 'SuperAdminDashboard'],
  ["case 'school_admin':", 'SchoolAdminDashboard'],
  ["case 'teacher':", 'TeacherDashboard'],
  ["case 'student':", 'StudentDashboardView'],
  ["case 'bursar':", 'BursarDashboard'],
  ["case 'clerk':", 'ClerkDashboard'],
  ["case 'head_teacher':", 'HeadTeacherDashboard'],
  ["case 'registrar':", 'RegistrarDashboard'],
];
for (const [roleCase, comp] of roleDispatches) {
  const caseIdx = dashboardModule.indexOf(roleCase);
  const compIdx = caseIdx >= 0 ? dashboardModule.indexOf(comp, caseIdx) : -1;
  const ok = caseIdx >= 0 && compIdx > caseIdx && compIdx - caseIdx < 160;
  check(
    `Role Dispatch: ${roleCase}`,
    ok,
    ok ? `Dispatches independently to <${comp} />` : `Missing or redirected dispatch for ${comp}`
  );
}

// 3. Each of the 6 role dashboards uses M2RoleDashboardEngine
const upgradedFiles = [
  'src/modules/dashboard/components/SuperAdminDashboard.tsx',
  'src/modules/dashboard/components/SchoolAdminDashboard.tsx',
  'src/modules/dashboard/components/TeacherDashboard.tsx',
  'src/modules/dashboard/components/StudentDashboardView.tsx',
  'src/modules/dashboard/components/BursarDashboard.tsx',
  'src/modules/dashboard/components/ClerkDashboard.tsx',
];
for (const file of upgradedFiles) {
  const src = read(file);
  check(
    `Uses M2RoleDashboardEngine: ${path.basename(file)}`,
    src.includes('<M2RoleDashboardEngine'),
    src.includes('<M2RoleDashboardEngine') ? 'Integrated' : 'Missing wrapper'
  );
}

// 4. Preserved data-testids & useBackLayer hooks
const studentSrc = read('src/modules/dashboard/components/StudentDashboardView.tsx');
for (const tid of [
  'student-open-fee-receipt-btn',
  'student-pay-online-btn',
  'student-attendance-kpi',
  'student-print-report-card-btn',
]) {
  check(`Preserved testId: ${tid}`, studentSrc.includes(tid), studentSrc.includes(tid) ? 'Intact' : 'Missing');
}

const schoolAdminSrc = read('src/modules/dashboard/components/SchoolAdminDashboard.tsx');
for (const tid of [
  'school-admin-configure-classes-btn',
  'school-admin-toggle-teacher-reg',
  'school-admin-toggle-student-reg',
]) {
  check(`Preserved testId: ${tid}`, schoolAdminSrc.includes(tid), schoolAdminSrc.includes(tid) ? 'Intact' : 'Missing');
}
check(
  'SchoolAdmin excludes denied MOD-07',
  !schoolAdminSrc.includes("onNavigateToModule('MOD-07')"),
  !schoolAdminSrc.includes("onNavigateToModule('MOD-07')")
    ? 'No unauthorized MOD-07 link'
    : 'Found forbidden MOD-07 navigation'
);

const superAdminSrc = read('src/modules/dashboard/components/SuperAdminDashboard.tsx');
const hasBatchLayer = superAdminSrc.includes('superadmin-inspect-batch-modal');
const hasFeeLayer = superAdminSrc.includes('superadmin-inspect-fee-audit-modal');
check(
  'SuperAdmin preserves both useBackLayer hooks',
  superAdminSrc.includes('useBackLayer') && hasBatchLayer && hasFeeLayer,
  hasBatchLayer && hasFeeLayer ? 'Both modal back layers intact' : 'Missing back layer hook'
);
check(
  'SuperAdmin wires live /api/admin/platform-overview',
  superAdminSrc.includes('/api/admin/platform-overview'),
  superAdminSrc.includes('/api/admin/platform-overview') ? 'Wired' : 'Not wired'
);

// 5. Server platform-overview endpoint security & real DatabaseHealthStatus fields
const serverSrc = read('server.ts');
check(
  'Server /api/admin/platform-overview guarded by requireSuperAdmin',
  serverSrc.includes("app.get('/api/admin/platform-overview', requireSuperAdmin"),
  'Super Admin auth guard verified'
);
check(
  'Server /api/admin/platform-overview uses DatabaseHealthStatus.activeEngine',
  serverSrc.includes('databaseMode: database.activeEngine') && serverSrc.includes('database.status'),
  'Matches src/db/health.ts contract'
);

// 6. Skin switching invariance (structure identical across all 4 skin palettes)
const skinRoles = ['super_admin', 'school_admin', 'teacher', 'student', 'bursar', 'clerk'] as const;
const baseKeys = Object.keys(getSkinVisualTokens(getRoleSkinTheme('school_admin'))).sort().join(',');
let allSkinsValid = true;
for (const r of skinRoles) {
  const skin = getRoleSkinTheme(r);
  const keys = Object.keys(getSkinVisualTokens(skin)).sort().join(',');
  if (keys !== baseKeys) {
    allSkinsValid = false;
  }
}
check(
  'Skin switching invariance across all 6 roles',
  allSkinsValid,
  allSkinsValid ? 'Identical visual token contract for red, blue, purple, yellow skins' : 'Mismatch in token keys'
);

// 7. RBAC & tenant isolation verification
const perm = UserPermissionEngine.getInstance();
check(
  'RBAC: super_admin cannot record student operational fees',
  !perm.hasPermission('super_admin', 'finance:write'),
  'super_admin remains read-only on fees'
);
check(
  'RBAC: teacher & student cannot write fees',
  !perm.hasPermission('teacher', 'finance:write') && !perm.hasPermission('student', 'finance:write'),
  'Teacher and Student read-only on fees'
);
check(
  'RBAC: school_admin retains authoritative finance:write',
  perm.hasPermission('school_admin', 'finance:write'),
  'Preserved existing canonical RBAC (conflict with prompt noted in report)'
);

const failed = results.filter((r) => !r.passed);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length > 0) {
  process.exit(1);
}
