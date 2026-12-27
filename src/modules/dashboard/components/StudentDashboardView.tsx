/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Student Academic Portal Dashboard
 * Role: student
 * Upgraded to M2 Universal Role Dashboard Engine preserving all existing testids,
 * report card print modal, online payment modal, attendance KPI, timetable, and library helper.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useM2Core } from '../../../hooks/useM2Core';
import { getRoleSkinTheme } from '../../../core/theme-skins';
import {
  AssessmentScoreRecord,
  ExamScheduleSlot,
  LibraryBookRecord,
  LibraryMissingBookRequest,
  StudentFeeRecord,
} from '../../../core/types';
import {
  CheckCircle2,
  CreditCard,
  Printer,
  Receipt,
  Sparkles,
} from 'lucide-react';
import {
  OfficialDocumentModal,
  OfficialDocumentPayload,
} from '../../../components/common/OfficialDocumentModal';
import { OnlinePaymentModal } from '../../../components/common/OnlinePaymentModal';
import { useAppLanguage } from '../../../core/i18n';
import {
  DailyAttendanceEngine,
  StudentAttendanceSummary,
} from '../../../core/attendance-engine';
import {
  M2DashboardWidgets,
  M2NotificationItem,
  M2NotificationPanel,
  M2QuickActionItem,
  M2QuickActions,
  M2RoleDashboardEngine,
  M2RoleNavLink,
  M2StatItem,
  M2StatisticsGrid,
  M2WelcomeCard,
  getSkinVisualTokens,
} from '../universal';

interface StudentDashboardViewProps {
  onNavigateToModule: (moduleId: string) => void;
}

