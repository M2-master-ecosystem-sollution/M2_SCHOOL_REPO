/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 4: User & Permission Engine
 * Role-Based Access Control & Capability Enforcement
 * Operation: M2 SCHOOLS — AUTHORITATIVE ROLE ACCESS POLICY (GLOBAL ROLE SEPARATION)
 */

import { ModuleId, Permission, TenantId, UserRole, UserSession } from './types';
import { ModuleRegistryEngine } from './module-registry';

export interface AuthoritativeRoleDefinition {
  role: UserRole;
  roleKey: string;
  displayName: string;
  fullName: string;
  assignedOperationsDomains?: readonly string[];
}

export const SCHOOL_OOS_ROLE_DEFINITION: AuthoritativeRoleDefinition = {
  role: 'school_oos',
  roleKey: 'SCHOOL_OOS',
  displayName: 'School OOS',
  fullName: 'School Operations Officer',
  assignedOperationsDomains: [
    'Inventory Management',
    'Stock Management',
    'Request Management',
    'Procurement Management',
    'Expenses Management',
    'Maintenance Management',
    'School Activities',
    'Operations Reports',
  ],
};

export class UserPermissionEngine {
  private static instance: UserPermissionEngine | null = null;

  /**
   * Authoritative Permissions Map
   * Enforces Global Role Separation:
   * 1. SUPER ADMIN: Access ONLY to platform administration, module management, school ID/tenant generation,
   *    audit trails, and backups. Must NOT have operational student, academic, or financial permissions.
   * 2. SCHOOL ADMIN: Full administrative access to own school operational records (students, teachers,
   *    academics, payment register read, comms). Denied developer and Super Admin sections.
   * 3. TEACHER: Read-only access to authorized school information, student lists, attendance, published
   *    academic records, payment register status. EDIT PERMISSION: Zero create/update/delete on school records.
   *    EXCEPTION: May compose and send messages within Communication/Chat module.
   * 4. STUDENT: Strictly read-only access (own dashboard, admission info, attendance, published CA/exam results,
   *    timetable, own payment register status, student list view). ZERO create/update/delete permissions.
   */
  private rolePermissionsMap: Record<UserRole, Set<Permission>> = {
    super_admin: new Set<Permission>([
      'modules:manage',
      'tenants:manage',
      'audit:read',
      'backup:execute',
      'finance:read', // View-only oversight of student payment register across schools
      'communication:read',
      'communication:send', // Authorized to initiate and receive chats with School Admin only
    ]),
    school_admin: new Set<Permission>([
      'students:read',
      'students:write',
      'students:edit_name',
      'students:delete',
      'teachers:read',
      'teachers:write',
      'finance:read',
      'finance:write', // Exclusive authority to edit the student payment register
      'terms:read',
      'terms:write',
      'communication:send',
      'communication:read',
      'audit:read',
    ]),
    head_teacher: new Set<Permission>([
      'students:read',
      'students:edit_name',
      'teachers:read',
      'terms:read',
      'finance:read',
      'communication:read',
      'communication:send',
    ]),
    teacher: new Set<Permission>([
      'students:read',
      'students:edit_name',
      'teachers:read',
      'terms:read',
      'academics:write',
      'finance:read',
      'communication:read',
      'communication:send',
    ]),
    bursar: new Set<Permission>([
      'students:read',
      'finance:read', // View-only payment register access; editing reserved for School Admin
      'communication:read',
      'communication:send',
    ]),
    clerk: new Set<Permission>([
      'students:read',
      'students:write',
      'finance:read',
      'communication:read',
      'communication:send',
    ]),
    school_oos: new Set<Permission>([
      'operations:read',
      'operations:create',
      'operations:record',
      'operations:update',
      'operations:submit_approval',
      'operations:generate_reports',
      'communication:read',
      'communication:send',
    ]),
    registrar: new Set<Permission>([
      'students:read',
      'students:write', // Authorized admission operations
      'students:edit_name',
      'finance:read',
      'communication:read',
      'communication:send',
    ]),
    student: new Set<Permission>([
      'students:read', // Student list view enabled, strictly read-only
      'terms:read',
      'finance:read',
    ]),
  };

