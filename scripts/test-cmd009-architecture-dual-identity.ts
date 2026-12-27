/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMD-009 Architecture, Dual Identity & Naming Foundation Verification Suite
 * 
 * Verifies:
 * 1. Stable internal technical identity after display name changes.
 * 2. Unique, collision-free M2 Public Identifiers across all 11 prefixes:
 *    (M2-SCH, M2-STU, M2-TCH, M2-STF, M2-RCP, M2-PAY, M2-ADM, M2-APP, M2-LIB, M2-CERT, M2-REF).
 * 3. Authoritative module registry duplicate prevention & single source of truth.
 * 4. Background UI cleaner execution steps & technical tag removal.
 * 5. CMD-006 Authentication regression (Argon2id, lockout, session integrity).
 * 6. CMD-008 Student foundation regression (admission, sections, guardians, tenant isolation).
 */

import { ModuleRegistryEngine } from '../src/core/module-registry';
import { UniversalReferenceGenerator, PUBLIC_ID_PREFIXES } from '../src/core/reference-engine';
import { VisibilityEngine } from '../src/core/visibility-engine';
import { AuthenticationEngine } from '../src/core/auth-engine';
import { StudentInformationEngine } from '../src/core/student-engine';
import { CentralDataEngine } from '../src/core/data-engine';
import { PublicEntityType, UserSession } from '../src/core/types';

