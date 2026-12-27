/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: School Administrator Dashboard
 * Role: school_admin
 * Operational Management for Assigned School Tenant + Live Teacher CA/Exam Broadsheet Feed
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useM2Core } from '../../../hooks/useM2Core';
import {
  IdentityActivationSettings,
  LibraryAiBookRecommendation,
  LibraryMissingBookRequest,
  ManagedIdentityAccount,
  PublishedAssessmentBatch,
} from '../../../core/types';
import {
  DEFAULT_INITIAL_PASSWORD,
  universalIdentityEngine,
} from '../../../core/identity-engine';
import { DailyAttendanceEngine } from '../../../core/attendance-engine';
import { getRoleSkinTheme } from '../../../core/theme-skins';
import {
  M2ActivityItem,
  M2DashboardWidgets,
  M2NotificationItem,
  M2NotificationPanel,
  M2QuickActionItem,
  M2QuickActions,
  M2RecentActivities,
  M2RoleDashboardEngine,
  M2RoleNavLink,
  M2StatItem,
  M2StatisticsGrid,
  M2WelcomeCard,
  getSkinVisualTokens,
} from '../universal';
import { OperationsApprovalsInbox } from '../../operations/OperationsApprovalsInbox';
import {
  CompactSubscriptionStatus,
  fetchMySubscriptionStatus,
} from '../../../lib/subscription-api';
import { formatUtcDate, statusColorClasses } from '../../subscriptions/SubscriptionShared';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  KeyRound,
  Loader2,
  Power,
  Sparkles,
  Upload,
} from 'lucide-react';

interface SchoolAdminDashboardProps {
  onNavigateToModule: (moduleId: string) => void;
}

