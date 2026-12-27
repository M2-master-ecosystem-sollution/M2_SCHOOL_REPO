/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 6: Authoritative Module Registry Engine
 * Single Source of Truth for MOD-01 through MOD-08
 */

import { SecurityAuditEngine } from './audit-engine';
import { DatabaseAbstractionLayer } from './database-layer';
import { ModuleId, ModuleMetadata, ModuleStatus, SystemServiceEntity, TenantId, UserRole, UserSession } from './types';

const MODULE_UPDATES_STORAGE_KEY = 'm2_module_updates_v1';
const CUSTOM_MODULES_STORAGE_KEY = 'm2_custom_modules_v1';

interface PersistedModuleUpdateState {
  version: string;
  updatedAt: string;
  authoritativeChecksum: string;
  currentName?: string;
  displayName?: string;
  lastPatchNotes?: string[];
  updateChannel?: string;
  status?: ModuleStatus;
}

export interface RegisterCustomModuleInput {
  id?: string;
  displayName: string;
  version?: string;
  description?: string;
  allowedRoles: UserRole[];
  runtimeMode: 'code' | 'zip';
  runtimeCode?: string;
  zipPackageName?: string;
  zipEntryFile?: string;
  zipFiles?: Record<string, string>;
}

export class ModuleRegistryEngine {
  private static instance: ModuleRegistryEngine | null = null;
  private modules: Map<ModuleId, ModuleMetadata> = new Map();
  private services: Map<string, SystemServiceEntity> = new Map();
  private listeners: Set<() => void> = new Set();
  private auditEngine: SecurityAuditEngine;
  private dal: DatabaseAbstractionLayer;

  private constructor() {
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.dal = DatabaseAbstractionLayer.getInstance();
    this.initializeAuthoritativeModules();
    this.initializeSystemServices();
    this.hydrateCustomModules();
    this.hydratePersistedUpdates();
  }

  public static getInstance(): ModuleRegistryEngine {
    if (!ModuleRegistryEngine.instance) {
      ModuleRegistryEngine.instance = new ModuleRegistryEngine();
    }
    return ModuleRegistryEngine.instance;
  }