  /**
   * Authoritative Role-to-Module Access Matrix
   * Every role has MOD-06 (Communication) and MOD-12 (Profile):
   * - Super Admin: MOD-01, MOD-06, MOD-07, MOD-10, MOD-11, MOD-12, MOD-13, MOD-14
   * - School Admin: MOD-01 to MOD-06, MOD-08, MOD-12
   * - Head Teacher: MOD-01, MOD-02, MOD-03, MOD-05, MOD-06, MOD-08, MOD-12
   * - Teacher: MOD-01, MOD-02, MOD-03, MOD-06, MOD-08, MOD-12
   * - Bursar: MOD-01, MOD-02, MOD-06, MOD-12
   * - Registrar: MOD-01, MOD-02, MOD-04, MOD-05, MOD-06, MOD-12
   * - Clerk: MOD-01, MOD-02, MOD-04, MOD-05, MOD-06, MOD-12
   * - Student: MOD-01, MOD-02, MOD-03, MOD-12, MOD-13 (MOD-06 Chat strictly BLOCKED)
   */
  public static readonly ROLE_ALLOWED_MODULES: Record<UserRole, ModuleId[]> = {
    super_admin: ['MOD-01', 'MOD-06', 'MOD-07', 'MOD-10', 'MOD-11', 'MOD-12', 'MOD-13', 'MOD-14', 'MOD-30'],
    school_admin: ['MOD-01', 'MOD-02', 'MOD-03', 'MOD-04', 'MOD-05', 'MOD-06', 'MOD-08', 'MOD-12', 'MOD-13', 'MOD-15', 'MOD-17', 'MOD-18', 'MOD-19', 'MOD-20', 'MOD-21', 'MOD-30'],
    head_teacher: ['MOD-01', 'MOD-02', 'MOD-03', 'MOD-05', 'MOD-06', 'MOD-08', 'MOD-12', 'MOD-13', 'MOD-19', 'MOD-20', 'MOD-21'],
    teacher: ['MOD-01', 'MOD-02', 'MOD-03', 'MOD-06', 'MOD-08', 'MOD-12', 'MOD-13', 'MOD-17', 'MOD-19', 'MOD-20', 'MOD-21'],
    bursar: ['MOD-01', 'MOD-02', 'MOD-06', 'MOD-12', 'MOD-13', 'MOD-19', 'MOD-20', 'MOD-21'],
    registrar: ['MOD-01', 'MOD-02', 'MOD-04', 'MOD-05', 'MOD-06', 'MOD-12', 'MOD-13', 'MOD-19', 'MOD-20', 'MOD-21'],
    clerk: ['MOD-01', 'MOD-02', 'MOD-04', 'MOD-05', 'MOD-06', 'MOD-12', 'MOD-13', 'MOD-19', 'MOD-20', 'MOD-21'],
    school_oos: ['MOD-01', 'MOD-06', 'MOD-12', 'MOD-13', 'MOD-16', 'MOD-19', 'MOD-20', 'MOD-21', 'MOD-22', 'MOD-23', 'MOD-24', 'MOD-25', 'MOD-26', 'MOD-27', 'MOD-28', 'MOD-29'],
    student: ['MOD-01', 'MOD-02', 'MOD-03', 'MOD-12', 'MOD-13', 'MOD-15', 'MOD-19', 'MOD-20', 'MOD-21', 'MOD-23'],
  };

  private modulePermissionRequirements: Partial<Record<ModuleId, Permission[]>> = {
    'MOD-01': [], // Dashboard is accessible to all authenticated roles with role-specific views
    'MOD-02': ['students:read'], // Student Log / List
    'MOD-03': ['terms:read'], // Current Term / Academics
    'MOD-04': ['students:write'], // New Student Admission
    'MOD-05': ['students:read'], // Graduation List
    'MOD-06': ['communication:read'], // Communication
    'MOD-07': ['modules:manage'], // Admin Management (Platform / Dev only)
    'MOD-08': ['teachers:read'], // Teacher Management
    'MOD-10': ['backup:execute'], // App Backup Center (Super Admin exclusive)
    'MOD-11': ['modules:manage'], // Application Update Center (Super Admin exclusive)
    'MOD-12': [], // Profile Management (Accessible to all authenticated users; Super Admin monitors directory)
    'MOD-13': [], // M2 Alpha Library (Accessible to ALL authenticated roles including Super Admin)
    'MOD-14': ['modules:manage'], // M2 Child Tracking API Connector (Super Admin exclusive)
    'MOD-15': [], // Parent & Guardian Portal (School Admin & Student ONLY)
    'MOD-16': ['operations:read'], // Expenses & Budgeting (Reassigned to School OOS; approval oversight reserved for School Admin)
    'MOD-17': [], // Staff Payroll & Leave (School Admin & Teacher ONLY)
    'MOD-18': [], // Printable ID Cards (School Admin ONLY)
    'MOD-19': [], // CBT Exams & Homework (School roles; excluded from Super Admin operational use)
    'MOD-20': [], // Timetable Builder (School roles; excluded from Super Admin operational use)
    'MOD-21': [], // WhatsApp Alerts (School roles; excluded from Super Admin operational use)
    'MOD-22': ['operations:read'], // Inventory & Store (Reassigned to School OOS)
    'MOD-23': [], // Hostel Management & Booking (School OOS & Student ONLY)
    'MOD-24': ['operations:read'], // Stock Management (Active — School OOS ONLY)
    'MOD-25': ['operations:read'], // Request Management (Active — School OOS ONLY)
    'MOD-26': ['operations:read'], // Procurement Management (Active — School OOS ONLY)
    'MOD-27': ['operations:read'], // Maintenance Management (Active — School OOS ONLY)
    'MOD-28': ['operations:read'], // School Activities (Active — School OOS ONLY)
    'MOD-29': ['operations:read'], // Operations Reports (Active — School OOS ONLY)
    'MOD-30': [], // Annual Subscription (Strictly Super Admin & School Admin ONLY)
  };

