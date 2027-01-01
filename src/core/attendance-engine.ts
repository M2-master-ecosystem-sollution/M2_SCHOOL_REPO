/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools - Daily Student Attendance & Roll-Call Engine
 * Supports per-class daily roll call, tenant isolation, RBAC enforcement,
 * automatic attendance percentage summaries, and offline-resilient persistence.
 */

import { TenantId, UserRole, UserSession } from './types';
import { OfflineFirstEngine, resolveConflict } from './offline-engine';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface DailyAttendanceEntry {
  id: string;
  tenantId: TenantId;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  classLevel: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note?: string;
  markedById: string;
  markedByName: string;
  markedAt: string;
}

export interface StudentAttendanceSummary {
  studentId: string;
  totalDays: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  excusedDays: number;
  attendanceRate: number; // 0-100
}

const ATTENDANCE_WRITE_ROLES: UserRole[] = ['school_admin', 'head_teacher', 'teacher'];
const ATTENDANCE_READ_ROLES: UserRole[] = [
  'super_admin',
  'school_admin',
  'head_teacher',
  'teacher',
  'registrar',
  'clerk',
  'student',
];

export class DailyAttendanceEngine {
  private static instance: DailyAttendanceEngine;
  private store: Map<TenantId, DailyAttendanceEntry[]> = new Map();
  private listeners: Set<() => void> = new Set();

  private constructor() {}

  public static getInstance(): DailyAttendanceEngine {
    if (!DailyAttendanceEngine.instance) {
      DailyAttendanceEngine.instance = new DailyAttendanceEngine();
    }
    return DailyAttendanceEngine.instance;
  }

  private getStorageKey(tenantId: TenantId): string {
    return `m2_daily_attendance_${tenantId}`;
  }

