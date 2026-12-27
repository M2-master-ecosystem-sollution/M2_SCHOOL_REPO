/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 2: Authentication Engine
 * Hardened Session, Identity Management & Multi-Tenant Security for M2 Schools
 * Operation: CMD-006 (Authentication Security Hardening)
 * 
 * Security Standard:
 * - Password Hashing: Argon2id (RFC 9106)
 *   - Iterations: 3
 *   - Memory: 65,536 KiB (64 MiB)
 *   - Parallelism: 4
 *   - Salt: 16-byte cryptographically secure random salt
 * - Session Management:
 *   - HttpOnly, Secure, SameSite=Lax cookies
 *   - Hashed session tokens in server storage (SHA-256)
 *   - Zero session tokens in localStorage / sessionStorage
 * - Attack Defense:
 *   - 5-failure account lockout (15 minutes)
 *   - Rate limiting per IP and identifier
 *   - Anti-enumeration generic error responses
 *   - Strict server-enforced tenant isolation
 */

import {
  AuthCredential,
  AuthUser,
  GeneratedCredentialInfo,
  IdentityActivationSettings,
  LoginCredentials,
  LoginResult,
  ManagedIdentityAccount,
  PasswordResetRequest,
  TenantId,
  UserRole,
  UserSession,
} from './types';
import { SecurityAuditEngine } from './audit-engine';
import {
  DEFAULT_INITIAL_PASSWORD,
  canRoleChangeOwnPassword,
  canRoleUseForgotPassword,
  formatSchoolAdminId,
  deriveThreeLetterSchoolPrefix,
} from './identity-engine';
import { argon2id } from 'hash-wasm';

export const ARGON2_CONFIG = {
  iterations: 3,
  memorySize: 65536, // 64 MiB
  parallelism: 4,
  hashLength: 32,
};

/**
 * Modern Argon2id Password Hasher (RFC 9106)
 * Pure WASM implementation for reliable execution across environments
 */
export async function hashPasswordWithArgon2id(password: string, saltHex: string): Promise<string> {
  // Convert hex salt to Uint8Array
  const match = saltHex.match(/.{1,2}/g) || [];
  const saltBytes = new Uint8Array(match.map((byte) => parseInt(byte, 16)));
  return argon2id({
    password,
    salt: saltBytes,
    iterations: ARGON2_CONFIG.iterations,
    memorySize: ARGON2_CONFIG.memorySize,
    hashLength: ARGON2_CONFIG.hashLength,
    parallelism: ARGON2_CONFIG.parallelism,
  });
}

/**
 * Legacy SHA-256 password hash calculator for seamless backward-compatibility migration
 */
