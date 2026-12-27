/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: User Profile & Identity Engine (MOD-12)
 * Allows any authenticated user to create and update their profile across all modules,
 * with Super Admin monitoring and audit trail logging.
 */

import { AuthenticationEngine } from './auth-engine';
import { SecurityAuditEngine } from './audit-engine';
import { SchoolTenant, UserProfileRecord, UserRole, UserSession } from './types';

const PROFILE_STORAGE_KEY = 'm2_user_profiles_v1';

export interface ProfileUpdatePayload {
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
}

export class UserProfileEngine {
  private static instance: UserProfileEngine | null = null;
  private profiles: Map<string, UserProfileRecord> = new Map();
  private listeners: Set<() => void> = new Set();
  private auditEngine: SecurityAuditEngine;

  private constructor() {
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.loadFromStorage();
  }

  public static getInstance(): UserProfileEngine {
    if (!UserProfileEngine.instance) {
      UserProfileEngine.instance = new UserProfileEngine();
    }
    return UserProfileEngine.instance;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.saveToStorage();
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error('[UserProfileEngine] Listener error', err);
      }
    });
  }

  private loadFromStorage(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return;
      const entries = JSON.parse(raw) as Array<[string, UserProfileRecord]>;
      if (Array.isArray(entries)) {
        this.profiles = new Map(entries);
      }
    } catch {
      // Ignore malformed storage
    }
  }

  private saveToStorage(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify(Array.from(this.profiles.entries()))
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  private buildDefaultRecord(session: UserSession, tenant?: SchoolTenant): UserProfileRecord {
    const authUser = AuthenticationEngine.getInstance().getUserById(session.id);
    const nowIso = new Date().toISOString();
    return {
      userId: session.id,
      username: session.username,
      role: session.role,
      tenantId: session.tenantId,
      fullName: session.fullName || authUser?.fullName || '',
      email: session.email || authUser?.email || '',
      phone: session.phone || authUser?.phone || '',
      avatarUrl: session.avatarUrl || authUser?.avatarUrl || '',
      staffId:
        session.staffId ||
        authUser?.staffId ||
        (session.role === 'teacher'
          ? `TCH-${(tenant?.code || 'M2').toUpperCase()}-01`
          : session.role === 'super_admin'
          ? 'M2-SUPER-01'
          : undefined),
      admissionNumber:
        session.admissionNumber ||
        authUser?.admissionNumber ||
        (session.role === 'student' ? 'AAH-2024-001' : undefined),
      schoolId:
        session.schoolId ||
        authUser?.schoolId ||
        (session.role === 'school_admin' ? tenant?.code || session.tenantId : session.tenantId),
      department:
        session.department ||
        authUser?.department ||
        (session.role === 'teacher'
          ? 'Academic Faculty'
          : session.role === 'student'
          ? 'Student Body'
          : session.role === 'school_admin'
          ? 'School Administration'
          : 'Institutional Operations'),
      bio: session.bio || authUser?.bio || '',
      bankName: session.bankName || authUser?.bankName || '',
      bankAccountNumber: session.bankAccountNumber || authUser?.bankAccountNumber || '',
      bankAccountName: session.bankAccountName || authUser?.bankAccountName || '',
      isProfileCreated: Boolean(session.profileUpdatedAt || authUser?.profileUpdatedAt),
      createdAt: nowIso,
      updatedAt: session.profileUpdatedAt || nowIso,
    };
  }

  public getProfile(session: UserSession, tenant?: SchoolTenant): UserProfileRecord {
    const existing = this.profiles.get(session.id);
    if (existing) {
      return existing;
    }
    return this.buildDefaultRecord(session, tenant);
  }

  public async saveProfile(
    session: UserSession,
    updates: ProfileUpdatePayload,
    tenant?: SchoolTenant
  ): Promise<UserProfileRecord> {
    if (!updates.fullName.trim()) {
      throw new Error('Full Name is required.');
    }
    if (!updates.email.trim()) {
      throw new Error('Email address is required.');
    }

    const existing = this.profiles.get(session.id) || this.buildDefaultRecord(session, tenant);
    const wasCreated = Boolean(existing?.isProfileCreated);
    const nowIso = new Date().toISOString();

    if (
      updates.staffId !== undefined &&
      existing.staffId &&
      updates.staffId.trim() !== existing.staffId
    ) {
      throw new Error('Immutable Identity Policy: Assigned Staff / Role ID cannot be changed.');
    }
    if (
      updates.admissionNumber !== undefined &&
      existing.admissionNumber &&
      updates.admissionNumber.trim() !== existing.admissionNumber
    ) {
      throw new Error('Immutable Identity Policy: Assigned Student ID cannot be changed.');
    }
    if (
      updates.schoolId !== undefined &&
      existing.schoolId &&
      updates.schoolId.trim() !== existing.schoolId
    ) {
      throw new Error('Immutable Identity Policy: Assigned School ID cannot be changed.');
    }

    const record: UserProfileRecord = {
      userId: session.id,
      username: session.username,
      role: session.role,
      tenantId: session.tenantId,
      fullName: updates.fullName.trim(),
      email: updates.email.trim(),
      phone: updates.phone.trim(),
      avatarUrl: updates.avatarUrl?.trim() || undefined,
      staffId: existing.staffId,
      admissionNumber: existing.admissionNumber,
      schoolId: existing.schoolId || tenant?.code || session.tenantId,
      department: updates.department?.trim() || existing.department,
      bio: updates.bio?.trim() || '',
      bankName:
        updates.bankName !== undefined ? updates.bankName.trim() : existing.bankName || '',
      bankAccountNumber:
        updates.bankAccountNumber !== undefined
          ? updates.bankAccountNumber.replace(/[^\dA-Za-z\s-]/g, '').trim()
          : existing.bankAccountNumber || '',
      bankAccountName:
        updates.bankAccountName !== undefined
          ? updates.bankAccountName.trim()
          : existing.bankAccountName || '',
      isProfileCreated: true,
      createdAt: existing.createdAt || nowIso,
      updatedAt: nowIso,
    };

    // Sync to server API first when online so 403/validation errors are respected
    if (typeof window !== 'undefined') {
      try {
        const csrf = await AuthenticationEngine.getInstance().getCsrfToken();
        const res = await fetch('/api/profile/me', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
          },
          credentials: 'include',
          body: JSON.stringify({
            fullName: record.fullName,
            email: record.email,
            phone: record.phone,
            avatarUrl: record.avatarUrl,
            department: record.department,
            bio: record.bio,
            bankName: record.bankName,
            bankAccountNumber: record.bankAccountNumber,
            bankAccountName: record.bankAccountName,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (errData?.error) {
            throw new Error(errData.error);
          }
        }
      } catch (err: any) {
        if (err instanceof Error && err.message && !err.message.toLowerCase().includes('fetch')) {
          throw err;
        }
      }
    }

    this.profiles.set(session.id, record);

    // Propagate updates directly into AuthenticationEngine active session & user directory
    AuthenticationEngine.getInstance().updateCurrentSessionProfile({
      fullName: record.fullName,
      email: record.email,
      phone: record.phone,
      avatarUrl: record.avatarUrl,
      department: record.department,
      bio: record.bio,
      bankName: record.bankName,
      bankAccountNumber: record.bankAccountNumber,
      bankAccountName: record.bankAccountName,
      profileUpdatedAt: record.updatedAt,
    });

    await this.auditEngine.logEvent(
      session.tenantId,
      { id: session.id, name: record.fullName, role: session.role },
      wasCreated ? 'PROFILE_UPDATED' : 'PROFILE_CREATED',
      'auth',
      session.id,
      `${wasCreated ? 'Updated' : 'Created'} profile for ${record.fullName} (${session.role})`,
      'info'
    );

    this.notify();

    return record;
  }

  /**
   * Super Admin Exclusive Monitoring View:
   * Lists all user accounts and their profile completion/update status across schools.
   */
  public getAllProfilesForSuperAdmin(session: UserSession | null): {
    profiles: UserProfileRecord[];
    stats: {
      totalUsers: number;
      completedProfiles: number;
      pendingProfiles: number;
      byRole: Record<UserRole, number>;
    };
  } {
    if (!session || session.role !== 'super_admin') {
      throw new Error('Forbidden: Super Admin clearance required to monitor all user profiles.');
    }

    const registeredUsers = AuthenticationEngine.getInstance().getAllRegisteredUsers();
    const mergedMap = new Map<string, UserProfileRecord>();

    for (const user of registeredUsers) {
      const saved = this.profiles.get(user.id);
      if (saved) {
        mergedMap.set(user.id, {
          ...saved,
          role: user.role,
          tenantId: user.allowedTenantIds[0] || saved.tenantId,
          fullName: user.fullName || saved.fullName,
          email: user.email || saved.email,
          phone: user.phone !== undefined ? user.phone : saved.phone,
          staffId: user.staffId !== undefined ? user.staffId : saved.staffId,
          admissionNumber: user.admissionNumber !== undefined ? user.admissionNumber : saved.admissionNumber,
          department: user.department !== undefined ? user.department : saved.department,
          isActive: user.isActive,
        });
      } else {
        const tId = user.allowedTenantIds[0] || 'apex-high';
        mergedMap.set(user.id, {
          userId: user.id,
          username: user.username,
          role: user.role,
          tenantId: tId,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone || '',
          avatarUrl: user.avatarUrl,
          staffId: user.staffId,
          admissionNumber: user.admissionNumber,
          schoolId: user.schoolId || (user.role === 'school_admin' ? tId : undefined),
          department: user.department,
          bio: user.bio,
          isActive: user.isActive,
          isProfileCreated: Boolean(user.profileUpdatedAt),
          createdAt: user.profileUpdatedAt || '',
          updatedAt: user.profileUpdatedAt || '',
        });
      }
    }

    // Include any profiles created dynamically
    for (const [uid, rec] of this.profiles.entries()) {
      if (!mergedMap.has(uid) && registeredUsers.some((u) => u.id === uid)) {
        mergedMap.set(uid, rec);
      }
    }

    const profiles = Array.from(mergedMap.values()).sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );

    const byRole: Record<UserRole, number> = {
      super_admin: 0,
      school_admin: 0,
      head_teacher: 0,
      teacher: 0,
      bursar: 0,
      registrar: 0,
      clerk: 0,
      school_oos: 0,
      student: 0,
    };

    let completedProfiles = 0;
    for (const p of profiles) {
      byRole[p.role] = (byRole[p.role] || 0) + 1;
      if (p.isProfileCreated) completedProfiles += 1;
    }

    return {
      profiles,
      stats: {
        totalUsers: profiles.length,
        completedProfiles,
        pendingProfiles: Math.max(0, profiles.length - completedProfiles),
        byRole,
      },
    };
  }

  /**
   * Super Admin: Updates any monitored account across the directory and syncs to backend.
   */
  public async updateMonitoredAccount(
    userId: string,
    updates: {
      fullName: string;
      email: string;
      phone?: string;
      role: UserRole;
      tenantId: string;
      isActive: boolean;
      department?: string;
      staffId?: string;
      admissionNumber?: string;
    },
    actorSession: UserSession | null
  ): Promise<UserProfileRecord> {
    if (!actorSession || actorSession.role !== 'super_admin') {
      throw new Error('Forbidden: Super Admin clearance required to update monitored accounts.');
    }
    if (!updates.fullName.trim() || updates.fullName.trim().length < 2) {
      throw new Error('Full Name must be at least 2 characters.');
    }
    if (!updates.email.trim() || !updates.email.includes('@')) {
      throw new Error('Valid Email address is required.');
    }

    const authEngine = AuthenticationEngine.getInstance();
    const updatedUser = authEngine.updateMonitorUser(userId, updates, actorSession);
    const existingProfile = this.profiles.get(userId);
    const nowIso = new Date().toISOString();

    const record: UserProfileRecord = {
      userId: updatedUser.id,
      username: updatedUser.username,
      role: updatedUser.role,
      tenantId: updatedUser.allowedTenantIds[0] || updates.tenantId,
      fullName: updatedUser.fullName,
      email: updatedUser.email,
      phone: updatedUser.phone || '',
      avatarUrl: existingProfile?.avatarUrl || updatedUser.avatarUrl,
      staffId: updatedUser.staffId,
      admissionNumber: updatedUser.admissionNumber,
      schoolId: existingProfile?.schoolId || updates.tenantId,
      department: updatedUser.department,
      bio: existingProfile?.bio || updatedUser.bio,
      isActive: updatedUser.isActive,
      isProfileCreated: true,
      createdAt: existingProfile?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    this.profiles.set(userId, record);

    await this.auditEngine.logEvent(
      record.tenantId,
      { id: actorSession.id, name: actorSession.fullName, role: actorSession.role },
      'MONITOR_ACCOUNT_UPDATED',
      'auth',
      userId,
      `Super Admin updated monitor account ${record.fullName} (@${record.username}, ${record.role})`,
      'info'
    );

    this.notify();

    if (typeof window !== 'undefined') {
      try {
        const csrf = await authEngine.getCsrfToken();
        const res = await fetch(`/api/admin/monitor-accounts/${encodeURIComponent(userId)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
          },
          credentials: 'include',
          body: JSON.stringify({
            fullName: updates.fullName,
            email: updates.email,
            phone: updates.phone,
            role: updates.role,
            tenantId: updates.tenantId,
            isActive: updates.isActive,
            department: updates.department,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (errData?.error) throw new Error(errData.error);
        }
      } catch (err: any) {
        if (err instanceof Error && err.message && !err.message.toLowerCase().includes('fetch')) {
          throw err;
        }
      }
    }

    return record;
  }

  /**
   * Super Admin: Deletes a monitored account (excluding active Super Admin self) and syncs to backend.
   */
  public async deleteMonitoredAccount(
    userId: string,
    actorSession: UserSession | null
  ): Promise<void> {
    if (!actorSession || actorSession.role !== 'super_admin') {
      throw new Error('Forbidden: Super Admin clearance required to delete monitored accounts.');
    }

    const authEngine = AuthenticationEngine.getInstance();
    const targetUser = authEngine.getUserById(userId);
    const tenantId = targetUser?.allowedTenantIds[0] || 'system';
    const label = targetUser ? `${targetUser.fullName} (@${targetUser.username})` : userId;

    authEngine.deleteMonitorUser(userId, actorSession);
    this.profiles.delete(userId);

    await this.auditEngine.logEvent(
      tenantId,
      { id: actorSession.id, name: actorSession.fullName, role: actorSession.role },
      'MONITOR_ACCOUNT_DELETED',
      'auth',
      userId,
      `Super Admin deleted monitor account ${label}`,
      'warning'
    );

    this.notify();

    if (typeof window !== 'undefined') {
      try {
        const csrf = await authEngine.getCsrfToken();
        await fetch(`/api/admin/monitor-accounts/${encodeURIComponent(userId)}`, {
          method: 'DELETE',
          headers: {
            'X-CSRF-Token': csrf,
          },
          credentials: 'include',
        });
      } catch {
        // Local deletion already persisted
      }
    }
  }
}

export const profileEngine = UserProfileEngine.getInstance();
