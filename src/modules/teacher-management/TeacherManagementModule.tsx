/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-08: Teacher Management (Simplified & Optimized)
 * Command: M2-SCHOOL-REG-FORM-OPT-001
 * Policy: Faculty and teacher management is under School Admin role.
 * - School Admin registers teachers with the streamlined 7-field form + automatic Staff-YEAR-001 ID.
 * - Teachers have view-only access to the directory, courses, and class allocations.
 * Theme: M2 Glassy Black & Blue
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer, useIsModuleActive } from '../../hooks/useGlobalBackHandler';
import {
  AcademicSubject,
  GeneratedCredentialInfo,
  IdentityActivationSettings,
  ManagedIdentityAccount,
  SchoolSectionCategory,
  TeacherRecord,
  TeacherSubjectAssignment,
} from '../../core/types';
import { AcademicEngine } from '../../core/academic-engine';
import { DEFAULT_INITIAL_PASSWORD, universalIdentityEngine } from '../../core/identity-engine';
import { PayrollModule } from '../payroll/PayrollModule';
import {
  Plus,
  Search,
  CheckCircle2,
  BookOpen,
  GraduationCap,
  Eye,
  Key,
  KeyRound,
  Copy,
  Check,
  Phone,
  MapPin,
  Mail,
  User,
  ShieldAlert,
  Power,
  Award,
  Wallet,
} from 'lucide-react';

const PHONE_COUNTRY_CODES = [
  { code: '+234', label: 'NG (+234)' },
  { code: '+1', label: 'US/CA (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+233', label: 'GH (+233)' },
  { code: '+254', label: 'KE (+254)' },
  { code: '+27', label: 'ZA (+27)' },
  { code: '+971', label: 'AE (+971)' },
  { code: '+91', label: 'IN (+91)' },
];

const FALLBACK_CLASSES = [
  'Nursery 1',
  'Nursery 2',
  'Primary 1',
  'Primary 2',
  'Primary 3',
  'Primary 4',
  'Primary 5',
  'Primary 6',
  'JSS 1',
  'JSS 2',
  'JSS 3',
  'SSS 1',
  'SSS 2',
  'SSS 3',
];

