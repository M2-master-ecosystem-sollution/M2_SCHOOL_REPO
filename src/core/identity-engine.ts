/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools — Centralized Universal Role Identity Engine
 * Command: M2-SCHOOLS-IDENTITY-ENGINE-UPGRADE-001
 *
 * Authoritative shared identity policies, deterministic ID formatting,
 * collision-safe 3-letter school prefix derivation, sequential counter coordination,
 * account activation rules, and password/username immutability policies.
 */

import {
  IdentityActivationSettings,
  SchoolIdentityMapping,
  TenantId,
  UserRole,
} from './types';

export const DEFAULT_INITIAL_PASSWORD = '12345';

const STOP_WORDS = new Set(['THE', 'OF', 'AND', 'FOR', 'A', 'AN']);
const COLLISION_SUFFIX_CHARS = '23456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const ACTIVATION_STORAGE_KEY = 'm2_v1:system:identity_activation_settings_v1';
const MAPPINGS_STORAGE_KEY = 'm2_v1:system:identity_school_mappings_v1';
const COUNTERS_STORAGE_KEY = 'm2_v1:system:identity_serial_counters_v1';

export type IdentityCounterType = 'teacher' | 'student' | 'school_oos' | 'school_admin' | 'super_admin';

export interface IdentityCounterRecord {
  counterType: IdentityCounterType;
  scopeKey: string; // 'global' | tenantId
  year: number;
  prefix: string;
  lastSerial: number;
  updatedAt: string;
}

/**
 * Normalizes a school's name and derives a unique 3-character uppercase prefix.
 * Examples:
 * - "M2 Academy"       -> "M2A"
 * - "Daylight Academy" -> "DAY"
 * - "Science Academy"  -> "SCI"
 * Handles collisions deterministically against existing assigned prefixes.
 */
export function deriveThreeLetterSchoolPrefix(
  schoolName: string,
  existingUsedPrefixes: Iterable<string> = []
): string {
  const used = new Set(Array.from(existingUsedPrefixes, (p) => String(p).trim().toUpperCase()).filter(Boolean));
  const rawTokens = String(schoolName || 'School')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const tokens =
    rawTokens.length > 1 && STOP_WORDS.has(rawTokens[0]) ? rawTokens.slice(1) : rawTokens;

  let base = '';
  if (tokens.length === 0) {
    base = 'SCH';
  } else if (tokens[0].length >= 3) {
    base = tokens[0].slice(0, 3);
  } else {
    // Handles short lead tokens like "M2 Academy" -> "M2A"
    base = tokens.join('').slice(0, 3);
  }

  base = base.toUpperCase().replace(/[^A-Z0-9]/g, '');
  while (base.length < 3) {
    base += 'X';
  }
  base = base.slice(0, 3);

  if (!used.has(base)) {
    return base;
  }

  // Deterministic collision resolution candidates derived from remaining school words
  const candidates: string[] = [];
  if (tokens.length >= 2) {
    candidates.push((tokens[0].slice(0, 2) + tokens[1][0]).slice(0, 3));
    if (tokens.length >= 3) {
      candidates.push((tokens[0][0] + tokens[1][0] + tokens[2][0]).slice(0, 3));
    } else if (tokens[1].length >= 2) {
      candidates.push((tokens[0][0] + tokens[1].slice(0, 2)).slice(0, 3));
    }
  }

  for (const ch of COLLISION_SUFFIX_CHARS) {
    candidates.push(base.slice(0, 2) + ch);
  }

  for (const ch1 of COLLISION_SUFFIX_CHARS) {
    for (const ch2 of COLLISION_SUFFIX_CHARS) {
      candidates.push(base[0] + ch1 + ch2);
    }
  }

  for (const candidate of candidates) {
    const clean = candidate.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length === 3 && !used.has(clean)) {
      return clean;
    }
  }

  return base;
}