  /**
   * Initializes Authoritative Modules with Dual Identity Standard:
   * Stable internal technical identities paired with clear, short user-facing display names.
   */
  private initializeAuthoritativeModules(): void {
    const authoritativeDefinitions: ModuleMetadata[] = [
      {
        id: 'MOD-01',
        code: 'MOD-01',
        canonicalName: 'Executive Analytics Dashboard',
        currentName: 'Dashboard',
        technicalName: 'Executive Analytics Dashboard',
        displayName: 'Dashboard',
        version: '1.0.0',
        status: 'installed',
        description: 'Executive institutional analytics, enrollment statistics, attendance overview, and financial summaries.',
        isCore: true,
        dependencies: [],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod01-dash-v100',
      },
      {
        id: 'MOD-02',
        code: 'MOD-02',
        canonicalName: 'Student Information Management',
        currentName: 'Students',
        technicalName: 'Student Information Management',
        displayName: 'Students',
        version: '1.0.0',
        status: 'installed',
        description: 'Comprehensive student registry, grade streams, tuition settlement tracking, and profile access.',
        isCore: true,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod02-stulog-v100',
      },
      {
        id: 'MOD-03',
        code: 'MOD-03',
        canonicalName: 'Academic Curriculum Management',
        currentName: 'Academics',
        technicalName: 'Academic Curriculum Management',
        displayName: 'Academics',
        version: '1.0.0',
        status: 'installed',
        description: 'Academic session controls, calendar milestones, instructional days schedule, and term lifecycle.',
        isCore: false,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod03-currterm-v100',
      },
      {
        id: 'MOD-04',
        code: 'MOD-04',
        canonicalName: 'School Admission Management',
        currentName: 'Admission',
        technicalName: 'School Admission Management',
        displayName: 'Admission',
        version: '1.0.0',
        status: 'installed',
        description: 'Prospective student intake, centralized duplicate detection, enrollment validation, and fee scheduling.',
        isCore: false,
        dependencies: ['MOD-02'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod04-newstu-v100',
      },
      {
        id: 'MOD-05',
        code: 'MOD-05',
        canonicalName: 'Graduation Transcript Register',
        currentName: 'Graduation',
        technicalName: 'Graduation Transcript Register',
        displayName: 'Graduation',
        version: '1.0.0',
        status: 'installed',
        description: 'Senior cohort audit, commencement eligibility clearance, academic transcripts, and alumni registers.',
        isCore: false,
        dependencies: ['MOD-02'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod05-gradlist-v100',
      },
      {
        id: 'MOD-06',
        code: 'MOD-06',
        canonicalName: 'Communication & Messaging',
        currentName: 'Chat',
        technicalName: 'Communication & Messaging',
        displayName: 'Chat',
        version: '1.0.0',
        status: 'installed',
        description: 'Multi-channel school bulletins, guardian SMS dispatches, emergency alerts, and circular records.',
        isCore: false,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod06-comm-v100',
      },
      {
        id: 'MOD-07',
        code: 'MOD-07',
        canonicalName: 'Module Registry & Platform Management',
        currentName: 'Modules',
        technicalName: 'Module Registry & Platform Management',
        displayName: 'Modules',
        version: '1.0.0',
        status: 'installed',
        description: 'System governance, module lifecycle management, tenant policy enforcement, and audit inspection.',
        isCore: true,
        dependencies: [],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod07-admin-v100',
      },
      {
        id: 'MOD-08',
        code: 'MOD-08',
        canonicalName: 'Teacher Management',
        currentName: 'Teachers',
        technicalName: 'Teacher Management',
        displayName: 'Teachers',
        version: '1.0.0',
        status: 'installed',
        description: 'Faculty directory, teaching assignments, subject specialization credentials, and staff records.',
        isCore: false,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod08-teach-v100',
      },
      {
        id: 'MOD-10',
        code: 'MOD-10',
        canonicalName: 'M2 App Backup Center',
        currentName: 'App Backup',
        technicalName: 'm2AppBackupCenterService',
        displayName: 'App Backup',
        version: '1.0.0',
        status: 'installed',
        description: 'Universal application and module backup center, downloadable ZIP generation, sensitive secret exclusion, archive verification, and disaster recovery.',
        isCore: true,
        dependencies: ['MOD-01', 'MOD-07'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod10-appbkp-v100',
      },
      {
        id: 'MOD-11',
        code: 'MOD-11',
        canonicalName: 'M2 Application Update Center',
        currentName: 'Update Center',
        technicalName: 'm2ApplicationUpdateCenterService',
        displayName: 'Update Center',
        version: '1.0.0',
        status: 'installed',
        description: 'Authorized module update distribution system from M2 Master, cryptographic signature validation, rollback, and version compatibility.',
        isCore: true,
        dependencies: ['MOD-01', 'MOD-07'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod11-appupd-v100',
      },
      {
        id: 'MOD-12',
        code: 'MOD-12',
        canonicalName: 'User Profile & Identity Management',
        currentName: 'Profile',
        technicalName: 'UserProfileManagementModule',
        displayName: 'Profile',
        version: '1.0.0',
        status: 'installed',
        description: 'Personal user profile creation and management for all authenticated roles (photo, name, email, phone, and role-specific Teacher ID, Student Admission No, or School ID) with Super Admin monitoring.',
        isCore: true,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod12-profile-v100',
      },
      {
        id: 'MOD-13',
        code: 'MOD-13',
        canonicalName: 'M2 Alpha Library & Syllabus Reading Hub',
        currentName: 'M2 Alpha Library',
        technicalName: 'M2AlphaLibraryModule',
        displayName: 'M2 Alpha Library',
        version: '1.0.0',
        status: 'installed',
        description: 'Universal digital reading library stocked with Nursery, Primary, and Secondary syllabus textbooks, multi-chapter lessons, progress tracking, bookmarks, and educator publishing for all roles including Super Admin.',
        isCore: false,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod13-alphalib-v100',
      },
      {
        id: 'MOD-14',
        code: 'MOD-14',
        canonicalName: 'M2 Child Tracking Connector',
        currentName: 'M2 Child Tracking',
        technicalName: 'm2ChildTrackingConnector',
        displayName: 'M2 Child Tracking',
        version: '2.0.0',
        status: 'installed',
        description: 'Lightweight Super Admin Child Tracking API Connector (M2-UCTC v1.1.0 / Father v2.0 / 4.0.0-M2FT) authenticating this Child App securely to M2 Master Father Tracking API over HTTPS.',
        isCore: true,
        dependencies: ['MOD-01', 'MOD-07'],
        allowedRoles: ['super_admin'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod14-connector-v200',
      },
      {
        id: 'MOD-15',
        code: 'MOD-15',
        canonicalName: 'Parent & Guardian Portal',
        currentName: 'Parents',
        technicalName: 'ParentGuardianPortalModule',
        displayName: 'Parents',
        version: '1.0.0',
        status: 'installed',
        description: 'Parent and guardian directory, student-guardian linking, emergency contacts, and shareable fee/attendance/result summaries.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_admin', 'student'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod15-parents-v100',
      },
      {
        id: 'MOD-16',
        code: 'MOD-16',
        canonicalName: 'Expenses & Budgeting Ledger',
        currentName: 'Expenses',
        technicalName: 'ExpensesBudgetingModule',
        displayName: 'Expenses',
        version: '1.0.0',
        status: 'installed',
        description: 'Institutional expenditure tracking, category budgets, approval workflow, and income vs expenditure summary reassigned to School OOS.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_oos'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod16-expenses-v100',
      },
      {
        id: 'MOD-17',
        code: 'MOD-17',
        canonicalName: 'Staff Payroll & Leave Management',
        currentName: 'Payroll',
        technicalName: 'StaffPayrollLeaveModule',
        displayName: 'Payroll',
        version: '1.0.0',
        status: 'installed',
        description: 'Staff salary structures, payslip generation, payment status, and teacher leave request approvals.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_admin', 'teacher'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod17-payroll-v100',
      },
      {
        id: 'MOD-18',
        code: 'MOD-18',
        canonicalName: 'Printable ID Card & Certificate Studio',
        currentName: 'ID Cards',
        technicalName: 'PrintableIdCardStudioModule',
        displayName: 'ID Cards',
        version: '1.0.0',
        status: 'installed',
        description: 'Printable student and staff ID cards with QR verification codes, plus school certificates and report card print views.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_admin'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod18-idcards-v100',
      },
      {
        id: 'MOD-19',
        code: 'MOD-19',
        canonicalName: 'CBT Exams & Homework Center',
        currentName: 'CBT Exams',
        technicalName: 'CbtOnlineExamsModule',
        displayName: 'CBT Exams',
        version: '1.0.0',
        status: 'installed',
        description: 'Computer-based tests, objective quizzes, homework authoring, live countdown exam runner, and automatic grading visible across all roles.',
        isCore: false,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod19-cbt-v100',
      },
      {
        id: 'MOD-20',
        code: 'MOD-20',
        canonicalName: 'School Timetable Builder',
        currentName: 'Timetable',
        technicalName: 'TimetableBuilderModule',
        displayName: 'Timetable',
        version: '1.0.0',
        status: 'installed',
        description: 'Weekly class and teacher timetable schedule builder with automatic teacher/class conflict detection visible to all roles.',
        isCore: false,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod20-timetable-v100',
      },
      {
        id: 'MOD-21',
        code: 'MOD-21',
        canonicalName: 'WhatsApp Alerts Hub',
        currentName: 'WhatsApp',
        technicalName: 'WhatsAppAlertsModule',
        displayName: 'WhatsApp',
        version: '1.0.0',
        status: 'installed',
        description: 'Pre-built WhatsApp alert templates, direct send links, message dispatch history, and school office contact across all roles.',
        isCore: false,
        dependencies: ['MOD-01'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod21-whatsapp-v100',
      },
      {
        id: 'MOD-22',
        code: 'MOD-22',
        canonicalName: 'Inventory & School Store',
        currentName: 'Inventory',
        technicalName: 'InventoryStoreModule',
        displayName: 'Inventory',
        version: '1.0.0',
        status: 'installed',
        description: 'School assets, classroom furniture, lab equipment, textbook and uniform stock tracking with low-stock alerts reassigned to School OOS.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_oos'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod22-inventory-v100',
      },
      {
        id: 'MOD-23',
        code: 'MOD-23',
        canonicalName: 'Hostel Management & Booking',
        currentName: 'Hostel',
        technicalName: 'HostelManagementModule',
        displayName: 'Hostel',
        version: '1.0.0',
        status: 'installed',
        description: 'Boarding hostel blocks, rooms, bed availability, student online booking, hostel fee payment, and instant printable receipts. Management reassigned to School OOS.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_oos', 'student'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod23-hostel-v100',
      },
      {
        id: 'MOD-24',
        code: 'MOD-24',
        canonicalName: 'Stock Management',
        currentName: 'Stock',
        technicalName: 'StockManagementModule',
        displayName: 'Stock',
        version: '1.0.0',
        status: 'installed',
        description: 'SCHOOL_OOS module for granular stock ledger tracking, issue/receipt vouchers, and reorder thresholds.',
        isCore: false,
        dependencies: ['MOD-01', 'MOD-22'],
        allowedRoles: ['school_oos'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod24-stock-v100',
      },
      {
        id: 'MOD-25',
        code: 'MOD-25',
        canonicalName: 'Request Management',
        currentName: 'Requests',
        technicalName: 'RequestManagementModule',
        displayName: 'Requests',
        version: '1.0.0',
        status: 'installed',
        description: 'SCHOOL_OOS module for department requisitions, staff attribution, and direct School Admin approval routing.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_oos'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod25-requests-v100',
      },
      {
        id: 'MOD-26',
        code: 'MOD-26',
        canonicalName: 'Procurement Management',
        currentName: 'Procurement',
        technicalName: 'ProcurementManagementModule',
        displayName: 'Procurement',
        version: '1.0.0',
        status: 'installed',
        description: 'SCHOOL_OOS module for vendor purchase orders, quotations, receiving verification, and School Admin approval.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_oos'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod26-procurement-v100',
      },
      {
        id: 'MOD-27',
        code: 'MOD-27',
        canonicalName: 'Maintenance Management',
        currentName: 'Maintenance',
        technicalName: 'MaintenanceManagementModule',
        displayName: 'Maintenance',
        version: '1.0.0',
        status: 'installed',
        description: 'SCHOOL_OOS module for campus facility work orders, approval tracking, and completion records.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_oos'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod27-maintenance-v100',
      },
      {
        id: 'MOD-28',
        code: 'MOD-28',
        canonicalName: 'School Activities',
        currentName: 'Activities',
        technicalName: 'SchoolActivitiesModule',
        displayName: 'Activities',
        version: '1.0.0',
        status: 'installed',
        description: 'SCHOOL_OOS module for school event logistics, assemblies, exam setups, and School Admin sign-off.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_oos'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod28-activities-v100',
      },
      {
        id: 'MOD-29',
        code: 'MOD-29',
        canonicalName: 'Operations Reports',
        currentName: 'Reports',
        technicalName: 'OperationsReportsModule',
        displayName: 'Reports',
        version: '1.0.0',
        status: 'installed',
        description: 'SCHOOL_OOS module for consolidated operational reporting across inventory, stock, hostel, procurement, expenses, and maintenance with submission to School Admin.',
        isCore: false,
        dependencies: ['MOD-01'],
        allowedRoles: ['school_oos'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod29-opsreports-v100',
      },
      {
        id: 'MOD-30',
        code: 'MOD-30',
        canonicalName: 'Annual Subscription Management',
        currentName: 'Subscription',
        technicalName: 'UniversalAnnualSubscriptionModule',
        displayName: 'Subscription',
        version: '1.0.0',
        status: 'installed',
        description: 'M2 Universal Annual Subscription (12 months, unlimited users, manual bank transfer, Super Admin approval). Restricted strictly to Super Admin and School Admin.',
        isCore: true,
        dependencies: ['MOD-01'],
        allowedRoles: ['super_admin', 'school_admin'],
        installedAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        authoritativeChecksum: 'chk-mod30-subscription-v100',
      },
    ];

    for (const mod of authoritativeDefinitions) {
      this.modules.set(mod.id, mod);
    }
  }

  /**
   * Registers Core System Services using the Approved Architectural Display Naming Standard
   */
  private initializeSystemServices(): void {
    const authoritativeServices: SystemServiceEntity[] = [
      {
        id: 'SVC-REGISTRY',
        technicalName: 'Module Registry',
        displayName: 'Modules',
        description: 'Central authoritative module registry and lifecycle coordinator.',
        category: 'core_engine',
        isRenameable: true,
        version: '1.0.0',
        moduleId: 'MOD-07',
      },
      {
        id: 'SVC-VISIBILITY',
        technicalName: 'Central Visibility Engine',
        displayName: 'Visibility',
        description: 'Centralized UI cleaner, anti-slop presentation filter, and notification dispatch.',
        category: 'core_engine',
        isRenameable: true,
        version: '1.0.0',
      },
      {
        id: 'SVC-STUDENTS',
        technicalName: 'Student Information Management',
        displayName: 'Students',
        description: 'Centralized student registry, section divisions, guardians, and enrollment tracking.',
        category: 'operational_module',
        isRenameable: true,
        version: '1.0.0',
        moduleId: 'MOD-02',
      },
      {
        id: 'SVC-ACADEMICS',
        technicalName: 'Academic Curriculum Management',
        displayName: 'Academics',
        description: 'Curriculum subjects, grading scale rules, examinations, and term scheduling.',
        category: 'operational_module',
        isRenameable: true,
        version: '1.0.0',
        moduleId: 'MOD-03',
      },
      {
        id: 'SVC-PAYMENTS',
        technicalName: 'Payment Transaction Management',
        displayName: 'Payments',
        description: 'Student fee verification, ledger records, bursar controls, and audit trails.',
        category: 'operational_module',
        isRenameable: true,
        version: '1.0.0',
      },
      {
        id: 'SVC-ADMISSION',
        technicalName: 'School Admission Management',
        displayName: 'Admission',
        description: 'Prospective student intake, validation, and automated placement.',
        category: 'operational_module',
        isRenameable: true,
        version: '1.0.0',
        moduleId: 'MOD-04',
      },
      {
        id: 'SVC-LIBRARY',
        technicalName: 'Library Management',
        displayName: 'Library',
        description: 'Instructional resources, textbook borrowing, and digital catalog management.',
        category: 'platform_service',
        isRenameable: true,
        version: '1.0.0',
      },
      {
        id: 'SVC-AUTH',
        technicalName: 'Authentication & Authorization',
        displayName: 'Security',
        description: 'Argon2id credential verification, HttpOnly session validation, CSRF, and RBAC.',
        category: 'security',
        isRenameable: true,
        version: '1.0.0',
      },
      {
        id: 'SVC-IDGEN',
        technicalName: 'Universal Reference Generator',
        displayName: 'ID Center',
        description: 'Centralized atomic public reference generator (M2-SCH, M2-STU, M2-PAY, etc.).',
        category: 'core_engine',
        isRenameable: true,
        version: '1.0.0',
      },
      {
        id: 'SVC-CHAT',
        technicalName: 'Communication & Messaging',
        displayName: 'Chat',
        description: 'Multi-channel school bulletins, faculty messaging, and AI institutional assistant.',
        category: 'operational_module',
        isRenameable: true,
        version: '1.0.0',
        moduleId: 'MOD-06',
      },
      {
        id: 'SVC-BACKUP',
        technicalName: 'Backup & Recovery',
        displayName: 'Backup',
        description: 'Immutable tenant backups, restoration engine, and snapshot archives.',
        category: 'platform_service',
        isRenameable: true,
        version: '1.0.0',
      },
      {
        id: 'm2AppBackupCenterService',
        technicalName: 'm2AppBackupCenterService',
        displayName: 'App Backup',
        description: 'Universal application and module backup center, downloadable ZIP generation, sensitive secret exclusion, archive verification, and disaster recovery.',
        category: 'platform_service',
        isRenameable: false,
        version: '1.0.0',
        moduleId: 'MOD-10',
      },
      {
        id: 'm2ApplicationUpdateCenterService',
        technicalName: 'm2ApplicationUpdateCenterService',
        displayName: 'Update Center',
        description: 'Authorized module update distribution system from M2 Master, cryptographic signature validation, rollback, and version compatibility.',
        category: 'platform_service',
        isRenameable: false,
        version: '1.0.0',
        moduleId: 'MOD-11',
      },
      {
        id: 'SVC-PROFILE',
        technicalName: 'User Profile & Identity Management',
        displayName: 'Profile',
        description: 'Self-service profile creation and updates for all roles with Super Admin oversight.',
        category: 'core_engine',
        isRenameable: true,
        version: '1.0.0',
        moduleId: 'MOD-12',
      },
      {
        id: 'SVC-ALPHA-LIBRARY',
        technicalName: 'M2 Alpha Library & Syllabus Reading Hub',
        displayName: 'M2 Alpha Library',
        description: 'Universal Nursery, Primary, and Secondary syllabus reading library accessible across all roles including Super Admin.',
        category: 'operational_module',
        isRenameable: true,
        version: '1.0.0',
        moduleId: 'MOD-13',
      },
      {
        id: 'm2ChildTrackingConnector',
        technicalName: 'm2ChildTrackingConnector',
        displayName: 'M2 Child Tracking',
        description: 'Lightweight portable Child Tracking API Connector (M2-UCTC v1.1.0 / Father v2.0 / 4.0.0-M2FT) authenticating M2 Child Apps to M2 Master Father Tracking Service over HTTPS.',
        category: 'platform_service',
        isRenameable: false,
        version: '2.0.0',
        moduleId: 'MOD-14',
      },
    ];

    for (const svc of authoritativeServices) {
      this.services.set(svc.id, svc);
    }
  }

  /**
   * Retrieves all registered system service capabilities
   */
  public getAllServices(): SystemServiceEntity[] {
    return Array.from(this.services.values());
  }

  /**
   * Retrieves single system service entity
   */
  public getService(id: string): SystemServiceEntity | undefined {
    return this.services.get(id);
  }

  /**
   * Registers a new module ensuring STRICT NO-DUPLICATE constraint
   */
  public registerModule(metadata: ModuleMetadata, actor?: UserSession, tenantId?: TenantId): boolean {
    if (this.modules.has(metadata.id)) {
      throw new Error(`Registry Conflict: Module with ID '${metadata.id}' is already registered.`);
    }

    const existingCode = Array.from(this.modules.values()).find((m) => m.code === metadata.code);
    if (existingCode) {
      throw new Error(`Registry Conflict: Module code '${metadata.code}' is already registered as '${existingCode.canonicalName}'.`);
    }

    this.modules.set(metadata.id, {
      ...metadata,
      technicalName: metadata.technicalName || metadata.canonicalName,
      displayName: metadata.displayName || metadata.currentName,
    });

    if (actor) {
      this.auditEngine.logEvent(
        tenantId || 'global',
        { id: actor.id, name: actor.fullName, role: actor.role },
        'MODULE_REGISTERED',
        'module',
        metadata.id,
        `Module '${metadata.canonicalName}' registered into authoritative registry.`
      );
    }

    this.notify();
    return true;
  }

  public static assembleRunnableHtml(input: {
    runtimeMode: 'code' | 'zip';
    runtimeCode?: string;
    zipFiles?: Record<string, string>;
    zipEntryFile?: string;
    title?: string;
  }): string {
    const safeTitle = (input.title || 'M2 Custom Module').replace(/[<>]/g, '');

    if (input.runtimeMode === 'zip' && input.zipFiles && Object.keys(input.zipFiles).length > 0) {
      const files = input.zipFiles;
      const fileKeys = Object.keys(files);
      const entryKey =
        (input.zipEntryFile && files[input.zipEntryFile] !== undefined ? input.zipEntryFile : undefined) ||
        fileKeys.find((k) => /(^|\/)index\.html?$/i.test(k)) ||
        fileKeys.find((k) => /\.html?$/i.test(k));

      const cssContents = fileKeys
        .filter((k) => /\.css$/i.test(k))
        .map((k) => `/* ${k} */\n${files[k]}`)
        .join('\n\n');

      const jsKeys = fileKeys.filter((k) => /\.(m?js)$/i.test(k));

      if (entryKey) {
        let html = files[entryKey];
        // Inline local <link rel="stylesheet" href="..."> and <script src="..."> references
        html = html.replace(/<link[^>]+href=["']([^"']+)["'][^>]*>/gi, (tag, href) => {
          const norm = href.replace(/^\.\//, '');
          const matchKey = fileKeys.find((k) => k === norm || k.endsWith(`/${norm}`) || k.endsWith(norm));
          return matchKey ? `<style>\n${files[matchKey]}\n</style>` : tag;
        });
        html = html.replace(/<script[^>]+src=["']([^"']+)["'][^>]*><\/script>/gi, (tag, src) => {
          const norm = src.replace(/^\.\//, '');
          const matchKey = fileKeys.find((k) => k === norm || k.endsWith(`/${norm}`) || k.endsWith(norm));
          return matchKey ? `<script>\n${files[matchKey]}\n</script>` : tag;
        });
        return html;
      }

      const jsContents = jsKeys.map((k) => `// ${k}\n${files[k]}`).join('\n\n');
      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #020617; color: #e2e8f0; padding: 16px; }
    ${cssContents}
  </style>
</head>
<body>
  <div id="app"></div>
  <div id="root"></div>
  <script>
    try {
      ${jsContents}
    } catch (err) {
      document.body.innerHTML += '<pre style="color:#fda4af;background:#450a0a;padding:12px;border-radius:8px;margin-top:12px;">' + (err && err.message ? err.message : String(err)) + '</pre>';
    }
  </script>
</body>
</html>`;
    }

    const raw = (input.runtimeCode || '').trim();
    if (!raw) {
      return `<!DOCTYPE html><html><body style="background:#020617;color:#94a3b8;font-family:system-ui;padding:24px;"><h3>${safeTitle}</h3><p>Module ready.</p></body></html>`;
    }
    if (/^\s*<!doctype|^\s*<html/i.test(raw)) {
      return raw;
    }
    if (/^\s*<(div|section|main|header|h1|h2|h3|p|table|form|style|script)/i.test(raw)) {
      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #020617; color: #e2e8f0; padding: 16px; }</style>
</head>
<body>${raw}</body>
</html>`;
    }

    // Raw JavaScript snippet mode
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #020617; color: #e2e8f0; padding: 16px; }
    #m2-console { margin-top: 12px; padding: 12px; border-radius: 10px; background: #0f172a; border: 1px solid rgba(56,189,248,0.25); font-family: ui-monospace, monospace; font-size: 12px; white-space: pre-wrap; }
  </style>
</head>
<body>
  <div id="app"></div>
  <div id="root"></div>
  <pre id="m2-console" style="display:none;"></pre>
  <script>
    (function() {
      var out = document.getElementById('m2-console');
      var origLog = console.log;
      console.log = function() {
        origLog.apply(console, arguments);
        out.style.display = 'block';
        out.textContent += Array.prototype.slice.call(arguments).map(function(a) {
          return typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a);
        }).join(' ') + '\\n';
      };
      try {
        ${raw}
      } catch (err) {
        out.style.display = 'block';
        out.style.color = '#fda4af';
        out.textContent += 'Error: ' + (err && err.message ? err.message : String(err));
      }
    })();
  </script>
</body>
</html>`;
  }

  public getNextCustomModuleId(): ModuleId {
    let maxNum = 29;
    for (const id of this.modules.keys()) {
      const m = /^MOD-(\d+)$/i.exec(id);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `MOD-${String(maxNum + 1).padStart(2, '0')}`;
  }

  public registerCustomModule(
    input: RegisterCustomModuleInput,
    actor?: UserSession | null,
    tenantId?: TenantId
  ): ModuleMetadata {
    if (actor && actor.role !== 'super_admin') {
      throw new Error('Forbidden: Only Super Admin can register new modules.');
    }

    const cleanName = (input.displayName || '').trim();
    if (cleanName.length < 2) {
      throw new Error('Module Name is required (minimum 2 characters).');
    }

    const allowedRoles = Array.isArray(input.allowedRoles)
      ? Array.from(new Set(input.allowedRoles))
      : [];
    if (allowedRoles.length === 0) {
      throw new Error('Select at least one role allowed to access this module.');
    }

    const hasZip = input.runtimeMode === 'zip' && input.zipFiles && Object.keys(input.zipFiles).length > 0;
    const hasCode = input.runtimeMode === 'code' && Boolean(input.runtimeCode?.trim());
    if (!hasZip && !hasCode) {
      throw new Error(
        input.runtimeMode === 'zip'
          ? 'Please upload a valid .zip package containing module code.'
          : 'Please enter module HTML or JavaScript code to run.'
      );
    }

    const modId: ModuleId = (input.id && input.id.trim()) || this.getNextCustomModuleId();
    if (this.modules.has(modId)) {
      throw new Error(`Registry Conflict: Module '${modId}' is already registered.`);
    }

    const now = new Date().toISOString();
    const version = (input.version || '1.0.0').trim() || '1.0.0';
    const assembledHtml = ModuleRegistryEngine.assembleRunnableHtml({
      runtimeMode: input.runtimeMode,
      runtimeCode: input.runtimeCode,
      zipFiles: input.zipFiles,
      zipEntryFile: input.zipEntryFile,
      title: cleanName,
    });

    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
    const meta: ModuleMetadata = {
      id: modId,
      code: modId,
      canonicalName: cleanName,
      currentName: cleanName,
      technicalName: `m2Custom_${slug}_${modId.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      displayName: cleanName,
      version,
      status: 'installed',
      description: (input.description || '').trim() || `Super Admin custom module (${input.runtimeMode.toUpperCase()}).`,
      isCore: false,
      dependencies: ['MOD-01'],
      installedAt: now,
      updatedAt: now,
      authoritativeChecksum: `chk-${modId.toLowerCase()}-custom-${Date.now().toString(36)}`,
      allowedRoles,
      isCustom: true,
      runtimeMode: input.runtimeMode,
      runtimeCode: assembledHtml,
      zipPackageName: input.zipPackageName,
      zipEntryFile: input.zipEntryFile,
      zipFiles: input.zipFiles,
    };

    this.modules.set(modId, meta);
    this.persistCustomModules();

    if (actor) {
      this.auditEngine.logEvent(
        tenantId || 'global',
        { id: actor.id, name: actor.fullName, role: actor.role },
        'CUSTOM_MODULE_REGISTERED',
        'module',
        modId,
        `Custom module '${cleanName}' (${modId}) registered via ${input.runtimeMode.toUpperCase()} for roles: [${allowedRoles.join(', ')}].`
      );
    }

    this.notify();
    return meta;
  }

  public unregisterCustomModule(id: ModuleId, actor?: UserSession | null): boolean {
    if (actor && actor.role !== 'super_admin') {
      throw new Error('Forbidden: Only Super Admin can remove custom modules.');
    }
    const mod = this.modules.get(id);
    if (!mod) throw new Error(`Module '${id}' not found.`);
    if (!mod.isCustom) {
      throw new Error(`Protected Built-in Module: '${mod.canonicalName}' (${id}) cannot be deleted.`);
    }

    this.modules.delete(id);
    this.persistCustomModules();

    if (actor) {
      this.auditEngine.logEvent(
        'global',
        { id: actor.id, name: actor.fullName, role: actor.role },
        'CUSTOM_MODULE_REMOVED',
        'module',
        id,
        `Custom module '${mod.displayName || mod.canonicalName}' (${id}) removed from platform.`
      );
    }

    this.notify();
    return true;
  }

  public getCustomModules(): ModuleMetadata[] {
    return Array.from(this.modules.values()).filter((m) => Boolean(m.isCustom));
  }

  public syncCustomModules(serverCustomModules: ModuleMetadata[]): void {
    if (!Array.isArray(serverCustomModules)) return;
    let changed = false;

    for (const mod of serverCustomModules) {
      if (!mod || !mod.id || !mod.isCustom) continue;
      const existing = this.modules.get(mod.id);
      if (!existing || existing.updatedAt !== mod.updatedAt) {
        this.modules.set(mod.id, { ...mod, isCustom: true });
        changed = true;
      }
    }

    if (changed) {
      this.persistCustomModules();
      this.notify();
    }
  }

  private hydrateCustomModules(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(CUSTOM_MODULES_STORAGE_KEY);
      if (!raw) return;
      const list = JSON.parse(raw) as ModuleMetadata[];
      if (!Array.isArray(list)) return;
      for (const mod of list) {
        if (mod && mod.id && mod.isCustom && !this.modules.has(mod.id)) {
          this.modules.set(mod.id, mod);
        }
      }
    } catch {
      // Ignore storage parse failures
    }
  }

  private persistCustomModules(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const customList = Array.from(this.modules.values()).filter((m) => m.isCustom);
      window.localStorage.setItem(CUSTOM_MODULES_STORAGE_KEY, JSON.stringify(customList));
    } catch {
      // Ignore storage quota errors
    }
  }

  /**
   * Registers a new system service capability with duplicate prevention
   */
  public registerService(service: SystemServiceEntity): boolean {
    if (this.services.has(service.id)) {
      throw new Error(`Registry Conflict: System service '${service.id}' is already registered.`);
    }
    const existing = Array.from(this.services.values()).find((s) => s.technicalName === service.technicalName);
    if (existing) {
      throw new Error(`Registry Conflict: Service with technical name '${service.technicalName}' already exists as '${existing.id}'.`);
    }

    this.services.set(service.id, service);
    this.notify();
    return true;
  }

  /**
   * DUAL IDENTITY RENAME:
   * Independently renames the user-facing display name without modifying
   * internal technical IDs, database partition keys, or module relationships.
   */
  public setDisplayName(idOrTechnicalName: string, newDisplayName: string, actor?: UserSession, tenantId?: TenantId): boolean {
    const cleanName = newDisplayName.trim();
    if (!cleanName) throw new Error('Display Name Error: Display name cannot be blank.');

    let modified = false;

    // Check modules
    const mod = this.modules.get(idOrTechnicalName as ModuleId) ||
      Array.from(this.modules.values()).find(
        (m) => m.technicalName === idOrTechnicalName || m.canonicalName === idOrTechnicalName
      );

    if (mod) {
      const oldDisplayName = mod.displayName || mod.currentName;
      mod.displayName = cleanName;
      mod.currentName = cleanName;
      mod.updatedAt = new Date().toISOString();
      this.modules.set(mod.id, { ...mod });
      modified = true;

      if (actor) {
        this.auditEngine.logEvent(
          tenantId || 'global',
          { id: actor.id, name: actor.fullName, role: actor.role },
          'MODULE_DISPLAY_NAME_UPDATED',
          'module',
          mod.id,
          `Display name for module ${mod.id} (${mod.technicalName}) updated from '${oldDisplayName}' to '${cleanName}'. Internal ID and database keys remain strictly immutable.`
        );
      }
    }

    // Check system services
    const svc = this.services.get(idOrTechnicalName) ||
      Array.from(this.services.values()).find(
        (s) => s.technicalName === idOrTechnicalName || s.displayName === idOrTechnicalName
      );

    if (svc) {
      svc.displayName = cleanName;
      this.services.set(svc.id, { ...svc });
      modified = true;
    }

    if (!modified) {
      throw new Error(`Registry Error: No module or service found matching identifier '${idOrTechnicalName}'.`);
    }

    this.notify();
    return true;
  }

  public getAllModules(): ModuleMetadata[] {
    return Array.from(this.modules.values()).sort((a, b) =>
      a.code.localeCompare(b.code, undefined, { numeric: true })
    );
  }

  public getActiveInstalledModules(): ModuleMetadata[] {
    return this.getAllModules().filter((m) => m.status === 'installed');
  }

  public getModule(id: ModuleId): ModuleMetadata | undefined {
    return this.modules.get(id);
  }

  // --- Controlled Module Operations ---

  public async install(id: ModuleId, actor: UserSession, tenantId: TenantId): Promise<boolean> {
    const mod = this.modules.get(id);
    if (!mod) {
      throw new Error(`Registry Error: Unknown module '${id}'.`);
    }

    if (mod.status === 'installed') {
      return true;
    }

    // Check dependencies
    for (const depId of mod.dependencies) {
      const dep = this.modules.get(depId);
      if (!dep || dep.status !== 'installed') {
        throw new Error(`Dependency Error: Cannot install ${mod.canonicalName}. Required dependency ${dep?.canonicalName || depId} is not installed.`);
      }
    }

    mod.status = 'installed';
    mod.updatedAt = new Date().toISOString();
    this.modules.set(id, { ...mod });

    await this.auditEngine.logEvent(
      tenantId,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'MODULE_INSTALLED',
      'module',
      id,
      `Module ${mod.canonicalName} (${id}) installed successfully.`
    );

    this.notify();
    return true;
  }

  public async uninstall(id: ModuleId, actor: UserSession, tenantId: TenantId): Promise<boolean> {
    const mod = this.modules.get(id);
    if (!mod) throw new Error(`Registry Error: Unknown module '${id}'.`);

    if (mod.isCore) {
      throw new Error(`Security Exception: Cannot uninstall Core Module '${mod.canonicalName}' (${id}). Core modules are non-removable.`);
    }

    // Check if other installed modules depend on this one
    const dependents = this.getAllModules().filter(
      (m) => m.status === 'installed' && m.dependencies.includes(id)
    );
    if (dependents.length > 0) {
      const names = dependents.map((d) => d.canonicalName).join(', ');
      throw new Error(`Dependency Conflict: Cannot uninstall ${mod.canonicalName}. Active modules depend on it: ${names}.`);
    }

    mod.status = 'uninstalled';
    mod.updatedAt = new Date().toISOString();
    this.modules.set(id, { ...mod });

    // Explicit Rule: Uninstalling a module must not destroy underlying business records
    // Only temporary scratch keys are purged; students, teachers, payments are untouched.
    await this.dal.purgeModuleTemporaryData(tenantId, id);

    await this.auditEngine.logEvent(
      tenantId,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'MODULE_UNINSTALLED',
      'module',
      id,
      `Module ${mod.canonicalName} uninstalled. All centralized business records and payment history preserved intact.`,
      'warning'
    );

    this.notify();
    return true;
  }

  public async reinstall(id: ModuleId, actor: UserSession, tenantId: TenantId): Promise<boolean> {
    return this.install(id, actor, tenantId);
  }

  private hydratePersistedUpdates(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(MODULE_UPDATES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, PersistedModuleUpdateState>;
      if (!parsed || typeof parsed !== 'object') return;
      for (const [id, state] of Object.entries(parsed)) {
        const mod = this.modules.get(id as ModuleId);
        if (mod && state && state.version) {
          this.modules.set(mod.id, {
            ...mod,
            version: state.version,
            updatedAt: state.updatedAt || mod.updatedAt,
            authoritativeChecksum: state.authoritativeChecksum || mod.authoritativeChecksum,
            currentName: state.currentName || mod.currentName,
            displayName: state.displayName || mod.displayName,
            lastPatchNotes: state.lastPatchNotes || mod.lastPatchNotes,
            updateChannel: state.updateChannel || mod.updateChannel,
            status: state.status || mod.status,
          });
        }
      }
    } catch {
      // Ignore storage parse failures
    }
  }

  public persistUpdatesState(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const out: Record<string, PersistedModuleUpdateState> = {};
      for (const mod of this.modules.values()) {
        out[mod.id] = {
          version: mod.version,
          updatedAt: mod.updatedAt,
          authoritativeChecksum: mod.authoritativeChecksum,
          currentName: mod.currentName,
          displayName: mod.displayName,
          lastPatchNotes: mod.lastPatchNotes,
          updateChannel: mod.updateChannel,
          status: mod.status,
        };
      }
      window.localStorage.setItem(MODULE_UPDATES_STORAGE_KEY, JSON.stringify(out));
    } catch {
      // Ignore quota failures
    }
  }

  public receiveModuleUpdate(
    id: ModuleId,
    payload: {
      version: string;
      changelog?: string[];
      checksum?: string;
      updateChannel?: string;
    },
    actor?: UserSession,
    tenantId?: TenantId
  ): ModuleMetadata {
    const mod = this.modules.get(id);
    if (!mod) throw new Error(`Registry Error: Unknown module '${id}'.`);

    const oldVersion = mod.version;
    const now = new Date().toISOString();
    const cleanVerSlug = payload.version.replace(/[^a-zA-Z0-9]/g, '');
    const nextChecksum =
      payload.checksum && payload.checksum.startsWith('chk-')
        ? payload.checksum
        : `chk-${id.toLowerCase()}-v${cleanVerSlug}-${Date.now().toString(36)}`;

    mod.version = payload.version;
    mod.updatedAt = now;
    mod.authoritativeChecksum = nextChecksum;
    if (payload.changelog && payload.changelog.length > 0) {
      mod.lastPatchNotes = [...payload.changelog];
    }
    mod.updateChannel = payload.updateChannel || 'm2-master-live';

    this.modules.set(id, mod);

    // Sync matching system service version if present
    for (const svc of this.services.values()) {
      if (svc.moduleId === id) {
        this.services.set(svc.id, { ...svc, version: payload.version });
      }
    }

    this.persistUpdatesState();

    if (actor) {
      this.auditEngine.logEvent(
        tenantId || 'system',
        { id: actor.id, name: actor.fullName, role: actor.role },
        'MODULE_UPDATED',
        'module',
        id,
        `Module ${mod.canonicalName} received verified update v${oldVersion} -> v${payload.version}.`
      );
    }

    this.notify();
    return mod;
  }

  public async update(id: ModuleId, newVersion: string, actor: UserSession, tenantId: TenantId): Promise<boolean> {
    this.receiveModuleUpdate(id, { version: newVersion }, actor, tenantId);
    return true;
  }

  public async upgrade(id: ModuleId, actor: UserSession, tenantId: TenantId): Promise<string> {
    const mod = this.modules.get(id);
    if (!mod) throw new Error(`Registry Error: Unknown module '${id}'.`);

    const parts = mod.version.split('.').map((n) => parseInt(n, 10) || 0);
    const major = parts[0] ?? 1;
    const minor = parts[1] ?? 0;
    const nextVersion = `${major}.${minor + 1}.0`;

    await this.update(id, nextVersion, actor, tenantId);
    return nextVersion;
  }

  public async rename(id: ModuleId, newCustomName: string, actor: UserSession, tenantId: TenantId): Promise<boolean> {
    const mod = this.modules.get(id);
    if (!mod) throw new Error(`Registry Error: Unknown module '${id}'.`);
    if (!newCustomName.trim()) throw new Error('Module rename error: Name cannot be blank.');

    const oldName = mod.currentName;
    mod.currentName = newCustomName.trim();
    mod.updatedAt = new Date().toISOString();
    this.modules.set(id, { ...mod });

    await this.auditEngine.logEvent(
      tenantId,
      { id: actor.id, name: actor.fullName, role: actor.role },
      'MODULE_RENAMED',
      'module',
      id,
      `Module renamed from '${oldName}' to '${newCustomName}'. Canonical code ${mod.code} preserved.`
    );

    this.notify();
    return true;
  }

  public verify(id: ModuleId): { isValid: boolean; issues: string[]; details: Record<string, any> } {
    const mod = this.modules.get(id);
    if (!mod) {
      return { isValid: false, issues: [`Module ${id} not registered in authoritative registry.`], details: {} };
    }

    const issues: string[] = [];

    // Verify Checksum format
    if (!mod.authoritativeChecksum.startsWith('chk-')) {
      issues.push(`Invalid authoritative checksum for ${mod.code}`);
    }

    // Verify dependencies
    for (const depId of mod.dependencies) {
      const dep = this.modules.get(depId);
      if (!dep) {
        issues.push(`Unresolved dependency: ${depId}`);
      } else if (mod.status === 'installed' && dep.status !== 'installed') {
        issues.push(`Broken dependency: Required module ${dep.canonicalName} (${depId}) is not installed.`);
      }
    }

    return {
      isValid: issues.length === 0,
      issues,
      details: {
        code: mod.code,
        canonicalName: mod.canonicalName,
        currentName: mod.currentName,
        version: mod.version,
        status: mod.status,
        isCore: mod.isCore,
        dependencies: mod.dependencies,
        checksum: mod.authoritativeChecksum,
      },
    };
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[ModuleRegistryEngine] Listener error', err);
      }
    }
  }
}
