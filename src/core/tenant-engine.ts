/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 3: Multi-Tenant School Management Engine
 * Strict Tenant Isolation & Centralized School Registry for M2 Schools
 * Operation: CMD-007 (School & Tenant Management Engine)
 */

import {
  GeneratedCredentialInfo,
  SchoolConfiguration,
  SchoolStatus,
  SchoolTenant,
  SchoolType,
  TenantId,
  UserRole,
  UserSession,
  UserTenantBinding,
} from './types';
import { SecurityAuditEngine } from './audit-engine';
import { AuthenticationEngine } from './auth-engine';
import {
  DEFAULT_INITIAL_PASSWORD,
  formatSchoolAdminId,
  universalIdentityEngine,
} from './identity-engine';

export class MultiTenantEngine {
  private static instance: MultiTenantEngine | null = null;
  private tenants: Map<TenantId, SchoolTenant> = new Map();
  private userBindings: Map<string, UserTenantBinding> = new Map(); // key: `${userId}:${schoolId}`
  private activeTenantId: TenantId = 'apex-high';
  private listeners: Set<(tenant: SchoolTenant) => void> = new Set();
  private auditEngine: SecurityAuditEngine;

  private constructor() {
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.initializeDefaultTenants();
    this.initializeDefaultMemberships();
    this.syncWithServerApi();
  }

  public static getInstance(): MultiTenantEngine {
    if (!MultiTenantEngine.instance) {
      MultiTenantEngine.instance = new MultiTenantEngine();
    }
    return MultiTenantEngine.instance;
  }

  /**
   * Initializes authoritative default school tenants with distinct configurations
   */
  private initializeDefaultTenants(): void {
    const defaultTenants: SchoolTenant[] = [
      {
        id: 'apex-high',
        name: 'Apex Academy High',
        code: 'AAH-001',
        registrationNumber: 'REG-2012-AAH',
        curriculum: 'STEM & Cambridge International',
        establishedYear: 2012,
        contactEmail: 'admin@apexacademy.edu',
        phone: '+1 (555) 234-5678',
        address: '450 University Blvd, Tech District',
        schoolType: 'secondary',
        status: 'active',
        isActive: true,
        logoUrl: '/icons/school-apex.svg',
        configuration: {
          hasNursery: false,
          hasPrimary: false,
          hasSecondary: true,
          hasVocational: false,
          currentAcademicYear: '2024/2025',
          academicTerms: ['Term 1 (Fall)', 'Term 2 (Spring)', 'Term 3 (Summer)'],
          classLevels: ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'],
          gradingScale: 'Cambridge A*-G',
          currency: 'USD',
        },
        createdAt: '2024-01-10T08:00:00Z',
        updatedAt: '2025-02-01T10:00:00Z',
      },
      {
        id: 'beacon-prep',
        name: 'Beacon Preparatory School',
        code: 'BPS-002',
        registrationNumber: 'REG-2016-BPS',
        curriculum: 'National Primary & Secondary',
        establishedYear: 2016,
        contactEmail: 'admissions@beaconprep.org',
        phone: '+1 (555) 876-5432',
        address: '12 Harbor View Ave, Coastal City',
        schoolType: 'k12',
        status: 'active',
        isActive: true,
        logoUrl: '/icons/school-beacon.svg',
        configuration: {
          hasNursery: true,
          hasPrimary: true,
          hasSecondary: true,
          hasVocational: false,
          currentAcademicYear: '2024/2025',
          academicTerms: ['First Term', 'Second Term', 'Third Term'],
          classLevels: [
            'Nursery 1',
            'Nursery 2',
            'Primary 1',
            'Primary 2',
            'Primary 3',
            'Primary 4',
            'Primary 5',
            'Primary 6',
            'JSS 1',
            'JSS 2',
            'JSS 3',
            'SSS 1',
            'SSS 2',
            'SSS 3',
          ],
          gradingScale: 'Standard WAEC / NECO',
          currency: 'USD',
        },
        createdAt: '2024-02-15T09:30:00Z',
        updatedAt: '2025-01-20T12:00:00Z',
      },
      {
        id: 'st-jude',
        name: 'St. Jude Grammar School',
        code: 'SJG-003',
        registrationNumber: 'REG-2008-SJG',
        curriculum: 'Classical Arts & Sciences',
        establishedYear: 2008,
        contactEmail: 'info@stjudegrammar.org',
        phone: '+1 (555) 345-6789',
        address: '88 St. Jude Way, Heritage Hill',
        schoolType: 'nursery_primary',
        status: 'active',
        isActive: true,
        logoUrl: '/icons/school-stjude.svg',
        configuration: {
          hasNursery: true,
          hasPrimary: true,
          hasSecondary: false,
          hasVocational: false,
          currentAcademicYear: '2024/2025',
          academicTerms: ['Term 1', 'Term 2', 'Term 3'],
          classLevels: ['Early Years 1', 'Early Years 2', 'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6'],
          gradingScale: 'Classical Distinction / Merit / Pass',
          currency: 'USD',
        },
        createdAt: '2024-03-01T10:00:00Z',
        updatedAt: '2025-01-15T09:00:00Z',
      },
    ];

    for (const tenant of defaultTenants) {
      this.tenants.set(tenant.id, tenant);
    }
  }

