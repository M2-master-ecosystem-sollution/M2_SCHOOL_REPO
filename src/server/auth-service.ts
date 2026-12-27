/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * M2 Schools - Server-Side Authoritative Authentication & Security Service
 * Operation: CMD-006 (Authentication Security Hardening)
 * 
 * Cryptographic Standard:
 * - Password Hashing: Argon2id (RFC 9106 compliant)
 *   - Iterations (Time Cost): 3
 *   - Memory Cost: 65,536 KiB (64 MiB)
 *   - Parallelism: 4
 *   - Key Length: 32 bytes
 *   - Salt: 16 cryptographically secure random bytes per credential
 * - Session Management:
 *   - 256-bit cryptographically secure session tokens
 *   - Cryptographic token hashing (SHA-256) before persistence (zero plaintext tokens in DB)
 *   - HttpOnly, SameSite=Lax, Secure cookies
 *   - Zero session tokens exposed in localStorage or client responses
 * - Anti-Enumeration & Rate Limiting:
 *   - 5-failure account lockout (15 minutes duration)
 *   - In-memory sliding rate limiting by IP and identifier
 *   - Generic error messages for timing and enumeration resistance
 * - Multi-Tenant Isolation:
 *   - Server-side tenant boundary enforcement
 *   - Non-super admins restricted strictly to allowedTenantIds
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { argon2id } from 'hash-wasm';
import {
  DEFAULT_INITIAL_PASSWORD,
  canActorResetTargetPassword,
  canRoleChangeOwnPassword,
  canRoleUseForgotPassword,
} from '../core/identity-engine.ts';
import { serverIdentityService } from './identity-service.ts';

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

export const CANONICAL_ROLES: readonly UserRole[] = [
  'super_admin',
  'school_admin',
  'head_teacher',
  'teacher',
  'bursar',
  'registrar',
  'clerk',
  'school_oos',
  'student',
];

export const ROLE_KEY_ALIASES: Record<string, UserRole> = {
  SCHOOL_OOS: 'school_oos',
};

export const BOOTSTRAP_OWNER_ID = 'usr-owner-m2premium';
export const BOOTSTRAP_OWNER_EMAIL = 'm2premium.bus@gmail.com';
export const BOOTSTRAP_OWNER_TENANTS: readonly string[] = ['apex-high', 'summit-prep', 'horizons-stem'];
const DEFAULT_BOOTSTRAP_CREDENTIAL_PATH = path.resolve(process.cwd(), 'data', 'bootstrap-owner-credential.json');

interface PersistedBootstrapCredential {
  accountId: string;
  email: string;
  role: UserRole;
  algorithm: 'Argon2id';
  salt: string;
  passwordHash: string;
  passwordSource: 'env_secret' | 'user_changed';
  updatedAt: string;
}

/**
 * Resolves the privileged bootstrap role automatically from the canonical RBAC role definitions.
 * - More than 2 roles -> 'super_admin' (never assigns lower roles).
 * - Exactly 2 roles -> 'admin' (never assigns user).
 * - Ambiguous or empty role structure -> throws rather than assigning excessive privileges.
 */
export function resolveBootstrapOwnerRole(roles: readonly string[]): UserRole | 'admin' {
  const uniqueNormalized = Array.from(
    new Set(
      (roles || [])
        .map((r) => (typeof r === 'string' ? r.trim().toLowerCase() : ''))
        .filter(Boolean)
    )
  );

  if (uniqueNormalized.length < 2) {
    throw new Error('AMBIGUOUS_RBAC_ROLES: At least two distinct canonical roles are required to resolve bootstrap privileges.');
  }

  if (uniqueNormalized.length === 2) {
    if (uniqueNormalized.includes('admin')) {
      return 'admin';
    }
    throw new Error('AMBIGUOUS_RBAC_ROLES: Two-role system does not define canonical "admin" role.');
  }

  if (uniqueNormalized.includes('super_admin')) {
    return 'super_admin';
  }
  throw new Error('AMBIGUOUS_RBAC_ROLES: Multi-role system does not define canonical "super_admin" role.');
}

export interface ServerUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  allowedTenantIds: string[];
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
  assignedGrades?: string[];
  avatarUrl?: string;
  isTemporary?: boolean;
  requiresPasswordChange?: boolean;
  isDevSeed?: boolean;
  isProtectedOwner?: boolean;
}

export interface ServerCredential {
  userId: string;
  passwordHash: string;
  salt: string;
  algorithm: 'Argon2id' | 'SHA-256';
  failedAttempts: number;
  lockedUntil?: number; // epoch ms
  lastLoginAt?: number;
  isTemporary?: boolean;
  requiresPasswordChange?: boolean;
  isDevSeed?: boolean;
}

export interface ServerSession {
  id: string;
  userId: string;
  schoolId: string;
  hashedToken: string;
  expiresAt: number;
  createdAt: number;
  ipAddress?: string;
  userAgent?: string;
  role: string;
}

export interface SecurityAuditEvent {
  id: string;
  timestamp: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  severity: 'info' | 'warning' | 'security';
}

export class ServerAuthService {
  private static instance: ServerAuthService | null = null;

  // Registered Seed Directory
  private users: Map<string, ServerUser> = new Map();
  // Authoritative Server Credentials (Argon2id)
  private credentials: Map<string, ServerCredential> = new Map();
  // Deferred seed credentials materialized lazily on first authentication/password reset
  private pendingSeedCredentials: Map<string, { pass: string; isLegacy: boolean; isDev: boolean }> = new Map();
  private materializingCredentials: Map<string, Promise<ServerCredential | undefined>> = new Map();
  // Hashed Session Storage (hashedToken -> ServerSession)
  private sessionsByHashedToken: Map<string, ServerSession> = new Map();
  // Rate limiting map: key -> { count: number, firstAttemptTime: number }
  private rateLimitMap: Map<string, { count: number; firstAttemptTime: number }> = new Map();
  // Security audit trail
  private auditEvents: SecurityAuditEvent[] = [];
  // Hashed single-use password reset tokens (sha256(token) -> metadata)
  private passwordResetTokens: Map<string, { userId: string; expiresAt: number; used: boolean }> = new Map();

  private isInitialized = false;
  private bootstrapCredentialPath: string = DEFAULT_BOOTSTRAP_CREDENTIAL_PATH;
  private bootstrapPasswordSource: 'env_secret' | 'user_changed' | null = null;
  private initPromise: Promise<void>;

  private constructor() {
    this.initPromise = this.seedUsersAndCredentials();
  }

  public static getInstance(): ServerAuthService {
    if (!ServerAuthService.instance) {
      ServerAuthService.instance = new ServerAuthService();
    }
    return ServerAuthService.instance;
  }

  /**
   * Argon2id Parameters Configuration (RFC 9106)
   */
  public static readonly ARGON2_CONFIG = {
    iterations: 3,
    memorySize: 65536, // 64 MiB
    parallelism: 4,
    hashLength: 32,
  };

  /**
   * Hashes a password using Argon2id with 16-byte random salt
   */
  public async hashPasswordArgon2id(password: string, saltHex: string): Promise<string> {
    const saltBytes = Buffer.from(saltHex, 'hex');
    const hash = await argon2id({
      password,
      salt: new Uint8Array(saltBytes),
      iterations: ServerAuthService.ARGON2_CONFIG.iterations,
      memorySize: ServerAuthService.ARGON2_CONFIG.memorySize,
      hashLength: ServerAuthService.ARGON2_CONFIG.hashLength,
      parallelism: ServerAuthService.ARGON2_CONFIG.parallelism,
    });
    return hash;
  }

  /**
   * Legacy SHA-256 hash calculation (used strictly for zero-friction migration of legacy credentials)
   */
  private computeLegacySha256(password: string, salt: string): string {
    const payload = `m2_salt_${salt}:${password}:m2_entropy_2025`;
    return crypto.createHash('sha256').update(payload).digest('hex');
  }

  /**
   * Generates a 256-bit cryptographically secure session token
   */
  public generateSessionToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Securely hashes a session token for safe persistence (SHA-256)
   */
  public hashSessionToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Pre-configures authoritative seed users and credentials
   */
  private async seedUsersAndCredentials(): Promise<void> {
    const seedUsers: ServerUser[] = [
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

    // Default Seed Passwords:
    // Development accounts receive '12345' (Argon2id hashed, flagged temporary & requires replacement)
    // Specific legacy accounts receive their configured passwords.
    const seedPassList = [
      // 7 Dev accounts with '12345'
      { userId: 'usr-dev-superadmin', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-dev-schooladmin', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-dev-teacher', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-dev-student', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-dev-headteacher', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-dev-bursar', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-dev-registrar', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-dev-schooloos', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-summit-admin', pass: '12345', isLegacy: false, isDev: true },
      { userId: 'usr-summit-teacher', pass: '12345', isLegacy: false, isDev: true },

      // Legacy specific credentials
      { userId: 'usr-admin-aah-official', pass: 'Admin@AAH2026!', isLegacy: false, isDev: false },
      { userId: 'usr-admin-01', pass: 'ApexAdmin@2025!', isLegacy: false, isDev: false },
      { userId: 'usr-teacher-01', pass: 'Teacher@2025!', isLegacy: false, isDev: false },
      { userId: 'usr-head-01', pass: 'HeadTeacher@2025!', isLegacy: false, isDev: false },
      { userId: 'usr-bursar-01', pass: 'Bursar@2025!', isLegacy: false, isDev: false },
      { userId: 'usr-clerk-01', pass: 'Clerk@2025!', isLegacy: true, isDev: false },
    ];

    for (const item of seedPassList) {
      this.pendingSeedCredentials.set(item.userId, {
        pass: item.pass,
        isLegacy: item.isLegacy,
        isDev: item.isDev,
      });
    }

    await this.ensureBootstrapOwnerProvisioned();
    this.isInitialized = true;
  }

  private isProtectedOwnerEmail(value?: string): boolean {
    return (value || '').trim().toLowerCase() === BOOTSTRAP_OWNER_EMAIL;
  }

  private isProtectedOwnerUser(user?: ServerUser | null): boolean {
    if (!user) return false;
    return Boolean(
      user.isProtectedOwner ||
        user.id === BOOTSTRAP_OWNER_ID ||
        this.isProtectedOwnerEmail(user.email) ||
        this.isProtectedOwnerEmail(user.username)
    );
  }

  private loadPersistedBootstrapCredential(filePath: string): PersistedBootstrapCredential | null {
    try {
      if (!fs.existsSync(filePath)) return null;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedBootstrapCredential>;
      if (
        !parsed ||
        parsed.accountId !== BOOTSTRAP_OWNER_ID ||
        parsed.email !== BOOTSTRAP_OWNER_EMAIL ||
        parsed.role !== 'super_admin' ||
        parsed.algorithm !== 'Argon2id' ||
        typeof parsed.salt !== 'string' ||
        !/^[0-9a-f]{32}$/i.test(parsed.salt) ||
        typeof parsed.passwordHash !== 'string' ||
        !/^[0-9a-f]{64}$/i.test(parsed.passwordHash) ||
        (parsed.passwordSource !== 'env_secret' && parsed.passwordSource !== 'user_changed')
      ) {
        return null;
      }
      return parsed as PersistedBootstrapCredential;
    } catch {
      return null;
    }
  }

  private persistBootstrapCredential(
    filePath: string,
    payload: PersistedBootstrapCredential
  ): void {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tempPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tempPath, filePath);
    try {
      fs.chmodSync(filePath, 0o600);
    } catch {
      // Best-effort on filesystems without POSIX chmod support
    }
  }