export const TeacherManagementModule: React.FC = () => {
  const { core, activeTenant, dataEngine, academicEngine, userSession, connectivityDriver, modules, permissionEngine } = useM2Core();
  const isModuleActive = useIsModuleActive();
  const canViewPayrollTab =
    modules.some((m) => m.id === 'MOD-17' && m.status === 'installed') &&
    permissionEngine.canAccessModule('MOD-17', userSession, activeTenant.id);
  const [activeTab, setActiveTab] = useState<'directory' | 'payroll'>('directory');
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [assignments, setAssignments] = useState<TeacherSubjectAssignment[]>([]);
  const [availableSubjects, setAvailableSubjects] = useState<AcademicSubject[]>([]);
  const [availableClasses, setAvailableClasses] = useState<string[]>(FALLBACK_CLASSES);
  const [sectionClasses, setSectionClasses] = useState<Record<SchoolSectionCategory, string[]>>(() =>
    AcademicEngine.organizeSectionClasses(FALLBACK_CLASSES)
  );
  const [subjectsByClass, setSubjectsByClass] = useState<Record<string, AcademicSubject[]>>({});
  const [showAllSubjectsOverride, setShowAllSubjectsOverride] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedTeacherProfile, setSelectedTeacherProfile] = useState<TeacherRecord | null>(null);
  const [teacherCredentialsModal, setTeacherCredentialsModal] = useState<GeneratedCredentialInfo | null>(null);
  const [copiedStaffAlert, setCopiedStaffAlert] = useState(false);
  const [activationSettings, setActivationSettings] = useState<IdentityActivationSettings | null>(null);
  const [identityAccounts, setIdentityAccounts] = useState<ManagedIdentityAccount[]>([]);
  const [togglingActivation, setTogglingActivation] = useState(false);
  const [accountActionBusy, setAccountActionBusy] = useState(false);

  // Simplified 7-Field Teacher Registration State + Read-only Staff ID
  const [staffId, setStaffId] = useState('');
  const [fullName, setFullName] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+234');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [selectedSubjectAssignment, setSelectedSubjectAssignment] = useState('');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [subjectsToTeach, setSubjectsToTeach] = useState<string[]>([]);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useBackLayer({
    id: 'mod08-add-teacher-modal',
    priority: 'modal',
    isOpen: showAddModal,
    onClose: () => setShowAddModal(false),
    label: 'Register Teacher',
    isDirty: () =>
      Boolean(
        fullName.trim() ||
          residentialAddress.trim() ||
          phoneNumber.trim() ||
          email.trim() ||
          selectedClasses.length > 0
      ) && !isSubmitting,
    isTransactionPending: () => isSubmitting,
    unsavedMessage: 'You have unsaved teacher registration fields.',
  });

  useBackLayer({
    id: 'mod08-teacher-credentials-modal',
    priority: 'modal',
    isOpen: Boolean(teacherCredentialsModal),
    onClose: () => setTeacherCredentialsModal(null),
    label: 'Teacher Credentials',
  });

  useBackLayer({
    id: 'mod08-teacher-profile-modal',
    priority: 'modal',
    isOpen: Boolean(selectedTeacherProfile),
    onClose: () => setSelectedTeacherProfile(null),
    label: 'Teacher Profile',
  });

  const canManageTeachers = userSession?.role === 'school_admin';
  const isTeacherView = userSession?.role === 'teacher';
  const teacherRegistrationEnabled = activationSettings
    ? activationSettings.teacherRegistrationEnabled
    : true;

  const loadActivationAndAccounts = useCallback(async () => {
    const fallback = universalIdentityEngine.getActivationSettings(activeTenant.id, activeTenant.name);
    const serverList = await core.authEngine.fetchIdentityActivation(activeTenant.id);
    const matched = serverList.find((s) => s.tenantId === activeTenant.id) || fallback;
    setActivationSettings(matched);

    if (canManageTeachers) {
      const accounts = await core.authEngine.fetchIdentityAccounts(activeTenant.id);
      setIdentityAccounts(accounts);
    }
  }, [activeTenant.id, activeTenant.name, canManageTeachers, core.authEngine]);

  const loadSchoolSubjectsAndClasses = useCallback(async () => {
    const snapshot = await academicEngine.syncClassCurriculumFromServer(activeTenant.id);
    if (snapshot) {
      setAvailableSubjects(snapshot.subjects);
      const nextClasses = snapshot.classes.length > 0 ? snapshot.classes : FALLBACK_CLASSES;
      setAvailableClasses(nextClasses);
      setSectionClasses(snapshot.sectionClasses);
      setSubjectsByClass(snapshot.subjectsByClass);
      return;
    }

    // Fallback when offline
    let loadedSubjects: AcademicSubject[] = [];
    try {
      const subjRes = await fetch(`/api/academic/subjects?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        credentials: 'include',
      });
      if (subjRes.ok) {
        const data = await subjRes.json();
        if (Array.isArray(data.subjects)) {
          loadedSubjects = data.subjects;
        }
      }
    } catch {
      // Offline fallback below
    }
    if (loadedSubjects.length === 0) {
      loadedSubjects = await academicEngine.getSubjects(activeTenant.id);
    }

    let loadedClasses: string[] = [];
    try {
      const clsRes = await fetch(`/api/academic/classes?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        credentials: 'include',
      });
      if (clsRes.ok) {
        const data = await clsRes.json();
        if (Array.isArray(data.classes) && data.classes.length > 0) {
          loadedClasses = data.classes;
        }
      }
    } catch {
      // Offline fallback below
    }
    if (loadedClasses.length === 0) {
      const configured = activeTenant.configuration?.classLevels || [];
      loadedClasses = configured.length > 0 ? configured : FALLBACK_CLASSES;
    }

    const organized = AcademicEngine.organizeSectionClasses(
      loadedClasses,
      activeTenant.configuration?.sectionClasses
    );
    setAvailableSubjects(loadedSubjects);
    setAvailableClasses(loadedClasses);
    setSectionClasses(organized);
    setSubjectsByClass(AcademicEngine.buildSubjectsByClass(loadedClasses, loadedSubjects));
  }, [
    academicEngine,
    activeTenant.configuration?.classLevels,
    activeTenant.configuration?.sectionClasses,
    activeTenant.id,
  ]);

  const loadData = useCallback(async () => {
    const [teacherList, localAssignments] = await Promise.all([
      dataEngine.getTeachers(activeTenant.id),
      academicEngine.getTeacherAssignments(activeTenant.id),
    ]);

    let mergedAssignments = [...localAssignments];
    try {
      const res = await fetch(
        `/api/academic/teacher-assignments?tenantId=${encodeURIComponent(activeTenant.id)}`,
        { credentials: 'include' }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.assignments)) {
          const map = new Map<string, TeacherSubjectAssignment>();
          for (const a of localAssignments) map.set(a.id, a);
          for (const a of data.assignments) map.set(a.id, a);
          mergedAssignments = Array.from(map.values());
        }
      }
    } catch {
      // Offline fallback
    }

    setTeachers(teacherList);
    setAssignments(mergedAssignments);
  }, [academicEngine, activeTenant.id, dataEngine]);

  const computeNextTeacherId = useCallback(async (): Promise<string> => {
    try {
      const res = await fetch(`/api/teachers/next-id?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.teacherId) return data.teacherId;
      }
    } catch {
      // Offline fallback below
    }
    return dataEngine.generateNextTeacherId(activeTenant.id);
  }, [activeTenant.id, dataEngine]);

  useEffect(() => {
    if (!isModuleActive || !canManageTeachers) return;
    const intent = connectivityDriver.consumeUiIntent('MOD-08');
    if (intent === 'open_add_teacher') {
      const currentActivation = universalIdentityEngine.getActivationSettings(activeTenant.id, activeTenant.name);
      if (currentActivation.teacherRegistrationEnabled) {
        computeNextTeacherId().then((id) => {
          setStaffId(id);
          setShowAddModal(true);
        });
      }
    }
  }, [isModuleActive, canManageTeachers, connectivityDriver, activeTenant.id, activeTenant.name, computeNextTeacherId]);

  useEffect(() => {
    loadData();
    loadActivationAndAccounts();
    loadSchoolSubjectsAndClasses();
    const unsub = dataEngine.on('teacher:created', () => loadData());
    const unsubDriver = connectivityDriver.subscribeMany(
      [
        'identity:activation_updated',
        'identity:account_updated',
        'teacher:created',
        'academic:classes_updated',
        'academic:curriculum_updated',
        'academic:subject_registered',
        'school:configuration_updated',
      ],
      (env) => {
        if (env.tenantId === activeTenant.id || env.tenantId === 'system') {
          loadActivationAndAccounts();
          loadData();
          loadSchoolSubjectsAndClasses();
        }
      }
    );
    return () => {
      unsub();
      unsubDriver();
    };
  }, [
    activeTenant.id,
    dataEngine,
    connectivityDriver,
    loadActivationAndAccounts,
    loadData,
    loadSchoolSubjectsAndClasses,
  ]);

  const allocatedSubjectsForSelectedClasses = useMemo(() => {
    if (selectedClasses.length === 0) return [] as AcademicSubject[];
    const byId = new Map<string, AcademicSubject>();
    for (const cls of selectedClasses) {
      const list = subjectsByClass[cls] || [];
      for (const subj of list) {
        byId.set(subj.id, subj);
      }
    }
    return Array.from(byId.values());
  }, [selectedClasses, subjectsByClass]);

  const allocatedSubjectIdSet = useMemo(
    () => new Set(allocatedSubjectsForSelectedClasses.map((s) => s.id)),
    [allocatedSubjectsForSelectedClasses]
  );

  const otherSchoolSubjects = useMemo(
    () => availableSubjects.filter((s) => !allocatedSubjectIdSet.has(s.id)),
    [allocatedSubjectIdSet, availableSubjects]
  );

  const visibleSubjectsInMultiSelect = useMemo(() => {
    if (
      selectedClasses.length === 0 ||
      allocatedSubjectsForSelectedClasses.length === 0 ||
      showAllSubjectsOverride
    ) {
      return availableSubjects;
    }
    const extraChecked = availableSubjects.filter(
      (s) => subjectsToTeach.includes(s.id) && !allocatedSubjectIdSet.has(s.id)
    );
    return [...allocatedSubjectsForSelectedClasses, ...extraChecked];
  }, [
    allocatedSubjectIdSet,
    allocatedSubjectsForSelectedClasses,
    availableSubjects,
    selectedClasses.length,
    showAllSubjectsOverride,
    subjectsToTeach,
  ]);

  const filteredTeachers = teachers.filter((t) => {
    const q = searchTerm.toLowerCase();
    return (
      t.fullName.toLowerCase().includes(q) ||
      t.staffId.toLowerCase().includes(q) ||
      (t.specialization || '').toLowerCase().includes(q) ||
      (t.assignedSubjectNames || []).some((s) => s.toLowerCase().includes(q))
    );
  });

  const handleSelectPrimarySubject = (subjectId: string) => {
    setSelectedSubjectAssignment(subjectId);
    if (subjectId && !subjectsToTeach.includes(subjectId)) {
      setSubjectsToTeach((prev) => [...prev, subjectId]);
    }
  };

  const toggleClassAssignment = (className: string) => {
    setSelectedClasses((prev) =>
      prev.includes(className) ? prev.filter((c) => c !== className) : [...prev, className]
    );
  };

  const toggleSubjectToTeach = (subjectId: string) => {
    setSubjectsToTeach((prev) =>
      prev.includes(subjectId) ? prev.filter((s) => s !== subjectId) : [...prev, subjectId]
    );
  };

  const resetTeacherForm = () => {
    setStaffId('');
    setFullName('');
    setResidentialAddress('');
    setPhoneCountryCode('+234');
    setPhoneNumber('');
    setEmail('');
    setSelectedSubjectAssignment('');
    setSelectedClasses([]);
    setSubjectsToTeach([]);
    setShowAllSubjectsOverride(false);
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTeachers) return;
    setErrorMessage(null);

    if (!teacherRegistrationEnabled) {
      setErrorMessage('Teacher registration is currently deactivated for this school.');
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedAddress = residentialAddress.trim();
    const trimmedPhone = phoneNumber.trim();
    const combinedPhone = trimmedPhone.startsWith('+')
      ? trimmedPhone
      : `${phoneCountryCode} ${trimmedPhone}`.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setErrorMessage('Full Name (minimum 2 characters) is required.');
      return;
    }
    if (trimmedAddress.length < 3) {
      setErrorMessage('Residential Address is required.');
      return;
    }
    if (combinedPhone.replace(/\D/g, '').length < 7) {
      setErrorMessage('A valid Phone Number with country code is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('A valid Email Address is required.');
      return;
    }
    if (!selectedSubjectAssignment) {
      setErrorMessage('Please choose a Selected Subject Assignment from the school curriculum.');
      return;
    }
    if (selectedClasses.length === 0) {
      setErrorMessage('Please select at least one Class Assignment.');
      return;
    }

    const effectiveSubjects = subjectsToTeach.length > 0 ? subjectsToTeach : [selectedSubjectAssignment];

    const primarySubjectObj = availableSubjects.find(
      (s) => s.id === selectedSubjectAssignment || s.name === selectedSubjectAssignment
    );
    const primarySubjectName = primarySubjectObj?.name || selectedSubjectAssignment;
    const assignedSubjectNames = Array.from(
      new Set(
        effectiveSubjects.map(
          (sid) => availableSubjects.find((s) => s.id === sid || s.name === sid)?.name || sid
        )
      )
    );

    setIsSubmitting(true);
    try {
      const teacherPayload = {
        tenantId: activeTenant.id,
        simplifiedProfile: true,
        requireCompleteProfile: true,
        fullName: trimmedName,
        residentialAddress: trimmedAddress,
        phoneCountryCode,
        phone: combinedPhone,
        email: trimmedEmail,
        selectedSubjectAssignment,
        specialization: primarySubjectName,
        assignedClasses: selectedClasses,
        assignedGrades: selectedClasses,
        subjectsToTeach: effectiveSubjects,
      };

      let serverTeacherId: string | undefined;
      let serverCreds: GeneratedCredentialInfo | undefined;
      let finalStaffId: string | undefined;

      try {
        const csrf = await core.authEngine.getCsrfToken();
        const apiRes = await fetch('/api/teachers', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
          },
          body: JSON.stringify(teacherPayload),
        });
        if (apiRes.ok) {
          const apiData = await apiRes.json();
          serverTeacherId = apiData.teacher?.id;
          finalStaffId = apiData.teacher?.staffId;
          serverCreds = apiData.credentials;
        } else if (apiRes.status >= 400 && apiRes.status !== 401) {
          const errData = await apiRes.json().catch(() => ({}));
          setErrorMessage(errData.error || 'Failed to register teacher.');
          return;
        }
      } catch {
        // Offline / local fallback
      }

      const newTeacherRecord = await dataEngine.addTeacher(
        activeTenant.id,
        {
          ...(serverTeacherId ? { id: serverTeacherId } : {}),
          ...(finalStaffId ? { staffId: finalStaffId } : {}),
          fullName: trimmedName,
          residentialAddress: trimmedAddress,
          phone: combinedPhone,
          email: trimmedEmail,
          specialization: primarySubjectName,
          selectedSubjectAssignment,
          selectedSubjectName: primarySubjectName,
          assignedGrades: selectedClasses,
          assignedClasses: selectedClasses,
          subjectsToTeach: effectiveSubjects,
          assignedSubjectNames,
          status: 'active',
          hiredDate: new Date().toISOString().split('T')[0],
        } as any
      );

      // Persist multi-subject & multi-class assignments in AcademicEngine
      const uniqueSubjectsForAssign = Array.from(new Set([selectedSubjectAssignment, ...effectiveSubjects]));
      for (const subjId of uniqueSubjectsForAssign) {
        const resolvedSubj = availableSubjects.find((s) => s.id === subjId || s.name === subjId);
        if (!resolvedSubj) continue;
        for (const classLevel of selectedClasses) {
          await academicEngine.assignTeacherToSubject(
            activeTenant.id,
            {
              teacherId: newTeacherRecord.id,
              teacherName: newTeacherRecord.fullName,
              subjectId: resolvedSubj.id,
              classLevel,
              stream: 'All Streams',
            },
            userSession
          );
        }
      }

      const resolvedStaffId = finalStaffId || newTeacherRecord.staffId;
      const credsToShow = serverCreds || newTeacherRecord.generatedCredentials;
      if (credsToShow) {
        setTeacherCredentialsModal(credsToShow);
      }

      setStatusMessage(
        `Faculty member ${trimmedName} registered with Teacher ID ${resolvedStaffId} (${assignedSubjectNames.join(', ')} · ${selectedClasses.join(', ')}).`
      );
      resetTeacherForm();
      setShowAddModal(false);
      await loadData();
      await loadActivationAndAccounts();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to add teacher.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleTeacherRegistration = async (enabled: boolean) => {
    if (!canManageTeachers) return;
    setTogglingActivation(true);
    setErrorMessage(null);
    try {
      const serverRes = await core.authEngine.updateIdentityActivation(activeTenant.id, {
        teacherRegistrationEnabled: enabled,
      });
      if (serverRes.success && serverRes.settings) {
        setActivationSettings(serverRes.settings);
      }
      const localUpdated = universalIdentityEngine.setActivationSettings(
        activeTenant.id,
        activeTenant.name,
        { teacherRegistrationEnabled: enabled },
        userSession?.fullName
      );
      if (!serverRes.success) {
        if (serverRes.error && !serverRes.error.includes('connect') && !serverRes.error.includes('Session')) {
          setErrorMessage(serverRes.error);
          return;
        }
        setActivationSettings(localUpdated);
      }
      connectivityDriver.dispatchSync({
        event: 'identity:activation_updated',
        sourceModule: 'MOD-08',
        tenantId: activeTenant.id,
        actorSession: userSession,
        payload: { tenantId: activeTenant.id, teacherRegistrationEnabled: enabled },
      });
      setStatusMessage(
        `Teacher registration is now ${enabled ? 'ACTIVATED' : 'DEACTIVATED'} for ${activeTenant.name}.`
      );
    } finally {
      setTogglingActivation(false);
    }
  };

  const handleAdminResetTeacherPassword = async (teacher: TeacherRecord) => {
    if (!canManageTeachers) return;
    setAccountActionBusy(true);
    setErrorMessage(null);
    try {
      const linked = identityAccounts.find(
        (acc) =>
          acc.staffId?.toUpperCase() === teacher.staffId.toUpperCase() ||
          acc.username.toUpperCase() === teacher.staffId.toUpperCase()
      );
      if (!linked) {
        setErrorMessage(`Could not locate active portal user account for ${teacher.staffId}.`);
        return;
      }
      const res = await core.authEngine.resetUserPasswordByAdmin(linked.id);
      if (res.success) {
        setStatusMessage(
          res.message ||
            `Password for ${teacher.fullName} (${teacher.staffId}) reset to default onboarding policy.`
        );
      } else {
        setErrorMessage(res.error || 'Failed to reset teacher password.');
      }
    } finally {
      setAccountActionBusy(false);
    }
  };

  const handleToggleTeacherAccountStatus = async (teacher: TeacherRecord, targetActive: boolean) => {
    if (!canManageTeachers) return;
    setAccountActionBusy(true);
    setErrorMessage(null);
    try {
      const linked = identityAccounts.find(
        (acc) =>
          acc.staffId?.toUpperCase() === teacher.staffId.toUpperCase() ||
          acc.username.toUpperCase() === teacher.staffId.toUpperCase()
      );
      if (!linked) {
        setErrorMessage(`Could not locate portal account for ${teacher.staffId}.`);
        return;
      }
      const res = await core.authEngine.setIdentityAccountStatus(linked.id, targetActive);
      if (res.success) {
        setStatusMessage(
          `Teacher account ${teacher.staffId} ${targetActive ? 'activated' : 'deactivated'}.`
        );
        await loadActivationAndAccounts();
      } else {
        setErrorMessage(res.error || 'Failed to update teacher account status.');
      }
    } finally {
      setAccountActionBusy(false);
    }
  };

  const handleOpenAddModal = async () => {
    if (!teacherRegistrationEnabled) {
      setErrorMessage('Teacher registration is disabled for this school. Activate it to register new faculty.');
      return;
    }
    setErrorMessage(null);
    await loadSchoolSubjectsAndClasses();
    const nextId = await computeNextTeacherId();
    setStaffId(nextId);
    setShowAddModal(true);
  };

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-blue-500/20 pb-4">
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-white tracking-tight">Faculty &amp; Teacher Directory</h2>
          {canViewPayrollTab && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('directory')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'directory'
                    ? 'bg-blue-600/90 text-white border-blue-300/60'
                    : 'bg-slate-900/70 text-slate-300 border-blue-500/30 hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Teachers Directory</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('payroll')}
                data-testid="teacher-tab-payroll"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'payroll'
                    ? 'bg-emerald-600/90 text-white border-emerald-300/60'
                    : 'bg-slate-900/70 text-slate-300 border-emerald-500/30 hover:text-white'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Staff Payroll &amp; Leave</span>
              </button>
            </div>
          )}
        </div>

        {/* Add Faculty Member & Activation Controls (School Admin Only) */}
        {activeTab === 'directory' && canManageTeachers && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={togglingActivation}
              onClick={() => handleToggleTeacherRegistration(!teacherRegistrationEnabled)}
              data-testid="toggle-teacher-registration-btn"
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                teacherRegistrationEnabled
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200 hover:bg-emerald-950'
                  : 'bg-amber-950/60 border-amber-500/40 text-amber-200 hover:bg-amber-950'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{teacherRegistrationEnabled ? 'Reg: Active' : 'Reg: Disabled'}</span>
            </button>

            {teacherRegistrationEnabled && (
              <button
                type="button"
                onClick={handleOpenAddModal}
                data-testid="add-faculty-member-btn"
                className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors shadow-md shadow-blue-600/30 border border-blue-400/30 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Teacher
              </button>
            )}
          </div>
        )}
      </div>

      {activeTab === 'payroll' && canViewPayrollTab ? (
        <PayrollModule />
      ) : (
      <>
      {!teacherRegistrationEnabled && (
        <div
          data-testid="teacher-registration-disabled-banner"
          className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Teacher registration is disabled for <strong>{activeTenant.name}</strong>. Existing accounts remain active.
            </span>
          </div>
          {canManageTeachers && (
            <button
              type="button"
              disabled={togglingActivation}
              onClick={() => handleToggleTeacherRegistration(true)}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] shrink-0 cursor-pointer"
            >
              Activate Reg
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <div className="p-3 bg-emerald-950/70 border border-emerald-500/30 rounded-xl text-xs font-medium text-emerald-300 flex items-center gap-2 backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && !showAddModal && (
        <div className="p-3 bg-rose-950/70 border border-rose-500/30 rounded-xl text-xs font-medium text-rose-300 flex items-center justify-between gap-2 backdrop-blur-md">
          <span>{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-300 hover:text-white cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Search Input */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-blue-400" />
        <input
          type="text"
          placeholder="Search by teacher name, staff ID, or subject..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full text-xs pl-9 pr-3 py-2.5 min-h-[42px] rounded-lg border border-blue-500/30 bg-slate-900/80 text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 backdrop-blur-sm"
        />
      </div>

      {/* Teachers Directory Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTeachers.map((t) => {
          const teacherAssignments = assignments.filter(
            (a) =>
              a.teacherId === t.id ||
              a.teacherName.toLowerCase() === t.fullName.toLowerCase()
          );

          const classesList = t.assignedClasses && t.assignedClasses.length > 0
            ? t.assignedClasses
            : t.assignedGrades || [];

          const subjectsList = t.assignedSubjectNames && t.assignedSubjectNames.length > 0
            ? t.assignedSubjectNames
            : [t.selectedSubjectName || t.specialization].filter(Boolean);

          return (
            <div key={t.id} className="m2-glass-card rounded-xl p-5 space-y-3.5 shadow-lg shadow-black/50 border border-slate-800/80 hover:border-blue-500/30 transition-all">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 text-purple-400 shrink-0" />
                    <span>{t.fullName}</span>
                  </h3>
                  <span className="text-[11px] font-mono text-blue-400 font-medium tabular-nums">{t.staffId}</span>
                </div>
                <span className="text-[10px] font-mono font-medium text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded">
                  Active
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <div>
                  <span className="text-slate-400">Primary Subject: </span>
                  <span className="font-medium text-slate-200">{t.selectedSubjectName || t.specialization}</span>
                </div>
                {subjectsList.length > 1 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {subjectsList.map((subj) => (
                      <span
                        key={subj}
                        className="px-2 py-0.5 rounded bg-blue-950/70 border border-blue-500/25 text-blue-200 text-[10px]"
                      >
                        {subj}
                      </span>
                    ))}
                  </div>
                )}
                <div>
                  <span className="text-slate-400">Email: </span>
                  <span className="text-slate-300 font-mono text-[11px] break-all">{t.email}</span>
                </div>
                <div>
                  <span className="text-slate-400">Phone: </span>
                  <span className="text-slate-300 font-mono text-[11px] tabular-nums">{t.phone}</span>
                </div>
                {t.residentialAddress && (
                  <div>
                    <span className="text-slate-400">Address: </span>
                    <span className="text-slate-300 text-[11px]">{t.residentialAddress}</span>
                  </div>
                )}

                {/* Assigned Classes & Courses */}
                <div className="pt-2 border-t border-slate-800/80">
                  <span className="text-[11px] font-semibold text-slate-300 block mb-1.5 flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 text-blue-400" />
                    <span>Assigned Classes &amp; Subjects:</span>
                  </span>

                  {teacherAssignments.length > 0 ? (
                    <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                      {teacherAssignments.slice(0, 6).map((assign) => (
                        <div
                          key={assign.id}
                          className="px-2 py-1 rounded bg-slate-900/80 border border-blue-500/20 text-[11px] text-slate-200 flex items-center justify-between gap-2"
                        >
                          <span className="font-medium text-blue-300 truncate">
                            {assign.subjectName}
                          </span>
                          <span className="font-mono text-[10px] text-purple-300 shrink-0">
                            {assign.classLevel}
                          </span>
                        </div>
                      ))}
                      {teacherAssignments.length > 6 && (
                        <div className="text-[10px] text-slate-400 font-mono pl-1">
                          +{teacherAssignments.length - 6} more allocations
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1 text-[11px]">
                      {classesList.map((g) => (
                        <span key={g} className="px-2 py-0.5 bg-blue-950/60 border border-blue-500/20 rounded text-blue-300 font-mono text-[10px]">
                          {g}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-800/60 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedTeacherProfile(t)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-blue-500/30 text-blue-300 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    Profile
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Simplified 7-Field Add Teacher Modal (School Admin Only) */}
      {showAddModal && canManageTeachers && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Register Teacher"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4"
        >
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-[#0b132b] rounded-2xl shadow-2xl border border-blue-500/30 p-5 sm:p-6 space-y-4 text-slate-100">
            <div className="flex items-center justify-between border-b border-blue-500/20 pb-3">
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" />
                Register Teacher
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white text-sm p-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {errorMessage && (
              <div className="p-3 bg-rose-950/80 border border-rose-500/40 rounded-xl text-xs font-medium text-rose-200 flex items-center justify-between gap-2">
                <span>{errorMessage}</span>
                <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-300 hover:text-white cursor-pointer">
                  ✕
                </button>
              </div>
            )}

            <form
              onSubmit={handleCreateTeacher}
              noValidate
              data-testid="simplified-teacher-registration-form"
              className="space-y-4 text-xs"
            >
              {/* Auto-generated Read-Only Teacher ID & Default Password Info */}
              <div className="p-3 rounded-xl bg-slate-900/85 border border-blue-500/25 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="teacherStaffId" className="block text-[11px] text-slate-400 mb-1">
                    Teacher ID (Auto-Generated · Login Username)
                  </label>
                  <input
                    id="teacherStaffId"
                    type="text"
                    value={
                      staffId ||
                      `${activationSettings?.studentIdPrefix || universalIdentityEngine.getSchoolPrefix(activeTenant.id, activeTenant.name)}-STF-${new Date().getFullYear()}-001`
                    }
                    readOnly
                    className="w-full text-xs p-2.5 min-h-[40px] rounded-lg border border-blue-500/25 bg-slate-950/90 text-sky-300 font-mono tabular-nums cursor-not-allowed focus:outline-none"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-slate-400 mb-1">
                    Initial Onboarding Password
                  </span>
                  <div className="w-full text-xs p-2.5 min-h-[40px] rounded-lg border border-blue-500/25 bg-slate-950/90 text-amber-300 font-mono flex items-center">
                    Default ({DEFAULT_INITIAL_PASSWORD})
                  </div>
                </div>
              </div>

              {/* Field 1: Full Name */}
              <div>
                <label htmlFor="teacherFullName" className="block font-medium text-slate-300 mb-1">
                  1. Full Name *
                </label>
                <input
                  id="teacherFullName"
                  type="text"
                  placeholder="e.g. Malama Aisha Yusuf"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full p-2.5 min-h-[44px] rounded-xl border border-blue-500/30 bg-slate-900 text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Field 2: Residential Address */}
              <div>
                <label htmlFor="teacherResidentialAddress" className="block font-medium text-slate-300 mb-1">
                  2. Residential Address *
                </label>
                <input
                  id="teacherResidentialAddress"
                  type="text"
                  placeholder="Street address, neighborhood, and city"
                  value={residentialAddress}
                  onChange={(e) => setResidentialAddress(e.target.value)}
                  className="w-full p-2.5 min-h-[44px] rounded-xl border border-blue-500/30 bg-slate-900 text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Field 3 & 4: Phone Number (with Country Code) & Email Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="teacherPhoneNumber" className="block font-medium text-slate-300 mb-1">
                    3. Phone Number *
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country Code"
                      value={phoneCountryCode}
                      onChange={(e) => setPhoneCountryCode(e.target.value)}
                      className="w-28 shrink-0 p-2 min-h-[44px] rounded-xl border border-blue-500/30 bg-slate-900 text-white font-mono text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {PHONE_COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code} className="bg-slate-950 text-white">
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      id="teacherPhoneNumber"
                      type="tel"
                      placeholder="803 000 0000"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="flex-1 min-w-0 p-2.5 min-h-[44px] rounded-xl border border-blue-500/30 bg-slate-900 font-mono tabular-nums text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="teacherEmailAddress" className="block font-medium text-slate-300 mb-1">
                    4. Email Address *
                  </label>
                  <input
                    id="teacherEmailAddress"
                    type="email"
                    placeholder="teacher@school.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full p-2.5 min-h-[44px] rounded-xl border border-blue-500/30 bg-slate-900 text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    required
                  />
                </div>
              </div>

              {/* Field 5: Selected Subject Assignment (Dropdown populated from school & class-allocated subjects) */}
              <div>
                <label htmlFor="selectedSubjectAssignment" className="block font-medium text-slate-300 mb-1">
                  5. Selected Subject Assignment *
                </label>
                <select
                  id="selectedSubjectAssignment"
                  value={selectedSubjectAssignment}
                  onChange={(e) => handleSelectPrimarySubject(e.target.value)}
                  className="w-full p-2.5 min-h-[44px] rounded-xl border border-blue-500/30 bg-slate-900 text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  required
                >
                  <option value="" className="bg-slate-950 text-slate-400">
                    Select primary subject assignment...
                  </option>
                  {selectedClasses.length > 0 && allocatedSubjectsForSelectedClasses.length > 0 ? (
                    <>
                      <optgroup label={`Allocated to Selected Classes (${allocatedSubjectsForSelectedClasses.length})`}>
                        {allocatedSubjectsForSelectedClasses.map((subj) => (
                          <option key={subj.id} value={subj.id} className="bg-slate-950 text-white">
                            {subj.name} ({subj.code})
                          </option>
                        ))}
                      </optgroup>
                      {otherSchoolSubjects.length > 0 && (
                        <optgroup label="Other School Subjects">
                          {otherSchoolSubjects.map((subj) => (
                            <option key={subj.id} value={subj.id} className="bg-slate-950 text-white">
                              {subj.name} ({subj.code})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </>
                  ) : (
                    availableSubjects.map((subj) => (
                      <option key={subj.id} value={subj.id} className="bg-slate-950 text-white">
                        {subj.name} ({subj.code} · {subj.sectionCategory})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Field 6: Selected Class Assignment (Multi-select populated from configured school classes) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-medium text-slate-300">
                    6. Selected Class Assignment *{' '}
                    <span className="text-[11px] font-mono text-sky-400">
                      ({selectedClasses.length} selected · multiple allowed)
                    </span>
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedClasses([...availableClasses])}
                      className="text-sky-400 hover:text-sky-300 underline cursor-pointer"
                    >
                      Select All
                    </button>
                    {selectedClasses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedClasses([])}
                        className="text-slate-400 hover:text-white underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div
                  data-testid="teacher-class-multiselect"
                  className="space-y-2.5 max-h-48 overflow-y-auto p-2.5 rounded-xl bg-slate-950/60 border border-blue-500/20"
                >
                  {(['Nursery', 'Primary', 'Secondary', 'Higher'] as SchoolSectionCategory[]).map((division) => {
                    const divClasses = sectionClasses[division] || [];
                    if (divClasses.length === 0) return null;
                    return (
                      <div key={division} className="space-y-1.5">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          {division} Classes
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {divClasses.map((cls) => {
                            const checked = selectedClasses.includes(cls);
                            const clsSubjCount = (subjectsByClass[cls] || []).length;
                            return (
                              <button
                                key={cls}
                                type="button"
                                onClick={() => toggleClassAssignment(cls)}
                                data-testid={`class-option-${cls}`}
                                className={`min-h-[40px] px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-medium flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                                  checked
                                    ? 'bg-blue-600/25 border-blue-400 text-white'
                                    : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:border-blue-500/40'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                      checked
                                        ? 'bg-blue-500 border-blue-400 text-white'
                                        : 'border-slate-500 bg-slate-950'
                                    }`}
                                  >
                                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                                  </span>
                                  <span className="truncate">{cls}</span>
                                </span>
                                {clsSubjCount > 0 && (
                                  <span className="text-[10px] font-mono tabular-nums text-sky-300 shrink-0">
                                    {clsSubjCount}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Field 7: Subject(s) to Teach (Multi-select populated from class-allocated school subjects) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-medium text-slate-300">
                    7. Subject(s) to Teach *{' '}
                    <span className="text-[11px] font-mono text-sky-400">
                      ({subjectsToTeach.length} selected · multiple allowed)
                    </span>
                  </label>
                  <div className="flex items-center gap-3 text-[11px]">
                    {selectedClasses.length > 0 && allocatedSubjectsForSelectedClasses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllSubjectsOverride((v) => !v)}
                        className="text-sky-400 hover:text-sky-300 underline cursor-pointer"
                      >
                        {showAllSubjectsOverride
                          ? 'Show class-allocated only'
                          : `Show all school subjects (${availableSubjects.length})`}
                      </button>
                    )}
                    {subjectsToTeach.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSubjectsToTeach([])}
                        className="text-slate-400 hover:text-white underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                {selectedClasses.length > 0 && (
                  <p className="text-[11px] text-slate-400">
                    {allocatedSubjectsForSelectedClasses.length > 0
                      ? `Showing ${visibleSubjectsInMultiSelect.length} subject(s) allocated to ${selectedClasses.join(', ')}.`
                      : `No subjects specifically allocated to ${selectedClasses.join(', ')} yet — showing all configured school subjects.`}
                  </p>
                )}
                <div
                  data-testid="teacher-subjects-multiselect"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto p-2.5 rounded-xl bg-slate-950/60 border border-blue-500/20"
                >
                  {visibleSubjectsInMultiSelect.map((subj) => {
                    const checked = subjectsToTeach.includes(subj.id);
                    const matchedClasses = selectedClasses.filter((cls) =>
                      (subj.applicableGrades || []).some(
                        (g) => g.trim().toLowerCase() === cls.trim().toLowerCase()
                      )
                    );
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => toggleSubjectToTeach(subj.id)}
                        data-testid={`subject-option-${subj.code}`}
                        className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-left text-[11px] font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-100'
                            : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:border-blue-500/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                              checked
                                ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                : 'border-slate-500 bg-slate-950'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span className="truncate">{subj.name}</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 truncate max-w-[120px]">
                          {matchedClasses.length > 0 ? matchedClasses.join(', ') : subj.code}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 flex flex-wrap justify-end gap-2 border-t border-blue-500/20">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 rounded-xl hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-testid="teacher-submit-btn"
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-500 disabled:opacity-50 shadow-md shadow-blue-600/30 cursor-pointer"
                >
                  {isSubmitting ? 'Registering Teacher...' : 'Save Faculty Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Teacher Credentials Modal */}
      {teacherCredentialsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-md m2-glass-card rounded-2xl border border-blue-500/40 p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-blue-500/20 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-950/80 border border-blue-500/30 text-blue-400">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Teacher Credentials Generated</h3>
                </div>
              </div>
              <button
                onClick={() => setTeacherCredentialsModal(null)}
                className="text-slate-400 hover:text-white text-xs font-mono p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs font-mono">
              <div className="flex justify-between items-center py-1 border-b border-slate-900">
                <span className="text-slate-400 text-[11px]">Username (Staff ID):</span>
                <span className="text-blue-400 font-bold text-xs bg-blue-950/40 px-2 py-0.5 rounded border border-blue-500/20">
                  {teacherCredentialsModal.staffId || teacherCredentialsModal.username}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-400 text-[11px]">Initial Password:</span>
                <span className="text-amber-300 font-bold text-xs bg-amber-950/40 px-2 py-0.5 rounded border border-amber-500/20">
                  {teacherCredentialsModal.initialPassword || `Default (${DEFAULT_INITIAL_PASSWORD})`}
                </span>
              </div>
            </div>

            {copiedStaffAlert && (
              <div className="p-2 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[11px] flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Teacher onboarding slip copied to clipboard!</span>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const loginId = teacherCredentialsModal.staffId || teacherCredentialsModal.username;
                  const passNote = teacherCredentialsModal.initialPassword || `Default onboarding password (${DEFAULT_INITIAL_PASSWORD})`;
                  const text = `M2 Schools - Teacher Login Credentials\nSchool: ${activeTenant.name}\nStaff ID (Username): ${loginId}\nInitial Password: ${passNote}\nPortal: Sign in using Staff ID only at M2 Schools portal`;
                  navigator.clipboard.writeText(text);
                  setCopiedStaffAlert(true);
                  setTimeout(() => setCopiedStaffAlert(false), 3000);
                }}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-md shadow-blue-600/30 flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Login</span>
              </button>
              <button
                type="button"
                onClick={() => setTeacherCredentialsModal(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-xl border border-slate-700 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teacher Profile Modal (Supports Both Simplified & Historical Records) */}
      {selectedTeacherProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-lg m2-glass-card rounded-2xl border border-blue-500/40 p-6 space-y-4 text-slate-100 shadow-2xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-blue-500/20 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-950 border border-blue-500/40 flex items-center justify-center text-blue-300">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">{selectedTeacherProfile.fullName}</h3>
                  <div className="text-xs font-mono text-blue-300">
                    {selectedTeacherProfile.staffId}
                    {selectedTeacherProfile.sectionCategory ? ` · ${selectedTeacherProfile.sectionCategory} Section` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTeacherProfile(null)}
                className="text-slate-400 hover:text-white text-sm cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-slate-400 block text-[10px] font-mono uppercase">Primary Subject Assignment</span>
                <div className="font-semibold text-white mt-0.5">
                  {selectedTeacherProfile.selectedSubjectName || selectedTeacherProfile.specialization}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-slate-400 block text-[10px] font-mono uppercase">Assigned Classes</span>
                <div className="font-mono font-semibold text-blue-300 mt-0.5">
                  {(selectedTeacherProfile.assignedClasses || selectedTeacherProfile.assignedGrades || []).join(', ') || '—'}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 text-xs">
              <div className="text-slate-300 flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="font-mono tabular-nums">{selectedTeacherProfile.phone}</span>
              </div>
              <div className="text-slate-300 flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="font-mono break-all">{selectedTeacherProfile.email}</span>
              </div>
              <div className="text-slate-300 flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span>{selectedTeacherProfile.residentialAddress || 'Not specified'}</span>
              </div>
              {selectedTeacherProfile.assignedSubjectNames && selectedTeacherProfile.assignedSubjectNames.length > 0 && (
                <div className="pt-2 border-t border-slate-800/80">
                  <span className="text-slate-400 block text-[10px] font-mono uppercase mb-1">Subject(s) to Teach</span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTeacherProfile.assignedSubjectNames.map((name) => (
                      <span
                        key={name}
                        className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/30 text-emerald-200 text-[11px]"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {(selectedTeacherProfile.qualification || selectedTeacherProfile.emergencyContactName) && (
                <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center gap-2">
                  <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    {selectedTeacherProfile.qualification ? `Qualification: ${selectedTeacherProfile.qualification}` : ''}
                    {selectedTeacherProfile.qualification && selectedTeacherProfile.emergencyContactName ? ' · ' : ''}
                    {selectedTeacherProfile.emergencyContactName
                      ? `Emergency: ${selectedTeacherProfile.emergencyContactName}`
                      : ''}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              {canManageTeachers && (() => {
                const linkedAcc = identityAccounts.find(
                  (acc) =>
                    acc.staffId?.toUpperCase() === selectedTeacherProfile.staffId.toUpperCase() ||
                    acc.username.toUpperCase() === selectedTeacherProfile.staffId.toUpperCase()
                );
                const isAccActive = linkedAcc ? linkedAcc.isActive : true;
                return (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={accountActionBusy || !linkedAcc}
                      onClick={() => handleAdminResetTeacherPassword(selectedTeacherProfile)}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-amber-200 bg-amber-950/70 hover:bg-amber-900/80 border border-amber-500/40 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Reset Password</span>
                    </button>
                    {linkedAcc && (
                      <button
                        type="button"
                        disabled={accountActionBusy}
                        onClick={() => handleToggleTeacherAccountStatus(selectedTeacherProfile, !isAccActive)}
                        className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-xl border flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                          isAccActive
                            ? 'text-rose-200 bg-rose-950/70 hover:bg-rose-900/80 border-rose-500/40'
                            : 'text-emerald-200 bg-emerald-950/70 hover:bg-emerald-900/80 border-emerald-500/40'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{isAccActive ? 'Disable' : 'Activate'}</span>
                      </button>
                    )}
                  </div>
                );
              })()}
              <button
                type="button"
                onClick={() => setSelectedTeacherProfile(null)}
                className="min-h-[38px] px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-xl cursor-pointer ml-auto"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
