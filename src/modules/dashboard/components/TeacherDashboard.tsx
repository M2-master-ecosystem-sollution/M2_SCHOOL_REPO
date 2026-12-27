/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Teacher Instructional Dashboard
 * Role: teacher
 * Upgraded to M2 Universal Role Dashboard Engine preserving assigned subjects,
 * exam invigilation duties, Excel CA/Exam upload, live published results, and M2 Alpha AI Library.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useM2Core } from '../../../hooks/useM2Core';
import { getRoleSkinTheme } from '../../../core/theme-skins';
import {
  ExamScheduleSlot,
  LibraryBookRecord,
  LibraryMissingBookRequest,
  PublishedAssessmentBatch,
  TeacherSubjectAssignment,
} from '../../../core/types';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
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

interface TeacherDashboardProps {
  onNavigateToModule: (moduleId: string) => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ onNavigateToModule }) => {
  const {
    activeTenant,
    userSession,
    academicEngine,
    dataEngine,
    libraryEngine,
    connectivityDriver,
  } = useM2Core();
  const roleSkin = getRoleSkinTheme(userSession?.role || 'teacher');
  const tokens = getSkinVisualTokens(roleSkin);

  const [assignments, setAssignments] = useState<TeacherSubjectAssignment[]>([]);
  const [upcomingSlots, setUpcomingSlots] = useState<ExamScheduleSlot[]>([]);
  const [assignedStudentsCount, setAssignedStudentsCount] = useState(0);
  const [publishedBatches, setPublishedBatches] = useState<PublishedAssessmentBatch[]>([]);
  const [aiSupportBooks, setAiSupportBooks] = useState<LibraryBookRecord[]>([]);
  const [myMissingBookRequests, setMyMissingBookRequests] = useState<LibraryMissingBookRequest[]>([]);

  const fetchTeacherContext = useCallback(async () => {
    const [allAssignments, exams, students, batches, dirCountsRes] = await Promise.all([
      academicEngine.getTeacherAssignments(activeTenant.id),
      academicEngine.getExaminations(activeTenant.id),
      dataEngine.getStudents(activeTenant.id),
      academicEngine.syncPublishedBatchesFromServer(userSession, activeTenant.id),
      fetch(`/api/school/directory-counts?tenantId=${encodeURIComponent(activeTenant.id)}`, {
        credentials: 'include',
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);
    await libraryEngine.syncCatalogAndRequestsFromServer(userSession, activeTenant.id);
    const support = libraryEngine.getDashboardAiSupportSummary(userSession, activeTenant.id);
    setAiSupportBooks(
      support.aiCuratedBooks.length > 0 ? support.aiCuratedBooks : support.recommendedForReaders
    );
    setMyMissingBookRequests(support.myRequests);

    const myAssignments = userSession?.id
      ? allAssignments.filter(
          (a) =>
            a.teacherId === userSession.id ||
            a.teacherName.toLowerCase().includes(userSession.fullName.toLowerCase())
        )
      : [];

    setAssignments(myAssignments);

    if (exams.length > 0) {
      const slots = await academicEngine.getExamTimetable(activeTenant.id, exams[0].id);
      setUpcomingSlots(slots.slice(0, 4));
    } else {
      setUpcomingSlots([]);
    }

    const serverStudentCount =
      dirCountsRes?.success && typeof dirCountsRes.counts?.students === 'number'
        ? dirCountsRes.counts.students
        : null;
    setAssignedStudentsCount(serverStudentCount !== null ? serverStudentCount : students.length);
    setPublishedBatches(batches);
  }, [activeTenant.id, userSession, academicEngine, dataEngine, libraryEngine]);

  useEffect(() => {
    void fetchTeacherContext();

    const unsub = connectivityDriver.subscribeMany(
      [
        'academic:marks_published',
        'academic:scores_updated',
        'student:created',
        'student:updated',
        'student:deleted',
        'library:book_requested',
        'library:book_uploaded',
      ],
      (envelope) => {
        if (envelope.tenantId === activeTenant.id || envelope.tenantId === 'system') {
          void fetchTeacherContext();
        }
      }
    );

    return () => unsub();
  }, [fetchTeacherContext, connectivityDriver, activeTenant.id]);

  const handleOpenExcelUpload = () => {
    connectivityDriver.setUiIntent('MOD-03', 'open_excel_upload');
    onNavigateToModule('MOD-03');
  };

  const uniqueClassesCount = useMemo(
    () => new Set(assignments.map((a) => `${a.classLevel}:${a.stream}`)).size,
    [assignments]
  );

  const pendingAssessmentsCount = useMemo(() => {
    if (assignments.length === 0) return 0;
    const publishedKeys = new Set(
      publishedBatches.map(
        (b) => `${String(b.subjectName || b.subjectId || '').toLowerCase()}::${String(b.classLevel || '').toLowerCase()}`
      )
    );
    return assignments.filter(
      (a) =>
        !publishedKeys.has(
          `${String(a.subjectName || a.subjectId || '').toLowerCase()}::${String(a.classLevel || '').toLowerCase()}`
        )
    ).length;
  }, [assignments, publishedBatches]);

  const averagePerformance = useMemo(() => {
    if (publishedBatches.length === 0) return '—';
    const sum = publishedBatches.reduce((acc, b) => acc + (Number(b.averageTotalScore) || 0), 0);
    return `${Math.round(sum / publishedBatches.length)}%`;
  }, [publishedBatches]);

  const stats: M2StatItem[] = [
    {
      id: 'assigned-classes',
      label: 'Assigned Classes',
      value: uniqueClassesCount,
      detail: `${assignments.length} subject allocation(s)`,
      icon: 'graduationCap',
      tone: 'cyan',
      onClick: () => onNavigateToModule('MOD-03'),
    },
    {
      id: 'students',
      label: 'Authorized Students',
      value: assignedStudentsCount,
      detail: `${activeTenant.code} cohort`,
      icon: 'users',
      tone: 'default',
      onClick: () => onNavigateToModule('MOD-02'),
    },
    {
      id: 'pending-assessments',
      label: 'Pending / Published',
      value: `${pendingAssessmentsCount} / ${publishedBatches.length}`,
      detail: `Avg score: ${averagePerformance}`,
      icon: 'award',
      tone: pendingAssessmentsCount > 0 ? 'amber' : 'emerald',
      onClick: handleOpenExcelUpload,
    },
    {
      id: 'exam-duties',
      label: 'Timetable & Duties',
      value: upcomingSlots.length,
      detail: 'Scheduled exam slots',
      icon: 'clock',
      tone: 'default',
      onClick: () => onNavigateToModule('MOD-03'),
    },
  ];

  const quickActions: M2QuickActionItem[] = [
    {
      id: 'mark-attendance',
      label: 'Mark Attendance',
      description: 'Daily class roll call',
      icon: 'attendance',
      variant: 'primary',
      onClick: () => onNavigateToModule('MOD-02'),
    },
    {
      id: 'enter-ca',
      label: 'Enter CA Scores',
      description: 'Upload CA1 & CA2 sheet',
      icon: 'upload',
      onClick: handleOpenExcelUpload,
    },
    {
      id: 'enter-exam',
      label: 'Enter Exam Scores',
      description: 'Broadsheet score studio',
      icon: 'award',
      onClick: () => onNavigateToModule('MOD-03'),
    },
    {
      id: 'view-students',
      label: 'View Students',
      description: 'Authorized class lists',
      icon: 'users',
      onClick: () => onNavigateToModule('MOD-02'),
    },
    {
      id: 'library-assignments',
      label: 'Library & Study',
      description: 'M2 Alpha AI resources',
      icon: 'book',
      onClick: () => onNavigateToModule('MOD-13'),
    },
    {
      id: 'view-timetable',
      label: 'View Timetable',
      description: 'Exam & class schedule',
      icon: 'calendar',
      onClick: () => onNavigateToModule('MOD-03'),
    },
    {
      id: 'academic-reports',
      label: 'Academic Reports',
      description: 'Published batch results',
      icon: 'fileSpreadsheet',
      onClick: () => onNavigateToModule('MOD-03'),
    },
    {
      id: 'messages',
      label: 'Messages',
      description: 'Admin & Head Teacher chat',
      icon: 'message',
      onClick: () => onNavigateToModule('MOD-06'),
    },
  ];

  const recentActivities: M2ActivityItem[] = publishedBatches.slice(0, 5).map((batch) => ({
    id: batch.id,
    title: `${batch.subjectCode} · ${batch.subjectName}`,
    meta: `${batch.classArm || batch.classLevel} · ${batch.studentCount} students · Avg ${batch.averageTotalScore}%`,
    timestamp: new Date(batch.publishedAt).toLocaleDateString(),
    icon: 'check',
    tone: 'success',
    onClick: () => onNavigateToModule('MOD-03'),
  }));

  const notifications: M2NotificationItem[] = [
    ...myMissingBookRequests.slice(0, 3).map((req) => ({
      id: req.id,
      title: `Book Request: “${req.query}”`,
      detail:
        req.status === 'uploaded'
          ? 'Uploaded and ready in M2 Alpha Library.'
          : req.status === 'ai_ready'
          ? 'AI recommendation prepared for School Admin.'
          : 'School Admin has been notified.',
      severity: (req.status === 'uploaded' ? 'success' : 'info') as 'success' | 'info',
      actionLabel: 'Library',
      onAction: () => onNavigateToModule('MOD-13'),
    })),
    ...(pendingAssessmentsCount > 0
      ? [
          {
            id: 'pending-ca',
            title: `${pendingAssessmentsCount} subject(s) awaiting broadsheet upload`,
            detail: 'Use Excel CA & Exam upload to publish results cleanly.',
            severity: 'warning' as const,
            actionLabel: 'Upload',
            onAction: handleOpenExcelUpload,
          },
        ]
      : []),
  ];

  const navLinks: M2RoleNavLink[] = [
    { id: 'home', label: 'Home', icon: 'home', active: true, onClick: () => onNavigateToModule('MOD-01') },
    { id: 'students', label: 'Students', icon: 'users', onClick: () => onNavigateToModule('MOD-02') },
    { id: 'academics', label: 'Academics', icon: 'award', onClick: () => onNavigateToModule('MOD-03') },
    { id: 'chat', label: 'Messages', icon: 'message', onClick: () => onNavigateToModule('MOD-06') },
    { id: 'library', label: 'Library', icon: 'book', onClick: () => onNavigateToModule('MOD-13') },
    { id: 'profile', label: 'Profile', icon: 'userCircle', onClick: () => onNavigateToModule('MOD-12') },
  ];

  return (
    <M2RoleDashboardEngine role="teacher" testId="teacher-dashboard-root" navigationLinks={navLinks}>
      <M2WelcomeCard
        roleLabel="Teacher"
        greetingName={userSession?.fullName || 'Faculty Member'}
        institutionName={activeTenant.name}
        identifierText={userSession?.staffId || userSession?.username}
        avatarUrl={userSession?.avatarUrl}
        icon="graduationCap"
        roleSkin={roleSkin}
        meta={[
          { label: 'School Code', value: activeTenant.code },
          { label: 'Session', value: activeTenant.configuration?.currentAcademicYear || '2026/2027' },
        ]}
        primaryActions={
          <>
            <button
              type="button"
              onClick={handleOpenExcelUpload}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${tokens.primaryButton}`}
            >
              Upload CA &amp; Exam
            </button>
            <button
              type="button"
              onClick={() => onNavigateToModule('MOD-03')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${tokens.secondaryButton}`}
            >
              Broadsheet
            </button>
          </>
        }
      />

      <M2StatisticsGrid items={stats} roleSkin={roleSkin} />

      <M2QuickActions
        title="Teaching Actions"
        actions={quickActions}
        roleSkin={roleSkin}
        columnsClassName="grid-cols-2 sm:grid-cols-4"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="lg:col-span-2">
          <M2RecentActivities
            title="Published Results"
            items={recentActivities}
            emptyMessage="No broadsheets published yet."
            roleSkin={roleSkin}
            actionLabel="Broadsheet"
            onAction={() => onNavigateToModule('MOD-03')}
          />
        </div>
        <M2NotificationPanel
          title="Notifications & Tasks"
          items={notifications}
          roleSkin={roleSkin}
        />
      </div>

      <M2DashboardWidgets
        title="Assigned Subjects & Classes"
        subtitle={activeTenant.configuration?.currentAcademicYear || '2026/2027'}
        icon="book"
        roleSkin={roleSkin}
      >
        <div className="divide-y divide-slate-800/60 text-xs">
          {assignments.map((a) => (
            <div key={a.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className={`font-mono font-bold mr-2 ${tokens.accentText}`}>{a.subjectCode}</span>
                <span className="font-bold text-white">{a.subjectName}</span>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {a.classLevel} ({a.stream}) · {a.academicTerm}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateToModule('MOD-03')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 self-start sm:self-center cursor-pointer ${tokens.secondaryButton}`}
              >
                <span>Enter Marks</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          ))}
          {assignments.length === 0 && (
            <p className="py-5 text-center text-slate-400">
              No teaching subjects currently assigned. Contact School Administrator for timetable allocation.
            </p>
          )}
        </div>
      </M2DashboardWidgets>

      {upcomingSlots.length > 0 && (
        <M2DashboardWidgets
          title="Today's Timetable & Invigilation Duties"
          icon="clock"
          roleSkin={roleSkin}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {upcomingSlots.map((slot) => (
              <div key={slot.id} className="p-3.5 bg-slate-950/60 border border-slate-800/80 rounded-xl space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-mono font-bold truncate ${tokens.accentText}`}>
                    {slot.subjectCode} · {slot.subjectName}
                  </span>
                  <span className="text-amber-300 font-mono whitespace-nowrap">
                    {slot.startTime} - {slot.endTime}
                  </span>
                </div>
                <div className="text-slate-400 text-[11px] flex justify-between">
                  <span>Venue: {slot.venue}</span>
                  <span>{slot.classLevel}</span>
                </div>
              </div>
            ))}
          </div>
        </M2DashboardWidgets>
      )}

      <M2DashboardWidgets
        title="M2 Alpha AI Library Support"
        icon="bot"
        roleSkin={roleSkin}
        headerAction={
          <button
            type="button"
            onClick={() => onNavigateToModule('MOD-13')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tokens.secondaryButton}`}
          >
            Open Library
          </button>
        }
      >
        {myMissingBookRequests.length > 0 && (
          <div className="space-y-1.5 text-xs">
            {myMissingBookRequests.slice(0, 3).map((req) => (
              <div
                key={req.id}
                className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800/80 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <BellRing className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="text-slate-200 truncate">
                    Book Request: <strong className="text-white">“{req.query}”</strong>
                  </span>
                </div>
                <span
                  className={`text-[11px] font-medium shrink-0 inline-flex items-center gap-1 ${
                    req.status === 'uploaded' ? 'text-emerald-300' : 'text-sky-300'
                  }`}
                >
                  {req.status === 'uploaded' && <CheckCircle2 className="w-3 h-3" />}
                  {req.status === 'uploaded'
                    ? 'Ready'
                    : req.status === 'ai_ready'
                    ? 'AI Assisting'
                    : 'Notified'}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {aiSupportBooks.slice(0, 4).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onNavigateToModule('MOD-13')}
              className={`p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 ${tokens.cardGlow} text-left cursor-pointer flex items-center justify-between gap-2 transition-all`}
            >
              <div className="min-w-0">
                <div className="text-[11px] text-cyan-300 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {b.aiCurated ? 'Recommended' : b.subject} · {b.classRange}
                  </span>
                </div>
                <div className="font-bold text-white truncate mt-0.5">{b.title}</div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </M2DashboardWidgets>
    </M2RoleDashboardEngine>
  );
};
