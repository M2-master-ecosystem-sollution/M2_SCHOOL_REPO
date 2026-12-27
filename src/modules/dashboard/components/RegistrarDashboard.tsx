/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: Registrar Admissions & Enrollment Dashboard
 * Role: registrar (CMD-009A)
 * Student Intake, Section Enrolment Capacity, Guardian Registry & Graduation Tracking
 */

import React, { useEffect, useState } from 'react';
import { useM2Core } from '../../../hooks/useM2Core';
import { StudentRecord } from '../../../core/types';
import {
  UserPlus,
  Users,
  Layers,
  ArrowRight,
  UserCheck,
} from 'lucide-react';

interface RegistrarDashboardProps {
  onNavigateToModule: (moduleId: string) => void;
}

export const RegistrarDashboard: React.FC<RegistrarDashboardProps> = ({ onNavigateToModule }) => {
  const { activeTenant, dataEngine, userSession } = useM2Core();
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchAdmissionsData = async () => {
      setIsLoading(true);
      try {
        const studentList = await dataEngine.getStudents(activeTenant.id);
        setStudents(studentList);
      } catch (err) {
        console.error('Failed to load admissions data', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchAdmissionsData();
  }, [activeTenant.id]);

  const activeStudents = students.filter((s) => s.status === 'active');
  const nurseryStudents = students.filter((s) => s.sectionCategory === 'Nursery' || s.gradeLevel?.toLowerCase().includes('nursery'));
  const primaryStudents = students.filter((s) => s.sectionCategory === 'Primary' || s.gradeLevel?.toLowerCase().includes('primary') || s.gradeLevel?.toLowerCase().includes('grade'));
  const secondaryStudents = students.filter((s) => s.sectionCategory === 'Secondary' || s.gradeLevel?.toLowerCase().includes('ss') || s.gradeLevel?.toLowerCase().includes('js'));

  return (
    <div className="space-y-6">
      {/* Role Clearance Banner */}
      <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-950/30 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-rose-700/80 border border-rose-400/50 flex items-center justify-center text-white shadow-md shadow-rose-950/60">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-mono font-bold text-rose-300 uppercase tracking-wider">
              Registrar
            </span>
            <h2 className="text-base font-bold text-white tracking-tight">{activeTenant.name}</h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigateToModule('MOD-04')}
            className="px-3 py-1.5 rounded-lg bg-rose-700/90 hover:bg-rose-600 border border-rose-400/50 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Admit Student
          </button>
          <button
            onClick={() => onNavigateToModule('MOD-02')}
            className="px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-rose-500/30 text-rose-200 text-xs font-medium flex items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5 text-rose-400" />
            Student Roster
          </button>
        </div>
      </div>

      {/* Admissions & Capacity Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="m2-glass-card rounded-xl p-4 border border-rose-500/20 space-y-1">
          <span className="text-slate-400 block font-mono uppercase text-[10px]">Total Enrolled</span>
          <div className="text-2xl font-black text-white font-mono">{activeStudents.length}</div>
        </div>

        <div className="m2-glass-card rounded-xl p-4 border border-slate-800 space-y-1">
          <span className="text-slate-400 block font-mono uppercase text-[10px]">Nursery</span>
          <div className="text-2xl font-black text-white font-mono">{nurseryStudents.length}</div>
        </div>

        <div className="m2-glass-card rounded-xl p-4 border border-slate-800 space-y-1">
          <span className="text-slate-400 block font-mono uppercase text-[10px]">Primary</span>
          <div className="text-2xl font-black text-white font-mono">{primaryStudents.length}</div>
        </div>

        <div className="m2-glass-card rounded-xl p-4 border border-slate-800 space-y-1">
          <span className="text-slate-400 block font-mono uppercase text-[10px]">Secondary</span>
          <div className="text-2xl font-black text-white font-mono">{secondaryStudents.length}</div>
        </div>
      </div>

      {/* Class Stream & Admissions Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Admissions Roster */}
        <div className="lg:col-span-2 m2-glass-card rounded-xl border border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-rose-400" />
              Recent Student Admissions Roster
            </h3>
            <button
              onClick={() => onNavigateToModule('MOD-02')}
              className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 font-mono"
            >
              All Records <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-rose-500/20 text-rose-300 bg-rose-950/20">
                  <th className="py-2 px-3 font-medium">Admission No</th>
                  <th className="py-2 px-3 font-medium">Student Name</th>
                  <th className="py-2 px-3 font-medium">Class & Stream</th>
                  <th className="py-2 px-3 font-medium">Section</th>
                  <th className="py-2 px-3 font-medium">Guardian Phone</th>
                  <th className="py-2 px-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {students.slice(0, 6).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-rose-300 font-bold">{s.admissionNumber}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-100">{s.fullName}</td>
                    <td className="py-2.5 px-3 text-slate-300">{s.gradeLevel} ({s.stream})</td>
                    <td className="py-2.5 px-3 uppercase text-[10px] font-mono text-slate-400">{s.sectionCategory || 'General'}</td>
                    <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                      {s.guardians?.[0]?.phone || 'Recorded on file'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-500/40">
                        {s.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Admissions Quick Tasks & Capacity */}
        <div className="m2-glass-card rounded-xl border border-slate-800 p-5 space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-rose-400" />
              Enrollment Operations
            </h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <button
              onClick={() => onNavigateToModule('MOD-04')}
              className="w-full p-3 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 text-left transition-colors flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-white">Enroll Student</div>
                <div className="text-[11px] text-slate-400">Assign admission no, section & guardian info</div>
              </div>
              <ArrowRight className="w-4 h-4 text-rose-400 shrink-0" />
            </button>

            <button
              onClick={() => onNavigateToModule('MOD-02')}
              className="w-full p-3 rounded-lg bg-slate-900/60 hover:bg-slate-800/60 border border-slate-800 text-left transition-colors flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-white">Student Register Log</div>
                <div className="text-[11px] text-slate-400">Class transfers, status audits & profiles</div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              onClick={() => onNavigateToModule('MOD-05')}
              className="w-full p-3 rounded-lg bg-slate-900/60 hover:bg-slate-800/60 border border-slate-800 text-left transition-colors flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-white">Graduation List</div>
                <div className="text-[11px] text-slate-400">Verify completion criteria and archives</div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          </div>

          <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400">
            <div className="flex justify-between">
              <span>Session:</span>
              <span className="text-white">2026/2027</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
