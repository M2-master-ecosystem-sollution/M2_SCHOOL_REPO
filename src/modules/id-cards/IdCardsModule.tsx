/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-18: Printable ID Card & Certificate Studio (School Admin ONLY)
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Award, CreditCard, Printer, Search, Users } from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { StudentRecord, TeacherRecord } from '../../core/types';

function hashToQrMatrix(seed: string): boolean[][] {
  const size = 15;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const edge = r === 0 || r === 4 || c === 0 || c === 4;
        const center = r === 2 && c === 2;
        grid[r0 + r][c0 + c] = edge || center;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 5);
  drawFinder(size - 5, 0);

  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 6 && c < 6) ||
        (r < 6 && c >= size - 6) ||
        (r >= size - 6 && c < 6);
      if (inFinder) continue;
      h ^= (r * 31 + c * 17);
      h = Math.imul(h, 16777619);
      grid[r][c] = (Math.abs(h) % 10) < 5;
    }
  }
  return grid;
}

const QrSvg: React.FC<{ value: string; size?: number }> = ({ value, size = 64 }) => {
  const matrix = useMemo(() => hashToQrMatrix(value), [value]);
  const cells = matrix.length;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${cells} ${cells}`} className="bg-white p-1 rounded">
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null
        )
      )}
    </svg>
  );
};

export const IdCardsModule: React.FC = () => {
  const { activeTenant, userSession, studentEngine, dataEngine } = useM2Core();
  const [mode, setMode] = useState<'students' | 'staff' | 'certificate'>('students');
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [query, setQuery] = useState('');
  const [sessionLabel, setSessionLabel] = useState('2026/2027 Session');
  const [certTitle, setCertTitle] = useState('Certificate of Academic Merit');
  const [certRecipient, setCertRecipient] = useState('');
  const [certNote, setCertNote] = useState('In recognition of outstanding academic dedication, character, and exemplary conduct.');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [stList, tchList] = await Promise.all([
          studentEngine.getStudents(activeTenant.id),
          dataEngine.getTeachers(activeTenant.id),
        ]);
        if (active) {
          setStudents(stList || []);
          setTeachers(tchList || []);
          if (!certRecipient && stList?.[0]?.fullName) {
            setCertRecipient(stList[0].fullName);
          }
        }
      } catch {
        // Fallback silently to empty
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeTenant.id, studentEngine, dataEngine]);

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        (s.admissionNumber || '').toLowerCase().includes(q) ||
        (s.gradeLevel || '').toLowerCase().includes(q)
    );
  }, [students, query]);

  const filteredTeachers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.fullName.toLowerCase().includes(q) ||
        (t.staffId || '').toLowerCase().includes(q) ||
        (t.specialization || '').toLowerCase().includes(q)
    );
  }, [teachers, query]);

  if (userSession?.role !== 'school_admin') {
    return (
      <div className="m2-glass-card rounded-2xl p-6 text-center text-rose-300 border border-rose-500/40">
        Access Restricted: Printable ID Card &amp; Certificate Studio is exclusive to School Admin.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="no-print m2-glass-card rounded-2xl p-4 sm:p-5 border border-blue-500/30 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-cyan-400" />
            Printable ID Cards &amp; Certificates
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Generate print-ready student/staff ID cards and school merit certificates for {activeTenant.name}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer shrink-0"
        >
          <Printer className="w-4 h-4" /> Print Sheet
        </button>
      </div>

      <div className="no-print m2-glass-card rounded-2xl p-3 border border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode('students')}
            className={`px-3 py-1.5 rounded-xl border-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
              mode === 'students'
                ? 'bg-blue-600 border-blue-300/70 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Student IDs ({students.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('staff')}
            className={`px-3 py-1.5 rounded-xl border-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
              mode === 'staff'
                ? 'bg-blue-600 border-blue-300/70 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" /> Staff IDs ({teachers.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('certificate')}
            className={`px-3 py-1.5 rounded-xl border-2 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
              mode === 'certificate'
                ? 'bg-blue-600 border-blue-300/70 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <Award className="w-3.5 h-3.5" /> Certificate Builder
          </button>
        </div>

        <div className="flex items-center gap-2">
          {mode !== 'certificate' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or ID..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>
          )}
          <input
            value={sessionLabel}
            onChange={(e) => setSessionLabel(e.target.value)}
            placeholder="Session Validity"
            className="w-36 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
          />
        </div>
      </div>

      {mode === 'students' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredStudents.length === 0 ? (
            <div className="col-span-full m2-glass-card rounded-2xl p-8 text-center text-xs text-slate-400">
              No student records found matching your search.
            </div>
          ) : (
            filteredStudents.map((stu) => (
              <div
                key={stu.id}
                className="rounded-2xl overflow-hidden border-2 border-blue-500/60 bg-gradient-to-br from-slate-950 via-blue-950/90 to-slate-950 shadow-xl break-inside-avoid"
              >
                <div className="bg-blue-700/90 px-4 py-2.5 flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white tracking-wide uppercase truncate">
                      {activeTenant.name}
                    </div>
                    <div className="text-[10px] text-blue-100 uppercase">Student Identity Card</div>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-white shrink-0">
                    {activeTenant.code}
                  </span>
                </div>
                <div className="p-4 flex items-center gap-3.5">
                  {stu.photoUrl ? (
                    <img
                      src={stu.photoUrl}
                      alt={stu.fullName}
                      className="w-16 h-20 rounded-xl object-cover border-2 border-cyan-400/70 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-20 rounded-xl bg-slate-900 border-2 border-cyan-400/70 flex items-center justify-center text-xl font-bold text-cyan-200 shrink-0">
                      {stu.fullName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <div className="font-bold text-white text-sm truncate">{stu.fullName}</div>
                    <div className="text-cyan-300 font-mono text-[11px] truncate">
                      {stu.admissionNumber || stu.publicId || stu.id}
                    </div>
                    <div className="text-slate-300">Class: {stu.gradeLevel} {stu.stream}</div>
                    <div className="text-slate-400 text-[11px]">Valid: {sessionLabel}</div>
                  </div>
                  <QrSvg value={`${activeTenant.id}:${stu.admissionNumber || stu.id}`} size={58} />
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {mode === 'staff' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredTeachers.length === 0 ? (
            <div className="col-span-full m2-glass-card rounded-2xl p-8 text-center text-xs text-slate-400">
              No staff records found matching your search.
            </div>
          ) : (
            filteredTeachers.map((tch) => (
              <div
                key={tch.id}
                className="rounded-2xl overflow-hidden border-2 border-indigo-400/60 bg-gradient-to-br from-slate-950 via-indigo-950/90 to-slate-950 shadow-xl break-inside-avoid"
              >
                <div className="bg-indigo-700/90 px-4 py-2.5 flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white uppercase truncate">
                      {activeTenant.name}
                    </div>
                    <div className="text-[10px] text-indigo-100 uppercase">Authorized Staff ID</div>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-white shrink-0">STAFF</span>
                </div>
                <div className="p-4 flex items-center gap-3.5">
                  <div className="w-16 h-20 rounded-xl bg-slate-900 border-2 border-indigo-300/70 flex items-center justify-center text-xl font-bold text-indigo-200 shrink-0">
                    {tch.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <div className="font-bold text-white text-sm truncate">{tch.fullName}</div>
                    <div className="text-indigo-300 font-mono text-[11px] truncate">{tch.staffId}</div>
                    <div className="text-slate-300 truncate">{tch.specialization || 'Faculty Member'}</div>
                    <div className="text-slate-400 text-[11px]">Valid: {sessionLabel}</div>
                  </div>
                  <QrSvg value={`${activeTenant.id}:${tch.staffId}`} size={58} />
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {mode === 'certificate' && (
        <div className="space-y-4">
          <div className="no-print m2-glass-card rounded-2xl p-4 border border-slate-700/70 grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              value={certTitle}
              onChange={(e) => setCertTitle(e.target.value)}
              placeholder="Certificate Title"
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              value={certRecipient}
              onChange={(e) => setCertRecipient(e.target.value)}
              placeholder="Recipient Full Name"
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              value={certNote}
              onChange={(e) => setCertNote(e.target.value)}
              placeholder="Citation / Reason"
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>

          <div className="rounded-3xl border-4 border-amber-400/80 bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950 p-8 sm:p-12 text-center space-y-5 shadow-2xl">
            <div className="text-xs uppercase tracking-[0.25em] text-amber-300 font-bold">
              {activeTenant.name}
            </div>
            <h3 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              {certTitle || 'Certificate of Achievement'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 uppercase tracking-widest">
              This certificate is proudly presented to
            </p>
            <div className="text-2xl sm:text-3xl font-bold text-cyan-300 border-b-2 border-amber-400/60 pb-2 max-w-md mx-auto">
              {certRecipient || 'Student Name'}
            </div>
            <p className="text-xs sm:text-sm text-slate-200 max-w-xl mx-auto leading-relaxed">
              {certNote}
            </p>
            <div className="pt-6 flex items-center justify-between max-w-lg mx-auto text-xs text-slate-400">
              <div className="border-t border-slate-600 pt-2 px-4">School Principal</div>
              <QrSvg value={`CERT:${activeTenant.code}:${certRecipient}:${sessionLabel}`} size={52} />
              <div className="border-t border-slate-600 pt-2 px-4">{sessionLabel}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
