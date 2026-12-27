/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * M2 Schools - Relational Database Schema
 * Drizzle ORM Schema with Strict Multi-Tenant Isolation
 * PostgreSQL Engine Target
 */

import {
  boolean,
  decimal,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// 1. Schools (Multi-Tenant Root Partition)
export const schools = pgTable(
  'schools',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    registrationNumber: text('registration_number'),
    name: text('name').notNull(),
    curriculum: text('curriculum').notNull(),
    establishedYear: integer('established_year').notNull(),
    contactEmail: text('contact_email').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
    logoUrl: text('logo_url'),
    schoolType: text('school_type').default('k12').notNull(),
    status: text('status').default('active').notNull(), // 'active' | 'suspended' | 'archived'
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('school_code_idx').on(table.code),
    index('school_status_idx').on(table.status),
  ]
);

// 1b. School Configurations (Sections, Academic Cycles & Levels)
export const schoolConfigurations = pgTable(
  'school_configurations',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id, { onDelete: 'cascade' }).notNull().unique(),
    hasNursery: boolean('has_nursery').default(true).notNull(),
    hasPrimary: boolean('has_primary').default(true).notNull(),
    hasSecondary: boolean('has_secondary').default(true).notNull(),
    hasVocational: boolean('has_vocational').default(false).notNull(),
    currentAcademicYear: text('current_academic_year').default('2024/2025').notNull(),
    academicTermsJson: text('academic_terms_json').default('["Term 1","Term 2","Term 3"]').notNull(),
    classLevelsJson: text('class_levels_json').default('["JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"]').notNull(),
    gradingScale: text('grading_scale').default('Standard A-F').notNull(),
    currency: text('currency').default('USD').notNull(),
    studentIdPrefix: text('student_id_prefix'),
    teacherRegistrationEnabled: boolean('teacher_registration_enabled').default(true).notNull(),
    studentRegistrationEnabled: boolean('student_registration_enabled').default(true).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('school_config_school_idx').on(table.schoolId),
  ]
);

// 1c. School Identity Mappings (Unique Collision-Safe 3-Letter Prefixes for Student IDs)
export const schoolIdentityMappings = pgTable(
  'school_identity_mappings',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id, { onDelete: 'cascade' }).notNull().unique(),
    schoolName: text('school_name').notNull(),
    prefix: text('prefix').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('school_identity_mapping_school_idx').on(table.schoolId),
    uniqueIndex('school_identity_mapping_prefix_idx').on(table.prefix),
  ]
);

// 1d. Identity Serial Counters (Concurrency-Safe Sequential Role ID Generator)
export const identitySerialCounters = pgTable(
  'identity_serial_counters',
  {
    id: text('id').primaryKey(),
    counterType: text('counter_type').notNull(), // 'teacher' | 'student' | 'school_admin' | 'super_admin'
    scopeKey: text('scope_key').notNull(), // 'global' or schoolId
    year: integer('year').notNull(),
    prefix: text('prefix').notNull(), // 'Staff' or 'M2A' or 'ADM-M2A' or 'SUP'
    lastSerial: integer('last_serial').default(0).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('identity_serial_counter_scope_idx').on(table.counterType, table.scopeKey, table.year),
    index('identity_serial_counter_type_idx').on(table.counterType, table.year),
  ]
);

// 2. Roles & Permissions
export const roles = pgTable('roles', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  isSystemRole: boolean('is_system_role').default(false).notNull(),
});

export const permissions = pgTable('permissions', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  category: text('category').notNull(),
  description: text('description').notNull(),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    id: text('id').primaryKey(),
    roleId: text('role_id').references(() => roles.id).notNull(),
    permissionId: text('permission_id').references(() => permissions.id).notNull(),
  },
  (table) => [
    uniqueIndex('role_perm_idx').on(table.roleId, table.permissionId),
  ]
);

// 3. Users (Multi-Tenant User Accounts)
export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    username: text('username').notNull(),
    generatedRoleId: text('generated_role_id'),
    isUsernameImmutable: boolean('is_username_immutable').default(true).notNull(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull(),
    roleId: text('role_id').references(() => roles.id).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('user_school_idx').on(table.schoolId),
    uniqueIndex('school_user_email_idx').on(table.schoolId, table.email),
    uniqueIndex('school_username_idx').on(table.schoolId, table.username),
  ]
);

// 3a. User Tenant Bindings (Multi-School Association & Scoped Permissions)
export const userTenants = pgTable(
  'user_tenants',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    schoolId: text('school_id').references(() => schools.id, { onDelete: 'cascade' }).notNull(),
    roleId: text('role_id').references(() => roles.id).notNull(),
    isPrimary: boolean('is_primary').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('user_tenant_user_idx').on(table.userId),
    index('user_tenant_school_idx').on(table.schoolId),
    uniqueIndex('user_school_binding_idx').on(table.userId, table.schoolId),
  ]
);