  public static getInstance(): UserPermissionEngine {
    if (!UserPermissionEngine.instance) {
      UserPermissionEngine.instance = new UserPermissionEngine();
    }
    return UserPermissionEngine.instance;
  }

  public hasPermission(role: UserRole, permission: Permission): boolean {
    const rolePermissions = this.rolePermissionsMap[role];
    if (!rolePermissions) return false;
    return rolePermissions.has(permission);
  }

  public isModuleAuthorizedForRole(moduleId: ModuleId, role: UserRole): boolean {
    const allowed = UserPermissionEngine.ROLE_ALLOWED_MODULES[role];
    if (!allowed) return false;
    return allowed.includes(moduleId);
  }

  public canAccessModule(moduleId: ModuleId, session: UserSession | null, activeTenantId?: TenantId): boolean {
    if (!session) return false;

    // Enforce frozen/disabled modules globally (core shell MOD-01, MOD-07, MOD-12 remain accessible)
    const registeredMod = ModuleRegistryEngine.getInstance().getModule(moduleId);
    if (
      registeredMod?.status === 'disabled' &&
      moduleId !== 'MOD-01' &&
      moduleId !== 'MOD-07' &&
      moduleId !== 'MOD-12'
    ) {
      return false;
    }

    // Super Admin must not receive access to school operational modules (only Alpha AI & Library MOD-13 plus platform governance)
    if (
      session.role === 'super_admin' &&
      (moduleId === 'MOD-02' ||
        moduleId === 'MOD-03' ||
        moduleId === 'MOD-04' ||
        moduleId === 'MOD-05' ||
        moduleId === 'MOD-08' ||
        moduleId === 'MOD-19' ||
        moduleId === 'MOD-20' ||
        moduleId === 'MOD-21')
    ) {
      return false;
    }

    // MOD-06 (Communication) is strictly BLOCKED for Student accounts; all other roles follow responsible boundaries
    if (moduleId === 'MOD-06') {
      if (session.role === 'student') return false;
      return this.hasPermission(session.role, 'communication:read');
    }

    // MOD-12 (Profile) is accessible to every authenticated role
    if (moduleId === 'MOD-12') {
      return true;
    }

    // MOD-13 (M2 Alpha Library & AI) is accessible to EVERY authenticated role including Super Admin
    if (moduleId === 'MOD-13') {
      return true;
    }

    // MOD-19/MOD-20/MOD-21 (CBT, Timetable, WhatsApp Alerts) are accessible to all school-level roles (Super Admin excluded above)
    if (moduleId === 'MOD-19' || moduleId === 'MOD-20' || moduleId === 'MOD-21') {
      return true;
    }

    // Strict exclusive module guards matching M2 Schools policy
    if (moduleId === 'MOD-30' && session.role !== 'super_admin' && session.role !== 'school_admin') {
      return false;
    }
    if (moduleId === 'MOD-18' && session.role !== 'school_admin') {
      return false;
    }
    if (
      (moduleId === 'MOD-16' ||
        moduleId === 'MOD-22' ||
        moduleId === 'MOD-24' ||
        moduleId === 'MOD-25' ||
        moduleId === 'MOD-26' ||
        moduleId === 'MOD-27' ||
        moduleId === 'MOD-28' ||
        moduleId === 'MOD-29') &&
      session.role !== 'school_oos'
    ) {
      return false;
    }
    if (moduleId === 'MOD-15' && session.role !== 'school_admin' && session.role !== 'student') {
      return false;
    }
    if (moduleId === 'MOD-23' && session.role !== 'school_oos' && session.role !== 'student') {
      return false;
    }
    if (moduleId === 'MOD-17' && session.role !== 'school_admin' && session.role !== 'teacher') {
      return false;
    }

    // Non-Super-Admin roles strictly denied Super Admin platform, backup, update, and M2 Child Tracking modules (MOD-07, MOD-10, MOD-11, MOD-14)
    if (session.role !== 'super_admin' && (moduleId === 'MOD-07' || moduleId === 'MOD-10' || moduleId === 'MOD-11' || moduleId === 'MOD-14')) {
      return false;
    }

    // Tenant isolation: non-super-admins cannot cross to foreign school tenants
    const targetTenant = activeTenantId || session.tenantId;
    if (session.tenantId !== targetTenant && !session.allowedTenantIds?.includes(targetTenant) && session.role !== 'super_admin') {
      return false;
    }

    // Dynamic custom modules registered by Super Admin (MOD-14+) apply equally across all schools for permitted roles
    const registeredModule = ModuleRegistryEngine.getInstance().getModule(moduleId);
    if (registeredModule?.isCustom) {
      return (registeredModule.allowedRoles || []).includes(session.role);
    }

    // Role-isolated whitelist verification
    if (!this.isModuleAuthorizedForRole(moduleId, session.role)) {
      return false;
    }

    const requiredPermissions = this.modulePermissionRequirements[moduleId];
    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    return requiredPermissions.some((perm) => this.hasPermission(session.role, perm));
  }

