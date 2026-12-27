/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * M2 Schools - Server-Side School & Tenant Management Service
 * Operation: CMD-007 (School & Tenant Management Engine)
 */

import { SchoolConfiguration, SchoolStatus, SchoolTenant, SchoolType, TenantId, UserRole } from '../core/types.ts';
import { ServerAuthService, ServerUser } from './auth-service.ts';
import { serverIdentityService } from './identity-service.ts';

export class ServerSchoolService {
  private static instance: ServerSchoolService | null = null;
  private schools: Map<TenantId, SchoolTenant> = new Map();
  private authService: ServerAuthService;

  private constructor() {
    this.authService = ServerAuthService.getInstance();
    this.initializeDefaultSchools();
  }

  public static getInstance(): ServerSchoolService {
    if (!ServerSchoolService.instance) {
      ServerSchoolService.instance = new ServerSchoolService();
    }
    return ServerSchoolService.instance;
  }

  private initializeDefaultSchools(): void {
    const defaults: SchoolTenant[] = [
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

    for (const s of defaults) {
      const mapping = serverIdentityService.ensureSchoolMapping(s.id, s.name);
      const activation = serverIdentityService.getActivationSettings(s.id, s.name);
      if (s.configuration) {
        s.configuration.studentIdPrefix = mapping.prefix;
        s.configuration.teacherRegistrationEnabled = activation.teacherRegistrationEnabled;
        s.configuration.studentRegistrationEnabled = activation.studentRegistrationEnabled;
      }
      this.schools.set(s.id, s);
    }
  }

  private withLiveIdentityConfig(school: SchoolTenant): SchoolTenant {
    const activation = serverIdentityService.getActivationSettings(school.id, school.name);
    if (!school.configuration) return school;
    return {
      ...school,
      configuration: {
        ...school.configuration,
        studentIdPrefix: activation.studentIdPrefix,
        teacherRegistrationEnabled: activation.teacherRegistrationEnabled,
        studentRegistrationEnabled: activation.studentRegistrationEnabled,
      },
    };
  }

  public getAllSchools(user?: ServerUser): SchoolTenant[] {
    const list = Array.from(this.schools.values()).map((s) => this.withLiveIdentityConfig(s));
    if (!user || user.role === 'super_admin') {
      return list;
    }
    // Filter to authorized active schools
    return list.filter((s) => s.status === 'active' && user.allowedTenantIds.includes(s.id));
  }

  public getSchoolById(id: TenantId, user?: ServerUser): SchoolTenant | null {
    const school = this.schools.get(id);
    if (!school) return null;
    if (user && user.role !== 'super_admin' && !user.allowedTenantIds.includes(id)) {
      return null;
    }
    return this.withLiveIdentityConfig(school);
  }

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
      adminUsername?: string;
      adminPassword?: string;
      configuration?: Partial<SchoolConfiguration>;
    },
    user: ServerUser
  ): { success: boolean; school?: SchoolTenant; credentials?: any; error?: string; status: number } {
    if (user.role !== 'super_admin') {
      this.authService.logAuditEvent({
        tenantId: 'system',
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'security:unauthorized_school_creation',
        targetType: 'tenant',
        targetId: data.code,
        details: `Access Denied: User ${user.username} (${user.role}) attempted to create a school. Super Admin authority required.`,
        severity: 'security',
      });
      return { success: false, error: 'Forbidden: Super Admin authority required to register new schools.', status: 403 };
    }

    const cleanId = data.id
      ? data.id.trim().toLowerCase().replace(/\s+/g, '-')
      : data.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');

    if (this.schools.has(cleanId)) {
      return { success: false, error: `School with ID '${cleanId}' already exists.`, status: 409 };
    }

    const cleanCode = data.code.trim().toUpperCase();
    const existingCode = Array.from(this.schools.values()).find((s) => s.code === cleanCode);
    if (existingCode) {
      return { success: false, error: `School Code '${cleanCode}' is already registered to ${existingCode.name}.`, status: 409 };
    }

    const existingAdminIds = this.authService
      .getUsersByRole('school_admin')
      .map((u) => u.staffId || u.username);
    const mapping = serverIdentityService.ensureSchoolMapping(cleanId, data.name.trim());
    const schoolAdminRoleId = serverIdentityService.allocateSchoolAdminIdSync(
      cleanId,
      data.name.trim(),
      existingAdminIds
    );
    const activation = serverIdentityService.getActivationSettings(cleanId, data.name.trim());

    const defaultConfig: SchoolConfiguration = {
      hasNursery: data.configuration?.hasNursery ?? true,
      hasPrimary: data.configuration?.hasPrimary ?? true,
      hasSecondary: data.configuration?.hasSecondary ?? true,
      hasHigher: data.configuration?.hasHigher ?? false,
      hasVocational: data.configuration?.hasVocational ?? false,
      currentAcademicYear: data.configuration?.currentAcademicYear || '2026/2027',
      academicTerms: data.configuration?.academicTerms || ['Term 1', 'Term 2', 'Term 3'],
      classLevels: data.configuration?.classLevels || [
        'Primary 1',
        'Primary 2',
        'Primary 3',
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
      teacherRegistrationEnabled:
        data.configuration?.teacherRegistrationEnabled ?? activation.teacherRegistrationEnabled,
      studentRegistrationEnabled:
        data.configuration?.studentRegistrationEnabled ?? activation.studentRegistrationEnabled,
      schoolAdminRoleId,
    };

    if (data.configuration?.teacherRegistrationEnabled !== undefined || data.configuration?.studentRegistrationEnabled !== undefined) {
      serverIdentityService.updateActivationSettings(
        cleanId,
        data.name.trim(),
        {
          teacherRegistrationEnabled: defaultConfig.teacherRegistrationEnabled,
          studentRegistrationEnabled: defaultConfig.studentRegistrationEnabled,
        },
        user.fullName
      );
    }

    const newSchool: SchoolTenant = {
      id: cleanId,
      code: cleanCode,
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
      logoUrl: '/icons/school-default.svg',
      configuration: defaultConfig,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.schools.set(newSchool.id, newSchool);

    // Super Admin auto-binds to new school
    if (!user.allowedTenantIds.includes(newSchool.id)) {
      user.allowedTenantIds.push(newSchool.id);
    }

    this.authService.logAuditEvent({
      tenantId: newSchool.id,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'school:created',
      targetType: 'tenant',
      targetId: newSchool.id,
      details: `New school tenant created: ${newSchool.name} (${newSchool.code}, prefix ${mapping.prefix}). Isolated tenant registry entry initialized.`,
      severity: 'info',
    });

    const finalAdminUsername = data.adminUsername?.trim() || schoolAdminRoleId;
    this.authService.provisionSchoolAdmin(newSchool, {
      adminId: schoolAdminRoleId,
      username: finalAdminUsername,
      password: data.adminPassword,
    });

    return {
      success: true,
      school: newSchool,
      credentials: {
        identifier: finalAdminUsername,
        username: finalAdminUsername,
        email: newSchool.contactEmail,
        defaultPasswordApplied: !data.adminPassword?.trim(),
        credentialPolicy: 'Standard institutional initial onboarding credential applied.',
        role: 'school_admin',
        staffId: schoolAdminRoleId,
        schoolName: newSchool.name,
        tenantId: newSchool.id,
        createdAt: new Date().toISOString(),
      },
      status: 201,
    };
  }

  public deleteSchool(
    id: TenantId,
    user: ServerUser
  ): { success: boolean; deletedId?: TenantId; error?: string; status: number } {
    if (user.role !== 'super_admin') {
      this.authService.logAuditEvent({
        tenantId: id,
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'security:unauthorized_school_deletion',
        targetType: 'tenant',
        targetId: id,
        details: `Access Denied: User ${user.username} (${user.role}) attempted to delete school '${id}'.`,
        severity: 'security',
      });
      return {
        success: false,
        error: 'Forbidden: Super Admin authority required to delete school registrations.',
        status: 403,
      };
    }

    const existing = this.schools.get(id);
    if (!existing) {
      return { success: false, error: `School '${id}' not found.`, status: 404 };
    }

    if (this.schools.size <= 1) {
      return {
        success: false,
        error: 'Safety Guard: Cannot delete the last remaining active school in M2 Schools.',
        status: 400,
      };
    }

    this.schools.delete(id);
    this.authService.revokeUsersForTenant(id);

    this.authService.logAuditEvent({
      tenantId: 'system',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'school:deleted',
      targetType: 'tenant',
      targetId: id,
      details: `School registration deleted by Super Admin: ${existing.name} (${existing.code}).`,
      severity: 'warning',
    });

    return { success: true, deletedId: id, status: 200 };
  }

  public updateSchool(
    id: TenantId,
    data: Partial<Omit<SchoolTenant, 'id' | 'createdAt'>>,
    user: ServerUser
  ): { success: boolean; school?: SchoolTenant; error?: string; status: number } {
    const existing = this.schools.get(id);
    if (!existing) {
      return { success: false, error: `School '${id}' not found.`, status: 404 };
    }

    if (user.role !== 'super_admin' && (user.role !== 'school_admin' || !user.allowedTenantIds.includes(id))) {
      return { success: false, error: 'Forbidden: Insufficient clearance to modify this school.', status: 403 };
    }

    const baseConfig: SchoolConfiguration = existing.configuration || {
      hasNursery: true,
      hasPrimary: true,
      hasSecondary: true,
      hasHigher: false,
      hasVocational: false,
      currentAcademicYear: '2024/2025',
      academicTerms: ['Term 1', 'Term 2', 'Term 3'],
      classLevels: ['Grade 10', 'Grade 11', 'Grade 12'],
      gradingScale: 'Standard A-F',
      currency: 'USD',
    };

    const updatedConfig: SchoolConfiguration = data.configuration
      ? {
          ...baseConfig,
          hasNursery: data.configuration.hasNursery ?? baseConfig.hasNursery,
          hasPrimary: data.configuration.hasPrimary ?? baseConfig.hasPrimary,
          hasSecondary: data.configuration.hasSecondary ?? baseConfig.hasSecondary,
          hasHigher: data.configuration.hasHigher ?? baseConfig.hasHigher ?? false,
          hasVocational: data.configuration.hasVocational ?? baseConfig.hasVocational ?? false,
          currentAcademicYear: data.configuration.currentAcademicYear ?? baseConfig.currentAcademicYear,
          academicTerms: data.configuration.academicTerms ?? baseConfig.academicTerms,
          classLevels: data.configuration.classLevels ?? baseConfig.classLevels,
          sectionClasses: data.configuration.sectionClasses ?? baseConfig.sectionClasses,
          gradingScale: data.configuration.gradingScale ?? baseConfig.gradingScale,
          currency: data.configuration.currency ?? baseConfig.currency,
        }
      : baseConfig;

    const updated: SchoolTenant = {
      ...existing,
      ...data,
      id: existing.id,
      configuration: updatedConfig,
      updatedAt: new Date().toISOString(),
    };

    this.schools.set(id, updated);

    this.authService.logAuditEvent({
      tenantId: id,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'school:updated',
      targetType: 'tenant',
      targetId: id,
      details: `School updated: ${updated.name} (${updated.code}).`,
      severity: 'info',
    });

    return { success: true, school: updated, status: 200 };
  }

  public updateSchoolStatus(
    id: TenantId,
    status: SchoolStatus,
    user: ServerUser
  ): { success: boolean; school?: SchoolTenant; error?: string; status: number } {
    if (user.role !== 'super_admin') {
      return { success: false, error: 'Forbidden: Super Admin authority required to change school status.', status: 403 };
    }

    const existing = this.schools.get(id);
    if (!existing) {
      return { success: false, error: `School '${id}' not found.`, status: 404 };
    }

    const updated: SchoolTenant = {
      ...existing,
      status,
      isActive: status === 'active',
      updatedAt: new Date().toISOString(),
    };

    this.schools.set(id, updated);

    this.authService.logAuditEvent({
      tenantId: id,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'school:status_changed',
      targetType: 'tenant',
      targetId: id,
      details: `School status for ${existing.name} changed to '${status}'.`,
      severity: status === 'active' ? 'info' : 'warning',
    });

    return { success: true, school: updated, status: 200 };
  }
}