  private loadFromStorage(tenantId: TenantId): DailyAttendanceEntry[] {
    if (this.store.has(tenantId)) {
      return this.store.get(tenantId) || [];
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(this.getStorageKey(tenantId));
        if (raw) {
          const parsed = JSON.parse(raw) as DailyAttendanceEntry[];
          if (Array.isArray(parsed)) {
            this.store.set(tenantId, parsed);
            return parsed;
          }
        }
      } catch {
        // Ignore corrupt cache
      }
    }
    this.store.set(tenantId, []);
    return [];
  }

  private saveToStorage(tenantId: TenantId, entries: DailyAttendanceEntry[]): void {
    this.store.set(tenantId, entries);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(this.getStorageKey(tenantId), JSON.stringify(entries));
      } catch {
        // Ignore storage quota overflow
      }
    }
    this.listeners.forEach((fn) => fn());
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public canMarkAttendance(session: UserSession | null): boolean {
    if (!session) return false;
    return ATTENDANCE_WRITE_ROLES.includes(session.role);
  }

  public getTenantEntries(
    tenantId: TenantId,
    session: UserSession | null,
    filter?: { date?: string; classLevel?: string; studentId?: string }
  ): DailyAttendanceEntry[] {
    if (!session || !ATTENDANCE_READ_ROLES.includes(session.role)) {
      return [];
    }
    if (session.role !== 'super_admin' && !session.allowedTenantIds.includes(tenantId)) {
      return [];
    }

    let entries = [...this.loadFromStorage(tenantId)];

    if (session.role === 'student') {
      const ownStudentId = session.studentId;
      const ownAdm = (session.admissionNumber || '').toLowerCase();
      entries = entries.filter(
        (e) =>
          (ownStudentId && e.studentId === ownStudentId) ||
          (ownAdm && e.admissionNumber.toLowerCase() === ownAdm)
      );
    }

    if (filter?.date) {
      entries = entries.filter((e) => e.date === filter.date);
    }
    if (filter?.classLevel && filter.classLevel !== 'all') {
      entries = entries.filter((e) => e.classLevel === filter.classLevel);
    }
    if (filter?.studentId) {
      entries = entries.filter((e) => e.studentId === filter.studentId);
    }

    return entries;
  }

  public async saveClassRollCall(
    tenantId: TenantId,
    date: string,
    classLevel: string,
    records: Array<{
      studentId: string;
      studentName: string;
      admissionNumber: string;
      status: AttendanceStatus;
      note?: string;
    }>,
    session: UserSession | null
  ): Promise<{ success: boolean; count?: number; error?: string }> {
    if (!session || !this.canMarkAttendance(session)) {
      return {
        success: false,
        error: 'Only School Admin, Head Teacher, or Teachers can record daily attendance.',
      };
    }
    if (!session.allowedTenantIds.includes(tenantId)) {
      return { success: false, error: 'Cross-school attendance access denied.' };
    }
    if (!date || !classLevel) {
      return { success: false, error: 'Attendance date and class level are required.' };
    }

    const now = new Date().toISOString();
    const existing = this.loadFromStorage(tenantId);
    const updatedMap = new Map<string, DailyAttendanceEntry>();

    for (const item of existing) {
      updatedMap.set(`${item.date}|${item.studentId}`, item);
    }

    for (const rec of records) {
      const key = `${date}|${rec.studentId}`;
      updatedMap.set(key, {
        id: `ATT-${date}-${rec.studentId}`,
        tenantId,
        studentId: rec.studentId,
        studentName: rec.studentName,
        admissionNumber: rec.admissionNumber,
        classLevel,
        date,
        status: rec.status,
        note: rec.note?.trim() || undefined,
        markedById: session.staffId || session.username || session.id,
        markedByName: session.fullName,
        markedAt: now,
      });
    }

    const nextList = Array.from(updatedMap.values()).sort((a, b) => b.date.localeCompare(a.date));
    this.saveToStorage(tenantId, nextList);

    // Queue silently in durable offline-first outbox for guaranteed background sync & recovery
    if (typeof window !== 'undefined') {
      const entriesPayload = records
        .map((r) => updatedMap.get(`${date}|${r.studentId}`))
        .filter((e): e is DailyAttendanceEntry => Boolean(e));
      await OfflineFirstEngine.getInstance().enqueueOperation({
        tenantId,
        entityType: 'attendance_roll_call',
        entityId: `${date}:${classLevel}`,
        method: 'POST',
        endpoint: `/api/attendance/${encodeURIComponent(tenantId)}`,
        payload: { date, classLevel, entries: entriesPayload },
        allowedRoles: ATTENDANCE_WRITE_ROLES,
        session,
        coalesce: true,
      });
    }

    return { success: true, count: records.length };
  }

  public async syncFromServer(
    tenantId: TenantId,
    session: UserSession | null
  ): Promise<DailyAttendanceEntry[]> {
    if (!session || typeof fetch === 'undefined') {
      return this.getTenantEntries(tenantId, session);
    }
    try {
      const res = await fetch(`/api/attendance/${encodeURIComponent(tenantId)}`, {
        method: 'GET',
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.entries)) {
          const existing = this.loadFromStorage(tenantId);
          const offlineEngine = OfflineFirstEngine.getInstance();
          const hasPending = await offlineEngine.hasPendingForEntity(tenantId, 'attendance_roll_call');
          const merged = new Map<string, DailyAttendanceEntry>();
          for (const e of existing) merged.set(`${e.date}|${e.studentId}`, e);
          for (const serverEntry of data.entries as DailyAttendanceEntry[]) {
            const key = `${serverEntry.date}|${serverEntry.studentId}`;
            const localEntry = merged.get(key);
            if (!localEntry) {
              merged.set(key, serverEntry);
            } else {
              const { resolved } = resolveConflict(
                localEntry,
                serverEntry,
                'latest_timestamp_wins',
                hasPending
              );
              merged.set(key, resolved);
            }
          }
          const combined = Array.from(merged.values()).sort((a, b) => b.date.localeCompare(a.date));
          this.saveToStorage(tenantId, combined);
        }
      }
    } catch {
      // Offline fallback to cached local entries
    }
    return this.getTenantEntries(tenantId, session);
  }

  public getStudentSummary(
    tenantId: TenantId,
    studentId: string,
    session: UserSession | null,
    admissionNumber?: string
  ): StudentAttendanceSummary {
    const entries = this.getTenantEntries(tenantId, session).filter(
      (e) =>
        e.studentId === studentId ||
        (admissionNumber && e.admissionNumber.toLowerCase() === admissionNumber.toLowerCase())
    );
    const totalDays = entries.length;
    const presentDays = entries.filter((e) => e.status === 'present').length;
    const lateDays = entries.filter((e) => e.status === 'late').length;
    const absentDays = entries.filter((e) => e.status === 'absent').length;
    const excusedDays = entries.filter((e) => e.status === 'excused').length;
    const attendanceRate =
      totalDays > 0 ? Math.round(((presentDays + lateDays) / totalDays) * 100) : 100;

    return {
      studentId,
      totalDays,
      presentDays,
      lateDays,
      absentDays,
      excusedDays,
      attendanceRate,
    };
  }
}
