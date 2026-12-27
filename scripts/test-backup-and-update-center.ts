/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Comprehensive Test Suite for:
 * M2 CMD — UNIVERSAL APP BACKUP, UPDATE CENTER & INDEPENDENT MODULE MANAGEMENT
 * 
 * Sections Tested:
 * A. Backup Center (Full ZIP generation, SHA-256 integrity, sensitive secret exclusion, restore, corruption rejection)
 * B. Update Center (Package validation, invalid signature rejection, dependency checking, rollback, installation)
 * C. Module Management (Real deduplicated inventory, display rename, export, replacement, protected uninstall, restore)
 * D. Security & Separation (Super Admin school-data restriction, non-admin denial, ZIP path traversal protection, audit logs)
 * E. Regression & System Integrity
 */

import assert from 'node:assert';
import JSZip from 'jszip';
import { AppBackupEngine } from '../src/core/app-backup-engine';
import { AppUpdateEngine } from '../src/core/app-update-engine';
import { ModuleLifecycleEngine } from '../src/core/module-lifecycle-engine';
import { ModuleRegistryEngine } from '../src/core/module-registry';
import { UserPermissionEngine } from '../src/core/permission-engine';
import { UniversalReferenceGenerator } from '../src/core/reference-engine';
import { SecurityAuditEngine } from '../src/core/audit-engine';
import { AcademicEngine } from '../src/core/academic-engine';
import { CentralDataEngine } from '../src/core/data-engine';
import { UserRole, UserSession } from '../src/core/types';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function check(condition: boolean, testName: string, detail?: string) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ [PASS] ${testName}`);
    passedTests++;
  } else {
    console.error(`  ❌ [FAIL] ${testName}${detail ? ` -> ${detail}` : ''}`);
    failedTests++;
  }
}

async function runBackupAndUpdateTestSuite() {
  console.log('========================================================================');
  console.log('M2 CMD — UNIVERSAL APP BACKUP, UPDATE CENTER & MODULE MANAGEMENT AUDIT');
  console.log('Mode: DEVELOP ONLY (Deployment Strictly Prohibited)');
  console.log('========================================================================\n');

  const backupEngine = AppBackupEngine.getInstance();
  const updateEngine = AppUpdateEngine.getInstance();
  const lifecycleEngine = ModuleLifecycleEngine.getInstance();
  const registry = ModuleRegistryEngine.getInstance();
  const permEngine = UserPermissionEngine.getInstance();
  const refGen = UniversalReferenceGenerator.getInstance();
  const auditEngine = SecurityAuditEngine.getInstance();
  const academicEngine = AcademicEngine.getInstance();
  const dataEngine = CentralDataEngine.getInstance();

  const superAdminSession: UserSession = {
    id: 'user-superadmin-001',
    username: 'superadmin',
    email: 'superadmin@m2schools.system',
    fullName: 'Global System Super Admin',
    role: 'super_admin',
    tenantId: 'system',
    allowedTenantIds: ['apex-high', 'beacon-prep'],
    expiresAt: Date.now() + 3600000,
  };

  const schoolAdminSession: UserSession = {
    id: 'user-admin-apex',
    username: 'admin.evelyn',
    email: 'e.vance@apexacademy.edu',
    fullName: 'Dr. Evelyn Vance',
    role: 'school_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    expiresAt: Date.now() + 3600000,
  };

  const teacherSession: UserSession = {
    id: 'user-teacher-01',
    username: 'teacher.shehu',
    email: 'shehu@apexacademy.edu',
    fullName: 'Malam Shehu Umar',
    role: 'teacher',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    expiresAt: Date.now() + 3600000,
  };

  const studentSession: UserSession = {
    id: 'user-std-01',
    username: 'AAH-2024-001',
    email: 'aah-2024-001@apexacademy.edu',
    fullName: 'Amara Okafor',
    role: 'student',
    studentId: 'stu-AAH-101',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
    expiresAt: Date.now() + 3600000,
  };

  // =========================================================================
  // SECTION A: M2 APP BACKUP CENTER
  // =========================================================================
  console.log('--- SECTION A: M2 APP BACKUP CENTER ---');

  // A1: Full Application Backup Generation as ZIP
  const fullBackupRes = await backupEngine.createFullApplicationBackup(superAdminSession, {
    filename: 'm2school.zip',
    displayName: 'Automated Test Full Application Backup',
    encryptDb: false,
    notes: 'Audit test backup package',
  });

  check(fullBackupRes.success, 'Full application backup generation succeeded');
  check(fullBackupRes.record.filename === 'm2school.zip', 'Archive default filename is m2school.zip');
  check(fullBackupRes.record.id.startsWith('M2-BKP-') && fullBackupRes.record.id !== 'M2-BKP-000001', `Public ID prefix matches M2-BKP- standard with unique sequence (${fullBackupRes.record.id})`);
  check(fullBackupRes.record.sizeBytes > 1000, 'Archive size is non-trivial (>1KB)');
  check(fullBackupRes.record.sha256Checksum.length === 64, 'SHA-256 checksum has exact 64-hex length');

  // A2: Inspect ZIP Archive Contents & Sensitive Data Exclusion
  const zip = await JSZip.loadAsync(fullBackupRes.zipBuffer);
  const files = Object.keys(zip.files);
  check(files.includes('manifests/modules.json'), 'ZIP archive contains module registry manifest');
  check(files.includes('config/app-config.template.json'), 'ZIP archive contains application config template');
  check(files.includes('database/schema-metadata.json'), 'ZIP archive contains database schema metadata');
  check(files.includes('database/data-export.json'), 'ZIP archive contains sanitized database/data-export.json');
  check(files.some((f) => f.startsWith('source/src/') && f.endsWith('App.tsx')), 'ZIP archive includes actual /src/ application source files');
  check(files.includes('backup-manifest.json'), 'ZIP archive contains root backup-manifest.json');
  check(files.includes('package.json'), 'ZIP archive contains package descriptor');

  // Verify Sensitive Data Exclusion
  const hasNodeModules = files.some((f) => f.includes('node_modules'));
  const hasGit = files.some((f) => f.includes('.git'));
  const hasEnv = files.some((f) => /(^|\/)\.env($|\.)/i.test(f));
  check(!hasNodeModules, 'Sensitive Exclusion: node_modules strictly excluded from backup');
  check(!hasGit, 'Sensitive Exclusion: .git repository strictly excluded from backup');
  check(!hasEnv, 'Sensitive Exclusion: .env secrets file strictly excluded from backup');

  const manifestStr = await zip.file('backup-manifest.json')?.async('string');
  const parsedManifest = JSON.parse(manifestStr || '{}');
  check(parsedManifest.sensitiveDataExcluded === true, 'Manifest explicitly certifies sensitiveDataExcluded: true');

  const dataExportStr = await zip.file('database/data-export.json')?.async('string');
  const hasLeakageInExport = /passwordHash|"salt":|"sessionToken":|"password":/i.test(dataExportStr || '');
  check(!hasLeakageInExport, 'Sensitive Exclusion: database/data-export.json omits password hashes, salts, and session tokens');

  // A3: Backup Integrity Verification
  const integrity = backupEngine.verifyBackupIntegrity(fullBackupRes.record.id);
  check(integrity.valid === true, 'Cryptographic integrity verification passed for newly created archive');

  // A4: Rename Backup Display Name
  const renameSuccess = backupEngine.renameBackup(
    fullBackupRes.record.id,
    'Renamed Master Archive 2026',
    superAdminSession
  );
  check(renameSuccess, 'Backup rename call succeeded');
  const renamedRecord = backupEngine.getBackup(fullBackupRes.record.id);
  check(renamedRecord?.displayName === 'Renamed Master Archive 2026', 'Display name updated while internal ID preserved');

  // A5: Genuine Application Restoration & Recovery Point Rollback
  const mod03Before = registry.getModule('MOD-03')!;
  const origMod03Name = mod03Before.displayName || mod03Before.currentName;
  registry.setDisplayName('MOD-03', 'Temp Modified Academics', superAdminSession, 'system');
  check(registry.getModule('MOD-03')?.displayName === 'Temp Modified Academics', 'Pre-restore module state modified for genuine restore verification');

  const restoreRes = await backupEngine.restoreBackup(fullBackupRes.record.id, superAdminSession, true);
  check(restoreRes.success, 'Application restore from backup succeeded');
  check(restoreRes.recoveryPointId.startsWith('rec-point-'), 'Automated pre-restoration recovery point generated');
  check(restoreRes.restoredModulesCount >= 11 && registry.getModule('MOD-03')?.displayName === origMod03Name, 'Genuine ZIP restore reverted MOD-03 state from archive manifest');

  const rollbackPointRes = await backupEngine.rollbackToRecoveryPoint(restoreRes.recoveryPointId, superAdminSession);
  check(rollbackPointRes.success && registry.getModule('MOD-03')?.displayName === 'Temp Modified Academics', 'Recovery point rollback restored pre-restore state cleanly');
  registry.setDisplayName('MOD-03', origMod03Name, superAdminSession, 'system');

  // A6: Rejection of Unconfirmed or Corrupted Restore
  let unconfirmedBlocked = false;
  try {
    await backupEngine.restoreBackup(fullBackupRes.record.id, superAdminSession, false); // confirmed: false
  } catch (err: any) {
    unconfirmedBlocked = true;
  }
  check(unconfirmedBlocked, 'Safety Guard: Unconfirmed restoration attempt strictly rejected');

  // A7: Corrupted Archive Rejection
  const corruptRecord = {
    ...fullBackupRes.record,
    id: 'M2-BKP-CORRUPT',
    sha256Checksum: 'invalid_corrupted_checksum_00000000000000000000000000000000000000',
  };
  (backupEngine as any).backups.set('M2-BKP-CORRUPT', corruptRecord);
  (backupEngine as any).zipBuffers.set('M2-BKP-CORRUPT', fullBackupRes.zipBuffer);

  let corruptBlocked = false;
  try {
    await backupEngine.restoreBackup('M2-BKP-CORRUPT', superAdminSession, true);
  } catch (err: any) {
    corruptBlocked = true;
  }
  check(corruptBlocked, 'Safety Guard: Corrupted archive restoration strictly blocked by integrity check');

  // =========================================================================
  // SECTION B: M2 UPDATE CENTER
  // =========================================================================
  console.log('\n--- SECTION B: M2 UPDATE CENTER ---');

  // B1: Receive Authorized Update Packages
  const availableUpdates = updateEngine.getAvailableUpdates();
  check(availableUpdates.length >= 3, 'Update Center populated with authorized packages from M2 Master');
  const academicUpdate = availableUpdates.find((u) => u.moduleId === 'MOD-03');
  check(!!academicUpdate, 'Authorized update package exists for MOD-03');
  check(Boolean(academicUpdate?.id.startsWith('M2-UPD-')), 'Public ID prefix matches M2-UPD- standard');

  // B2: Package Validation (Signature & Checksums)
  const validation = updateEngine.validatePackage(academicUpdate!);
  check(validation.valid === true, 'Update package passes cryptographic signature and checksum validation');
  check(validation.signatureValid === true, 'RSA/SHA-256 signature confirmed authentic');
  check(validation.checksumValid === true, 'Package SHA-256 checksum confirmed authentic');
  check(validation.dependenciesSatisfied === true, 'All package dependencies are satisfied');

  // B3: Invalid Signature Rejection
  const forgedPackage = {
    ...academicUpdate!,
    id: 'M2-UPD-FORGED',
    signature: 'forged_fake_signature',
  };
  const forgedValidation = updateEngine.validatePackage(forgedPackage);
  check(!forgedValidation.valid, 'Safety Guard: Package with forged signature rejected');
  check(!forgedValidation.signatureValid, 'Signature flagged as invalid');

  // B4: Missing Dependency Detection
  const brokenDepPackage = {
    ...academicUpdate!,
    id: 'M2-UPD-BROKEN-DEP',
    dependencies: ['MOD-99' as any], // Non-existent module
  };
  const brokenDepValidation = updateEngine.validatePackage(brokenDepPackage);
  check(!brokenDepValidation.valid, 'Safety Guard: Package with missing dependency rejected');
  check(brokenDepValidation.missingDependencies.includes('MOD-99'), 'Missing dependency MOD-99 detected');

  // B5: Package Staging
  const stageRes = updateEngine.stageUpdatePackage(academicUpdate!.id, superAdminSession);
  check(stageRes.success, 'Package staging succeeded');
  check(stageRes.report.valid, 'Staging validation report is green');

  // B6: Atomic Module Update Installation with Automated Recovery Point
  const mod03 = registry.getModule('MOD-03')!;
  const prevVersion = mod03.version;

  const installRes = await updateEngine.installUpdate(academicUpdate!.id, superAdminSession);
  check(installRes.success, 'Module update installation succeeded');
  check(installRes.previousVersion === prevVersion, 'Previous version accurately tracked');
  check(installRes.newVersion === academicUpdate!.toVersion, 'Module upgraded to target version in registry');
  check(installRes.recoveryPointId.startsWith('M2-BKP-'), 'Pre-update recovery point generated automatically');
  check(mod03.version === academicUpdate!.toVersion, 'Module version updated in authoritative registry');

  // B7: One-Click Rollback
  const history = updateEngine.getUpdateHistory();
  check(history.length > 0, 'Update recorded in authoritative update history');
  const latestHistory = history[0];

  const rollbackRes = await updateEngine.rollbackUpdate(latestHistory.id, superAdminSession);
  check(rollbackRes.success, 'One-click update rollback succeeded');
  check(rollbackRes.rolledBackTo === prevVersion, 'Module rolled back to exact previous verified version');
  check(mod03.version === prevVersion, 'Authoritative registry reflects rolled back version');

  // =========================================================================
  // SECTION C: REAL MODULE INVENTORY & LIFECYCLE MANAGEMENT
  // =========================================================================
  console.log('\n--- SECTION C: REAL MODULE INVENTORY & LIFECYCLE (MODULE D & E) ---');

  // C1: Real Module Inventory (Zero duplicates)
  const inventory = lifecycleEngine.getRealModuleInventory();
  check(inventory.length >= 11, 'Authoritative inventory contains all registered modules (MOD-01 through MOD-11)');

  const ids = inventory.map((m) => m.id);
  const uniqueIds = new Set(ids);
  check(ids.length === uniqueIds.size, 'Zero duplicate module registrations detected in inventory');

  const mod10Item = inventory.find((m) => m.id === 'MOD-10');
  check(!!mod10Item, 'MOD-10 (App Backup Center) present in inventory');
  check(mod10Item?.technicalName === 'm2AppBackupCenterService', 'Internal technical name matches m2AppBackupCenterService');
  check(mod10Item?.publicId === 'M2-MOD-10', 'Public ID mapped to M2-MOD-10');

  const mod11Item = inventory.find((m) => m.id === 'MOD-11');
  check(!!mod11Item, 'MOD-11 (Update Center) present in inventory');
  check(mod11Item?.technicalName === 'm2ApplicationUpdateCenterService', 'Internal technical name matches m2ApplicationUpdateCenterService');

  // C2: Action 2: Rename Display Name
  const mod06 = registry.getModule('MOD-06')!;
  const origDisplayName = mod06.displayName || mod06.currentName;
  const renameModRes = lifecycleEngine.renameModuleDisplayName('MOD-06', 'School Bulletins & News', superAdminSession);
  check(renameModRes, 'Module display rename succeeded');
  check(mod06.displayName === 'School Bulletins & News', 'Display name updated in registry');
  check(mod06.technicalName === 'Communication & Messaging', 'Internal technical identifier strictly preserved');

  // Restore original name
  lifecycleEngine.renameModuleDisplayName('MOD-06', origDisplayName, superAdminSession);

  // C3: Action 3: Export Module as ZIP
  const exportRes = await lifecycleEngine.exportModuleAsZip('MOD-08', superAdminSession);
  check(exportRes.success, 'Module ZIP export succeeded');
  check(exportRes.record.filename.includes('mod-08'), 'Export archive filename contains module id');
  check(exportRes.zipBuffer.byteLength > 100, 'Exported module archive contains data');

  // C4: Action 8: Uninstall Safety Guards
  // Guard A: Core infrastructure protection
  let coreUninstallBlocked = false;
  try {
    await lifecycleEngine.uninstallModule('MOD-07', superAdminSession, true);
  } catch (err: any) {
    coreUninstallBlocked = true;
  }
  check(coreUninstallBlocked, 'Safety Guard: Protected core module (MOD-07) cannot be uninstalled');

  // Guard B: Dependency Relationship Protection
  let depUninstallBlocked = false;
  try {
    await lifecycleEngine.uninstallModule('MOD-01', superAdminSession, true); // MOD-01 is required by other modules
  } catch (err: any) {
    depUninstallBlocked = true;
  }
  check(depUninstallBlocked, 'Safety Guard: Cannot uninstall module (MOD-01) required by active downstream modules');

  // Guard C: Safe Uninstall of eligible module
  const mod08 = registry.getModule('MOD-08')!;
  const uninstallRes = await lifecycleEngine.uninstallModule('MOD-08', superAdminSession, true);
  check(uninstallRes.success, 'Eligible module (MOD-08) uninstalled safely');
  check(mod08.status === 'uninstalled', 'Module status marked as uninstalled in registry');
  check(uninstallRes.recoveryPointId.startsWith('M2-BKP-'), 'Automated recovery point generated prior to uninstallation');

  // C5: Action 4: Install Module (Re-activation)
  const installBackRes = lifecycleEngine.installModule('MOD-08', superAdminSession);
  check(installBackRes, 'Module re-installation succeeded');
  check(mod08.status === 'installed', 'Module restored to installed status');

  // C6: Action 9: Verify Module Integrity
  const mod08Integrity = lifecycleEngine.verifyModuleIntegrity('MOD-08');
  check(mod08Integrity.valid, 'Module integrity verification succeeded');
  check(mod08Integrity.dependenciesSatisfied, 'All dependencies confirmed active');

  // C7: Action 10: Inspect Dependencies
  const depInspect = lifecycleEngine.inspectModuleDependencies('MOD-08');
  check(depInspect.dependencies.some((d) => d.id === 'MOD-01'), 'MOD-08 upstream dependencies list includes MOD-01');

  // =========================================================================
  // SECTION D: SECURITY & SUPER ADMIN ACCESS SEPARATION
  // =========================================================================
  console.log('\n--- SECTION D: SECURITY & ACCESS SEPARATION ---');

  // D1: Super Admin Infrastructure Privileges
  check(permEngine.canAccessModule('MOD-10', superAdminSession), 'Super Admin CAN access MOD-10 (App Backup)');
  check(permEngine.canAccessModule('MOD-11', superAdminSession), 'Super Admin CAN access MOD-11 (Update Center)');
  check(permEngine.canAccessModule('MOD-07', superAdminSession), 'Super Admin CAN access MOD-07 (Admin Management)');
  check(permEngine.canAccessModule('MOD-09', superAdminSession), 'Super Admin CAN access MOD-09 (App Tracking)');

  // D2: Super Admin Restricted from School Operational Modules
  check(!permEngine.canAccessModule('MOD-02', superAdminSession), 'Super Admin RESTRICTED from MOD-02 (Student Log & Fees)');
  check(!permEngine.canAccessModule('MOD-03', superAdminSession), 'Super Admin RESTRICTED from MOD-03 (Academics & Broadsheets)');
  check(!permEngine.canAccessModule('MOD-04', superAdminSession), 'Super Admin RESTRICTED from MOD-04 (Admissions)');
  check(!permEngine.canAccessModule('MOD-05', superAdminSession), 'Super Admin RESTRICTED from MOD-05 (Graduation)');
  check(!permEngine.canAccessModule('MOD-08', superAdminSession), 'Super Admin RESTRICTED from MOD-08 (Teacher Directory)');

  // D3: Non-Admin Roles Strictly Denied MOD-10 and MOD-11
  const nonAdminRoles: UserRole[] = ['school_admin', 'teacher', 'student', 'bursar', 'registrar', 'clerk'];
  for (const role of nonAdminRoles) {
    const session = { ...schoolAdminSession, role };
    const canAccessBackup = permEngine.canAccessModule('MOD-10', session);
    const canAccessUpdate = permEngine.canAccessModule('MOD-11', session);
    check(!canAccessBackup && !canAccessUpdate, `Role '${role}' strictly DENIED access to MOD-10 and MOD-11`);
  }

  // D4: Archive Path Traversal Protection
  let traversalDetected = false;
  try {
    AppBackupEngine.sanitizeZipPath('../../etc/passwd');
  } catch (err: any) {
    traversalDetected = true;
  }
  check(traversalDetected, 'Security Guard: ZIP path traversal attack (../../) strictly blocked');

  // D5: Audit Trail Verification
  const auditLogs = await auditEngine.getAuditLogs('system');
  const backupLogged = auditLogs.some((e) => e.action.includes('BACKUP'));
  const updateLogged = auditLogs.some((e) => e.action.includes('UPDATE'));
  check(backupLogged, 'Backup operations logged in authoritative audit trail');
  check(updateLogged, 'Update operations logged in authoritative audit trail');

  // =========================================================================
  // SECTION E: REGRESSION VERIFICATION
  // =========================================================================
  console.log('\n--- SECTION E: REGRESSION VERIFICATION ---');

  // E1: Academic Broadsheet & GP
  const exams = await academicEngine.getExaminations('apex-high');
  check(exams.length > 0, 'Exams list populated');
  const stdDashboard = await academicEngine.getStudentAcademicDashboard('apex-high', 'stu-AAH-101', studentSession);
  check(stdDashboard.success, 'Student dashboard query succeeded');
  check(stdDashboard.totalGp !== undefined && stdDashboard.totalGp > 0, 'Student Total GP calculation intact');

  // E2: School Admin Tenant Operations
  const students = await dataEngine.getStudents('apex-high');
  check(students.length > 0, 'Student records intact (zero data loss from module operations)');

  console.log('\n========================================================================');
  console.log(`TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (TOTAL: ${totalTests})`);
  console.log('========================================================================\n');

  process.exit(failedTests > 0 ? 1 : 0);
}

runBackupAndUpdateTestSuite().catch((err) => {
  console.error('VERIFICATION SUITE FAILED:', err);
  process.exit(1);
});