// 3b. Auth Credentials (Salted Password Hashes & Lockout Defense)
export const authCredentials = pgTable(
  'auth_credentials',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    salt: text('salt').notNull(),
    algorithm: text('algorithm').default('Argon2id').notNull(),
    failedAttempts: integer('failed_attempts').default(0).notNull(),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cred_user_idx').on(table.userId),
  ]
);

// 3c. User Sessions (Active Session State & Secure Tokens)
export const userSessions = pgTable(
  'user_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    sessionToken: text('session_token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('sess_user_idx').on(table.userId),
    index('sess_school_idx').on(table.schoolId),
    uniqueIndex('sess_token_idx').on(table.sessionToken),
  ]
);


// 4. Students (Centralized Student Entity)
export const students = pgTable(
  'students',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    admissionNumber: text('admission_number').notNull(),
    nationalIdNumber: text('national_id_number'),
    firstName: text('first_name'),
    middleName: text('middle_name'),
    surname: text('surname'),
    fullName: text('full_name').notNull(),
    gender: text('gender').notNull(), // 'Female' | 'Male' | 'Other'
    dateOfBirth: text('date_of_birth').notNull(),
    admissionDate: text('admission_date'),
    academicStartingYear: text('academic_starting_year'),
    photoUrl: text('photo_url'),
    sectionCategory: text('section_category').default('Secondary').notNull(), // 'Nursery' | 'Primary' | 'Secondary'
    gradeLevel: text('grade_level').default('Grade 10').notNull(),
    stream: text('stream').default('Stream A').notNull(),
    status: text('status').default('active').notNull(), // 'active' | 'graduated' | 'transferred' | 'suspended' | 'withdrawn'
    enrolledDate: text('enrolled_date').notNull(),
    graduatedDate: text('graduated_date'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('student_school_idx').on(table.schoolId),
    uniqueIndex('school_admission_idx').on(table.schoolId, table.admissionNumber),
    index('student_status_idx').on(table.schoolId, table.status),
    index('student_section_idx').on(table.schoolId, table.sectionCategory),
  ]
);

// 4b. Student Class Transfers (Immutable Audit Trail)
export const studentClassTransfers = pgTable(
  'student_class_transfers',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    studentId: text('student_id').references(() => students.id, { onDelete: 'cascade' }).notNull(),
    fromClass: text('from_class').notNull(),
    toClass: text('to_class').notNull(),
    transferDate: text('transfer_date').notNull(),
    academicYear: text('academic_year').notNull(),
    reason: text('reason'),
    authorizedBy: text('authorized_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('transfer_school_student_idx').on(table.schoolId, table.studentId),
  ]
);

// 5. Parents and Guardians
export const parentsGuardians = pgTable(
  'parents_guardians',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    studentId: text('student_id').references(() => students.id, { onDelete: 'cascade' }).notNull(),
    fullName: text('full_name').notNull(),
    relationship: text('relationship').notNull(),
    phone: text('phone').notNull(),
    alternativePhone: text('alternative_phone'),
    email: text('email'),
    address: text('address'),
    isEmergencyContact: boolean('is_emergency_contact').default(true).notNull(),
  },
  (table) => [
    index('parent_school_student_idx').on(table.schoolId, table.studentId),
  ]
);

// 6. Teachers (Academic Faculty Directory)
export const teachers = pgTable(
  'teachers',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    staffId: text('staff_id').notNull(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    specialization: text('specialization').notNull(),
    status: text('status').default('active').notNull(), // 'active' | 'on_leave' | 'terminated'
    hiredDate: text('hired_date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('teacher_school_idx').on(table.schoolId),
    uniqueIndex('school_teacher_staff_id_idx').on(table.schoolId, table.staffId),
    uniqueIndex('school_teacher_email_idx').on(table.schoolId, table.email),
  ]
);

// 7. Academic Sessions (e.g. 2025/2026)
export const academicSessions = pgTable(
  'academic_sessions',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    name: text('name').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    isCurrent: boolean('is_current').default(false).notNull(),
    status: text('status').default('upcoming').notNull(),
  },
  (table) => [
    index('session_school_idx').on(table.schoolId),
  ]
);

