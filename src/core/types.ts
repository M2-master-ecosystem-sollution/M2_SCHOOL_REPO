/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * M2 Schools - Core Types & Authoritative Contracts
 * Version: 1.0.0
 */

export type TenantId = string;
export type SchoolStatus = 'active' | 'suspended' | 'archived';
export type SchoolType = 'nursery_primary' | 'secondary' | 'higher' | 'k12' | 'all_levels' | 'vocational' | 'comprehensive';

export interface SchoolConfiguration {
  hasNursery: boolean;
  hasPrimary: boolean;
  hasSecondary: boolean;
  hasHigher?: boolean;
  hasVocational?: boolean;
  currentAcademicYear: string;
  academicTerms: string[];
  classLevels: string[];
  sectionClasses?: Partial<Record<SchoolSectionCategory, string[]>>;
  gradingScale?: string;
  currency?: string;
  studentIdPrefix?: string;
  teacherRegistrationEnabled?: boolean;
  studentRegistrationEnabled?: boolean;
  schoolAdminRoleId?: string;
}

export interface SchoolClassCurriculumSnapshot {
  tenantId: TenantId;
  classes: string[];
  sectionClasses: Record<SchoolSectionCategory, string[]>;
  subjects: AcademicSubject[];
  subjectsByClass: Record<string, AcademicSubject[]>;
}

