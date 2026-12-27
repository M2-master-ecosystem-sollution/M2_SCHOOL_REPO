/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * MOD-03: Academic & Curriculum Management Engine
 * Operation: CMD-009
 * Curriculum, Subject Registry, Teacher Assignments, Examinations & Grading Engine
 */

import React, { useEffect, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import {
  useBackLayer,
  useIsModuleActive,
  useNestedTabBack,
  useScreenBackGuard,
} from '../../hooks/useGlobalBackHandler';
import { AcademicEngine } from '../../core/academic-engine';
import { ClassCurriculumManager } from './components/ClassCurriculumManager';
import { DailyAttendancePanel } from './components/DailyAttendancePanel';
import { CbtExamsModule } from '../cbt/CbtExamsModule';
import { TimetableModule } from '../timetable/TimetableModule';
import {
  AssessmentFocusMode,
  generateBroadsheetCsvText,
  generateBroadsheetXlsxBuffer,
  parseBroadsheetSpreadsheet,
  ParsedBroadsheetUploadRow,
  ParsedSpreadsheetResult,
} from '../../core/excel-broadsheet';
import {
  AcademicSubject,
  AssessmentScoreRecord,
  ExaminationRecord,
  ExamScheduleSlot,
  SchoolSectionCategory,
  SubjectCategory,
  TeacherSubjectAssignment,
  AcademicTerm,
  AcademicYearSession,
} from '../../core/types';
import {
  BookOpen,
  Calendar,
  Award,
  CheckCircle2,
  AlertCircle,
  Plus,
  ShieldCheck,
  UserCheck,
  Search,
  Filter,
  GraduationCap,
  Clock,
  Layers,
  ChevronRight,
  Save,
  Send,
  Upload,
  Download,
  Edit3,
  X,
  CalendarCheck,
  MonitorCheck,
  CalendarClock,
} from 'lucide-react';

type AcademicTab =
  | 'curriculum'
  | 'allocations'
  | 'examinations'
  | 'grading'
  | 'attendance'
  | 'cbt'
  | 'timetable'
  | 'student_portal'
  | 'term_calendar';

const ACADEMIC_TAB_LABELS: Record<AcademicTab, string> = {
  curriculum: 'Curriculum & Classes',
  allocations: 'Teacher Allocations',
  examinations: 'Examinations',
  grading: 'CA & Exam Upload',
  attendance: 'Daily Attendance',
  cbt: 'CBT Exams',
  timetable: 'Timetable',
  student_portal: 'Student Portal',
  term_calendar: 'Academic Calendar',
};

export const CurrentTermModule: React.FC = () => {
  const {
    activeTenant,
    userSession,
    academicEngine,
    dataEngine,
    studentEngine,
    connectivityDriver,
    modules,
    permissionEngine,
  } = useM2Core();
  const canViewCbtTab =
    modules.some((m) => m.id === 'MOD-19' && m.status === 'installed') &&
    permissionEngine.canAccessModule('MOD-19', userSession, activeTenant.id);
  const canViewTimetableTab =
    modules.some((m) => m.id === 'MOD-20' && m.status === 'installed') &&
    permissionEngine.canAccessModule('MOD-20', userSession, activeTenant.id);
  const isModuleActive = useIsModuleActive();

  const [activeTab, setActiveTab] = useState<AcademicTab>(() =>
    userSession?.role === 'student'
      ? 'student_portal'
      : userSession?.role === 'teacher' || userSession?.role === 'head_teacher'
      ? 'grading'
      : 'curriculum'
  );

  // Core Data States
  const [subjects, setSubjects] = useState<AcademicSubject[]>([]);
  const [assignments, setAssignments] = useState<TeacherSubjectAssignment[]>([]);
  const [examinations, setExaminations] = useState<ExaminationRecord[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [examSlots, setExamSlots] = useState<ExamScheduleSlot[]>([]);
  const [scores, setScores] = useState<AssessmentScoreRecord[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [yearSessions, setYearSessions] = useState<AcademicYearSession[]>([]);
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [teachersList, setTeachersList] = useState<any[]>([]);

  // Filtering states
  const [subjectSectionFilter, setSubjectSectionFilter] = useState<string>('all');
  const [subjectCategoryFilter, setSubjectCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Student portal state
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [studentDashboard, setStudentDashboard] = useState<any>(null);

  // Modal / Action States
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [showAssignTeacherModal, setShowAssignTeacherModal] = useState(false);
  const [showCreateExamModal, setShowCreateExamModal] = useState(false);
  const [showScheduleSlotModal, setShowScheduleSlotModal] = useState(false);
  const [showScoreEntryModal, setShowScoreEntryModal] = useState(false);
  const [showAddYearSessionModal, setShowAddYearSessionModal] = useState(false);
  const [activeScoreTarget, setActiveScoreTarget] = useState<AssessmentScoreRecord | null>(null);

  const [newYearSession, setNewYearSession] = useState({
    yearLabel: '2027/2028',
    startDate: '2027-09-06',
    endDate: '2028-07-17',
    isCurrent: true,
  });
  const [isCreatingYearSession, setIsCreatingYearSession] = useState(false);

  // Form states
  const [newSubject, setNewSubject] = useState({
    code: '',
    name: '',
    sectionCategory: 'Secondary' as SchoolSectionCategory,
    category: 'Core' as SubjectCategory,
    applicableGrades: 'SS1, SS2, SS3',
    creditUnits: 3,
  });

  const [newAssignment, setNewAssignment] = useState({
    teacherId: '',
    subjectId: '',
    classLevel: 'SS1',
    stream: 'A',
    academicSession: '2026/2027',
    academicTerm: 'Term 1',
  });

  const [newExam, setNewExam] = useState({
    title: '',
    examType: 'Final_Term_Exam' as const,
    academicSession: '2026/2027',
    academicTerm: 'Term 1',
    startDate: '2026-11-20',
    endDate: '2026-12-04',
  });

  const [newSlot, setNewSlot] = useState({
    subjectId: '',
    classLevel: 'SS1',
    date: '2026-11-24',
    startTime: '09:00',
    endTime: '11:00',
    venue: 'Main Examination Hall A',
    invigilatorName: '',
  });

  const [scoreForm, setScoreForm] = useState({
    studentId: '',
    subjectId: '',
    ca1Score: 18,
    ca2Score: 17,
    examScore: 50,
    reason: '',
  });

  // Broadsheet Studio States for Teacher (and read-only view for Admin/Student)
  const [broadsheetSectionFilter, setBroadsheetSectionFilter] = useState<SchoolSectionCategory | ''>('Secondary');
  const [broadsheetClassArm, setBroadsheetClassArm] = useState<string>('Class A');
  const [broadsheetClassFilter, setBroadsheetClassFilter] = useState<string>('all');
  const [broadsheetSubjectId, setBroadsheetSubjectId] = useState<string>('');
  const [assessmentFocus, setAssessmentFocus] = useState<AssessmentFocusMode>('all');
  const [broadsheetScores, setBroadsheetScores] = useState<
    Record<string, { ca1: number; ca2: number; exam: number }>
  >({});
  const [broadsheetNames, setBroadsheetNames] = useState<Record<string, string>>({});
  const [isSavingBroadsheet, setIsSavingBroadsheet] = useState(false);

  // Batch Upload (Student Names & Excel/CSV CA + Exam Marks) Modal State
  const [showBatchUploadModal, setShowBatchUploadModal] = useState(false);
  const [batchCsvText, setBatchCsvText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [uploadedBinaryBuffer, setUploadedBinaryBuffer] = useState<Uint8Array | null>(null);
  const [selectedExcelSheet, setSelectedExcelSheet] = useState<string>('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isApplyingUpload, setIsApplyingUpload] = useState(false);

  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useNestedTabBack<AcademicTab>({
    moduleId: 'MOD-03',
    activeTab,
    setActiveTab,
    getTabLabel: (tab) => ACADEMIC_TAB_LABELS[tab] || 'Academic Term',
  });

  useBackLayer({
    id: 'mod03-add-subject-modal',
    priority: 'modal',
    isOpen: showAddSubjectModal,
    onClose: () => setShowAddSubjectModal(false),
    label: 'Add Subject',
    isDirty: () => Boolean(newSubject.code.trim() || newSubject.name.trim()),
  });

  useBackLayer({
    id: 'mod03-assign-teacher-modal',
    priority: 'modal',
    isOpen: showAssignTeacherModal,
    onClose: () => setShowAssignTeacherModal(false),
    label: 'Assign Teacher',
    isDirty: () => Boolean(newAssignment.teacherId || newAssignment.subjectId),
  });

  useBackLayer({
    id: 'mod03-create-exam-modal',
    priority: 'modal',
    isOpen: showCreateExamModal,
    onClose: () => setShowCreateExamModal(false),
    label: 'Create Exam',
    isDirty: () => Boolean(newExam.title.trim()),
  });

  useBackLayer({
    id: 'mod03-schedule-slot-modal',
    priority: 'modal',
    isOpen: showScheduleSlotModal,
    onClose: () => setShowScheduleSlotModal(false),
    label: 'Schedule Exam Slot',
    isDirty: () => Boolean(newSlot.subjectId || newSlot.invigilatorName.trim()),
  });

  useBackLayer({
    id: 'mod03-score-entry-modal',
    priority: 'modal',
    isOpen: showScoreEntryModal,
    onClose: () => setShowScoreEntryModal(false),
    label: 'Score Entry',
    isDirty: () => Boolean(scoreForm.reason.trim()),
  });

  useBackLayer({
    id: 'mod03-add-year-session-modal',
    priority: 'modal',
    isOpen: showAddYearSessionModal,
    onClose: () => setShowAddYearSessionModal(false),
    label: 'Add Academic Session',
    isTransactionPending: () => isCreatingYearSession,
  });

  useBackLayer({
    id: 'mod03-batch-upload-modal',
    priority: 'modal',
    isOpen: showBatchUploadModal,
    onClose: () => setShowBatchUploadModal(false),
    label: 'Upload CA & Exam',
    isDirty: () =>
      Boolean(batchCsvText.trim() || uploadedBinaryBuffer) && !isApplyingUpload,
    isTransactionPending: () => isApplyingUpload,
  });

  useScreenBackGuard({
    moduleId: 'MOD-03',
    isTransactionPending: () =>
      isSavingBroadsheet || isApplyingUpload || isCreatingYearSession,
    pendingTransactionMessage:
      'Academic scores or session changes are currently saving. Wait until confirmation finishes.',
  });

  // RBAC checks (Strictly ONLY Teacher can enter, edit, or upload CA and Exam marks)
  const isAdmin = userSession?.role === 'school_admin' || userSession?.role === 'super_admin';
  const isTeacher = userSession?.role === 'teacher';
  const canEditBroadsheet = userSession?.role === 'teacher';
  const isStudent = userSession?.role === 'student';

  const showToast = (type: 'success' | 'error', message: string) => {
    setActionFeedback({ type, message });
    setTimeout(() => setActionFeedback(null), 5000);
  };

  // Initial Load
  const loadAcademicData = async () => {
    try {
      await academicEngine.syncClassCurriculumFromServer(activeTenant.id);
      const [subjList, assignList, examList, termList, sessionList, studs, tchrs] = await Promise.all([
        academicEngine.getSubjects(activeTenant.id),
        academicEngine.getTeacherAssignments(activeTenant.id),
        academicEngine.getExaminations(activeTenant.id),
        dataEngine.getTerms(activeTenant.id),
        dataEngine.getAcademicYearSessions(activeTenant.id),
        dataEngine.getStudents(activeTenant.id),
        dataEngine.getTeachers(activeTenant.id),
      ]);

      setSubjects(subjList);
      setAssignments(assignList);
      setExaminations(examList);
      setTerms(termList);
      setYearSessions(sessionList);
      setStudentsList(studs);
      setTeachersList(tchrs);

      if (examList.length > 0 && !selectedExamId) {
        setSelectedExamId(examList[0].id);
      }

      // Default student selection
      if (studs.length > 0 && !selectedStudentId) {
        const defaultStudent = isStudent && userSession?.studentId
          ? studs.find((s) => s.id === userSession.studentId) || studs[0]
          : studs[0];
        setSelectedStudentId(defaultStudent.id);
      }
    } catch (err) {
      console.error('Failed to load academic data', err);
    }
  };

  useEffect(() => {
    if (!isModuleActive) return;
    const intent = connectivityDriver.consumeUiIntent('MOD-03');
    if (intent === 'open_excel_upload' && userSession?.role === 'teacher') {
      setActiveTab('grading');
      setShowBatchUploadModal(true);
    } else if (intent === 'open_add_year_session' && userSession?.role === 'school_admin') {
      setActiveTab('term_calendar');
      setShowAddYearSessionModal(true);
    } else if (intent === 'open_class_curriculum' && userSession?.role === 'school_admin') {
      setActiveTab('curriculum');
    }
  }, [isModuleActive, connectivityDriver, userSession?.role]);

  useEffect(() => {
    loadAcademicData();

    const unsubDriver = connectivityDriver.subscribeMany(
      [
        'student:updated',
        'student:created',
        'academic:marks_published',
        'academic:scores_updated',
        'academic:year_session_added',
        'academic:classes_updated',
        'academic:curriculum_updated',
        'academic:subject_registered',
      ],
      (envelope) => {
        if (envelope.tenantId !== activeTenant.id && envelope.tenantId !== 'system') return;
        academicEngine.getSubjects(activeTenant.id).then(setSubjects).catch(() => {});
        dataEngine.getStudents(activeTenant.id).then(setStudentsList).catch(() => {});
        dataEngine.getAcademicYearSessions(activeTenant.id).then(setYearSessions).catch(() => {});
        dataEngine.getTerms(activeTenant.id).then(setTerms).catch(() => {});
        if (selectedExamId) {
          academicEngine.getAssessmentScores(activeTenant.id, selectedExamId).then(setScores).catch(() => {});
        }
        if (selectedStudentId) {
          academicEngine
            .getStudentAcademicDashboard(activeTenant.id, selectedStudentId, userSession)
            .then((board) => {
              if (board.success) setStudentDashboard(board);
            })
            .catch(() => {});
        }
      }
    );

    const unsubYearSessions = dataEngine.on('academic:year_session_added', () => {
      dataEngine.getAcademicYearSessions(activeTenant.id).then(setYearSessions).catch(() => {});
      dataEngine.getTerms(activeTenant.id).then(setTerms).catch(() => {});
    });

    return () => {
      unsubDriver();
      unsubYearSessions();
    };
  }, [activeTenant.id, selectedExamId, selectedStudentId]);

  // Load Exam Slots & Scores when selected exam changes
  useEffect(() => {
    if (!selectedExamId) return;
    const fetchExamDetails = async () => {
      const slots = await academicEngine.getExamTimetable(activeTenant.id, selectedExamId);
      const scrs = await academicEngine.getAssessmentScores(activeTenant.id, selectedExamId);
      setExamSlots(slots);
      setScores(scrs);
    };
    fetchExamDetails();
  }, [selectedExamId, activeTenant.id]);

  // Load Student Academic Dashboard
  useEffect(() => {
    if (!selectedStudentId) return;
    const fetchStudentBoard = async () => {
      const board = await academicEngine.getStudentAcademicDashboard(
        activeTenant.id,
        selectedStudentId,
        userSession
      );
      if (board.success) {
        setStudentDashboard(board);
      }
    };
    fetchStudentBoard();
  }, [selectedStudentId, activeTenant.id, userSession]);

  // Set default broadsheet subject when subjects are loaded
  useEffect(() => {
    if (!broadsheetSubjectId && subjects.length > 0) {
      setBroadsheetSubjectId(subjects[0].id);
    }
  }, [subjects, broadsheetSubjectId]);

  // Synchronize broadsheet scores & names when exam, subject, scores, or students change
  useEffect(() => {
    if (studentsList.length === 0) return;
    const namesMap: Record<string, string> = {};
    for (const student of studentsList) {
      namesMap[student.id] = student.fullName;
    }
    setBroadsheetNames(namesMap);

    if (!broadsheetSubjectId || !selectedExamId) return;
    const initialMap: Record<string, { ca1: number; ca2: number; exam: number }> = {};
    for (const student of studentsList) {
      const existing = scores.find(
        (s) => s.studentId === student.id && s.subjectId === broadsheetSubjectId
      );
      if (existing) {
        initialMap[student.id] = {
          ca1: existing.ca1Score,
          ca2: existing.ca2Score,
          exam: existing.examScore,
        };
      } else {
        initialMap[student.id] = {
          ca1: 18,
          ca2: 17,
          exam: 50,
        };
      }
    }
    setBroadsheetScores(initialMap);
  }, [broadsheetSubjectId, selectedExamId, scores, studentsList]);

  // Handler for batch broadsheet save (student names + CA/Exam marks) / auto-publish
  const handleSaveBatchBroadsheet = async (autoPublish: boolean = false) => {
    if (!canEditBroadsheet) {
      showToast('error', 'Access Denied: Only authorized Teachers can edit or upload CA and Exam marks.');
      return;
    }
    if (!selectedExamId || !broadsheetSubjectId) {
      showToast('error', 'Please select both an Examination and a Subject.');
      return;
    }
    if (autoPublish && !broadsheetSectionFilter) {
      showToast('error', 'Please select School Section (Nursery, Primary, Secondary, or Higher) before publishing.');
      return;
    }
    const trimmedArm = broadsheetClassArm.trim();
    if (autoPublish && (!trimmedArm || trimmedArm.toLowerCase() === 'all' || trimmedArm.toLowerCase() === 'all classes')) {
      showToast('error', 'Please enter a Class Name / Arm (e.g. Class A, Class B) before publishing.');
      return;
    }
    setIsSavingBroadsheet(true);
    try {
      const targetStudents = studentsList.filter(
        (s) =>
          (broadsheetClassFilter === 'all' || s.gradeLevel === broadsheetClassFilter) &&
          (!broadsheetSectionFilter || !s.sectionCategory || s.sectionCategory === broadsheetSectionFilter)
      );

      if (targetStudents.length === 0) {
        showToast('error', 'No students match the selected Section and Class filter.');
        return;
      }

      // 1. Collect and apply any edited student names
      const nameUpdates: Array<{ studentId: string; fullName: string }> = [];
      for (const s of targetStudents) {
        const edited = (broadsheetNames[s.id] ?? s.fullName).replace(/\s+/g, ' ').trim();
        if (edited.length < 2) {
          showToast('error', `Student name for ${s.admissionNumber} must be at least 2 characters.`);
          return;
        }
        if (edited !== s.fullName) {
          nameUpdates.push({ studentId: s.id, fullName: edited });
        }
      }

      if (nameUpdates.length > 0) {
        const nameRes = await studentEngine.batchUpdateStudentNames(
          activeTenant.id,
          nameUpdates,
          userSession
        );
        if (!nameRes.success) {
          showToast('error', nameRes.error || 'Failed to save uploaded student names.');
          return;
        }
      }

      // 2. Save CA1, CA2, Exam marks
      const entries = targetStudents.map((s) => {
        const val = broadsheetScores[s.id] || { ca1: 18, ca2: 17, exam: 50 };
        return {
          studentId: s.id,
          subjectId: broadsheetSubjectId,
          ca1Score: Number(val.ca1) || 0,
          ca2Score: Number(val.ca2) || 0,
          examScore: Number(val.exam) || 0,
          sectionCategory: (broadsheetSectionFilter || s.sectionCategory || 'Secondary') as SchoolSectionCategory,
          classArm: trimmedArm || (s.stream ? `Class ${s.stream}` : s.gradeLevel),
        };
      });

      const res = autoPublish
        ? await academicEngine.uploadAndPublishTeacherBatch(
            activeTenant.id,
            selectedExamId,
            entries,
            userSession,
            {
              sourceType: 'manual_broadsheet',
              sectionCategory: broadsheetSectionFilter as SchoolSectionCategory,
              classLevel: broadsheetClassFilter === 'all' ? trimmedArm : `${broadsheetClassFilter} (${trimmedArm})`,
              classArm: trimmedArm,
              schoolName: activeTenant.name,
            }
          )
        : await academicEngine.recordBatchBroadsheet(
            activeTenant.id,
            selectedExamId,
            entries,
            userSession,
            false
          );

      if (res.success) {
        const nameNote = nameUpdates.length > 0 ? ` and ${nameUpdates.length} student name update${nameUpdates.length > 1 ? 's' : ''}` : '';
        showToast(
          'success',
          autoPublish
            ? `Published ${broadsheetSectionFilter} · ${trimmedArm} marks for ${res.count} students${nameNote} online to all roles including Super Admin!`
            : `Saved draft CA/Exam marks for ${res.count} students${nameNote}.`
        );
        const [updatedStudents, updatedScores, updatedExams] = await Promise.all([
          dataEngine.getStudents(activeTenant.id),
          academicEngine.getAssessmentScores(activeTenant.id, selectedExamId),
          academicEngine.getExaminations(activeTenant.id),
        ]);
        setStudentsList(updatedStudents);
        setScores(updatedScores);
        setExaminations(updatedExams);
      } else {
        showToast('error', res.error || 'Failed to save broadsheet results.');
      }
    } finally {
      setIsApplyingUpload(false);
      setIsSavingBroadsheet(false);
    }
  };

  const handleScoreChange = (studentId: string, field: 'ca1' | 'ca2' | 'exam', val: number) => {
    if (!canEditBroadsheet) return;
    setBroadsheetScores((prev) => {
      const curr = prev[studentId] || { ca1: 18, ca2: 17, exam: 50 };
      const maxVal = field === 'exam' ? 60 : 20;
      const clamped = Math.min(maxVal, Math.max(0, Number.isFinite(val) ? val : 0));
      return {
        ...prev,
        [studentId]: {
          ...curr,
          [field]: clamped,
        },
      };
    });
  };

  const handleNameChange = (studentId: string, newName: string) => {
    setBroadsheetNames((prev) => ({
      ...prev,
      [studentId]: newName,
    }));
  };

  // Excel (.xlsx/.xls) & CSV Template Helpers (Section, Class Arm, Admission No, Names, CA/Exam Marks, Grade)
  const getFilteredBroadsheetStudents = () =>
    studentsList.filter(
      (s) =>
        (broadsheetClassFilter === 'all' || s.gradeLevel === broadsheetClassFilter) &&
        (!broadsheetSectionFilter || !s.sectionCategory || s.sectionCategory === broadsheetSectionFilter)
    );

  const buildBroadsheetCsvSample = (): string => {
    return generateBroadsheetCsvText(
      getFilteredBroadsheetStudents(),
      broadsheetScores,
      broadsheetNames,
      {
        sectionCategory: broadsheetSectionFilter,
        classArm: broadsheetClassArm,
      }
    );
  };

  const handleDownloadExcelTemplate = () => {
    const subject = subjects.find((s) => s.id === broadsheetSubjectId);
    const exam = examinations.find((e) => e.id === selectedExamId);
    const bytes = generateBroadsheetXlsxBuffer(
      getFilteredBroadsheetStudents(),
      broadsheetScores,
      broadsheetNames,
      {
        subjectCode: subject?.code || 'BROADSHEET',
        schoolCode: activeTenant.code,
        examTitle: exam?.title,
        sectionCategory: broadsheetSectionFilter,
        classArm: broadsheetClassArm,
      }
    );
    const copyBytes = new Uint8Array(bytes.byteLength);
    copyBytes.set(bytes);
    const blob = new Blob([copyBytes.buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeTenant.code || 'M2'}-${subject?.code || 'CA_EXAM'}-template.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const processSelectedSpreadsheetFile = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    setUploadedFileName(file.name);
    setSelectedExcelSheet('');

    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
      const arrayBuffer = await file.arrayBuffer();
      setUploadedBinaryBuffer(new Uint8Array(arrayBuffer));
      setBatchCsvText('');
    } else {
      const text = await file.text();
      setUploadedBinaryBuffer(null);
      setBatchCsvText(text);
    }
  };

  const handleSpreadsheetFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSelectedSpreadsheetFile(file);
    e.target.value = '';
  };

  const handleDropSpreadsheetFile = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processSelectedSpreadsheetFile(file);
    }
  };

  const parseOptions = {
    defaultSection: broadsheetSectionFilter,
    defaultClassArm: broadsheetClassArm,
    requireSectionAndClass: true,
  };

  const parsedSpreadsheetResult: ParsedSpreadsheetResult = uploadedBinaryBuffer
    ? parseBroadsheetSpreadsheet(
        uploadedBinaryBuffer,
        uploadedFileName || 'upload.xlsx',
        studentsList,
        broadsheetScores,
        assessmentFocus,
        selectedExcelSheet || undefined,
        parseOptions
      )
    : batchCsvText.trim()
    ? parseBroadsheetSpreadsheet(
        batchCsvText,
        uploadedFileName || 'pasted.csv',
        studentsList,
        broadsheetScores,
        assessmentFocus,
        undefined,
        parseOptions
      )
    : {
        sheetNames: [],
        activeSheet: '',
        detectedColumns: {
          section: false,
          classArm: false,
          admissionNo: false,
          studentName: false,
          ca1: false,
          ca2: false,
          exam: false,
          grade: false,
        },
        rows: [],
        sourceType: 'csv',
      };

  const parsedUploadRows: ParsedBroadsheetUploadRow[] = parsedSpreadsheetResult.rows;
  const validUploadRows = parsedUploadRows.filter((r) => !r.error && r.matchedStudentId);

  const handleApplyBatchUpload = async (publishToDashboards: boolean = true) => {
    if (!canEditBroadsheet) {
      showToast('error', 'Access Denied: Only authorized Teachers can upload or publish CA and Exam marks.');
      return;
    }
    if (!selectedExamId || !broadsheetSubjectId) {
      showToast('error', 'Please select both an Examination and a Subject before uploading.');
      return;
    }
    const fallbackSection = (broadsheetSectionFilter || validUploadRows[0]?.sectionCategory || '') as SchoolSectionCategory | '';
    if (
      fallbackSection !== 'Nursery' &&
      fallbackSection !== 'Primary' &&
      fallbackSection !== 'Secondary' &&
      fallbackSection !== 'Higher'
    ) {
      showToast('error', 'School Section (Nursery, Primary, Secondary, or Higher) is mandatory.');
      return;
    }
    const fallbackArm = (broadsheetClassArm || validUploadRows[0]?.classArm || '').trim();
    if (!fallbackArm || fallbackArm.toLowerCase() === 'all' || fallbackArm.toLowerCase() === 'all classes') {
      showToast('error', 'Class name / arm (e.g. Class A, Class B) is mandatory.');
      return;
    }
    if (validUploadRows.length === 0) {
      showToast('error', 'No valid matched rows found in spreadsheet upload. Ensure Section, Class, Admission No, CA/Exam marks, and Grade are valid.');
      return;
    }

    setIsApplyingUpload(true);
    try {
      const nameUpdates = validUploadRows
        .filter((r) => r.matchedStudentId && r.newName !== r.currentName)
        .map((r) => ({
          studentId: r.matchedStudentId!,
          fullName: r.newName,
        }));

      if (nameUpdates.length > 0) {
        const nameRes = await studentEngine.batchUpdateStudentNames(
          activeTenant.id,
          nameUpdates,
          userSession
        );
        if (!nameRes.success) {
          showToast('error', nameRes.error || 'Failed to save uploaded student names.');
          return;
        }
      }

      const scoreEntries = validUploadRows.map((r) => ({
        studentId: r.matchedStudentId!,
        subjectId: broadsheetSubjectId,
        ca1Score: r.ca1,
        ca2Score: r.ca2,
        examScore: r.exam,
        sectionCategory: (r.sectionCategory || fallbackSection) as SchoolSectionCategory,
        classArm: (r.classArm || fallbackArm).trim(),
        grade: r.grade,
        reason: `CA & Exam upload (${r.sectionCategory || fallbackSection} · ${r.classArm || fallbackArm}${uploadedFileName ? `, ${uploadedFileName}` : ''}) by ${userSession?.fullName || 'Teacher'}`,
      }));

      const scoreRes = publishToDashboards
        ? await academicEngine.uploadAndPublishTeacherBatch(
            activeTenant.id,
            selectedExamId,
            scoreEntries,
            userSession,
            {
              sourceType: parsedSpreadsheetResult.sourceType,
              sourceFileName: uploadedFileName || 'teacher-upload.xlsx',
              sectionCategory: fallbackSection as SchoolSectionCategory,
              classLevel: broadsheetClassFilter === 'all' ? fallbackArm : `${broadsheetClassFilter} (${fallbackArm})`,
              classArm: fallbackArm,
              schoolName: activeTenant.name,
            }
          )
        : await academicEngine.recordBatchBroadsheet(
            activeTenant.id,
            selectedExamId,
            scoreEntries,
            userSession,
            false
          );

      if (!scoreRes.success) {
        showToast('error', scoreRes.error || 'Failed to save uploaded marks.');
        return;
      }

      const [updatedStudents, updatedScores] = await Promise.all([
        dataEngine.getStudents(activeTenant.id),
        academicEngine.getAssessmentScores(activeTenant.id, selectedExamId),
      ]);
      setStudentsList(updatedStudents);
      setScores(updatedScores);
      setShowBatchUploadModal(false);
      setBatchCsvText('');
      setUploadedBinaryBuffer(null);
      setUploadedFileName('');
      setSelectedExcelSheet('');
      showToast(
        'success',
        publishToDashboards
          ? `Uploaded & published ${fallbackSection} (${fallbackArm}) marks for ${scoreRes.count} students online to Teacher, School Admin, Student, and Super Admin dashboards!`
          : `Saved draft marks for ${scoreRes.count} students.`
      );
    } finally {
      setIsApplyingUpload(false);
    }
  };

  // Action Handlers
  const handleRegisterSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await academicEngine.registerSubject(
      activeTenant.id,
      {
        code: newSubject.code,
        name: newSubject.name,
        sectionCategory: newSubject.sectionCategory,
        category: newSubject.category,
        applicableGrades: newSubject.applicableGrades.split(',').map((s) => s.trim()),
        creditUnits: Number(newSubject.creditUnits),
      },
      userSession
    );

    if (res.success) {
      showToast('success', `Subject ${res.subject?.name} (${res.subject?.code}) successfully registered.`);
      setShowAddSubjectModal(false);
      setNewSubject({
        code: '',
        name: '',
        sectionCategory: 'Secondary',
        category: 'Core',
        applicableGrades: 'SS1, SS2, SS3',
        creditUnits: 3,
      });
      const updated = await academicEngine.getSubjects(activeTenant.id);
      setSubjects(updated);
    } else {
      showToast('error', res.error || 'Failed to register subject.');
    }
  };

  const handleAssignTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const teacher = teachersList.find((t) => t.id === newAssignment.teacherId);
    if (!teacher) {
      showToast('error', 'Select a valid teacher.');
      return;
    }

    const res = await academicEngine.assignTeacherToSubject(
      activeTenant.id,
      {
        teacherId: newAssignment.teacherId,
        teacherName: teacher.fullName,
        subjectId: newAssignment.subjectId,
        classLevel: newAssignment.classLevel,
        stream: newAssignment.stream,
        academicSession: newAssignment.academicSession,
        academicTerm: newAssignment.academicTerm,
      },
      userSession
    );

    if (res.success) {
      showToast('success', `Teacher ${teacher.fullName} assigned to subject.`);
      setShowAssignTeacherModal(false);
      const updated = await academicEngine.getTeacherAssignments(activeTenant.id);
      setAssignments(updated);
    } else {
      showToast('error', res.error || 'Failed to assign teacher.');
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await academicEngine.createExamination(
      activeTenant.id,
      newExam,
      userSession
    );

    if (res.success && res.exam) {
      showToast('success', `Examination '${res.exam.title}' scheduled successfully.`);
      setShowCreateExamModal(false);
      const updated = await academicEngine.getExaminations(activeTenant.id);
      setExaminations(updated);
      setSelectedExamId(res.exam.id);
    } else {
      showToast('error', res.error || 'Failed to create examination.');
    }
  };

  const handleScheduleSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExamId) return;

    const res = await academicEngine.scheduleExamSlot(
      activeTenant.id,
      {
        examId: selectedExamId,
        subjectId: newSlot.subjectId,
        classLevel: newSlot.classLevel,
        date: newSlot.date,
        startTime: newSlot.startTime,
        endTime: newSlot.endTime,
        venue: newSlot.venue,
        invigilatorName: newSlot.invigilatorName || 'Assigned Faculty',
      },
      userSession
    );

    if (res.success) {
      showToast('success', `Exam timetable slot allocated for ${res.slot?.subjectName}.`);
      setShowScheduleSlotModal(false);
      const updatedSlots = await academicEngine.getExamTimetable(activeTenant.id, selectedExamId);
      setExamSlots(updatedSlots);
    } else {
      showToast('error', res.error || 'Failed to schedule exam slot.');
    }
  };

  const handlePublishResults = async (examId: string) => {
    if (!window.confirm('Are you sure you want to approve and publish results for this examination? This releases official grades to students and locks routine score edits.')) {
      return;
    }

    const res = await academicEngine.publishExaminationResults(activeTenant.id, examId, userSession);
    if (res.success) {
      showToast('success', `Examination results officially published. Student portals updated.`);
      const updatedExams = await academicEngine.getExaminations(activeTenant.id);
      setExaminations(updatedExams);
      const updatedScores = await academicEngine.getAssessmentScores(activeTenant.id, examId);
      setScores(updatedScores);
    } else {
      showToast('error', res.error || 'Failed to publish results.');
    }
  };

  const handleSaveScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExamId) return;

    const res = await academicEngine.recordAssessmentScore(
      activeTenant.id,
      {
        examId: selectedExamId,
        studentId: scoreForm.studentId,
        subjectId: scoreForm.subjectId,
        ca1Score: Number(scoreForm.ca1Score),
        ca2Score: Number(scoreForm.ca2Score),
        examScore: Number(scoreForm.examScore),
        reason: scoreForm.reason,
      },
      userSession
    );

    if (res.success) {
      showToast('success', `Score saved: Total ${res.score?.totalScore} (${res.score?.grade} - ${res.score?.gradeRemark})`);
      setShowScoreEntryModal(false);
      setActiveScoreTarget(null);
      const updatedScores = await academicEngine.getAssessmentScores(activeTenant.id, selectedExamId);
      setScores(updatedScores);
    } else {
      showToast('error', res.error || 'Failed to record score.');
    }
  };

  const handleAddYearSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (userSession?.role !== 'school_admin') {
      showToast('error', 'Access Denied: Only the School Administrator can create new academic year sessions.');
      return;
    }

    setIsCreatingYearSession(true);
    try {
      const res = await dataEngine.addAcademicYearSession(
        activeTenant.id,
        {
          yearLabel: newYearSession.yearLabel.trim(),
          startDate: newYearSession.startDate,
          endDate: newYearSession.endDate,
          isCurrent: newYearSession.isCurrent,
        },
        userSession
      );

      if (!res.success) {
        showToast('error', res.error || 'Failed to add academic year session.');
        return;
      }

      const [updatedSessions, updatedTerms] = await Promise.all([
        dataEngine.getAcademicYearSessions(activeTenant.id),
        dataEngine.getTerms(activeTenant.id),
      ]);
      setYearSessions(updatedSessions);
      setTerms(updatedTerms);
      setShowAddYearSessionModal(false);
      showToast(
        'success',
        `Academic Year Session ${res.session?.yearLabel} created with First, Second, and Third Terms.`
      );

      connectivityDriver.dispatchSync({
        event: 'academic:year_session_added',
        sourceModule: 'MOD-03',
        targetModules: ['MOD-01', 'MOD-02', 'MOD-03'],
        tenantId: activeTenant.id,
        actorSession: userSession,
        payload: { yearLabel: res.session?.yearLabel },
      });
    } finally {
      setIsCreatingYearSession(false);
    }
  };

  const openScoreEdit = (score: AssessmentScoreRecord) => {
    setActiveScoreTarget(score);
    setScoreForm({
      studentId: score.studentId,
      subjectId: score.subjectId,
      ca1Score: score.ca1Score,
      ca2Score: score.ca2Score,
      examScore: score.examScore,
      reason: '',
    });
    setShowScoreEntryModal(true);
  };

  // Filtering subjects
  const filteredSubjects = subjects.filter((s) => {
    const matchesSection = subjectSectionFilter === 'all' || s.sectionCategory === subjectSectionFilter;
    const matchesCategory = subjectCategoryFilter === 'all' || s.category === subjectCategoryFilter;
    const matchesQuery = s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.code.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSection && matchesCategory && matchesQuery;
  });

  const selectedExam = examinations.find((e) => e.id === selectedExamId);

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-rose-500/20 pb-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Academic &amp; Curriculum</h1>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAddSubjectModal(true)}
                className="px-3 py-1.5 rounded-lg bg-rose-700/80 hover:bg-rose-600 text-white text-xs font-medium flex items-center gap-1.5 transition-colors border border-rose-500/40 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Subject
              </button>
              <button
                onClick={() => setShowAssignTeacherModal(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors border border-slate-700"
              >
                <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                Assign Teacher
              </button>
              <button
                onClick={() => setShowCreateExamModal(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors border border-slate-700"
              >
                <Award className="w-3.5 h-3.5 text-amber-400" />
                Schedule Exam
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Action Toast Feedback */}
      {actionFeedback && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center gap-2.5 transition-all ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/70 border-rose-500/40 text-rose-200'
          }`}
        >
          {actionFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{actionFeedback.message}</span>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-2 text-xs">
        {!isStudent && (
          <>
            <button
              onClick={() => setActiveTab('curriculum')}
              className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'curriculum'
                  ? 'bg-rose-700/90 text-white border border-rose-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/40'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-rose-300" />
              Curriculum ({subjects.length})
            </button>

            <button
              onClick={() => setActiveTab('allocations')}
              className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 ${
                activeTab === 'allocations'
                  ? 'bg-rose-700/90 text-white border border-rose-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/40'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 text-rose-300" />
              Allocations ({assignments.length})
            </button>
          </>
        )}

        <button
          onClick={() => setActiveTab('examinations')}
          className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 ${
            activeTab === 'examinations'
              ? 'bg-rose-700/90 text-white border border-rose-500/40'
              : 'text-slate-300 hover:text-white hover:bg-slate-900/40'
          }`}
        >
          <Award className="w-3.5 h-3.5 text-rose-300" />
          {isStudent ? 'Exam Timetable' : `Exams (${examinations.length})`}
        </button>

        {!isStudent && (
          <button
            onClick={() => setActiveTab('grading')}
            className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 ${
              activeTab === 'grading'
                ? 'bg-rose-700/90 text-white border border-rose-500/40'
                : 'text-slate-300 hover:text-white hover:bg-slate-900/40'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5 text-rose-300" />
            Broadsheet ({scores.length})
          </button>
        )}

        <button
          onClick={() => setActiveTab('student_portal')}
          className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 ${
            activeTab === 'student_portal'
              ? 'bg-rose-700/90 text-white border border-rose-500/40'
              : 'text-slate-300 hover:text-white hover:bg-slate-900/40'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-rose-300" />
          {isStudent ? 'My Results' : 'Student Portal'}
        </button>

        {!isStudent && (
          <button
            onClick={() => setActiveTab('attendance')}
            data-testid="mod03-tab-attendance"
            className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 ${
              activeTab === 'attendance'
                ? 'bg-emerald-700/90 text-white border border-emerald-400/40'
                : 'text-slate-300 hover:text-white hover:bg-slate-900/40'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5 text-emerald-300" />
            Attendance
          </button>
        )}

        {!isStudent && (
          <button
            onClick={() => setActiveTab('term_calendar')}
            className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 border ${
              activeTab === 'term_calendar'
                ? 'bg-rose-700/90 text-white border-rose-500/40'
                : 'text-slate-300 border-slate-800 hover:text-white hover:bg-slate-900/40'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-rose-300" />
            Sessions ({terms.length})
          </button>
        )}

        {canViewCbtTab && (
          <button
            type="button"
            onClick={() => setActiveTab('cbt')}
            data-testid="academic-tab-cbt"
            className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 border cursor-pointer ${
              activeTab === 'cbt'
                ? 'bg-sky-700/90 text-white border-sky-400/50'
                : 'text-slate-300 border-slate-800 hover:text-white hover:bg-slate-900/40'
            }`}
          >
            <MonitorCheck className="w-3.5 h-3.5 text-sky-300" />
            CBT Exams
          </button>
        )}

        {canViewTimetableTab && (
          <button
            type="button"
            onClick={() => setActiveTab('timetable')}
            data-testid="academic-tab-timetable"
            className={`px-3.5 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 shrink-0 border cursor-pointer ${
              activeTab === 'timetable'
                ? 'bg-indigo-700/90 text-white border-indigo-400/50'
                : 'text-slate-300 border-slate-800 hover:text-white hover:bg-slate-900/40'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5 text-indigo-300" />
            Timetable
          </button>
        )}
      </div>

      {/* TAB 1: CURRICULUM & SUBJECTS */}
      {activeTab === 'curriculum' && (
        <div className="space-y-5">
          {userSession?.role === 'school_admin' && (
            <ClassCurriculumManager
              subjects={subjects}
              onCurriculumUpdated={(updated) => setSubjects(updated)}
            />
          )}

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 bg-slate-950/60 border border-slate-800 rounded-lg text-xs">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search subject by code or name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-700 rounded-md text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-slate-400">Section:</span>
              <select
                value={subjectSectionFilter}
                onChange={(e) => setSubjectSectionFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-md text-slate-200 px-2 py-1.5 focus:outline-none focus:border-rose-500"
              >
                <option value="all">All Sections</option>
                <option value="Nursery">Nursery Section</option>
                <option value="Primary">Primary Section</option>
                <option value="Secondary">Secondary Section</option>
                <option value="Higher">Higher School Section</option>
              </select>

              <span className="text-slate-400 ml-2">Category:</span>
              <select
                value={subjectCategoryFilter}
                onChange={(e) => setSubjectCategoryFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-md text-slate-200 px-2 py-1.5 focus:outline-none focus:border-rose-500"
              >
                <option value="all">All Categories</option>
                <option value="Core">Core</option>
                <option value="Elective">Elective</option>
                <option value="Science">Science</option>
                <option value="Arts">Arts</option>
                <option value="Commercial">Commercial</option>
                <option value="Vocational">Vocational</option>
              </select>
            </div>
          </div>

          {/* Subjects Table */}
          <div className="m2-glass-card rounded-xl border border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-medium">
                  <tr>
                    <th className="py-3 px-4">Subject Code</th>
                    <th className="py-3 px-4">Subject Title</th>
                    <th className="py-3 px-4">School Section</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Applicable Grades</th>
                    <th className="py-3 px-4 text-center">Credit Units</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredSubjects.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-900/40 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-rose-300">{s.code}</td>
                      <td className="py-3 px-4 font-medium text-white">{s.name}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 text-[11px]">
                          {s.sectionCategory}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                            s.category === 'Core'
                              ? 'bg-rose-950/60 text-rose-300 border-rose-500/30'
                              : s.category === 'Science'
                              ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/30'
                              : s.category === 'Arts'
                              ? 'bg-purple-950/60 text-purple-300 border-purple-500/30'
                              : s.category === 'Commercial'
                              ? 'bg-amber-950/60 text-amber-300 border-amber-500/30'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {s.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-300">{s.applicableGrades.join(', ')}</td>
                      <td className="py-3 px-4 text-center font-mono text-slate-200">{s.creditUnits || 3}</td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3 h-3" />
                          Active
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredSubjects.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No subjects found matching current filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEACHER ALLOCATIONS */}
      {activeTab === 'allocations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3 bg-slate-950/60 border border-slate-800 rounded-lg text-xs">
            <span className="text-slate-300">
              Assigned Teachers to Subjects, Classes & Streams in <strong className="text-white">{activeTenant.name}</strong>
            </span>
            {isAdmin && (
              <button
                onClick={() => setShowAssignTeacherModal(true)}
                className="px-3 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white flex items-center gap-1 font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Assign Subject
              </button>
            )}
          </div>

          <div className="m2-glass-card rounded-xl border border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-medium">
                  <tr>
                    <th className="py-3 px-4">Faculty Member</th>
                    <th className="py-3 px-4">Subject Code & Title</th>
                    <th className="py-3 px-4">Class Level & Stream</th>
                    <th className="py-3 px-4">Academic Session</th>
                    <th className="py-3 px-4">Academic Term</th>
                    <th className="py-3 px-4">Assigned By</th>
                    <th className="py-3 px-4 text-right">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {assignments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-900/40 transition-colors">
                      <td className="py-3 px-4 font-medium text-white flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-rose-950 border border-rose-500/40 text-rose-300 flex items-center justify-center font-bold text-[10px]">
                          {a.teacherName.charAt(0)}
                        </div>
                        {a.teacherName}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono text-rose-300 font-bold mr-1.5">{a.subjectCode}</span>
                        <span className="text-slate-200">{a.subjectName}</span>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200">
                          {a.classLevel} - Stream {a.stream}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-300">{a.academicSession}</td>
                      <td className="py-3 px-4 text-slate-300">{a.academicTerm}</td>
                      <td className="py-3 px-4 text-slate-400">{a.assignedBy || 'School Admin'}</td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                          Authorized
                        </span>
                      </td>
                    </tr>
                  ))}
                  {assignments.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No teacher-subject allocations found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: EXAMINATIONS & TIMETABLE */}
      {activeTab === 'examinations' && (
        <div className="space-y-6">
          {/* Exam Selector and Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-slate-950/70 border border-slate-800 rounded-xl text-xs">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <span className="text-slate-400 font-medium">Active Examination:</span>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-lg text-white font-medium px-3 py-1.5 focus:outline-none focus:border-rose-500"
              >
                {examinations.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} ({ex.academicTerm} {ex.academicSession}) {ex.isPublished ? '✓ Published' : '• Scheduled'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {isAdmin && selectedExam && (
                <>
                  <button
                    onClick={() => setShowScheduleSlotModal(true)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5 text-rose-400" />
                    Add Slot
                  </button>

                  {!selectedExam.isPublished ? (
                    <button
                      onClick={() => handlePublishResults(selectedExam.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-medium flex items-center gap-1.5 shadow-sm"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Publish Results
                    </button>
                  ) : (
                    <span className="px-3 py-1.5 rounded-lg bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Results Published & Locked
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Timetable Slot Matrix */}
          <div className="m2-glass-card rounded-xl border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-rose-400" />
                Examination Timetable & Venue Schedule
              </h3>
              <span className="text-xs text-slate-400">Total Paper Slots: {examSlots.length}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-medium">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Time Window</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Class Level</th>
                    <th className="py-2.5 px-3">Examination Venue</th>
                    <th className="py-2.5 px-3">Lead Invigilator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {examSlots.map((slot) => (
                    <tr key={slot.id} className="hover:bg-slate-900/40">
                      <td className="py-3 px-3 font-mono text-slate-200">{slot.date}</td>
                      <td className="py-3 px-3 font-mono text-amber-300">
                        {slot.startTime} - {slot.endTime} ({slot.durationMinutes}m)
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono text-rose-300 font-bold mr-1.5">{slot.subjectCode}</span>
                        <span className="text-white font-medium">{slot.subjectName}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono">
                          {slot.classLevel}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-200">{slot.venue}</td>
                      <td className="py-3 px-3 text-slate-400">{slot.invigilatorName}</td>
                    </tr>
                  ))}
                  {examSlots.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No timetable slots scheduled for this examination.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: GRADING & CONTINUOUS ASSESSMENT */}
      {activeTab === 'grading' && (
        <div className="space-y-5">
          {/* Grading Scale Reference Banner */}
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

          {/* Assessment Score Broad Sheet Studio */}
          <div className="m2-glass-card rounded-xl border border-slate-800 p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-rose-400" />
                  Broadsheet Results
                </h3>
                <span className="text-xs text-slate-400">
                  {canEditBroadsheet
                    ? 'Enter CA1 (20), CA2 (20), and Exam (60) scores.'
                    : 'Read-only view.'}
                </span>
              </div>

              {canEditBroadsheet && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedBinaryBuffer(null);
                      setUploadedFileName('');
                      setSelectedExcelSheet('');
                      setBatchCsvText('');
                      setShowBatchUploadModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700/90 hover:bg-emerald-600 text-white border border-emerald-400/50 font-medium text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload CA &amp; Exam
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveBatchBroadsheet(false)}
                    disabled={isSavingBroadsheet}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 font-medium text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5 text-blue-400" />
                    {isSavingBroadsheet ? 'Saving...' : 'Save Draft'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveBatchBroadsheet(true)}
                    disabled={isSavingBroadsheet}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium text-xs flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Publish
                  </button>
                </div>
              )}
            </div>

            {/* Broadsheet Filter Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 p-3 bg-slate-950/70 border border-slate-800 rounded-lg text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Active Examination</label>
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-white px-2.5 py-1.5 focus:outline-none focus:border-rose-500"
                >
                  {examinations.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.academicTerm}) {ex.isPublished ? '✓ Published' : '✎ Draft'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">School Section *</label>
                <select
                  value={broadsheetSectionFilter}
                  onChange={(e) => setBroadsheetSectionFilter(e.target.value as SchoolSectionCategory | '')}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-white px-2.5 py-1.5 focus:outline-none focus:border-rose-500"
                >
                  <option value="Nursery">Nursery</option>
                  <option value="Primary">Primary</option>
                  <option value="Secondary">Secondary</option>
                  <option value="Higher">Higher</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Class / Arm (Class A, B...)*</label>
                <input
                  type="text"
                  value={broadsheetClassArm}
                  onChange={(e) => setBroadsheetClassArm(e.target.value)}
                  placeholder="e.g. Class A"
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-white px-2.5 py-1.5 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Class Level Filter</label>
                <select
                  value={broadsheetClassFilter}
                  onChange={(e) => setBroadsheetClassFilter(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-white px-2.5 py-1.5 focus:outline-none focus:border-rose-500"
                >
                  <option value="all">All Levels ({studentsList.length} Students)</option>
                  {Array.from(new Set(studentsList.map((s) => s.gradeLevel))).map((cl) => (
                    <option key={cl} value={cl}>
                      {cl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Subject</label>
                <select
                  value={broadsheetSubjectId}
                  onChange={(e) => setBroadsheetSubjectId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-white px-2.5 py-1.5 focus:outline-none focus:border-rose-500"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} - {sub.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">CA / Exam Assessment Focus</label>
                <select
                  value={assessmentFocus}
                  onChange={(e) => setAssessmentFocus(e.target.value as AssessmentFocusMode)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-md text-white px-2.5 py-1.5 focus:outline-none focus:border-rose-500"
                >
                  <option value="all">All (CA 1 + CA 2 + Exam)</option>
                  <option value="ca1">CA 1 Entry Only (0–20)</option>
                  <option value="ca2">CA 2 Entry Only (0–20)</option>
                  <option value="exam">Examination Entry Only (0–60)</option>
                </select>
              </div>
            </div>

            {/* Broadsheet Matrix Batch Entry Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/90 border-b border-slate-800 text-slate-400 font-medium">
                  <tr>
                    <th className="py-2.5 px-3 min-w-[200px]">Student Name (Editable)</th>
                    <th className="py-2.5 px-3">Admission No</th>
                    <th className="py-2.5 px-3">Class</th>
                    {(assessmentFocus === 'all' || assessmentFocus === 'ca1') && (
                      <th className="py-2.5 px-3 text-center">CA 1 (0-20)</th>
                    )}
                    {(assessmentFocus === 'all' || assessmentFocus === 'ca2') && (
                      <th className="py-2.5 px-3 text-center">CA 2 (0-20)</th>
                    )}
                    {(assessmentFocus === 'all' || assessmentFocus === 'exam') && (
                      <th className="py-2.5 px-3 text-center">Exam (0-60)</th>
                    )}
                    <th className="py-2.5 px-3 text-center">Total (100)</th>
                    <th className="py-2.5 px-3 text-center">Grade</th>
                    <th className="py-2.5 px-3 text-center">GP</th>
                    <th className="py-2.5 px-3">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {studentsList
                    .filter((s) => (broadsheetClassFilter === 'all' || s.gradeLevel === broadsheetClassFilter) && (!isStudent || s.id === userSession?.studentId))
                    .map((student) => {
                      const entry = broadsheetScores[student.id] || { ca1: 18, ca2: 17, exam: 50 };
                      const currentNameValue = broadsheetNames[student.id] ?? student.fullName;
                      const isNameEdited = currentNameValue.trim() !== student.fullName;
                      const total = Math.min(100, Math.max(0, (Number(entry.ca1) || 0) + (Number(entry.ca2) || 0) + (Number(entry.exam) || 0)));
                      const { grade, remark, gradePoint } = AcademicEngine.computeGrade(total);

                      return (
                        <tr key={student.id} className="hover:bg-slate-900/40">
                          <td className="py-2 px-3 font-medium text-white">
                            {canEditBroadsheet ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  aria-label={`Student Name for ${student.admissionNumber}`}
                                  value={currentNameValue}
                                  onChange={(e) => handleNameChange(student.id, e.target.value)}
                                  className={`w-full min-w-[170px] px-2.5 py-1 bg-slate-900 border rounded text-white text-xs font-medium focus:outline-none focus:border-emerald-400 ${
                                    isNameEdited ? 'border-amber-400/70' : 'border-slate-700'
                                  }`}
                                />
                                {isNameEdited && (
                                  <span className="text-[10px] font-mono text-amber-300 shrink-0" title="Unsaved name edit">
                                    *
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span>{student.fullName}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-slate-400 whitespace-nowrap">{student.admissionNumber || student.id}</td>
                          <td className="py-3 px-3 font-mono text-slate-400 whitespace-nowrap">{student.gradeLevel} ({student.stream || 'A'})</td>
                          {(assessmentFocus === 'all' || assessmentFocus === 'ca1') && (
                            <td className="py-2 px-3 text-center">
                              {canEditBroadsheet ? (
                                <input
                                  type="number"
                                  aria-label={`CA 1 for ${student.admissionNumber}`}
                                  min={0}
                                  max={20}
                                  value={entry.ca1}
                                  onChange={(e) => handleScoreChange(student.id, 'ca1', Number(e.target.value))}
                                  className="w-16 px-2 py-1 bg-slate-900 border border-slate-700 rounded text-center font-mono tabular-nums text-white focus:outline-none focus:border-rose-500"
                                />
                              ) : (
                                <span className="font-mono tabular-nums">{entry.ca1}</span>
                              )}
                            </td>
                          )}
                          {(assessmentFocus === 'all' || assessmentFocus === 'ca2') && (
                            <td className="py-2 px-3 text-center">
                              {canEditBroadsheet ? (
                                <input
                                  type="number"
                                  aria-label={`CA 2 for ${student.admissionNumber}`}
                                  min={0}
                                  max={20}
                                  value={entry.ca2}
                                  onChange={(e) => handleScoreChange(student.id, 'ca2', Number(e.target.value))}
                                  className="w-16 px-2 py-1 bg-slate-900 border border-slate-700 rounded text-center font-mono tabular-nums text-white focus:outline-none focus:border-rose-500"
                                />
                              ) : (
                                <span className="font-mono tabular-nums">{entry.ca2}</span>
                              )}
                            </td>
                          )}
                          {(assessmentFocus === 'all' || assessmentFocus === 'exam') && (
                            <td className="py-2 px-3 text-center">
                              {canEditBroadsheet ? (
                                <input
                                  type="number"
                                  aria-label={`Exam for ${student.admissionNumber}`}
                                  min={0}
                                  max={60}
                                  value={entry.exam}
                                  onChange={(e) => handleScoreChange(student.id, 'exam', Number(e.target.value))}
                                  className="w-16 px-2 py-1 bg-slate-900 border border-slate-700 rounded text-center font-mono tabular-nums text-amber-300 font-bold focus:outline-none focus:border-rose-500"
                                />
                              ) : (
                                <span className="font-mono tabular-nums text-amber-300 font-bold">{entry.exam}</span>
                              )}
                            </td>
                          )}
                          <td className="py-3 px-3 text-center font-mono tabular-nums font-bold text-white text-sm">{total}</td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded font-mono font-bold text-xs ${
                                grade === 'A'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                                  : grade === 'B'
                                  ? 'bg-blue-950 text-blue-300 border border-blue-500/40'
                                  : grade === 'C'
                                  ? 'bg-amber-950 text-amber-300 border border-amber-500/40'
                                  : grade === 'D'
                                  ? 'bg-orange-950 text-orange-300 border border-orange-500/40'
                                  : 'bg-rose-950 text-rose-300 border border-rose-500/40'
                              }`}
                            >
                              {grade}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums font-bold text-amber-400">
                            {gradePoint.toFixed(1)}
                          </td>
                          <td className="py-3 px-3 text-slate-300">{remark}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STUDENT ACADEMIC PORTAL */}
      {activeTab === 'student_portal' && (
        <div className="space-y-6">
          {/* Student Selector if Admin/Teacher */}
          {!isStudent && (
            <div className="flex items-center gap-3 p-3 bg-slate-950/70 border border-slate-800 rounded-lg text-xs">
              <span className="text-slate-400 font-medium">Select Student Academic Record:</span>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-md text-white px-3 py-1.5 focus:outline-none focus:border-rose-500"
              >
                {studentsList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.admissionNumber || s.id}) · {s.classLevel}
                  </option>
                ))}
              </select>
            </div>
          )}

          {studentDashboard && (
            <div className="space-y-5">
              {/* Report Header Card */}
              <div className="m2-glass-card rounded-xl border border-rose-500/25 p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <span className="text-xs text-rose-400 font-mono">Official Academic Performance Card</span>
                    <h2 className="text-xl font-bold text-white mt-1">{studentDashboard.studentName}</h2>
                    <span className="text-xs text-slate-400 font-mono">
                      Admission No: {studentDashboard.admissionNumber} · Class: {studentDashboard.classLevel} ({studentDashboard.stream})
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right p-3 bg-slate-900/80 border border-amber-500/30 rounded-lg">
                      <span className="text-[11px] text-slate-400 block font-mono uppercase">Total GP (Points)</span>
                      <span className="text-2xl font-black text-amber-400 font-mono">
                        {studentDashboard.totalGp !== undefined ? Number(studentDashboard.totalGp).toFixed(1) : '15.0'} GP
                      </span>
                    </div>

                    <div className="text-right p-3 bg-slate-900/80 border border-rose-500/30 rounded-lg">
                      <span className="text-[11px] text-slate-400 block font-mono uppercase">Cumulative GPA</span>
                      <span className="text-2xl font-black text-rose-400 font-mono">
                        {studentDashboard.overallGpa ? Number(studentDashboard.overallGpa).toFixed(2) : '5.00'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Published Results Table */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-rose-400" />
                    Published Assessment & Examination Results
                  </h4>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-medium">
                        <tr>
                          <th className="py-2.5 px-3">Subject</th>
                          <th className="py-2.5 px-3 text-center">CA 1 (20)</th>
                          <th className="py-2.5 px-3 text-center">CA 2 (20)</th>
                          <th className="py-2.5 px-3 text-center">Exam (60)</th>
                          <th className="py-2.5 px-3 text-center">Total (100)</th>
                          <th className="py-2.5 px-3 text-center">Grade</th>
                          <th className="py-2.5 px-3 text-center">GP</th>
                          <th className="py-2.5 px-3">Remarks</th>
                          <th className="py-2.5 px-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {studentDashboard.publishedResults && studentDashboard.publishedResults.length > 0 ? (
                          <>
                            {studentDashboard.publishedResults.map((pr: AssessmentScoreRecord) => {
                              const gp = pr.gradePoint !== undefined ? pr.gradePoint : (pr.grade === 'A' ? 5.0 : pr.grade === 'B' ? 4.0 : pr.grade === 'C' ? 3.0 : pr.grade === 'D' ? 2.0 : 0.0);
                              return (
                                <tr key={pr.id} className="hover:bg-slate-900/40">
                                  <td className="py-3 px-3 font-medium text-white">
                                    <span className="font-mono text-rose-300 font-bold mr-1.5">{pr.subjectCode}</span>
                                    {pr.subjectName}
                                  </td>
                                  <td className="py-3 px-3 text-center font-mono">{pr.ca1Score}</td>
                                  <td className="py-3 px-3 text-center font-mono">{pr.ca2Score}</td>
                                  <td className="py-3 px-3 text-center font-mono text-amber-300 font-bold">{pr.examScore}</td>
                                  <td className="py-3 px-3 text-center font-mono font-bold text-white">{pr.totalScore}</td>
                                  <td className="py-3 px-3 text-center">
                                    <span className="px-2 py-0.5 rounded font-mono font-bold text-xs bg-slate-800 text-rose-300 border border-rose-500/40">
                                      {pr.grade}
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 text-center font-mono font-bold text-amber-400">
                                    {gp.toFixed(1)}
                                  </td>
                                  <td className="py-3 px-3 text-slate-300">{pr.gradeRemark}</td>
                                  <td className="py-3 px-3 text-right">
                                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Published
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                            <tr className="bg-slate-950/90 font-bold border-t border-slate-700">
                              <td className="py-3 px-3 text-white uppercase font-mono">
                                Cumulative Totals ({studentDashboard.publishedResults.length} Subjects)
                              </td>
                              <td colSpan={3} className="py-3 px-3 text-center font-mono text-slate-400">
                                Avg: {studentDashboard.averageScore || 85}%
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-white">
                                {studentDashboard.publishedResults.reduce((a: number, b: any) => a + b.totalScore, 0)}
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-rose-300">
                                {studentDashboard.overallGpa >= 4.5 ? 'A (Distinction)' : 'Credit'}
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-amber-400 text-sm">
                                {studentDashboard.totalGp !== undefined ? Number(studentDashboard.totalGp).toFixed(1) : '15.0'} GP
                              </td>
                              <td colSpan={2} className="py-3 px-3 text-right font-mono text-rose-300">
                                GPA: {studentDashboard.overallGpa ? Number(studentDashboard.overallGpa).toFixed(2) : '5.00'} / 5.00
                              </td>
                            </tr>
                          </>
                        ) : (
                          <tr>
                            <td colSpan={9} className="py-6 text-center text-slate-500">
                              No examination results published yet for the current active session.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Exam Timetable for Student */}
                <div className="pt-4 border-t border-slate-800 space-y-3">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-400" />
                    Personal Examination Schedule & Hall Allocations
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {studentDashboard.timetable && studentDashboard.timetable.length > 0 ? (
                      studentDashboard.timetable.map((slot: ExamScheduleSlot) => (
                        <div key={slot.id} className="p-3 bg-slate-950/60 border border-slate-800 rounded-lg space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-rose-300 font-mono">{slot.subjectCode}</span>
                            <span className="text-amber-400 font-mono">{slot.startTime} - {slot.endTime}</span>
                          </div>
                          <div className="font-medium text-white">{slot.subjectName}</div>
                          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1">
                            <span>Venue: {slot.venue}</span>
                            <span>{slot.date}</span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="col-span-2 py-4 text-center text-slate-500">
                        No upcoming examination papers scheduled.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: TERM CALENDAR, ACADEMIC YEAR SESSIONS & MILESTONES */}
      {activeTab === 'term_calendar' && (
        <div className="space-y-6">
          {/* Academic Year Sessions Directory (School Admin can add new year sessions) */}
          <div className="m2-glass-card rounded-xl border border-rose-500/25 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-rose-400" />
                  Academic Year Sessions ({yearSessions.length})
                </h3>
              </div>
              {userSession?.role === 'school_admin' && (
                <button
                  type="button"
                  onClick={() => setShowAddYearSessionModal(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 border border-rose-400/40 shadow-sm cursor-pointer self-start sm:self-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Session</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {yearSessions.map((ys) => (
                <div
                  key={ys.id}
                  className={`p-4 rounded-xl border space-y-2 ${
                    ys.isCurrent
                      ? 'bg-emerald-950/20 border-emerald-500/40'
                      : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold font-mono text-white">{ys.yearLabel}</span>
                    {ys.isCurrent ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                        CURRENT SESSION
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-400 text-[10px] font-mono">
                        ARCHIVED / SCHEDULED
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono flex justify-between">
                    <span>Start: {ys.startDate}</span>
                    <span>End: {ys.endDate}</span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Status: <span className="uppercase font-mono text-slate-200">{ys.status}</span> · Created by {ys.createdBy || 'School Admin'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {terms.map((t) => (
              <div
                key={t.id}
                className={`m2-glass-card rounded-xl p-5 space-y-3 border ${
                  t.isCurrent ? 'border-rose-500/40 bg-rose-950/20' : 'border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{t.name}</span>
                  {t.isCurrent && (
                    <span className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                      IN SESSION
                    </span>
                  )}
                </div>

                <div className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Academic Year:</span>
                    <span className="font-mono text-white">{t.academicYear}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Start Date:</span>
                    <span className="font-mono text-slate-200">{t.startDate}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Closing Date:</span>
                    <span className="font-mono text-slate-200">{t.endDate}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Instructional Days:</span>
                    <span className="font-mono text-rose-300 font-bold">{t.totalInstructionalDays} Days</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: DAILY ATTENDANCE ROLL CALL */}
      {activeTab === 'attendance' && <DailyAttendancePanel />}

      {/* TAB 8: CBT & ONLINE EXAMS (MOD-19) */}
      {activeTab === 'cbt' && canViewCbtTab && <CbtExamsModule />}

      {/* TAB 9: SCHOOL TIMETABLE (MOD-20) */}
      {activeTab === 'timetable' && canViewTimetableTab && <TimetableModule />}

      {/* MODAL: ADD CURRICULUM SUBJECT */}
      {showAddSubjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="m2-glass-card border border-rose-500/40 rounded-xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-rose-400" />
                Register Curriculum Subject
              </h3>
              <button onClick={() => setShowAddSubjectModal(false)} className="text-slate-400 hover:text-white text-xs">
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterSubject} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Subject Code (Unique within School)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MTH101, ENG201, PHY301"
                  value={newSubject.code}
                  onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono uppercase focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Subject Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Further Mathematics"
                  value={newSubject.name}
                  onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">School Section</label>
                  <select
                    value={newSubject.sectionCategory}
                    onChange={(e) => setNewSubject({ ...newSubject, sectionCategory: e.target.value as SchoolSectionCategory })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  >
                    <option value="Nursery">Nursery Section</option>
                    <option value="Primary">Primary Section</option>
                    <option value="Secondary">Secondary Section</option>
                    <option value="Higher">Higher School Section</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Category</label>
                  <select
                    value={newSubject.category}
                    onChange={(e) => setNewSubject({ ...newSubject, category: e.target.value as SubjectCategory })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  >
                    <option value="Core">Core</option>
                    <option value="Elective">Elective</option>
                    <option value="Science">Science</option>
                    <option value="Arts">Arts</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Vocational">Vocational</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Applicable Grades</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SS1, SS2, SS3"
                    value={newSubject.applicableGrades}
                    onChange={(e) => setNewSubject({ ...newSubject, applicableGrades: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Credit Units</label>
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={newSubject.creditUnits}
                    onChange={(e) => setNewSubject({ ...newSubject, creditUnits: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSubjectModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium"
                >
                  Register Subject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN TEACHER */}
      {showAssignTeacherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="m2-glass-card border border-rose-500/40 rounded-xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-rose-400" />
                Assign Teacher to Subject
              </h3>
              <button onClick={() => setShowAssignTeacherModal(false)} className="text-slate-400 hover:text-white text-xs">
                ✕
              </button>
            </div>

            <form onSubmit={handleAssignTeacher} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Faculty Member</label>
                <select
                  required
                  value={newAssignment.teacherId}
                  onChange={(e) => setNewAssignment({ ...newAssignment, teacherId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                >
                  <option value="">Select Teacher...</option>
                  {teachersList.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.primarySubject || 'Faculty'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Subject</label>
                <select
                  required
                  value={newAssignment.subjectId}
                  onChange={(e) => setNewAssignment({ ...newAssignment, subjectId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                >
                  <option value="">Select Subject...</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} - {s.name} ({s.sectionCategory})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Class Level</label>
                  <select
                    value={newAssignment.classLevel}
                    onChange={(e) => setNewAssignment({ ...newAssignment, classLevel: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  >
                    {(activeTenant.configuration?.classLevels?.length
                      ? activeTenant.configuration.classLevels
                      : ['Nursery 1', 'Nursery 2', 'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3', '100 Level', '200 Level', '300 Level', '400 Level']
                    ).map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Stream</label>
                  <input
                    type="text"
                    required
                    value={newAssignment.stream}
                    onChange={(e) => setNewAssignment({ ...newAssignment, stream: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white uppercase focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAssignTeacherModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium"
                >
                  Authorize Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE EXAMINATION */}
      {showCreateExamModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="m2-glass-card border border-rose-500/40 rounded-xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-rose-400" />
                Schedule Examination
              </h3>
              <button onClick={() => setShowCreateExamModal(false)} className="text-slate-400 hover:text-white text-xs">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Exam Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 2026/2027 First Term Examinations"
                  value={newExam.title}
                  onChange={(e) => setNewExam({ ...newExam, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Academic Year Session</label>
                <select
                  value={newExam.academicSession}
                  onChange={(e) => setNewExam({ ...newExam, academicSession: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono focus:outline-none focus:border-rose-500"
                >
                  {Array.from(new Set([...yearSessions.map((y) => y.yearLabel), '2026/2027', '2025/2026'])).map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Exam Type</label>
                <select
                  value={newExam.examType}
                  onChange={(e) => setNewExam({ ...newExam, examType: e.target.value as any })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                >
                  <option value="Final_Term_Exam">Final Term Examination</option>
                  <option value="Midterm_Exam">Midterm Examination</option>
                  <option value="Continuous_Assessment">Continuous Assessment Broad Audit</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={newExam.startDate}
                    onChange={(e) => setNewExam({ ...newExam, startDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={newExam.endDate}
                    onChange={(e) => setNewExam({ ...newExam, endDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateExamModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium"
                >
                  Create Examination
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE TIMETABLE SLOT */}
      {showScheduleSlotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="m2-glass-card border border-rose-500/40 rounded-xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-rose-400" />
                Allocate Timetable Slot
              </h3>
              <button onClick={() => setShowScheduleSlotModal(false)} className="text-slate-400 hover:text-white text-xs">
                ✕
              </button>
            </div>

            <form onSubmit={handleScheduleSlot} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Subject</label>
                <select
                  required
                  value={newSlot.subjectId}
                  onChange={(e) => setNewSlot({ ...newSlot, subjectId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                >
                  <option value="">Select Examination Paper...</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} - {s.name} ({s.sectionCategory})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Class Level</label>
                  <select
                    value={newSlot.classLevel}
                    onChange={(e) => setNewSlot({ ...newSlot, classLevel: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  >
                    {(activeTenant.configuration?.classLevels?.length
                      ? activeTenant.configuration.classLevels
                      : ['Nursery 1', 'Nursery 2', 'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6', 'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3', '100 Level', '200 Level', '300 Level', '400 Level']
                    ).map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Paper Date</label>
                  <input
                    type="date"
                    required
                    value={newSlot.date}
                    onChange={(e) => setNewSlot({ ...newSlot, date: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Start Time</label>
                  <input
                    type="time"
                    required
                    value={newSlot.startTime}
                    onChange={(e) => setNewSlot({ ...newSlot, startTime: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">End Time</label>
                  <input
                    type="time"
                    required
                    value={newSlot.endTime}
                    onChange={(e) => setNewSlot({ ...newSlot, endTime: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Venue / Hall</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Science Complex Lab 1"
                  value={newSlot.venue}
                  onChange={(e) => setNewSlot({ ...newSlot, venue: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Chief Invigilator</label>
                <input
                  type="text"
                  placeholder="e.g. Dr. A. Bello"
                  value={newSlot.invigilatorName}
                  onChange={(e) => setNewSlot({ ...newSlot, invigilatorName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleSlotModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium"
                >
                  Allocate Slot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ENTER / EDIT ASSESSMENT SCORE (Teacher Exclusive) */}
      {showScoreEntryModal && canEditBroadsheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="m2-glass-card border border-rose-500/40 rounded-xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-rose-400" />
                {activeScoreTarget ? 'Modify Assessment Score' : 'Record Assessment Score'}
              </h3>
              <button onClick={() => setShowScoreEntryModal(false)} className="text-slate-400 hover:text-white text-xs">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveScore} className="space-y-3 text-xs">
              {!activeScoreTarget ? (
                <>
                  <div>
                    <label className="block text-slate-300 mb-1">Student</label>
                    <select
                      required
                      value={scoreForm.studentId}
                      onChange={(e) => setScoreForm({ ...scoreForm, studentId: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                    >
                      {studentsList.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.fullName} ({st.classLevel})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1">Subject</label>
                    <select
                      required
                      value={scoreForm.subjectId}
                      onChange={(e) => setScoreForm({ ...scoreForm, subjectId: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                    >
                      {subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.code} - {sub.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <div className="p-3 bg-slate-900/80 border border-slate-700 rounded-lg">
                  <span className="text-slate-400 text-[11px] block">Candidate & Paper</span>
                  <div className="font-bold text-white">{activeScoreTarget.studentName}</div>
                  <div className="text-rose-300 font-mono text-[11px]">
                    {activeScoreTarget.subjectCode} - {activeScoreTarget.subjectName}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-300 mb-1">CA 1 (Max 20)</label>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    step="0.5"
                    required
                    value={scoreForm.ca1Score}
                    onChange={(e) => setScoreForm({ ...scoreForm, ca1Score: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono text-center focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">CA 2 (Max 20)</label>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    step="0.5"
                    required
                    value={scoreForm.ca2Score}
                    onChange={(e) => setScoreForm({ ...scoreForm, ca2Score: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono text-center focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Exam (Max 60)</label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    step="0.5"
                    required
                    value={scoreForm.examScore}
                    onChange={(e) => setScoreForm({ ...scoreForm, examScore: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono text-center focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              {/* Computed Live Total & Grade Preview */}
              <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-lg flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-400 block">Computed Total</span>
                  <span className="font-mono text-base font-bold text-white">
                    {Math.round((Number(scoreForm.ca1Score) + Number(scoreForm.ca2Score) + Number(scoreForm.examScore)) * 10) / 10} / 100
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Projected Grade</span>
                  <span className="font-mono font-bold text-sm text-rose-300">
                    {AcademicEngine.computeGrade(
                      Number(scoreForm.ca1Score) + Number(scoreForm.ca2Score) + Number(scoreForm.examScore)
                    ).grade} ({AcademicEngine.computeGrade(
                      Number(scoreForm.ca1Score) + Number(scoreForm.ca2Score) + Number(scoreForm.examScore)
                    ).remark})
                  </span>
                </div>
              </div>

              {activeScoreTarget && (
                <div>
                  <label className="block text-slate-300 mb-1">Audit Reason for Score Adjustment</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Script recount after faculty verification"
                    value={scoreForm.reason}
                    onChange={(e) => setScoreForm({ ...scoreForm, reason: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              )}

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowScoreEntryModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium"
                >
                  Save Assessment Score
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EXCEL (.XLSX/.XLS) & CSV BATCH UPLOAD FOR TEACHER CA/EXAM & NAMES */}
      {showBatchUploadModal && canEditBroadsheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="m2-glass-card border border-emerald-500/40 rounded-2xl p-6 w-full max-w-5xl max-h-[92vh] flex flex-col gap-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-emerald-400" />
                  Upload CA &amp; Exam
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Columns: <span className="font-mono text-emerald-300">Section, Class, AdmissionNumber, CA1, CA2, Exam, Grade</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchUploadModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close Upload Modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mandatory Section, Class Arm, Exam & Subject Selectors inside Modal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs shrink-0">
              <div>
                <label className="text-slate-300 font-medium block mb-1">School Section *</label>
                <select
                  required
                  value={broadsheetSectionFilter}
                  onChange={(e) => setBroadsheetSectionFilter(e.target.value as SchoolSectionCategory)}
                  className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg text-white px-2.5 py-1.5 focus:outline-none focus:border-emerald-400"
                >
                  <option value="Nursery">Nursery</option>
                  <option value="Primary">Primary</option>
                  <option value="Secondary">Secondary</option>
                  <option value="Higher">Higher</option>
                </select>
              </div>

              <div>
                <label className="text-slate-300 font-medium block mb-1">Class / Arm (Class A, B...) *</label>
                <input
                  type="text"
                  required
                  value={broadsheetClassArm}
                  onChange={(e) => setBroadsheetClassArm(e.target.value)}
                  placeholder="e.g. Class A"
                  className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg text-white px-2.5 py-1.5 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Target Examination</label>
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg text-white px-2.5 py-1.5 focus:outline-none focus:border-emerald-400"
                >
                  {examinations.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.academicTerm})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Target Subject</label>
                <select
                  value={broadsheetSubjectId}
                  onChange={(e) => setBroadsheetSubjectId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg text-white px-2.5 py-1.5 focus:outline-none focus:border-emerald-400"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} - {sub.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Assessment Focus</label>
                <select
                  value={assessmentFocus}
                  onChange={(e) => setAssessmentFocus(e.target.value as AssessmentFocusMode)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg text-white px-2.5 py-1.5 focus:outline-none focus:border-emerald-400"
                >
                  <option value="all">Full (CA1 + CA2 + Exam)</option>
                  <option value="ca1">CA 1 Only (0–20)</option>
                  <option value="ca2">CA 2 Only (0–20)</option>
                  <option value="exam">Exam Only (0–60)</option>
                </select>
              </div>
            </div>

            {/* Template & Direct File Upload Toolbar */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadExcelTemplate}
                className="px-3 py-1.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-500/40 text-xs text-emerald-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                Download Template
              </button>

              <button
                type="button"
                onClick={() => {
                  setUploadedBinaryBuffer(null);
                  setUploadedFileName('');
                  setSelectedExcelSheet('');
                  setBatchCsvText(buildBroadsheetCsvSample());
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                Load Current Class Roster
              </button>
            </div>

            {/* Drag-and-Drop / Device File Picker */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDropSpreadsheetFile}
              className={`rounded-xl border-2 border-dashed p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors shrink-0 ${
                isDraggingFile
                  ? 'border-emerald-400 bg-emerald-950/40'
                  : 'border-emerald-500/35 bg-slate-950/70'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-emerald-950 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {uploadedFileName
                      ? `Loaded File: ${uploadedFileName}`
                      : 'Select or drop CA & Exam file'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Supports Admission No, Student Name, CA1, CA2, and Exam
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {parsedSpreadsheetResult.sheetNames.length > 1 && (
                  <select
                    value={parsedSpreadsheetResult.activeSheet}
                    onChange={(e) => setSelectedExcelSheet(e.target.value)}
                    className="bg-slate-900 border border-emerald-500/40 rounded-lg text-xs text-white px-2.5 py-1.5"
                    aria-label="Select Worksheet"
                  >
                    {parsedSpreadsheetResult.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        Sheet: {name}
                      </option>
                    ))}
                  </select>
                )}

                <label className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose File</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                    onChange={handleSpreadsheetFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Optional quick paste fallback when no binary file is active */}
            {!uploadedBinaryBuffer && (
              <div className="space-y-1 shrink-0">
                <label htmlFor="csv-batch-textarea" className="text-[11px] font-medium text-slate-400 block">
                  Or Paste CA &amp; Exam Rows
                </label>
                <textarea
                  id="csv-batch-textarea"
                  rows={3}
                  value={batchCsvText}
                  onChange={(e) => setBatchCsvText(e.target.value)}
                  placeholder={'AdmissionNumber,StudentName,CA1,CA2,Exam\nAAH-2024-001,Amara Okafor,19,18,54'}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-400"
                />
              </div>
            )}

            {/* Detected Column Pills */}
            {parsedUploadRows.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] shrink-0">
                <span className="text-slate-400 font-mono">Detected Columns:</span>
                {parsedSpreadsheetResult.detectedColumns.ca1 && (
                  <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 font-mono">
                    CA1 ✓
                  </span>
                )}
                {parsedSpreadsheetResult.detectedColumns.ca2 && (
                  <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 font-mono">
                    CA2 ✓
                  </span>
                )}
                {parsedSpreadsheetResult.detectedColumns.exam && (
                  <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-500/40 text-amber-300 font-mono">
                    Exam ✓
                  </span>
                )}
                {parsedSpreadsheetResult.detectedColumns.studentName && (
                  <span className="px-2 py-0.5 rounded bg-blue-950/70 border border-blue-500/40 text-blue-300 font-mono">
                    Student Name ✓
                  </span>
                )}
              </div>
            )}

            {/* Live Parsed Preview Table */}
            <div className="flex-1 min-h-0 overflow-y-auto border border-slate-800 rounded-xl bg-slate-950/60">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-900/90 border-b border-slate-800 text-slate-400 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Section</th>
                    <th className="py-2 px-3">Class</th>
                    <th className="py-2 px-3">Admission No</th>
                    <th className="py-2 px-3">Student Name</th>
                    <th className="py-2 px-3 text-center">CA 1</th>
                    <th className="py-2 px-3 text-center">CA 2</th>
                    <th className="py-2 px-3 text-center">Exam</th>
                    <th className="py-2 px-3 text-center">Total</th>
                    <th className="py-2 px-3 text-center">Grade</th>
                    <th className="py-2 px-3">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {parsedUploadRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-6 text-center text-slate-500">
                        Select Section and Class above, then choose a file or load your current class roster to preview CA &amp; Exam marks.
                      </td>
                    </tr>
                  ) : (
                    parsedUploadRows.map((row) => {
                      const renamed = row.currentName && row.newName !== row.currentName;
                      return (
                        <tr key={`${row.rowNumber}-${row.identifier}`} className={row.error ? 'bg-rose-950/25' : ''}>
                          <td className="py-2 px-3 font-mono text-emerald-300">{row.sectionCategory || '-'}</td>
                          <td className="py-2 px-3 font-mono text-slate-200">{row.classArm || '-'}</td>
                          <td className="py-2 px-3 font-mono text-rose-300">{row.identifier || '-'}</td>
                          <td className="py-2 px-3">
                            <span className="text-white font-medium">{row.newName}</span>
                            {renamed && (
                              <span className="block text-[10px] text-amber-300">
                                Was: {row.currentName}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums">{Number.isFinite(row.ca1) ? row.ca1 : '-'}</td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums">{Number.isFinite(row.ca2) ? row.ca2 : '-'}</td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums text-amber-300">{Number.isFinite(row.exam) ? row.exam : '-'}</td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums font-bold text-white">
                            {row.error ? '-' : row.totalScore}
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-bold text-emerald-300">
                            {row.error ? '-' : row.grade}
                          </td>
                          <td className="py-2 px-3">
                            {row.error ? (
                              <span className="text-rose-400 text-[11px]">{row.error}</span>
                            ) : (
                              <span className="text-emerald-400 text-[11px] flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Ready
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

            <div className="pt-2 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 text-xs">
              <span className="text-slate-400 font-mono">
                Valid matched rows: <strong className="text-emerald-300">{validUploadRows.length}</strong> / {parsedUploadRows.length}
              </span>
              <div className="flex flex-wrap items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowBatchUploadModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyBatchUpload(false)}
                  disabled={isApplyingUpload || validUploadRows.length === 0}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-medium disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5 text-blue-400" />
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyBatchUpload(true)}
                  disabled={isApplyingUpload || validUploadRows.length === 0}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-50 cursor-pointer flex items-center gap-1.5 shadow-md"
                >
                  <Send className="w-3.5 h-3.5" />
                  {isApplyingUpload ? 'Publishing...' : 'Upload & Publish'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD NEW ACADEMIC YEAR SESSION (School Admin Only) */}
      {showAddYearSessionModal && userSession?.role === 'school_admin' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="m2-glass-card border border-rose-500/40 rounded-xl p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-rose-400" />
                Add New Academic Year Session
              </h3>
              <button
                type="button"
                onClick={() => setShowAddYearSessionModal(false)}
                className="text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddYearSession} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Academic Year Label (YYYY/YYYY) *</label>
                <input
                  type="text"
                  required
                  pattern="\d{4}/\d{4}"
                  placeholder="e.g. 2027/2028"
                  value={newYearSession.yearLabel}
                  onChange={(e) => setNewYearSession({ ...newYearSession, yearLabel: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white font-mono focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Session Start Date *</label>
                  <input
                    type="date"
                    required
                    value={newYearSession.startDate}
                    onChange={(e) => setNewYearSession({ ...newYearSession, startDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Session End Date *</label>
                  <input
                    type="date"
                    required
                    value={newYearSession.endDate}
                    onChange={(e) => setNewYearSession({ ...newYearSession, endDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-md text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newYearSession.isCurrent}
                  onChange={(e) => setNewYearSession({ ...newYearSession, isCurrent: e.target.checked })}
                  className="rounded bg-slate-950 border-rose-500/40 text-rose-500"
                />
                <span>Set as active current academic year session (auto-generates First, Second &amp; Third Terms)</span>
              </label>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddYearSessionModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingYearSession}
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium disabled:opacity-50 cursor-pointer"
                >
                  {isCreatingYearSession ? 'Creating...' : 'Create Year Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
