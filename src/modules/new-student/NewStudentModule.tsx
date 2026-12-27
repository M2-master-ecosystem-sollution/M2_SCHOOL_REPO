/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-04: Student Registration (Simplified & Optimized)
 * Command: M2-SCHOOL-REG-FORM-OPT-001
 * Single-page, streamlined intake covering Academic Placement, Student Information,
 * and a single Guardian Contact record with automated SCH-YEAR-001 ID generation.
 * Theme: M2 Glassy Black & Blue
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer, useScreenBackGuard } from '../../hooks/useGlobalBackHandler';
import {
  AcademicSubject,
  GeneratedCredentialInfo,
  IdentityActivationSettings,
  SchoolSectionCategory,
  StudentRecord,
} from '../../core/types';
import { AcademicEngine } from '../../core/academic-engine';
import {
  AdmitStudentPayload,
  StudentInformationEngine,
} from '../../core/student-engine';
import { DEFAULT_INITIAL_PASSWORD, universalIdentityEngine } from '../../core/identity-engine';
import {
  AlertCircle,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Key,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';

interface NewStudentModuleProps {
  onSuccessNavigate?: () => void;
}

const DEFAULT_SECTION_GRADES: Record<SchoolSectionCategory, string[]> = {
  Nursery: ['Nursery 1', 'Nursery 2', 'Nursery 3'],
  Primary: ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'],
  Secondary: ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'],
  Higher: ['100 Level', '200 Level', '300 Level', '400 Level', 'ND 1', 'HND 1'],
};

const GUARDIAN_RELATIONSHIPS = [
  'Mother',
  'Father',
  'Legal Guardian',
  'Aunt / Uncle',
  'Sibling',
  'Grandparent',
  'Sponsor',
];

export const NewStudentModule: React.FC<NewStudentModuleProps> = ({ onSuccessNavigate }) => {
  const { core, activeTenant, studentEngine, academicEngine, userSession, connectivityDriver } = useM2Core();

  const [existingStudents, setExistingStudents] = useState<StudentRecord[]>([]);
  const [activationSettings, setActivationSettings] = useState<IdentityActivationSettings | null>(null);

  const [configuredSectionClasses, setConfiguredSectionClasses] = useState<
    Record<SchoolSectionCategory, string[]>
  >(() =>
    AcademicEngine.organizeSectionClasses(
      activeTenant.configuration?.classLevels || [],
      activeTenant.configuration?.sectionClasses
    )
  );
  const [subjectsByClass, setSubjectsByClass] = useState<Record<string, AcademicSubject[]>>({});

  const [studentCredentialsModal, setStudentCredentialsModal] = useState<GeneratedCredentialInfo | null>(null);
  const [copiedStudentAlert, setCopiedStudentAlert] = useState(false);

  // Academic Placement & Admission Details
  const [sectionCategory, setSectionCategory] = useState<SchoolSectionCategory>('Secondary');
  const [gradeLevel, setGradeLevel] = useState<string>('SSS 1');
  const [stream, setStream] = useState<string>('Stream A');
  const [academicStartingYear, setAcademicStartingYear] = useState('2026/2027');
  const [admissionDate, setAdmissionDate] = useState(new Date().toISOString().split('T')[0]);
  const [tuitionDue, setTuitionDue] = useState('3500');

  // Student Information (No NIN, No Photo URL)
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [surname, setSurname] = useState('');
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [dateOfBirth, setDateOfBirth] = useState('2010-06-15');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoFileName, setPhotoFileName] = useState<string>('');

  // Single Guardian Record ONLY (Full Name, Phone, Relationship)
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianRelationship, setGuardianRelationship] = useState('Mother');

  // Validation & Submission Feedback
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useBackLayer({
    id: 'mod04-student-credentials-modal',
    priority: 'modal',
    isOpen: Boolean(studentCredentialsModal),
    onClose: () => setStudentCredentialsModal(null),
    label: 'Student Credentials',
  });

  useScreenBackGuard({
    moduleId: 'MOD-04',
    isDirty: () =>
      Boolean(
        firstName.trim() ||
          middleName.trim() ||
          surname.trim() ||
          guardianName.trim() ||
          guardianPhone.trim() ||
          photoDataUrl
      ) && !isSubmitting,
    isTransactionPending: () => isSubmitting,
    unsavedMessage:
      'You have an unfinished student registration form. Your draft remains preserved in this session if you navigate back.',
    pendingTransactionMessage: 'Student registration is currently submitting. Please wait until finished.',
  });

  const studentRegistrationEnabled = activationSettings
    ? activationSettings.studentRegistrationEnabled
    : true;

  const fetchNextSequentialStudentId = useCallback(async (): Promise<string> => {
    try {
      const res = await fetch(`/api/students/next-id?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.studentId) {
          return String(data.studentId);
        }
      }
    } catch {
      // Offline fallback below
    }
    return studentEngine.generateNextStudentId(activeTenant.id, activeTenant.name);
  }, [activeTenant.id, activeTenant.name, studentEngine]);

  const loadActivation = useCallback(async () => {
    const fallback = universalIdentityEngine.getActivationSettings(activeTenant.id, activeTenant.name);
    const serverList = await core.authEngine.fetchIdentityActivation(activeTenant.id);
    const matched = serverList.find((s) => s.tenantId === activeTenant.id) || fallback;
    setActivationSettings(matched);
  }, [activeTenant.id, activeTenant.name, core.authEngine]);

  const loadSchoolClassCurriculum = useCallback(async () => {
    const snapshot = await academicEngine.syncClassCurriculumFromServer(activeTenant.id);
    let nextSectionClasses: Record<SchoolSectionCategory, string[]>;
    let nextSubjectsByClass: Record<string, AcademicSubject[]>;

    if (snapshot) {
      nextSectionClasses = snapshot.sectionClasses;
      nextSubjectsByClass = snapshot.subjectsByClass;
    } else {
      const classes = activeTenant.configuration?.classLevels || [];
      nextSectionClasses = AcademicEngine.organizeSectionClasses(
        classes,
        activeTenant.configuration?.sectionClasses
      );
      const localSubjects = await academicEngine.getSubjects(activeTenant.id);
      nextSubjectsByClass = AcademicEngine.buildSubjectsByClass(classes, localSubjects);
    }

    const totalConfigured =
      nextSectionClasses.Nursery.length +
      nextSectionClasses.Primary.length +
      nextSectionClasses.Secondary.length +
      (nextSectionClasses.Higher?.length || 0);
    if (totalConfigured === 0) {
      nextSectionClasses = DEFAULT_SECTION_GRADES;
    }

    setConfiguredSectionClasses(nextSectionClasses);
    setSubjectsByClass(nextSubjectsByClass);

    setSectionCategory((prevSec) => {
      const currentList = nextSectionClasses[prevSec] || [];
      const resolvedSec =
        currentList.length > 0
          ? prevSec
          : (['Nursery', 'Primary', 'Secondary', 'Higher'] as SchoolSectionCategory[]).find(
              (s) => (nextSectionClasses[s] || []).length > 0
            ) || prevSec;
      const targetList = nextSectionClasses[resolvedSec] || [];
      setGradeLevel((prevGrade) =>
        targetList.includes(prevGrade) ? prevGrade : targetList[0] || ''
      );
      return resolvedSec;
    });
  }, [
    academicEngine,
    activeTenant.configuration?.classLevels,
    activeTenant.configuration?.sectionClasses,
    activeTenant.id,
  ]);

  useEffect(() => {
    let active = true;
    const loadStudentsAndId = async () => {
      try {
        const [list, nextId] = await Promise.all([
          studentEngine.getStudents(activeTenant.id, undefined, userSession),
          fetchNextSequentialStudentId(),
        ]);
        if (active) {
          setExistingStudents(list);
          if (nextId) setAdmissionNumber(nextId);
        }
      } catch {
        if (active) setExistingStudents([]);
      }
    };
    loadStudentsAndId();
    loadActivation();
    loadSchoolClassCurriculum();

    const unsubDriver = connectivityDriver.subscribeMany(
      [
        'identity:activation_updated',
        'student:created',
        'academic:classes_updated',
        'academic:curriculum_updated',
        'academic:subject_registered',
        'school:configuration_updated',
      ],
      (env) => {
        if (env.tenantId === activeTenant.id || env.tenantId === 'system') {
          loadActivation();
          loadSchoolClassCurriculum();
        }
      }
    );

    return () => {
      active = false;
      unsubDriver();
    };
  }, [
    activeTenant.id,
    connectivityDriver,
    fetchNextSequentialStudentId,
    loadActivation,
    loadSchoolClassCurriculum,
    studentEngine,
    userSession,
  ]);

  const clearFieldError = (fieldKey: string) => {
    setFieldErrors((prev) => {
      if (!prev[fieldKey]) return prev;
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
  };

  const activeSectionClassesList = useMemo(
    () => configuredSectionClasses[sectionCategory] || [],
    [configuredSectionClasses, sectionCategory]
  );

  const allocatedSubjectsForGrade = useMemo(
    () => (gradeLevel ? subjectsByClass[gradeLevel] || [] : []),
    [gradeLevel, subjectsByClass]
  );

  const handleSectionChange = (section: SchoolSectionCategory) => {
    const gradesForSec = configuredSectionClasses[section] || [];
    const defaultGrade = gradesForSec[0] || '';
    setSectionCategory(section);
    setGradeLevel(defaultGrade);
    if (section === 'Nursery') {
      setDateOfBirth('2021-06-15');
    } else if (section === 'Primary') {
      setDateOfBirth('2017-06-15');
    } else if (section === 'Higher') {
      setDateOfBirth('2005-06-15');
    } else {
      setDateOfBirth('2010-06-15');
    }
    clearFieldError('gradeLevel');
    clearFieldError('dateOfBirth');
  };

  const handleRefreshNextStudentId = async () => {
    const nextId = await fetchNextSequentialStudentId();
    setAdmissionNumber(nextId);
    clearFieldError('admissionNumber');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFieldErrors((prev) => ({
        ...prev,
        photoDataUrl: 'Please select a valid image file (PNG, JPG, WebP).',
      }));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        photoDataUrl: 'Photograph must be under 2 MB.',
      }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setPhotoFileName(file.name);
        clearFieldError('photoDataUrl');
      }
    };
    reader.readAsDataURL(file);
  };

  const buildPayload = (): AdmitStudentPayload => ({
    admissionNumber: admissionNumber.trim(),
    firstName: firstName.trim(),
    middleName: middleName.trim() || undefined,
    surname: surname.trim(),
    gender,
    dateOfBirth,
    admissionDate,
    academicStartingYear: academicStartingYear.trim(),
    sectionCategory,
    gradeLevel,
    stream: stream.trim() || 'Stream A',
    photoUrl: photoDataUrl || undefined,
    guardians: [
      {
        fullName: guardianName.trim(),
        phone: guardianPhone.trim(),
        relationship: guardianRelationship.trim(),
      },
    ],
    totalTuitionDue: tuitionDue.trim() === '' ? 0 : Number(tuitionDue),
  });

  const resetForm = () => {
    setFirstName('');
    setMiddleName('');
    setSurname('');
    setPhotoDataUrl('');
    setPhotoFileName('');
    setGuardianName('');
    setGuardianPhone('');
    setGuardianRelationship('Mother');
    setFieldErrors({});
    void fetchNextSequentialStudentId().then((id) => setAdmissionNumber(id));
  };

  const handleEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentRegistrationEnabled) {
      setStatusMessage({
        type: 'error',
        text: `Student registration is currently disabled for ${activeTenant.name}.`,
      });
      return;
    }

    setStatusMessage(null);

    let latestStudents = existingStudents;
    try {
      latestStudents = await studentEngine.getStudents(activeTenant.id, undefined, userSession);
      setExistingStudents(latestStudents);
    } catch {
      // Offline cache fallback
    }

    const payload = buildPayload();
    const validation = StudentInformationEngine.validateEnrollmentInput(payload, latestStudents);
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      setStatusMessage({
        type: 'error',
        text: validation.errors[0] || 'Please fill in all required student and guardian fields.',
      });
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      let serverStudentId: string | undefined;
      let serverAdmissionNo: string | undefined;
      let finalCredentials: GeneratedCredentialInfo | undefined;

      try {
        const csrf = await core.authEngine.getCsrfToken();
        const apiRes = await fetch('/api/students', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
          },
          body: JSON.stringify({
            ...payload,
            tenantId: activeTenant.id,
          }),
        });
        if (apiRes.ok) {
          const apiData = await apiRes.json();
          serverStudentId = apiData.student?.id;
          serverAdmissionNo = apiData.student?.admissionNumber;
          finalCredentials = apiData.credentials;
        } else if (apiRes.status >= 400 && apiRes.status !== 401) {
          const errData = await apiRes.json().catch(() => ({}));
          if (errData.fieldErrors) setFieldErrors(errData.fieldErrors);
          setStatusMessage({
            type: 'error',
            text: errData.error || 'Failed to register student.',
          });
          return;
        }
      } catch {
        // Offline local persistence fallback
      }

      const res = await studentEngine.admitStudent(
        activeTenant.id,
        {
          ...payload,
          ...(serverAdmissionNo
            ? { admissionNumber: serverAdmissionNo, useProvidedAdmissionNumber: true }
            : {}),
        },
        userSession
      );

      if (!res.success && !serverStudentId) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        setStatusMessage({
          type: 'error',
          text: res.error || 'Failed to register student.',
        });
        return;
      }

      const displayCredentials = finalCredentials || res.credentials;
      const finalAdmNo = serverAdmissionNo || res.student?.admissionNumber || admissionNumber;
      const finalFullName =
        res.student?.fullName || [firstName, middleName, surname].filter(Boolean).join(' ');

      if (displayCredentials) {
        setStudentCredentialsModal(displayCredentials);
      }

      setStatusMessage({
        type: 'success',
        text: `Student ${finalFullName} (Student ID: ${finalAdmNo}) registered in ${gradeLevel} (${sectionCategory}).`,
      });

      const refreshed = await studentEngine.getStudents(activeTenant.id, undefined, userSession);
      setExistingStudents(refreshed);
      resetForm();
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'An unexpected error occurred during student registration.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass = (fieldKey: string, extra = '') =>
    `w-full text-xs p-2.5 min-h-[44px] rounded-xl border bg-slate-900/90 text-white focus:outline-none focus:ring-1 transition-colors ${
      fieldErrors[fieldKey]
        ? 'border-rose-500/80 focus:ring-rose-400'
        : 'border-sky-400/25 focus:ring-sky-400'
    } ${extra}`;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="border-b border-sky-400/20 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-white tracking-tight">
            Student Registration
          </h2>
        </div>
        <div className="text-xs font-mono text-sky-300 whitespace-nowrap">
          {activeTenant.name}
        </div>
      </div>

      {!studentRegistrationEnabled && (
        <div
          data-testid="student-registration-disabled-banner"
          className="p-4 rounded-xl bg-amber-950/65 border border-amber-500/45 text-amber-100 text-xs flex items-start gap-3"
        >
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-amber-200">
              Student Registration Disabled
            </div>
            <p className="text-amber-100/90 leading-relaxed">
              New admissions are paused for {activeTenant.name}. Existing student records remain active.
            </p>
          </div>
        </div>
      )}

      {/* Status Result Banner */}
      {statusMessage && (
        <div
          role="status"
          className={`p-4 rounded-xl border flex items-start gap-3 text-xs font-medium backdrop-blur-md ${
            statusMessage.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/70 border-rose-500/40 text-rose-300'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <span>{statusMessage.text}</span>
            {statusMessage.type === 'success' && onSuccessNavigate && (
              <button
                type="button"
                onClick={onSuccessNavigate}
                className="block mt-1.5 underline font-semibold text-emerald-200 hover:text-white cursor-pointer"
              >
                Student Register Log →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Single Compact Registration Form */}
      <form
        onSubmit={handleEnrollment}
        noValidate
        data-testid="simplified-student-registration-form"
        className="m2-glass-card rounded-2xl p-5 sm:p-8 space-y-8 shadow-2xl border border-sky-400/20"
      >
        {/* SECTION 1: ACADEMIC PLACEMENT & ADMISSION DETAILS */}
        <section className="space-y-4">
          <div className="flex items-center gap-2.5 border-b border-sky-400/15 pb-3">
            <BookOpen className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-semibold text-white">Academic Placement &amp; Admission</h3>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">School Section *</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(['Nursery', 'Primary', 'Secondary', 'Higher'] as SchoolSectionCategory[]).map((sec) => {
                const secClasses = configuredSectionClasses[sec] || [];
                const previewText =
                  secClasses.length > 0
                    ? secClasses.length <= 3
                      ? secClasses.join(', ')
                      : `${secClasses[0]} – ${secClasses[secClasses.length - 1]} (${secClasses.length})`
                    : 'No classes configured';
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => handleSectionChange(sec)}
                    className={`min-h-[44px] p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      sectionCategory === sec
                        ? 'bg-sky-600/20 border-sky-400 text-white shadow-[0_0_15px_rgba(56,189,248,0.18)]'
                        : 'bg-slate-900/60 border-sky-400/15 text-slate-400 hover:border-sky-400/35'
                    }`}
                  >
                    <div className="text-xs font-bold text-white mb-0.5">{sec} Section</div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">{previewText}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="gradeLevel" className="block text-xs font-medium text-slate-300 mb-1">
                Class / Grade *
              </label>
              <select
                id="gradeLevel"
                value={gradeLevel}
                onChange={(e) => {
                  setGradeLevel(e.target.value);
                  clearFieldError('gradeLevel');
                }}
                className={inputClass('gradeLevel')}
              >
                {activeSectionClassesList.length === 0 ? (
                  <option value="" className="bg-slate-950 text-slate-400">
                    No classes configured in {sectionCategory}
                  </option>
                ) : (
                  activeSectionClassesList.map((g) => (
                    <option key={g} value={g} className="bg-slate-950 text-white">
                      {g}
                    </option>
                  ))
                )}
              </select>
              {fieldErrors.gradeLevel && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.gradeLevel}</p>
              )}
            </div>

            <div>
              <label htmlFor="stream" className="block text-xs font-medium text-slate-300 mb-1">
                Stream / Arm
              </label>
              <input
                id="stream"
                type="text"
                value={stream}
                onChange={(e) => setStream(e.target.value)}
                placeholder="e.g. Stream A"
                className={inputClass('stream')}
              />
            </div>

            <div>
              <label htmlFor="academicStartingYear" className="block text-xs font-medium text-slate-300 mb-1">
                Academic Session *
              </label>
              <input
                id="academicStartingYear"
                type="text"
                value={academicStartingYear}
                onChange={(e) => {
                  setAcademicStartingYear(e.target.value);
                  clearFieldError('academicStartingYear');
                }}
                placeholder="2026/2027"
                className={inputClass('academicStartingYear', 'font-mono tabular-nums')}
              />
              {fieldErrors.academicStartingYear && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.academicStartingYear}</p>
              )}
            </div>

            <div>
              <label htmlFor="admissionDate" className="block text-xs font-medium text-slate-300 mb-1">
                Admission Date
              </label>
              <input
                id="admissionDate"
                type="date"
                value={admissionDate}
                onChange={(e) => {
                  setAdmissionDate(e.target.value);
                  clearFieldError('admissionDate');
                }}
                className={inputClass('admissionDate', 'tabular-nums')}
              />
              {fieldErrors.admissionDate && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.admissionDate}</p>
              )}
            </div>
          </div>

          {gradeLevel && (
            <div className="text-[11px] text-slate-400 pt-1" data-testid="student-class-subjects-preview">
              <span className="text-slate-300 font-medium">
                Allocated Subjects for {gradeLevel} ({allocatedSubjectsForGrade.length}):
              </span>{' '}
              {allocatedSubjectsForGrade.length > 0
                ? allocatedSubjectsForGrade.map((s) => s.name).join(' · ')
                : 'No subjects allocated yet for this class.'}
            </div>
          )}
        </section>

        {/* SECTION 2: STUDENT INFORMATION */}
        <section className="space-y-4">
          <div className="flex items-center gap-2.5 border-b border-sky-400/15 pb-3">
            <UserCheck className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-semibold text-white">Student Information</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="admissionNumber" className="text-xs font-medium text-slate-300">
                  Student ID (Auto-Generated)
                </label>
                <button
                  type="button"
                  onClick={handleRefreshNextStudentId}
                  className="text-[11px] text-sky-400 hover:text-sky-300 underline flex items-center gap-1 font-mono cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" /> Refresh
                </button>
              </div>
              <input
                id="admissionNumber"
                type="text"
                readOnly
                placeholder="Auto-generated e.g. M2A-2026-001"
                value={admissionNumber}
                className={inputClass(
                  'admissionNumber',
                  'font-mono uppercase tabular-nums cursor-not-allowed text-sky-300 bg-slate-950/90'
                )}
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Login username · Default password: {DEFAULT_INITIAL_PASSWORD}
              </p>
            </div>

            <div>
              <label htmlFor="tuitionDue" className="block text-xs font-medium text-slate-300 mb-1">
                Session Tuition Fee ($)
              </label>
              <input
                id="tuitionDue"
                type="number"
                min="0"
                value={tuitionDue}
                onChange={(e) => {
                  setTuitionDue(e.target.value);
                  clearFieldError('totalTuitionDue');
                }}
                className={inputClass('totalTuitionDue', 'font-mono tabular-nums')}
              />
              {fieldErrors.totalTuitionDue && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.totalTuitionDue}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="firstName" className="block text-xs font-medium text-slate-300 mb-1">
                First Name *
              </label>
              <input
                id="firstName"
                type="text"
                placeholder="Student first name"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  clearFieldError('firstName');
                }}
                className={inputClass('firstName')}
              />
              {fieldErrors.firstName && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.firstName}</p>
              )}
            </div>

            <div>
              <label htmlFor="middleName" className="block text-xs font-medium text-slate-300 mb-1">
                Middle Name (Optional)
              </label>
              <input
                id="middleName"
                type="text"
                placeholder="Middle name"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                className={inputClass('middleName')}
              />
            </div>

            <div>
              <label htmlFor="surname" className="block text-xs font-medium text-slate-300 mb-1">
                Surname *
              </label>
              <input
                id="surname"
                type="text"
                placeholder="Family surname"
                value={surname}
                onChange={(e) => {
                  setSurname(e.target.value);
                  clearFieldError('surname');
                }}
                className={inputClass('surname')}
              />
              {fieldErrors.surname && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.surname}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <div>
              <label htmlFor="gender" className="block text-xs font-medium text-slate-300 mb-1">
                Gender *
              </label>
              <select
                id="gender"
                value={gender}
                onChange={(e) => {
                  setGender(e.target.value as 'Female' | 'Male' | 'Other');
                  clearFieldError('gender');
                }}
                className={inputClass('gender')}
              >
                <option value="Female" className="bg-slate-950 text-white">Female</option>
                <option value="Male" className="bg-slate-950 text-white">Male</option>
                <option value="Other" className="bg-slate-950 text-white">Other</option>
              </select>
              {fieldErrors.gender && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.gender}</p>
              )}
            </div>

            <div>
              <label htmlFor="dateOfBirth" className="block text-xs font-medium text-slate-300 mb-1">
                Date of Birth *
              </label>
              <input
                id="dateOfBirth"
                type="date"
                value={dateOfBirth}
                onChange={(e) => {
                  setDateOfBirth(e.target.value);
                  clearFieldError('dateOfBirth');
                }}
                className={inputClass('dateOfBirth', 'tabular-nums')}
              />
              {fieldErrors.dateOfBirth && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.dateOfBirth}</p>
              )}
            </div>

            <div>
              <label htmlFor="studentPhotograph" className="block text-xs font-medium text-slate-300 mb-1">
                Student Photograph (Optional)
              </label>
              <div className="flex items-center gap-3 min-h-[44px] px-3 py-1.5 rounded-xl border border-sky-400/25 bg-slate-900/90">
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt="Student preview"
                    className="w-8 h-8 rounded-lg object-cover border border-sky-400/40 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                    <Camera className="w-4 h-4" />
                  </div>
                )}
                <label
                  htmlFor="studentPhotograph"
                  className="text-xs text-sky-300 hover:text-sky-200 font-medium cursor-pointer truncate flex-1"
                >
                  {photoFileName || 'Upload photo...'}
                </label>
                <input
                  id="studentPhotograph"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
                {photoDataUrl && (
                  <button
                    type="button"
                    aria-label="Remove photograph"
                    onClick={() => {
                      setPhotoDataUrl('');
                      setPhotoFileName('');
                    }}
                    className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {fieldErrors.photoDataUrl && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.photoDataUrl}</p>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 3: GUARDIAN INFORMATION (SINGLE GUARDIAN ONLY) */}
        <section className="space-y-4">
          <div className="flex items-center gap-2.5 border-b border-sky-400/15 pb-3">
            <Users className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-semibold text-white">Guardian Information</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="guardianName" className="block text-xs font-medium text-slate-300 mb-1">
                Guardian Full Name *
              </label>
              <input
                id="guardianName"
                type="text"
                placeholder="Parent / guardian full name"
                value={guardianName}
                onChange={(e) => {
                  setGuardianName(e.target.value);
                  clearFieldError('guardianName');
                }}
                className={inputClass('guardianName')}
              />
              {fieldErrors.guardianName && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.guardianName}</p>
              )}
            </div>

            <div>
              <label htmlFor="guardianPhone" className="block text-xs font-medium text-slate-300 mb-1">
                Guardian Phone Number *
              </label>
              <input
                id="guardianPhone"
                type="tel"
                placeholder="+234 803 000 0000"
                value={guardianPhone}
                onChange={(e) => {
                  setGuardianPhone(e.target.value);
                  clearFieldError('guardianPhone');
                }}
                className={inputClass('guardianPhone', 'font-mono tabular-nums')}
              />
              {fieldErrors.guardianPhone && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.guardianPhone}</p>
              )}
            </div>

            <div>
              <label htmlFor="guardianRelationship" className="block text-xs font-medium text-slate-300 mb-1">
                Relationship to Student *
              </label>
              <select
                id="guardianRelationship"
                value={guardianRelationship}
                onChange={(e) => {
                  setGuardianRelationship(e.target.value);
                  clearFieldError('guardianRelationship');
                }}
                className={inputClass('guardianRelationship')}
              >
                {GUARDIAN_RELATIONSHIPS.map((rel) => (
                  <option key={rel} value={rel} className="bg-slate-950 text-white">
                    {rel}
                  </option>
                ))}
              </select>
              {fieldErrors.guardianRelationship && (
                <p className="text-[11px] text-rose-400 mt-1">{fieldErrors.guardianRelationship}</p>
              )}
            </div>
          </div>
        </section>

        {/* Actions Footer */}
        <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-sky-400/15">
          <button
            type="button"
            onClick={resetForm}
            className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-300 bg-slate-900 hover:bg-slate-800 rounded-xl border border-slate-700 flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Form</span>
          </button>

          <button
            type="submit"
            disabled={isSubmitting || !studentRegistrationEnabled}
            data-testid="enrollment-submit-btn"
            className="min-h-[44px] flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-blue-600/30 border border-blue-400/30 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>
              {!studentRegistrationEnabled
                ? 'Student Registration Disabled'
                : isSubmitting
                  ? 'Registering Student...'
                  : 'Register Student'}
            </span>
          </button>
        </div>
      </form>

      {/* Student Credentials Modal */}
      {studentCredentialsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Student Credentials Generated"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md m2-glass-card rounded-2xl border border-sky-500/40 p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sky-500/20 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-sky-950/80 border border-sky-500/30 text-sky-400">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Student Credentials Generated</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStudentCredentialsModal(null)}
                className="text-slate-400 hover:text-white text-xs font-mono p-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs font-mono">
              <div className="flex justify-between items-center py-1 border-b border-slate-900">
                <span className="text-slate-400 text-[11px]">School:</span>
                <span className="text-white font-semibold">{activeTenant.name}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-900">
                <span className="text-slate-400 text-[11px]">Username (Student ID):</span>
                <span className="text-sky-300 font-bold text-xs">
                  {studentCredentialsModal.admissionNumber || studentCredentialsModal.username}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-400 text-[11px]">Initial Password:</span>
                <span className="text-amber-300 font-bold text-xs">
                  {studentCredentialsModal.initialPassword || `Default (${DEFAULT_INITIAL_PASSWORD})`}
                </span>
              </div>
            </div>

            {copiedStudentAlert && (
              <div className="p-2.5 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[11px] flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Student onboarding slip copied to clipboard.</span>
              </div>
            )}

            <div className="pt-2 flex flex-wrap justify-end gap-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const loginId = studentCredentialsModal.admissionNumber || studentCredentialsModal.username;
                  const passNote =
                    studentCredentialsModal.initialPassword ||
                    `Default onboarding password (${DEFAULT_INITIAL_PASSWORD})`;
                  const text = `M2 Schools - Student Login Slip\nSchool: ${activeTenant.name}\nStudent ID (Username): ${loginId}\nInitial Password: ${passNote}`;
                  navigator.clipboard.writeText(text);
                  setCopiedStudentAlert(true);
                  setTimeout(() => setCopiedStudentAlert(false), 3000);
                }}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Credentials</span>
              </button>
              <button
                type="button"
                onClick={() => setStudentCredentialsModal(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-xl border border-slate-700 cursor-pointer whitespace-nowrap"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