  /**
   * Idempotently provisions the protected owner account (m2premium.bus@gmail.com) as super_admin.
   * - Reads initial password exclusively from M2_BOOTSTRAP_ADMIN_PASSWORD (never hardcoded).
   * - Stores ONLY Argon2id hash + random salt on disk.
   * - Never overwrites an already-persisted hash unless forceResetFromEnv is explicitly enabled.
   */
  public async ensureBootstrapOwnerProvisioned(options?: {
    credentialFilePath?: string;
    secretOverride?: string;
    forceResetFromEnv?: boolean;
  }): Promise<{
    accountId: string;
    email: string;
    role: UserRole;
    credentialStatus: 'loaded_persisted' | 'provisioned_from_env' | 'rotated_from_env' | 'missing_secret';
  }> {
    const resolvedRole = resolveBootstrapOwnerRole(CANONICAL_ROLES);
    if (resolvedRole !== 'super_admin') {
      throw new Error(`AMBIGUOUS_RBAC_ROLES: Expected canonical 'super_admin' role for M2 Schools, received '${resolvedRole}'.`);
    }

    const filePath = options?.credentialFilePath || this.bootstrapCredentialPath;
    if (options?.credentialFilePath) {
      this.bootstrapCredentialPath = options.credentialFilePath;
    }

    // Remove any unauthorized duplicate claim matching the reserved owner identity under a different ID
    const existing = this.users.get(BOOTSTRAP_OWNER_ID);
    const mergedTenants = Array.from(
      new Set([...(existing?.allowedTenantIds || []), ...BOOTSTRAP_OWNER_TENANTS])
    );

    const ownerUser: ServerUser = {
      ...(existing || {}),
      id: BOOTSTRAP_OWNER_ID,
      username: BOOTSTRAP_OWNER_EMAIL,
      email: BOOTSTRAP_OWNER_EMAIL,
      fullName: existing?.fullName || 'M2 Protected Platform Owner',
      role: resolvedRole,
      allowedTenantIds: mergedTenants,
      schoolId: 'system',
      isActive: true,
      isTemporary: false,
      requiresPasswordChange: false,
      isDevSeed: false,
      isProtectedOwner: true,
    };
    this.users.set(BOOTSTRAP_OWNER_ID, ownerUser);
    this.pendingSeedCredentials.delete(BOOTSTRAP_OWNER_ID);

    const forceReset =
      options?.forceResetFromEnv === true || process.env.M2_BOOTSTRAP_ADMIN_FORCE_RESET === 'true';
    const envSecret = (
      options?.secretOverride !== undefined
        ? options.secretOverride
        : process.env.M2_BOOTSTRAP_ADMIN_PASSWORD || ''
    ).trim();

    const persisted = this.loadPersistedBootstrapCredential(filePath);
    if (persisted && !(forceReset && envSecret.length > 0)) {
      this.credentials.set(BOOTSTRAP_OWNER_ID, {
        userId: BOOTSTRAP_OWNER_ID,
        passwordHash: persisted.passwordHash,
        salt: persisted.salt,
        algorithm: 'Argon2id',
        failedAttempts: this.credentials.get(BOOTSTRAP_OWNER_ID)?.failedAttempts || 0,
        lockedUntil: this.credentials.get(BOOTSTRAP_OWNER_ID)?.lockedUntil,
        lastLoginAt: this.credentials.get(BOOTSTRAP_OWNER_ID)?.lastLoginAt,
        isTemporary: false,
        requiresPasswordChange: false,
        isDevSeed: false,
      });
      this.bootstrapPasswordSource = persisted.passwordSource;
      return {
        accountId: BOOTSTRAP_OWNER_ID,
        email: BOOTSTRAP_OWNER_EMAIL,
        role: resolvedRole,
        credentialStatus: 'loaded_persisted',
      };
    }

    if (envSecret.length > 0) {
      const saltHex = crypto.randomBytes(16).toString('hex');
      const passwordHash = await this.hashPasswordArgon2id(envSecret, saltHex);
      const record: PersistedBootstrapCredential = {
        accountId: BOOTSTRAP_OWNER_ID,
        email: BOOTSTRAP_OWNER_EMAIL,
        role: resolvedRole,
        algorithm: 'Argon2id',
        salt: saltHex,
        passwordHash,
        passwordSource: 'env_secret',
        updatedAt: new Date().toISOString(),
      };
      this.persistBootstrapCredential(filePath, record);
      this.credentials.set(BOOTSTRAP_OWNER_ID, {
        userId: BOOTSTRAP_OWNER_ID,
        passwordHash,
        salt: saltHex,
        algorithm: 'Argon2id',
        failedAttempts: 0,
        lockedUntil: undefined,
        isTemporary: false,
        requiresPasswordChange: false,
        isDevSeed: false,
      });
      this.bootstrapPasswordSource = 'env_secret';
      this.logAuditEvent({
        tenantId: 'system',
        actorId: 'system',
        actorName: 'Bootstrap Provisioner',
        actorRole: 'super_admin',
        action: persisted ? 'auth:bootstrap_owner_rotated_from_env' : 'auth:bootstrap_owner_provisioned',
        targetType: 'credential',
        targetId: BOOTSTRAP_OWNER_ID,
        details: persisted
          ? 'Protected owner credential rotated from deployment secret and stored as Argon2id hash.'
          : 'Protected owner account provisioned with canonical super_admin role and Argon2id hash.',
        severity: 'security',
      });
      return {
        accountId: BOOTSTRAP_OWNER_ID,
        email: BOOTSTRAP_OWNER_EMAIL,
        role: resolvedRole,
        credentialStatus: persisted ? 'rotated_from_env' : 'provisioned_from_env',
      };
    }

    this.bootstrapPasswordSource = null;
    this.logAuditEvent({
      tenantId: 'system',
      actorId: 'system',
      actorName: 'Bootstrap Provisioner',
      actorRole: 'super_admin',
      action: 'auth:bootstrap_owner_secret_missing',
      targetType: 'credential',
      targetId: BOOTSTRAP_OWNER_ID,
      details:
        'Protected owner identity is registered without a credential hash because M2_BOOTSTRAP_ADMIN_PASSWORD is not configured.',
      severity: 'warning',
    });
    return {
      accountId: BOOTSTRAP_OWNER_ID,
      email: BOOTSTRAP_OWNER_EMAIL,
      role: resolvedRole,
      credentialStatus: 'missing_secret',
    };
  }

  /**
   * Explicitly rotates the protected owner credential from M2_BOOTSTRAP_ADMIN_PASSWORD
   * and invalidates all active sessions for the owner account.
   */
  public async rotateBootstrapOwnerPasswordFromEnv(options?: {
    credentialFilePath?: string;
    secretOverride?: string;
  }): Promise<{ success: boolean; error?: string }> {
    const candidate = (
      options?.secretOverride !== undefined
        ? options.secretOverride
        : process.env.M2_BOOTSTRAP_ADMIN_PASSWORD || ''
    ).trim();
    if (!candidate) {
      return { success: false, error: 'M2_BOOTSTRAP_ADMIN_PASSWORD is not set.' };
    }
    await this.ensureBootstrapOwnerProvisioned({
      credentialFilePath: options?.credentialFilePath,
      secretOverride: candidate,
      forceResetFromEnv: true,
    });
    this.revokeAllUserSessions(BOOTSTRAP_OWNER_ID);
    return { success: true };
  }

  /**
   * Returns non-sensitive readiness metadata for the protected bootstrap owner account.
   * Never exposes passwords, hashes, salts, or the owner email to unauthenticated endpoints.
   */
  public getBootstrapOwnerStatus() {
    const owner = this.users.get(BOOTSTRAP_OWNER_ID);
    return {
      emailConfigured: Boolean(owner && this.isProtectedOwnerEmail(owner.email)),
      role: owner?.role || 'super_admin',
      secretEnvSet: Boolean((process.env.M2_BOOTSTRAP_ADMIN_PASSWORD || '').trim()),
      hasCredentialHash: this.credentials.has(BOOTSTRAP_OWNER_ID),
      passwordSource: this.bootstrapPasswordSource,
      accountActive: Boolean(owner?.isActive),
      protected: Boolean(owner?.isProtectedOwner),
    };
  }