export const SchoolAdminDashboard: React.FC<SchoolAdminDashboardProps> = ({ onNavigateToModule }) => {
  const {
    core,
    activeTenant,
    userSession,
    dataEngine,
    academicEngine,
    feeEngine,
    libraryEngine,
    connectivityDriver,
  } = useM2Core();

  const roleSkin = getRoleSkinTheme('school_admin');
  const tokens = getSkinVisualTokens(roleSkin);
  const attendanceEngine = useMemo(() => DailyAttendanceEngine.getInstance(), []);

  const [studentsCount, setStudentsCount] = useState(0);
  const [recentStudentsCount, setRecentStudentsCount] = useState(0);
  const [teachersCount, setTeachersCount] = useState(0);
  const [classesCount, setClassesCount] = useState(0);
  const [subjectsCount, setSubjectsCount] = useState(0);
  const [examsCount, setExamsCount] = useState(0);
  const [currentYearSession, setCurrentYearSession] = useState('2026/2027');
  const [totalCollectedFees, setTotalCollectedFees] = useState(0);
  const [totalBilledFees, setTotalBilledFees] = useState(0);
  const [paidStudentsCount, setPaidStudentsCount] = useState(0);
  const [unpaidStudentsCount, setUnpaidStudentsCount] = useState(0);
  const [attendanceRate, setAttendanceRate] = useState<number | null>(null);
  const [attendanceRecordsCount, setAttendanceRecordsCount] = useState(0);
  const [publishedBatches, setPublishedBatches] = useState<PublishedAssessmentBatch[]>([]);
  const [missingBookRequests, setMissingBookRequests] = useState<LibraryMissingBookRequest[]>([]);
  const [allowAlphaAi, setAllowAlphaAi] = useState(true);
  const [aiQueryInput, setAiQueryInput] = useState('');
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);
  const [aiPreviewRec, setAiPreviewRec] = useState<{ requestId?: string; rec: LibraryAiBookRecommendation } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccess, setAiSuccess] = useState<string | null>(null);
  const [isUploadingRec, setIsUploadingRec] = useState(false);
  const [subSummary, setSubSummary] = useState<CompactSubscriptionStatus | null>(null);

  useEffect(() => {
    let active = true;
    fetchMySubscriptionStatus()
      .then((data) => {
        if (active) setSubSummary(data);
      })
      .catch(() => {
        // Silent fallback when offline
      });
    return () => {
      active = false;
    };
  }, [activeTenant.id]);

  // Universal Role Identity & Account Activation State
  const [activationSettings, setActivationSettings] = useState<IdentityActivationSettings>(() =>
    universalIdentityEngine.getActivationSettings(activeTenant.id, activeTenant.name)
  );
  const [identityAccounts, setIdentityAccounts] = useState<ManagedIdentityAccount[]>([]);
  const [togglingActivationField, setTogglingActivationField] = useState<'teacher' | 'student' | null>(null);
  const [accountActionBusyId, setAccountActionBusyId] = useState<string | null>(null);
  const [identityFeedback, setIdentityFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [teacherPrefixInput, setTeacherPrefixInput] = useState('');
  const [studentPrefixInput, setStudentPrefixInput] = useState('');
  const [oosPrefixInput, setOosPrefixInput] = useState('');
  const [teacherStartInput, setTeacherStartInput] = useState('');
  const [studentStartInput, setStudentStartInput] = useState('');
  const [oosStartInput, setOosStartInput] = useState('');
  const [nextTeacherUidPreview, setNextTeacherUidPreview] = useState('');
  const [nextStudentUidPreview, setNextStudentUidPreview] = useState('');
  const [nextOosUidPreview, setNextOosUidPreview] = useState('');
  const [nextAdminUidPreview, setNextAdminUidPreview] = useState('');
  const [savingUidConfig, setSavingUidConfig] = useState(false);
  const [uidGenRole, setUidGenRole] = useState<'teacher' | 'student' | 'school_oos'>('teacher');
  const [genFullName, setGenFullName] = useState('');
  const [genEmail, setGenEmail] = useState('');
  const [genDepartment, setGenDepartment] = useState('');
  const [genCustomUid, setGenCustomUid] = useState('');
  const [genPassword, setGenPassword] = useState('');
  const [generatingAccount, setGeneratingAccount] = useState(false);
  const [lastGeneratedAccount, setLastGeneratedAccount] = useState<{
    roleLabel: string;
    fullName: string;
    username: string;
    defaultPasswordApplied: boolean;
  } | null>(null);

  const fetchMetrics = useCallback(async () => {
    const [studs, tchrs, subjs, exams, batches, yearSessions, feeRes, dirCountsRes] = await Promise.all([
      dataEngine.getStudents(activeTenant.id),
      dataEngine.getTeachers(activeTenant.id),
      academicEngine.getSubjects(activeTenant.id),
      academicEngine.getExaminations(activeTenant.id),
      academicEngine.syncPublishedBatchesFromServer(userSession, activeTenant.id),
      dataEngine.getAcademicYearSessions(activeTenant.id),
      feeEngine.getFeeRegister(activeTenant.id, '2026/2027', 'Term 1', userSession),
      fetch(`/api/school/directory-counts?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        credentials: 'include',
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      attendanceEngine.syncFromServer(activeTenant.id, userSession).catch(() => undefined),
    ]);

    await libraryEngine.syncCatalogAndRequestsFromServer(userSession, activeTenant.id);
    setMissingBookRequests(
      libraryEngine
        .getMissingBookRequests(activeTenant.id)
        .filter((r) => r.status === 'pending' || r.status === 'ai_ready')
    );

    const uniqueClasses = new Set(studs.map((s) => s.gradeLevel).filter(Boolean));
    const hasServerCounts = dirCountsRes?.success && dirCountsRes.counts;
    setClassesCount(uniqueClasses.size);
    setStudentsCount(hasServerCounts ? dirCountsRes.counts.students : studs.length);
    setTeachersCount(hasServerCounts ? dirCountsRes.counts.teachers : tchrs.length);
    setSubjectsCount(subjs.length);
    setExamsCount(exams.length);
    setPublishedBatches(batches);

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    setRecentStudentsCount(
      studs.filter((s) => {
        const dt = Date.parse(s.enrolledDate || '');
        return !Number.isNaN(dt) && dt >= thirtyDaysAgo;
      }).length
    );

    const activeSession = yearSessions.find((ys) => ys.isCurrent) || yearSessions[0];
    if (activeSession) {
      setCurrentYearSession(activeSession.yearLabel);
    }

    if (feeRes.success) {
      setTotalCollectedFees(feeRes.records.reduce((sum, r) => sum + r.amountPaid, 0));
      setTotalBilledFees(feeRes.records.reduce((sum, r) => sum + r.totalSchoolFees, 0));
      setPaidStudentsCount(feeRes.records.filter((r) => r.paymentStatus === 'PAID').length);
      setUnpaidStudentsCount(feeRes.records.filter((r) => r.paymentStatus !== 'PAID').length);
    } else {
      setTotalCollectedFees(0);
      setTotalBilledFees(0);
      setPaidStudentsCount(0);
      setUnpaidStudentsCount(0);
    }

    const attEntries = attendanceEngine.getTenantEntries(activeTenant.id, userSession);
    setAttendanceRecordsCount(attEntries.length);
    if (attEntries.length > 0) {
      const presentOrLate = attEntries.filter(
        (e) => e.status === 'present' || e.status === 'late'
      ).length;
      setAttendanceRate(Math.round((presentOrLate / attEntries.length) * 100));
    } else {
      setAttendanceRate(null);
    }

    const [serverActivation, serverAccounts, uidRegistry] = await Promise.all([
      core.authEngine.fetchIdentityActivation(activeTenant.id),
      core.authEngine.fetchIdentityAccounts(activeTenant.id),
      core.authEngine.fetchUidRegistry(activeTenant.id),
    ]);
    const resolvedSettings =
      (serverActivation.length > 0 &&
        (serverActivation.find((s) => s.tenantId === activeTenant.id) || serverActivation[0])) ||
      uidRegistry.settings ||
      universalIdentityEngine.getActivationSettings(activeTenant.id, activeTenant.name);
    setActivationSettings(resolvedSettings);
    setTeacherPrefixInput(
      uidRegistry.teacherIdPrefix || resolvedSettings.teacherIdPrefix || `${resolvedSettings.studentIdPrefix}-STF`
    );
    setStudentPrefixInput(uidRegistry.studentIdPrefix || resolvedSettings.studentIdPrefix);
    setOosPrefixInput(
      uidRegistry.oosIdPrefix || resolvedSettings.oosIdPrefix || `${resolvedSettings.studentIdPrefix}-OOS`
    );
    setTeacherStartInput(resolvedSettings.teacherStartSerial ? String(resolvedSettings.teacherStartSerial) : '');
    setStudentStartInput(resolvedSettings.studentStartSerial ? String(resolvedSettings.studentStartSerial) : '');
    setOosStartInput(resolvedSettings.oosStartSerial ? String(resolvedSettings.oosStartSerial) : '');
    if (uidRegistry.nextTeacherUid) setNextTeacherUidPreview(uidRegistry.nextTeacherUid);
    if (uidRegistry.nextStudentUid) setNextStudentUidPreview(uidRegistry.nextStudentUid);
    if (uidRegistry.nextOosUid) setNextOosUidPreview(uidRegistry.nextOosUid);
    if (uidRegistry.nextSchoolAdminUid) setNextAdminUidPreview(uidRegistry.nextSchoolAdminUid);
    setIdentityAccounts(serverAccounts);
  }, [
    activeTenant.id,
    activeTenant.name,
    userSession,
    core.authEngine,
    dataEngine,
    academicEngine,
    feeEngine,
    libraryEngine,
    attendanceEngine,
  ]);

  useEffect(() => {
    fetchMetrics();

    const unsubLib = libraryEngine.subscribe(() => {
      setMissingBookRequests(
        libraryEngine
          .getMissingBookRequests(activeTenant.id)
          .filter((r) => r.status === 'pending' || r.status === 'ai_ready')
      );
    });

    const unsub = connectivityDriver.subscribeMany(
      [
        'academic:marks_published',
        'academic:scores_updated',
        'academic:exam_updated',
        'academic:subject_registered',
        'academic:classes_updated',
        'academic:curriculum_updated',
        'academic:year_session_added',
        'payment:recorded',
        'fee:register_updated',
        'student:created',
        'student:updated',
        'student:deleted',
        'teacher:created',
        'identity:activation_updated',
        'identity:account_updated',
        'library:book_requested',
        'library:book_uploaded',
        'library:ai_recommended',
      ],
      (envelope) => {
        if (envelope.tenantId === activeTenant.id || envelope.tenantId === 'system') {
          fetchMetrics();
        }
      }
    );

    return () => {
      unsubLib();
      unsub();
    };
  }, [fetchMetrics, connectivityDriver, libraryEngine, activeTenant.id]);

  const handleToggleRegistration = async (field: 'teacher' | 'student', enabled: boolean) => {
    setTogglingActivationField(field);
    setIdentityFeedback(null);
    try {
      const payload =
        field === 'teacher'
          ? { teacherRegistrationEnabled: enabled }
          : { studentRegistrationEnabled: enabled };
      const res = await core.authEngine.updateIdentityActivation(activeTenant.id, payload);
      const localUpdated = universalIdentityEngine.setActivationSettings(
        activeTenant.id,
        activeTenant.name,
        payload,
        userSession?.fullName
      );
      if (res.success && res.settings) {
        setActivationSettings(res.settings);
      } else if (!res.success && res.error && !res.error.includes('connect') && !res.error.includes('Session')) {
        setIdentityFeedback({ type: 'error', message: res.error });
        return;
      } else {
        setActivationSettings(localUpdated);
      }
      connectivityDriver.dispatchSync({
        event: 'identity:activation_updated',
        sourceModule: 'MOD-01',
        tenantId: activeTenant.id,
        actorSession: userSession,
        payload: { tenantId: activeTenant.id, ...payload },
      });
      setIdentityFeedback({
        type: 'success',
        message: `${field === 'teacher' ? 'Teacher' : 'Student'} registration is now ${
          enabled ? 'ACTIVATED' : 'DISABLED'
        } for ${activeTenant.name}. Existing accounts remain intact.`,
      });
    } finally {
      setTogglingActivationField(null);
    }
  };

  const handleSaveSchoolUidConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const tPrefix = teacherPrefixInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const sPrefix = studentPrefixInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const oPrefix = oosPrefixInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (tPrefix.length < 2 || sPrefix.length < 2 || oPrefix.length < 2) {
      setIdentityFeedback({
        type: 'error',
        message: 'Teacher, Student, and School OOS UID prefixes must be at least 2 letters/digits.',
      });
      return;
    }

    const tStart = teacherStartInput.trim() ? Number(teacherStartInput.trim()) : undefined;
    const sStart = studentStartInput.trim() ? Number(studentStartInput.trim()) : undefined;
    const oStart = oosStartInput.trim() ? Number(oosStartInput.trim()) : undefined;
    if (
      (tStart !== undefined && (!Number.isInteger(tStart) || tStart < 1 || tStart > 999999)) ||
      (sStart !== undefined && (!Number.isInteger(sStart) || sStart < 1 || sStart > 999999)) ||
      (oStart !== undefined && (!Number.isInteger(oStart) || oStart < 1 || oStart > 999999))
    ) {
      setIdentityFeedback({
        type: 'error',
        message: 'Starting serial numbers must be whole numbers between 1 and 999999.',
      });
      return;
    }

    setSavingUidConfig(true);
    setIdentityFeedback(null);
    try {
      const res = await core.authEngine.saveSchoolStaffStudentUidConfig({
        tenantId: activeTenant.id,
        teacherIdPrefix: tPrefix,
        studentIdPrefix: sPrefix,
        oosIdPrefix: oPrefix,
        teacherStartSerial: tStart,
        studentStartSerial: sStart,
        oosStartSerial: oStart,
      });

      if (!res.success || !res.settings) {
        setIdentityFeedback({
          type: 'error',
          message: res.error || 'Failed to save school UID settings.',
        });
        return;
      }

      universalIdentityEngine.setActivationSettings(
        activeTenant.id,
        activeTenant.name,
        {
          teacherIdPrefix: res.settings.teacherIdPrefix,
          studentIdPrefix: res.settings.studentIdPrefix,
          oosIdPrefix: res.settings.oosIdPrefix,
          teacherStartSerial: res.settings.teacherStartSerial,
          studentStartSerial: res.settings.studentStartSerial,
          oosStartSerial: res.settings.oosStartSerial,
        },
        userSession?.fullName
      );
      setActivationSettings(res.settings);
      setTeacherPrefixInput(res.settings.teacherIdPrefix || tPrefix);
      setStudentPrefixInput(res.settings.studentIdPrefix || sPrefix);
      setOosPrefixInput(res.settings.oosIdPrefix || oPrefix);
      if (res.nextTeacherUidPreview) setNextTeacherUidPreview(res.nextTeacherUidPreview);
      if (res.nextStudentUidPreview) setNextStudentUidPreview(res.nextStudentUidPreview);
      if (res.nextOosUidPreview) setNextOosUidPreview(res.nextOosUidPreview);

      connectivityDriver.dispatchSync({
        event: 'identity:activation_updated',
        sourceModule: 'MOD-01',
        tenantId: activeTenant.id,
        actorSession: userSession,
        payload: {
          tenantId: activeTenant.id,
          teacherIdPrefix: res.settings.teacherIdPrefix,
          studentIdPrefix: res.settings.studentIdPrefix,
          oosIdPrefix: res.settings.oosIdPrefix,
        },
      });

      setIdentityFeedback({
        type: 'success',
        message: `Registered serial UID formats updated for ${activeTenant.name}: Teacher (${res.nextTeacherUidPreview || `${tPrefix}-YR-001`}), Student (${res.nextStudentUidPreview || `${sPrefix}-YR-001`}), School OOS (${res.nextOosUidPreview || `${oPrefix}-YR-001`}).`,
      });
    } finally {
      setSavingUidConfig(false);
    }
  };

  const handleGenerateRoleAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = genFullName.trim();
    if (cleanName.length < 2) {
      setIdentityFeedback({ type: 'error', message: 'Full name (minimum 2 characters) is required.' });
      return;
    }
    const cleanPassword = genPassword.trim();
    if (cleanPassword && cleanPassword.length < 5) {
      setIdentityFeedback({
        type: 'error',
        message: 'Initial password must be at least 5 characters (or leave blank for default 12345).',
      });
      return;
    }

    setGeneratingAccount(true);
    setIdentityFeedback(null);
    setLastGeneratedAccount(null);
    try {
      const res = await core.authEngine.generateSchoolRoleAccount({
        tenantId: activeTenant.id,
        roleType: uidGenRole,
        fullName: cleanName,
        email: genEmail.trim() || undefined,
        department: uidGenRole === 'school_oos' ? genDepartment.trim() || undefined : undefined,
        customUid: genCustomUid.trim() || undefined,
        password: cleanPassword || undefined,
      });

      if (!res.success || !res.account) {
        setIdentityFeedback({ type: 'error', message: res.error || 'Failed to generate account.' });
        return;
      }

      if (res.nextTeacherUidPreview) setNextTeacherUidPreview(res.nextTeacherUidPreview);
      if (res.nextStudentUidPreview) setNextStudentUidPreview(res.nextStudentUidPreview);
      if (res.nextOosUidPreview) setNextOosUidPreview(res.nextOosUidPreview);

      const roleLabel =
        uidGenRole === 'school_oos' ? 'School OOS' : uidGenRole === 'teacher' ? 'Teacher' : 'Student';
      setLastGeneratedAccount({
        roleLabel,
        fullName: res.account.fullName,
        username: res.account.username,
        defaultPasswordApplied: res.account.defaultPasswordApplied,
      });
      setGenFullName('');
      setGenEmail('');
      setGenDepartment('');
      setGenCustomUid('');
      setGenPassword('');
      setIdentityFeedback({
        type: 'success',
        message: `${roleLabel} account generated for ${res.account.fullName} with serial UID ${res.account.username}.`,
      });
      await fetchMetrics();
    } finally {
      setGeneratingAccount(false);
    }
  };

  const handleToggleAccountStatus = async (account: ManagedIdentityAccount) => {
    setAccountActionBusyId(account.id);
    setIdentityFeedback(null);
    try {
      const nextStatus = !account.isActive;
      const res = await core.authEngine.setIdentityAccountStatus(account.id, nextStatus);
      if (res.success) {
        connectivityDriver.dispatchSync({
          event: 'identity:account_updated',
          sourceModule: 'MOD-01',
          tenantId: activeTenant.id,
          actorSession: userSession,
          payload: { userId: account.id, isActive: nextStatus },
        });
        setIdentityFeedback({
          type: 'success',
          message: `${account.fullName} (${account.username}) is now ${nextStatus ? 'ACTIVE' : 'DEACTIVATED'}.`,
        });
        await fetchMetrics();
      } else {
        setIdentityFeedback({ type: 'error', message: res.error || 'Failed to update account status.' });
      }
    } finally {
      setAccountActionBusyId(null);
    }
  };

  const handleAdminResetPassword = async (account: ManagedIdentityAccount) => {
    setAccountActionBusyId(account.id);
    setIdentityFeedback(null);
    try {
      const res = await core.authEngine.resetUserPasswordByAdmin(account.id);
      if (res.success) {
        connectivityDriver.dispatchSync({
          event: 'identity:account_updated',
          sourceModule: 'MOD-01',
          tenantId: activeTenant.id,
          actorSession: userSession,
          payload: { userId: account.id, passwordReset: true },
        });
        setIdentityFeedback({
          type: 'success',
          message:
            res.message ||
            `Password for ${account.fullName} (${account.username}) reset to default onboarding policy (${DEFAULT_INITIAL_PASSWORD}). Active sessions revoked.`,
        });
      } else {
        setIdentityFeedback({ type: 'error', message: res.error || 'Password reset denied.' });
      }
    } finally {
      setAccountActionBusyId(null);
    }
  };

  const handleDashboardAlphaAiSearch = async (query: string, requestId?: string) => {
    if (!userSession) return;
    setAiError(null);
    setAiSuccess(null);
    setAiLoadingId(requestId || 'custom');
    try {
      const rec = await libraryEngine.requestAlphaAiRecommendation(
        {
          query,
          requestId,
          allowAiSearch: allowAlphaAi,
          tenantId: activeTenant.id,
        },
        userSession
      );
      setAiPreviewRec({ requestId, rec });
    } catch (err: any) {
      setAiError(err.message || 'M2 Alpha AI could not search this book.');
    } finally {
      setAiLoadingId(null);
    }
  };

  const handleDashboardSingleClickUpload = async (rec: LibraryAiBookRecommendation, requestId?: string) => {
    if (!userSession) return;
    setAiError(null);
    setIsUploadingRec(true);
    try {
      const uploaded = await libraryEngine.uploadBookWithSingleClick(
        {
          title: rec.title,
          subtitle: rec.subtitle,
          level: rec.level,
          classRange: rec.classRange,
          subject: rec.subject,
          syllabusCode: rec.syllabusCode,
          description: rec.description,
          chapterTitle: rec.chapterTitle,
          learningObjective: rec.learningObjective,
          chapterBody: rec.chapterBody,
          aiCurated: true,
          aiRecommendationSummary: rec.recommendationSummary,
          targetTenantId: activeTenant.id,
        },
        userSession,
        requestId
      );
      setAiPreviewRec(null);
      setAiQueryInput('');
      setAiSuccess(`Uploaded "${uploaded.title}" to M2 Alpha Library in one click.`);
      fetchMetrics();
    } catch (err: any) {
      setAiError(err.message || 'Failed to upload recommended book.');
    } finally {
      setIsUploadingRec(false);
    }
  };

  const outstandingFees = Math.max(0, totalBilledFees - totalCollectedFees);
  const collectionRate = totalBilledFees > 0 ? Math.round((totalCollectedFees / totalBilledFees) * 100) : 0;

  const stats: M2StatItem[] = [
    {
      id: 'students',
      label: 'Total Students',
      value: studentsCount,
      detail: recentStudentsCount > 0 && recentStudentsCount <= studentsCount ? `${recentStudentsCount} admitted (30d)` : currentYearSession,
      icon: 'graduationCap',
      tone: 'cyan',
      onClick: () => onNavigateToModule('MOD-02'),
    },
    {
      id: 'teachers',
      label: 'Total Teachers',
      value: teachersCount,
      detail: `${identityAccounts.length} managed accounts`,
      icon: 'users',
      tone: 'default',
      onClick: () => onNavigateToModule('MOD-08'),
    },
    {
      id: 'classes',
      label: 'Classes & Subjects',
      value: `${classesCount} / ${subjectsCount}`,
      detail: `${examsCount} examinations`,
      icon: 'layers',
      tone: 'amber',
      onClick: () => {
        connectivityDriver.setUiIntent('MOD-03', 'open_class_curriculum');
        onNavigateToModule('MOD-03');
      },
    },
    {
      id: 'attendance',
      label: 'Attendance Overview',
      value: attendanceRate !== null ? `${attendanceRate}%` : '—',
      detail: attendanceRecordsCount > 0 ? `${attendanceRecordsCount} roll-call entries` : 'No roll-call entries yet',
      icon: 'attendance',
      tone: attendanceRate !== null && attendanceRate >= 80 ? 'emerald' : 'default',
      onClick: () => onNavigateToModule('MOD-03'),
    },
    {
      id: 'fees-collected',
      label: 'Fees Collected',
      value: `$${totalCollectedFees.toLocaleString()}`,
      detail: totalBilledFees > 0 ? `${collectionRate}% of $${totalBilledFees.toLocaleString()}` : 'Term 1 register',
      icon: 'dollar',
      tone: 'emerald',
      onClick: () => {
        connectivityDriver.setUiIntent('MOD-02', 'open_fee_register');
        onNavigateToModule('MOD-02');
      },
    },
    {
      id: 'fees-outstanding',
      label: 'Outstanding Fees',
      value: `$${outstandingFees.toLocaleString()}`,
      detail: `${unpaidStudentsCount} unpaid · ${paidStudentsCount} paid`,
      icon: 'wallet',
      tone: outstandingFees > 0 ? 'rose' : 'emerald',
      onClick: () => {
        connectivityDriver.setUiIntent('MOD-02', 'open_fee_register');
        onNavigateToModule('MOD-02');
      },
    },
  ];

  const quickActions: M2QuickActionItem[] = [
    {
      id: 'create-profile',
      label: userSession?.profileUpdatedAt ? 'My Profile' : 'Create Student Profile',
      description: 'Update account & profile info',
      icon: 'userCircle',
      onClick: () => onNavigateToModule('MOD-12'),
    },
    {
      id: 'admit-student',
      label: activationSettings.studentRegistrationEnabled ? 'Admit Student' : 'Admission Disabled',
      description: activationSettings.studentRegistrationEnabled ? 'New enrollment workflow' : 'Disabled in activation controls',
      icon: 'userPlus',
      variant: 'primary',
      disabled: !activationSettings.studentRegistrationEnabled,
      disabledReason: 'Student registration is disabled',
      onClick: () => onNavigateToModule('MOD-04'),
    },
    {
      id: 'add-teacher',
      label: activationSettings.teacherRegistrationEnabled ? 'Add Teacher' : 'Teacher Disabled',
      description: activationSettings.teacherRegistrationEnabled ? 'Register teaching staff' : 'Disabled in activation controls',
      icon: 'users',
      disabled: !activationSettings.teacherRegistrationEnabled,
      disabledReason: 'Teacher registration is disabled',
      onClick: () => {
        connectivityDriver.setUiIntent('MOD-08', 'open_add_teacher');
        onNavigateToModule('MOD-08');
      },
    },
    {
      id: 'classes-subjects',
      label: 'Manage Classes & Subjects',
      description: 'Curriculum & arm setup',
      icon: 'book',
      testId: 'school-admin-configure-classes-btn',
      onClick: () => {
        connectivityDriver.setUiIntent('MOD-03', 'open_class_curriculum');
        onNavigateToModule('MOD-03');
      },
    },
    {
      id: 'payment-register',
      label: 'Payment Register',
      description: 'School fees & balances',
      icon: 'receipt',
      onClick: () => {
        connectivityDriver.setUiIntent('MOD-02', 'open_fee_register');
        onNavigateToModule('MOD-02');
      },
    },
    {
      id: 'add-session',
      label: 'Add Academic Session',
      description: `Current: ${currentYearSession}`,
      icon: 'calendar',
      onClick: () => {
        connectivityDriver.setUiIntent('MOD-03', 'open_add_year_session');
        onNavigateToModule('MOD-03');
      },
    },
    {
      id: 'school-reports',
      label: 'School Reports',
      description: 'Broadsheet & records export',
      icon: 'analytics',
      onClick: () => onNavigateToModule('MOD-05'),
    },
    {
      id: 'school-settings',
      label: 'Student Log & Comms',
      description: 'Operational directory',
      icon: 'message',
      onClick: () => onNavigateToModule('MOD-06'),
    },
  ];

  const recentActivities: M2ActivityItem[] = [
    ...publishedBatches.slice(0, 4).map((b) => ({
      id: `batch-${b.id}`,
      title: `${b.subjectCode} ${b.subjectName} Published`,
      meta: `${b.classArm || b.classLevel} · By ${b.uploadedByName} · Avg ${b.averageTotalScore}%`,
      timestamp: new Date(b.publishedAt).toLocaleDateString(),
      icon: 'fileSpreadsheet' as const,
      tone: 'success' as const,
      onClick: () => onNavigateToModule('MOD-03'),
    })),
    ...missingBookRequests.slice(0, 2).map((req) => ({
      id: `lib-${req.id}`,
      title: `Library Request: “${req.query}”`,
      meta: `${req.requestedByName} (${req.requestedByRole.replace('_', ' ')})`,
      icon: 'book' as const,
      tone: 'warning' as const,
      onClick: () => onNavigateToModule('MOD-13'),
    })),
  ];

  const notifications: M2NotificationItem[] = [
    ...(!activationSettings.studentRegistrationEnabled
      ? [
          {
            id: 'note-student-reg-off',
            title: 'Student Registration Paused',
            detail: 'Re-enable below to allow new student admissions.',
            severity: 'warning' as const,
          },
        ]
      : []),
    ...(!activationSettings.teacherRegistrationEnabled
      ? [
          {
            id: 'note-teacher-reg-off',
            title: 'Teacher Registration Paused',
            detail: 'Re-enable below to allow new staff onboarding.',
            severity: 'warning' as const,
          },
        ]
      : []),
    ...(unpaidStudentsCount > 0
      ? [
          {
            id: 'note-unpaid-fees',
            title: `${unpaidStudentsCount} Students Have Outstanding Fees`,
            detail: `$${outstandingFees.toLocaleString()} balance remaining for Term 1.`,
            severity: 'info' as const,
            actionLabel: 'Register',
            onAction: () => {
              connectivityDriver.setUiIntent('MOD-02', 'open_fee_register');
              onNavigateToModule('MOD-02');
            },
          },
        ]
      : []),
    ...missingBookRequests.slice(0, 3).map((req) => ({
      id: `note-req-${req.id}`,
      title: `Pending Book: ${req.query}`,
      detail: `Requested by ${req.requestedByName}`,
      severity: 'info' as const,
      actionLabel: 'Library',
      onAction: () => onNavigateToModule('MOD-13'),
    })),
  ];

  const navigationLinks: M2RoleNavLink[] = [
    { id: 'MOD-01', label: 'Dashboard', icon: 'home', active: true, onClick: () => onNavigateToModule('MOD-01') },
    { id: 'MOD-02', label: 'Student Log', icon: 'users', onClick: () => onNavigateToModule('MOD-02') },
    { id: 'MOD-03', label: 'Academics', icon: 'book', onClick: () => onNavigateToModule('MOD-03') },
    { id: 'MOD-04', label: 'Admissions', icon: 'userPlus', onClick: () => onNavigateToModule('MOD-04') },
    { id: 'MOD-05', label: 'Reports', icon: 'analytics', onClick: () => onNavigateToModule('MOD-05') },
    { id: 'MOD-06', label: 'Messages', icon: 'message', onClick: () => onNavigateToModule('MOD-06') },
    { id: 'MOD-08', label: 'Teachers', icon: 'userCheck', onClick: () => onNavigateToModule('MOD-08') },
    { id: 'MOD-12', label: 'Profile', icon: 'userCircle', onClick: () => onNavigateToModule('MOD-12') },
    { id: 'MOD-13', label: 'Library', icon: 'bot', onClick: () => onNavigateToModule('MOD-13') },
  ];

  return (
    <M2RoleDashboardEngine role="school_admin" navigationLinks={navigationLinks}>
      <M2WelcomeCard
        roleLabel={`School Admin · ${userSession?.schoolId || activeTenant.code}`}
        greetingName={activeTenant.name}
        institutionName={activeTenant.curriculum || 'M2 Schools Tenant'}
        identifierText={userSession?.fullName}
        avatarUrl={userSession?.avatarUrl}
        icon="building"
        roleSkin={roleSkin}
        meta={[
          { label: 'Session', value: currentYearSession },
          { label: 'Code', value: activeTenant.code },
          { label: 'Status', value: activeTenant.status || 'active' },
        ]}
        primaryActions={
          <button
            type="button"
            onClick={() => onNavigateToModule('MOD-12')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${tokens.secondaryButton}`}
          >
            {userSession?.profileUpdatedAt ? 'My Profile' : 'Create Profile'}
          </button>
        }
      />

      {subSummary && (() => {
        const subTone = statusColorClasses(subSummary.status);
        return (
          <div
            data-testid="school-admin-subscription-strip"
            className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${subTone.surface}`}
          >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <div>
                <span className="text-slate-400 mr-1.5">Subscription:</span>
                <span className={`font-bold ${subTone.text}`}>{subTone.label}</span>
              </div>
              <div className="font-mono tabular-nums text-slate-200">
                <span className="text-slate-400 font-sans mr-1">Start:</span>
                {formatUtcDate(subSummary.startDate)}
              </div>
              <div className="font-mono tabular-nums text-slate-200">
                <span className="text-slate-400 font-sans mr-1">Expiry:</span>
                {formatUtcDate(subSummary.expiryDate || subSummary.registrationPeriodEndsAt)}
              </div>
              <div className="font-mono tabular-nums text-white font-semibold">
                {subSummary.daysRemaining} day{subSummary.daysRemaining === 1 ? '' : 's'} remaining
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateToModule('MOD-30')}
              className="px-3 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-[11px] whitespace-nowrap cursor-pointer"
            >
              {subSummary.status === 'active' ? 'Manage Subscription' : 'Renew / Submit Payment'}
            </button>
          </div>
        );
      })()}

      <M2StatisticsGrid
        items={stats}
        roleSkin={roleSkin}
        columnsClassName="grid-cols-2 lg:grid-cols-3"
      />

      <M2QuickActions
        title="School Quick Actions"
        actions={quickActions}
        roleSkin={roleSkin}
        columnsClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <M2RecentActivities
          title="Recent School Activities"
          items={recentActivities}
          roleSkin={roleSkin}
          actionLabel="Broadsheet"
          onAction={() => onNavigateToModule('MOD-03')}
          emptyMessage="No published assessments or library requests recorded yet."
        />
        <M2NotificationPanel
          title="Alerts & Action Items"
          items={notifications}
          roleSkin={roleSkin}
        />
      </div>

      {/* School OOS Submissions & Approvals Inbox */}
      <OperationsApprovalsInbox
        mode="admin"
        tenantId={activeTenant.id}
        schoolName={activeTenant.name}
        schoolCode={activeTenant.code}
        onStatusChanged={() => void fetchMetrics()}
      />

      {/* Account Activation & User Accounts */}
      <M2DashboardWidgets
        title="Account Activation & Accounts"
        subtitle={`Tenant-scoped onboarding controls for ${activeTenant.name}`}
        icon="shieldCheck"
        roleSkin={roleSkin}
      >
        {identityFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              identityFeedback.type === 'success'
                ? 'bg-emerald-950/75 border-emerald-500/45 text-emerald-200'
                : 'bg-rose-950/75 border-rose-500/45 text-rose-200'
            }`}
          >
            {identityFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{identityFeedback.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="font-bold text-white">Teacher Registration</div>
              <div className="text-[11px] text-slate-400 font-mono">
                {activationSettings.teacherIdPrefix || `${activationSettings.studentIdPrefix}-STF`}-YEAR-001
              </div>
            </div>
            <button
              type="button"
              disabled={togglingActivationField !== null}
              data-testid="school-admin-toggle-teacher-reg"
              onClick={() => handleToggleRegistration('teacher', !activationSettings.teacherRegistrationEnabled)}
              className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer shrink-0 transition-colors ${
                activationSettings.teacherRegistrationEnabled
                  ? 'bg-emerald-600/25 border-emerald-400/50 text-emerald-300 hover:bg-emerald-600/35'
                  : 'bg-rose-600/20 border-rose-400/50 text-rose-300 hover:bg-rose-600/30'
              }`}
            >
              {togglingActivationField === 'teacher'
                ? 'Saving...'
                : activationSettings.teacherRegistrationEnabled
                ? 'Enabled'
                : 'Disabled'}
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="font-bold text-white">Student Registration</div>
              <div className="text-[11px] text-slate-400 font-mono">
                {activationSettings.studentIdPrefix}-YEAR-001
              </div>
            </div>
            <button
              type="button"
              disabled={togglingActivationField !== null}
              data-testid="school-admin-toggle-student-reg"
              onClick={() => handleToggleRegistration('student', !activationSettings.studentRegistrationEnabled)}
              className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer shrink-0 transition-colors ${
                activationSettings.studentRegistrationEnabled
                  ? 'bg-emerald-600/25 border-emerald-400/50 text-emerald-300 hover:bg-emerald-600/35'
                  : 'bg-rose-600/20 border-rose-400/50 text-rose-300 hover:bg-rose-600/30'
              }`}
            >
              {togglingActivationField === 'student'
                ? 'Saving...'
                : activationSettings.studentRegistrationEnabled
                ? 'Enabled'
                : 'Disabled'}
            </button>
          </div>
        </div>

        {/* School Admin Exclusive: 3-Function Serial UID & Credential Generator (Teacher | Student | School OOS) */}
        {userSession?.role === 'school_admin' && (
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-sky-400/30 space-y-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                <span>3-Role Serial UID &amp; Account Generator</span>
              </div>
              <span className="text-[11px] font-mono text-amber-300/90">
                Admin UID ({activationSettings.schoolAdminIdPrefix || `ADM-${activationSettings.studentIdPrefix}`}-YR-001) is controlled by Super Admin
                {nextAdminUidPreview ? ` · Next: ${nextAdminUidPreview}` : ''}
              </span>
            </div>

            {/* 3-Function Selector Tabs */}
            <div
              role="tablist"
              aria-label="Select Role UID Generator"
              className="grid grid-cols-3 gap-2"
            >
              {(
                [
                  { id: 'teacher', label: 'Teacher', preview: nextTeacherUidPreview, color: 'sky' },
                  { id: 'student', label: 'Student', preview: nextStudentUidPreview, color: 'emerald' },
                  { id: 'school_oos', label: 'School OOS', preview: nextOosUidPreview, color: 'cyan' },
                ] as const
              ).map((tab) => {
                const active = uidGenRole === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`uid-gen-tab-${tab.id}`}
                    onClick={() => setUidGenRole(tab.id)}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-600/20 border-sky-400 text-white'
                        : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="font-bold text-xs">{tab.label}</div>
                    <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                      Next: {tab.preview || '—'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Role Serial Prefix & Starting Serial Form */}
            <form
              onSubmit={handleSaveSchoolUidConfig}
              data-testid="school-admin-uid-config-form"
              className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2.5"
            >
              <div className="text-[11px] font-semibold text-slate-300">
                Serial Prefix &amp; Start Floor ({uidGenRole === 'teacher' ? 'Teacher' : uidGenRole === 'student' ? 'Student' : 'School OOS'})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {uidGenRole === 'teacher' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Teacher UID Prefix</label>
                      <input
                        type="text"
                        required
                        maxLength={12}
                        value={teacherPrefixInput}
                        onChange={(e) => setTeacherPrefixInput(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                        placeholder="e.g. APX-STF"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 outline-none font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Teacher Start Serial</label>
                      <input
                        type="number"
                        min={1}
                        max={999999}
                        value={teacherStartInput}
                        onChange={(e) => setTeacherStartInput(e.target.value)}
                        placeholder="1"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 outline-none font-mono text-white"
                      />
                    </div>
                  </>
                )}
                {uidGenRole === 'student' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Student UID Prefix</label>
                      <input
                        type="text"
                        required
                        maxLength={12}
                        value={studentPrefixInput}
                        onChange={(e) => setStudentPrefixInput(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                        placeholder="e.g. APX"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 outline-none font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Student Start Serial</label>
                      <input
                        type="number"
                        min={1}
                        max={999999}
                        value={studentStartInput}
                        onChange={(e) => setStudentStartInput(e.target.value)}
                        placeholder="1"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-sky-400 outline-none font-mono text-white"
                      />
                    </div>
                  </>
                )}
                {uidGenRole === 'school_oos' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">School OOS UID Prefix</label>
                      <input
                        type="text"
                        required
                        maxLength={12}
                        value={oosPrefixInput}
                        onChange={(e) => setOosPrefixInput(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                        placeholder="e.g. APX-OOS"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-cyan-400 outline-none font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">School OOS Start Serial</label>
                      <input
                        type="number"
                        min={1}
                        max={999999}
                        value={oosStartInput}
                        onChange={(e) => setOosStartInput(e.target.value)}
                        placeholder="1"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-cyan-400 outline-none font-mono text-white"
                      />
                    </div>
                  </>
                )}
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingUidConfig}
                  data-testid="school-admin-save-uid-config"
                  className="px-3.5 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/50 text-sky-200 font-semibold text-xs cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {savingUidConfig ? 'Saving UID Settings...' : 'Save Serial UID Settings'}
                </button>
              </div>
            </form>

            {/* Generate Username (Serial UID) & Password for Selected Role */}
            <form
              onSubmit={handleGenerateRoleAccount}
              data-testid="school-admin-generate-user-form"
              className="p-3 rounded-xl bg-slate-900/60 border border-emerald-500/25 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-emerald-300">
                  Generate {uidGenRole === 'teacher' ? 'Teacher' : uidGenRole === 'student' ? 'Student' : 'School OOS'} Username &amp; Password
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  Blank password = default 12345
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={genFullName}
                    onChange={(e) => setGenFullName(e.target.value)}
                    placeholder={uidGenRole === 'student' ? 'Student Full Name' : uidGenRole === 'teacher' ? 'Teacher Full Name' : 'OOS Officer Name'}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-emerald-400 outline-none text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Email (optional)</label>
                  <input
                    type="email"
                    value={genEmail}
                    onChange={(e) => setGenEmail(e.target.value)}
                    placeholder="user@school.edu"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-emerald-400 outline-none text-white"
                  />
                </div>
                {uidGenRole === 'school_oos' && (
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Department</label>
                    <input
                      type="text"
                      value={genDepartment}
                      onChange={(e) => setGenDepartment(e.target.value)}
                      placeholder="School Operations"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-emerald-400 outline-none text-white"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Custom UID (optional)</label>
                  <input
                    type="text"
                    value={genCustomUid}
                    onChange={(e) => setGenCustomUid(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                    placeholder={
                      uidGenRole === 'teacher'
                        ? nextTeacherUidPreview || 'Auto'
                        : uidGenRole === 'student'
                        ? nextStudentUidPreview || 'Auto'
                        : nextOosUidPreview || 'Auto'
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-emerald-400 outline-none font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Initial Password (optional)</label>
                  <input
                    type="password"
                    value={genPassword}
                    onChange={(e) => setGenPassword(e.target.value)}
                    placeholder="Blank = 12345"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 focus:border-emerald-400 outline-none font-mono text-white"
                  />
                </div>
              </div>

              {lastGeneratedAccount && (
                <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-100 text-[11px] font-mono">
                  Issued {lastGeneratedAccount.roleLabel}: <strong>{lastGeneratedAccount.username}</strong> ({lastGeneratedAccount.fullName}) ·{' '}
                  {lastGeneratedAccount.defaultPasswordApplied ? 'Initial password: 12345' : 'Custom initial password set'}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={generatingAccount}
                  data-testid="school-admin-generate-user-submit"
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-200 font-semibold text-xs cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {generatingAccount
                    ? 'Generating...'
                    : `Generate ${uidGenRole === 'teacher' ? 'Teacher' : uidGenRole === 'student' ? 'Student' : 'School OOS'} Account`}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* School-Scoped Serial UID Hierarchy */}
        <div
          data-testid="school-uid-hierarchy-panel"
          className="p-3.5 rounded-xl bg-slate-950/60 border border-sky-400/20 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-sky-300 uppercase tracking-wider font-mono">
              School UID &amp; Serial Hierarchy ({activationSettings.studentIdPrefix})
            </span>
            <span className="text-slate-400 font-mono">
              Isolated to {activeTenant.name}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-[11px] font-mono">
            {[
              ['Admin', `${activationSettings.schoolAdminIdPrefix || `ADM-${activationSettings.studentIdPrefix}`}-YR-001`],
              ['Student', `${activationSettings.studentIdPrefix}-YR-001`],
              ['Teacher', `${activationSettings.teacherIdPrefix || `${activationSettings.studentIdPrefix}-STF`}-YR-001`],
              ['School OOS', `${activationSettings.oosIdPrefix || `${activationSettings.studentIdPrefix}-OOS`}-YR-001`],
              ['Parent', `${activationSettings.studentIdPrefix}-GRD-YR-001`],
              ['Expense', `${activationSettings.studentIdPrefix}-EXP-YR-001`],
              ['Payroll', `${activationSettings.studentIdPrefix}-PSL-YR-001`],
              ['Leave', `${activationSettings.studentIdPrefix}-LVR-YR-001`],
              ['CBT Exam', `${activationSettings.studentIdPrefix}-CBT-YR-001`],
              ['Timetable', `${activationSettings.studentIdPrefix}-TT-YR-001`],
              ['WhatsApp', `${activationSettings.studentIdPrefix}-WA-YR-001`],
              ['Inventory', `${activationSettings.studentIdPrefix}-INV-YR-001`],
              ['Hostel Rcpt', `${activationSettings.studentIdPrefix}-HST-YR-001`],
            ].map(([label, fmt]) => (
              <div key={label} className="px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800">
                <div className="text-[10px] text-slate-400 font-sans">{label}</div>
                <div className="text-sky-200 truncate">{fmt}</div>
              </div>
            ))}
          </div>
        </div>

        {identityAccounts.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              School Accounts ({identityAccounts.length})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {identityAccounts.slice(0, 8).map((acc) => {
                const isSelf = acc.id === userSession?.id;
                const busy = accountActionBusyId === acc.id;
                return (
                  <div
                    key={acc.id}
                    className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate flex items-center gap-2">
                        <span className="truncate">{acc.fullName}</span>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            acc.isActive ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {acc.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        {acc.roleId || acc.username} · {acc.role.replace('_', ' ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isSelf && acc.role !== 'super_admin' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleAccountStatus(acc)}
                            title={acc.isActive ? 'Deactivate account' : 'Activate account'}
                            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Power className="w-3 h-3" />
                            <span>{acc.isActive ? 'Disable' : 'Activate'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAdminResetPassword(acc)}
                            title="Reset password to default onboarding password (12345)"
                            className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset PWD</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </M2DashboardWidgets>

      {/* M2 Alpha AI Library */}
      <M2DashboardWidgets
        title="M2 Alpha AI Library"
        subtitle={
          missingBookRequests.length > 0
            ? `${missingBookRequests.length} pending book requests`
            : 'Search, recommend, and publish textbooks in one click'
        }
        icon="bot"
        roleSkin={roleSkin}
        headerAction={
          <>
            <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={allowAlphaAi}
                onChange={(e) => setAllowAlphaAi(e.target.checked)}
                className="accent-sky-400"
              />
              <span>Allow M2 Alpha AI</span>
            </label>
            <button
              type="button"
              onClick={() => onNavigateToModule('MOD-13')}
              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              Open Library <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </>
        }
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={aiQueryInput}
            onChange={(e) => setAiQueryInput(e.target.value)}
            placeholder="Let M2 Alpha AI search & recommend any missing book before 1-click upload..."
            className="m2-glass-input flex-1 px-3 py-2 rounded-xl text-xs"
          />
          <button
            type="button"
            disabled={!allowAlphaAi || aiLoadingId !== null || aiQueryInput.trim().length < 2}
            onClick={() => handleDashboardAlphaAiSearch(aiQueryInput)}
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-[#041121] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {aiLoadingId === 'custom' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Ask AI</span>
          </button>
        </div>

        {aiError && (
          <div className="p-3 rounded-xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        {aiSuccess && (
          <div className="p-3 rounded-xl bg-emerald-950/75 border border-emerald-500/50 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{aiSuccess}</span>
          </div>
        )}

        {aiPreviewRec && (
          <div className="p-4 rounded-xl bg-sky-950/40 border border-sky-400/50 space-y-2.5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono uppercase text-sky-300 font-bold">
                  M2 Alpha AI Recommendation · {aiPreviewRec.rec.level.toUpperCase()} ({aiPreviewRec.rec.classRange})
                </span>
                <div className="text-sm font-bold text-white">{aiPreviewRec.rec.title}</div>
              </div>
              <button
                type="button"
                disabled={isUploadingRec}
                onClick={() => handleDashboardSingleClickUpload(aiPreviewRec.rec, aiPreviewRec.requestId)}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isUploadingRec ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Upload Book</span>
              </button>
            </div>
            <p className="text-slate-200">{aiPreviewRec.rec.recommendationSummary}</p>
          </div>
        )}

        {missingBookRequests.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            {missingBookRequests.slice(0, 4).map((req) => (
              <div
                key={req.id}
                className="p-3 rounded-xl bg-slate-950/70 border border-amber-500/30 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>“{req.query}”</span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Requested by {req.requestedByName} ({req.requestedByRole.replace('_', ' ')})
                  </div>
                </div>
                {req.aiRecommendation ? (
                  <button
                    type="button"
                    disabled={isUploadingRec}
                    onClick={() => handleDashboardSingleClickUpload(req.aiRecommendation!, req.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    Upload
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!allowAlphaAi || aiLoadingId !== null}
                    onClick={() => handleDashboardAlphaAiSearch(req.query, req.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-semibold text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {aiLoadingId === req.id ? 'Searching...' : 'Ask AI'}
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-[11px] text-slate-400">No pending book requests.</div>
        )}
      </M2DashboardWidgets>

      {/* Published Results */}
      {publishedBatches.length > 0 && (
        <M2DashboardWidgets
          title="Published Results"
          icon="fileSpreadsheet"
          roleSkin={roleSkin}
          headerAction={
            <button
              type="button"
              onClick={() => onNavigateToModule('MOD-03')}
              className={`text-xs font-medium flex items-center gap-1 cursor-pointer ${tokens.accentText}`}
            >
              Broadsheet <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {publishedBatches.slice(0, 4).map((batch) => (
              <div
                key={batch.id}
                className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-xl space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white truncate">
                    <span className="font-mono text-emerald-300 mr-1.5">{batch.subjectCode}</span>
                    {batch.subjectName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300 font-mono shrink-0">
                    <CheckCircle2 className="w-3 h-3" />
                    Published
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 font-mono">
                  {batch.sectionCategory && <span>{batch.sectionCategory} ·</span>}
                  <span className="text-slate-200">{batch.classArm || batch.classLevel}</span>
                </div>
                <div className="text-slate-300 text-[11px] flex items-center justify-between">
                  <span>
                    By <strong className="text-white">{batch.uploadedByName}</strong> · {batch.studentCount} students
                  </span>
                  <span className="font-mono text-amber-300 font-bold">
                    Avg {batch.averageTotalScore}%
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span className="truncate">
                    {batch.examTitle} {batch.sourceFileName ? `(${batch.sourceFileName})` : ''}
                  </span>
                  <span className="font-mono shrink-0">
                    {new Date(batch.publishedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </M2DashboardWidgets>
      )}
    </M2RoleDashboardEngine>
  );
};