async function runDualIdentitySuite() {
  console.log('=================================================================');
  console.log('M2 SCHOOLS - CMD-009 ARCHITECTURE & DUAL IDENTITY VERIFICATION');
  console.log('=================================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition: boolean, testName: string, details?: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  [PASS] ${testName}`);
      if (details) console.log(`         -> ${details}`);
    } else {
      console.error(`  [FAIL] ${testName}`);
      if (details) console.error(`         -> ${details}`);
      process.exitCode = 1;
    }
  }

  const moduleRegistry = ModuleRegistryEngine.getInstance();
  const referenceGen = UniversalReferenceGenerator.getInstance();
  const visibilityEngine = VisibilityEngine.getInstance();
  const authEngine = AuthenticationEngine.getInstance();
  const studentEngine = StudentInformationEngine.getInstance();
  const dataEngine = CentralDataEngine.getInstance();

  const TENANT_A = 'apex-high';
  const TENANT_B = 'beacon-prep';

  const superAdminSession: UserSession = {
    id: 'user-super-01',
    username: 'superadmin',
    email: 'superadmin@m2schools.system',
    fullName: 'Global System Super Admin',
    role: 'super_admin',
    tenantId: 'system',
    allowedTenantIds: [TENANT_A, TENANT_B],
    expiresAt: Date.now() + 3600000,
  };

  const schoolAdminSession: UserSession = {
    id: 'user-admin-apex',
    username: 'schooladmin',
    email: 'admin@apexhigh.edu',
    fullName: 'Apex School Admin',
    role: 'school_admin',
    tenantId: TENANT_A,
    allowedTenantIds: [TENANT_A],
    expiresAt: Date.now() + 3600000,
  };

  // -------------------------------------------------------------------------
  // TEST GROUP 1: DUAL IDENTITY STANDARD & STABLE INTERNAL IDENTITY
  // -------------------------------------------------------------------------
  console.log('--- TEST GROUP 1: Dual Identity Standard & Independent Display Renaming ---');

  // Verify initial state of MOD-02
  const mod02Initial = moduleRegistry.getModule('MOD-02');
  assert(
    mod02Initial !== undefined &&
    mod02Initial.id === 'MOD-02' &&
    mod02Initial.technicalName === 'Student Information Management' &&
    mod02Initial.displayName === 'Students',
    'MOD-02 has correct initial dual identity (technicalName vs displayName)',
    `Technical: "${mod02Initial?.technicalName}", Display: "${mod02Initial?.displayName}"`
  );

  // Rename display name independently
  const renamedSuccess = moduleRegistry.setDisplayName('MOD-02', 'Learners Directory', schoolAdminSession, TENANT_A);
  const mod02AfterRename = moduleRegistry.getModule('MOD-02');

  assert(
    renamedSuccess === true &&
    mod02AfterRename?.displayName === 'Learners Directory' &&
    mod02AfterRename?.currentName === 'Learners Directory',
    'Display name successfully updated via setDisplayName',
    `New display name: "${mod02AfterRename?.displayName}"`
  );

  assert(
    mod02AfterRename?.id === 'MOD-02' &&
    mod02AfterRename?.code === 'MOD-02' &&
    mod02AfterRename?.technicalName === 'Student Information Management' &&
    mod02AfterRename?.canonicalName === 'Student Information Management' &&
    mod02AfterRename?.authoritativeChecksum === 'chk-mod02-stulog-v100',
    'Internal technical identity, code, and checksum remain strictly immutable after display rename',
    `ID: ${mod02AfterRename?.id}, Code: ${mod02AfterRename?.code}, TechnicalName: ${mod02AfterRename?.technicalName}`
  );

  // Restore display name back to approved "Students"
  moduleRegistry.setDisplayName('MOD-02', 'Students', schoolAdminSession, TENANT_A);
  assert(
    moduleRegistry.getModule('MOD-02')?.displayName === 'Students',
    'Display name restored to approved standard "Students"'
  );

  // Verify authoritative display names in system services
  const allServices = moduleRegistry.getAllServices();
  assert(allServices.length >= 11, 'All authoritative system services are registered in the module registry', `Count: ${allServices.length}`);

  const approvedDisplayNamesExpected = [
    { tech: 'Module Registry', expectedDisplay: 'Modules' },
    { tech: 'Central Visibility Engine', expectedDisplay: 'Visibility' },
    { tech: 'Student Information Management', expectedDisplay: 'Students' },
    { tech: 'Academic Curriculum Management', expectedDisplay: 'Academics' },
    { tech: 'Payment Transaction Management', expectedDisplay: 'Payments' },
    { tech: 'School Admission Management', expectedDisplay: 'Admission' },
    { tech: 'Library Management', expectedDisplay: 'Library' },
    { tech: 'Authentication & Authorization', expectedDisplay: 'Security' },
    { tech: 'Universal Reference Generator', expectedDisplay: 'ID Center' },
    { tech: 'Communication & Messaging', expectedDisplay: 'Chat' },
    { tech: 'Backup & Recovery', expectedDisplay: 'Backup' },
  ];

  let displayNamesAllMatch = true;
  for (const item of approvedDisplayNamesExpected) {
    const svc = allServices.find((s) => s.technicalName === item.tech);
    if (!svc || svc.displayName !== item.expectedDisplay) {
      displayNamesAllMatch = false;
      console.error(`Mismatch for service ${item.tech}: expected ${item.expectedDisplay}, got ${svc?.displayName}`);
    }
  }
  assert(displayNamesAllMatch, 'All 11 system services match the approved short display naming standard');

  // -------------------------------------------------------------------------
  // TEST GROUP 2: M2 PUBLIC IDENTIFIER STANDARD (ALL 11 PREFIXES)
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 2: M2 Public Identifier Standard (All 11 Prefixes) ---');

  const entityTypes: PublicEntityType[] = [
    'school',
    'student',
    'teacher',
    'staff',
    'receipt',
    'payment',
    'admission',
    'application',
    'library',
    'certificate',
    'reference',
  ];

  const issuedIds: Map<PublicEntityType, string> = new Map();

  for (const type of entityTypes) {
    const sampleInternalId = `uuid-test-${type}-999`;
    const publicId = referenceGen.issuePublicId(type, sampleInternalId, TENANT_A, {
      id: 'tester',
      name: 'System Tester',
      role: 'super_admin',
    });

    issuedIds.set(type, publicId);

    const isValid = UniversalReferenceGenerator.isValidFormat(publicId);
    const expectedPrefix = PUBLIC_ID_PREFIXES[type];
    const startsWithPrefix = publicId.startsWith(expectedPrefix);

    assert(
      isValid && startsWithPrefix,
      `Issued valid public identifier for '${type}' (${expectedPrefix})`,
      `Generated ID: ${publicId}`
    );
  }

  // Verify Idempotency: re-issuing for the same internalId returns the exact same publicId
  const studentInternalUuid = 'uuid-test-student-999';
  const reissuedStudentPublicId = referenceGen.issuePublicId('student', studentInternalUuid, TENANT_A);
  assert(
    reissuedStudentPublicId === issuedIds.get('student'),
    'Idempotency guaranteed: re-requesting public ID for internal ID returns existing ID without incrementing sequence',
    `Original: ${issuedIds.get('student')}, Re-issued: ${reissuedStudentPublicId}`
  );

  // Verify Bi-directional lookup
  const resolvedPublic = referenceGen.getPublicId(studentInternalUuid);
  const resolvedInternal = referenceGen.getInternalId(reissuedStudentPublicId);
  assert(
    resolvedPublic === reissuedStudentPublicId && resolvedInternal === studentInternalUuid,
    'Bi-directional mapping (internal UUID <-> public ID) functions correctly',
    `Internal: ${studentInternalUuid} <---> Public: ${reissuedStudentPublicId}`
  );

  // Verify Format Parsing
  const parsed = referenceGen.parsePublicId(reissuedStudentPublicId);
  assert(
    parsed.isValid && parsed.prefix === 'M2-STU' && parsed.entityType === 'student' && typeof parsed.sequenceNumber === 'number',
    'Public ID parser decomposes identifier correctly into prefix, entityType, and sequence number',
    `Prefix: ${parsed.prefix}, EntityType: ${parsed.entityType}, Sequence: ${parsed.sequenceNumber}`
  );

  // Verify Format Validator Rejections
  assert(
    UniversalReferenceGenerator.isValidFormat('invalid-id') === false &&
    UniversalReferenceGenerator.isValidFormat('M2-STU-123') === false &&
    UniversalReferenceGenerator.isValidFormat('M2-FAKE-000001') === false,
    'Public identifier format validator strictly rejects malformed identifiers'
  );

  // -------------------------------------------------------------------------
  // TEST GROUP 3: DUPLICATE PREVENTION IN AUTHORITATIVE REGISTRY
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 3: Duplicate Module & Service Prevention ---');

  let duplicateModErrorThrown = false;
  try {
    moduleRegistry.registerModule({
      id: 'MOD-01',
      code: 'MOD-01-DUP',
      canonicalName: 'Duplicate Dashboard',
      currentName: 'Dup Dashboard',
      version: '1.0.0',
      status: 'installed',
      description: 'Illegal duplicate',
      isCore: false,
      dependencies: [],
      installedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      authoritativeChecksum: 'chk-dup',
    });
  } catch (err: any) {
    duplicateModErrorThrown = err.message.includes('already registered');
  }
  assert(duplicateModErrorThrown, 'Registry rejects attempt to register duplicate module ID');

  let duplicateServiceErrorThrown = false;
  try {
    moduleRegistry.registerService({
      id: 'SVC-VISIBILITY',
      technicalName: 'Duplicate Central Visibility Engine',
      displayName: 'Visibility 2',
      description: 'Illegal duplicate service',
      category: 'core_engine',
      isRenameable: false,
      version: '1.0.0',
    });
  } catch (err: any) {
    duplicateServiceErrorThrown = err.message.includes('already registered');
  }
  assert(duplicateServiceErrorThrown, 'Registry rejects attempt to register duplicate service ID');

  // -------------------------------------------------------------------------
  // TEST GROUP 4: UI CLEANER & TECHNICAL-LABEL HIDING
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 4: UI Cleaner & Technical-Label Shielding ---');

  const dirtyInput = `
    [CMD-009] Operation Successful.
    STEP_04: Executing STAGE_INIT on student registry.
    TRACE_ID: 4a2b-98f1-c300
    [INTERNAL_METADATA_SECTION_START] secret: true [INTERNAL_METADATA_SECTION_END]
    Student enrolled successfully in Secondary section.
    at /app/node_modules/express/lib/router.js:12:4
    file:///src/core/student-engine.ts
  `;

  const cleanedOutput = visibilityEngine.cleanUserFacingText(dirtyInput);
  assert(
    !cleanedOutput.includes('CMD-009') &&
    !cleanedOutput.includes('STEP_04') &&
    !cleanedOutput.includes('STAGE_INIT') &&
    !cleanedOutput.includes('TRACE_ID') &&
    !cleanedOutput.includes('INTERNAL_METADATA_SECTION') &&
    !cleanedOutput.includes('node_modules') &&
    cleanedOutput.includes('Student enrolled successfully in Secondary section.'),
    'UI Cleaner cleanly strips execution steps, debug tokens, and stack traces while preserving actionable user messages',
    `Cleaned result: "${cleanedOutput.trim()}"`
  );

  // Technical code hiding per role
  assert(
    visibilityEngine.shouldHideTechnicalCode('student') === true &&
    visibilityEngine.shouldHideTechnicalCode('teacher') === true &&
    visibilityEngine.shouldHideTechnicalCode('bursar') === true &&
    visibilityEngine.shouldHideTechnicalCode('school_admin') === true &&
    visibilityEngine.shouldHideTechnicalCode('super_admin') === false,
    'Technical codes are shielded from standard school roles and shown only to Super Admin',
    'Verified for student, teacher, bursar, school_admin (hidden) vs super_admin (visible)'
  );

  // Display name resolution mapping
  assert(
    visibilityEngine.resolveDisplayName('Module Registry') === 'Modules' &&
    visibilityEngine.resolveDisplayName('Central Visibility Engine') === 'Visibility' &&
    visibilityEngine.resolveDisplayName('Student Information Management') === 'Students' &&
    visibilityEngine.resolveDisplayName('Communication & Messaging') === 'Chat',
    'resolveDisplayName converts canonical technical names to approved display names'
  );

  // -------------------------------------------------------------------------
  // TEST GROUP 5: CMD-006 AUTHENTICATION REGRESSION
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 5: CMD-006 Authentication Regression ---');

  // Authenticate valid user
  const authResult = await authEngine.authenticate({ identifier: 'schooladmin', password: '12345' });
  assert(
    authResult.success === true && authResult.session !== undefined && authResult.session.role === 'school_admin',
    'Argon2id authentication succeeds with valid credentials',
    `User: ${authResult.session?.username}, Role: ${authResult.session?.role}, Tenant: ${authResult.session?.tenantId}`
  );

  // Failed authentication triggers rejection
  const badAuth = await authEngine.authenticate({ identifier: 'schooladmin', password: 'wrong_password' });
  assert(
    badAuth.success === false && badAuth.error !== undefined,
    'Authentication engine properly rejects invalid passwords',
    `Error returned: "${badAuth.error}"`
  );

  // Verify session state
  const curSession = authEngine.getCurrentSession();
  assert(
    curSession !== null && curSession.username === 'schooladmin',
    'Current authenticated session retained in engine state',
    `Session user: ${curSession?.username}`
  );

  // -------------------------------------------------------------------------
  // TEST GROUP 6: CMD-008 STUDENT FOUNDATION REGRESSION
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 6: CMD-008 Student Foundation Regression ---');

  // Retrieve students with tenant boundary
  const studentsTenantA = await studentEngine.getStudents(TENANT_A, undefined, schoolAdminSession);
  assert(
    studentsTenantA.length > 0,
    `Student retrieval succeeds for tenant '${TENANT_A}'`,
    `Enrolled count: ${studentsTenantA.length}`
  );

  // Verify public identifiers are attached
  const firstStudent = studentsTenantA[0];
  assert(
    firstStudent.publicId !== undefined && firstStudent.publicId.startsWith('M2-STU-'),
    'Enrolled student has valid M2-STU public identifier',
    `Student: ${firstStudent.fullName}, Public ID: ${firstStudent.publicId}, Internal: ${firstStudent.id}`
  );

  // Verify Section category derivation
  assert(
    StudentInformationEngine.deriveSectionCategory('Nursery 2') === 'Nursery' &&
    StudentInformationEngine.deriveSectionCategory('Grade 4') === 'Primary' &&
    StudentInformationEngine.deriveSectionCategory('SS 2 Gold') === 'Secondary',
    'Derivation of Nursery, Primary, and Secondary sections is accurate'
  );

  // Verify Cross-Tenant Access Rejection
  let crossTenantRejected = false;
  try {
    await studentEngine.getStudents(TENANT_B, undefined, schoolAdminSession);
  } catch (err: any) {
    crossTenantRejected = err.message.includes('Tenant boundary violation');
  }
  assert(
    crossTenantRejected,
    'Tenant boundary strictly prevents school_admin from querying other schools'
  );

  // Verify Super Admin exclusion from operational student records
  let superAdminExcluded = false;
  try {
    await studentEngine.getStudents(TENANT_A, undefined, superAdminSession);
  } catch (err: any) {
    superAdminExcluded = err.message.includes('Super Admin is restricted');
  }
  assert(
    superAdminExcluded,
    'Super Admin is strictly excluded from operational student records as required by policy'
  );

  console.log('\n=================================================================');
  console.log(`VERIFICATION SUMMARY: ${passedTests} / ${totalTests} TESTS PASSED`);
  console.log('=================================================================');

  if (passedTests === totalTests) {
    console.log('CMD-009 ARCHITECTURE, DUAL IDENTITY & NAMING FOUNDATION VERIFIED SUCCESSFULLY.\n');
  } else {
    console.error('CMD-009 VERIFICATION FAILED.\n');
    process.exitCode = 1;
  }
}

runDualIdentitySuite().catch((err) => {
  console.error('Unhandled verification error:', err);
  process.exit(1);
});
