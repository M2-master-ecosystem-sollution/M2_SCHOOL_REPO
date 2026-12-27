/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Verification Suite: M2 Alpha Library (MOD-13) & Universal Module Updates (MOD-01..MOD-13)
 */

import { CoreApplicationEngine } from '../src/core/application-engine';
import { M2AlphaLibraryEngine } from '../src/core/library-engine';
import { AppUpdateEngine } from '../src/core/app-update-engine';
import { ModuleId, UserRole, UserSession } from '../src/core/types';

async function runVerification() {
  console.log('=================================================================');
  console.log('M2 SCHOOLS — ALPHA LIBRARY & UNIVERSAL MODULE UPDATE VERIFICATION');
  console.log('=================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, label: string, detail?: string) {
    if (condition) {
      passed++;
      console.log(`  [PASS] ${label}`);
      if (detail) console.log(`         -> ${detail}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${label}`);
      if (detail) console.error(`         -> ${detail}`);
      process.exitCode = 1;
    }
  }

  const core = CoreApplicationEngine.getInstance();
  const lib = M2AlphaLibraryEngine.getInstance();
  const updater = AppUpdateEngine.getInstance();

  const roles: UserRole[] = [
    'super_admin',
    'school_admin',
    'head_teacher',
    'teacher',
    'bursar',
    'registrar',
    'clerk',
    'student',
  ];

  // 1. Role Access Matrix for MOD-13 (M2 Alpha Library)
  console.log('--- SECTION 1: M2 Alpha Library (MOD-13) Universal Role Access ---');
  for (const role of roles) {
    const mockSession: UserSession = {
      id: `test-${role}`,
      username: role,
      fullName: `Test ${role}`,
      email: `${role}@m2schools.edu`,
      role,
      tenantId: role === 'super_admin' ? 'system' : 'apex-high',
      allowedTenantIds: ['apex-high'],
    };
    const allowed = core.permissionEngine.canAccessModule('MOD-13', mockSession, 'apex-high');
    assert(allowed, `Role '${role}' has full access to MOD-13 (M2 Alpha Library)`);
  }

  // 2. Syllabus Content Verification (Nursery, Primary, Secondary)
  console.log('\n--- SECTION 2: Nursery, Primary & Secondary Syllabus Books ---');
  const nurseryBooks = lib.getBooksByLevel('nursery');
  const primaryBooks = lib.getBooksByLevel('primary');
  const secondaryBooks = lib.getBooksByLevel('secondary');

  assert(nurseryBooks.length >= 5, `Nursery syllabus contains diverse books including English & Hausa literacy`, `Count: ${nurseryBooks.length}`);
  assert(primaryBooks.length >= 6, `Primary syllabus contains diverse books including English & Hausa literacy`, `Count: ${primaryBooks.length}`);
  assert(secondaryBooks.length >= 7, `Secondary syllabus contains diverse books including English & Hausa literacy`, `Count: ${secondaryBooks.length}`);

  for (const lvl of ['nursery', 'primary', 'secondary'] as const) {
    const levelBooks = lib.getBooksByLevel(lvl);
    const hasEnglishRW = levelBooks.some((b) => b.subject.toLowerCase().includes('english'));
    const hasHausaRW = levelBooks.some((b) => b.subject.toLowerCase().includes('hausa'));
    assert(hasEnglishRW && hasHausaRW, `Level '${lvl}' includes both English and Hausa reading & writing books`);
  }

  const allHaveChapters = lib.getAllBooks().every((b) => b.chapters.length > 0 && b.chapters[0].content.length > 0);
  assert(allHaveChapters, 'All syllabus textbooks contain structured readable chapters & content');

  const physicsMatches = lib.searchBooks('Physics', 'secondary');
  assert(physicsMatches.length >= 1 && physicsMatches[0].level === 'secondary', 'Search & level filter returns accurate syllabus textbooks');

  // Bookmark & Reading Progress
  const prog1 = lib.toggleBookmark('test-student', nurseryBooks[0].id);
  assert(prog1.isBookmarked === true, 'Bookmark persistence toggles cleanly for readers');
  const prog2 = lib.markChapterRead('test-student', nurseryBooks[0].id, 0, nurseryBooks[0].chapters[0].id, true);
  assert(prog2.completedChapterIds.includes(nurseryBooks[0].chapters[0].id), 'Chapter completion reading progress records accurately');

  // Educator Syllabus Book Publishing
  const superSession: UserSession = {
    id: 'usr-super-1',
    username: 'superadmin',
    fullName: 'Global Super Admin',
    email: 'super@m2schools.edu',
    role: 'super_admin',
    tenantId: 'system',
    allowedTenantIds: ['apex-high'],
  };

  const published = lib.publishSyllabusBook(
    {
      title: 'Primary Civic Education Reader',
      level: 'primary',
      classRange: 'Primary 4',
      subject: 'Civic Education',
      description: 'Community values and citizenship principles.',
      chapterTitle: 'Chapter 1: Good Citizenship',
      chapterBody: 'Respecting school rules and helping neighbors builds a strong community.\nAlways speak honestly and care for shared property.',
    },
    superSession
  );
  assert(Boolean(lib.getBookById(published.id)), 'Authorized roles can publish new syllabus books into M2 Alpha Library');

  // 3. Universal Module Update Support Across ALL 13 Active Modules
  console.log('\n--- SECTION 3: Universal Module Updates (MOD-01..MOD-08, MOD-10..MOD-14) ---');
  const availablePkgs = updater.getAvailableUpdates();
  assert(availablePkgs.length === 13, 'Every active module has a certified signed update package ready', `Packages: ${availablePkgs.length}`);

  const allModulesBefore = core.moduleRegistry.getAllModules();
  assert(allModulesBefore.length === 13, 'ModuleRegistryEngine tracks all 13 active modules', `Modules: ${allModulesBefore.length}`);

  // Update MOD-13 directly and verify version bump + recovery point + rollback
  const mod13Before = core.moduleRegistry.getModule('MOD-13')!.version;
  const mod13Update = await updater.applyLiveUpdateToModule('MOD-13', superSession);
  const mod13After = core.moduleRegistry.getModule('MOD-13')!.version;
  assert(
    mod13Update.success && mod13After !== mod13Before,
    `MOD-13 receives verified live update cleanly (${mod13Before} -> ${mod13After})`
  );

  // Batch update all 13 modules
  const batchRes = await updater.updateAllModules(superSession);
  assert(batchRes.updatedCount === 13, 'Batch Update All Modules upgrades every active module successfully', `Updated: ${batchRes.updatedCount}`);

  // Rollback most recent update cleanly
  const latestHistory = updater.getUpdateHistory()[0];
  const rollbackRes = await updater.rollbackUpdate(latestHistory.id, superSession);
  assert(
    rollbackRes.success && core.moduleRegistry.getModule(latestHistory.moduleId as ModuleId)?.version === latestHistory.previousVersion,
    `Rollback restores previous module version (${latestHistory.previousVersion}) cleanly`
  );

  console.log('\n=================================================================');
  console.log(`VERIFICATION SUMMARY: ${passed} / ${passed + failed} TESTS PASSED`);
  console.log('=================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runVerification().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
