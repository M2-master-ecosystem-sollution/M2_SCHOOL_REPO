/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-20: School Timetable Builder with Conflict Detection (Visible to ALL roles)
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { opsRequest } from '../../lib/ops-api';

interface TimetableSlot {
  id: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  startTime: string;
  endTime: string;
  classLevel: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  room: string;
}

const DAYS: TimetableSlot['day'][] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export const TimetableModule: React.FC = () => {
  const { activeTenant, userSession } = useM2Core();
  const canEdit = Boolean(
    userSession && ['school_admin', 'head_teacher'].includes(userSession.role)
  );

  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [filterClass, setFilterClass] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [day, setDay] = useState<TimetableSlot['day']>('Monday');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('08:45');
  const [classLevel, setClassLevel] = useState('JSS 1');
  const [subject, setSubject] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [room, setRoom] = useState('Room 101');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ slots: TimetableSlot[] }>(
        `/api/ops/timetable?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setSlots(data.slots || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load timetable.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const classes = useMemo(
    () => ['All', ...Array.from(new Set(slots.map((s) => s.classLevel)))],
    [slots]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await opsRequest<{ slot: TimetableSlot }>('/api/ops/timetable', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          day,
          startTime,
          endTime,
          classLevel,
          subject,
          teacherName,
          room,
        },
      });
      setSlots((prev) => [...prev, res.slot]);
      setSubject('');
    } catch (err: any) {
      setError(err.message || 'Could not schedule period.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await opsRequest(`/api/ops/timetable/${id}?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        method: 'DELETE',
      });
      setSlots((prev) => prev.filter((s) => s.id !== id));
    } catch (err: any) {
      setError(err.message || 'Failed to delete period.');
    }
  };

  const visibleSlots = useMemo(
    () =>
      slots
        .filter((s) => filterClass === 'All' || s.classLevel === filterClass)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [slots, filterClass]
  );

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-blue-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-cyan-400" />
            School Timetable Builder
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Weekly schedule with automatic teacher &amp; class conflict detection, visible to all roles.
          </p>
        </div>
        <select
          value={filterClass}
          onChange={(e) => setFilterClass(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-950 border-2 border-slate-700 text-xs text-white"
        >
          {classes.map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Classes' : c}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {canEdit && (
        <form onSubmit={handleAdd} className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={day}
            onChange={(e) => setDay(e.target.value as TimetableSlot['day'])}
            className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          >
            {DAYS.map((d) => <option key={d}>{d}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="px-2 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="px-2 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <input
            required
            placeholder="Class (e.g. JSS 1)"
            value={classLevel}
            onChange={(e) => setClassLevel(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <input
            required
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <input
            required
            placeholder="Teacher Full Name"
            value={teacherName}
            onChange={(e) => setTeacherName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <input
            placeholder="Room / Venue"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
          <button
            type="submit"
            className="lg:col-span-2 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Period (Auto Conflict Check)
          </button>
        </form>
      )}

      {loading ? (
        <div className="m2-glass-card rounded-2xl p-10 text-center text-xs text-slate-400">
          Loading school timetable...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {DAYS.map((d) => {
            const daySlots = visibleSlots.filter((s) => s.day === d);
            return (
              <div key={d} className="m2-glass-card rounded-2xl p-3 border border-slate-700/70 space-y-2.5">
                <div className="text-xs font-bold text-cyan-300 uppercase tracking-wider border-b border-slate-800 pb-1.5 flex items-center justify-between">
                  <span>{d}</span>
                  <span className="text-slate-400">{daySlots.length}</span>
                </div>
                {daySlots.length === 0 ? (
                  <div className="py-4 text-center text-[11px] text-slate-500">No periods</div>
                ) : (
                  daySlots.map((s) => (
                    <div key={s.id} className="rounded-xl bg-slate-950/80 border border-slate-700/80 p-2.5 space-y-1">
                      <div className="flex items-start justify-between gap-1">
                        <div className="text-[11px] font-mono text-amber-300">
                          {s.startTime}–{s.endTime}
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDelete(s.id)}
                            className="text-slate-500 hover:text-rose-400 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="text-xs font-bold text-white">{s.subject}</div>
                      <div className="text-[11px] text-cyan-200">{s.classLevel}</div>
                      <div className="text-[10px] text-slate-400">{s.teacherName} · {s.room}</div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