  // --- Authoritative Policy Capability Checks ---

  /**
   * "Everybody excluding superadmin have access to student list all and view, but editing is base on role."
   */
  public canViewStudentList(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role !== 'super_admin';
  }

  /**
   * Editing full student admission/lifecycle records is restricted to School Admin and Registrar
   */
  public canEditStudentRecords(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'school_admin' || session.role === 'registrar';
  }

  /**
   * Editing and uploading student names (for CA / Exam broadsheets & roster corrections)
   * is authorized for School Admin, Registrar, Head Teacher, and Teacher.
   */
  public canEditStudentNames(session: UserSession | null): boolean {
    if (!session) return false;
    return this.hasPermission(session.role, 'students:edit_name');
  }

  /**
   * Recording, editing, and uploading CA1, CA2, and Examination marks is strictly restricted
   * to authorized Teachers only.
   */
  public canRecordAcademicScores(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'teacher' && this.hasPermission(session.role, 'academics:write');
  }

  /**
   * Deleting student information is strictly restricted to School Admin
   */
  public canDeleteStudentRecords(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'school_admin';
  }

  /**
   * Editing the student payment register (recording payments, verifying, adjusting fees)
   * is strictly restricted to School Admin ONLY. All other roles (including Bursar and Super Admin) are read-only.
   */
  public canRecordFees(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'school_admin' && this.hasPermission(session.role, 'finance:write');
  }

  /**
   * Authoritative Responsible-Specific Chat Matrix:
   * - SUPER ADMIN <-> SCHOOL ADMIN
   * - SCHOOL ADMIN <-> SUPER ADMIN, HEAD TEACHER, TEACHER, BURSAR, REGISTRAR, CLERK (same tenant)
   * - HEAD TEACHER <-> SCHOOL ADMIN, TEACHER (same tenant)
   * - TEACHER <-> SCHOOL ADMIN, HEAD TEACHER (same tenant)
   * - BURSAR <-> SCHOOL ADMIN (same tenant)
   * - REGISTRAR <-> SCHOOL ADMIN (same tenant)
   * - CLERK <-> SCHOOL ADMIN (same tenant)
   *
   * Blocked:
   * - Student <-> ANY ROLE: STRICTLY BLOCKED
   * - Teacher <-> Teacher: BLOCKED
   * - Super Admin <-> Teacher / Staff / Student: BLOCKED
   * - Cross-tenant communication between school personnel: BLOCKED
   */
  public static isChatCommunicationAllowed(senderRole: UserRole, recipientRole: UserRole): boolean {
    if (senderRole === 'student' || recipientRole === 'student') {
      return false;
    }
    switch (senderRole) {
      case 'super_admin':
        return recipientRole === 'school_admin';
      case 'school_admin':
        return (
          recipientRole === 'super_admin' ||
          recipientRole === 'head_teacher' ||
          recipientRole === 'teacher' ||
          recipientRole === 'bursar' ||
          recipientRole === 'registrar' ||
          recipientRole === 'clerk' ||
          recipientRole === 'school_oos'
        );
      case 'head_teacher':
        return recipientRole === 'school_admin' || recipientRole === 'teacher';
      case 'teacher':
        return recipientRole === 'school_admin' || recipientRole === 'head_teacher';
      case 'bursar':
        return recipientRole === 'school_admin';
      case 'registrar':
        return recipientRole === 'school_admin';
      case 'clerk':
        return recipientRole === 'school_admin';
      case 'school_oos':
        return recipientRole === 'school_admin';
      default:
        return false;
    }
  }