// 8. Academic Terms (Terms / Semesters)
export const academicTerms = pgTable(
  'academic_terms',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    sessionId: text('session_id').references(() => academicSessions.id).notNull(),
    name: text('name').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    instructionalDays: integer('instructional_days').notNull(),
    isCurrent: boolean('is_current').default(false).notNull(),
    status: text('status').default('upcoming').notNull(),
  },
  (table) => [
    index('term_school_idx').on(table.schoolId),
  ]
);

// 9. Classes (Grade Levels)
export const classes = pgTable(
  'classes',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    name: text('name').notNull(), // e.g. 'Grade 10'
    gradeOrder: integer('grade_order').notNull(),
  },
  (table) => [
    index('class_school_idx').on(table.schoolId),
    uniqueIndex('school_class_name_idx').on(table.schoolId, table.name),
  ]
);

// 10. Sections (Streams)
export const sections = pgTable(
  'sections',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    classId: text('class_id').references(() => classes.id).notNull(),
    name: text('name').notNull(), // e.g. 'Science Stream A'
    roomNumber: text('room_number'),
    capacity: integer('capacity').default(40).notNull(),
  },
  (table) => [
    index('section_school_idx').on(table.schoolId),
    uniqueIndex('school_section_name_idx').on(table.schoolId, table.classId, table.name),
  ]
);

// 11. Subjects (Curriculum)
export const subjects = pgTable(
  'subjects',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    code: text('code').notNull(), // e.g. 'PHY-101'
    name: text('name').notNull(), // e.g. 'Physics & Robotics'
    department: text('department').notNull(),
  },
  (table) => [
    index('subject_school_idx').on(table.schoolId),
    uniqueIndex('school_subject_code_idx').on(table.schoolId, table.code),
  ]
);

// 12. Teacher Assignments
export const teacherAssignments = pgTable(
  'teacher_assignments',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    teacherId: text('teacher_id').references(() => teachers.id).notNull(),
    subjectId: text('subject_id').references(() => subjects.id).notNull(),
    classId: text('class_id').references(() => classes.id).notNull(),
    sectionId: text('section_id').references(() => sections.id),
    academicTermId: text('academic_term_id').references(() => academicTerms.id).notNull(),
  },
  (table) => [
    index('assignment_school_idx').on(table.schoolId),
    index('assignment_teacher_idx').on(table.teacherId),
  ]
);

// 13. Student Registrations (Term Enrollments)
export const studentRegistrations = pgTable(
  'student_registrations',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    studentId: text('student_id').references(() => students.id).notNull(),
    academicTermId: text('academic_term_id').references(() => academicTerms.id).notNull(),
    classId: text('class_id').references(() => classes.id).notNull(),
    sectionId: text('section_id').references(() => sections.id).notNull(),
    registrationDate: text('registration_date').notNull(),
    tuitionBilled: decimal('tuition_billed', { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [
    index('reg_school_idx').on(table.schoolId),
    uniqueIndex('student_term_enrollment_idx').on(table.schoolId, table.studentId, table.academicTermId),
  ]
);

// 14. Student Payments (Permanent & Immutable Financial Ledger)
export const studentPayments = pgTable(
  'student_payments',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    studentId: text('student_id').references(() => students.id).notNull(),
    academicTermId: text('academic_term_id').references(() => academicTerms.id).notNull(),
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    paymentDate: timestamp('payment_date', { withTimezone: true }).defaultNow().notNull(),
    paymentMethod: text('payment_method').notNull(), // 'Bank Transfer' | 'Cash' | 'Mobile Money' | 'POS'
    referenceNumber: text('reference_number').notNull(),
    purpose: text('purpose').notNull(), // 'Tuition' | 'Uniform' | 'Books' | 'Examination' | 'Transport'
    recordedBy: text('recorded_by').notNull(),
    receiptNumber: text('receipt_number').notNull(),
    isReversed: boolean('is_reversed').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payment_school_idx').on(table.schoolId),
    index('payment_student_idx').on(table.studentId),
    uniqueIndex('school_payment_ref_idx').on(table.schoolId, table.referenceNumber),
  ]
);

// 15. Graduation Records
export const graduationRecords = pgTable(
  'graduation_records',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    studentId: text('student_id').references(() => students.id).notNull(),
    graduationDate: text('graduation_date').notNull(),
    cohortYear: text('cohort_year').notNull(),
    academicClearance: boolean('academic_clearance').default(true).notNull(),
    financialClearance: boolean('financial_clearance').default(false).notNull(),
    certifiedBy: text('certified_by').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('grad_school_idx').on(table.schoolId),
    uniqueIndex('school_student_grad_idx').on(table.schoolId, table.studentId),
  ]
);