export async function computeLegacySha256(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`m2_salt_${salt}:${password}:m2_entropy_2025`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class AuthenticationEngine {
  private static instance: AuthenticationEngine | null = null;
  private currentSession: UserSession | null = null;
  private listeners: Set<(session: UserSession | null) => void> = new Set();
  private auditEngine: SecurityAuditEngine;
  private csrfToken: string | null = null;

  // Registered Seed Users Directory
  private users: Map<string, AuthUser> = new Map();
  // Authoritative Salted Credentials
  private credentials: Map<string, AuthCredential> = new Map();
  // Deferred seed credentials materialized lazily on first authentication/changePassword
  private pendingSeedCredentials: Map<string, { rawPass: string; isLegacy?: boolean; isDev?: boolean }> = new Map();
  private materializingCredentials: Map<string, Promise<AuthCredential | undefined>> = new Map();
  // Password Reset Requests
  private resetRequests: Map<string, PasswordResetRequest> = new Map();

  private isServerOnline = false;

  private constructor() {
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.initializeAuthoritativeUsers();
    this.initServerAuthSession();
  }

  public static getInstance(): AuthenticationEngine {
    if (!AuthenticationEngine.instance) {
      AuthenticationEngine.instance = new AuthenticationEngine();
    }
    return AuthenticationEngine.instance;
  }

  /**
   * Initializes authoritative pre-configured staff and administrator accounts
   */
  private initializeAuthoritativeUsers(): void {
    const seedUsers: AuthUser[] = [
      // 7 Development Default Accounts (CMD-009A)
      {
        id: 'usr-dev-superadmin',
        username: 'superadmin',
        email: 'superadmin@schools.m2',
        fullName: 'Global System Super Admin',
        role: 'super_admin',
        allowedTenantIds: ['apex-high', 'summit-prep', 'horizons-stem'],
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: true,
        isDevSeed: true,
      },
      {
        id: 'usr-dev-schooladmin',
        username: 'schooladmin',
        email: 'schooladmin@apexacademy.edu',
        fullName: 'Dr. Evelyn Vance',
        role: 'school_admin',
        allowedTenantIds: ['apex-high'],
        staffId: 'ADMIN-AAH-01',
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: true,
        isDevSeed: true,
      },
      {
        id: 'usr-admin-aah-official',
        username: 'admin.aah',
        email: 'admin@apexhigh.edu',
        fullName: 'School Administrator (Apex Academy)',
        role: 'school_admin',
        allowedTenantIds: ['apex-high'],
        staffId: 'ADMIN-AAH-01',
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: false,
      },
      {
        id: 'usr-dev-teacher',
        username: 'teacher',
        email: 'teacher@apexacademy.edu',
        fullName: 'Dr. Sarah Al-Hassan',
        role: 'teacher',
        allowedTenantIds: ['apex-high'],
        staffId: 'STAFF-AAH-01',
        assignedGrades: ['Grade 10', 'Grade 11', 'SS1', 'SS2'],
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: true,
        isDevSeed: true,
      },
      {
        id: 'usr-dev-student',
        username: 'student',
        email: 'student@apexacademy.edu',
        fullName: 'Ibrahim Musa',
        role: 'student',
        allowedTenantIds: ['apex-high'],
        studentId: 'stu-AAH-101',
        admissionNumber: 'AAH-2024-001',
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: true,
        isDevSeed: true,
      },
      {
        id: 'usr-dev-headteacher',
        username: 'headteacher',
        email: 'headteacher@apexacademy.edu',
        fullName: 'Marcus Thorne',
        role: 'head_teacher',
        allowedTenantIds: ['apex-high'],
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: true,
        isDevSeed: true,
      },
      {
        id: 'usr-dev-bursar',
        username: 'bursar',
        email: 'bursar@apexacademy.edu',
        fullName: 'Claire Daniels',
        role: 'bursar',
        allowedTenantIds: ['apex-high'],
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: true,
        isDevSeed: true,
      },
      {
        id: 'usr-dev-registrar',
        username: 'registrar',
        email: 'registrar@apexacademy.edu',
        fullName: 'David Keller',
        role: 'registrar',
        allowedTenantIds: ['apex-high'],
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: true,
        isDevSeed: true,
      },
      {
        id: 'usr-dev-schooloos',
        username: 'schooloos',
        email: 'oos@apexacademy.edu',
        fullName: 'School Operations Officer',
        role: 'school_oos',
        allowedTenantIds: ['apex-high'],
        staffId: 'OOS-AAH-01',
        isActive: true,
        isTemporary: true,
        requiresPasswordChange: true,
        isDevSeed: true,
      },

      // Existing Specific Accounts
      {
        id: 'usr-admin-01',
        username: 'admin.evelyn',
        email: 'e.vance@apexacademy.edu',
        fullName: 'Dr. Evelyn Vance',
        role: 'school_admin',
        allowedTenantIds: ['apex-high'],
        isActive: true,
      },
      {
        id: 'usr-teacher-01',
        username: 'teacher.sarah',
        email: 's.jenkins@apexacademy.edu',
        fullName: 'Sarah Jenkins',
        role: 'teacher',
        allowedTenantIds: ['apex-high'],
        staffId: 'STAFF-AAH-02',
        assignedGrades: ['Grade 10', 'Grade 11'],
        isActive: true,
      },
      {
        id: 'usr-head-01',
        username: 'head.marcus',
        email: 'm.thorne@apexacademy.edu',
        fullName: 'Marcus Thorne',
        role: 'head_teacher',
        allowedTenantIds: ['apex-high'],
        isActive: true,
      },
      {
        id: 'usr-bursar-01',
        username: 'bursar.claire',
        email: 'c.daniels@apexacademy.edu',
        fullName: 'Claire Daniels',
        role: 'bursar',
        allowedTenantIds: ['apex-high'],
        isActive: true,
      },
      {
        id: 'usr-clerk-01',
        username: 'clerk.david',
        email: 'd.keller@apexacademy.edu',
        fullName: 'David Keller',
        role: 'clerk',
        allowedTenantIds: ['apex-high'],
        isActive: true,
      },
      // Secondary Tenant Accounts (For Multi-Tenant Isolation Testing)
      {
        id: 'usr-summit-admin',
        username: 'summit.admin',
        email: 'admin@summitprep.edu',
        fullName: 'Principal Arthur Vance',
        role: 'school_admin',
        allowedTenantIds: ['summit-prep'],
        isActive: true,
      },
      {
        id: 'usr-summit-teacher',
        username: 'summit.teacher',
        email: 'teacher@summitprep.edu',
        fullName: 'Prof. Helen Clark',
        role: 'teacher',
        allowedTenantIds: ['summit-prep'],
        staffId: 'STAFF-SUMMIT-01',
        isActive: true,
      },
    ];

    for (const u of seedUsers) {
      this.users.set(u.id, u);
    }

    // Default Seed Passwords and Salts (Argon2id standard)
    const defaultCredentials: Array<{ userId: string; rawPass: string; isLegacy?: boolean; isDev?: boolean }> = [
      // 7 Dev accounts with '12345'
      { userId: 'usr-dev-superadmin', rawPass: '12345', isDev: true },
      { userId: 'usr-dev-schooladmin', rawPass: '12345', isDev: true },
      { userId: 'usr-dev-teacher', rawPass: '12345', isDev: true },
      { userId: 'usr-dev-student', rawPass: '12345', isDev: true },
      { userId: 'usr-dev-headteacher', rawPass: '12345', isDev: true },
      { userId: 'usr-dev-bursar', rawPass: '12345', isDev: true },
      { userId: 'usr-dev-registrar', rawPass: '12345', isDev: true },
      { userId: 'usr-dev-schooloos', rawPass: '12345', isDev: true },

      // Secondary Tenant Accounts (For Multi-Tenant Isolation Testing)
      { userId: 'usr-summit-admin', rawPass: '12345', isDev: true },
      { userId: 'usr-summit-teacher', rawPass: '12345', isDev: true },

      // Legacy specific credentials
      { userId: 'usr-admin-aah-official', rawPass: 'Admin@AAH2026!' },
      { userId: 'usr-admin-01', rawPass: 'ApexAdmin@2025!' },
      { userId: 'usr-teacher-01', rawPass: 'Teacher@2025!' },
      { userId: 'usr-head-01', rawPass: 'HeadTeacher@2025!' },
      { userId: 'usr-bursar-01', rawPass: 'Bursar@2025!' },
      { userId: 'usr-clerk-01', rawPass: 'Clerk@2025!', isLegacy: true },
    ];

    // Queue seed hashes for lazy materialization on first authentication so boot never blocks the main thread
    for (const item of defaultCredentials) {
      this.pendingSeedCredentials.set(item.userId, {
        rawPass: item.rawPass,
        isLegacy: item.isLegacy,
        isDev: item.isDev,
      });
    }
  }

  private async ensureSeedCredentialMaterialized(userId: string): Promise<AuthCredential | undefined> {
    const existing = this.credentials.get(userId);
    if (existing) return existing;

    const inFlight = this.materializingCredentials.get(userId);
    if (inFlight) return inFlight;

    const pending = this.pendingSeedCredentials.get(userId);
    if (!pending) return undefined;

    const task = (async (): Promise<AuthCredential | undefined> => {
      try {
        if (pending.isLegacy) {
          const salt = 'salt_clk_82719';
          const hash = await computeLegacySha256(pending.rawPass, salt);
          const cred: AuthCredential = {
            userId,
            passwordHash: hash,
            salt,
            algorithm: 'SHA-256',
            failedAttempts: 0,
            isTemporary: Boolean(pending.isDev),
            requiresPasswordChange: Boolean(pending.isDev),
            isDevSeed: Boolean(pending.isDev),
          };
          this.credentials.set(userId, cred);
          this.pendingSeedCredentials.delete(userId);
          return cred;
        }

        const saltBytes = new Uint8Array(16);
        crypto.getRandomValues(saltBytes);
        const saltHex = Array.from(saltBytes)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        const hash = await hashPasswordWithArgon2id(pending.rawPass, saltHex);
        const cred: AuthCredential = {
          userId,
          passwordHash: hash,
          salt: saltHex,
          algorithm: 'Argon2id',
          failedAttempts: 0,
          isTemporary: Boolean(pending.isDev),
          requiresPasswordChange: Boolean(pending.isDev),
          isDevSeed: Boolean(pending.isDev),
        };
        this.credentials.set(userId, cred);
        this.pendingSeedCredentials.delete(userId);
        return cred;
      } finally {
        this.materializingCredentials.delete(userId);
      }
    })();

    this.materializingCredentials.set(userId, task);
    return task;
  }

  /**
   * Initializes server auth connection, fetches CSRF token, and checks existing HttpOnly cookie session
   */
  private async initServerAuthSession(): Promise<void> {
    if (typeof window === 'undefined') return;

    try {
      // 1. Fetch CSRF token
      const csrfRes = await fetch('/api/auth/csrf', { method: 'GET' });
      if (csrfRes.ok) {
        const data = await csrfRes.json();
        this.csrfToken = data.csrfToken;
        this.isServerOnline = true;
      }

      // 2. Validate HttpOnly Cookie Session with server
      const sessRes = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
      });

      if (sessRes.ok) {
        const data = await sessRes.json();
        if (data.authenticated && data.user) {
          this.currentSession = {
            id: data.user.id,
            username: data.user.username,
            fullName: data.user.fullName,
            email: data.user.email,
            role: data.role || data.user.role,
            tenantId: data.tenantId,
            allowedTenantIds: data.user.allowedTenantIds,
            avatarUrl: data.user.avatarUrl,
            studentId: data.user.studentId,
            staffId: data.user.staffId,
            admissionNumber: data.user.admissionNumber,
            schoolId: data.user.schoolId,
            phone: data.user.phone,
            department: data.user.department,
            bio: data.user.bio,
            profileUpdatedAt: data.user.profileUpdatedAt,
            expiresAt: data.expiresAt,
          };
          this.notifyListeners();
          return;
        }
      }
    } catch (e) {
      console.warn('[AuthenticationEngine] Server API not reachable during init, local fallback active', e);
      this.isServerOnline = false;
    }
  }

  /**
   * Refresh CSRF token if needed
   */
  public async getCsrfToken(): Promise<string> {
    if (this.csrfToken) return this.csrfToken;
    if (typeof window === 'undefined') return 'cli_test_csrf_token';
    try {
      const res = await fetch('/api/auth/csrf');
      if (res.ok) {
        const data = await res.json();
        this.csrfToken = data.csrfToken;
        return data.csrfToken;
      }
    } catch (err) {
      console.warn('[AuthenticationEngine] Could not fetch CSRF token', err);
    }
    return 'fallback_csrf_' + Date.now();
  }

  public getCurrentSession(): UserSession | null {
    return this.currentSession;
  }

  public isAuthenticated(): boolean {
    return this.currentSession !== null;
  }

  /**
   * Authoritative Multi-Tenant Authentication Flow
   * Communicates with server-side Argon2id verification with automatic cookie persistence.
   * Gracefully falls back to browser-side Argon2id if running in static evaluation mode.
   */
  public async authenticate(credentials: LoginCredentials): Promise<LoginResult> {
    const { identifier, password, rememberMe = false } = credentials;
    const cleanId = identifier.trim().toLowerCase();

    // 1. Attempt Server-Authoritative Login if in browser environment
    if (typeof window !== 'undefined') {
      try {
        const csrf = await this.getCsrfToken();
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
          },
          credentials: 'include',
          body: JSON.stringify({ identifier: cleanId, password, rememberMe }),
        });

      const data = await response.json();

      if (response.ok && data.success && data.user) {
        const session: UserSession = {
          id: data.user.id,
          username: data.user.username,
          fullName: data.user.fullName,
          email: data.user.email,
          role: data.user.role,
          tenantId: data.tenantId,
          allowedTenantIds: data.user.allowedTenantIds,
          avatarUrl: data.user.avatarUrl,
          studentId: data.user.studentId,
          staffId: data.user.staffId,
          admissionNumber: data.user.admissionNumber,
          schoolId: data.user.schoolId,
          phone: data.user.phone,
          department: data.user.department,
          bio: data.user.bio,
          profileUpdatedAt: data.user.profileUpdatedAt,
          isTemporary: data.user.isTemporary,
          requiresPasswordChange: data.user.requiresPasswordChange,
          isDevSeed: data.user.isDevSeed,
          expiresAt: data.expiresAt,
        };

        this.currentSession = session;
        this.notifyListeners();
        return { success: true, session };
      } else if (response.status === 401 || response.status === 423 || response.status === 429) {
        return { success: false, error: data.error || 'Authentication failed.' };
      }
    } catch (serverErr) {
      console.warn('[AuthenticationEngine] Server login error, executing fallback', serverErr);
    }
  }

    // 2. Client-Side Cryptographic Fallback (Argon2id + Lockout Enforcement)
    return this.authenticateLocalFallback(cleanId, password, rememberMe);
  }

  /**
   * Authenticates an M2 session using a verified Firebase Google Auth ID token.
   */
  public async authenticateWithFirebaseIdToken(idToken: string): Promise<LoginResult> {
    try {
      const csrf = await this.getCsrfToken();
      const response = await fetch('/api/auth/firebase-google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
        },
        credentials: 'include',
        body: JSON.stringify({ idToken }),
      });

      const data = await response.json();
      if (!response.ok || !data.success || !data.user) {
        return {
          success: false,
          error: data.error || 'Google Firebase login verification failed.',
        };
      }

      const session: UserSession = {
        id: data.user.id,
        username: data.user.username,
        fullName: data.user.fullName,
        email: data.user.email,
        role: data.user.role,
        tenantId: data.tenantId,
        allowedTenantIds: data.user.allowedTenantIds,
        avatarUrl: data.user.avatarUrl,
        studentId: data.user.studentId,
        staffId: data.user.staffId,
        admissionNumber: data.user.admissionNumber,
        schoolId: data.user.schoolId,
        phone: data.user.phone,
        department: data.user.department,
        bio: data.user.bio,
        profileUpdatedAt: data.user.profileUpdatedAt,
        isTemporary: data.user.isTemporary,
        requiresPasswordChange: data.user.requiresPasswordChange,
        isDevSeed: data.user.isDevSeed,
        expiresAt: data.expiresAt,
      };

      this.currentSession = session;
      this.notifyListeners();
      return { success: true, session };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Google login failed.' };
    }
  }

  /**
   * Local Fallback Authentication implementing Argon2id and Lockout Defense
   */
  private async authenticateLocalFallback(
    cleanId: string,
    pass: string,
    rememberMe: boolean
  ): Promise<LoginResult> {
    // 1. Authoritative lookup (Teachers authenticate strictly with Teacher ID / staffId, or dev-seed 'teacher')
    let user = Array.from(this.users.values()).find((u) => {
      if (u.role === 'teacher') {
        if (u.isDevSeed && u.username.toLowerCase() === cleanId) return true;
        return Boolean(u.staffId && u.staffId.toLowerCase() === cleanId);
      }
      return (
        u.username.toLowerCase() === cleanId ||
        u.email.toLowerCase() === cleanId ||
        (u.admissionNumber && u.admissionNumber.toLowerCase() === cleanId) ||
        (u.studentId && u.studentId.toLowerCase() === cleanId) ||
        (u.staffId && u.staffId.toLowerCase() === cleanId)
      );
    });

    // 2. Dynamic student/teacher resolver from CentralDataEngine if record was created in the school portal
    if (!user) {
      try {
        const [{ CentralDataEngine }, { MultiTenantEngine }] = await Promise.all([
          import('./data-engine'),
          import('./tenant-engine'),
        ]);
        const dataEngine = CentralDataEngine.getInstance();
        const tenantEngine = MultiTenantEngine.getInstance();
        const tenants = tenantEngine.getAllTenants();
        for (const tenant of tenants) {
          const tId = tenant.id;
          const students = await dataEngine.getStudents(tId);
          const studentMatch = students.find(
            (s) =>
              s.admissionNumber.toLowerCase() === cleanId ||
              s.id.toLowerCase() === cleanId
          );
          if (studentMatch) {
            user = {
              id: `usr-stu-${studentMatch.id}`,
              username: studentMatch.admissionNumber.trim().toUpperCase(),
              admissionNumber: studentMatch.admissionNumber.trim().toUpperCase(),
              studentId: studentMatch.id,
              email: studentMatch.guardianEmail || `${studentMatch.admissionNumber.toLowerCase()}@${tId}.edu`,
              fullName: studentMatch.fullName,
              role: 'student',
              allowedTenantIds: [tId],
              isActive: true,
              isTemporary: true,
              requiresPasswordChange: false,
            };
            const expectedPass =
              studentMatch.generatedCredentials?.initialPassword || DEFAULT_INITIAL_PASSWORD;
            this.users.set(user.id, user);
            await this.registerUserWithCredential(user, expectedPass);
            break;
          }

          const teachers = await dataEngine.getTeachers(tId);
          const teacherMatch = teachers.find(
            (t) => t.staffId.toLowerCase() === cleanId
          );
          if (teacherMatch) {
            user = {
              id: `usr-${teacherMatch.id}`,
              username: teacherMatch.staffId.trim().toUpperCase(),
              staffId: teacherMatch.staffId.trim().toUpperCase(),
              email: teacherMatch.email,
              fullName: teacherMatch.fullName,
              role: 'teacher',
              allowedTenantIds: [tId],
              assignedGrades: teacherMatch.assignedGrades,
              isActive: true,
              isTemporary: true,
              requiresPasswordChange: false,
            };
            const expectedPass =
              teacherMatch.generatedCredentials?.initialPassword || DEFAULT_INITIAL_PASSWORD;
            this.users.set(user.id, user);
            await this.registerUserWithCredential(user, expectedPass);
            break;
          }
        }
      } catch (err) {
        // Fallback silently if dynamic lookup is unavailable
      }
    }

    if (!user || !user.isActive) {
      this.auditEngine.recordLog({
        tenantId: 'system',
        actorId: 'anonymous',
        actorName: cleanId,
        actorRole: 'clerk',
        action: 'auth:login_failed',
        targetType: 'auth',
        targetId: cleanId,
        details: `Login failed: Invalid credentials for "${cleanId}"`,
        severity: 'warning',
      });
      return { success: false, error: 'Invalid email, username, or admission number.' };
    }

    // Security check: Automatically disable demo credentials in production
    if (user.isDevSeed && process.env.NODE_ENV === 'production') {
      return {
        success: false,
        error: 'Development default accounts are disabled in production environment.',
      };
    }

    const cred = await this.ensureSeedCredentialMaterialized(user.id);
    if (!cred) {
      return { success: false, error: 'Invalid email/username or password.' };
    }

    // Check account lockout
    if (cred.lockedUntil && new Date(cred.lockedUntil) > new Date()) {
      return {
        success: false,
        error: `Account temporarily locked due to excessive failed attempts. Try again in 15 minutes.`,
      };
    }

    // Verify Password
    let isValid = false;
    if (cred.algorithm === 'Argon2id') {
      const computedHash = await hashPasswordWithArgon2id(pass, cred.salt);
      isValid = computedHash === cred.passwordHash;
    } else if (cred.algorithm === 'SHA-256') {
      const legacyComputed = await computeLegacySha256(pass, cred.salt);
      if (legacyComputed === cred.passwordHash) {
        isValid = true;
        // Rehash to Argon2id
        const newSaltBytes = new Uint8Array(16);
        crypto.getRandomValues(newSaltBytes);
        const newSaltHex = Array.from(newSaltBytes)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        const newArgonHash = await hashPasswordWithArgon2id(pass, newSaltHex);
        cred.algorithm = 'Argon2id';
        cred.salt = newSaltHex;
        cred.passwordHash = newArgonHash;
        this.auditEngine.recordLog({
          tenantId: user.allowedTenantIds[0] || 'system',
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: 'auth:credential_migrated_to_argon2id',
          targetType: 'auth',
          targetId: user.id,
          details: `User credentials upgraded to Argon2id RFC 9106.`,
          severity: 'info',
        });
      }
    }

    if (!isValid) {
      cred.failedAttempts += 1;
      if (cred.failedAttempts >= 5) {
        cred.lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        this.auditEngine.recordLog({
          tenantId: user.allowedTenantIds[0] || 'system',
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: 'auth:account_locked',
          targetType: 'auth',
          targetId: user.id,
          details: `Account ${user.username} locked after 5 failed authentication attempts`,
          severity: 'security',
        });
        return {
          success: false,
          error: 'Too many failed attempts. Account locked for 15 minutes.',
        };
      }

      this.auditEngine.recordLog({
        tenantId: user.allowedTenantIds[0] || 'system',
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'auth:login_failed',
        targetType: 'auth',
        targetId: user.id,
        details: `Failed password attempt for user ${user.username} (Attempt ${cred.failedAttempts}/5)`,
        severity: 'warning',
      });

      return { success: false, error: 'Invalid email/username or password.' };
    }

    cred.failedAttempts = 0;
    cred.lockedUntil = undefined;
    cred.lastLoginAt = new Date().toISOString();

    const initialTenantId = user.allowedTenantIds[0] || 'apex-high';
    const expiresAt = Date.now() + (rememberMe ? 30 * 24 * 60 * 60 * 1000 : 8 * 60 * 60 * 1000);

    const session: UserSession = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      tenantId: initialTenantId,
      allowedTenantIds: user.allowedTenantIds,
      studentId: user.studentId,
      staffId: user.staffId,
      admissionNumber: user.admissionNumber,
      schoolId: user.schoolId,
      phone: user.phone,
      department: user.department,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      profileUpdatedAt: user.profileUpdatedAt,
      isTemporary: cred.isTemporary ?? user.isTemporary,
      requiresPasswordChange: cred.requiresPasswordChange ?? user.requiresPasswordChange,
      isDevSeed: cred.isDevSeed ?? user.isDevSeed,
      expiresAt,
    };

    this.currentSession = session;
    this.notifyListeners();
    return { success: true, session };
  }

  /**
   * Replaces temporary development password with permanent password
   */
  public async changePassword(
    currentPass: string,
    newPass: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.currentSession) return { success: false, error: 'Authentication required.' };

    if (!canRoleChangeOwnPassword(this.currentSession.role)) {
      this.auditEngine.recordLog({
        tenantId: this.currentSession.tenantId || 'system',
        actorId: this.currentSession.id,
        actorName: this.currentSession.fullName,
        actorRole: this.currentSession.role,
        action: 'security:unauthorized_password_change',
        targetType: 'auth',
        targetId: this.currentSession.id,
        details: `Blocked self-service password change for role '${this.currentSession.role}'. Administrator reset required.`,
        severity: 'security',
      });
      return {
        success: false,
        error: 'Forbidden: Teachers and Students cannot independently change their password. Please contact an authorized School Administrator.',
      };
    }

    if (!newPass || newPass.length < 5) {
      return { success: false, error: 'New password must be at least 5 characters.' };
    }

    // 1. Attempt server change if online
    if (typeof window !== 'undefined') {
      try {
        const csrf = await this.getCsrfToken();
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          credentials: 'include',
          body: JSON.stringify({ currentPassword: currentPass, newPassword: newPass }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          if (this.currentSession) {
            this.currentSession.isTemporary = false;
            this.currentSession.requiresPasswordChange = false;
            this.notifyListeners();
          }
          return { success: true };
        } else if (!res.ok) {
          return { success: false, error: data.error || 'Password update failed on server.' };
        }
      } catch (err) {
        console.warn('[AuthenticationEngine] Server password change failed, falling back to local', err);
      }
    }

    // 2. Local fallback
    const cred = await this.ensureSeedCredentialMaterialized(this.currentSession.id);
    if (!cred) return { success: false, error: 'Credential record not found.' };

    let isValid = false;
    if (cred.algorithm === 'Argon2id') {
      const computed = await hashPasswordWithArgon2id(currentPass, cred.salt);
      isValid = computed === cred.passwordHash;
    } else {
      isValid = (await computeLegacySha256(currentPass, cred.salt)) === cred.passwordHash;
    }

    if (!isValid) {
      return { success: false, error: 'Current password verification failed.' };
    }

    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const saltHex = Array.from(saltBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    const newHash = await hashPasswordWithArgon2id(newPass, saltHex);

    cred.passwordHash = newHash;
    cred.salt = saltHex;
    cred.algorithm = 'Argon2id';
    cred.isTemporary = false;
    cred.requiresPasswordChange = false;
    cred.isDevSeed = false;

    this.currentSession.isTemporary = false;
    this.currentSession.requiresPasswordChange = false;
    this.currentSession.isDevSeed = false;
    this.notifyListeners();

    return { success: true };
  }

  /**
   * Multi-Tenant Security Check:
   * Prevents unauthorized cross-tenant data manipulation
   */
  public switchTenantSession(newTenantId: TenantId): boolean {
    if (!this.currentSession) return false;

    // Super Admin has universal tenant access
    if (this.currentSession.role === 'super_admin') {
      this.syncServerTenant(newTenantId);
      this.currentSession = {
        ...this.currentSession,
        tenantId: newTenantId,
      };
      this.notifyListeners();
      return true;
    }

    // Strict boundary validation for school staff
    const isAllowed = this.currentSession.allowedTenantIds.includes(newTenantId);
    if (!isAllowed) {
      this.auditEngine.recordLog({
        tenantId: this.currentSession.tenantId,
        actorId: this.currentSession.id,
        actorName: this.currentSession.fullName,
        actorRole: this.currentSession.role,
        action: 'security:cross_tenant_violation_blocked',
        targetType: 'tenant',
        targetId: newTenantId,
        details: `Access violation blocked: User ${this.currentSession.username} attempted to switch to unauthorized tenant ${newTenantId}.`,
        severity: 'security',
      });
      return false;
    }

    this.syncServerTenant(newTenantId);
    this.currentSession = {
      ...this.currentSession,
      tenantId: newTenantId,
    };
    this.notifyListeners();
    return true;
  }

  private async syncServerTenant(newTenantId: string): Promise<void> {
    try {
      const csrf = await this.getCsrfToken();
      await fetch('/api/auth/switch-tenant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        credentials: 'include',
        body: JSON.stringify({ tenantId: newTenantId }),
      });
    } catch (e) {
      console.warn('[AuthenticationEngine] Tenant switch server sync skipped', e);
    }
  }

  /**
   * Updates active session role (for testing & RBAC demonstrations)
   */
  public setRole(role: UserRole): void {
    if (this.currentSession) {
      const prevRole = this.currentSession.role;
      this.currentSession = {
        ...this.currentSession,
        role: role,
      };

      this.auditEngine.recordLog({
        tenantId: this.currentSession.tenantId,
        actorId: this.currentSession.id,
        actorName: this.currentSession.fullName,
        actorRole: role,
        action: 'auth:role_switched',
        targetType: 'auth',
        targetId: this.currentSession.id,
        details: `Session role changed from ${prevRole} to ${role}`,
        severity: 'warning',
      });

      this.notifyListeners();
    }
  }

  /**
   * Passwordless Demo Switch — Disabled for Security Remediation
   */
  public async loginAsDemoUser(_userId: string): Promise<LoginResult> {
    return {
      success: false,
      error: 'Passwordless demo login is disabled. Please enter your credentials to sign in.',
    };
  }

  /**
   * Initiates server-side password recovery (anti-enumeration)
   */
  public async requestPasswordResetServer(identifier: string): Promise<{ success: boolean; message: string }> {
    const cleanId = identifier.trim();
    if (!cleanId) {
      return { success: false, message: 'Please enter your email, username, or admission number.' };
    }

    if (typeof window !== 'undefined') {
      try {
        const csrf = await this.getCsrfToken();
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          credentials: 'include',
          body: JSON.stringify({ identifier: cleanId }),
        });
        const data = await res.json();
        return {
          success: Boolean(res.ok && data.success),
          message:
            data.message ||
            data.error ||
            'If an active account matches that identifier, recovery instructions have been issued.',
        };
      } catch {
        return { success: false, message: 'Unable to reach recovery service. Please try again.' };
      }
    }

    return this.requestPasswordReset(cleanId);
  }

  /**
   * Completes server-side password recovery with single-use reset token
   */
  public async completePasswordResetServer(
    token: string,
    newPassword: string
  ): Promise<{ success: boolean; message: string }> {
    if (!token.trim()) {
      return { success: false, message: 'Please enter the recovery token.' };
    }
    if (!newPassword || newPassword.length < 6) {
      return { success: false, message: 'New password must be at least 6 characters.' };
    }

    if (typeof window !== 'undefined') {
      try {
        const csrf = await this.getCsrfToken();
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          credentials: 'include',
          body: JSON.stringify({ token: token.trim(), newPassword }),
        });
        const data = await res.json();
        return {
          success: Boolean(res.ok && data.success),
          message: data.message || data.error || 'Password reset failed.',
        };
      } catch {
        return { success: false, message: 'Unable to reach password reset service.' };
      }
    }

    return { success: false, message: 'Server connection required for password reset.' };
  }

  /**
   * Local Password Reset Request Metadata (non-secret)
   */
  public requestPasswordReset(email: string): { success: boolean; message: string } {
    const cleanEmail = email.trim().toLowerCase();
    const user = Array.from(this.users.values()).find(
      (u) =>
        u.email.toLowerCase() === cleanEmail ||
        u.username.toLowerCase() === cleanEmail ||
        (u.staffId && u.staffId.toLowerCase() === cleanEmail) ||
        (u.admissionNumber && u.admissionNumber.toLowerCase() === cleanEmail)
    );

    if (user && !canRoleUseForgotPassword(user.role)) {
      this.auditEngine.recordLog({
        tenantId: user.allowedTenantIds[0] || 'system',
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'security:unauthorized_self_password_reset',
        targetType: 'auth',
        targetId: user.id,
        details: `Blocked self-service password reset for role '${user.role}'. Administrator action required.`,
        severity: 'security',
      });
      return {
        success: false,
        message: 'Self-service password reset is disabled for Teacher and Student accounts. Contact your School Administrator.',
      };
    }

    const requestId = `req_${Date.now()}`;
    this.resetRequests.set(requestId, {
      id: requestId,
      email: cleanEmail,
      token: 'server-managed',
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      status: 'pending',
    });

    this.auditEngine.recordLog({
      tenantId: user?.allowedTenantIds[0] || 'system',
      actorId: user ? user.id : 'unknown',
      actorName: cleanEmail,
      actorRole: user ? user.role : 'clerk',
      action: 'auth:password_reset_requested',
      targetType: 'auth',
      targetId: cleanEmail,
      details: `Password reset requested for ${cleanEmail}.`,
      severity: 'info',
    });

    return {
      success: true,
      message: 'If an active administrator account matches that identifier, recovery instructions have been issued.',
    };
  }

  /**
   * Invalidate session, revoke on server, clear cookies
   */
  public async logout(): Promise<void> {
    if (this.currentSession) {
      this.auditEngine.recordLog({
        tenantId: this.currentSession.tenantId,
        actorId: this.currentSession.id,
        actorName: this.currentSession.fullName,
        actorRole: this.currentSession.role,
        action: 'auth:logout',
        targetType: 'auth',
        targetId: this.currentSession.id,
        details: `User ${this.currentSession.fullName} signed out. Session token invalidated.`,
        severity: 'info',
      });
    }

    if (typeof window !== 'undefined') {
      try {
        const csrf = await this.getCsrfToken();
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'X-CSRF-Token': csrf },
          credentials: 'include',
        });
      } catch (e) {
        console.warn('[AuthenticationEngine] Server logout error', e);
      }
    }

    this.currentSession = null;
    this.notifyListeners();
  }

  public getAllRegisteredUsers(): AuthUser[] {
    return Array.from(this.users.values());
  }

  public getUserById(id: string): AuthUser | undefined {
    return this.users.get(id);
  }

  public getUsersByTenant(tenantId: string): AuthUser[] {
    return Array.from(this.users.values()).filter((u) => u.allowedTenantIds.includes(tenantId));
  }

  public updateMonitorUser(
    userId: string,
    updates: {
      fullName?: string;
      email?: string;
      phone?: string;
      role?: UserRole;
      tenantId?: TenantId;
      isActive?: boolean;
      department?: string;
      staffId?: string;
      admissionNumber?: string;
      username?: string;
    },
    actorSession: UserSession | null
  ): AuthUser {
    if (!actorSession || actorSession.role !== 'super_admin') {
      throw new Error('Forbidden: Super Admin clearance required to update monitor accounts.');
    }
    const existing = this.users.get(userId);
    if (!existing) {
      throw new Error(`Monitor account '${userId}' not found.`);
    }

    if (updates.username !== undefined && updates.username.trim() !== existing.username) {
      throw new Error('Immutable Identity Policy: Generated usernames/Role IDs cannot be changed.');
    }
    if (updates.staffId !== undefined && existing.staffId && updates.staffId.trim() !== existing.staffId) {
      throw new Error('Immutable Identity Policy: Assigned Staff / Role IDs cannot be changed.');
    }
    if (
      updates.admissionNumber !== undefined &&
      existing.admissionNumber &&
      updates.admissionNumber.trim() !== existing.admissionNumber
    ) {
      throw new Error('Immutable Identity Policy: Assigned Student IDs cannot be changed.');
    }

    const nextTenantIds = updates.tenantId
      ? Array.from(new Set([updates.tenantId, ...existing.allowedTenantIds]))
      : existing.allowedTenantIds;

    const updated: AuthUser = {
      ...existing,
      fullName: updates.fullName?.trim() || existing.fullName,
      email: updates.email?.trim() || existing.email,
      phone: updates.phone !== undefined ? updates.phone.trim() : existing.phone,
      role: updates.role || existing.role,
      allowedTenantIds: updates.tenantId ? [updates.tenantId] : nextTenantIds,
      isActive: updates.isActive !== undefined ? updates.isActive : existing.isActive,
      department: updates.department !== undefined ? updates.department.trim() : existing.department,
      staffId: existing.staffId,
      admissionNumber: existing.admissionNumber,
      profileUpdatedAt: new Date().toISOString(),
    };

    this.users.set(userId, updated);

    if (this.currentSession && this.currentSession.id === userId) {
      this.currentSession = {
        ...this.currentSession,
        fullName: updated.fullName,
        email: updated.email,
        phone: updated.phone,
        department: updated.department,
        profileUpdatedAt: updated.profileUpdatedAt,
      };
    }

    this.notifyListeners();
    return updated;
  }

  public deleteMonitorUser(userId: string, actorSession: UserSession | null): void {
    if (!actorSession || actorSession.role !== 'super_admin') {
      throw new Error('Forbidden: Super Admin clearance required to delete monitor accounts.');
    }
    if (userId === actorSession.id) {
      throw new Error('Safety Guard: Cannot delete your own active Super Admin account.');
    }
    if (!this.users.has(userId)) {
      throw new Error(`Monitor account '${userId}' not found.`);
    }

    this.users.delete(userId);
    this.credentials.delete(userId);
    this.pendingSeedCredentials.delete(userId);
    this.notifyListeners();
  }

  public removeUserAccount(userId: string): void {
    this.users.delete(userId);
    this.credentials.delete(userId);
    this.pendingSeedCredentials.delete(userId);
    if (this.currentSession && this.currentSession.id === userId) {
      this.currentSession = null;
      this.notifyListeners();
    }
  }

  public revokeUsersForTenant(tenantId: TenantId): void {
    for (const [id, u] of this.users.entries()) {
      if (!u.allowedTenantIds.includes(tenantId)) continue;
      if (u.role === 'super_admin') {
        this.users.set(id, {
          ...u,
          allowedTenantIds: u.allowedTenantIds.filter((tid) => tid !== tenantId),
        });
        continue;
      }
      const remainingTenants = u.allowedTenantIds.filter((tid) => tid !== tenantId);
      if (remainingTenants.length === 0) {
        this.users.delete(id);
        this.credentials.delete(id);
        this.pendingSeedCredentials.delete(id);
      } else {
        this.users.set(id, { ...u, allowedTenantIds: remainingTenants });
      }
    }
  }

  public updateCurrentSessionProfile(updates: {
    fullName?: string;
    email?: string;
    phone?: string;
    avatarUrl?: string;
    department?: string;
    bio?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountName?: string;
    profileUpdatedAt?: string;
  }): void {
    if (!this.currentSession) return;

    const sanitizedUpdates = {
      fullName: updates.fullName !== undefined ? updates.fullName : this.currentSession.fullName,
      email: updates.email !== undefined ? updates.email : this.currentSession.email,
      phone: updates.phone !== undefined ? updates.phone : this.currentSession.phone,
      avatarUrl: updates.avatarUrl !== undefined ? updates.avatarUrl : this.currentSession.avatarUrl,
      department: updates.department !== undefined ? updates.department : this.currentSession.department,
      bio: updates.bio !== undefined ? updates.bio : this.currentSession.bio,
      bankName: updates.bankName !== undefined ? updates.bankName : this.currentSession.bankName,
      bankAccountNumber:
        updates.bankAccountNumber !== undefined
          ? updates.bankAccountNumber
          : this.currentSession.bankAccountNumber,
      bankAccountName:
        updates.bankAccountName !== undefined
          ? updates.bankAccountName
          : this.currentSession.bankAccountName,
      profileUpdatedAt: updates.profileUpdatedAt || this.currentSession.profileUpdatedAt,
    };

    const updatedSession: UserSession = {
      ...this.currentSession,
      ...sanitizedUpdates,
    };
    this.currentSession = updatedSession;

    const existingUser = this.users.get(updatedSession.id);
    if (existingUser) {
      this.users.set(updatedSession.id, {
        ...existingUser,
        ...sanitizedUpdates,
      });
    }

    this.notifyListeners();
  }

  public subscribe(listener: (session: UserSession | null) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Registers a user and hashes their credential using RFC 9106 Argon2id
   */
  public async registerUserWithCredential(user: AuthUser, rawPassword: string): Promise<void> {
    this.users.set(user.id, user);
    // Synchronously stage pending credential so immediate login calls before hashing finishes still succeed cleanly
    this.pendingSeedCredentials.set(user.id, {
      rawPass: rawPassword,
      isDev: user.isDevSeed,
    });
    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const saltHex = Array.from(saltBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const passwordHash = await hashPasswordWithArgon2id(rawPassword, saltHex);
    const cred: AuthCredential = {
      userId: user.id,
      passwordHash,
      salt: saltHex,
      algorithm: 'Argon2id',
      failedAttempts: 0,
      isTemporary: user.isTemporary ?? true,
      requiresPasswordChange: user.requiresPasswordChange ?? false,
      isDevSeed: user.isDevSeed ?? false,
    };
    this.credentials.set(user.id, cred);
    this.pendingSeedCredentials.delete(user.id);
  }

  /**
   * Generation Function 1: Super Admin -> School Admin Credentials
   * Generates official school admin credentials using School Admin ID as username and 12345 default password.
   */
  public async generateSchoolAdminCredentials(
    school: {
      id: string;
      code: string;
      name: string;
      contactEmail?: string;
      studentIdPrefix?: string;
    }
  ): Promise<{ user: AuthUser; info: GeneratedCredentialInfo }> {
    const cleanId = school.id.toLowerCase().replace(/[^a-z0-9]/g, '');
    const prefix = school.studentIdPrefix || deriveThreeLetterSchoolPrefix(school.name);
    const adminRoleId = formatSchoolAdminId(prefix, new Date().getFullYear(), 1);
    const email = school.contactEmail?.trim() || `admin@${cleanId}.edu`;
    const userId = `usr-admin-${cleanId}`;

    const user: AuthUser = {
      id: userId,
      username: adminRoleId,
      email,
      fullName: `School Administrator (${school.name})`,
      role: 'school_admin',
      allowedTenantIds: [school.id],
      staffId: adminRoleId,
      isActive: true,
      isTemporary: true,
      requiresPasswordChange: false,
    };

    await this.registerUserWithCredential(user, DEFAULT_INITIAL_PASSWORD);

    const info: GeneratedCredentialInfo = {
      identifier: adminRoleId,
      username: adminRoleId,
      email,
      defaultPasswordApplied: true,
      credentialPolicy: 'Initial login uses generated School Admin ID and standard default onboarding password.',
      role: 'school_admin',
      staffId: adminRoleId,
      schoolName: school.name,
      tenantId: school.id,
      createdAt: new Date().toISOString(),
    };

    return { user, info };
  }

  /**
   * Generation Function 2: School Admin -> Teacher Credentials
   * Generates faculty credentials with Staff-YEAR-001 as username and 12345 default password.
   */
  public async generateTeacherCredentials(
    tenantId: TenantId,
    _schoolCode: string,
    teacher: { id?: string; staffId: string; fullName: string; email?: string; assignedGrades?: string[] }
  ): Promise<{ user: AuthUser; info: GeneratedCredentialInfo }> {
    const cleanStaff = teacher.staffId.trim();
    const email = teacher.email?.trim() || `${cleanStaff.toLowerCase()}@${tenantId}.edu`;
    const userId = teacher.id || `usr-tch-${Date.now().toString(36)}`;

    const user: AuthUser = {
      id: userId,
      username: cleanStaff,
      email,
      fullName: teacher.fullName,
      role: 'teacher',
      allowedTenantIds: [tenantId],
      staffId: cleanStaff,
      assignedGrades: teacher.assignedGrades,
      isActive: true,
      isTemporary: true,
      requiresPasswordChange: false,
    };

    await this.registerUserWithCredential(user, DEFAULT_INITIAL_PASSWORD);

    const info: GeneratedCredentialInfo = {
      identifier: cleanStaff,
      username: cleanStaff,
      email,
      defaultPasswordApplied: true,
      credentialPolicy: 'Initial login uses generated Teacher ID and standard default onboarding password.',
      role: 'teacher',
      staffId: cleanStaff,
      tenantId,
      createdAt: new Date().toISOString(),
    };

    return { user, info };
  }

  /**
   * Generation Function 3: School Admin -> Student Credentials
   * Generates student intake credentials with SCH-YEAR-001 Student ID as username and 12345 default password.
   */
  public async generateStudentCredentials(
    tenantId: TenantId,
    _schoolCode: string,
    student: { id: string; admissionNumber: string; fullName: string; guardianEmail?: string }
  ): Promise<{ user: AuthUser; info: GeneratedCredentialInfo }> {
    const cleanAdm = student.admissionNumber.trim().toUpperCase();
    const cleanAdmSlug = cleanAdm.toLowerCase().replace(/[^a-z0-9]/g, '');
    const email = student.guardianEmail?.trim() || `${cleanAdmSlug}@${tenantId}.edu`;
    const userId = `usr-stu-${student.id}`;

    const user: AuthUser = {
      id: userId,
      username: cleanAdm,
      email,
      fullName: student.fullName,
      role: 'student',
      allowedTenantIds: [tenantId],
      studentId: student.id,
      admissionNumber: cleanAdm,
      isActive: true,
      isTemporary: true,
      requiresPasswordChange: false,
    };

    await this.registerUserWithCredential(user, DEFAULT_INITIAL_PASSWORD);

    const info: GeneratedCredentialInfo = {
      identifier: cleanAdm,
      username: cleanAdm,
      email,
      defaultPasswordApplied: true,
      credentialPolicy: 'Initial login uses generated Student ID and standard default onboarding password.',
      role: 'student',
      admissionNumber: cleanAdm,
      tenantId,
      createdAt: new Date().toISOString(),
    };

    return { user, info };
  }

  // ==========================================
  // Universal Identity & Account Activation API Helpers
  // ==========================================

  public async fetchIdentityActivation(tenantId?: string): Promise<IdentityActivationSettings[]> {
    if (typeof window === 'undefined') return [];
    try {
      const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
      const res = await fetch(`/api/identity/activation${qs}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.schools)) return data.schools;
        if (Array.isArray(data.settings)) return data.settings;
        if (data.settings && typeof data.settings === 'object') return [data.settings];
      }
    } catch {
      // Fallback handled by callers using universalIdentityEngine
    }
    return [];
  }

  public async updateIdentityActivation(
    tenantId: string,
    updates: { teacherRegistrationEnabled?: boolean; studentRegistrationEnabled?: boolean }
  ): Promise<{ success: boolean; settings?: IdentityActivationSettings; error?: string }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Server connection required.' };
    }
    try {
      const csrf = await this.getCsrfToken();
      const res = await fetch('/api/identity/activation', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        credentials: 'include',
        body: JSON.stringify({ tenantId, ...updates }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true, settings: data.settings };
      }
      return { success: false, error: data.error || 'Failed to update registration activation controls.' };
    } catch {
      return { success: false, error: 'Unable to connect to activation control service.' };
    }
  }

  public async fetchIdentityAccounts(tenantId?: string): Promise<ManagedIdentityAccount[]> {
    if (typeof window === 'undefined') return [];
    try {
      const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
      const res = await fetch(`/api/identity/accounts${qs}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.accounts) ? data.accounts : [];
      }
    } catch {
      // offline fallback
    }
    return [];
  }

  public async setIdentityAccountStatus(
    userId: string,
    isActive: boolean
  ): Promise<{ success: boolean; account?: ManagedIdentityAccount; error?: string }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Server connection required.' };
    }
    try {
      const csrf = await this.getCsrfToken();
      const res = await fetch(`/api/identity/accounts/${encodeURIComponent(userId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        credentials: 'include',
        body: JSON.stringify({ isActive }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true, account: data.account };
      }
      return { success: false, error: data.error || 'Failed to update account activation status.' };
    } catch {
      return { success: false, error: 'Unable to reach account activation service.' };
    }
  }

  public async resetUserPasswordByAdmin(
    userId: string,
    newPassword?: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Server connection required.' };
    }
    try {
      const csrf = await this.getCsrfToken();
      const res = await fetch(`/api/identity/accounts/${encodeURIComponent(userId)}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        credentials: 'include',
        body: JSON.stringify(newPassword ? { newPassword } : {}),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true, message: data.message };
      }
      return { success: false, error: data.error || 'Failed to reset user password.' };
    } catch {
      return { success: false, error: 'Unable to reach admin password reset service.' };
    }
  }

  public async provisionSuperAdminByServer(payload: {
    fullName: string;
    email: string;
    phone?: string;
    department?: string;
  }): Promise<{
    success: boolean;
    account?: ManagedIdentityAccount;
    credentials?: GeneratedCredentialInfo;
    error?: string;
  }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Server connection required.' };
    }
    try {
      const csrf = await this.getCsrfToken();
      const res = await fetch('/api/identity/super-admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const credentials: GeneratedCredentialInfo | undefined =
          data.credentials ||
          (data.account
            ? {
                role: 'super_admin',
                username: data.account.username,
                staffId: data.account.roleId || data.account.username,
                defaultPasswordApplied: Boolean(data.account.defaultPasswordApplied ?? true),
                credentialPolicy: 'Default initial password applied per security policy (12345)',
                schoolName: 'M2 Global Governance',
              }
            : undefined);
        return { success: true, account: data.account, credentials };
      }
      return { success: false, error: data.error || 'Failed to provision Super Admin account.' };
    } catch {
      return { success: false, error: 'Unable to reach Super Admin provisioning service.' };
    }
  }

  public async fetchUidRegistry(tenantId?: string): Promise<{
    success: boolean;
    settings?: IdentityActivationSettings;
    schoolAdminPrefix?: string;
    teacherIdPrefix?: string;
    studentIdPrefix?: string;
    oosIdPrefix?: string;
    nextSchoolAdminUid?: string;
    nextTeacherUid?: string;
    nextStudentUid?: string;
    nextOosUid?: string;
    schoolAdmins?: Array<{ id: string; username: string; roleId: string; fullName: string; email: string; isActive: boolean }>;
    error?: string;
  }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Server connection required.' };
    }
    try {
      const qs = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
      const res = await fetch(`/api/identity/uid-registry${qs}`, {
        method: 'GET',
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return {
          success: true,
          settings: data.settings,
          schoolAdminPrefix: data.schoolAdminPrefix,
          teacherIdPrefix: data.teacherIdPrefix,
          studentIdPrefix: data.studentIdPrefix,
          oosIdPrefix: data.oosIdPrefix,
          nextSchoolAdminUid: data.nextSchoolAdminUid,
          nextTeacherUid: data.nextTeacherUid,
          nextStudentUid: data.nextStudentUid,
          nextOosUid: data.nextOosUid,
          schoolAdmins: data.schoolAdmins,
        };
      }
      return { success: false, error: data.error || 'Failed to load UID registry.' };
    } catch {
      return { success: false, error: 'Unable to reach UID registry service.' };
    }
  }

  public async registerSchoolAdminUid(payload: {
    tenantId: string;
    schoolAdminPrefix?: string;
    startSerial?: number;
    registerAccount?: boolean;
    fullName?: string;
    email?: string;
    customUid?: string;
    password?: string;
  }): Promise<{
    success: boolean;
    settings?: IdentityActivationSettings;
    nextAdminUidPreview?: string;
    account?: {
      id: string;
      username: string;
      roleId: string;
      fullName: string;
      email: string;
      role: string;
      defaultPasswordApplied: boolean;
    };
    error?: string;
  }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Server connection required.' };
    }
    try {
      const csrf = await this.getCsrfToken();
      const res = await fetch('/api/identity/school-admin-uid', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return {
          success: true,
          settings: data.settings,
          nextAdminUidPreview: data.nextAdminUidPreview,
          account: data.account,
        };
      }
      return { success: false, error: data.error || 'Failed to register School Admin UID.' };
    } catch {
      return { success: false, error: 'Unable to reach School Admin UID registry service.' };
    }
  }

  public async saveSchoolStaffStudentUidConfig(payload: {
    tenantId: string;
    teacherIdPrefix?: string;
    studentIdPrefix?: string;
    oosIdPrefix?: string;
    teacherStartSerial?: number;
    studentStartSerial?: number;
    oosStartSerial?: number;
  }): Promise<{
    success: boolean;
    settings?: IdentityActivationSettings;
    nextTeacherUidPreview?: string;
    nextStudentUidPreview?: string;
    nextOosUidPreview?: string;
    error?: string;
  }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Server connection required.' };
    }
    try {
      const csrf = await this.getCsrfToken();
      const res = await fetch('/api/identity/school-uid-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return {
          success: true,
          settings: data.settings,
          nextTeacherUidPreview: data.nextTeacherUidPreview,
          nextStudentUidPreview: data.nextStudentUidPreview,
          nextOosUidPreview: data.nextOosUidPreview,
        };
      }
      return { success: false, error: data.error || 'Failed to save school UID settings.' };
    } catch {
      return { success: false, error: 'Unable to reach school UID configuration service.' };
    }
  }

  public async generateSchoolRoleAccount(payload: {
    tenantId: string;
    roleType: 'teacher' | 'student' | 'school_oos';
    fullName: string;
    email?: string;
    department?: string;
    customUid?: string;
    password?: string;
  }): Promise<{
    success: boolean;
    account?: {
      id: string;
      username: string;
      roleId: string;
      fullName: string;
      email: string;
      role: string;
      defaultPasswordApplied: boolean;
    };
    nextTeacherUidPreview?: string;
    nextStudentUidPreview?: string;
    nextOosUidPreview?: string;
    error?: string;
  }> {
    if (typeof window === 'undefined') {
      return { success: false, error: 'Server connection required.' };
    }
    try {
      const csrf = await this.getCsrfToken();
      const res = await fetch('/api/identity/school-admin/generate-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return {
          success: true,
          account: data.account,
          nextTeacherUidPreview: data.nextTeacherUidPreview,
          nextStudentUidPreview: data.nextStudentUidPreview,
          nextOosUidPreview: data.nextOosUidPreview,
        };
      }
      return { success: false, error: data.error || 'Failed to generate role account.' };
    } catch {
      return { success: false, error: 'Unable to reach role account generator service.' };
    }
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.currentSession);
      } catch (err) {
        console.error('[AuthenticationEngine] Listener error', err);
      }
    }
  }
}