  /**
   * Initializes initial staff memberships across schools
   */
  private initializeDefaultMemberships(): void {
    const defaultBindings: UserTenantBinding[] = [
      // Super Admin universal memberships
      {
        id: 'bind-sa-apex',
        userId: 'usr-superadmin-01',
        schoolId: 'apex-high',
        roleId: 'super_admin',
        isPrimary: true,
        status: 'active',
        assignedAt: '2024-01-10T08:00:00Z',
      },
      {
        id: 'bind-sa-beacon',
        userId: 'usr-superadmin-01',
        schoolId: 'beacon-prep',
        roleId: 'super_admin',
        isPrimary: false,
        status: 'active',
        assignedAt: '2024-02-15T09:30:00Z',
      },
      {
        id: 'bind-sa-stjude',
        userId: 'usr-superadmin-01',
        schoolId: 'st-jude',
        roleId: 'super_admin',
        isPrimary: false,
        status: 'active',
        assignedAt: '2024-03-01T10:00:00Z',
      },
      // Apex Staff
      {
        id: 'bind-adm-apex',
        userId: 'usr-admin-01',
        schoolId: 'apex-high',
        roleId: 'school_admin',
        isPrimary: true,
        status: 'active',
        assignedAt: '2024-01-10T08:00:00Z',
      },
      {
        id: 'bind-tea-apex',
        userId: 'usr-teacher-01',
        schoolId: 'apex-high',
        roleId: 'teacher',
        isPrimary: true,
        status: 'active',
        assignedAt: '2024-01-10T08:00:00Z',
      },
      {
        id: 'bind-head-apex',
        userId: 'usr-head-01',
        schoolId: 'apex-high',
        roleId: 'head_teacher',
        isPrimary: true,
        status: 'active',
        assignedAt: '2024-01-10T08:00:00Z',
      },
      {
        id: 'bind-bur-apex',
        userId: 'usr-bursar-01',
        schoolId: 'apex-high',
        roleId: 'bursar',
        isPrimary: true,
        status: 'active',
        assignedAt: '2024-01-10T08:00:00Z',
      },
      {
        id: 'bind-clk-apex',
        userId: 'usr-clerk-01',
        schoolId: 'apex-high',
        roleId: 'clerk',
        isPrimary: true,
        status: 'active',
        assignedAt: '2024-01-10T08:00:00Z',
      },
    ];

    for (const b of defaultBindings) {
      this.userBindings.set(`${b.userId}:${b.schoolId}`, b);
    }
  }

