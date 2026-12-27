/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools — Authoritative Server Identity & Account Provisioning Service
 * Command: M2-SCHOOLS-IDENTITY-ENGINE-UPGRADE-001
 *
 * Manages concurrency-safe sequential ID generation, school prefix collision
 * mappings, registration activation flags, and PostgreSQL transactional counter
 * persistence (with zero-dependency fallback when PG is unconfigured).
 */

import { eq, and, sql } from 'drizzle-orm';
import { getDb, schema } from '../db/index.ts';
import {
  DEFAULT_INITIAL_PASSWORD,
  IdentityCounterType,
  deriveThreeLetterSchoolPrefix,
  formatOosId,
  formatSchoolAdminId,
  formatStudentId,
  formatSuperAdminId,
  formatTeacherId,
  parseOosIdSerial,
  parseRoleAdminIdSerial,
  parseStudentIdSerial,
  parseTeacherIdSerial,
  sanitizeUidPrefix,
} from '../core/identity-engine.ts';
import { IdentityActivationSettings, SchoolIdentityMapping } from '../core/types.ts';

interface CounterState {
  counterType: IdentityCounterType;
  scopeKey: string;
  year: number;
  prefix: string;
  lastSerial: number;
  updatedAt: string;
}

export class ServerIdentityService {
  private static instance: ServerIdentityService | null = null;

  private schoolMappings: Map<string, SchoolIdentityMapping> = new Map();
  private activationSettings: Map<string, IdentityActivationSettings> = new Map();
  private counters: Map<string, CounterState> = new Map();
  private mutexChains: Map<string, Promise<void>> = new Map();

  private constructor() {
    // Seed initial baseline school prefix mappings safely
    this.ensureSchoolMapping('apex-high', 'Apex High School');
    this.ensureSchoolMapping('summit-prep', 'Summit Preparatory School');
    this.ensureSchoolMapping('horizons-stem', 'New Horizons STEM Academy');
  }

  public static getInstance(): ServerIdentityService {
    if (!ServerIdentityService.instance) {
      ServerIdentityService.instance = new ServerIdentityService();
    }
    return ServerIdentityService.instance;
  }

  private async withMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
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

  public getDefaultInitialPassword(): string {
    return DEFAULT_INITIAL_PASSWORD;
  }

  /**
   * Resolves or creates a unique collision-safe 3-letter uppercase school prefix.
   * Persisted permanently so existing Student IDs never shift.
   */
  public ensureSchoolMapping(
    schoolId: string,
    schoolName: string,
    preferredPrefix?: string
  ): SchoolIdentityMapping {
    const cleanId = String(schoolId || '').trim();
    const existing = this.schoolMappings.get(cleanId);
    if (existing) {
      if (schoolName && existing.schoolName !== schoolName) {
        existing.schoolName = schoolName;
        existing.updatedAt = new Date().toISOString();
        this.schoolMappings.set(cleanId, existing);
      }
      return existing;
    }

    const usedPrefixes = new Set(
      Array.from(this.schoolMappings.values()).map((m) => m.prefix.toUpperCase())
    );
    const cleanPreferred = preferredPrefix
      ? preferredPrefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3)
      : '';

    const prefix =
      cleanPreferred.length === 3 && !usedPrefixes.has(cleanPreferred)
        ? cleanPreferred
        : deriveThreeLetterSchoolPrefix(schoolName || cleanId, usedPrefixes);

    const now = new Date().toISOString();
    const mapping: SchoolIdentityMapping = {
      schoolId: cleanId,
      schoolName: schoolName || cleanId,
      prefix,
      createdAt: now,
      updatedAt: now,
    };
    this.schoolMappings.set(cleanId, mapping);

    // Best-effort DB persistence when PG is configured
    const db = getDb();
    if (db) {
      db.insert(schema.schoolIdentityMappings)
        .values({
          id: `map-${cleanId}`,
          schoolId: cleanId,
          schoolName: mapping.schoolName,
          prefix: mapping.prefix,
        })
        .onConflictDoNothing()
        .catch(() => {});
    }