export const StudentDashboardView: React.FC<StudentDashboardViewProps> = ({ onNavigateToModule }) => {
  const {
    activeTenant,
    userSession,
    academicEngine,
    feeEngine,
    dataEngine,
    libraryEngine,
    connectivityDriver,
  } = useM2Core();
  const { t } = useAppLanguage();
  const roleSkin = getRoleSkinTheme(userSession?.role || 'student');
  const tokens = getSkinVisualTokens(roleSkin);

  const [dashboardData, setDashboardData] = useState<any>(null);
  const [feeRecord, setFeeRecord] = useState<StudentFeeRecord | null>(null);
  const [aiSupportBooks, setAiSupportBooks] = useState<LibraryBookRecord[]>([]);
  const [myMissingBookRequests, setMyMissingBookRequests] = useState<LibraryMissingBookRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [officialDoc, setOfficialDoc] = useState<OfficialDocumentPayload | null>(null);
  const [onlinePayRecord, setOnlinePayRecord] = useState<StudentFeeRecord | null>(null);
  const [attendanceSummary, setAttendanceSummary] = useState<StudentAttendanceSummary | null>(null);
  const attendanceEngine = DailyAttendanceEngine.getInstance();

  const currentSession =
    feeRecord?.academicSession || activeTenant.configuration?.currentAcademicYear || '2026/2027';

  const fetchStudentData = useCallback(async () => {
    setIsLoading(true);
    try {
      await Promise.all([
        academicEngine.syncPublishedBatchesFromServer(userSession, activeTenant.id),
        libraryEngine.syncCatalogAndRequestsFromServer(userSession, activeTenant.id),
        attendanceEngine.syncFromServer(activeTenant.id, userSession),
      ]);
      const support = libraryEngine.getDashboardAiSupportSummary(userSession, activeTenant.id);
      setAiSupportBooks(
        support.aiCuratedBooks.length > 0 ? support.aiCuratedBooks : support.recommendedForReaders
      );
      setMyMissingBookRequests(support.myRequests);

      const allStudents = await dataEngine.getStudents(activeTenant.id);
      const ownAdmission = (userSession?.admissionNumber || userSession?.username || '').toLowerCase();
      const currentStudent =
        allStudents.find(
          (s) =>
            (userSession?.studentId && s.id === userSession.studentId) ||
            (ownAdmission.length > 0 && s.admissionNumber.toLowerCase() === ownAdmission)
        ) || (userSession?.role !== 'student' ? allStudents[0] : undefined);

      if (currentStudent) {
        setAttendanceSummary(
          attendanceEngine.getStudentSummary(
            activeTenant.id,
            currentStudent.id,
            userSession,
            currentStudent.admissionNumber
          )
        );
        const board = await academicEngine.getStudentAcademicDashboard(
          activeTenant.id,
          currentStudent.id,
          userSession
        );
        if (board.success) {
          setDashboardData(board);
        }

        const feeRes = await feeEngine.getFeeRegister(activeTenant.id, '2026/2027', 'Term 1', userSession);
        if (feeRes.success && feeRes.records) {
          const myFee = feeRes.records.find((r) => r.studentId === currentStudent.id);
          if (myFee) {
            setFeeRecord(myFee);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load student dashboard', err);
    } finally {
      setIsLoading(false);
    }
  }, [activeTenant.id, userSession, dataEngine, academicEngine, feeEngine, libraryEngine, attendanceEngine]);

  useEffect(() => {
    void fetchStudentData();

    const unsub = connectivityDriver.subscribeMany(
      [
        'academic:marks_published',
        'academic:scores_updated',
        'student:updated',
        'payment:recorded',
        'library:book_requested',
        'library:book_uploaded',
      ],
      (envelope) => {
        if (envelope.tenantId === activeTenant.id || envelope.tenantId === 'system') {
          void fetchStudentData();
        }
      }
    );

    return () => unsub();
  }, [fetchStudentData, connectivityDriver, activeTenant.id]);

  const publishedResults: AssessmentScoreRecord[] = dashboardData?.publishedResults || [];
  const totalGpDisplay =
    dashboardData?.totalGp !== undefined ? Number(dashboardData.totalGp).toFixed(1) : '0.0';
  const gpaDisplay =
    dashboardData?.overallGpa !== undefined ? Number(dashboardData.overallGpa).toFixed(2) : '0.00';

  const stats: M2StatItem[] = [
    {
      id: 'attendance',
      label: t('attendance'),
      value:
        attendanceSummary && attendanceSummary.totalDays > 0
          ? `${attendanceSummary.attendanceRate}%`
          : isLoading
          ? '—'
          : '0%',
      detail:
        attendanceSummary && attendanceSummary.totalDays > 0
          ? `${attendanceSummary.presentDays + attendanceSummary.lateDays} / ${attendanceSummary.totalDays} days`
          : 'No roll calls recorded yet',
      icon: 'attendance',
      tone: 'emerald',
      testId: 'student-attendance-kpi',
    },
    {
      id: 'total-gp',
      label: 'Total GP (Points)',
      value: `${totalGpDisplay} GP`,
      detail: `${publishedResults.length} published subject(s)`,
      icon: 'award',
      tone: 'amber',
    },
    {
      id: 'gpa',
      label: 'Cumulative GPA',
      value: gpaDisplay,
      detail: 'Out of 5.00 scale',
      icon: 'trendingUp',
      tone: 'cyan',
    },
    {
      id: 'fee-status',
      label: 'Tuition Settlement',
      value: feeRecord
        ? feeRecord.paymentStatus === 'PAID'
          ? 'Paid'
          : feeRecord.paymentStatus === 'PARTIALLY_PAID'
          ? 'Partial'
          : 'Unpaid'
        : 'Pending',
      detail: feeRecord
        ? feeRecord.outstandingBalance > 0
          ? `$${feeRecord.outstandingBalance.toLocaleString()} balance due`
          : 'Account cleared'
        : 'Not billed yet',
      icon: 'receipt',
      tone:
        feeRecord?.paymentStatus === 'PAID'
          ? 'emerald'
          : feeRecord?.paymentStatus === 'PARTIALLY_PAID'
          ? 'amber'
          : feeRecord
          ? 'rose'
          : 'default',
    },
  ];

  const quickActions: M2QuickActionItem[] = [
    {
      id: 'my-attendance',
      label: 'My Attendance',
      description: 'View term attendance log',
      icon: 'attendance',
      variant: 'primary',
      onClick: () => onNavigateToModule('MOD-02'),
    },
    {
      id: 'my-results',
      label: 'My Results',
      description: 'CA & exam scores',
      icon: 'award',
      onClick: () => onNavigateToModule('MOD-03'),
    },
    {
      id: 'my-timetable',
      label: 'My Timetable',
      description: 'Upcoming class & exam slots',
      icon: 'calendar',
      onClick: () => onNavigateToModule('MOD-03'),
    },
    {
      id: 'my-courses',
      label: 'My Courses',
      description: 'Assigned subjects overview',
      icon: 'graduationCap',
      onClick: () => onNavigateToModule('MOD-03'),
    },
    {
      id: 'library',
      label: 'Library',
      description: 'Textbooks & AI reading guide',
      icon: 'book',
      onClick: () => onNavigateToModule('MOD-13'),
    },
    {
      id: 'profile',
      label: 'My Profile',
      description: 'Student ID & guardian info',
      icon: 'userCircle',
      onClick: () => onNavigateToModule('MOD-12'),
    },
  ];

  const announcements: M2NotificationItem[] = [
    ...myMissingBookRequests.slice(0, 3).map((req) => ({
      id: req.id,
      title: `Library Request: “${req.query}”`,
      detail:
        req.status === 'uploaded'
          ? 'Uploaded and ready to read.'
          : req.status === 'ai_ready'
          ? 'AI assisting School Admin.'
          : 'Admin notified.',
      severity: (req.status === 'uploaded' ? 'success' : 'info') as 'success' | 'info',
      actionLabel: 'Library',
      onAction: () => onNavigateToModule('MOD-13'),
    })),
    ...(feeRecord && feeRecord.outstandingBalance > 0
      ? [
          {
            id: 'tuition-reminder',
            title: `Tuition balance due: $${feeRecord.outstandingBalance.toLocaleString()}`,
            detail: `Pay securely online or download your official fee receipt.`,
            severity: 'warning' as const,
            actionLabel: t('payOnline'),
            onAction: () => setOnlinePayRecord(feeRecord),
          },
        ]
      : []),
    {
      id: 'term-announcement',
      title: `${activeTenant.name} · ${currentSession}`,
      detail:
        publishedResults.length > 0
          ? `${publishedResults.length} approved examination result(s) available for download.`
          : 'Published CA and Examination results will appear here once released by faculty.',
      severity: 'info',
    },
  ];

  const navLinks: M2RoleNavLink[] = [
    { id: 'home', label: 'Home', icon: 'home', active: true, onClick: () => onNavigateToModule('MOD-01') },
    { id: 'attendance', label: 'Attendance', icon: 'attendance', onClick: () => onNavigateToModule('MOD-02') },
    { id: 'academics', label: 'Results', icon: 'award', onClick: () => onNavigateToModule('MOD-03') },
    { id: 'library', label: 'Library', icon: 'book', onClick: () => onNavigateToModule('MOD-13') },
    { id: 'profile', label: 'Profile', icon: 'userCircle', onClick: () => onNavigateToModule('MOD-12') },
  ];

  return (
    <M2RoleDashboardEngine role="student" testId="student-dashboard-root" navigationLinks={navLinks}>
      <M2WelcomeCard
        roleLabel="Student Portal"
        greetingName={userSession?.fullName || dashboardData?.studentName || 'Student'}
        institutionName={activeTenant.name}
        identifierText={userSession?.admissionNumber || dashboardData?.admissionNumber || '—'}
        avatarUrl={userSession?.avatarUrl}
        icon="graduationCap"
        roleSkin={roleSkin}
        meta={[
          { label: 'Class', value: `${dashboardData?.classLevel || '—'} (${dashboardData?.stream || 'A'})` },
          { label: 'Session', value: currentSession },
        ]}
        primaryActions={
          <>
            <button
              type="button"
              onClick={() => onNavigateToModule('MOD-12')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${tokens.secondaryButton}`}
            >
              {userSession?.profileUpdatedAt ? t('profile') : t('createProfile')}
            </button>
            {feeRecord && (
              <>
                <button
                  type="button"
                  onClick={() => setOfficialDoc({ kind: 'fee_receipt', feeRecord })}
                  data-testid="student-open-fee-receipt-btn"
                  className="px-3 py-2 rounded-xl bg-emerald-950/80 hover:bg-emerald-900/85 border border-emerald-400/50 text-emerald-100 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Receipt className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>{t('feeReceipt')}</span>
                </button>
                {feeRecord.outstandingBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlinePayRecord(feeRecord)}
                    data-testid="student-pay-online-btn"
                    className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${tokens.primaryButton}`}
                  >
                    <CreditCard className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('payOnline')}</span>
                  </button>
                )}
              </>
            )}
          </>
        }
      />

      <M2StatisticsGrid items={stats} roleSkin={roleSkin} />

      <M2QuickActions
        title="Student Quick Actions"
        actions={quickActions}
        roleSkin={roleSkin}
        columnsClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
      />

      <M2DashboardWidgets
        title="Examination Results & CA Scores"
        subtitle={`Total GP: ${totalGpDisplay} · Cumulative GPA: ${gpaDisplay}`}
        icon="award"
        roleSkin={roleSkin}
        headerAction={
          publishedResults.length > 0 ? (
            <button
              type="button"
              data-testid="student-print-report-card-btn"
              onClick={() =>
                setOfficialDoc({
                  kind: 'report_card',
                  studentName: userSession?.fullName || dashboardData?.studentName || 'Student',
                  admissionNumber:
                    userSession?.admissionNumber || dashboardData?.admissionNumber || '—',
                  classLevel: dashboardData?.classLevel || '—',
                  stream: dashboardData?.stream || 'A',
                  academicSession: currentSession,
                  academicTerm: feeRecord?.academicTerm || 'Term 1',
                  results: publishedResults,
                  totalGp: Number(dashboardData.totalGp || 0),
                  overallGpa: Number(dashboardData.overallGpa || 0),
                  attendanceSummary: attendanceSummary
                    ? {
                        presentDays: attendanceSummary.presentDays + attendanceSummary.lateDays,
                        totalDays: attendanceSummary.totalDays,
                        attendanceRate: attendanceSummary.attendanceRate,
                      }
                    : undefined,
                })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${tokens.primaryButton}`}
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>{t('reportCard')}</span>
            </button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className={`border-b ${tokens.divider} text-slate-400 font-medium`}>
              <tr>
                <th className="py-2.5 pr-3">Subject</th>
                <th className="py-2.5 px-2.5 text-center">CA 1</th>
                <th className="py-2.5 px-2.5 text-center">CA 2</th>
                <th className="py-2.5 px-2.5 text-center">Exam</th>
                <th className="py-2.5 px-2.5 text-center">Total</th>
                <th className="py-2.5 px-2.5 text-center">Grade</th>
                <th className="py-2.5 px-2.5 text-center">GP</th>
                <th className="py-2.5 px-2.5">Remarks</th>
                <th className="py-2.5 pl-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {publishedResults.length > 0 ? (
                <>
                  {publishedResults.map((pr: AssessmentScoreRecord) => {
                    const gp =
                      pr.gradePoint !== undefined
                        ? pr.gradePoint
                        : pr.grade === 'A'
                        ? 5.0
                        : pr.grade === 'B'
                        ? 4.0
                        : pr.grade === 'C'
                        ? 3.0
                        : pr.grade === 'D'
                        ? 2.0
                        : 0.0;
                    return (
                      <tr key={pr.id} className="hover:bg-slate-900/40">
                        <td className="py-3 pr-3 font-medium text-white">
                          <span className={`font-mono font-bold mr-1.5 ${tokens.accentText}`}>
                            {pr.subjectCode}
                          </span>
                          {pr.subjectName}
                        </td>
                        <td className="py-3 px-2.5 text-center font-mono">{pr.ca1Score}</td>
                        <td className="py-3 px-2.5 text-center font-mono">{pr.ca2Score}</td>
                        <td className="py-3 px-2.5 text-center font-mono text-amber-300 font-bold">
                          {pr.examScore}
                        </td>
                        <td className="py-3 px-2.5 text-center font-mono font-bold text-white">
                          {pr.totalScore}
                        </td>
                        <td className="py-3 px-2.5 text-center font-mono font-bold text-cyan-300">
                          {pr.grade}
                        </td>
                        <td className="py-3 px-2.5 text-center font-mono font-bold text-amber-300">
                          {gp.toFixed(1)}
                        </td>
                        <td className="py-3 px-2.5 text-slate-300">{pr.gradeRemark}</td>
                        <td className="py-3 pl-2.5 text-right">
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3 h-3" />
                            Approved
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-950/80 font-bold border-t border-slate-700/80">
                    <td className="py-3 pr-3 text-white">
                      Cumulative Summary ({publishedResults.length} Subjects)
                    </td>
                    <td colSpan={3} className="py-3 px-2.5 text-center font-mono text-slate-400">
                      Avg:{' '}
                      {dashboardData.averageScore ||
                        Math.round(
                          publishedResults.reduce((a, b) => a + b.totalScore, 0) /
                            publishedResults.length
                        )}
                      %
                    </td>
                    <td className="py-3 px-2.5 text-center font-mono text-white">
                      {publishedResults.reduce((a, b) => a + b.totalScore, 0)}
                    </td>
                    <td className="py-3 px-2.5 text-center font-mono text-cyan-300">
                      {dashboardData.overallGpa >= 4.5
                        ? 'A'
                        : dashboardData.overallGpa >= 3.5
                        ? 'B'
                        : 'Credit'}
                    </td>
                    <td className="py-3 px-2.5 text-center font-mono text-amber-300">
                      {totalGpDisplay}
                    </td>
                    <td colSpan={2} className="py-3 pl-2.5 text-right font-mono text-cyan-300">
                      GPA {gpaDisplay} / 5.00
                    </td>
                  </tr>
                </>
              ) : (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No examination results published yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </M2DashboardWidgets>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        <M2DashboardWidgets
          title="Upcoming Classes & Exam Timetable"
          icon="clock"
          roleSkin={roleSkin}
        >
          {dashboardData?.timetable && dashboardData.timetable.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {dashboardData.timetable.map((slot: ExamScheduleSlot) => (
                <div
                  key={slot.id}
                  className="p-3 bg-slate-950/60 border border-slate-800/80 rounded-xl space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-bold font-mono ${tokens.accentText}`}>
                      {slot.subjectCode}
                    </span>
                    <span className="text-amber-300 font-mono text-[11px]">
                      {slot.startTime} - {slot.endTime}
                    </span>
                  </div>
                  <div className="font-medium text-white truncate">{slot.subjectName}</div>
                  <div className="text-[11px] text-slate-400 flex justify-between">
                    <span>{slot.venue}</span>
                    <span>{slot.date}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-4 text-center">
              No upcoming timetable slots published yet.
            </p>
          )}
        </M2DashboardWidgets>

        <M2NotificationPanel
          title="School Announcements & Alerts"
          items={announcements}
          roleSkin={roleSkin}
        />
      </div>

      <M2DashboardWidgets
        title="M2 Alpha AI Library"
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
                    {b.aiCurated ? 'Curated' : b.subject} · {b.classRange}
                  </span>
                </div>
                <div className="font-bold text-white truncate mt-0.5">{b.title}</div>
              </div>
            </button>
          ))}
        </div>
      </M2DashboardWidgets>

      <OfficialDocumentModal
        document={officialDoc}
        school={activeTenant}
        onClose={() => setOfficialDoc(null)}
      />

      <OnlinePaymentModal
        feeRecord={onlinePayRecord}
        schoolName={activeTenant.name}
        defaultEmail={userSession?.email}
        defaultPhone={userSession?.phone}
        onClose={() => setOnlinePayRecord(null)}
        onPaymentVerified={(updatedRecord) => {
          setFeeRecord(updatedRecord);
          setOfficialDoc({ kind: 'fee_receipt', feeRecord: updatedRecord });
          void fetchStudentData();
        }}
      />
    </M2RoleDashboardEngine>
  );
};