  /**
   * Syncs school registry with backend API
   */
  public async syncWithServerApi(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      const res = await fetch('/api/schools', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.schools)) {
          this.syncTenantsFromServer(data.schools);
        }
      }
    } catch {
      // Offline / fallback mode
    }
  }

  public syncTenantsFromServer(schools: SchoolTenant[]): void {
    if (!Array.isArray(schools) || schools.length === 0) return;
    for (const s of schools) {
      this.tenants.set(s.id, s);
    }
    if (!this.tenants.has(this.activeTenantId)) {
      const firstActive = Array.from(this.tenants.values()).find((t) => t.status === 'active') || Array.from(this.tenants.values())[0];
      if (firstActive) {
        this.activeTenantId = firstActive.id;
      }
    }
    this.notifyListeners(this.getActiveTenant());
  }

  public replaceTenantsFromAuthoritativeServer(schools: SchoolTenant[]): void {
    if (!Array.isArray(schools) || schools.length === 0) return;
    this.tenants.clear();
    for (const s of schools) {
      this.tenants.set(s.id, s);
    }
    if (!this.tenants.has(this.activeTenantId)) {
      const firstActive = Array.from(this.tenants.values()).find((t) => t.status === 'active') || Array.from(this.tenants.values())[0];
      if (firstActive) {
        this.activeTenantId = firstActive.id;
      }
    }
    this.notifyListeners(this.getActiveTenant());
  }

  // ==========================================
  // School Query Methods
  // ==========================================

  public getAllTenants(session?: UserSession | null): SchoolTenant[] {
    const all = Array.from(this.tenants.values());
    if (!session || session.role === 'super_admin') {
      return all;
    }
    // Non-super admin sees only active schools they are permitted to access
    return all.filter(
      (t) => t.status === 'active' && session.allowedTenantIds.includes(t.id)
    );
  }

  public getTenant(id: TenantId): SchoolTenant | undefined {
    return this.tenants.get(id);
  }

  public getActiveTenant(): SchoolTenant {
    const current = this.tenants.get(this.activeTenantId);
    if (!current || current.status !== 'active') {
      const firstActive = Array.from(this.tenants.values()).find((t) => t.status === 'active');
      if (firstActive) {
        this.activeTenantId = firstActive.id;
        return firstActive;
      }
    }
    return current || Array.from(this.tenants.values())[0];
  }

  public getActiveTenantId(): TenantId {
    return this.activeTenantId;
  }

  public setActiveTenant(id: TenantId): boolean {
    const tenant = this.tenants.get(id);
    if (!tenant) {
      console.error(`[MultiTenantEngine] Tenant '${id}' not found`);
      return false;
    }
    if (tenant.status !== 'active') {
      console.warn(`[MultiTenantEngine] Tenant '${id}' is not active (Status: ${tenant.status})`);
      return false;
    }

    this.activeTenantId = id;
    this.notifyListeners(tenant);
    return true;
  }

  // ==========================================
  // School Profile & Lifecycle Management (CMD-007)
  // ==========================================

  /**
   * Registers a new school tenant (Super Admin clearance required)
   */
  public createSchool(
    data: {
      id?: string;
      code: string;
      registrationNumber?: string;
      name: string;
      curriculum: string;
      establishedYear: number;
      contactEmail: string;
      phone: string;
      address: string;
      schoolType?: SchoolType;
      logoUrl?: string;
      adminUsername?: string;
      adminPassword?: string;
      configuration?: Partial<SchoolConfiguration>;
    },
    actorSession?: UserSession | null
  ): { success: boolean; school?: SchoolTenant; credentials?: GeneratedCredentialInfo; error?: string } {
    if (actorSession && actorSession.role !== 'super_admin') {
      this.auditEngine.recordLog({
        tenantId: 'system',
        actorId: actorSession.id,
        actorName: actorSession.fullName,
        actorRole: actorSession.role,
        action: 'security:unauthorized_school_creation',
        targetType: 'tenant',
        targetId: data.code,
        details: `Access Denied: User ${actorSession.username} (${actorSession.role}) attempted to create a school. Super Admin authority required.`,
        severity: 'security',
      });
      return { success: false, error: 'Access Denied: Super Admin authority required to register new schools.' };
    }

    // Auto-generate slug ID if not provided
    const cleanId = data.id
      ? data.id.trim().toLowerCase().replace(/\s+/g, '-')
      : data.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');

    if (this.tenants.has(cleanId)) {
      return { success: false, error: `School with ID '${cleanId}' already exists.` };
    }

    // Validate unique school code
    const existingCode = Array.from(this.tenants.values()).find(
      (t) => t.code.toUpperCase() === data.code.trim().toUpperCase()
    );
    if (existingCode) {
      return { success: false, error: `School Code '${data.code}' is already registered to ${existingCode.name}.` };
    }

    const mapping = universalIdentityEngine.ensureSchoolMapping(cleanId, data.name.trim());
    const activation = universalIdentityEngine.getActivationSettings(cleanId, data.name.trim());
    const adminRoleId = formatSchoolAdminId(mapping.prefix, new Date().getFullYear(), 1);

    const defaultConfig: SchoolConfiguration = {
      hasNursery: data.configuration?.hasNursery ?? true,
      hasPrimary: data.configuration?.hasPrimary ?? true,
      hasSecondary: data.configuration?.hasSecondary ?? true,
      hasHigher: data.configuration?.hasHigher ?? false,
      hasVocational: data.configuration?.hasVocational ?? false,
      currentAcademicYear: data.configuration?.currentAcademicYear || '2024/2025',
      academicTerms: data.configuration?.academicTerms || ['Term 1', 'Term 2', 'Term 3'],
      classLevels: data.configuration?.classLevels || [
        'Nursery 1',
        'Nursery 2',
        'Primary 1',
        'Primary 2',
        'Primary 3',
        'Primary 4',
        'Primary 5',
        'Primary 6',
        'JSS 1',
        'JSS 2',
        'JSS 3',
        'SSS 1',
        'SSS 2',
        'SSS 3',
      ],
      gradingScale: data.configuration?.gradingScale || 'Standard A-F',
      currency: data.configuration?.currency || 'USD',
      studentIdPrefix: mapping.prefix,
      teacherRegistrationEnabled: activation.teacherRegistrationEnabled,
      studentRegistrationEnabled: activation.studentRegistrationEnabled,
      schoolAdminRoleId: adminRoleId,
    };

    const newSchool: SchoolTenant = {
      id: cleanId,
      code: data.code.trim().toUpperCase(),
      registrationNumber: data.registrationNumber || `REG-${new Date().getFullYear()}-${cleanId.substring(0, 4).toUpperCase()}`,
      name: data.name.trim(),
      curriculum: data.curriculum.trim(),
      establishedYear: Number(data.establishedYear) || new Date().getFullYear(),
      contactEmail: data.contactEmail.trim(),
      phone: data.phone.trim(),
      address: data.address.trim(),
      schoolType: data.schoolType || 'k12',
      status: 'active',
      isActive: true,
      logoUrl: data.logoUrl || '/icons/school-default.svg',
      configuration: defaultConfig,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.tenants.set(newSchool.id, newSchool);

    // If super admin created it, auto-bind super admin
    if (actorSession) {
      this.assignUserToSchool(newSchool.id, actorSession.id, 'super_admin', false, actorSession);
    }

    this.auditEngine.recordLog({
      tenantId: newSchool.id,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'System Super Admin',
      actorRole: actorSession ? actorSession.role : 'super_admin',
      action: 'school:created',
      targetType: 'tenant',
      targetId: newSchool.id,
      details: `New school tenant registered: ${newSchool.name} (${newSchool.code}, Prefix: ${mapping.prefix}). Isolated partition initialized.`,
      severity: 'info',
    });

    const cleanSlug = newSchool.id.toLowerCase().replace(/[^a-z0-9]/g, '');

    const credentials: GeneratedCredentialInfo = {
      identifier: adminRoleId,
      username: adminRoleId,
      email: newSchool.contactEmail || `admin@${cleanSlug}.edu`,
      defaultPasswordApplied: true,
      credentialPolicy: 'Initial login uses generated School Admin ID and standard default onboarding password.',
      role: 'school_admin',
      staffId: adminRoleId,
      schoolName: newSchool.name,
      tenantId: newSchool.id,
      createdAt: new Date().toISOString(),
    };

    try {
      const auth = AuthenticationEngine.getInstance();
      auth.registerUserWithCredential(
        {
          id: `usr-admin-${cleanSlug}`,
          username: adminRoleId,
          email: credentials.email!,
          fullName: `School Administrator (${newSchool.name})`,
          role: 'school_admin',
          allowedTenantIds: [newSchool.id],
          staffId: adminRoleId,
          isActive: true,
          isTemporary: true,
          requiresPasswordChange: false,
        },
        DEFAULT_INITIAL_PASSWORD
      );
    } catch (e) {
      // offline/fallback handler
    }

    this.notifyListeners(this.getActiveTenant());
    return { success: true, school: newSchool, credentials };
  }

  /**
   * Deletes a registered school tenant (Super Admin clearance required)
   */
  public deleteSchool(
    id: TenantId,
    actorSession?: UserSession | null
  ): { success: boolean; deletedId?: TenantId; error?: string } {
    if (!actorSession || actorSession.role !== 'super_admin') {
      if (actorSession) {
        this.auditEngine.recordLog({
          tenantId: id,
          actorId: actorSession.id,
          actorName: actorSession.fullName,
          actorRole: actorSession.role,
          action: 'security:unauthorized_school_deletion',
          targetType: 'tenant',
          targetId: id,
          details: `Access Denied: User ${actorSession.username} (${actorSession.role}) attempted to delete school '${id}'.`,
          severity: 'security',
        });
      }
      return { success: false, error: 'Access Denied: Super Admin authority required to delete school registrations.' };
    }

    const existing = this.tenants.get(id);
    if (!existing) {
      return { success: false, error: `School '${id}' not found.` };
    }

    if (this.tenants.size <= 1) {
      return { success: false, error: 'Safety Guard: Cannot delete the last remaining active school in M2 Schools.' };
    }

    this.tenants.delete(id);

    for (const [key, binding] of this.userBindings.entries()) {
      if (binding.schoolId === id) {
        this.userBindings.delete(key);
      }
    }

    try {
      AuthenticationEngine.getInstance().revokeUsersForTenant(id);
    } catch {
      // ignore fallback errors
    }

    if (this.activeTenantId === id) {
      const nextActive =
        Array.from(this.tenants.values()).find((t) => t.status === 'active') ||
        Array.from(this.tenants.values())[0];
      if (nextActive) {
        this.activeTenantId = nextActive.id;
      }
    }

    this.auditEngine.recordLog({
      tenantId: 'system',
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'school:deleted',
      targetType: 'tenant',
      targetId: id,
      details: `School registration deleted by Super Admin: ${existing.name} (${existing.code}).`,
      severity: 'warning',
    });

    this.notifyListeners(this.getActiveTenant());
    return { success: true, deletedId: id };
  }

  /**
   * Updates an existing school profile
   */
  public updateSchoolProfile(
    id: TenantId,
    data: Partial<Omit<SchoolTenant, 'id' | 'createdAt'>>,
    actorSession?: UserSession | null
  ): { success: boolean; school?: SchoolTenant; error?: string } {
    const existing = this.tenants.get(id);
    if (!existing) {
      return { success: false, error: `School '${id}' not found.` };
    }

    // RBAC: Super Admin can edit any school; School Admin can only edit their own school
    if (actorSession) {
      if (actorSession.role !== 'super_admin' && (actorSession.role !== 'school_admin' || actorSession.tenantId !== id)) {
        return { success: false, error: 'Forbidden: Insufficient permissions to modify this school profile.' };
      }
    }

    const updated: SchoolTenant = {
      ...existing,
      ...data,
      id: existing.id,
      code: data.code ? data.code.trim().toUpperCase() : existing.code,
      updatedAt: new Date().toISOString(),
    };

    this.tenants.set(id, updated);

    this.auditEngine.recordLog({
      tenantId: id,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Admin',
      actorRole: actorSession ? actorSession.role : 'school_admin',
      action: 'school:profile_updated',
      targetType: 'tenant',
      targetId: id,
      details: `School profile updated for ${updated.name} (${updated.code}).`,
      severity: 'info',
    });

    if (this.activeTenantId === id) {
      this.notifyListeners(updated);
    }

    return { success: true, school: updated };
  }

  /**
   * Updates independent school configuration (Sections, Terms, Class Levels)
   */
  public updateSchoolConfiguration(
    id: TenantId,
    configUpdate: Partial<SchoolConfiguration>,
    actorSession?: UserSession | null
  ): { success: boolean; school?: SchoolTenant; error?: string } {
    const existing = this.tenants.get(id);
    if (!existing) {
      return { success: false, error: `School '${id}' not found.` };
    }

    if (actorSession) {
      if (actorSession.role !== 'super_admin' && (actorSession.role !== 'school_admin' || actorSession.tenantId !== id)) {
        return { success: false, error: 'Forbidden: Insufficient clearance to change school configuration.' };
      }
    }

    const baseConfig: SchoolConfiguration = existing.configuration || {
      hasNursery: true,
      hasPrimary: true,
      hasSecondary: true,
      hasHigher: false,
      hasVocational: false,
      currentAcademicYear: '2024/2025',
      academicTerms: ['Term 1', 'Term 2', 'Term 3'],
      classLevels: ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'],
      gradingScale: 'Standard A-F',
      currency: 'USD',
    };

    const mergedConfig: SchoolConfiguration = {
      ...baseConfig,
      hasNursery: configUpdate.hasNursery ?? baseConfig.hasNursery,
      hasPrimary: configUpdate.hasPrimary ?? baseConfig.hasPrimary,
      hasSecondary: configUpdate.hasSecondary ?? baseConfig.hasSecondary,
      hasHigher: configUpdate.hasHigher ?? baseConfig.hasHigher ?? false,
      hasVocational: configUpdate.hasVocational ?? baseConfig.hasVocational ?? false,
      currentAcademicYear: configUpdate.currentAcademicYear ?? baseConfig.currentAcademicYear,
      academicTerms: configUpdate.academicTerms ?? baseConfig.academicTerms,
      classLevels: configUpdate.classLevels ?? baseConfig.classLevels,
      sectionClasses: configUpdate.sectionClasses ?? baseConfig.sectionClasses,
      gradingScale: configUpdate.gradingScale ?? baseConfig.gradingScale,
      currency: configUpdate.currency ?? baseConfig.currency,
    };

    const updated: SchoolTenant = {
      ...existing,
      configuration: mergedConfig,
      updatedAt: new Date().toISOString(),
    };

    this.tenants.set(id, updated);

    this.auditEngine.recordLog({
      tenantId: id,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Admin',
      actorRole: actorSession ? actorSession.role : 'school_admin',
      action: 'school:configuration_updated',
      targetType: 'tenant',
      targetId: id,
      details: `Academic and section configuration updated for school ${updated.name}.`,
      severity: 'info',
    });

    if (this.activeTenantId === id) {
      this.notifyListeners(updated);
    }

    return { success: true, school: updated };
  }

  /**
   * Updates School Lifecycle Status: Active, Suspended, Archived, or Restored
   */
  public setSchoolStatus(
    id: TenantId,
    status: SchoolStatus,
    actorSession?: UserSession | null
  ): { success: boolean; school?: SchoolTenant; error?: string } {
    if (actorSession && actorSession.role !== 'super_admin') {
      return { success: false, error: 'Access Denied: Super Admin authority required to change school status.' };
    }

    const existing = this.tenants.get(id);
    if (!existing) {
      return { success: false, error: `School '${id}' not found.` };
    }

    const updated: SchoolTenant = {
      ...existing,
      status,
      isActive: status === 'active',
      updatedAt: new Date().toISOString(),
    };

    this.tenants.set(id, updated);

    // If currently active school was suspended or archived, switch active context to another active school
    if (this.activeTenantId === id && status !== 'active') {
      const nextActive = Array.from(this.tenants.values()).find((t) => t.id !== id && t.status === 'active');
      if (nextActive) {
        this.activeTenantId = nextActive.id;
        this.notifyListeners(nextActive);
      }
    } else if (this.activeTenantId === id) {
      this.notifyListeners(updated);
    }

    this.auditEngine.recordLog({
      tenantId: id,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Super Admin',
      actorRole: actorSession ? actorSession.role : 'super_admin',
      action: 'school:status_changed',
      targetType: 'tenant',
      targetId: id,
      details: `School status for ${existing.name} transitioned to '${status}'.`,
      severity: status === 'active' ? 'info' : 'warning',
    });

    return { success: true, school: updated };
  }

  // ==========================================
  // Tenant User Binding (m2_user_tenants)
  // ==========================================

  public assignUserToSchool(
    schoolId: TenantId,
    userId: string,
    roleId: UserRole,
    isPrimary = false,
    actorSession?: UserSession | null
  ): { success: boolean; binding?: UserTenantBinding; error?: string } {
    if (actorSession) {
      if (actorSession.role !== 'super_admin' && (actorSession.role !== 'school_admin' || actorSession.tenantId !== schoolId)) {
        return { success: false, error: 'Forbidden: Insufficient clearance to assign staff to this school.' };
      }
    }

    const school = this.tenants.get(schoolId);
    if (!school) {
      return { success: false, error: `School '${schoolId}' does not exist.` };
    }

    const key = `${userId}:${schoolId}`;
    const binding: UserTenantBinding = {
      id: `bind_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId,
      schoolId,
      roleId,
      isPrimary,
      status: 'active',
      assignedAt: new Date().toISOString(),
      assignedBy: actorSession?.id,
    };

    this.userBindings.set(key, binding);

    this.auditEngine.recordLog({
      tenantId: schoolId,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Administrator',
      actorRole: actorSession ? actorSession.role : 'school_admin',
      action: 'tenant:membership_assigned',
      targetType: 'auth',
      targetId: userId,
      details: `User ${userId} assigned role ${roleId} at school ${school.name}.`,
      severity: 'info',
    });

    return { success: true, binding };
  }

  public revokeUserFromSchool(
    schoolId: TenantId,
    userId: string,
    actorSession?: UserSession | null
  ): { success: boolean; error?: string } {
    if (actorSession) {
      if (actorSession.role !== 'super_admin' && (actorSession.role !== 'school_admin' || actorSession.tenantId !== schoolId)) {
        return { success: false, error: 'Forbidden: Insufficient clearance to revoke staff from this school.' };
      }
    }

    const key = `${userId}:${schoolId}`;
    if (!this.userBindings.has(key)) {
      return { success: false, error: 'Membership binding not found.' };
    }

    this.userBindings.delete(key);

    this.auditEngine.recordLog({
      tenantId: schoolId,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Administrator',
      actorRole: actorSession ? actorSession.role : 'school_admin',
      action: 'tenant:membership_revoked',
      targetType: 'auth',
      targetId: userId,
      details: `User ${userId} membership revoked from school ${schoolId}.`,
      severity: 'warning',
    });

    return { success: true };
  }

  public getSchoolMemberships(schoolId: TenantId): UserTenantBinding[] {
    const list: UserTenantBinding[] = [];
    for (const b of this.userBindings.values()) {
      if (b.schoolId === schoolId) {
        list.push(b);
      }
    }
    return list;
  }

  public getUserMemberships(userId: string): UserTenantBinding[] {
    const list: UserTenantBinding[] = [];
    for (const b of this.userBindings.values()) {
      if (b.userId === userId) {
        list.push(b);
      }
    }
    return list;
  }

  /**
   * Enforces strict school-level access control. Throws an isolation violation if tenant keys mismatch.
   */
  public assertTenantAccess(recordTenantId: TenantId, callerTenantId?: TenantId): void {
    const targetTenant = callerTenantId || this.activeTenantId;
    if (recordTenantId !== targetTenant) {
      throw new Error(
        `TENANT ISOLATION BREACH: Attempted cross-tenant access to record owned by '${recordTenantId}' from tenant context '${targetTenant}'.`
      );
    }
  }

  public subscribe(listener: (tenant: SchoolTenant) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(tenant: SchoolTenant): void {
    for (const listener of this.listeners) {
      try {
        listener(tenant);
      } catch (err) {
        console.error('[MultiTenantEngine] Listener error', err);
      }
    }
  }
}
