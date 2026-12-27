/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Schools - Daily Student Attendance & Roll-Call Panel (MOD-03 Tab)
 * Allows Teachers, Head Teachers, and School Admins to mark class attendance,
 * review historical dates, and compute real-time Attendance Rate % KPIs.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  AlertCircle,
  Save,
  Users,
  ShieldAlert,
} from 'lucide-react';
import { useM2Core } from '../../../hooks/useM2Core';
import { useScreenBackGuard } from '../../../hooks/useGlobalBackHandler';
import { useAppLanguage } from '../../../core/i18n';
import {
  AttendanceStatus,
  DailyAttendanceEngine,
  DailyAttendanceEntry,
} from '../../../core/attendance-engine';
import { StudentRecord } from '../../../core/types';
import { FirebaseCloudSync } from '../../../core/firebase-cloud-sync';

interface DraftAttendanceRow {
  status: AttendanceStatus;
  note: string;
}

const STATUS_OPTIONS: Array<{
  value: AttendanceStatus;
  label: string;
  activeClass: string;
}> = [
  {
    value: 'present',
    label: 'Present',
    activeClass: 'bg-emerald-700/90 text-white border-emerald-400/60',
  },
  {
    value: 'absent',
    label: 'Absent',
    activeClass: 'bg-rose-700/90 text-white border-rose-400/60',
  },
  {
    value: 'late',
    label: 'Late',
    activeClass: 'bg-amber-600/90 text-white border-amber-400/60',
  },
  {
    value: 'excused',
    label: 'Excused',
    activeClass: 'bg-sky-700/90 text-white border-sky-400/60',
  },
];