    if (!this.activationSettings.has(cleanId)) {
      this.activationSettings.set(cleanId, {
        tenantId: cleanId,
        schoolName: mapping.schoolName,
        studentIdPrefix: mapping.prefix,
        teacherRegistrationEnabled: true,
        studentRegistrationEnabled: true,
        updatedAt: now,
      });
    }

    return mapping;
  }

  public getSchoolPrefix(schoolId: string, schoolName?: string): string {
    return this.ensureSchoolMapping(schoolId, schoolName || schoolId).prefix;
  }

  public getAllSchoolMappings(): SchoolIdentityMapping[] {
    return Array.from(this.schoolMappings.values());
  }

  public getActivationSettings(
    schoolId: string,
    schoolName?: string
  ): IdentityActivationSettings {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName || schoolId);
    const current = this.activationSettings.get(schoolId);
    if (current) {
      return {
        ...current,
        schoolName: schoolName || current.schoolName,
        studentIdPrefix: current.studentIdPrefix || mapping.studentPrefix || mapping.prefix,
        teacherIdPrefix: current.teacherIdPrefix || mapping.teacherPrefix || `${mapping.prefix}-STF`,
        oosIdPrefix: current.oosIdPrefix || mapping.oosPrefix || `${mapping.prefix}-OOS`,
        schoolAdminIdPrefix: current.schoolAdminIdPrefix || mapping.schoolAdminPrefix || `ADM-${mapping.prefix}`,
      };
    }

    const created: IdentityActivationSettings = {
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
    this.activationSettings.set(schoolId, created);
    return created;
  }

  /**
   * SUPER ADMIN ONLY: Registers/updates the School Admin UID prefix & optional starting serial floor.
   */
  public configureSchoolAdminUid(
    schoolId: string,
    schoolName: string,
    config: { schoolAdminPrefix?: string; startSerial?: number },
    actorName: string
  ): { settings: IdentityActivationSettings; nextAdminUidPreview: string } {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const current = this.getActivationSettings(schoolId, schoolName);
    const year = new Date().getFullYear();

    const nextAdminPrefix = config.schoolAdminPrefix
      ? sanitizeUidPrefix(config.schoolAdminPrefix, `ADM-${mapping.prefix}`, true)
      : current.schoolAdminIdPrefix || `ADM-${mapping.prefix}`;

    const cleanStart =
      typeof config.startSerial === 'number' && Number.isFinite(config.startSerial) && config.startSerial >= 1
        ? Math.floor(config.startSerial)
        : undefined;

    mapping.schoolAdminPrefix = nextAdminPrefix;
    mapping.updatedAt = new Date().toISOString();
    this.schoolMappings.set(schoolId, mapping);

    if (cleanStart !== undefined) {
      const key = this.getCounterKey('school_admin', schoolId, year);
      this.counters.set(key, {
        counterType: 'school_admin',
        scopeKey: schoolId,
        year,
        prefix: nextAdminPrefix,
        lastSerial: Math.max(0, cleanStart - 1),
        updatedAt: new Date().toISOString(),
      });
    }

    const updated: IdentityActivationSettings = {
      ...current,
      schoolName: schoolName || current.schoolName,
      schoolAdminIdPrefix: nextAdminPrefix,
      schoolAdminStartSerial: cleanStart ?? current.schoolAdminStartSerial,
      adminUidUpdatedBy: actorName,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.activationSettings.set(schoolId, updated);

    const key = this.getCounterKey('school_admin', schoolId, year);
    const nextSerial = (this.counters.get(key)?.lastSerial ?? 0) + 1;
    return {
      settings: updated,
      nextAdminUidPreview: formatSchoolAdminId(nextAdminPrefix, year, nextSerial, true),
    };
  }

  /**
   * SCHOOL ADMIN ONLY: Registers/updates their school's Teacher, Student, and School OOS UID prefixes and starting serial floors.
   */
  public configureStaffAndStudentUids(
    schoolId: string,
    schoolName: string,
    config: {
      teacherIdPrefix?: string;
      studentIdPrefix?: string;
      oosIdPrefix?: string;
      teacherStartSerial?: number;
      studentStartSerial?: number;
      oosStartSerial?: number;
    },
    actorName: string
  ): {
    settings: IdentityActivationSettings;
    nextTeacherUidPreview: string;
    nextStudentUidPreview: string;
    nextOosUidPreview: string;
  } {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const current = this.getActivationSettings(schoolId, schoolName);
    const year = new Date().getFullYear();

    const nextStudentPrefix = config.studentIdPrefix
      ? sanitizeUidPrefix(config.studentIdPrefix, mapping.prefix, true)
      : current.studentIdPrefix || mapping.prefix;

    const nextTeacherPrefix = config.teacherIdPrefix
      ? sanitizeUidPrefix(config.teacherIdPrefix, `${mapping.prefix}-STF`, true)
      : current.teacherIdPrefix || `${mapping.prefix}-STF`;

    const nextOosPrefix = config.oosIdPrefix
      ? sanitizeUidPrefix(config.oosIdPrefix, `${mapping.prefix}-OOS`, true)
      : current.oosIdPrefix || `${mapping.prefix}-OOS`;

    const studentStart =
      typeof config.studentStartSerial === 'number' && Number.isFinite(config.studentStartSerial) && config.studentStartSerial >= 1
        ? Math.floor(config.studentStartSerial)
        : undefined;

    const teacherStart =
      typeof config.teacherStartSerial === 'number' && Number.isFinite(config.teacherStartSerial) && config.teacherStartSerial >= 1
        ? Math.floor(config.teacherStartSerial)
        : undefined;

    const oosStart =
      typeof config.oosStartSerial === 'number' && Number.isFinite(config.oosStartSerial) && config.oosStartSerial >= 1
        ? Math.floor(config.oosStartSerial)
        : undefined;

    mapping.studentPrefix = nextStudentPrefix;
    mapping.teacherPrefix = nextTeacherPrefix;
    mapping.oosPrefix = nextOosPrefix;
    mapping.updatedAt = new Date().toISOString();
    this.schoolMappings.set(schoolId, mapping);

    if (studentStart !== undefined) {
      const sKey = this.getCounterKey('student', schoolId, year);
      this.counters.set(sKey, {
        counterType: 'student',
        scopeKey: schoolId,
        year,
        prefix: nextStudentPrefix,
        lastSerial: Math.max(0, studentStart - 1),
        updatedAt: new Date().toISOString(),
      });
    }

    if (teacherStart !== undefined) {
      const tKey = this.getCounterKey('teacher', schoolId, year);
      this.counters.set(tKey, {
        counterType: 'teacher',
        scopeKey: schoolId,
        year,
        prefix: nextTeacherPrefix,
        lastSerial: Math.max(0, teacherStart - 1),
        updatedAt: new Date().toISOString(),
      });
    }

    if (oosStart !== undefined) {
      const oKey = this.getCounterKey('school_oos', schoolId, year);
      this.counters.set(oKey, {
        counterType: 'school_oos',
        scopeKey: schoolId,
        year,
        prefix: nextOosPrefix,
        lastSerial: Math.max(0, oosStart - 1),
        updatedAt: new Date().toISOString(),
      });
    }

    const updated: IdentityActivationSettings = {
      ...current,
      schoolName: schoolName || current.schoolName,
      studentIdPrefix: nextStudentPrefix,
      teacherIdPrefix: nextTeacherPrefix,
      oosIdPrefix: nextOosPrefix,
      studentStartSerial: studentStart ?? current.studentStartSerial,
      teacherStartSerial: teacherStart ?? current.teacherStartSerial,
      oosStartSerial: oosStart ?? current.oosStartSerial,
      uidConfigUpdatedBy: actorName,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.activationSettings.set(schoolId, updated);

    const sNext = (this.counters.get(this.getCounterKey('student', schoolId, year))?.lastSerial ?? 0) + 1;
    const tNext = (this.counters.get(this.getCounterKey('teacher', schoolId, year))?.lastSerial ?? 0) + 1;
    const oNext = (this.counters.get(this.getCounterKey('school_oos', schoolId, year))?.lastSerial ?? 0) + 1;
    return {
      settings: updated,
      nextTeacherUidPreview: formatTeacherId(year, tNext, nextTeacherPrefix),
      nextStudentUidPreview: formatStudentId(nextStudentPrefix, year, sNext),
      nextOosUidPreview: formatOosId(nextOosPrefix, year, oNext),
    };
  }

  public updateActivationSettings(
    schoolId: string,
    schoolName: string,
    updates: {
      teacherRegistrationEnabled?: boolean;
      studentRegistrationEnabled?: boolean;
    },
    actorName: string
  ): {
    previous: IdentityActivationSettings;
    current: IdentityActivationSettings;
  } {
    const previous = this.getActivationSettings(schoolId, schoolName);
    const current: IdentityActivationSettings = {
      ...previous,
      schoolName: schoolName || previous.schoolName,
      teacherRegistrationEnabled:
        updates.teacherRegistrationEnabled !== undefined
          ? Boolean(updates.teacherRegistrationEnabled)
          : previous.teacherRegistrationEnabled,
      studentRegistrationEnabled:
        updates.studentRegistrationEnabled !== undefined
          ? Boolean(updates.studentRegistrationEnabled)
          : previous.studentRegistrationEnabled,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    };
    this.activationSettings.set(schoolId, current);

    const db = getDb();
    if (db) {
      db.update(schema.schoolConfigurations)
        .set({
          teacherRegistrationEnabled: current.teacherRegistrationEnabled,
          studentRegistrationEnabled: current.studentRegistrationEnabled,
          studentIdPrefix: current.studentIdPrefix,
          updatedAt: new Date(),
        })
        .where(eq(schema.schoolConfigurations.schoolId, schoolId))
        .catch(() => {});
    }

    return { previous, current };
  }

  private getCounterKey(type: IdentityCounterType, scopeKey: string, year: number): string {
    return `${type}:${scopeKey}:${year}`;
  }

  private async persistCounterInDb(
    type: IdentityCounterType,
    scopeKey: string,
    year: number,
    prefix: string,
    minSerialFloor: number
  ): Promise<number | null> {
    const db = getDb();
    if (!db) return null;

    try {
      return await db.transaction(async (tx: any) => {
        const counterId = `cnt-${type}-${scopeKey}-${year}`;
        const rows = await tx
          .select()
          .from(schema.identitySerialCounters)
          .where(
            and(
              eq(schema.identitySerialCounters.counterType, type),
              eq(schema.identitySerialCounters.scopeKey, scopeKey),
              eq(schema.identitySerialCounters.year, year)
            )
          );

        const currentDbSerial = rows.length > 0 ? Number(rows[0].lastSerial || 0) : 0;
        const nextSerial = Math.max(currentDbSerial, minSerialFloor) + 1;

        if (rows.length === 0) {
          await tx.insert(schema.identitySerialCounters).values({
            id: counterId,
            counterType: type,
            scopeKey,
            year,
            prefix,
            lastSerial: nextSerial,
            updatedAt: new Date(),
          });
        } else {
          await tx
            .update(schema.identitySerialCounters)
            .set({
              lastSerial: sql`GREATEST(${schema.identitySerialCounters.lastSerial}, ${minSerialFloor}) + 1`,
              updatedAt: new Date(),
            })
            .where(eq(schema.identitySerialCounters.id, rows[0].id));
        }
        return nextSerial;
      });
    } catch {
      return null;
    }
  }

  /**
   * Preview next sequential per-school Teacher ID ({SCH}-STF-YEAR-001) without consuming the counter.
   */
  public async peekNextTeacherId(
    existingIdsProvider: () => Promise<string[]> | string[],
    year = new Date().getFullYear(),
    schoolId?: string,
    schoolName?: string
  ): Promise<string> {
    const mapping = schoolId ? this.ensureSchoolMapping(schoolId, schoolName || schoolId) : null;
    const effectivePrefix = mapping ? mapping.teacherPrefix || `${mapping.prefix}-STF` : undefined;
    const scopeKey = schoolId || 'global';
    const existingIds = await existingIdsProvider();
    const key = this.getCounterKey('teacher', scopeKey, year);
    let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
    const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
    for (const id of existingIds) {
      maxSerial = Math.max(maxSerial, parseTeacherIdSerial(id, year, effectivePrefix));
    }
    let nextSerial = maxSerial + 1;
    let candidate = formatTeacherId(year, nextSerial, effectivePrefix);
    while (usedSet.has(candidate.toUpperCase())) {
      nextSerial += 1;
      candidate = formatTeacherId(year, nextSerial, effectivePrefix);
    }
    return candidate;
  }

  /**
   * Atomically allocates the next sequential per-school Teacher ID ({SCH}-STF-YEAR-001 or custom registered prefix).
   * Concurrency-safe across simultaneous registrations and never reuses deleted IDs.
   */
  public async allocateNextTeacherId(
    existingIdsProvider: () => Promise<string[]> | string[],
    year = new Date().getFullYear(),
    schoolId?: string,
    schoolName?: string
  ): Promise<string> {
    const mapping = schoolId ? this.ensureSchoolMapping(schoolId, schoolName || schoolId) : null;
    const scopeKey = schoolId || 'global';
    const prefixLabel = mapping ? mapping.teacherPrefix || `${mapping.prefix}-STF` : 'Staff';
    const key = this.getCounterKey('teacher', scopeKey, year);
    return this.withMutex(key, async () => {
      const existingIds = await existingIdsProvider();
      let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
      const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
      for (const id of existingIds) {
        maxSerial = Math.max(maxSerial, parseTeacherIdSerial(id, year, mapping ? prefixLabel : undefined));
      }

      const dbSerial = await this.persistCounterInDb('teacher', scopeKey, year, prefixLabel, maxSerial);
      let nextSerial = dbSerial ?? maxSerial + 1;
      let candidate = formatTeacherId(year, nextSerial, mapping ? prefixLabel : undefined);
      while (usedSet.has(candidate.toUpperCase())) {
        nextSerial += 1;
        candidate = formatTeacherId(year, nextSerial, mapping ? prefixLabel : undefined);
      }

      this.counters.set(key, {
        counterType: 'teacher',
        scopeKey,
        year,
        prefix: prefixLabel,
        lastSerial: nextSerial,
        updatedAt: new Date().toISOString(),
      });

      return candidate;
    });
  }

  /**
   * Preview next sequential Student ID (SCH-YEAR-001 or custom registered prefix) without consuming the counter.
   */
  public async peekNextStudentId(
    schoolId: string,
    schoolName: string,
    existingIdsProvider: () => Promise<string[]> | string[],
    year = new Date().getFullYear()
  ): Promise<{ studentId: string; schoolPrefix: string }> {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const effectivePrefix = mapping.studentPrefix || mapping.prefix;
    const existingIds = await existingIdsProvider();
    const key = this.getCounterKey('student', schoolId, year);
    let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
    const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
    for (const id of existingIds) {
      maxSerial = Math.max(maxSerial, parseStudentIdSerial(id, effectivePrefix, year));
    }
    let nextSerial = maxSerial + 1;
    let candidate = formatStudentId(effectivePrefix, year, nextSerial);
    while (usedSet.has(candidate.toUpperCase())) {
      nextSerial += 1;
      candidate = formatStudentId(effectivePrefix, year, nextSerial);
    }
    return { studentId: candidate, schoolPrefix: effectivePrefix };
  }

  /**
   * Atomically allocates the next sequential Student ID (SCH-YEAR-001 or custom registered prefix) for the target school.
   * Concurrency-safe and preserves historical IDs permanently across years.
   */
  public async allocateNextStudentId(
    schoolId: string,
    schoolName: string,
    existingIdsProvider: () => Promise<string[]> | string[],
    year = new Date().getFullYear()
  ): Promise<{ studentId: string; schoolPrefix: string }> {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const effectivePrefix = mapping.studentPrefix || mapping.prefix;
    const key = this.getCounterKey('student', schoolId, year);
    return this.withMutex(key, async () => {
      const existingIds = await existingIdsProvider();
      let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
      const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
      for (const id of existingIds) {
        maxSerial = Math.max(maxSerial, parseStudentIdSerial(id, effectivePrefix, year));
      }

      const dbSerial = await this.persistCounterInDb(
        'student',
        schoolId,
        year,
        effectivePrefix,
        maxSerial
      );
      let nextSerial = dbSerial ?? maxSerial + 1;
      let candidate = formatStudentId(effectivePrefix, year, nextSerial);
      while (usedSet.has(candidate.toUpperCase())) {
        nextSerial += 1;
        candidate = formatStudentId(effectivePrefix, year, nextSerial);
      }

      this.counters.set(key, {
        counterType: 'student',
        scopeKey: schoolId,
        year,
        prefix: effectivePrefix,
        lastSerial: nextSerial,
        updatedAt: new Date().toISOString(),
      });

      return { studentId: candidate, schoolPrefix: effectivePrefix };
    });
  }

  /**
   * Preview next sequential per-school School OOS ID ({SCH}-OOS-YEAR-001 or custom registered prefix).
   */
  public async peekNextOosId(
    schoolId: string,
    schoolName: string,
    existingIdsProvider: () => Promise<string[]> | string[],
    year = new Date().getFullYear()
  ): Promise<{ oosId: string; oosPrefix: string }> {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const effectivePrefix = mapping.oosPrefix || `${mapping.prefix}-OOS`;
    const existingIds = await existingIdsProvider();
    const key = this.getCounterKey('school_oos', schoolId, year);
    let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
    const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
    for (const id of existingIds) {
      maxSerial = Math.max(maxSerial, parseOosIdSerial(id, effectivePrefix, year));
    }
    let nextSerial = maxSerial + 1;
    let candidate = formatOosId(effectivePrefix, year, nextSerial);
    while (usedSet.has(candidate.toUpperCase())) {
      nextSerial += 1;
      candidate = formatOosId(effectivePrefix, year, nextSerial);
    }
    return { oosId: candidate, oosPrefix: effectivePrefix };
  }

  /**
   * Atomically allocates the next sequential per-school School OOS ID ({SCH}-OOS-YEAR-001 or custom registered prefix).
   */
  public async allocateNextOosId(
    schoolId: string,
    schoolName: string,
    existingIdsProvider: () => Promise<string[]> | string[],
    year = new Date().getFullYear()
  ): Promise<{ oosId: string; oosPrefix: string }> {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const effectivePrefix = mapping.oosPrefix || `${mapping.prefix}-OOS`;
    const key = this.getCounterKey('school_oos', schoolId, year);
    return this.withMutex(key, async () => {
      const existingIds = await existingIdsProvider();
      let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
      const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
      for (const id of existingIds) {
        maxSerial = Math.max(maxSerial, parseOosIdSerial(id, effectivePrefix, year));
      }
      const dbSerial = await this.persistCounterInDb('school_oos', schoolId, year, effectivePrefix, maxSerial);
      let nextSerial = dbSerial ?? maxSerial + 1;
      let candidate = formatOosId(effectivePrefix, year, nextSerial);
      while (usedSet.has(candidate.toUpperCase())) {
        nextSerial += 1;
        candidate = formatOosId(effectivePrefix, year, nextSerial);
      }
      this.counters.set(key, {
        counterType: 'school_oos',
        scopeKey: schoolId,
        year,
        prefix: effectivePrefix,
        lastSerial: nextSerial,
        updatedAt: new Date().toISOString(),
      });
      return { oosId: candidate, oosPrefix: effectivePrefix };
    });
  }

  /**
   * Preview next sequential School Admin Role ID without consuming the counter.
   */
  public peekNextSchoolAdminId(
    schoolId: string,
    schoolName: string,
    existingIds: string[] = [],
    year = new Date().getFullYear()
  ): { adminId: string; schoolAdminPrefix: string } {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const key = this.getCounterKey('school_admin', schoolId, year);
    let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
    const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
    const lead = mapping.schoolAdminPrefix || `ADM-${mapping.prefix}`;
    for (const id of existingIds) {
      maxSerial = Math.max(maxSerial, parseRoleAdminIdSerial(id, lead, year));
    }
    let nextSerial = maxSerial + 1;
    let candidate = formatSchoolAdminId(lead, year, nextSerial, true);
    while (usedSet.has(candidate.toUpperCase())) {
      nextSerial += 1;
      candidate = formatSchoolAdminId(lead, year, nextSerial, true);
    }
    return { adminId: candidate, schoolAdminPrefix: lead };
  }

  /**
   * Allocates sequential School Admin Role ID (ADM-SCH-YEAR-001 or Super Admin registered prefix).
   */
  public allocateSchoolAdminIdSync(
    schoolId: string,
    schoolName: string,
    existingIds: string[] = [],
    year = new Date().getFullYear()
  ): string {
    const mapping = this.ensureSchoolMapping(schoolId, schoolName);
    const key = this.getCounterKey('school_admin', schoolId, year);
    let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
    const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
    const lead = mapping.schoolAdminPrefix || `ADM-${mapping.prefix}`;
    for (const id of existingIds) {
      maxSerial = Math.max(maxSerial, parseRoleAdminIdSerial(id, lead, year));
    }
    let nextSerial = maxSerial + 1;
    let candidate = formatSchoolAdminId(lead, year, nextSerial, true);
    while (usedSet.has(candidate.toUpperCase())) {
      nextSerial += 1;
      candidate = formatSchoolAdminId(lead, year, nextSerial, true);
    }
    this.counters.set(key, {
      counterType: 'school_admin',
      scopeKey: schoolId,
      year,
      prefix: lead,
      lastSerial: nextSerial,
      updatedAt: new Date().toISOString(),
    });
    return candidate;
  }

  /**
   * Allocates sequential Super Admin Role ID (SUP-YEAR-001).
   */
  public allocateSuperAdminIdSync(
    existingIds: string[] = [],
    year = new Date().getFullYear()
  ): string {
    const key = this.getCounterKey('super_admin', 'global', year);
    let maxSerial = this.counters.get(key)?.lastSerial ?? 0;
    const usedSet = new Set(existingIds.map((id) => String(id || '').trim().toUpperCase()));
    for (const id of existingIds) {
      maxSerial = Math.max(maxSerial, parseRoleAdminIdSerial(id, 'SUP', year));
    }
    let nextSerial = maxSerial + 1;
    let candidate = formatSuperAdminId(year, nextSerial);
    while (usedSet.has(candidate.toUpperCase())) {
      nextSerial += 1;
      candidate = formatSuperAdminId(year, nextSerial);
    }
    this.counters.set(key, {
      counterType: 'super_admin',
      scopeKey: 'global',
      year,
      prefix: 'SUP',
      lastSerial: nextSerial,
      updatedAt: new Date().toISOString(),
    });
    return candidate;
  }
}

export const serverIdentityService = ServerIdentityService.getInstance();
