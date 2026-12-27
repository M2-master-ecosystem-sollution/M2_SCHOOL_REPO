/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: Head Teacher Academic Leadership Dashboard
 * Role: head_teacher (CMD-009A)
 * Multi-Section Academic Oversight, Grade Distribution, Faculty Coverage & Calendar Milestones
 */

import React, { useEffect, useState } from 'react';
import { useM2Core } from '../../../hooks/useM2Core';
import {
  GraduationCap,
  BookOpen,
  Calendar,
  Users,
  Award,
  ArrowUpRight,
  ShieldCheck,
  CheckCircle2,
  Clock,
  TrendingUp,
} from 'lucide-react';

interface HeadTeacherDashboardProps {
  onNavigateToModule: (moduleId: string) => void;
}

export const HeadTeacherDashboard: React.FC<HeadTeacherDashboardProps> = ({ onNavigateToModule }) => {
  const { activeTenant, academicEngine, dataEngine } = useM2Core();
  const [subjectsCount, setSubjectsCount] = useState(0);
  const [teachersCount, setTeachersCount] = useState(0);
  const [studentsCount, setStudentsCount] = useState(0);
  const [examsCount, setExamsCount] = useState(0);
  const [activeTermName, setActiveTermName] = useState('');

  useEffect(() => {
    const fetchOversight = async () => {
      const [subjs, tchrs, studs, exams, terms, dirCountsRes] = await Promise.all([
        academicEngine.getSubjects(activeTenant.id),
        dataEngine.getTeachers(activeTenant.id),
        dataEngine.getStudents(activeTenant.id),
        academicEngine.getExaminations(activeTenant.id),
        dataEngine.getTerms(activeTenant.id),
        fetch(`/api/school/directory-counts?tenantId=${encodeURIComponent(activeTenant.id)}`, {
          credentials: 'include',
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      const hasServerCounts = dirCountsRes?.success && dirCountsRes.counts;
      setSubjectsCount(subjs.length);
      setTeachersCount(hasServerCounts ? dirCountsRes.counts.teachers : tchrs.length);
      setStudentsCount(hasServerCounts ? dirCountsRes.counts.students : studs.length);
      setExamsCount(exams.length);
      const active = terms.find((t) => t.isCurrent) || terms[0];
      if (active) setActiveTermName(`${active.name} (${active.academicYear})`);
    };
    fetchOversight();
  }, [activeTenant.id]);

  return (
    <div className="space-y-6">
      {/* Role Clearance Banner */}
      <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-950/30 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-rose-700/80 border border-rose-400/50 flex items-center justify-center text-white shadow-md shadow-rose-950/60">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-mono font-bold text-rose-300 uppercase tracking-wider">
              Head Teacher
            </span>
            <h2 className="text-base font-bold text-white tracking-tight">{activeTenant.name}</h2>
            <div className="text-xs text-slate-400 font-mono mt-0.5">{activeTermName}</div>
          </div>
        </div>

        <button
          onClick={() => onNavigateToModule('MOD-03')}
          className="px-3 py-1.5 rounded-lg bg-rose-700/90 hover:bg-rose-600 border border-rose-400/50 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm"
        >
          <BookOpen className="w-3.5 h-3.5" />
          Timetables & Marks
        </button>
      </div>

      {/* Oversight Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="m2-glass-card rounded-xl p-4 border border-rose-500/20 space-y-1">
          <span className="text-slate-400 block font-mono uppercase text-[10px]">Students</span>
          <div className="text-2xl font-black text-white font-mono">{studentsCount}</div>
        </div>

        <div className="m2-glass-card rounded-xl p-4 border border-slate-800 space-y-1">
          <span className="text-slate-400 block font-mono uppercase text-[10px]">Teachers</span>
          <div className="text-2xl font-black text-rose-300 font-mono">{teachersCount}</div>
        </div>

        <div className="m2-glass-card rounded-xl p-4 border border-slate-800 space-y-1">
          <span className="text-slate-400 block font-mono uppercase text-[10px]">Subjects</span>
          <div className="text-2xl font-black text-white font-mono">{subjectsCount}</div>
        </div>

        <div className="m2-glass-card rounded-xl p-4 border border-slate-800 space-y-1">
          <span className="text-slate-400 block font-mono uppercase text-[10px]">Examinations</span>
          <div className="text-2xl font-black text-amber-300 font-mono">{examsCount}</div>
        </div>
      </div>

      {/* Grading Scale */}
      <div className="m2-glass-card rounded-xl border border-slate-800 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            Grading Scale
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <div className="p-3 bg-slate-950/70 border border-emerald-500/30 rounded-lg">
            <span className="text-emerald-400 font-bold text-sm block">A: 75 - 100</span>
            <span className="text-slate-400 text-[11px]">Distinction (5.0 GP)</span>
          </div>
          <div className="p-3 bg-slate-950/70 border border-blue-500/30 rounded-lg">
            <span className="text-blue-400 font-bold text-sm block">B: 65 - 74</span>
            <span className="text-slate-400 text-[11px]">Very Good (4.0 GP)</span>
          </div>
          <div className="p-3 bg-slate-950/70 border border-amber-500/30 rounded-lg">
            <span className="text-amber-400 font-bold text-sm block">C: 50 - 64</span>
            <span className="text-slate-400 text-[11px]">Credit (3.0 GP)</span>
          </div>
          <div className="p-3 bg-slate-950/70 border border-orange-500/30 rounded-lg">
            <span className="text-orange-400 font-bold text-sm block">D: 40 - 49</span>
            <span className="text-slate-400 text-[11px]">Pass (2.0 GP)</span>
          </div>
          <div className="p-3 bg-slate-950/70 border border-rose-500/30 rounded-lg col-span-2 sm:col-span-1">
            <span className="text-rose-400 font-bold text-sm block">F: 0 - 39</span>
            <span className="text-slate-400 text-[11px]">Fail (0.0 GP)</span>
          </div>
        </div>
      </div>

      {/* Academic Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div
          onClick={() => onNavigateToModule('MOD-03')}
          className="m2-glass-card rounded-xl p-4 border border-slate-800 hover:border-rose-500/40 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <div className="w-8 h-8 rounded-lg bg-rose-950/60 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <BookOpen className="w-4 h-4" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-rose-400 transition-colors" />
          </div>
          <div className="font-bold text-white text-sm mt-3">Curriculum</div>
        </div>

        <div
          onClick={() => onNavigateToModule('MOD-08')}
          className="m2-glass-card rounded-xl p-4 border border-slate-800 hover:border-rose-500/40 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <div className="w-8 h-8 rounded-lg bg-rose-950/60 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Users className="w-4 h-4" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-rose-400 transition-colors" />
          </div>
          <div className="font-bold text-white text-sm mt-3">Teachers</div>
        </div>

        <div
          onClick={() => onNavigateToModule('MOD-05')}
          className="m2-glass-card rounded-xl p-4 border border-slate-800 hover:border-rose-500/40 cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <div className="w-8 h-8 rounded-lg bg-rose-950/60 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <GraduationCap className="w-4 h-4" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-rose-400 transition-colors" />
          </div>
          <div className="font-bold text-white text-sm mt-3">Graduation List</div>
        </div>
      </div>
    </div>
  );
};
