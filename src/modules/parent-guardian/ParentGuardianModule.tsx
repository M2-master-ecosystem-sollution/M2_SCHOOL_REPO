/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-15: Parent & Guardian Portal (School Admin & Student ONLY)
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Phone, Plus, Trash2, UserCheck, Users } from 'lucide-react';
import { useM2Core } from '../../hooks/useM2Core';
import { buildWhatsAppHref, opsRequest } from '../../lib/ops-api';
import { StudentRecord } from '../../core/types';

interface GuardianLink {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  classLevel: string;
  guardianName: string;
  relationship: string;
  phone: string;
  email?: string;
  address?: string;
  isEmergencyContact: boolean;
  notes?: string;
  createdAt: string;
}

export const ParentGuardianModule: React.FC = () => {
  const { activeTenant, userSession, studentEngine } = useM2Core();
  const isAdmin = userSession?.role === 'school_admin';
  const isStudent = userSession?.role === 'student';

  const [guardians, setGuardians] = useState<GuardianLink[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [classLevel, setClassLevel] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [relationship, setRelationship] = useState('Father');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [isEmergencyContact, setIsEmergencyContact] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await opsRequest<{ guardians: GuardianLink[] }>(
        `/api/ops/guardians?tenantId=${encodeURIComponent(activeTenant.id)}`
      );
      setGuardians(data.guardians || []);
      if (isAdmin) {
        const list = await studentEngine.getStudents(activeTenant.id);
        setStudents(list || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load guardian records.');
    } finally {
      setLoading(false);
    }
  }, [activeTenant.id, isAdmin, studentEngine]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePickStudent = (sid: string) => {
    setSelectedStudentId(sid);
    const found = students.find((s) => s.id === sid);
    if (found) {
      setStudentName(found.fullName);
      setAdmissionNumber(found.admissionNumber || found.publicId || '');
      setClassLevel(`${found.gradeLevel} ${found.stream || ''}`.trim());
      if (found.guardianName && !guardianName) setGuardianName(found.guardianName);
      if (found.guardianPhone && !phone) setPhone(found.guardianPhone);
      if (found.guardianEmail && !email) setEmail(found.guardianEmail);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await opsRequest<{ guardian: GuardianLink }>('/api/ops/guardians', {
        method: 'POST',
        body: {
          tenantId: activeTenant.id,
          studentId: selectedStudentId || undefined,
          studentName,
          admissionNumber,
          classLevel,
          guardianName,
          relationship,
          phone,
          email,
          address,
          isEmergencyContact,
        },
      });
      setGuardians((prev) => [res.guardian, ...prev]);
      setSelectedStudentId('');
      setStudentName('');
      setAdmissionNumber('');
      setClassLevel('');
      setGuardianName('');
      setPhone('');
      setEmail('');
      setAddress('');
    } catch (err: any) {
      setError(err.message || 'Failed to link guardian.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await opsRequest(`/api/ops/guardians/${id}?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        method: 'DELETE',
      });
      setGuardians((prev) => prev.filter((g) => g.id !== id));
    } catch (err: any) {
      setError(err.message || 'Failed to remove link.');
    }
  };

  if (!isAdmin && !isStudent) {
    return (
      <div className="m2-glass-card rounded-2xl p-6 text-center text-rose-300 border border-rose-500/40">
        Access Restricted: Parent &amp; Guardian Portal is available only to School Admin and Student accounts.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 border border-blue-500/30">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-cyan-400" />
          Parent &amp; Guardian Portal
        </h2>
        <p className="text-xs text-slate-300 mt-0.5">
          {isAdmin
            ? `Link parents/guardians to students, manage emergency contacts, and coordinate with families at ${activeTenant.name}.`
            : 'View your registered parent or guardian contact details and share quick updates with home.'}
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className={`grid grid-cols-1 ${isAdmin ? 'lg:grid-cols-3' : ''} gap-4`}>
        {isAdmin && (
          <form onSubmit={handleCreate} className="m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyan-400" /> Link Parent / Guardian
            </h3>
            {students.length > 0 && (
              <select
                value={selectedStudentId}
                onChange={(e) => handlePickStudent(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
              >
                <option value="">Select existing student (optional)</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.gradeLevel})
                  </option>
                ))}
              </select>
            )}
            <input
              required
              placeholder="Student Full Name"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Admission No."
                value={admissionNumber}
                onChange={(e) => setAdmissionNumber(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
              />
              <input
                placeholder="Class (e.g. JSS 1)"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
              />
            </div>
            <input
              required
              placeholder="Parent / Guardian Full Name"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
              >
                <option>Father</option>
                <option>Mother</option>
                <option>Guardian</option>
                <option>Uncle</option>
                <option>Aunt</option>
                <option>Sponsor</option>
              </select>
              <input
                required
                placeholder="Phone Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
              />
            </div>
            <input
              type="email"
              placeholder="Email (optional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <input
              placeholder="Residential Address (optional)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
            />
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isEmergencyContact}
                onChange={(e) => setIsEmergencyContact(e.target.checked)}
              />
              Primary emergency contact
            </label>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-blue-300/70 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Linking...' : 'Save Guardian Link'}
            </button>
          </form>
        )}

        <div className={`${isAdmin ? 'lg:col-span-2' : ''} m2-glass-card rounded-2xl p-4 border border-slate-700/70 space-y-3`}>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            {isAdmin ? `Linked Guardians (${guardians.length})` : 'My Parent / Guardian Contacts'}
          </h3>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading guardian contacts...</div>
          ) : guardians.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              {isAdmin
                ? 'No parent or guardian links added yet. Use the form to connect guardians with students.'
                : 'No parent or guardian contact has been linked to your account yet. Please contact School Admin.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {guardians.map((g) => (
                <div
                  key={g.id}
                  className="rounded-xl bg-slate-950/70 border border-slate-700/80 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{g.guardianName}</div>
                      <div className="text-[11px] text-cyan-300">
                        {g.relationship} · Student: {g.studentName}
                      </div>
                      {(g.admissionNumber || g.classLevel) && (
                        <div className="text-[11px] text-slate-400">
                          {g.admissionNumber} {g.classLevel ? `· ${g.classLevel}` : ''}
                        </div>
                      )}
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(g.id)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950 border border-slate-700 text-slate-400 hover:text-rose-300 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-slate-300 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{g.phone}</span>
                    </div>
                    {g.email && <div className="text-[11px] text-slate-400">{g.email}</div>}
                    {g.address && <div className="text-[11px] text-slate-400">{g.address}</div>}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-semibold text-amber-300">
                      {g.isEmergencyContact ? 'Emergency Contact' : 'Secondary Contact'}
                    </span>
                    <a
                      href={buildWhatsAppHref(
                        g.phone,
                        `Hello ${g.guardianName}, update from ${activeTenant.name} regarding ${g.studentName}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-emerald-700/80 hover:bg-emerald-600 border border-emerald-400/60 text-white text-[11px] font-semibold"
                    >
                      WhatsApp
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