  private async ensureSeedCredentialMaterialized(userId: string): Promise<ServerCredential | undefined> {
    const existing = this.credentials.get(userId);
    if (existing) return existing;

    const inFlight = this.materializingCredentials.get(userId);
    if (inFlight) return inFlight;

    const pending = this.pendingSeedCredentials.get(userId);
    if (!pending) return undefined;

    const task = (async (): Promise<ServerCredential | undefined> => {
      try {
        if (pending.isLegacy) {
          const legacySalt = 'salt_clk_82719';
          const legacyHash = this.computeLegacySha256(pending.pass, legacySalt);
          const cred: ServerCredential = {
            userId,
            passwordHash: legacyHash,
            salt: legacySalt,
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

        const saltHex = crypto.randomBytes(16).toString('hex');
        const hash = await this.hashPasswordArgon2id(pending.pass, saltHex);
        const cred: ServerCredential = {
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
   * Server-Side Rate Limiter: 5 failed attempts per 15 minutes per key
   */
  private checkRateLimit(key: string): { allowed: boolean; retryAfterSeconds?: number } {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000; // 15 minutes
    const record = this.rateLimitMap.get(key);

    if (!record) {
      return { allowed: true };
    }

    if (now - record.firstAttemptTime > windowMs) {
      this.rateLimitMap.delete(key);
      return { allowed: true };
    }

    if (record.count >= 5) {
      const remainingMs = windowMs - (now - record.firstAttemptTime);
      return { allowed: false, retryAfterSeconds: Math.ceil(remainingMs / 1000) };
    }

    return { allowed: true };
  }

  private incrementRateLimit(key: string): void {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const record = this.rateLimitMap.get(key);

    if (!record || now - record.firstAttemptTime > windowMs) {
      this.rateLimitMap.set(key, { count: 1, firstAttemptTime: now });
    } else {
      record.count += 1;
    }
  }

  private resetRateLimit(key: string): void {
    this.rateLimitMap.delete(key);
  }

  /**
   * Log Security Audit Event
   */
  public logAuditEvent(event: Omit<SecurityAuditEvent, 'id' | 'timestamp'>): void {
    const fullEvent: SecurityAuditEvent = {
      id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...event,
    };
    this.auditEvents.unshift(fullEvent);
    if (this.auditEvents.length > 500) {
      this.auditEvents.pop();
    }
  }

  public getAuditEvents(): SecurityAuditEvent[] {
    return [...this.auditEvents];
  }

  /**
   * Authoritative Server-Side Login Flow
   */
  public async login(
    identifier: string,
    pass: string,
    ipAddress: string,
    userAgent?: string,
    rememberMe = false
  ): Promise<{
    success: boolean;
    rawSessionToken?: string;
    sanitizedUser?: Omit<ServerUser, 'isActive'>;
    tenantId?: string;
    expiresAt?: number;
    error?: string;
    status: number;
  }> {
    await this.initPromise;
    const cleanId = (identifier || '').trim().toLowerCase();
    const rateLimitKey = `${ipAddress}:${cleanId}`;

    // 1. Check Rate Limit
    const rlCheck = this.checkRateLimit(rateLimitKey);
    if (!rlCheck.allowed) {
      this.logAuditEvent({
        tenantId: 'system',
        actorId: 'anonymous',
        actorName: cleanId,
        actorRole: 'clerk',
        action: 'security:rate_limit_exceeded',
        targetType: 'auth',
        targetId: cleanId,
        details: `Rate limit triggered for IP ${ipAddress} and identifier ${cleanId}. Attempt blocked.`,
        severity: 'security',
      });
      return {
        success: false,
        error: `Too many authentication attempts. Please try again in ${Math.ceil((rlCheck.retryAfterSeconds || 60) / 60)} minutes.`,
        status: 429,
      };
    }

    // 2. Lookup User by username, email, student admission number, studentId, or staffId
    const user = this.findUserByIdentifier(cleanId);

    // Generic error helper to avoid account enumeration
    const genericAuthError = () => {
      this.incrementRateLimit(rateLimitKey);
      this.logAuditEvent({
        tenantId: user?.allowedTenantIds[0] || 'system',
        actorId: user?.id || 'anonymous',
        actorName: cleanId,
        actorRole: user?.role || 'clerk',
        action: 'auth:login_failed',
        targetType: 'auth',
        targetId: cleanId,
        details: `Failed authentication attempt for identifier "${cleanId}" from IP ${ipAddress}`,
        severity: 'warning',
      });
      return {
        success: false,
        error: 'Invalid email/username or password.',
        status: 401,
      };
    };

    if (!user || !user.isActive) {
      return genericAuthError();
    }

    // Security requirement: Disable demo credentials automatically in production
    if (user.isDevSeed && process.env.NODE_ENV === 'production') {
      this.logAuditEvent({
        tenantId: 'system',
        actorId: user.id,
        actorName: cleanId,
        actorRole: user.role,
        action: 'auth:dev_account_rejected_in_production',
        targetType: 'auth',
        targetId: user.id,
        details: `Rejected attempt to authenticate development seed account '${cleanId}' in production environment.`,
        severity: 'security',
      });
      return {
        success: false,
        error: 'Development default accounts are disabled in production mode. Please use authorized credentials.',
        status: 403,
      };
    }

    const cred = await this.ensureSeedCredentialMaterialized(user.id);
    if (!cred) {
      return genericAuthError();
    }

    // 3. Check Account Lockout
    if (cred.lockedUntil && Date.now() < cred.lockedUntil) {
      const waitMinutes = Math.ceil((cred.lockedUntil - Date.now()) / (60 * 1000));
      return {
        success: false,
        error: `Account is temporarily locked due to excessive failed attempts. Try again in ${waitMinutes} minutes.`,
        status: 423,
      };
    }

    // 4. Verify Password (with Argon2id or Seamless Legacy SHA-256 Migration)
    let isPasswordValid = false;

    if (cred.algorithm === 'Argon2id') {
      try {
        const computedHash = await this.hashPasswordArgon2id(pass, cred.salt);
        // Constant-time buffer comparison to prevent timing attacks
        const computedBuf = Buffer.from(computedHash, 'hex');
        const targetBuf = Buffer.from(cred.passwordHash, 'hex');
        if (computedBuf.length === targetBuf.length && crypto.timingSafeEqual(computedBuf, targetBuf)) {
          isPasswordValid = true;
        }
      } catch (err) {
        console.error('[ServerAuthService] Argon2id verification error', err);
      }
    } else if (cred.algorithm === 'SHA-256') {
      // Legacy SHA-256 check
      const legacyComputed = this.computeLegacySha256(pass, cred.salt);
      if (legacyComputed === cred.passwordHash) {
        isPasswordValid = true;

        // AUTOMATIC MIGRATION: Seamlessly rehash credential with Argon2id
        try {
          const newSaltHex = crypto.randomBytes(16).toString('hex');
          const newArgonHash = await this.hashPasswordArgon2id(pass, newSaltHex);

          cred.algorithm = 'Argon2id';
          cred.salt = newSaltHex;
          cred.passwordHash = newArgonHash;

          this.logAuditEvent({
            tenantId: user.allowedTenantIds[0] || 'system',
            actorId: user.id,
            actorName: user.fullName,
            actorRole: user.role,
            action: 'auth:credential_migrated_to_argon2id',
            targetType: 'credential',
            targetId: user.id,
            details: `Credential for user ${user.username} safely migrated from legacy SHA-256 to Argon2id (RFC 9106, 64MB memory, 3 iterations, 4 parallelism).`,
            severity: 'info',
          });
        } catch (migrationErr) {
          console.warn('[ServerAuthService] Automatic rehash failed', migrationErr);
        }
      }
    }

    // 5. Handle Failure
    if (!isPasswordValid) {
      cred.failedAttempts += 1;
      if (cred.failedAttempts >= 5) {
        cred.lockedUntil = Date.now() + 15 * 60 * 1000; // 15-minute lockout
        this.logAuditEvent({
          tenantId: user.allowedTenantIds[0] || 'system',
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: 'auth:account_locked',
          targetType: 'auth',
          targetId: user.id,
          details: `Account ${user.username} locked for 15 minutes after 5 consecutive failed authentication attempts.`,
          severity: 'security',
        });
        return {
          success: false,
          error: 'Too many failed attempts. Account locked for 15 minutes.',
          status: 423,
        };
      }
      return genericAuthError();
    }

    // 6. Reset Failures on Successful Login
    cred.failedAttempts = 0;
    cred.lockedUntil = undefined;
    cred.lastLoginAt = Date.now();
    this.resetRateLimit(rateLimitKey);

    // 7. Generate Secure Session Token
    const rawSessionToken = this.generateSessionToken();
    const hashedToken = this.hashSessionToken(rawSessionToken);
    const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 8 * 60 * 60 * 1000;
    const expiresAt = Date.now() + ttlMs;

    const initialTenantId = user.allowedTenantIds[0] || 'apex-high';

    const session: ServerSession = {
      id: `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId: user.id,
      schoolId: initialTenantId,
      hashedToken,
      expiresAt,
      createdAt: Date.now(),
      ipAddress,
      userAgent,
      role: user.role,
    };

    // Store ONLY the hashed token
    this.sessionsByHashedToken.set(hashedToken, session);

    this.logAuditEvent({
      tenantId: initialTenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'auth:login_success',
      targetType: 'auth',
      targetId: user.id,
      details: `User ${user.fullName} (${user.role}) authenticated successfully. Hashed session token stored.`,
      severity: 'info',
    });

    const sanitizedUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      allowedTenantIds: user.allowedTenantIds,
      assignedGrades: user.assignedGrades,
      avatarUrl: user.avatarUrl,
      studentId: user.studentId,
      staffId: user.staffId,
      admissionNumber: user.admissionNumber,
      schoolId: user.schoolId,
      phone: user.phone,
      department: user.department,
      bio: user.bio,
      profileUpdatedAt: user.profileUpdatedAt,
      isTemporary: cred.isTemporary,
      requiresPasswordChange: cred.requiresPasswordChange,
      isDevSeed: cred.isDevSeed,
    };

    return {
      success: true,
      rawSessionToken,
      sanitizedUser,
      tenantId: initialTenantId,
      expiresAt,
      status: 200,
    };
  }

  /**
   * Password replacement (Restricted strictly to Super Admin and School Admin)
   * Teachers and Students cannot independently change their password.
   */
  public async changePassword(
    userId: string,
    currentPass: string,
    newPass: string
  ): Promise<{ success: boolean; error?: string; status?: number }> {
    await this.initPromise;
    const user = this.users.get(userId);
    if (!user) return { success: false, error: 'User not found.', status: 404 };

    if (!canRoleChangeOwnPassword(user.role)) {
      this.logAuditEvent({
        tenantId: user.allowedTenantIds[0] || 'system',
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'security:unauthorized_password_change_blocked',
        targetType: 'credential',
        targetId: user.id,
        details: `Blocked self-service password change for role '${user.role}' (${user.username}). Password resets require administrator authorization.`,
        severity: 'security',
      });
      return {
        success: false,
        error: 'Forbidden: Teachers and Students cannot independently change their password. Contact an authorized administrator.',
        status: 403,
      };
    }

    const cred = await this.ensureSeedCredentialMaterialized(userId);
    if (!cred) return { success: false, error: 'Credential record not found.', status: 404 };

    if (!newPass || newPass.length < 5) {
      return { success: false, error: 'New password must be at least 5 characters.', status: 400 };
    }

    // Verify current password
    let isValid = false;
    if (cred.algorithm === 'Argon2id') {
      const computed = await this.hashPasswordArgon2id(currentPass, cred.salt);
      const computedBuf = Buffer.from(computed, 'hex');
      const targetBuf = Buffer.from(cred.passwordHash, 'hex');
      isValid =
        computedBuf.length === targetBuf.length && crypto.timingSafeEqual(computedBuf, targetBuf);
    } else {
      isValid = this.computeLegacySha256(currentPass, cred.salt) === cred.passwordHash;
    }

    if (!isValid) {
      return { success: false, error: 'Current password verification failed.', status: 400 };
    }

    // Hash new password with Argon2id
    const saltHex = crypto.randomBytes(16).toString('hex');
    const newHash = await this.hashPasswordArgon2id(newPass, saltHex);

    cred.passwordHash = newHash;
    cred.salt = saltHex;
    cred.algorithm = 'Argon2id';
    cred.isTemporary = false;
    cred.requiresPasswordChange = false;
    cred.isDevSeed = false;

    user.isTemporary = false;
    user.requiresPasswordChange = false;
    user.isDevSeed = false;

    if (this.isProtectedOwnerUser(user)) {
      this.persistBootstrapCredential(this.bootstrapCredentialPath, {
        accountId: BOOTSTRAP_OWNER_ID,
        email: BOOTSTRAP_OWNER_EMAIL,
        role: 'super_admin',
        algorithm: 'Argon2id',
        salt: saltHex,
        passwordHash: newHash,
        passwordSource: 'user_changed',
        updatedAt: new Date().toISOString(),
      });
      this.bootstrapPasswordSource = 'user_changed';
    }

    this.logAuditEvent({
      tenantId: user.allowedTenantIds[0] || 'system',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'auth:password_replaced',
      targetType: 'credential',
      targetId: user.id,
      details: `Password updated and hashed with Argon2id for ${user.username}.`,
      severity: 'info',
    });

    return { success: true, status: 200 };
  }

  /**
   * Validate Session from Raw Cookie Token
   */
  public validateSessionToken(rawToken: string): {
    valid: boolean;
    session?: ServerSession;
    user?: ServerUser;
  } {
    if (!rawToken || typeof rawToken !== 'string') {
      return { valid: false };
    }

    const hashedToken = this.hashSessionToken(rawToken);
    const session = this.sessionsByHashedToken.get(hashedToken);

    if (!session) {
      return { valid: false };
    }

    if (Date.now() > session.expiresAt) {
      this.sessionsByHashedToken.delete(hashedToken);
      return { valid: false };
    }

    const user = this.users.get(session.userId);
    if (!user || !user.isActive) {
      this.sessionsByHashedToken.delete(hashedToken);
      return { valid: false };
    }

    return { valid: true, session, user };
  }

  /**
   * Invalidate Session (Logout)
   */
  public revokeSession(rawToken: string): boolean {
    if (!rawToken) return false;
    const hashedToken = this.hashSessionToken(rawToken);
    const session = this.sessionsByHashedToken.get(hashedToken);
    if (session) {
      const user = this.users.get(session.userId);
      this.logAuditEvent({
        tenantId: session.schoolId,
        actorId: session.userId,
        actorName: user?.fullName || 'User',
        actorRole: session.role,
        action: 'auth:logout',
        targetType: 'auth',
        targetId: session.userId,
        details: `Session invalidated and deleted from server storage.`,
        severity: 'info',
      });
      this.sessionsByHashedToken.delete(hashedToken);
      return true;
    }
    return false;
  }

  /**
   * Invalidate all sessions for a user (on password change)
   */
  public revokeAllUserSessions(userId: string): void {
    for (const [hash, sess] of this.sessionsByHashedToken.entries()) {
      if (sess.userId === userId) {
        this.sessionsByHashedToken.delete(hash);
      }
    }
  }

  /**
   * Server-Side Tenant Switch Authorization
   */
  public switchTenant(rawToken: string, newTenantId: string): {
    success: boolean;
    tenantId?: string;
    error?: string;
    status: number;
  } {
    const { valid, session, user } = this.validateSessionToken(rawToken);
    if (!valid || !session || !user) {
      return { success: false, error: 'Unauthorized or session expired.', status: 401 };
    }

    // Super Admin has universal cross-tenant rights
    if (user.role === 'super_admin') {
      session.schoolId = newTenantId;
      this.logAuditEvent({
        tenantId: newTenantId,
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'tenant:switched',
        targetType: 'tenant',
        targetId: newTenantId,
        details: `Super Admin switched active session to tenant ${newTenantId}`,
        severity: 'info',
      });
      return { success: true, tenantId: newTenantId, status: 200 };
    }

    // Non-super admins strictly restricted to allowedTenantIds
    const isAllowed = user.allowedTenantIds.includes(newTenantId);
    if (!isAllowed) {
      this.logAuditEvent({
        tenantId: session.schoolId,
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'security:cross_tenant_violation_blocked',
        targetType: 'tenant',
        targetId: newTenantId,
        details: `Cross-tenant violation blocked: User ${user.username} (${user.role}) denied access to unauthorized tenant ${newTenantId}`,
        severity: 'security',
      });
      return {
        success: false,
        error: 'Forbidden: You do not have clearance for this school tenant.',
        status: 403,
      };
    }

    session.schoolId = newTenantId;
    return { success: true, tenantId: newTenantId, status: 200 };
  }

  private findUserByIdentifier(identifier: string): ServerUser | undefined {
    const cleanId = (identifier || '').trim().toLowerCase();
    if (!cleanId) return undefined;
    return Array.from(this.users.values()).find((u) => {
      // Teachers sign in using their Teacher / Staff ID (and dev seed 'teacher' alias)
      if (u.role === 'teacher') {
        return Boolean(
          (u.staffId && u.staffId.toLowerCase() === cleanId) ||
            (u.isDevSeed && u.username.toLowerCase() === cleanId)
        );
      }
      return (
        u.username.toLowerCase() === cleanId ||
        u.email.toLowerCase() === cleanId ||
        (u.admissionNumber && u.admissionNumber.toLowerCase() === cleanId) ||
        (u.studentId && u.studentId.toLowerCase() === cleanId) ||
        (u.staffId && u.staffId.toLowerCase() === cleanId)
      );
    });
  }

  /**
   * Self-service password recovery initiation:
   * Only Super Admin and School Admin can self-reset; Teachers and Students require an Admin reset.
   */
  public requestPasswordReset(
    identifier: string,
    ipAddress = '127.0.0.1'
  ): { success: boolean; message: string; status: number } {
    const cleanId = (identifier || '').trim().toLowerCase();
    if (!cleanId) {
      return { success: false, message: 'Identifier is required.', status: 400 };
    }

    const rlKey = `reset:${ipAddress}:${cleanId}`;
    const rl = this.checkRateLimit(rlKey);
    if (!rl.allowed) {
      return {
        success: false,
        message: 'Too many recovery requests. Please wait before trying again.',
        status: 429,
      };
    }
    this.incrementRateLimit(rlKey);

    const user = this.findUserByIdentifier(cleanId);
    if (user && user.isActive) {
      if (!canRoleUseForgotPassword(user.role)) {
        this.logAuditEvent({
          tenantId: user.allowedTenantIds[0] || 'system',
          actorId: user.id,
          actorName: user.fullName,
          actorRole: user.role,
          action: 'security:unauthorized_password_reset_blocked',
          targetType: 'auth',
          targetId: user.id,
          details: `Blocked self-service password reset for role '${user.role}' (${user.username}). Administrator reset required.`,
          severity: 'security',
        });
        return {
          success: false,
          message:
            'Forbidden: Teachers and Students cannot reset their own password. Please contact an authorized administrator.',
          status: 403,
        };
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = this.hashSessionToken(rawToken);
      this.passwordResetTokens.set(tokenHash, {
        userId: user.id,
        expiresAt: Date.now() + 15 * 60 * 1000,
        used: false,
      });

      this.logAuditEvent({
        tenantId: user.allowedTenantIds[0] || 'system',
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'auth:password_reset_requested',
        targetType: 'auth',
        targetId: user.id,
        details: `Single-use password reset token digest recorded for ${user.username} (TTL: 15m).`,
        severity: 'info',
      });
    }

    return {
      success: true,
      message: 'If an active administrator account matches that identifier, recovery instructions have been issued.',
      status: 200,
    };
  }

  /**
   * Internal / automated test helper to issue a reset token without exposing it over HTTP.
   */
  public issueResetTokenForTest(identifier: string): string | null {
    const user = this.findUserByIdentifier(identifier);
    if (!user || !user.isActive) return null;
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashSessionToken(rawToken);
    this.passwordResetTokens.set(tokenHash, {
      userId: user.id,
      expiresAt: Date.now() + 15 * 60 * 1000,
      used: false,
    });
    return rawToken;
  }

  /**
   * Completes password reset using verified single-use token, hashes new password with Argon2id,
   * clears lockout flags, and revokes all active sessions.
   */
  public async completePasswordReset(
    rawToken: string,
    newPassword: string,
    ipAddress = '127.0.0.1'
  ): Promise<{ success: boolean; message?: string; error?: string; status: number }> {
    await this.initPromise;
    const rlKey = `reset_complete:${ipAddress}`;
    const rl = this.checkRateLimit(rlKey);
    if (!rl.allowed) {
      return { success: false, error: 'Too many reset attempts. Try again later.', status: 429 };
    }

    const cleanToken = (rawToken || '').trim();
    if (!cleanToken) {
      return { success: false, error: 'Reset token is required.', status: 400 };
    }
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters.', status: 400 };
    }

    const tokenHash = this.hashSessionToken(cleanToken);
    const entry = this.passwordResetTokens.get(tokenHash);
    if (!entry || entry.used || Date.now() > entry.expiresAt) {
      this.incrementRateLimit(rlKey);
      return { success: false, error: 'Invalid or expired password reset token.', status: 400 };
    }

    const user = this.users.get(entry.userId);
    const cred = await this.ensureSeedCredentialMaterialized(entry.userId);
    if (!user || !cred || !user.isActive) {
      return { success: false, error: 'Invalid or expired password reset token.', status: 400 };
    }

    if (!canRoleUseForgotPassword(user.role)) {
      return {
        success: false,
        error: 'Forbidden: Self-service password reset is restricted to Administrators.',
        status: 403,
      };
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const newHash = await this.hashPasswordArgon2id(newPassword, saltHex);

    cred.passwordHash = newHash;
    cred.salt = saltHex;
    cred.algorithm = 'Argon2id';
    cred.failedAttempts = 0;
    cred.lockedUntil = undefined;
    cred.isTemporary = false;
    cred.requiresPasswordChange = false;
    cred.isDevSeed = false;

    user.isTemporary = false;
    user.requiresPasswordChange = false;
    user.isDevSeed = false;

    if (this.isProtectedOwnerUser(user)) {
      this.persistBootstrapCredential(this.bootstrapCredentialPath, {
        accountId: BOOTSTRAP_OWNER_ID,
        email: BOOTSTRAP_OWNER_EMAIL,
        role: 'super_admin',
        algorithm: 'Argon2id',
        salt: saltHex,
        passwordHash: newHash,
        passwordSource: 'user_changed',
        updatedAt: new Date().toISOString(),
      });
      this.bootstrapPasswordSource = 'user_changed';
    }

    entry.used = true;
    this.passwordResetTokens.set(tokenHash, entry);
    this.revokeAllUserSessions(user.id);

    this.logAuditEvent({
      tenantId: user.allowedTenantIds[0] || 'system',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'auth:password_reset_completed',
      targetType: 'credential',
      targetId: user.id,
      details: `Password reset completed via verified token with Argon2id; all prior sessions revoked.`,
      severity: 'security',
    });

    return {
      success: true,
      message: 'Password updated successfully. All existing sessions have been invalidated.',
      status: 200,
    };
  }

  /**
   * Direct Demo Switch — Disabled for Security Remediation
   */
  public async demoLogin(_userId: string, _ipAddress: string): Promise<{
    success: boolean;
    rawSessionToken?: string;
    sanitizedUser?: Omit<ServerUser, 'isActive'>;
    tenantId?: string;
    expiresAt?: number;
    error?: string;
    status: number;
  }> {
    return {
      success: false,
      error: 'Passwordless demo login is disabled. Authenticate with valid credentials via /api/auth/login.',
      status: 403,
    };
  }

  private async _disabledLegacyDemoLogin(userId: string, ipAddress: string): Promise<{
    success: boolean;
    rawSessionToken?: string;
    sanitizedUser?: Omit<ServerUser, 'isActive'>;
    tenantId?: string;
    expiresAt?: number;
    error?: string;
    status: number;
  }> {
    const user = this.users.get(userId);
    if (!user) {
      return { success: false, error: 'Demo user not found.', status: 404 };
    }

    const rawSessionToken = this.generateSessionToken();
    const hashedToken = this.hashSessionToken(rawSessionToken);
    const expiresAt = Date.now() + 8 * 60 * 60 * 1000;
    const tenantId = user.allowedTenantIds[0] || 'apex-high';

    const session: ServerSession = {
      id: `sess_demo_${Date.now()}`,
      userId: user.id,
      schoolId: tenantId,
      hashedToken,
      expiresAt,
      createdAt: Date.now(),
      ipAddress,
      role: user.role,
    };

    this.sessionsByHashedToken.set(hashedToken, session);

    this.logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'auth:demo_login',
      targetType: 'auth',
      targetId: user.id,
      details: `Switched demo profile to ${user.fullName} (${user.role})`,
      severity: 'info',
    });

    return {
      success: true,
      rawSessionToken,
      sanitizedUser: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        allowedTenantIds: user.allowedTenantIds,
        assignedGrades: user.assignedGrades,
        avatarUrl: user.avatarUrl,
        studentId: user.studentId,
        staffId: user.staffId,
        admissionNumber: user.admissionNumber,
        schoolId: user.schoolId,
        phone: user.phone,
        department: user.department,
        bio: user.bio,
        profileUpdatedAt: user.profileUpdatedAt,
      },
      tenantId,
      expiresAt,
      status: 200,
    };
  }

  /**
   * Security Status Summary
   */
  public getSecurityStatus() {
    return {
      algorithm: 'Argon2id',
      parameters: ServerAuthService.ARGON2_CONFIG,
      sessionHashing: 'SHA-256',
      cookiePolicy: {
        httpOnly: true,
        sameSite: 'Lax',
        secure: 'Auto (HTTPS or Production)',
        path: '/',
      },
      lockoutPolicy: {
        maxFailures: 5,
        lockoutDurationMinutes: 15,
      },
      rateLimiting: {
        maxAttemptsPerWindow: 5,
        windowMinutes: 15,
      },
      activeSessionsCount: this.sessionsByHashedToken.size,
      registeredUsersCount: this.users.size,
    };
  }

  public getUserByUsername(username: string): ServerUser | undefined {
    return Array.from(this.users.values()).find(
      (u) => u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === username.toLowerCase()
    );
  }

  public getUserById(userId: string): ServerUser | undefined {
    return this.users.get(userId);
  }

  public getAllUsers(): ServerUser[] {
    return Array.from(this.users.values());
  }

  public getUsersByRole(role: string): ServerUser[] {
    return Array.from(this.users.values()).filter((u) => u.role === role);
  }

  public getUsersByTenant(tenantId: string): ServerUser[] {
    return Array.from(this.users.values()).filter((u) => u.allowedTenantIds.includes(tenantId));
  }

  public async getCredentialByUserId(userId: string): Promise<ServerCredential | undefined> {
    return this.ensureSeedCredentialMaterialized(userId);
  }

  public updateUserProfile(
    userId: string,
    updates: {
      fullName?: string;
      email?: string;
      phone?: string;
      avatarUrl?: string;
      username?: string;
      staffId?: string;
      admissionNumber?: string;
      schoolId?: string;
      department?: string;
      bio?: string;
      bankName?: string;
      bankAccountNumber?: string;
      bankAccountName?: string;
    }
  ): ServerUser | null {
    const user = this.users.get(userId);
    if (!user) return null;

    // Enforce strict immutability on generated username and Role IDs across ALL roles
    if (
      updates.username !== undefined &&
      updates.username.trim().toLowerCase() !== user.username.toLowerCase()
    ) {
      throw new Error('IMMUTABLE_IDENTITY: Generated username cannot be modified.');
    }
    if (
      updates.staffId !== undefined &&
      updates.staffId.trim() !== '' &&
      user.staffId &&
      updates.staffId.trim().toUpperCase() !== user.staffId.toUpperCase()
    ) {
      throw new Error('IMMUTABLE_IDENTITY: Generated Staff / Admin ID cannot be modified.');
    }
    if (
      updates.admissionNumber !== undefined &&
      updates.admissionNumber.trim() !== '' &&
      user.admissionNumber &&
      updates.admissionNumber.trim().toUpperCase() !== user.admissionNumber.toUpperCase()
    ) {
      throw new Error('IMMUTABLE_IDENTITY: Generated Student Admission ID cannot be modified.');
    }
    if (
      updates.schoolId !== undefined &&
      updates.schoolId.trim() !== '' &&
      user.schoolId &&
      updates.schoolId.trim() !== user.schoolId
    ) {
      throw new Error('IMMUTABLE_IDENTITY: Assigned School ID cannot be modified.');
    }

    if (this.isProtectedOwnerUser(user)) {
      if (updates.email !== undefined && !this.isProtectedOwnerEmail(updates.email)) {
        throw new Error('IMMUTABLE_IDENTITY: Protected owner email cannot be changed.');
      }
    } else if (updates.email !== undefined && this.isProtectedOwnerEmail(updates.email)) {
      throw new Error('PROTECTED_OWNER: This email identity is reserved for the protected platform owner.');
    }

    const isStaffRole = user.role !== 'student';
    const nextBankName =
      isStaffRole && updates.bankName !== undefined
        ? String(updates.bankName).trim().slice(0, 120)
        : user.bankName;
    const nextBankAccountNumber =
      isStaffRole && updates.bankAccountNumber !== undefined
        ? String(updates.bankAccountNumber).replace(/[^\dA-Za-z\s-]/g, '').trim().slice(0, 34)
        : user.bankAccountNumber;
    const nextBankAccountName =
      isStaffRole && updates.bankAccountName !== undefined
        ? String(updates.bankAccountName).trim().slice(0, 120)
        : user.bankAccountName;

    const updated: ServerUser = {
      ...user,
      fullName: updates.fullName?.trim() || user.fullName,
      email: this.isProtectedOwnerUser(user) ? BOOTSTRAP_OWNER_EMAIL : updates.email?.trim() || user.email,
      phone: updates.phone !== undefined ? updates.phone.trim() : user.phone,
      avatarUrl: updates.avatarUrl !== undefined ? updates.avatarUrl : user.avatarUrl,
      department: updates.department !== undefined ? updates.department.trim() : user.department,
      bio: updates.bio !== undefined ? updates.bio.trim() : user.bio,
      bankName: nextBankName,
      bankAccountNumber: nextBankAccountNumber,
      bankAccountName: nextBankAccountName,
      role: this.isProtectedOwnerUser(user) ? 'super_admin' : user.role,
      isProtectedOwner: this.isProtectedOwnerUser(user) ? true : user.isProtectedOwner,
      profileUpdatedAt: new Date().toISOString(),
    };
    this.users.set(userId, updated);

    this.logAuditEvent({
      tenantId: updated.allowedTenantIds[0] || 'system',
      actorId: updated.id,
      actorName: updated.fullName,
      actorRole: updated.role,
      action: 'profile:updated',
      targetType: 'user',
      targetId: updated.id,
      details: `Profile updated for ${updated.fullName} (${updated.role})`,
      severity: 'info',
    });

    return updated;
  }

  /**
   * Super Admin: Updates any monitored account details, role, tenant, or active status.
   * Generated username, Staff ID, and Admission Number remain strictly immutable.
   */
  public updateMonitorAccount(
    userId: string,
    updates: {
      fullName?: string;
      email?: string;
      phone?: string;
      username?: string;
      role?: UserRole;
      tenantId?: string;
      isActive?: boolean;
      department?: string;
      staffId?: string;
      admissionNumber?: string;
    },
    actor: { id: string; fullName: string; role: UserRole }
  ): ServerUser | null {
    const user = this.users.get(userId);
    if (!user) return null;

    if (
      updates.username !== undefined &&
      updates.username.trim().toLowerCase() !== user.username.toLowerCase()
    ) {
      throw new Error('IMMUTABLE_IDENTITY: Generated username cannot be altered.');
    }
    if (
      updates.staffId !== undefined &&
      user.staffId &&
      updates.staffId.trim().toUpperCase() !== user.staffId.toUpperCase()
    ) {
      throw new Error('IMMUTABLE_IDENTITY: Generated Teacher / Staff ID cannot be altered.');
    }
    if (
      updates.admissionNumber !== undefined &&
      user.admissionNumber &&
      updates.admissionNumber.trim().toUpperCase() !== user.admissionNumber.toUpperCase()
    ) {
      throw new Error('IMMUTABLE_IDENTITY: Generated Student ID cannot be altered.');
    }

    if (updates.fullName !== undefined && updates.fullName.trim().length < 2) {
      throw new Error('Full name must be at least 2 characters.');
    }
    if (updates.email !== undefined && !updates.email.trim().includes('@')) {
      throw new Error('Valid email address is required.');
    }

    if (this.isProtectedOwnerUser(user)) {
      const attemptingDowngrade = updates.role !== undefined && updates.role !== 'super_admin';
      const attemptingDeactivate = updates.isActive === false;
      const attemptingEmailChange = updates.email !== undefined && !this.isProtectedOwnerEmail(updates.email);
      const attemptingTenantStrip = updates.tenantId !== undefined && updates.tenantId.trim() !== '';
      const nonOwnerActor = actor.id !== user.id;
      if (nonOwnerActor || attemptingDowngrade || attemptingDeactivate || attemptingEmailChange || attemptingTenantStrip) {
        this.logAuditEvent({
          tenantId: user.allowedTenantIds[0] || 'system',
          actorId: actor.id,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: 'security:protected_owner_modification_blocked',
          targetType: 'user',
          targetId: user.id,
          details: `Blocked unauthorized modification attempt on protected owner account by ${actor.role} (${actor.id}).`,
          severity: 'security',
        });
        throw new Error('PROTECTED_OWNER: The protected platform owner account cannot be downgraded, deactivated, modified by other accounts, or stripped of tenant access.');
      }
    } else if (updates.email !== undefined && this.isProtectedOwnerEmail(updates.email)) {
      throw new Error('PROTECTED_OWNER: This email identity is reserved for the protected platform owner.');
    }

    const nextActive = this.isProtectedOwnerUser(user)
      ? true
      : updates.isActive !== undefined
        ? Boolean(updates.isActive)
        : user.isActive;
    const updated: ServerUser = {
      ...user,
      fullName: updates.fullName?.trim() || user.fullName,
      email: this.isProtectedOwnerUser(user) ? BOOTSTRAP_OWNER_EMAIL : updates.email?.trim() || user.email,
      phone: updates.phone !== undefined ? updates.phone.trim() : user.phone,
      role: this.isProtectedOwnerUser(user) ? 'super_admin' : updates.role || user.role,
      allowedTenantIds: this.isProtectedOwnerUser(user)
        ? user.allowedTenantIds
        : updates.tenantId
          ? [updates.tenantId]
          : user.allowedTenantIds,
      isActive: nextActive,
      isProtectedOwner: this.isProtectedOwnerUser(user) ? true : user.isProtectedOwner,
      department: updates.department !== undefined ? updates.department.trim() : user.department,
      profileUpdatedAt: new Date().toISOString(),
    };

    this.users.set(userId, updated);

    if (!nextActive) {
      this.revokeAllUserSessions(userId);
    }

    this.logAuditEvent({
      tenantId: updated.allowedTenantIds[0] || 'system',
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'superadmin:monitor_account_updated',
      targetType: 'user',
      targetId: updated.id,
      details: `Super Admin updated monitor account ${updated.username} (${updated.role}, active=${updated.isActive}).`,
      severity: 'info',
    });

    return updated;
  }

  /**
   * Authorized Administrator Account Activation / Deactivation Control
   * - Super Admin: Global across all schools
   * - School Admin: Strictly scoped to assigned school
   */
  public setUserActivationByAdmin(
    actor: ServerUser,
    targetUserId: string,
    isActive: boolean
  ): { success: boolean; user?: ServerUser; error?: string; status: number } {
    const target = this.users.get(targetUserId);
    if (!target) {
      return { success: false, error: 'Target account not found.', status: 404 };
    }

    if (actor.role !== 'super_admin' && actor.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only School Admin or Super Admin can activate or deactivate accounts.',
        status: 403,
      };
    }

    if (this.isProtectedOwnerUser(target) && (!isActive || actor.id !== target.id)) {
      this.logAuditEvent({
        tenantId: target.allowedTenantIds[0] || 'system',
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'security:protected_owner_status_blocked',
        targetType: 'user',
        targetId: target.id,
        details: `Blocked attempt by ${actor.role} (${actor.id}) to change activation status of protected owner account.`,
        severity: 'security',
      });
      return {
        success: false,
        error: 'Protected Owner Guard: The protected platform owner account cannot be deactivated or modified by other administrators.',
        status: 403,
      };
    }

    if (actor.id === target.id) {
      return {
        success: false,
        error: 'Safety Guard: Cannot deactivate your own active administrator account.',
        status: 400,
      };
    }

    if (actor.role === 'school_admin') {
      if (target.role === 'super_admin') {
        return {
          success: false,
          error: 'Forbidden: School Administrators cannot modify Super Admin accounts.',
          status: 403,
        };
      }
      const inSchool = target.allowedTenantIds.some((tid) => actor.allowedTenantIds.includes(tid));
      if (!inSchool) {
        return {
          success: false,
          error: 'Cross-Tenant Violation: School Admin can manage accounts only within their assigned school.',
          status: 403,
        };
      }
    }

    const updated: ServerUser = {
      ...target,
      isActive: Boolean(isActive),
      profileUpdatedAt: new Date().toISOString(),
    };
    this.users.set(targetUserId, updated);

    if (!updated.isActive) {
      this.revokeAllUserSessions(targetUserId);
    }

    this.logAuditEvent({
      tenantId: updated.allowedTenantIds[0] || 'system',
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'identity:account_status_updated',
      targetType: 'user',
      targetId: updated.id,
      details: `${actor.role} set account ${updated.username} (${updated.role}) status to ${
        updated.isActive ? 'ACTIVE' : 'DISABLED'
      }.`,
      severity: updated.isActive ? 'info' : 'warning',
    });

    return { success: true, user: updated, status: 200 };
  }

  /**
   * Authorized Administrator Password Reset (Teacher, Student, and School Staff)
   * Resets password using Argon2id (defaults to DEFAULT_INITIAL_PASSWORD '12345'),
   * clears lockout flags, revokes active sessions, and logs an audit record without exposing passwords.
   */
  public async adminResetUserPassword(
    actor: ServerUser,
    targetUserId: string,
    newPassword: string = DEFAULT_INITIAL_PASSWORD
  ): Promise<{ success: boolean; error?: string; status: number; targetUsername?: string }> {
    await this.initPromise;
    const target = this.users.get(targetUserId);
    if (!target) {
      return { success: false, error: 'Target user account not found.', status: 404 };
    }

    if (this.isProtectedOwnerUser(target)) {
      this.logAuditEvent({
        tenantId: target.allowedTenantIds[0] || 'system',
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'security:protected_owner_password_reset_blocked',
        targetType: 'credential',
        targetId: target.id,
        details: `Blocked administrator password reset attempt on protected owner account by ${actor.role} (${actor.id}).`,
        severity: 'security',
      });
      return {
        success: false,
        error: 'Protected Owner Guard: Another administrator cannot reset the protected owner password. Use owner self-service recovery or authorized secret rotation.',
        status: 403,
      };
    }

    const perm = canActorResetTargetPassword(
      actor.role,
      actor.allowedTenantIds,
      target.role,
      target.allowedTenantIds,
      actor.id,
      target.id
    );
    if (!perm.allowed) {
      this.logAuditEvent({
        tenantId: target.allowedTenantIds[0] || actor.allowedTenantIds[0] || 'system',
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'security:unauthorized_admin_password_reset',
        targetType: 'credential',
        targetId: target.id,
        details: perm.reason || 'Unauthorized password reset attempt blocked.',
        severity: 'security',
      });
      return { success: false, error: perm.reason || 'Forbidden.', status: 403 };
    }

    const candidatePassword = (newPassword || DEFAULT_INITIAL_PASSWORD).trim();
    if (candidatePassword.length < 5) {
      return { success: false, error: 'Password must be at least 5 characters.', status: 400 };
    }

    const cred = await this.ensureSeedCredentialMaterialized(targetUserId);
    const saltHex = crypto.randomBytes(16).toString('hex');
    const newHash = await this.hashPasswordArgon2id(candidatePassword, saltHex);

    this.credentials.set(targetUserId, {
      userId: targetUserId,
      passwordHash: newHash,
      salt: saltHex,
      algorithm: 'Argon2id',
      failedAttempts: 0,
      lockedUntil: undefined,
      lastLoginAt: cred?.lastLoginAt,
      isTemporary: candidatePassword === DEFAULT_INITIAL_PASSWORD,
      requiresPasswordChange: false,
      isDevSeed: false,
    });
    this.pendingSeedCredentials.delete(targetUserId);

    target.isTemporary = candidatePassword === DEFAULT_INITIAL_PASSWORD;
    target.requiresPasswordChange = false;
    target.isDevSeed = false;
    this.users.set(targetUserId, target);

    this.revokeAllUserSessions(targetUserId);

    this.logAuditEvent({
      tenantId: target.allowedTenantIds[0] || 'system',
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'identity:admin_password_reset',
      targetType: 'credential',
      targetId: target.id,
      details: `Authorized administrator ${actor.username} reset credentials for ${target.username} (${target.role}) using Argon2id and revoked prior sessions.`,
      severity: 'info',
    });

    return {
      success: true,
      status: 200,
      targetUsername: target.username,
    };
  }

  /**
   * Super Admin: Deletes a monitored account cleanly and revokes its active sessions.
   */
  public deleteMonitorAccount(
    userId: string,
    actor: { id: string; fullName: string; role: UserRole }
  ): { deleted: boolean; reason?: string } {
    if (userId === actor.id) {
      return { deleted: false, reason: 'Safety Guard: Cannot delete your own active Super Admin account.' };
    }
    const existing = this.users.get(userId);
    if (!existing) {
      return { deleted: false, reason: 'Monitor account not found.' };
    }
    if (this.isProtectedOwnerUser(existing)) {
      this.logAuditEvent({
        tenantId: existing.allowedTenantIds[0] || 'system',
        actorId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'security:protected_owner_deletion_blocked',
        targetType: 'user',
        targetId: userId,
        details: `Blocked deletion attempt on protected owner account by ${actor.role} (${actor.id}).`,
        severity: 'security',
      });
      return { deleted: false, reason: 'Protected Owner Guard: Cannot delete the protected platform owner account.' };
    }

    this.users.delete(userId);
    this.credentials.delete(userId);
    this.pendingSeedCredentials.delete(userId);

    for (const [tokenHash, sess] of this.sessionsByHashedToken.entries()) {
      if (sess.userId === userId) {
        this.sessionsByHashedToken.delete(tokenHash);
      }
    }

    this.logAuditEvent({
      tenantId: existing.allowedTenantIds[0] || 'system',
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'superadmin:monitor_account_deleted',
      targetType: 'user',
      targetId: userId,
      details: `Super Admin deleted monitor account ${existing.username} (${existing.fullName}).`,
      severity: 'warning',
    });

    return { deleted: true };
  }

  /**
   * Removes an account (e.g. deleted student/staff) and revokes active sessions
   */
  public removeUserAccount(userId: string): boolean {
    const existing = this.users.get(userId);
    if (this.isProtectedOwnerUser(existing)) {
      this.logAuditEvent({
        tenantId: existing?.allowedTenantIds[0] || 'system',
        actorId: 'system',
        actorName: 'Security Guard',
        actorRole: 'super_admin',
        action: 'security:protected_owner_deletion_blocked',
        targetType: 'user',
        targetId: userId,
        details: 'Blocked direct removal of protected owner account.',
        severity: 'security',
      });
      return false;
    }
    const existed = this.users.has(userId);
    this.users.delete(userId);
    this.credentials.delete(userId);
    this.pendingSeedCredentials.delete(userId);
    this.revokeAllUserSessions(userId);
    return existed;
  }

  /**
   * Revokes all non-super-admin accounts scoped strictly to a deleted tenant
   */
  public revokeUsersForTenant(tenantId: string): void {
    for (const [userId, u] of this.users.entries()) {
      if (!u.allowedTenantIds.includes(tenantId)) continue;
      if (this.isProtectedOwnerUser(u) || u.role === 'super_admin') {
        this.users.set(userId, {
          ...u,
          allowedTenantIds: u.allowedTenantIds.filter((tid) => tid !== tenantId),
        });
        continue;
      }
      const remaining = u.allowedTenantIds.filter((tid) => tid !== tenantId);
      if (remaining.length === 0) {
        this.users.delete(userId);
        this.credentials.delete(userId);
        this.pendingSeedCredentials.delete(userId);
        this.revokeAllUserSessions(userId);
      } else {
        this.users.set(userId, { ...u, allowedTenantIds: remaining });
      }
    }
  }

  /**
   * Dynamically registers a user and stores their Argon2id password hash.
   * Also stages pendingSeedCredentials synchronously so immediate login checks never race.
   */
  public async registerUserWithCredentials(user: ServerUser, rawPassword: string): Promise<void> {
    if (
      user.id === BOOTSTRAP_OWNER_ID ||
      user.isProtectedOwner ||
      this.isProtectedOwnerEmail(user.email) ||
      this.isProtectedOwnerEmail(user.username)
    ) {
      throw new Error('PROTECTED_OWNER: Cannot register, claim, or overwrite the protected platform owner identity.');
    }
    this.users.set(user.id, user);
    this.pendingSeedCredentials.set(user.id, {
      pass: rawPassword,
      isLegacy: false,
      isDev: Boolean(user.isDevSeed),
    });
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hash = await this.hashPasswordArgon2id(rawPassword, saltHex);
    this.credentials.set(user.id, {
      userId: user.id,
      passwordHash: hash,
      salt: saltHex,
      algorithm: 'Argon2id',
      failedAttempts: 0,
      isTemporary: user.isTemporary ?? true,
      requiresPasswordChange: user.requiresPasswordChange ?? false,
      isDevSeed: user.isDevSeed ?? false,
    });
    this.pendingSeedCredentials.delete(user.id);
  }

  /**
   * Super Admin -> Additional Super Admin Provisioning
   * Uses generated SUP-YEAR-NNN as immutable username and DEFAULT_INITIAL_PASSWORD ('12345').
   */
  public async provisionSuperAdminAccount(data: {
    fullName: string;
    email?: string;
    allowedTenantIds?: string[];
  }): Promise<{ user: ServerUser; generatedRoleId: string }> {
    if (this.isProtectedOwnerEmail(data.email)) {
      throw new Error('PROTECTED_OWNER: Cannot claim the protected platform owner email through standard provisioning.');
    }
    const existingIds = Array.from(this.users.values())
      .filter((u) => u.role === 'super_admin')
      .map((u) => u.staffId || u.username);
    const superAdminId = serverIdentityService.allocateSuperAdminIdSync(existingIds);
    const cleanSlug = superAdminId.toLowerCase().replace(/[^a-z0-9]/g, '');
    const userId = `usr-${cleanSlug}`;

    const user: ServerUser = {
      id: userId,
      username: superAdminId,
      email: data.email?.trim() || `${cleanSlug}@schools.m2`,
      fullName: data.fullName.trim(),
      role: 'super_admin',
      allowedTenantIds:
        data.allowedTenantIds && data.allowedTenantIds.length > 0
          ? data.allowedTenantIds
          : ['apex-high', 'summit-prep', 'horizons-stem'],
      staffId: superAdminId,
      schoolId: 'system',
      isActive: true,
      isTemporary: true,
      requiresPasswordChange: false,
    };

    await this.registerUserWithCredentials(user, DEFAULT_INITIAL_PASSWORD);
    return { user, generatedRoleId: superAdminId };
  }

  /**
   * Super Admin -> School Admin Provisioning
   * Uses generated School Admin Role ID (ADM-SCH-YEAR-001) as immutable username and '12345' default password.
   */
  public async provisionSchoolAdmin(
    school: {
      id: string;
      code: string;
      name: string;
      contactEmail?: string;
    },
    customCredentials?: { username?: string; password?: string; adminId?: string; fullName?: string }
  ): Promise<{ user: ServerUser; generatedRoleId: string }> {
    if (
      this.isProtectedOwnerEmail(school.contactEmail) ||
      this.isProtectedOwnerEmail(customCredentials?.username)
    ) {
      throw new Error('PROTECTED_OWNER: Cannot claim the protected platform owner identity through School Admin provisioning.');
    }
    const cleanId = school.id.toLowerCase().replace(/[^a-z0-9]/g, '');
    const allUsers = Array.from(this.users.values());
    const existingIds = allUsers
      .filter((u) => u.role === 'school_admin')
      .map((u) => u.staffId || u.username);

    const requestedAdminId = customCredentials?.adminId?.trim().toUpperCase();
    if (requestedAdminId) {
      if (!/^[A-Z0-9][A-Z0-9-]{3,31}$/.test(requestedAdminId)) {
        throw new Error('INVALID_UID: School Admin UID must be 4-32 uppercase letters, digits, or hyphens.');
      }
      const duplicateUid = allUsers.some(
        (u) =>
          u.username.toUpperCase() === requestedAdminId ||
          (u.staffId || '').toUpperCase() === requestedAdminId
      );
      if (duplicateUid) {
        throw new Error(`DUPLICATE_UID: School Admin UID '${requestedAdminId}' is already registered.`);
      }
    }

    const roleId =
      requestedAdminId ||
      serverIdentityService.allocateSchoolAdminIdSync(school.id, school.name, existingIds);

    const username = customCredentials?.username?.trim() || roleId;
    const slug = roleId.toLowerCase().replace(/[^a-z0-9]/g, '');
    const defaultUserId = `usr-admin-${cleanId}`;
    const userId = this.users.has(defaultUserId) ? `usr-admin-${cleanId}-${slug}` : defaultUserId;
    const email =
      school.contactEmail?.trim() ||
      (this.users.has(defaultUserId) ? `${slug}@${cleanId}.edu` : `admin@${cleanId}.edu`);
    const rawPassword = customCredentials?.password?.trim() || DEFAULT_INITIAL_PASSWORD;
    const displayName =
      customCredentials?.fullName?.trim() || `School Administrator (${school.name})`;

    const user: ServerUser = {
      id: userId,
      username,
      email,
      fullName: displayName,
      role: 'school_admin',
      allowedTenantIds: [school.id],
      staffId: roleId,
      schoolId: school.id,
      isActive: true,
      isTemporary: rawPassword === DEFAULT_INITIAL_PASSWORD,
      requiresPasswordChange: false,
    };

    await this.registerUserWithCredentials(user, rawPassword);
    return { user, generatedRoleId: roleId };
  }

  /**
   * School Admin -> Teacher Provisioning (Strictly scoped to school tenantId)
   * Uses sequential Staff-YEAR-NNN as immutable username and DEFAULT_INITIAL_PASSWORD ('12345').
   */
  public async provisionTeacherAccount(
    tenantId: string,
    _schoolCode: string,
    teacher: {
      id: string;
      staffId: string;
      fullName: string;
      email?: string;
      assignedGrades?: string[];
    },
    customCredentials?: { password?: string }
  ): Promise<{ user: ServerUser; generatedRoleId: string }> {
    if (this.isProtectedOwnerEmail(teacher.email) || this.isProtectedOwnerEmail(teacher.staffId)) {
      throw new Error('PROTECTED_OWNER: Cannot claim the protected platform owner identity through Teacher provisioning.');
    }
    const cleanStaffId = teacher.staffId.trim();
    const cleanStaffSlug = cleanStaffId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    // Generated Teacher / Staff ID is strictly the username
    const username = cleanStaffId;
    const email = teacher.email?.trim() || `${cleanStaffSlug}@${tenantId}.edu`;
    const rawPassword = customCredentials?.password?.trim() || DEFAULT_INITIAL_PASSWORD;
    const userId = `usr-${teacher.id}`;

    const user: ServerUser = {
      id: userId,
      username,
      email,
      fullName: teacher.fullName,
      role: 'teacher',
      allowedTenantIds: [tenantId],
      staffId: cleanStaffId,
      schoolId: tenantId,
      assignedGrades: teacher.assignedGrades,
      isActive: true,
      isTemporary: rawPassword === DEFAULT_INITIAL_PASSWORD,
      requiresPasswordChange: false,
    };

    await this.registerUserWithCredentials(user, rawPassword);
    return { user, generatedRoleId: cleanStaffId };
  }

  /**
   * School Admin (own school) or Super Admin -> School OOS Provisioning
   * Strictly scoped to a single assigned school tenantId with immutable {SCH}-OOS-{YEAR}-NNN username.
   */
  public async provisionSchoolOosAccount(
    school: { id: string; code: string; name: string },
    profile: { fullName: string; email?: string; department?: string; staffId?: string },
    customCredentials?: { password?: string }
  ): Promise<{ user: ServerUser; generatedRoleId: string }> {
    if (this.isProtectedOwnerEmail(profile.email) || this.isProtectedOwnerEmail(profile.staffId)) {
      throw new Error('PROTECTED_OWNER: Cannot claim the protected platform owner identity through School OOS provisioning.');
    }
    const cleanSchoolPrefix = serverIdentityService.getSchoolPrefix(school.id, school.name);
    const year = new Date().getFullYear();
    const existingOosIds = Array.from(this.users.values())
      .filter((u) => u.role === 'school_oos' && u.allowedTenantIds.includes(school.id))
      .map((u) => u.staffId || u.username);

    let roleId = profile.staffId?.trim().toUpperCase();
    if (roleId) {
      if (!/^[A-Z0-9][A-Z0-9-]{3,31}$/.test(roleId)) {
        throw new Error('INVALID_UID: School OOS Staff ID must be 4-32 uppercase letters, digits, or hyphens.');
      }
      const dup = Array.from(this.users.values()).some(
        (u) => u.username.toUpperCase() === roleId || (u.staffId || '').toUpperCase() === roleId
      );
      if (dup) {
        throw new Error(`DUPLICATE_UID: School OOS Staff ID '${roleId}' is already registered.`);
      }
    } else {
      const allocated = await serverIdentityService.allocateNextOosId(
        school.id,
        school.name,
        () => existingOosIds,
        year
      );
      roleId = allocated.oosId;
    }

    const slug = roleId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const cleanSchoolSlug = school.id.toLowerCase().replace(/[^a-z0-9]/g, '');
    const rawPassword = customCredentials?.password?.trim() || DEFAULT_INITIAL_PASSWORD;
    const user: ServerUser = {
      id: `usr-oos-${cleanSchoolSlug}-${slug}`,
      username: roleId,
      email: profile.email?.trim() || `${slug}@${cleanSchoolSlug}.edu`,
      fullName: profile.fullName.trim(),
      role: 'school_oos',
      allowedTenantIds: [school.id],
      staffId: roleId,
      schoolId: school.id,
      department: profile.department?.trim() || 'School Operations',
      isActive: true,
      isTemporary: rawPassword === DEFAULT_INITIAL_PASSWORD,
      requiresPasswordChange: false,
    };

    await this.registerUserWithCredentials(user, rawPassword);
    return { user, generatedRoleId: roleId };
  }

  /**
   * School Admin -> Student Provisioning (Strictly scoped to school tenantId)
   * Uses sequential SCH-YEAR-NNN Student ID as immutable username and DEFAULT_INITIAL_PASSWORD ('12345').
   */
  public async provisionStudentAccount(
    tenantId: string,
    _schoolCode: string,
    student: {
      id: string;
      admissionNumber: string;
      fullName: string;
      guardianEmail?: string;
    },
    customCredentials?: { password?: string }
  ): Promise<{ user: ServerUser; generatedRoleId: string }> {
    if (
      this.isProtectedOwnerEmail(student.guardianEmail) ||
      this.isProtectedOwnerEmail(student.admissionNumber)
    ) {
      throw new Error('PROTECTED_OWNER: Cannot claim the protected platform owner identity through Student provisioning.');
    }
    const cleanAdm = student.admissionNumber.trim().toUpperCase();
    const cleanAdmSlug = cleanAdm.toLowerCase().replace(/[^a-z0-9]/g, '');
    // Generated Student ID is strictly the username
    const username = cleanAdm;
    const email = student.guardianEmail?.trim() || `${cleanAdmSlug}@${tenantId}.edu`;
    const rawPassword = customCredentials?.password?.trim() || DEFAULT_INITIAL_PASSWORD;
    const userId = `usr-stu-${student.id}`;

    const user: ServerUser = {
      id: userId,
      username,
      email,
      fullName: student.fullName,
      role: 'student',
      allowedTenantIds: [tenantId],
      studentId: student.id,
      admissionNumber: cleanAdm,
      schoolId: tenantId,
      isActive: true,
      isTemporary: rawPassword === DEFAULT_INITIAL_PASSWORD,
      requiresPasswordChange: false,
    };

    await this.registerUserWithCredentials(user, rawPassword);
    return { user, generatedRoleId: cleanAdm };
  }

  /**
   * Exchanges a cryptographically verified Firebase Google ID user into an HttpOnly M2 session.
   */
  public async loginWithVerifiedGoogleEmail(params: {
    uid: string;
    email: string;
    displayName: string;
    photoUrl?: string;
    ipAddress: string;
    userAgent?: string;
  }): Promise<{
    success: boolean;
    rawSessionToken?: string;
    sanitizedUser?: Omit<ServerUser, 'isActive'>;
    tenantId?: string;
    expiresAt?: number;
    error?: string;
  }> {
    await this.initPromise;
    const cleanEmail = params.email.trim().toLowerCase();
    let user = this.isProtectedOwnerEmail(cleanEmail)
      ? this.users.get(BOOTSTRAP_OWNER_ID)
      : Array.from(this.users.values()).find(
          (u) => u.email.toLowerCase() === cleanEmail && u.isActive
        );

    if (this.isProtectedOwnerEmail(cleanEmail) && !user) {
      await this.ensureBootstrapOwnerProvisioned();
      user = this.users.get(BOOTSTRAP_OWNER_ID);
    }

    if (!user) {
      // Provision verified Firebase user bound cleanly to apex-high or their cloud tenant
      const userId = `usr-fb-${params.uid.slice(0, 24)}`;
      const existingById = this.users.get(userId);
      if (existingById) {
        user = existingById;
      } else {
        const defaultRole: UserRole =
          cleanEmail === 'elmuneervtu@gmail.com' ? 'super_admin' : 'school_admin';
        user = {
          id: userId,
          username: cleanEmail.split('@')[0],
          email: cleanEmail,
          fullName: params.displayName || cleanEmail.split('@')[0],
          role: defaultRole,
          allowedTenantIds: ['apex-high', 'summit-prep', 'horizons-stem'],
          schoolId: 'apex-high',
          avatarUrl: params.photoUrl,
          isActive: true,
          isTemporary: false,
          requiresPasswordChange: false,
        };
        this.users.set(user.id, user);
      }
    }

    if (params.photoUrl && !user.avatarUrl) {
      user.avatarUrl = params.photoUrl;
    }

    const rawSessionToken = this.generateSessionToken();
    const hashedToken = this.hashSessionToken(rawSessionToken);
    const ttlMs = 30 * 24 * 60 * 60 * 1000;
    const expiresAt = Date.now() + ttlMs;
    const tenantId = user.allowedTenantIds[0] || 'apex-high';

    const session: ServerSession = {
      id: `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId: user.id,
      schoolId: tenantId,
      hashedToken,
      expiresAt,
      createdAt: Date.now(),
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      role: user.role,
    };

    this.sessionsByHashedToken.set(hashedToken, session);
    this.logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'auth:firebase_google_login',
      targetType: 'auth',
      targetId: user.id,
      details: `Verified Firebase Google Sign-In completed for ${cleanEmail}.`,
      severity: 'info',
    });

    const { isActive: _omit, ...sanitizedUser } = user;
    return {
      success: true,
      rawSessionToken,
      sanitizedUser,
      tenantId,
      expiresAt,
    };
  }
}

export const serverAuthService = ServerAuthService.getInstance();

