/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * MOD-05: Graduation List
 * Commencement Cohort & Academic Clearance
 * Theme: M2 Glassy Black & Blue
 */

import React, { useEffect, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { StudentRecord } from '../../core/types';
import { CheckCircle2, AlertCircle } from 'lucide-react';

export const GraduationListModule: React.FC = () => {
  const { activeTenant, dataEngine } = useM2Core();
  const [graduates, setGraduates] = useState<StudentRecord[]>([]);

  const loadGraduates = async () => {
    const list = await dataEngine.getStudents(activeTenant.id);
    const grad = list.filter((s) => s.status === 'graduated');
    setGraduates(grad);
  };

  useEffect(() => {
    loadGraduates();
    const unsub = dataEngine.on('student:updated', () => loadGraduates());
    return () => unsub();
  }, [activeTenant.id]);

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-blue-500/20 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-white tracking-tight">Graduation & Alumni Registry</h2>
        </div>
      </div>

      {/* Graduation Table */}
      <div className="m2-glass-card rounded-xl overflow-hidden shadow-xl shadow-black/50">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-blue-500/20 bg-blue-950/30 text-blue-300">
                <th className="py-3 px-4 font-medium">Admission No</th>
                <th className="py-3 px-4 font-medium">Graduate Name</th>
                <th className="py-3 px-4 font-medium">Cohort / Stream</th>
                <th className="py-3 px-4 font-medium">Graduation Date</th>
                <th className="py-3 px-4 font-medium text-right">Fee Settlement</th>
                <th className="py-3 px-4 font-medium text-center">Clearance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-500/10 text-slate-200">
              {graduates.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No students have been certified for graduation in this school yet.
                  </td>
                </tr>
              ) : (
                graduates.map((g) => {
                  const isCleared = g.totalTuitionPaid >= g.totalTuitionDue;
                  return (
                    <tr key={g.id} className="hover:bg-blue-950/25 transition-colors">
                      <td className="py-3 px-4 font-mono font-medium text-blue-300">{g.admissionNumber}</td>
                      <td className="py-3 px-4 font-medium text-white">{g.fullName}</td>
                      <td className="py-3 px-4 text-slate-300">{g.gradeLevel} · {g.stream}</td>
                      <td className="py-3 px-4 font-mono text-slate-400">{g.graduatedDate || 'Certified'}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-100">
                        ${g.totalTuitionPaid.toLocaleString()} / ${g.totalTuitionDue.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isCleared ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Cleared
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Outstanding
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
