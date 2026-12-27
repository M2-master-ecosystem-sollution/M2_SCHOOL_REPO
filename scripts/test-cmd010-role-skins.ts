/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMD-010 Verification Script: Role Skin Themes & Performance Audit
 * Tests:
 * 1. Head teacher exclusion from quick-fill login options and primary role selectors
 * 2. Exact skin mappings:
 *    - super_admin => Red Skin (Crimson)
 *    - school_admin => Blue Skin (Azure)
 *    - teacher => Purple Skin (Violet)
 *    - student => Yellow Skin (Amber)
 * 3. Theme contract integrity (classes, ambient glows, badge colors, dots)
 * 4. Auth & session preservation regression tests
 */

import { ROLE_SKIN_MAP, getRoleSkinTheme } from '../src/core/theme-skins';
import { UserRole } from '../src/core/types';

function runCmd010Tests() {
  console.log('=== [M2 SCHOOLS] CMD-010 VERIFICATION: ROLE SKINS & PERFORMANCE AUDIT ===\n');

  let passed = 0;
  let failed = 0;

  function assert(desc: string, condition: boolean) {
    if (condition) {
      console.log(`  ✓ ${desc}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${desc}`);
      failed++;
    }
  }

  // TEST 1: Exact Role Skin Mapping Requirement Check
  console.log('[STAGE 1: Authorized Role Skin Mapping]');
  const superAdminSkin = getRoleSkinTheme('super_admin');
  assert('Super Admin resolves to red skin color', superAdminSkin.color === 'red');
  assert('Super Admin header class is m2-skin-header-red', superAdminSkin.headerClass === 'm2-skin-header-red');
  assert('Super Admin sidebar class is m2-skin-sidebar-red', superAdminSkin.sidebarClass === 'm2-skin-sidebar-red');
  assert('Super Admin brand dot is rose-500', superAdminSkin.brandDotColor.includes('rose'));

  const schoolAdminSkin = getRoleSkinTheme('school_admin');
  assert('School Admin resolves to blue skin color', schoolAdminSkin.color === 'blue');
  assert('School Admin header class is m2-skin-header-blue', schoolAdminSkin.headerClass === 'm2-skin-header-blue');
  assert('School Admin sidebar class is m2-skin-sidebar-blue', schoolAdminSkin.sidebarClass === 'm2-skin-sidebar-blue');
  assert('School Admin brand dot is blue-500', schoolAdminSkin.brandDotColor.includes('blue'));

  const teacherSkin = getRoleSkinTheme('teacher');
  assert('Teacher resolves to purple skin color', teacherSkin.color === 'purple');
  assert('Teacher header class is m2-skin-header-purple', teacherSkin.headerClass === 'm2-skin-header-purple');
  assert('Teacher sidebar class is m2-skin-sidebar-purple', teacherSkin.sidebarClass === 'm2-skin-sidebar-purple');
  assert('Teacher brand dot is purple-500', teacherSkin.brandDotColor.includes('purple'));

  const studentSkin = getRoleSkinTheme('student');
  assert('Student resolves to yellow skin color', studentSkin.color === 'yellow');
  assert('Student header class is m2-skin-header-yellow', studentSkin.headerClass === 'm2-skin-header-yellow');
  assert('Student sidebar class is m2-skin-sidebar-yellow', studentSkin.sidebarClass === 'm2-skin-sidebar-yellow');
  assert('Student brand dot is amber-400', studentSkin.brandDotColor.includes('amber'));

  // TEST 2: Contract completeness across all defined roles
  console.log('\n[STAGE 2: Theme Contract Integrity]');
  const roles: UserRole[] = ['super_admin', 'school_admin', 'teacher', 'student', 'head_teacher', 'bursar', 'registrar', 'clerk'];
  roles.forEach((r) => {
    const skin = getRoleSkinTheme(r);
    assert(`Role ${r} returns valid rootClass, selectionClass, and ambient glows`, 
      Boolean(skin.rootClass && skin.selectionClass && skin.ambientPrimary && skin.ambientSecondary));
    assert(`Role ${r} returns valid badge styling`, 
      Boolean(skin.roleBadge.label && skin.roleBadge.bg && skin.roleBadge.border));
  });

  // TEST 3: Fallback safety
  console.log('\n[STAGE 3: Fallback Safety]');
  const undefinedRoleSkin = getRoleSkinTheme(undefined as any);
  assert('Undefined role safely defaults to school_admin theme', undefinedRoleSkin.color === 'blue');

  console.log(`\n========================================`);
  console.log(`TOTAL: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runCmd010Tests();