// 16. Communication Records
export const communicationRecords = pgTable(
  'communication_records',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    recipientGroup: text('recipient_group').notNull(),
    channel: text('channel').notNull(),
    subject: text('subject').notNull(),
    content: text('content').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
    sentBy: text('sent_by').notNull(),
    deliveredCount: integer('delivered_count').default(0).notNull(),
  },
  (table) => [
    index('comm_school_idx').on(table.schoolId),
    index('comm_sent_at_idx').on(table.schoolId, table.sentAt),
  ]
);

// 17. Module Registry
export const moduleRegistry = pgTable(
  'module_registry',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    moduleCode: text('module_code').notNull(), // 'MOD-01' through 'MOD-08'
    canonicalName: text('canonical_name').notNull(),
    currentName: text('current_name').notNull(),
    version: text('version').notNull(),
    status: text('status').default('installed').notNull(), // 'installed' | 'uninstalled' | 'disabled'
    isCore: boolean('is_core').default(false).notNull(),
    checksum: text('checksum').notNull(),
    installedAt: timestamp('installed_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('mod_reg_school_idx').on(table.schoolId),
    uniqueIndex('school_module_code_idx').on(table.schoolId, table.moduleCode),
  ]
);

// 18. Audit Logs (Immutable Multi-Tenant Security Trail)
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id').references(() => schools.id).notNull(),
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: text('details').notNull(),
    severity: text('severity').default('info').notNull(),
    timestamp: timestamp('timestamp', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_school_idx').on(table.schoolId),
    index('audit_timestamp_idx').on(table.schoolId, table.timestamp),
  ]
);

// 19. Universal Annual Subscription Configurations (Super Admin Controlled)
export const subscriptionConfigs = pgTable(
  'subscription_configs',
  {
    id: text('id').primaryKey(),
    applicationId: text('application_id').notNull().unique(),
    planId: text('plan_id').default('M2_ANNUAL_UNLIMITED').notNull(),
    planName: text('plan_name').default('Annual Subscription').notNull(),
    durationMonths: integer('duration_months').default(12).notNull(),
    registrationPeriodDays: integer('registration_period_days').default(15).notNull(),
    gracePeriodDays: integer('grace_period_days').default(15).notNull(),
    annualPrice: decimal('annual_price', { precision: 14, scale: 2 }).default('0').notNull(),
    currency: text('currency').default('NGN').notNull(),
    bankName: text('bank_name').default('').notNull(),
    accountName: text('account_name').default('').notNull(),
    accountNumber: text('account_number').default('').notNull(),
    branchOrSortCode: text('branch_or_sort_code'),
    bankInstructions: text('bank_instructions').default('').notNull(),
    supportEmail: text('support_email').default('').notNull(),
    supportPhone: text('support_phone').default('').notNull(),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  }
);

// 20. Organization Annual Subscriptions (Isolated by applicationId + organizationId)
export const organizationSubscriptions = pgTable(
  'organization_subscriptions',
  {
    id: text('id').primaryKey(),
    applicationId: text('application_id').notNull(),
    organizationId: text('organization_id').notNull(),
    organizationName: text('organization_name').notNull(),
    registeredAt: timestamp('registered_at', { withTimezone: true }).defaultNow().notNull(),
    registrationPeriodEndsAt: timestamp('registration_period_ends_at', { withTimezone: true }).notNull(),
    status: text('status').default('registration_period').notNull(),
    startDate: timestamp('start_date', { withTimezone: true }),
    expiryDate: timestamp('expiry_date', { withTimezone: true }),
    gracePeriodEndsAt: timestamp('grace_period_ends_at', { withTimezone: true }),
    isAdminRestricted: boolean('is_admin_restricted').default(false).notNull(),
    lastApprovedRequestId: text('last_approved_request_id'),
    lastActivatedAt: timestamp('last_activated_at', { withTimezone: true }),
    lastActivatedBy: text('last_activated_by'),
    renewalCount: integer('renewal_count').default(0).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('org_sub_app_org_unique').on(table.applicationId, table.organizationId),
    index('org_sub_status_idx').on(table.applicationId, table.status),
  ]
);