export function sanitizeUidPrefix(raw: string | undefined, fallback: string, allowHyphen = false): string {
  const pattern = allowHyphen ? /[^A-Z0-9-]/g : /[^A-Z0-9]/g;
  let clean = String(raw || '')
    .toUpperCase()
    .trim()
    .replace(pattern, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 12);
  if (clean.length < 2) clean = fallback;
  return clean;
}

export function formatTeacherId(year: number, serial: number, schoolOrCustomPrefix?: string): string {
  if (schoolOrCustomPrefix) {
    const raw = String(schoolOrCustomPrefix).toUpperCase().trim();
    // If already contains a hyphen (e.g. "APX-STF" or "APX-TCH"), use it verbatim
    const token = raw.includes('-')
      ? sanitizeUidPrefix(raw, 'STF', true)
      : `${sanitizeUidPrefix(raw, 'SCH', false).slice(0, 3).padEnd(3, 'X')}-STF`;
    return `${token}-${year}-${String(Math.max(1, serial)).padStart(3, '0')}`;
  }
  return `Staff-${year}-${String(Math.max(1, serial)).padStart(3, '0')}`;
}

export function formatStudentId(prefix: string, year: number, serial: number): string {
  const cleanPrefix = sanitizeUidPrefix(prefix, 'SCH', true);
  return `${cleanPrefix}-${year}-${String(Math.max(1, serial)).padStart(3, '0')}`;
}

export function formatOosId(prefix: string, year: number, serial: number): string {
  const cleanPrefix = sanitizeUidPrefix(prefix, 'OOS', true);
  return `${cleanPrefix}-${year}-${String(Math.max(1, serial)).padStart(3, '0')}`;
}

export function formatSchoolAdminId(prefix: string, year: number, serial: number, useExactPrefix = false): string {
  if (useExactPrefix) {
    const clean = sanitizeUidPrefix(prefix, 'ADM', true);
    return `${clean}-${year}-${String(Math.max(1, serial)).padStart(3, '0')}`;
  }
  const cleanPrefix = sanitizeUidPrefix(prefix, 'SCH', false).slice(0, 3).padEnd(3, 'X');
  return `ADM-${cleanPrefix}-${year}-${String(Math.max(1, serial)).padStart(3, '0')}`;
}

export function formatSuperAdminId(year: number, serial: number): string {
  return `SUP-${year}-${String(Math.max(1, serial)).padStart(3, '0')}`;
}

export function parseOosIdSerial(
  id: string | undefined,
  prefix: string,
  targetYear: number
): number {
  if (!id) return 0;
  const cleanPrefix = sanitizeUidPrefix(prefix, 'OOS', true);
  const escapedPrefix = cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^${escapedPrefix}-(\\d{4})-(\\d+)$`, 'i').exec(id.trim());
  if (!match) return 0;
  const yr = parseInt(match[1], 10);
  if (yr !== targetYear) return 0;
  const seq = parseInt(match[2], 10);
  return Number.isFinite(seq) ? seq : 0;
}

export function parseTeacherIdSerial(
  id: string | undefined,
  targetYear: number,
  schoolOrCustomPrefix?: string
): number {
  if (!id) return 0;
  const trimmed = id.trim();
  if (schoolOrCustomPrefix) {
    const raw = String(schoolOrCustomPrefix).toUpperCase().trim();
    const token = raw.includes('-')
      ? sanitizeUidPrefix(raw, 'STF', true)
      : `${sanitizeUidPrefix(raw, 'SCH', false).slice(0, 3).padEnd(3, 'X')}-STF`;
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const scopedMatch = new RegExp(`^${escaped}-(\\d{4})-(\\d+)$`, 'i').exec(trimmed);
    if (scopedMatch) {
      const yr = parseInt(scopedMatch[1], 10);
      if (yr !== targetYear) return 0;
      const seq = parseInt(scopedMatch[2], 10);
      return Number.isFinite(seq) ? seq : 0;
    }
  }
  const match = /^Staff-(\d{4})-(\d+)$/i.exec(trimmed);
  if (!match) return 0;
  const yr = parseInt(match[1], 10);
  if (yr !== targetYear) return 0;
  const seq = parseInt(match[2], 10);
  return Number.isFinite(seq) ? seq : 0;
}

export function parseStudentIdSerial(
  id: string | undefined,
  prefix: string,
  targetYear: number
): number {
  if (!id) return 0;
  const cleanPrefix = sanitizeUidPrefix(prefix, 'SCH', true);
  const escapedPrefix = cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^${escapedPrefix}-(\\d{4})-(\\d+)$`, 'i').exec(id.trim());
  if (!match) return 0;
  const yr = parseInt(match[1], 10);
  if (yr !== targetYear) return 0;
  const seq = parseInt(match[2], 10);
  return Number.isFinite(seq) ? seq : 0;
}