  public canInitiateOrReceiveChat(senderRole: UserRole, recipientRole: UserRole): boolean {
    return UserPermissionEngine.isChatCommunicationAllowed(senderRole, recipientRole);
  }

  public canAccessChatModule(session: UserSession | null): boolean {
    if (!session) return false;
    return this.hasPermission(session.role, 'communication:read');
  }

  /**
   * Authoritative Chat Message Sender Authorization:
   * Every authenticated role with communication:send can message their specific responsible counterparts.
   */
  public canSendChatMessage(session: UserSession | null): boolean {
    if (!session) return false;
    return this.hasPermission(session.role, 'communication:send');
  }

  /**
   * School Chat Group Visibility & Access:
   * Visible and accessible strictly to School Admin and Teachers of the target school ONLY.
   * Super Admin, Head Teacher, Bursar, Registrar, Clerk, Student, and cross-tenant users are excluded.
   */
  public canAccessSchoolChatGroup(session: UserSession | null, targetTenantId?: TenantId): boolean {
    if (!session) return false;
    if (session.role !== 'school_admin' && session.role !== 'teacher') {
      return false;
    }
    const tenant = targetTenantId || session.tenantId;
    if (!tenant) return false;
    const allowed = session.allowedTenantIds?.length ? session.allowedTenantIds : [session.tenantId];
    return allowed.includes(tenant);
  }

  /**
   * Only Super Admin can access platform center, developer section, and school ID generation
   */
  public canAccessSuperAdminSection(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'super_admin';
  }

  /**
   * School operational records (attendance, student registry, fees, grading) are isolated to school staff
   */
  public canAccessSchoolOperations(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role !== 'super_admin';
  }

  public canManageModules(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'super_admin' && this.hasPermission(session.role, 'modules:manage');
  }

  public canEnrollStudents(session: UserSession | null): boolean {
    if (!session) return false;
    return this.canEditStudentRecords(session);
  }

  public canManageTeachers(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'school_admin' && this.hasPermission(session.role, 'teachers:write');
  }

  public canExecuteBackup(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'super_admin' && this.hasPermission(session.role, 'backup:execute');
  }

  /**
   * Uploading new books to M2 Alpha Library is strictly restricted to School Admin and Super Admin.
   */
  public canUploadLibraryBooks(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'school_admin' || session.role === 'super_admin';
  }

  /**
   * M2 Alpha AI book search, recommendation, and upload curation works exclusively for School Admin and Super Admin.
   * Teachers and Students can only view AI-supported library insights on their dashboard.
   */
  public canUseAlphaAiCuration(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'school_admin' || session.role === 'super_admin';
  }

  /**
   * Direct operational module access (Inventory, Expenses, and planned OOS modules)
   * is strictly assigned to School Operations Officer (SCHOOL_OOS).
   */
  public canManageOperations(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'school_oos';
  }

  /**
   * Governance & oversight access: School Admin preserves administrative oversight
   * (review, approval, budget authority) without holding direct operational assignment.
   */
  public canOverseeOperations(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'school_admin' || session.role === 'school_oos';
  }

  /**
   * Self-approval prevention guard:
   * - Only School Admin can approve expenses.
   * - Neither School OOS nor the original creator can approve their own pending expense.
   */
  public canApproveExpense(session: UserSession | null, recordedById?: string): boolean {
    if (!session) return false;
    if (session.role !== 'school_admin') return false;
    if (recordedById && recordedById === session.id) return false;
    return true;
  }
}

export { UserPermissionEngine as PermissionEngine };