export const DailyAttendancePanel: React.FC = () => {
  const { activeTenant, userSession, studentEngine, dataEngine, connectivityDriver } = useM2Core();
  const { t } = useAppLanguage();
  const attendanceEngine = useMemo(() => DailyAttendanceEngine.getInstance(), []);

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [storedEntries, setStoredEntries] = useState<DailyAttendanceEntry[]>([]);
  const [draftRows, setDraftRows] = useState<Record<string, DraftAttendanceRow>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const canMark = attendanceEngine.canMarkAttendance(userSession);

  useScreenBackGuard({
    moduleId: 'MOD-03',
    subRoute: 'attendance',
    isDirty: () => isDirty && !isSaving,
    isTransactionPending: () => isSaving,
    unsavedMessage: 'You have unsaved daily attendance marks for this class.',
  });

  const loadData = useCallback(async () => {
    try {
      const [activeStudents] = await Promise.all([
        studentEngine.getStudents(activeTenant.id, { status: 'active' }, userSession),
        attendanceEngine.syncFromServer(activeTenant.id, userSession),
      ]);
      setStudents(activeStudents);
      setStoredEntries(attendanceEngine.getTenantEntries(activeTenant.id, userSession));
    } catch {
      setStudents([]);
    }
  }, [activeTenant.id, userSession, studentEngine, attendanceEngine]);

  useEffect(() => {
    loadData();
    const unsubAtt = attendanceEngine.subscribe(() => {
      setStoredEntries(attendanceEngine.getTenantEntries(activeTenant.id, userSession));
    });
    const unsubStudent = dataEngine.on('student:updated', loadData);
    const unsubCreate = dataEngine.on('student:created', loadData);
    const unsubConn = connectivityDriver.subscribeMany(['student:created', 'student:updated'], (env) => {
      if (env.tenantId === activeTenant.id) loadData();
    });
    return () => {
      unsubAtt();
      unsubStudent();
      unsubCreate();
      unsubConn();
    };
  }, [loadData, attendanceEngine, activeTenant.id, userSession, dataEngine, connectivityDriver]);

  const classOptions = useMemo(() => {
    const fromStudents = Array.from(new Set(students.map((s) => s.gradeLevel).filter(Boolean)));
    const configured = activeTenant.configuration?.classLevels || [];
    const merged = Array.from(new Set([...fromStudents, ...configured]));
    if (merged.length > 0) return merged;
    return ['Primary 1', 'JSS 1', 'SS1'];
  }, [students, activeTenant.configuration?.classLevels]);

  useEffect(() => {
    if (!selectedClass || !classOptions.includes(selectedClass)) {
      setSelectedClass(classOptions[0] || '');
    }
  }, [classOptions, selectedClass]);

  const classStudents = useMemo(
    () => students.filter((s) => s.gradeLevel === selectedClass),
    [students, selectedClass]
  );

  // Sync draft rows whenever date, class, or saved attendance entries update
  useEffect(() => {
    const dayMap = new Map<string, DailyAttendanceEntry>();
    for (const entry of storedEntries) {
      if (entry.date === selectedDate && entry.classLevel === selectedClass) {
        dayMap.set(entry.studentId, entry);
      }
    }
    const nextDraft: Record<string, DraftAttendanceRow> = {};
    for (const stu of classStudents) {
      const existing = dayMap.get(stu.id);
      nextDraft[stu.id] = {
        status: existing?.status || 'present',
        note: existing?.note || '',
      };
    }
    setDraftRows(nextDraft);
    setIsDirty(false);
  }, [selectedDate, selectedClass, classStudents, storedEntries]);

  const stats = useMemo(() => {
    const total = classStudents.length;
    if (total === 0) {
      return { total: 0, present: 0, late: 0, absent: 0, excused: 0, rate: 100 };
    }
    let present = 0;
    let late = 0;
    let absent = 0;
    let excused = 0;
    for (const stu of classStudents) {
      const st = draftRows[stu.id]?.status || 'present';
      if (st === 'present') present++;
      else if (st === 'late') late++;
      else if (st === 'absent') absent++;
      else excused++;
    }
    const rate = Math.round(((present + late) / total) * 100);
    return { total, present, late, absent, excused, rate };
  }, [classStudents, draftRows]);

  const alreadyMarkedCount = useMemo(
    () =>
      storedEntries.filter((e) => e.date === selectedDate && e.classLevel === selectedClass).length,
    [storedEntries, selectedDate, selectedClass]
  );

  const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
    if (!canMark) return;
    setDraftRows((prev) => ({
      ...prev,
      [studentId]: {
        status,
        note: prev[studentId]?.note || '',
      },
    }));
    setIsDirty(true);
    setFeedback(null);
  };

  const handleNoteChange = (studentId: string, note: string) => {
    if (!canMark) return;
    setDraftRows((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status || 'present',
        note,
      },
    }));
    setIsDirty(true);
  };

  const handleMarkAllPresent = () => {
    if (!canMark) return;
    const next: Record<string, DraftAttendanceRow> = {};
    for (const stu of classStudents) {
      next[stu.id] = {
        status: 'present',
        note: draftRows[stu.id]?.note || '',
      };
    }
    setDraftRows(next);
    setIsDirty(true);
    setFeedback(null);
  };

  const handleSaveRollCall = async () => {
    if (!canMark || classStudents.length === 0) return;
    setIsSaving(true);
    setFeedback(null);
    const records = classStudents.map((stu) => ({
      studentId: stu.id,
      studentName: stu.fullName,
      admissionNumber: stu.admissionNumber,
      status: draftRows[stu.id]?.status || 'present',
      note: draftRows[stu.id]?.note,
    }));

    const res = await attendanceEngine.saveClassRollCall(
      activeTenant.id,
      selectedDate,
      selectedClass,
      records,
      userSession
    );
    setIsSaving(false);

    if (res.success) {
      setIsDirty(false);
      const latestEntries = attendanceEngine.getTenantEntries(activeTenant.id, userSession);
      setStoredEntries(latestEntries);
      const sync = FirebaseCloudSync.getInstance();
      const todayClassEntries = latestEntries.filter(
        (e) => e.date === selectedDate && e.classLevel === selectedClass
      );
      for (const entry of todayClassEntries) {
        void sync.pushAttendanceEntry(activeTenant.id, activeTenant.name, entry).catch(() => {});
      }
      setFeedback({
        type: 'success',
        message: `Roll call saved for ${selectedClass} (${res.count || records.length} students on ${selectedDate}).`,
      });
    } else {
      setFeedback({
        type: 'error',
        message: res.error || 'Failed to save roll call.',
      });
    }
  };

  return (
    <div className="space-y-5" data-testid="daily-attendance-panel">
      {/* Header & Controls */}
      <div className="m2-glass-card rounded-xl border border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{t('dailyAttendance')}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {alreadyMarkedCount > 0
                ? `${alreadyMarkedCount} recorded entries on ${selectedDate} · ${selectedClass}`
                : `Ready to record roll call for ${selectedClass} (${selectedDate})`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              data-testid="attendance-date-input"
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
            />
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              data-testid="attendance-class-select"
              className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-400"
            >
              {classOptions.map((cls) => (
                <option key={cls} value={cls} className="bg-slate-950">
                  {cls}
                </option>
              ))}
            </select>

            {canMark && classStudents.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  data-testid="attendance-mark-all-present-btn"
                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Mark All Present
                </button>
                <button
                  type="button"
                  onClick={handleSaveRollCall}
                  disabled={isSaving}
                  data-testid="attendance-save-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-950/50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save Roll Call'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-800">
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span>Class Roster</span>
            </div>
            <div className="text-lg font-black text-white font-mono tabular-nums mt-0.5">
              {stats.total}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/30">
            <div className="text-[11px] text-emerald-300">Present</div>
            <div className="text-lg font-black text-emerald-300 font-mono tabular-nums mt-0.5">
              {stats.present}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-rose-950/40 border border-rose-500/30">
            <div className="text-[11px] text-rose-300">Absent</div>
            <div className="text-lg font-black text-rose-300 font-mono tabular-nums mt-0.5">
              {stats.absent}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/30">
            <div className="text-[11px] text-amber-300">Late / Excused</div>
            <div className="text-lg font-black text-amber-300 font-mono tabular-nums mt-0.5">
              {stats.late + stats.excused}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-sky-950/40 border border-sky-500/30 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-sky-300">{t('attendance')} Rate</div>
            <div className="text-lg font-black text-white font-mono tabular-nums mt-0.5">
              {stats.rate}%
            </div>
          </div>
        </div>

        {!canMark && (
          <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-700 text-xs text-slate-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Read-only attendance view for your current role.</span>
          </div>
        )}

        {feedback && (
          <div
            data-testid="attendance-feedback"
            className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-950/75 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/75 border-rose-500/40 text-rose-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>

      {/* Roll Call Table */}
      <div className="m2-glass-card rounded-xl border border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/90 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Admission No</th>
                <th className="py-3 px-4 font-semibold">Student Name</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {classStudents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500">
                    No active students enrolled in {selectedClass}.
                  </td>
                </tr>
              ) : (
                classStudents.map((stu) => {
                  const row = draftRows[stu.id] || { status: 'present' as AttendanceStatus, note: '' };
                  return (
                    <tr key={stu.id} className="hover:bg-slate-900/40">
                      <td className="py-3 px-4 font-mono text-rose-300 font-semibold whitespace-nowrap">
                        {stu.admissionNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{stu.fullName}</div>
                        <div className="text-[11px] text-slate-400">
                          {stu.gradeLevel} · Arm {stu.stream}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {STATUS_OPTIONS.map((opt) => {
                            const selected = row.status === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={!canMark}
                                onClick={() => handleStatusChange(stu.id, opt.value)}
                                data-testid={`att-status-${stu.id}-${opt.value}`}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                                  selected
                                    ? opt.activeClass
                                    : 'bg-slate-950/70 border-slate-700 text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 min-w-[160px]">
                        <input
                          type="text"
                          disabled={!canMark}
                          maxLength={80}
                          value={row.note}
                          onChange={(e) => handleNoteChange(stu.id, e.target.value)}
                          placeholder={canMark ? 'Optional note...' : '—'}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950/75 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-400 disabled:opacity-60"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isDirty && (
        <div className="flex items-center justify-end gap-2 text-xs text-amber-300">
          <Clock className="w-3.5 h-3.5" />
          <span>Unsaved attendance changes — tap Save Roll Call to commit.</span>
        </div>
      )}
    </div>
  );
};