// 21. Subscription Manual Payment Requests & Receipt Metadata
export const subscriptionPaymentRequests = pgTable(
  'subscription_payment_requests',
  {
    id: text('id').primaryKey(),
    applicationId: text('application_id').notNull(),
    organizationId: text('organization_id').notNull(),
    organizationName: text('organization_name').notNull(),
    submittedByUserId: text('submitted_by_user_id').notNull(),
    submittedByName: text('submitted_by_name').notNull(),
    submittedByEmail: text('submitted_by_email'),
    amount: decimal('amount', { precision: 14, scale: 2 }).notNull(),
    currency: text('currency').notNull(),
    transactionReference: text('transaction_reference').notNull(),
    paymentDate: text('payment_date').notNull(),
    note: text('note'),
    receiptStorageKey: text('receipt_storage_key'),
    receiptOriginalFilename: text('receipt_original_filename'),
    receiptMimeType: text('receipt_mime_type'),
    receiptSizeBytes: integer('receipt_size_bytes'),
    receiptSha256: text('receipt_sha256'),
    receiptUploadedAt: timestamp('receipt_uploaded_at', { withTimezone: true }),
    status: text('status').default('pending').notNull(),
    requestType: text('request_type').default('initial_activation').notNull(),
    verifiedByUserId: text('verified_by_user_id'),
    verifiedByName: text('verified_by_name'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    reviewedByUserId: text('reviewed_by_user_id'),
    reviewedByName: text('reviewed_by_name'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    resultingStartDate: timestamp('resulting_start_date', { withTimezone: true }),
    resultingExpiryDate: timestamp('resulting_expiry_date', { withTimezone: true }),
    idempotencyKey: text('idempotency_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sub_pay_ref_unique').on(table.applicationId, table.organizationId, table.transactionReference),
    index('sub_pay_status_idx').on(table.applicationId, table.status),
  ]
);

// 22. Subscription History
export const subscriptionHistory = pgTable(
  'subscription_history',
  {
    id: text('id').primaryKey(),
    applicationId: text('application_id').notNull(),
    organizationId: text('organization_id').notNull(),
    organizationName: text('organization_name').notNull(),
    eventType: text('event_type').notNull(),
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    startDate: timestamp('start_date', { withTimezone: true }),
    expiryDate: timestamp('expiry_date', { withTimezone: true }),
    amount: decimal('amount', { precision: 14, scale: 2 }),
    currency: text('currency'),
    requestId: text('request_id'),
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('sub_history_org_idx').on(table.applicationId, table.organizationId, table.createdAt)]
);

// 23. Subscription Audit Logs
export const subscriptionAuditLogs = pgTable(
  'subscription_audit_logs',
  {
    id: text('id').primaryKey(),
    applicationId: text('application_id').notNull(),
    organizationId: text('organization_id'),
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: text('details').notNull(),
    severity: text('severity').default('info').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('sub_audit_app_idx').on(table.applicationId, table.createdAt)]
);

// 24. Subscription Notifications
export const subscriptionNotifications = pgTable(
  'subscription_notifications',
  {
    id: text('id').primaryKey(),
    applicationId: text('application_id').notNull(),
    organizationId: text('organization_id').notNull(),
    recipientScope: text('recipient_scope').default('org_admin').notNull(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    dedupeKey: text('dedupe_key').notNull().unique(),
    isReadByAdmin: boolean('is_read_by_admin').default(false).notNull(),
    isReadBySuperAdmin: boolean('is_read_by_super_admin').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('sub_notif_org_idx').on(table.applicationId, table.organizationId, table.createdAt)]
);

// --- Drizzle Schema Relations ---

export const schoolsRelations = relations(schools, ({ one, many }) => ({
  configuration: one(schoolConfigurations, {
    fields: [schools.id],
    references: [schoolConfigurations.schoolId],
  }),
  users: many(users),
  students: many(students),
  teachers: many(teachers),
  sessions: many(academicSessions),
  terms: many(academicTerms),
  payments: many(studentPayments),
  modules: many(moduleRegistry),
  auditLogs: many(auditLogs),
}));

export const schoolConfigurationsRelations = relations(schoolConfigurations, ({ one }) => ({
  school: one(schools, {
    fields: [schoolConfigurations.schoolId],
    references: [schools.id],
  }),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  school: one(schools, {
    fields: [students.schoolId],
    references: [schools.id],
  }),
  guardians: many(parentsGuardians),
  registrations: many(studentRegistrations),
  payments: many(studentPayments),
  graduation: one(graduationRecords, {
    fields: [students.id],
    references: [graduationRecords.studentId],
  }),
}));

export const teachersRelations = relations(teachers, ({ one, many }) => ({
  school: one(schools, {
    fields: [teachers.schoolId],
    references: [schools.id],
  }),
  assignments: many(teacherAssignments),
}));

export const paymentsRelations = relations(studentPayments, ({ one }) => ({
  school: one(schools, {
    fields: [studentPayments.schoolId],
    references: [schools.id],
  }),
  student: one(students, {
    fields: [studentPayments.studentId],
    references: [students.id],
  }),
  term: one(academicTerms, {
    fields: [studentPayments.academicTermId],
    references: [academicTerms.id],
  }),
}));