export interface IdentityActivationSettings {
  tenantId: TenantId;
  schoolName: string;
  studentIdPrefix: string;
  teacherIdPrefix?: string;
  oosIdPrefix?: string;
  schoolAdminIdPrefix?: string;
  studentStartSerial?: number;
  teacherStartSerial?: number;
  oosStartSerial?: number;
  schoolAdminStartSerial?: number;
  teacherRegistrationEnabled: boolean;
  studentRegistrationEnabled: boolean;
  uidConfigUpdatedBy?: string;
  adminUidUpdatedBy?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface SchoolIdentityMapping {
  schoolId: TenantId;
  schoolName: string;
  prefix: string;
  schoolAdminPrefix?: string;
  teacherPrefix?: string;
  studentPrefix?: string;
  oosPrefix?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedIdentityAccount {
  id: string;
  username: string;
  roleId: string;
  fullName: string;
  email: string;
  role: UserRole;
  allowedTenantIds: TenantId[];
  staffId?: string;
  admissionNumber?: string;
  studentId?: string;
  schoolId?: string;
  isActive: boolean;
  isUsernameImmutable: boolean;
  canSelfChangePassword: boolean;
  profileUpdatedAt?: string;
}

export interface SchoolTenant {
  id: TenantId;
  name: string;
  code: string;
  registrationNumber?: string;
  curriculum: string;
  establishedYear: number;
  contactEmail: string;
  phone: string;
  address: string;
  logoUrl?: string;
  schoolType?: SchoolType;
  status?: SchoolStatus;
  isActive: boolean;
  configuration?: SchoolConfiguration;
  publicId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface UserTenantBinding {
  id: string;
  userId: string;
  schoolId: TenantId;
  roleId: UserRole;
  isPrimary: boolean;
  status: 'active' | 'suspended' | 'revoked';
  assignedAt: string;
  assignedBy?: string;
}

export type UserRole =
  | 'super_admin'
  | 'school_admin'
  | 'head_teacher'
  | 'teacher'
  | 'bursar'
  | 'registrar'
  | 'clerk'
  | 'school_oos'
  | 'student';

export interface UserSession {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  tenantId: TenantId;
  allowedTenantIds: TenantId[];
  studentId?: string;
  staffId?: string;
  admissionNumber?: string;
  schoolId?: string;
  phone?: string;
  department?: string;
  bio?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  profileUpdatedAt?: string;
  sessionToken?: string;
  isTemporary?: boolean;
  requiresPasswordChange?: boolean;
  isDevSeed?: boolean;
  avatarUrl?: string;
  expiresAt?: number;
}

export interface AuthCredential {
  userId: string;
  passwordHash: string;
  salt: string;
  algorithm: 'Argon2id' | 'PBKDF2-SHA256' | 'SHA-256';
  failedAttempts: number;
  lockedUntil?: string;
  lastLoginAt?: string;
  isTemporary?: boolean;
  requiresPasswordChange?: boolean;
  isDevSeed?: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  allowedTenantIds: TenantId[];
  isActive: boolean;
  studentId?: string;
  admissionNumber?: string;
  staffId?: string;
  schoolId?: string;
  phone?: string;
  department?: string;
  bio?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  profileUpdatedAt?: string;
  isTemporary?: boolean;
  requiresPasswordChange?: boolean;
  isDevSeed?: boolean;
  avatarUrl?: string;
  assignedGrades?: string[];
}

export interface UserProfileRecord {
  userId: string;
  username: string;
  role: UserRole;
  tenantId: TenantId;
  fullName: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  staffId?: string;
  admissionNumber?: string;
  schoolId?: string;
  department?: string;
  bio?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  isActive?: boolean;
  isProfileCreated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedCredentialInfo {
  identifier: string;
  username: string;
  email?: string;
  initialPassword?: string;
  credentialPolicy?: string;
  defaultPasswordApplied?: boolean;
  role: UserRole;
  staffId?: string;
  admissionNumber?: string;
  schoolName?: string;
  tenantId: TenantId;
  createdAt: string;
}

export interface LoginCredentials {
  identifier: string; // username, email, staffId, or admissionNumber
  password: string;
  rememberMe?: boolean;
}

export interface LoginResult {
  success: boolean;
  session?: UserSession;
  error?: string;
}

export interface PasswordResetRequest {
  id: string;
  email: string;
  token: string;
  expiresAt: string;
  status: 'pending' | 'completed' | 'expired';
}


export type Permission =
  | 'students:read'
  | 'students:write'
  | 'students:edit_name'
  | 'students:delete'
  | 'teachers:read'
  | 'teachers:write'
  | 'finance:read'
  | 'finance:write'
  | 'terms:read'
  | 'terms:write'
  | 'academics:write'
  | 'communication:send'
  | 'communication:read'
  | 'modules:manage'
  | 'tenants:manage'
  | 'audit:read'
  | 'backup:execute'
  | 'operations:read'
  | 'operations:create'
  | 'operations:record'
  | 'operations:update'
  | 'operations:submit_approval'
  | 'operations:generate_reports';

export type CoreModuleId =
  | 'MOD-01'
  | 'MOD-02'
  | 'MOD-03'
  | 'MOD-04'
  | 'MOD-05'
  | 'MOD-06'
  | 'MOD-07'
  | 'MOD-08'
  | 'MOD-10'
  | 'MOD-11'
  | 'MOD-12'
  | 'MOD-13'
  | 'MOD-14'
  | 'MOD-15'
  | 'MOD-16'
  | 'MOD-17'
  | 'MOD-18'
  | 'MOD-19'
  | 'MOD-20'
  | 'MOD-21'
  | 'MOD-22'
  | 'MOD-23'
  | 'MOD-24'
  | 'MOD-25'
  | 'MOD-26'
  | 'MOD-27'
  | 'MOD-28'
  | 'MOD-29'
  | 'MOD-30';

export type ModuleId = CoreModuleId | (string & {});

export type ModuleStatus =
  | 'installed'
  | 'uninstalled'
  | 'disabled'
  | 'upgrading'
  | 'planned';

export interface ModuleMetadata {
  id: ModuleId;
  code: string;
  canonicalName: string;
  currentName: string;
  version: string;
  status: ModuleStatus;
  description: string;
  isCore: boolean;
  dependencies: ModuleId[];
  installedAt: string;
  updatedAt: string;
  authoritativeChecksum: string;
  technicalName?: string;
  displayName?: string;
  lastPatchNotes?: string[];
  updateChannel?: string;
  allowedRoles?: UserRole[];
  isCustom?: boolean;
  runtimeMode?: 'builtin' | 'code' | 'zip';
  runtimeCode?: string;
  zipPackageName?: string;
  zipEntryFile?: string;
  zipFiles?: Record<string, string>;
}

export type PublicEntityType =
  | 'school'
  | 'student'
  | 'teacher'
  | 'staff'
  | 'receipt'
  | 'payment'
  | 'admission'
  | 'application'
  | 'library'
  | 'certificate'
  | 'reference'
  | 'app_tracking'
  | 'app_backup'
  | 'app_update';

export type PublicIdPrefix =
  | 'M2-SCH'
  | 'M2-STU'
  | 'M2-TCH'
  | 'M2-STF'
  | 'M2-RCP'
  | 'M2-PAY'
  | 'M2-ADM'
  | 'M2-APP'
  | 'M2-LIB'
  | 'M2-CERT'
  | 'M2-REF'
  | 'M2-TRK'
  | 'M2-BKP'
  | 'M2-UPD';

export type AppConnectionStatus = 'online' | 'offline' | 'warning' | 'disconnected';

export interface RegisteredSchoolLocation {
  schoolName: string;
  address: string;
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  lastVerifiedAt: string;
  verifiedByRole: string;
}

export interface LiveDeviceLocation {
  hasConsent: boolean;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  timestamp: string;
  deviceInfo?: string;
  lastConsentGrantedAt?: string;
}

export interface TrackingHeartbeatRecord {
  id: string;
  appId: string;
  timestamp: string;
  status: AppConnectionStatus;
  latencyMs: number;
  payloadHash: string;
}

export type ConnectedAppCategory =
  | 'school_management'
  | 'ledger_book'
  | 'hotels'
  | 'ai_assistant'
  | 'portal'
  | 'clinic'
  | 'retail';

export type TrackingConsentStatus = 'granted' | 'denied' | 'pending';
export type TrackingConsentTrigger = 'login' | 'post_login' | 'manual' | 'none';

export interface ChildOperationalTelemetry {
  fatherMasterId: 'M2-AI-MASTER';
  appKey: string;
  consentStatus: TrackingConsentStatus;
  allowLocation: boolean;
  allowOperationalTelemetry: boolean;
  grantedTrigger: TrackingConsentTrigger;
  grantedByRole?: UserRole;
  grantedByUser?: string;
  grantedAt?: string;
  activeScreenOrModule: string;
  activeModulesCount: number;
  activeUsersCount: number;
  requestsPerMinute: number;
  errorCount24h: number;
  uptimeSeconds: number;
  lastOperationSummary: string;
  devicePlatform: string;
  lastTelemetryAt: string;
}

export interface ConnectedApplication {
  id: string;
  publicId: string;
  name: string;
  type: ConnectedAppCategory;
  version: string;
  status: AppConnectionStatus;
  connectionHealth: number; // 0 - 100
  lastHeartbeatAt: string;
  lastSyncAt: string;
  registeredSchoolLocation: RegisteredSchoolLocation;
  liveDeviceLocation?: LiveDeviceLocation;
  operationalTelemetry?: ChildOperationalTelemetry;
  heartbeatIntervalSeconds: number;
  isRevoked: boolean;
  connectedAt: string;
  endpointUrl: string;
  fatherTrackingApiUrl?: string;
  tenantBindings: string[];
}

export interface TrackingAuditEvent {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  appId: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface PublicReferenceRecord {
  publicId: string;
  internalId: string;
  entityType: PublicEntityType;
  prefix: PublicIdPrefix;
  sequenceNumber: number;
  tenantId?: string;
  issuedAt: string;
  actorId?: string;
  actorRole?: string;
}

export interface SystemServiceEntity {
  id: string;
  technicalName: string;
  displayName: string;
  description: string;
  category: 'core_engine' | 'security' | 'operational_module' | 'platform_service';
  isRenameable: boolean;
  version: string;
  moduleId?: ModuleId;
}

export type SchoolSectionCategory = 'Nursery' | 'Primary' | 'Secondary' | 'Higher';
export type StudentStatus = 'active' | 'graduated' | 'transferred' | 'suspended' | 'withdrawn';

export interface GuardianRecord {
  id: string;
  tenantId: TenantId;
  studentId: string;
  fullName: string;
  relationship: string;
  phone: string;
  alternativePhone?: string;
  email?: string;
  address?: string;
  isEmergencyContact: boolean;
}

export interface ClassTransferRecord {
  id: string;
  tenantId: TenantId;
  studentId: string;
  fromClass: string;
  toClass: string;
  fromGradeLevel?: string;
  toGradeLevel?: string;
  fromStream?: string;
  toStream?: string;
  transferDate: string;
  effectiveDate?: string;
  academicYear: string;
  academicTerm?: string;
  reason?: string;
  authorizedBy: string;
  createdAt: string;
}

export interface EnrollmentHistoryRecord {
  id: string;
  tenantId: TenantId;
  studentId: string;
  academicYear: string;
  termName: string;
  classLevel: string;
  gradeLevel?: string;
  stream: string;
  enrollmentDate: string;
  date?: string;
  eventType?: 'admission' | 'class_transfer' | 'promotion' | 'status_change';
  status: 'enrolled' | 'promoted' | 'repeated' | 'transferred' | 'graduated';
}

export interface AcademicPrerequisiteRecord {
  isFirstTimeEntrant?: boolean;
  previousSchoolName: string;
  lastCompletedClass: string;
  transferCertificateNumber?: string;
  previousReportAverage?: number;
  placementAssessmentPassed: boolean;
  immunizationAndBirthCertVerified: boolean;
  prerequisiteSubjectClearance: string[];
  specialAcademicNotes?: string;
  verifiedAt?: string;
}

export interface StudentRecord {
  id: string;
  publicId?: string;
  tenantId: TenantId;
  admissionNumber: string;
  nationalIdNumber?: string;
  firstName?: string;
  middleName?: string;
  surname?: string;
  fullName: string;
  gender: 'Female' | 'Male' | 'Other';
  dateOfBirth: string;
  admissionDate?: string;
  academicStartingYear?: string;
  sectionCategory?: SchoolSectionCategory;
  gradeLevel: string;
  stream: string;
  photoUrl?: string;
  guardians?: GuardianRecord[];
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string;
  academicPrerequisites?: AcademicPrerequisiteRecord;
  status: StudentStatus;
  enrolledDate: string;
  graduatedDate?: string;
  totalTuitionDue: number;
  totalTuitionPaid: number;
  transferHistory?: ClassTransferRecord[];
  enrollmentHistory?: EnrollmentHistoryRecord[];
  generatedCredentials?: GeneratedCredentialInfo;
  createdAt?: string;
  updatedAt?: string;
}

export interface TeacherRecord {
  id: string;
  publicId?: string;
  tenantId: TenantId;
  staffId: string;
  fullName: string;
  email: string;
  phone: string;
  residentialAddress?: string;
  selectedSubjectAssignment?: string;
  selectedSubjectName?: string;
  assignedClasses?: string[];
  subjectsToTeach?: string[];
  assignedSubjectNames?: string[];
  specialization: string;
  assignedGrades: string[];
  // Historical optional fields (preserved for existing records; not required on registration)
  gender?: 'Male' | 'Female' | 'Other';
  dateOfBirth?: string;
  nationalIdNumber?: string;
  qualification?: string;
  yearsOfExperience?: number;
  sectionCategory?: SchoolSectionCategory;
  employmentType?: 'Full-Time' | 'Part-Time' | 'Contract';
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  status: 'active' | 'on_leave' | 'terminated';
  hiredDate: string;
  generatedCredentials?: GeneratedCredentialInfo;
}

export interface PaymentRecord {
  id: string;
  publicId?: string;
  receiptPublicId?: string;
  tenantId: TenantId;
  studentId: string;
  studentAdmissionNo: string;
  studentName: string;
  amount: number;
  paymentDate: string;
  paymentMethod: 'Bank Transfer' | 'Cash' | 'Mobile Money' | 'POS';
  referenceNumber: string;
  termId: string;
  purpose: 'Tuition' | 'Uniform' | 'Books' | 'Examination' | 'Transport';
  recordedBy: string;
}

export interface AcademicYearSession {
  id: string;
  tenantId: TenantId;
  yearLabel: string; // e.g., '2026/2027', '2027/2028'
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: 'upcoming' | 'active' | 'concluded';
  createdBy?: string;
  createdAt: string;
}

export interface AcademicTerm {
  id: string;
  tenantId: TenantId;
  name: string;
  academicYear: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  totalInstructionalDays: number;
  status: 'upcoming' | 'in_session' | 'concluded';
}

export interface CommunicationLog {
  id: string;
  tenantId: TenantId;
  recipientGroup: 'All Parents' | 'Graduating Class' | 'Teachers' | 'Specific Grade';
  channel: 'SMS' | 'Email' | 'Noticeboard';
  subject: string;
  content: string;
  sentAt: string;
  sentBy: string;
  deliveredCount: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  tenantId: TenantId;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: 'module' | 'student' | 'teacher' | 'payment' | 'tenant' | 'auth' | 'backup' | 'academic' | 'examination' | 'grade' | 'chat' | 'communication' | 'guardian' | 'expense' | 'payroll' | 'id_card' | 'cbt' | 'timetable' | 'whatsapp' | 'inventory' | 'hostel';
  targetId: string;
  details: string;
  severity: 'info' | 'warning' | 'security';
}

export interface SystemNotification {
  id: string;
  tenantId: TenantId;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'security';
  isActionable: boolean;
  actionLabel?: string;
  createdAt: string;
  isDismissed: boolean;
}

// =========================================================================
// CMD-009 ACADEMIC & CURRICULUM MANAGEMENT TYPES
// =========================================================================

export type SubjectCategory = 'Core' | 'Elective' | 'Vocational' | 'Science' | 'Arts' | 'Commercial';

export interface AcademicSubject {
  id: string;
  tenantId: TenantId;
  code: string;
  name: string;
  sectionCategory: SchoolSectionCategory;
  category: SubjectCategory;
  applicableGrades: string[];
  creditUnits: number;
  status: 'active' | 'archived';
  createdAt: string;
}

export interface TeacherSubjectAssignment {
  id: string;
  tenantId: TenantId;
  teacherId: string;
  teacherName: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  classLevel: string;
  stream: string;
  academicSession: string;
  academicTerm: string;
  assignedAt: string;
  assignedBy: string;
}

export interface ExaminationRecord {
  id: string;
  tenantId: TenantId;
  title: string;
  examType: 'Continuous_Assessment' | 'Midterm_Exam' | 'Final_Term_Exam';
  academicSession: string;
  academicTerm: string;
  startDate: string;
  endDate: string;
  status: 'scheduled' | 'in_progress' | 'grading' | 'published' | 'concluded';
  isPublished: boolean;
  publishedAt?: string;
  approvedBy?: string;
  createdAt: string;
}

export interface ExamScheduleSlot {
  id: string;
  tenantId: TenantId;
  examId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  classLevel: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  venue: string;
  invigilatorName: string;
}

export type GradeLetter = 'A' | 'B' | 'C' | 'D' | 'F';

export interface AssessmentScoreRecord {
  id: string;
  tenantId: TenantId;
  studentId: string;
  studentAdmissionNo: string;
  studentName: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  sectionCategory?: SchoolSectionCategory;
  classLevel: string;
  classArm?: string;
  stream: string;
  academicSession: string;
  academicTerm: string;
  examId: string;
  ca1Score: number; // max 20
  ca2Score: number; // max 20
  examScore: number; // max 60
  totalScore: number; // 0 - 100
  percentage: number;
  grade: GradeLetter;
  gradeRemark: string;
  gradePoint?: number;
  creditUnits?: number;
  recordedByTeacherId: string;
  recordedByTeacherName: string;
  isApproved: boolean;
  isPublishedToDashboards?: boolean;
  publishedAt?: string;
  sourceFileName?: string;
  approvedBy?: string;
  lastModifiedAt: string;
  auditTrail: Array<{
    timestamp: string;
    actorId: string;
    actorName: string;
    actorRole: string;
    action: string;
    prevScore: number;
    newScore: number;
    reason?: string;
  }>;
}

export interface PublishedAssessmentEntry {
  studentId: string;
  studentAdmissionNo: string;
  studentName: string;
  sectionCategory?: SchoolSectionCategory;
  classLevel: string;
  classArm?: string;
  stream?: string;
  ca1Score: number;
  ca2Score: number;
  examScore: number;
  totalScore: number;
  grade: GradeLetter;
  gradeRemark: string;
  gradePoint?: number;
}

export interface PublishedAssessmentBatch {
  id: string;
  tenantId: TenantId;
  schoolName?: string;
  examId: string;
  examTitle: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  sectionCategory?: SchoolSectionCategory;
  classLevel: string;
  classArm?: string;
  uploadedById: string;
  uploadedByName: string;
  uploadedByRole: UserRole;
  sourceType: 'excel_xlsx' | 'excel_xls' | 'csv' | 'manual_broadsheet';
  sourceFileName?: string;
  studentCount: number;
  averageTotalScore: number;
  publishedAt: string;
  entries?: PublishedAssessmentEntry[];
}

export interface GradingScaleRule {
  minScore: number;
  maxScore: number;
  grade: GradeLetter;
  remark: string;
  gradePoint: number;
}

export type ConnectivityLinkStatus = 'connected' | 'degraded' | 'isolated';

export interface ModuleConnectivityNode {
  moduleId: ModuleId;
  name: string;
  status: 'installed' | 'uninstalled' | 'disabled' | 'upgrading' | 'planned';
  connectedTargets: ModuleId[];
  upstreamSources: ModuleId[];
  linkStatus: ConnectivityLinkStatus;
  missingDependencies: ModuleId[];
  lastVerifiedAt: string;
}

export interface ConnectivityEventRecord {
  id: string;
  event: string;
  sourceModule: ModuleId | 'SYSTEM';
  targetModules: ModuleId[];
  tenantId: TenantId;
  actorRole?: UserRole;
  latencyMs: number;
  status: 'dispatched' | 'blocked';
  reason?: string;
  timestamp: string;
}

export interface ConnectivityHealthSnapshot {
  engineStatus: 'active' | 'optimizing' | 'stopped';
  backgroundMonitorActive: boolean;
  totalNodes: number;
  connectedNodes: number;
  degradedNodes: number;
  totalEdges: number;
  totalEventsDispatched: number;
  blockedUnsafeDispatches: number;
  averageDispatchLatencyMs: number;
  lastOptimizationAt: string;
  nodes: ModuleConnectivityNode[];
}

// ==========================================
// App Backup Center & Update Center Types
// ==========================================

export type AppBackupType = 'full_application' | 'module';

export interface AppBackupRecord {
  id: string; // e.g. M2-BKP-000001
  filename: string; // default: m2school.zip
  displayName: string;
  type: AppBackupType;
  targetModuleId?: ModuleId;
  version: string;
  sizeBytes: number;
  sha256Checksum: string;
  createdAt: string;
  createdBy: string;
  isEncryptedDb: boolean;
  includedModules: string[];
  excludedItems: string[];
  integrityVerified: boolean;
  status: 'ready' | 'corrupted' | 'restoring';
  notes?: string;
}

export interface ModuleUpdatePackage {
  id: string; // e.g. M2-UPD-000001
  moduleId: ModuleId;
  moduleName: string;
  fromVersion: string;
  toVersion: string;
  releaseDate: string;
  changelog: string[];
  dependencies: ModuleId[];
  minMasterVersion: string;
  signature: string;
  packageChecksum: string;
  status: 'available' | 'staged' | 'installed' | 'failed' | 'rolled_back';
  stagedAt?: string;
  installedAt?: string;
  rollbackAvailable: boolean;
}

export interface UpdateValidationReport {
  valid: boolean;
  signatureValid: boolean;
  checksumValid: boolean;
  versionCompatible: boolean;
  dependenciesSatisfied: boolean;
  missingDependencies: string[];
  warnings: string[];
  errors: string[];
}

export interface ModuleUpdateHistoryRecord {
  id: string;
  packageId: string;
  moduleId: ModuleId;
  moduleName: string;
  previousVersion: string;
  installedVersion: string;
  installedAt: string;
  installedBy: string;
  recoveryPointId: string;
  status: 'success' | 'rolled_back';
  rolledBackAt?: string;
  details?: string;
}

// ============================================================================
// Authoritative Role-Based WhatsApp-Style Chat Types
// ============================================================================

export type ChatRole = UserRole;

export type MessageContentType = 'text' | 'image' | 'voice' | 'video' | 'document';

export interface ChatContact {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  tenantId: string;
  tenantName: string;
  avatar: string;
  isOnline?: boolean;
  lastSeen?: string;
  statusText?: string;
  responsibilityLabel?: string;
}

export interface ChatParticipantInfo {
  id: string;
  fullName: string;
  role: UserRole;
  tenantId: string;
  avatar?: string;
}

export interface ChatReplyPreview {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  type: MessageContentType;
}

export interface ChatConversation {
  id: string;
  tenantId: string;
  type: 'direct' | 'broadcast' | 'group';
  groupName?: string;
  groupDescription?: string;
  allowedRoles?: UserRole[];
  participantIds: string[];
  participants: ChatParticipantInfo[];
  unreadCount: number;
  unreadByUser?: Record<string, number>;
  pinnedByUser?: Record<string, boolean>;
  mutedByUser?: Record<string, boolean>;
  typingByUser?: Record<string, number>;
  clearedAtByUser?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  lastMessage?: {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: UserRole;
    text: string;
    type: MessageContentType;
    timestamp: string;
    status: 'sent' | 'delivered' | 'read';
  };
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  tenantId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  recipientId: string;
  recipientName: string;
  recipientRole: UserRole;
  text?: string;
  type: MessageContentType;
  caption?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: string;
  duration?: string;
  waveform?: number[];
  timestamp: string;
  createdAt?: string;
  status: 'sent' | 'delivered' | 'read';
  readAt?: string;
  replyTo?: ChatReplyPreview;
  isForwarded?: boolean;
  isEdited?: boolean;
  editedAt?: string;
  isDeletedForEveryone?: boolean;
  deletedForUserIds?: string[];
  starredByUserIds?: string[];
  reactions?: { emoji: string; count: number; userIds?: string[]; byMe?: boolean }[];
}

export type { StudentFeeRecord, FeePaymentStatus } from './fee-engine';

// ============================================================================
// M2 Alpha Library Types (MOD-13)
// ============================================================================

export type LibraryLevel = 'nursery' | 'primary' | 'secondary';

export interface LibraryBookChapter {
  id: string;
  chapterNumber: number;
  title: string;
  estimatedMinutes: number;
  learningObjectives: string[];
  content: string[];
  keyTakeaway: string;
}

export interface LibraryBookRecord {
  id: string;
  title: string;
  subtitle: string;
  level: LibraryLevel;
  classRange: string;
  subject: string;
  syllabusCode: string;
  author: string;
  edition: string;
  accentGradient: string;
  badgeColor: string;
  description: string;
  chapters: LibraryBookChapter[];
  publishedByRole?: UserRole;
  aiCurated?: boolean;
  aiRecommendationSummary?: string;
  targetTenantId?: TenantId | 'global';
  createdAt: string;
}

export interface LibraryAiBookRecommendation {
  query: string;
  title: string;
  subtitle: string;
  level: LibraryLevel;
  classRange: string;
  subject: string;
  syllabusCode: string;
  description: string;
  chapterTitle: string;
  learningObjective: string;
  chapterBody: string;
  recommendationSummary: string;
  curriculumFitReason: string;
  targetAudience: string;
  suggestedByModel: string;
  generatedAt: string;
}

export interface LibraryMissingBookRequest {
  id: string;
  tenantId: TenantId;
  schoolName?: string;
  query: string;
  level?: LibraryLevel | 'all';
  subject?: string;
  requestedById: string;
  requestedByName: string;
  requestedByRole: UserRole;
  status: 'pending' | 'ai_ready' | 'uploaded' | 'dismissed';
  aiRecommendation?: LibraryAiBookRecommendation;
  uploadedBookId?: string;
  uploadedBookTitle?: string;
  resolvedByName?: string;
  resolvedByRole?: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryReadingProgress {
  userId: string;
  bookId: string;
  lastChapterIndex: number;
  completedChapterIds: string[];
  isBookmarked: boolean;
  updatedAt: string;
}