export function parseRoleAdminIdSerial(
  id: string | undefined,
  leadingToken: string,
  targetYear: number
): number {
  if (!id) return 0;
  const escaped = leadingToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^${escaped}-(\\d{4})-(\\d+)$`, 'i').exec(id.trim());
  if (!match) return 0;
  const yr = parseInt(match[1], 10);
  if (yr !== targetYear) return 0;
  const seq = parseInt(match[2], 10);
  return Number.isFinite(seq) ? seq : 0;
}

/**
 * Password self-service policy:
 * - Super Admin & School Admin: CAN change their own password.
 * - Teacher & Student (and non-admin staff roles): CANNOT independently change or reset their password.
 */
export function canRoleChangeOwnPassword(role?: UserRole | string | null): boolean {
  return role === 'super_admin' || role === 'school_admin';
}

export function canRoleUseForgotPassword(role?: UserRole | string | null): boolean {
  return role === 'super_admin' || role === 'school_admin';
}

/**
 * Generated Role ID / Username immutability policy:
 * No role can alter their own generated username or role identifier.
 */
export function isUsernameImmutable(_role?: UserRole | string | null): boolean {
  return true;
}

export function canActorManageActivation(
  actorRole: UserRole,
  actorAllowedTenants: string[],
  targetTenantId: string
): boolean {
  if (actorRole === 'super_admin') return true;
  if (actorRole === 'school_admin') {
    return actorAllowedTenants.includes(targetTenantId);
  }
  return false;
}

export function canActorResetTargetPassword(
  actorRole: UserRole,
  actorAllowedTenants: string[],
  targetRole: UserRole,
  targetAllowedTenants: string[],
  actorId?: string,
  targetId?: string
): { allowed: boolean; reason?: string } {
  if (actorRole === 'super_admin') {
    return { allowed: true };
  }

  if (actorRole !== 'school_admin') {
    return {
      allowed: false,
      reason: 'Forbidden: Only authorized administrators can perform password resets.',
    };
  }

  if (targetRole === 'super_admin') {
    return {
      allowed: false,
      reason: 'Forbidden: School Administrators cannot reset Super Admin credentials.',
    };
  }

  if (actorId && targetId && actorId === targetId) {
    return {
      allowed: false,
      reason: 'Use the standard Change Password flow to update your own administrator password.',
    };
  }

  const sharesTenant = targetAllowedTenants.some((tid) => actorAllowedTenants.includes(tid));
  if (!sharesTenant) {
    return {
      allowed: false,
      reason: 'Cross-Tenant Violation: School Administrator can only reset accounts within their assigned school.',
    };
  }

  return { allowed: true };
}

/**
 * Client-side / Offline-safe singleton coordinator backed by localStorage & memory store
 * with serialized async lock queue to prevent duplicate ID generation in browser mode.
 */
export class UniversalIdentityEngine {
  private static instance: UniversalIdentityEngine | null = null;
  private memoryStore: Map<string, string> = new Map();
  private mutexChains: Map<string, Promise<void>> = new Map();

  private constructor() {}

  public static getInstance(): UniversalIdentityEngine {
    if (!UniversalIdentityEngine.instance) {
      UniversalIdentityEngine.instance = new UniversalIdentityEngine();
    }
    return UniversalIdentityEngine.instance;
  }

  private readStore<T>(key: string, fallback: T): T {
    try {
      const mem = this.memoryStore.get(key);
      if (mem) return JSON.parse(mem) as T;
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(key);
        if (raw) {
          this.memoryStore.set(key, raw);
          return JSON.parse(raw) as T;
        }
      }
    } catch {
      // Fallback safely
    }
    return fallback;
  }

  private writeStore<T>(key: string, value: T): void {
    try {
      const serialized = JSON.stringify(value);
      this.memoryStore.set(key, serialized);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, serialized);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  private async withMutex<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    const prev = this.mutexChains.get(key) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const nextChain = prev.then(() => gate);
    this.mutexChains.set(key, nextChain);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.mutexChains.get(key) === nextChain) {
        this.mutexChains.delete(key);
      }
    }
  }

  private loadMappings(): Record<string, SchoolIdentityMapping> {
    return this.readStore<Record<string, SchoolIdentityMapping>>(MAPPINGS_STORAGE_KEY, {});
  }

  private saveMappings(mappings: Record<string, SchoolIdentityMapping>): void {
    this.writeStore(MAPPINGS_STORAGE_KEY, mappings);
  }

  private loadActivationMap(): Record<string, IdentityActivationSettings> {
    return this.readStore<Record<string, IdentityActivationSettings>>(
      ACTIVATION_STORAGE_KEY,
      {}
    );
  }

  private saveActivationMap(map: Record<string, IdentityActivationSettings>): void {
    this.writeStore(ACTIVATION_STORAGE_KEY, map);
  }

  private loadCounters(): Record<string, IdentityCounterRecord> {
    return this.readStore<Record<string, IdentityCounterRecord>>(COUNTERS_STORAGE_KEY, {});
  }

  private saveCounters(counters: Record<string, IdentityCounterRecord>): void {
    this.writeStore(COUNTERS_STORAGE_KEY, counters);
  }

  public ensureSchoolMapping(
    schoolId: TenantId,
    schoolName: string,
    preferredPrefix?: string
  ): SchoolIdentityMapping {
    const mappings = this.loadMappings();
    const existing = mappings[schoolId];
    if (existing) {
      if (schoolName && existing.schoolName !== schoolName) {
        existing.schoolName = schoolName;
        existing.updatedAt = new Date().toISOString();
        mappings[schoolId] = existing;
        this.saveMappings(mappings);
      }
      return existing;
    }

    const usedPrefixes = new Set(Object.values(mappings).map((m) => m.prefix.toUpperCase()));
    const cleanPreferred = preferredPrefix
      ? preferredPrefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3)
      : '';

    const prefix =
      cleanPreferred.length === 3 && !usedPrefixes.has(cleanPreferred)
        ? cleanPreferred
        : deriveThreeLetterSchoolPrefix(schoolName, usedPrefixes);

    const now = new Date().toISOString();
    const created: SchoolIdentityMapping = {
      schoolId,
      schoolName,
      prefix,
      createdAt: now,
      updatedAt: now,
    };
    mappings[schoolId] = created;
    this.saveMappings(mappings);
    return created;
  }

  public getSchoolPrefix(schoolId: TenantId, schoolName: string): string {
    return this.ensureSchoolMapping(schoolId, schoolName).prefix;
  }

  public getActivationSettings(
    schoolId: TenantId,
    schoolName = schoolId
  ): IdentityActivationSettings {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const map = this.loadActivationMap();
    const existing = map[schoolId];
    if (existing) {
      return {
        ...existing,
        studentIdPrefix: existing.studentIdPrefix || mapping.studentPrefix || mapping.prefix,
        teacherIdPrefix: existing.teacherIdPrefix || mapping.teacherPrefix || `${mapping.prefix}-STF`,
        oosIdPrefix: existing.oosIdPrefix || mapping.oosPrefix || `${mapping.prefix}-OOS`,
        schoolAdminIdPrefix: existing.schoolAdminIdPrefix || mapping.schoolAdminPrefix || `ADM-${mapping.prefix}`,
        schoolName: schoolName || existing.schoolName,
      };
    }

    const defaults: IdentityActivationSettings = {
      tenantId: schoolId,
      schoolName: schoolName || mapping.schoolName,
      studentIdPrefix: mapping.studentPrefix || mapping.prefix,
      teacherIdPrefix: mapping.teacherPrefix || `${mapping.prefix}-STF`,
      oosIdPrefix: mapping.oosPrefix || `${mapping.prefix}-OOS`,
      schoolAdminIdPrefix: mapping.schoolAdminPrefix || `ADM-${mapping.prefix}`,
      teacherRegistrationEnabled: true,
      studentRegistrationEnabled: true,
      updatedAt: new Date().toISOString(),
    };
    map[schoolId] = defaults;
    this.saveActivationMap(map);
    return defaults;
  }

  public setActivationSettings(
    schoolId: TenantId,
    schoolName: string,
    updates: {
      teacherRegistrationEnabled?: boolean;
      studentRegistrationEnabled?: boolean;
      studentIdPrefix?: string;
      teacherIdPrefix?: string;
      oosIdPrefix?: string;
      schoolAdminIdPrefix?: string;
      studentStartSerial?: number;
      teacherStartSerial?: number;
      oosStartSerial?: number;
      schoolAdminStartSerial?: number;
      uidConfigUpdatedBy?: string;
      adminUidUpdatedBy?: string;
    },
    updatedBy?: string
  ): IdentityActivationSettings {
    const current = this.getActivationSettings(schoolId, schoolName);
    const next: IdentityActivationSettings = {
      ...current,
      schoolName: schoolName || current.schoolName,
      teacherRegistrationEnabled:
        updates.teacherRegistrationEnabled !== undefined
          ? Boolean(updates.teacherRegistrationEnabled)
          : current.teacherRegistrationEnabled,
      studentRegistrationEnabled:
        updates.studentRegistrationEnabled !== undefined
          ? Boolean(updates.studentRegistrationEnabled)
          : current.studentRegistrationEnabled,
      studentIdPrefix: updates.studentIdPrefix
        ? sanitizeUidPrefix(updates.studentIdPrefix, current.studentIdPrefix, true)
        : current.studentIdPrefix,
      teacherIdPrefix: updates.teacherIdPrefix
        ? sanitizeUidPrefix(updates.teacherIdPrefix, current.teacherIdPrefix || 'STF', true)
        : current.teacherIdPrefix,
      oosIdPrefix: updates.oosIdPrefix
        ? sanitizeUidPrefix(updates.oosIdPrefix, current.oosIdPrefix || 'OOS', true)
        : current.oosIdPrefix,
      schoolAdminIdPrefix: updates.schoolAdminIdPrefix
        ? sanitizeUidPrefix(updates.schoolAdminIdPrefix, current.schoolAdminIdPrefix || 'ADM', true)
        : current.schoolAdminIdPrefix,
      studentStartSerial:
        updates.studentStartSerial !== undefined ? updates.studentStartSerial : current.studentStartSerial,
      teacherStartSerial:
        updates.teacherStartSerial !== undefined ? updates.teacherStartSerial : current.teacherStartSerial,
      oosStartSerial:
        updates.oosStartSerial !== undefined ? updates.oosStartSerial : current.oosStartSerial,
      schoolAdminStartSerial:
        updates.schoolAdminStartSerial !== undefined ? updates.schoolAdminStartSerial : current.schoolAdminStartSerial,
      uidConfigUpdatedBy: updates.uidConfigUpdatedBy || current.uidConfigUpdatedBy,
      adminUidUpdatedBy: updates.adminUidUpdatedBy || current.adminUidUpdatedBy,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy || current.updatedBy,
    };
    const map = this.loadActivationMap();
    map[schoolId] = next;
    this.saveActivationMap(map);
    return next;
  }

  public peekNextTeacherId(
    existingIds: string[] = [],
    year = new Date().getFullYear(),
    schoolId?: TenantId,
    schoolName?: string
  ): string {
    const mapping = schoolId ? this.ensureSchoolMapping(schoolId, schoolName || schoolId) : null;
    const scopeKey = schoolId || 'global';
    const counters = this.loadCounters();
    const key = `teacher:${scopeKey}:${year}`;
    const stored = counters[key]?.lastSerial ?? 0;
    let maxSerial = stored;
    for (const id of existingIds) {
      maxSerial = Math.max(maxSerial, parseTeacherIdSerial(id, year, mapping?.prefix));
    }
    return formatTeacherId(year, maxSerial + 1, mapping?.prefix);
  }

  public async allocateNextTeacherId(
    existingIdsProvider: () => Promise<string[]> | string[],
    year = new Date().getFullYear(),
    schoolId?: TenantId,
    schoolName?: string
  ): Promise<string> {
    const mapping = schoolId ? this.ensureSchoolMapping(schoolId, schoolName || schoolId) : null;
    const scopeKey = schoolId || 'global';
    const lockKey = `teacher:${scopeKey}:${year}`;
    return this.withMutex(lockKey, async () => {
      const existingIds = await existingIdsProvider();
      const counters = this.loadCounters();
      let maxSerial = counters[lockKey]?.lastSerial ?? 0;
      const usedSet = new Set(existingIds.map((id) => id.trim().toUpperCase()));
      for (const id of existingIds) {
        maxSerial = Math.max(maxSerial, parseTeacherIdSerial(id, year, mapping?.prefix));
      }
      let nextSerial = maxSerial + 1;
      let candidate = formatTeacherId(year, nextSerial, mapping?.prefix);
      while (usedSet.has(candidate.toUpperCase())) {
        nextSerial += 1;
        candidate = formatTeacherId(year, nextSerial, mapping?.prefix);
      }
      counters[lockKey] = {
        counterType: 'teacher',
        scopeKey,
        year,
        prefix: mapping ? `${mapping.prefix}-STF` : 'Staff',
        lastSerial: nextSerial,
        updatedAt: new Date().toISOString(),
      };
      this.saveCounters(counters);
      return candidate;
    });
  }

  public peekNextStudentId(
    schoolId: TenantId,
    schoolName: string,
    existingIds: string[] = [],
    year = new Date().getFullYear()
  ): string {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const counters = this.loadCounters();
    const key = `student:${schoolId}:${year}`;
    let maxSerial = counters[key]?.lastSerial ?? 0;
    for (const id of existingIds) {
      maxSerial = Math.max(maxSerial, parseStudentIdSerial(id, mapping.prefix, year));
    }
    return formatStudentId(mapping.prefix, year, maxSerial + 1);
  }

  public async allocateNextStudentId(
    schoolId: TenantId,
    schoolName: string,
    existingIdsProvider: () => Promise<string[]> | string[],
    year = new Date().getFullYear()
  ): Promise<string> {
    return this.withMutex(`student:${schoolId}:${year}`, async () => {
      const mapping = this.ensureSchoolMapping(schoolId, schoolName);
      const existingIds = await existingIdsProvider();
      const counters = this.loadCounters();
      const key = `student:${schoolId}:${year}`;
      let maxSerial = counters[key]?.lastSerial ?? 0;
      const usedSet = new Set(existingIds.map((id) => id.trim().toUpperCase()));
      for (const id of existingIds) {
        maxSerial = Math.max(maxSerial, parseStudentIdSerial(id, mapping.prefix, year));
      }
      let nextSerial = maxSerial + 1;
      let candidate = formatStudentId(mapping.prefix, year, nextSerial);
      while (usedSet.has(candidate.toUpperCase())) {
        nextSerial += 1;
        candidate = formatStudentId(mapping.prefix, year, nextSerial);
      }
      counters[key] = {
        counterType: 'student',
        scopeKey: schoolId,
        year,
        prefix: mapping.prefix,
        lastSerial: nextSerial,
        updatedAt: new Date().toISOString(),
      };
      this.saveCounters(counters);
      return candidate;
    });
  }
}

export const universalIdentityEngine = UniversalIdentityEngine.getInstance();
