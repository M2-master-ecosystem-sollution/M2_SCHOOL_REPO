/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * MOD-02: Student Log & Central Student Registry
 * Operation: CMD-008 & STUDENT FEE VERIFICATION & PAYMENT REGISTER
 * Centralized Student Information System & Dedicated Multi-Tenant Fee Verification Section
 * Theme: M2 Glassy Crimson & Deep Obsidian
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import {
  useBackLayer,
  useIsModuleActive,
  useNestedTabBack,
  useScreenBackGuard,
} from '../../hooks/useGlobalBackHandler';
import {
  AssessmentScoreRecord,
  IdentityActivationSettings,
  StudentRecord,
  SchoolSectionCategory,
  StudentStatus,
  ClassTransferRecord,
  AcademicYearSession,
} from '../../core/types';
import { StudentFeeRecord, FeePaymentStatus } from '../../core/fee-engine';
import { universalIdentityEngine } from '../../core/identity-engine';
import {
  Search,
  UserPlus,
  ArrowRightLeft,
  GraduationCap,
  Calendar,
  Phone,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  User,
  DollarSign,
  Receipt,
  CreditCard,
  CheckCheck,
  Edit3,
  Lock,
  Layers,
  Sparkles,
  Eye,
  History,
  ShieldAlert,
  Trash2,
  Award,
  Plus,
  Printer,
  Users,
  IdCard,
  Building2,
} from 'lucide-react';
import {
  OfficialDocumentModal,
  OfficialDocumentPayload,
} from '../../components/common/OfficialDocumentModal';
import { OnlinePaymentModal } from '../../components/common/OnlinePaymentModal';
import { useAppLanguage } from '../../core/i18n';
import { FirebaseCloudSync } from '../../core/firebase-cloud-sync';
import { ParentGuardianModule } from '../parent-guardian/ParentGuardianModule';
import { IdCardsModule } from '../id-cards/IdCardsModule';
import { HostelModule } from '../hostel/HostelModule';

interface StudentLogModuleProps {
  onNavigateToModule?: (moduleId: string) => void;
}

type StudentLogTab = 'registry' | 'fee_verification' | 'parents' | 'id_cards' | 'hostel';

const SECTION_OPTIONS: Array<{ label: string; value: SchoolSectionCategory | 'all' }> = [
  { label: 'All Sections', value: 'all' },
  { label: 'Nursery', value: 'Nursery' },
  { label: 'Primary', value: 'Primary' },
  { label: 'Secondary', value: 'Secondary' },
  { label: 'Higher', value: 'Higher' },
];

export const StudentLogModule: React.FC<StudentLogModuleProps> = ({ onNavigateToModule }) => {
  const { core, activeTenant, studentEngine, feeEngine, dataEngine, academicEngine, userSession, referenceEngine, permissionEngine, connectivityDriver, modules } = useM2Core();
  const { t } = useAppLanguage();
  const isModuleActive = useIsModuleActive();

  const canViewParentsTab =
    modules.some((m) => m.id === 'MOD-15' && m.status === 'installed') &&
    permissionEngine.canAccessModule('MOD-15', userSession, activeTenant.id);
  const canViewIdCardsTab =
    modules.some((m) => m.id === 'MOD-18' && m.status === 'installed') &&
    permissionEngine.canAccessModule('MOD-18', userSession, activeTenant.id);
  const canViewHostelTab =
    modules.some((m) => m.id === 'MOD-23' && m.status === 'installed') &&
    permissionEngine.canAccessModule('MOD-23', userSession, activeTenant.id);

  // Top Section Tabs: Student Registry, Fee Verification, Parents, ID Cards, Hostel
  const [activeTab, setActiveTab] = useState<StudentLogTab>('registry');

  // --- TAB 1: STUDENT REGISTRY STATE ---
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [selectedSection, setSelectedSection] = useState<SchoolSectionCategory | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [selectedStudentAcademic, setSelectedStudentAcademic] = useState<{
    loading: boolean;
    publishedResults: AssessmentScoreRecord[];
    overallGpa?: number;
    totalGp?: number;
    averageScore?: number;
    error?: string;
  }>({ loading: false, publishedResults: [] });

  // Transfer Modal State
  const [transferTarget, setTransferTarget] = useState<StudentRecord | null>(null);
  const [targetClass, setTargetClass] = useState('');
  const [targetStream, setTargetStream] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferTerm, setTransferTerm] = useState('Term 1');
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Status Change Modal State
  const [statusModalTarget, setStatusModalTarget] = useState<StudentRecord | null>(null);
  const [newStatus, setNewStatus] = useState<StudentStatus>('active');
  const [statusReason, setStatusReason] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);

  // --- TAB 2: STUDENT FEE VERIFICATION & PAYMENT REGISTER STATE ---
  const [feeRecords, setFeeRecords] = useState<StudentFeeRecord[]>([]);
  const [yearSessions, setYearSessions] = useState<AcademicYearSession[]>([]);
  const [feeSession, setFeeSession] = useState('2026/2027');
  const [feeTerm, setFeeTerm] = useState('Term 1');
  const [feeSearchTerm, setFeeSearchTerm] = useState('');
  const [feeStatusFilter, setFeeStatusFilter] = useState<string>('all');
  const [feeErrorMessage, setFeeErrorMessage] = useState<string | null>(null);
  const [feeSuccessMessage, setFeeSuccessMessage] = useState<string | null>(null);

  // School Admin Payment Modal State
  const [paymentModalRecord, setPaymentModalRecord] = useState<StudentFeeRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Bank Transfer' | 'Cash' | 'Mobile Money' | 'POS'>('Bank Transfer');
  const [paymentRefNumber, setPaymentRefNumber] = useState('');
  const [verifyImmediately, setVerifyImmediately] = useState(true);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);

  // School Admin Audited Adjustment Modal State
  const [adjustmentModalRecord, setAdjustmentModalRecord] = useState<StudentFeeRecord | null>(null);
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [adjustmentTotalFees, setAdjustmentTotalFees] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [adjustmentSubmitting, setAdjustmentSubmitting] = useState(false);

  // Transaction Receipt / Audit History Modal
  const [historyModalRecord, setHistoryModalRecord] = useState<StudentFeeRecord | null>(null);
  const [printableDoc, setPrintableDoc] = useState<OfficialDocumentPayload | null>(null);
  const [onlineCheckoutRecord, setOnlineCheckoutRecord] = useState<StudentFeeRecord | null>(null);

  // Edit Student Name Modal State (School Admin, Registrar, Head Teacher, Teacher)
  const [editNameTarget, setEditNameTarget] = useState<StudentRecord | null>(null);
  const [editNameValue, setEditNameValue] = useState('');
  const [editNameError, setEditNameError] = useState<string | null>(null);
  const [editNameSaving, setEditNameSaving] = useState(false);

  // Delete Student Modal State (School Admin Only)
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<StudentRecord | null>(null);
  const [deleteStudentLoading, setDeleteStudentLoading] = useState(false);
  const [deleteStudentError, setDeleteStudentError] = useState<string | null>(null);
  const [studentActionSuccess, setStudentActionSuccess] = useState<string | null>(null);

  // Bulk Class Promotion / Graduation Modal State
  const [showPromoteModal, setShowPromoteModal] = useState(false);
  const [promoteSourceClass, setPromoteSourceClass] = useState('');
  const [promoteTargetClass, setPromoteTargetClass] = useState('');
  const [promoteTargetStream, setPromoteTargetStream] = useState('');
  const [promoteSelectedIds, setPromoteSelectedIds] = useState<string[]>([]);
  const [promoteAcademicYear, setPromoteAcademicYear] = useState('2026/2027');
  const [promoteLoading, setPromoteLoading] = useState(false);
  const [promoteError, setPromoteError] = useState<string | null>(null);

  useNestedTabBack<StudentLogTab>({
    moduleId: 'MOD-02',
    activeTab,
    setActiveTab,
    getTabLabel: (tab) => {
      if (tab === 'fee_verification') return 'Payment Register';
      if (tab === 'parents') return 'Parents & Guardians';
      if (tab === 'id_cards') return 'Printable ID Cards';
      if (tab === 'hostel') return 'Hostel & Booking';
      return 'Student Registry';
    },
  });

  useBackLayer({
    id: 'mod02-payment-modal',
    priority: 'modal',
    isOpen: Boolean(paymentModalRecord),
    onClose: () => setPaymentModalRecord(null),
    label: 'Fee Payment',
    isDirty: () =>
      Boolean(paymentAmount.trim() || paymentRefNumber.trim()) && !paymentSubmitting,
    isTransactionPending: () => paymentSubmitting,
    unsavedMessage: 'You have entered payment details that have not been submitted.',
    pendingTransactionMessage:
      'A financial payment transaction is currently processing. Leaving now will not cancel the submission and could hide receipt confirmation.',
  });

  useBackLayer({
    id: 'mod02-adjustment-modal',
    priority: 'modal',
    isOpen: Boolean(adjustmentModalRecord),
    onClose: () => setAdjustmentModalRecord(null),
    label: 'Fee Adjustment',
    isDirty: () =>
      Boolean(adjustmentAmount.trim() || adjustmentTotalFees.trim() || adjustmentReason.trim()) &&
      !adjustmentSubmitting,
    isTransactionPending: () => adjustmentSubmitting,
    unsavedMessage: 'You have unsaved fee adjustment entries.',
    pendingTransactionMessage:
      'An audited financial adjustment is currently posting. Please wait until confirmation completes.',
  });

  useBackLayer({
    id: 'mod02-history-modal',
    priority: 'modal',
    isOpen: Boolean(historyModalRecord),
    onClose: () => setHistoryModalRecord(null),
    label: 'Payment History',
  });

  useBackLayer({
    id: 'mod02-student-profile-modal',
    priority: 'modal',
    isOpen: Boolean(selectedStudent),
    onClose: () => setSelectedStudent(null),
    label: 'Student Profile',
  });

  useBackLayer({
    id: 'mod02-transfer-modal',
    priority: 'modal',
    isOpen: Boolean(transferTarget),
    onClose: () => setTransferTarget(null),
    label: 'Class Transfer',
    isDirty: () =>
      Boolean(targetClass.trim() || targetStream.trim() || transferReason.trim()) &&
      !transferLoading,
    isTransactionPending: () => transferLoading,
  });

  useBackLayer({
    id: 'mod02-status-modal',
    priority: 'modal',
    isOpen: Boolean(statusModalTarget),
    onClose: () => setStatusModalTarget(null),
    label: 'Student Status',
    isDirty: () => Boolean(statusReason.trim()) && !statusLoading,
    isTransactionPending: () => statusLoading,
  });

  useBackLayer({
    id: 'mod02-edit-name-modal',
    priority: 'modal',
    isOpen: Boolean(editNameTarget),
    onClose: () => setEditNameTarget(null),
    label: 'Edit Student Name',
    isDirty: () =>
      Boolean(editNameTarget && editNameValue.trim() !== editNameTarget.fullName) &&
      !editNameSaving,
    isTransactionPending: () => editNameSaving,
  });

  useBackLayer({
    id: 'mod02-delete-student-modal',
    priority: 'modal',
    isOpen: Boolean(deleteStudentTarget),
    onClose: () => setDeleteStudentTarget(null),
    label: 'Delete Student',
    isTransactionPending: () => deleteStudentLoading,
  });

  useBackLayer({
    id: 'mod02-bulk-promotion-modal',
    priority: 'modal',
    isOpen: showPromoteModal,
    onClose: () => setShowPromoteModal(false),
    label: t('promoteClass'),
    isTransactionPending: () => promoteLoading,
  });

  useScreenBackGuard({
    moduleId: 'MOD-02',
    isTransactionPending: () => paymentSubmitting || adjustmentSubmitting || promoteLoading,
    pendingTransactionMessage:
      'A financial operation is currently in progress. Wait until it completes.',
  });

  // Role permissions helpers (School Admin ONLY has payment register editing permission)
  const isBursar = userSession?.role === 'bursar';
  const canEditFees = permissionEngine.canRecordFees(userSession);
  const isStudent = userSession?.role === 'student';
  const isSuperAdmin = userSession?.role === 'super_admin';
  const isReadOnlyStaff =
    userSession?.role === 'teacher' ||
    userSession?.role === 'head_teacher' ||
    userSession?.role === 'bursar' ||
    userSession?.role === 'registrar' ||
    userSession?.role === 'clerk';
  const canEditStudent = userSession?.role === 'school_admin' || userSession?.role === 'registrar';
  const canPromoteStudents =
    userSession?.role === 'school_admin' ||
    userSession?.role === 'head_teacher' ||
    userSession?.role === 'registrar';
  const canDeleteStudent = permissionEngine.canDeleteStudentRecords(userSession);
  const canEditStudentName =
    userSession?.role === 'school_admin' ||
    userSession?.role === 'registrar' ||
    userSession?.role === 'head_teacher' ||
    userSession?.role === 'teacher';
  const canUploadMarks = userSession?.role === 'teacher';
  const [activationSettings, setActivationSettings] = useState<IdentityActivationSettings | null>(null);
  const studentRegistrationEnabled = activationSettings
    ? activationSettings.studentRegistrationEnabled
    : true;

  const loadActivation = useCallback(async () => {
    const fallback = universalIdentityEngine.getActivationSettings(activeTenant.id, activeTenant.name);
    const serverList = await core.authEngine.fetchIdentityActivation(activeTenant.id);
    const matched = serverList.find((s) => s.tenantId === activeTenant.id) || fallback;
    setActivationSettings(matched);
  }, [activeTenant.id, activeTenant.name, core.authEngine]);

  // Debounced search to prevent rapid-fire queries on every keystroke
  const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadStudents = async () => {
    try {
      const list = await studentEngine.getStudents(
        activeTenant.id,
        {
          section: selectedSection === 'all' ? undefined : selectedSection,
          status: statusFilter === 'all' ? undefined : (statusFilter as StudentStatus),
          search: debouncedSearch.trim() || undefined,
        },
        userSession
      );
      setStudents(list);

      if (selectedStudent) {
        const refreshed = list.find((s) => s.id === selectedStudent.id);
        if (refreshed) setSelectedStudent(refreshed);
      }
    } catch (err: any) {
      console.warn('Failed to load students:', err?.message);
      setStudents([]);
    }
  };

  const loadFeeRegister = async () => {
    const res = await feeEngine.getFeeRegister(activeTenant.id, feeSession, feeTerm, userSession);
    if (!res.success) {
      setFeeErrorMessage(res.error || 'Failed to access financial records.');
      setFeeRecords([]);
    } else {
      setFeeErrorMessage(null);
      setFeeRecords(res.records);
    }
  };

  const loadYearSessions = async () => {
    try {
      const sessions = await dataEngine.getAcademicYearSessions(activeTenant.id);
      setYearSessions(sessions);
    } catch {
      // Ignore fallback error
    }
  };

  useEffect(() => {
    if (!isModuleActive) return;
    const intent = connectivityDriver.consumeUiIntent('MOD-02');
    if (intent === 'open_fee_register') {
      setActiveTab('fee_verification');
    }
  }, [isModuleActive, connectivityDriver, activeTenant.id]);

  useEffect(() => {
    loadStudents();
    loadYearSessions();
    loadActivation();
    const unsubCreate = dataEngine.on('student:created', () => loadStudents());
    const unsubUpdate = dataEngine.on('student:updated', () => loadStudents());
    const unsubDelete = dataEngine.on('student:deleted', () => loadStudents());
    const unsubSessions = dataEngine.on('academic:year_session_added', () => loadYearSessions());
    const unsubDriverSessions = connectivityDriver.subscribeMany(
      ['academic:year_session_added', 'payment:recorded', 'fee:register_updated', 'identity:activation_updated'],
      (env) => {
        if (env.tenantId !== activeTenant.id && env.tenantId !== 'system') return;
        loadYearSessions();
        loadFeeRegister();
        loadActivation();
      }
    );
    return () => {
      unsubCreate();
      unsubUpdate();
      unsubDelete();
      unsubSessions();
      unsubDriverSessions();
    };
  }, [activeTenant.id, selectedSection, statusFilter, debouncedSearch, loadActivation]);

  useEffect(() => {
    loadFeeRegister();
  }, [activeTenant.id, feeSession, feeTerm, userSession?.role, userSession?.id]);

  // Section Counts - computed efficiently without recursive cascades
  const [sectionCounts, setSectionCounts] = useState({
    all: 0,
    Nursery: 0,
    Primary: 0,
    Secondary: 0,
    Higher: 0,
  });

  useEffect(() => {
    let isMounted = true;
    const refreshCounts = () => {
      if (isSuperAdmin) return;
      studentEngine.getStudents(activeTenant.id, undefined, userSession).then((all) => {
        if (!isMounted) return;
        const counts = { all: all.length, Nursery: 0, Primary: 0, Secondary: 0, Higher: 0 };
        all.forEach((s) => {
          const sec = s.sectionCategory || 'Secondary';
          if (sec in counts) counts[sec as SchoolSectionCategory]++;
        });
        setSectionCounts(counts);
      }).catch(() => {});
    };

    refreshCounts();
    const unsubCreate = dataEngine.on('student:created', refreshCounts);
    const unsubDelete = dataEngine.on('student:deleted', refreshCounts);

    return () => {
      isMounted = false;
      unsubCreate();
      unsubDelete();
    };
  }, [activeTenant.id, isSuperAdmin, userSession?.id, userSession?.role]);

  useEffect(() => {
    if (!selectedStudent) {
      setSelectedStudentAcademic({ loading: false, publishedResults: [] });
      return;
    }
    let active = true;
    setSelectedStudentAcademic({ loading: true, publishedResults: [] });
    academicEngine
      .getStudentAcademicDashboard(activeTenant.id, selectedStudent.id, userSession)
      .then((res) => {
        if (!active) return;
        if (res.success) {
          setSelectedStudentAcademic({
            loading: false,
            publishedResults: res.publishedResults || [],
            overallGpa: res.overallGpa,
            totalGp: res.totalGp,
            averageScore: res.averageScore,
          });
        } else {
          setSelectedStudentAcademic({
            loading: false,
            publishedResults: [],
            error: res.error,
          });
        }
      })
      .catch(() => {
        if (active) {
          setSelectedStudentAcademic({ loading: false, publishedResults: [] });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedStudent, activeTenant.id, academicEngine, userSession]);

  // Execute Class Transfer
  const handleExecuteTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget || !targetClass.trim()) return;

    setTransferLoading(true);
    setTransferError(null);

    const res = await studentEngine.transferClass(
      activeTenant.id,
      transferTarget.id,
      {
        toGradeLevel: targetClass.trim(),
        toStream: targetStream.trim() || transferTarget.stream,
        reason: transferReason.trim() || 'Academic class re-assignment',
        academicTerm: transferTerm,
      },
      userSession
    );

    setTransferLoading(false);

    if (!res.success) {
      setTransferError(res.error || 'Failed to complete class transfer.');
      return;
    }

    setTransferTarget(null);
    setTargetClass('');
    setTargetStream('');
    setTransferReason('');
    await loadStudents();
  };

  // Execute Status Change
  const handleExecuteStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalTarget) return;

    setStatusLoading(true);
    const res = await studentEngine.updateStudentStatus(
      activeTenant.id,
      statusModalTarget.id,
      newStatus,
      statusReason.trim() || undefined,
      userSession
    );
    setStatusLoading(false);

    if (res.success) {
      setStatusModalTarget(null);
      setStatusReason('');
      await loadStudents();
    }
  };

  // Compute class list and eligible active students for bulk promotion
  const activePromotionStudents = students.filter((s) => s.status === 'active');
  const promotionClassOptions = Array.from(
    new Set([
      ...activePromotionStudents.map((s) => s.gradeLevel),
      ...(activeTenant.configuration?.classLevels || []),
    ].filter(Boolean))
  );
  const defaultNextClassFor = (cls: string): string => {
    const idx = promotionClassOptions.indexOf(cls);
    if (idx >= 0 && idx + 1 < promotionClassOptions.length) {
      return promotionClassOptions[idx + 1];
    }
    return 'GRADUATE';
  };
  const studentsInPromoteSource = activePromotionStudents.filter(
    (s) => s.gradeLevel === promoteSourceClass
  );

  const openBulkPromoteModal = () => {
    const firstClass =
      promotionClassOptions.find((cls) =>
        activePromotionStudents.some((s) => s.gradeLevel === cls)
      ) ||
      promotionClassOptions[0] ||
      '';
    setPromoteSourceClass(firstClass);
    setPromoteTargetClass(firstClass ? defaultNextClassFor(firstClass) : 'GRADUATE');
    setPromoteTargetStream('');
    setPromoteAcademicYear(activeTenant.configuration?.currentAcademicYear || '2026/2027');
    setPromoteSelectedIds(
      activePromotionStudents.filter((s) => s.gradeLevel === firstClass).map((s) => s.id)
    );
    setPromoteError(null);
    setShowPromoteModal(true);
  };

  const handlePromoteSourceChange = (cls: string) => {
    setPromoteSourceClass(cls);
    setPromoteTargetClass(defaultNextClassFor(cls));
    setPromoteSelectedIds(
      activePromotionStudents.filter((s) => s.gradeLevel === cls).map((s) => s.id)
    );
    setPromoteError(null);
  };

  const togglePromoteStudent = (id: string) => {
    setPromoteSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleExecuteBulkPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (promoteSelectedIds.length === 0) {
      setPromoteError('Select at least one active student to promote.');
      return;
    }
    if (!promoteTargetClass.trim()) {
      setPromoteError('Choose destination class or Graduate option.');
      return;
    }
    setPromoteLoading(true);
    setPromoteError(null);

    const res = await studentEngine.promoteClassCohort(
      activeTenant.id,
      {
        studentIds: promoteSelectedIds,
        targetClassLevel: promoteTargetClass.trim(),
        targetStream: promoteTargetStream.trim() || undefined,
        academicYear: promoteAcademicYear.trim() || '2026/2027',
      },
      userSession
    );
    setPromoteLoading(false);

    if (!res.success) {
      setPromoteError(res.error || 'Failed to complete bulk class promotion.');
      return;
    }

    setShowPromoteModal(false);
    await loadStudents();
    const sync = FirebaseCloudSync.getInstance();
    const latestStudents = await dataEngine.getStudents(activeTenant.id);
    for (const st of latestStudents.filter((s) => promoteSelectedIds.includes(s.id))) {
      void sync.pushStudent(activeTenant.id, activeTenant.name, st).catch(() => {});
    }
    if (res.graduatedCount && res.graduatedCount > 0) {
      setStudentActionSuccess(
        `Graduated ${res.graduatedCount} student(s) cleanly to Alumni & Graduation List (MOD-05).`
      );
    } else {
      setStudentActionSuccess(
        `Promoted ${res.promotedCount || 0} student(s) from ${promoteSourceClass} to ${promoteTargetClass}.`
      );
    }
  };

  // Execute Student Name Update
  const handleSaveStudentName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNameTarget) return;

    setEditNameSaving(true);
    setEditNameError(null);

    const res = await studentEngine.updateStudentName(
      activeTenant.id,
      editNameTarget.id,
      { fullName: editNameValue },
      userSession
    );

    setEditNameSaving(false);

    if (!res.success) {
      setEditNameError(res.error || 'Failed to update student name.');
      return;
    }

    setEditNameTarget(null);
    setEditNameValue('');
    await loadStudents();
  };

  // Execute Student Registration Deletion (School Admin Only)
  const handleConfirmDeleteStudent = async () => {
    if (!deleteStudentTarget || !canDeleteStudent || !userSession) return;
    setDeleteStudentLoading(true);
    setDeleteStudentError(null);

    try {
      try {
        const csrf = await core.authEngine.getCsrfToken();
        const apiRes = await fetch(
          `/api/students/${encodeURIComponent(deleteStudentTarget.id)}?tenantId=${encodeURIComponent(activeTenant.id)}`,
          {
            method: 'DELETE',
            credentials: 'include',
            headers: {
              ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
            },
          }
        );
        if (!apiRes.ok && apiRes.status !== 401 && apiRes.status !== 404) {
          const errData = await apiRes.json().catch(() => ({}));
          setDeleteStudentError(errData.error || 'Failed to delete student registration.');
          return;
        }
      } catch {
        // Offline / local fallback
      }

      const res = await studentEngine.deleteStudent(activeTenant.id, deleteStudentTarget.id, userSession);
      if (!res.success) {
        setDeleteStudentError(res.error || 'Failed to delete student registration.');
        return;
      }

      if (selectedStudent?.id === deleteStudentTarget.id) {
        setSelectedStudent(null);
      }

      setStudentActionSuccess(
        `Student registration deleted: ${deleteStudentTarget.fullName} (${deleteStudentTarget.admissionNumber}).`
      );
      setDeleteStudentTarget(null);
      await loadStudents();
    } finally {
      setDeleteStudentLoading(false);
    }
  };

  // Execute Payment Recording (Bursar Only)
  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalRecord) return;

    const amt = parseFloat(paymentAmount);
    if (isNaN(amt) || amt <= 0) {
      setFeeErrorMessage('Please enter a valid payment amount greater than zero.');
      return;
    }

    setPaymentSubmitting(true);
    setFeeErrorMessage(null);

    const res = await feeEngine.recordPayment(
      activeTenant.id,
      paymentModalRecord.id,
      {
        amount: amt,
        paymentMethod,
        referenceNumber: paymentRefNumber.trim() || undefined,
        verifyImmediately,
      },
      userSession
    );

    setPaymentSubmitting(false);

    if (!res.success) {
      setFeeErrorMessage(res.error || 'Payment recording failed.');
      return;
    }

    if (res.record) {
      void FirebaseCloudSync.getInstance()
        .pushFeeRecord(activeTenant.id, activeTenant.name, res.record)
        .catch(() => {});
    }
    setFeeSuccessMessage(
      `Payment of $${amt.toLocaleString()} recorded for ${res.record?.studentName}. Status: ${res.record?.paymentStatus}.`
    );
    setPaymentModalRecord(null);
    setPaymentAmount('');
    setPaymentRefNumber('');
    await loadFeeRegister();
  };

  // Execute Payment Verification (School Admin Only)
  const handleVerifyPayment = async (record: StudentFeeRecord) => {
    if (!canEditFees) {
      setFeeErrorMessage('Security violation: Only an authenticated School Administrator can verify payment transactions.');
      return;
    }

    const res = await feeEngine.verifyPayment(activeTenant.id, record.id, userSession);
    if (!res.success) {
      setFeeErrorMessage(res.error || 'Failed to verify transaction.');
      return;
    }

    if (res.record) {
      void FirebaseCloudSync.getInstance()
        .pushFeeRecord(activeTenant.id, activeTenant.name, res.record)
        .catch(() => {});
    }
    setFeeSuccessMessage(`Payment verified for ${record.studentName}. Official status updated to ${res.record?.paymentStatus}.`);
    await loadFeeRegister();
  };

  // Initialize Term Register (School Admin Only)
  const handleInitializeTermRegister = async () => {
    if (!canEditFees) {
      setFeeErrorMessage('Access Denied: Only the School Administrator can initialize a term payment register.');
      return;
    }
    const res = await feeEngine.initializeNewTermRegister(activeTenant.id, feeSession, feeTerm, userSession);
    if (!res.success) {
      setFeeErrorMessage(res.error || 'Failed to initialize term payment register.');
      return;
    }
    setFeeSuccessMessage(`Payment register initialized for ${feeSession} (${feeTerm}): ${res.count} student accounts synchronized.`);
    await loadFeeRegister();
  };

  // Execute Audited Adjustment (School Admin Only)
  const handleAdjustmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustmentModalRecord) return;

    const newAmt = parseFloat(adjustmentAmount);
    if (isNaN(newAmt) || newAmt < 0) {
      setFeeErrorMessage('Please specify a valid adjusted payment sum.');
      return;
    }

    const parsedTotalFees = adjustmentTotalFees.trim() ? parseFloat(adjustmentTotalFees) : undefined;
    if (parsedTotalFees !== undefined && (isNaN(parsedTotalFees) || parsedTotalFees < 0)) {
      setFeeErrorMessage('Please specify a valid total school fees amount.');
      return;
    }

    if (!adjustmentReason.trim() || adjustmentReason.trim().length < 5) {
      setFeeErrorMessage('Formal audit reason required (minimum 5 characters).');
      return;
    }

    setAdjustmentSubmitting(true);
    setFeeErrorMessage(null);

    const res = await feeEngine.adjustPayment(
      activeTenant.id,
      adjustmentModalRecord.id,
      {
        newAmountPaid: newAmt,
        newTotalFees: parsedTotalFees,
        reason: adjustmentReason.trim(),
      },
      userSession
    );

    setAdjustmentSubmitting(false);

    if (!res.success) {
      setFeeErrorMessage(res.error || 'Adjustment failed.');
      return;
    }

    if (res.record) {
      void FirebaseCloudSync.getInstance()
        .pushFeeRecord(activeTenant.id, activeTenant.name, res.record)
        .catch(() => {});
    }
    setFeeSuccessMessage(`Audited adjustment processed for ${adjustmentModalRecord.studentName}. New balance: $${res.record?.outstandingBalance.toLocaleString()}`);
    setAdjustmentModalRecord(null);
    setAdjustmentAmount('');
    setAdjustmentTotalFees('');
    setAdjustmentReason('');
    await loadFeeRegister();
  };

  // Filtered Fee Records
  const filteredFeeRecords = feeRecords.filter((r) => {
    const q = feeSearchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      r.studentName.toLowerCase().includes(q) ||
      r.admissionNumber.toLowerCase().includes(q) ||
      (r.referenceNumber && r.referenceNumber.toLowerCase().includes(q));

    const matchesStatus =
      feeStatusFilter === 'all' || r.paymentStatus === feeStatusFilter;

    return matchesSearch && matchesStatus;
  });

  // Financial summary metrics
  const totalBilled = feeRecords.reduce((acc, r) => acc + r.totalSchoolFees, 0);
  const totalCollected = feeRecords.reduce((acc, r) => acc + r.amountPaid, 0);
  const totalOutstanding = feeRecords.reduce((acc, r) => acc + r.outstandingBalance, 0);
  const totalPaidVerifiedCount = feeRecords.filter((r) => r.paymentStatus === 'PAID').length;
  const totalCount = feeRecords.length || 1;
  const clearanceRate = Math.round((totalPaidVerifiedCount / totalCount) * 100);

  if (isSuperAdmin) {
    return (
      <div className="m2-glass-card rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto my-12 border border-rose-500/40">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
        <h3 className="text-base font-bold text-white">Access Restricted</h3>
        <p className="text-xs text-slate-300">
          Student and fee records are accessible to authorized school staff only.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Module Navigation Tabs: Student Registry, Payment Register & Integrated Modules */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-rose-500/20 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('registry')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 border cursor-pointer ${
              activeTab === 'registry'
                ? 'bg-rose-700 text-white shadow-lg shadow-rose-950/50 border-rose-400/50'
                : 'bg-rose-950/30 text-slate-300 hover:text-white border-rose-500/25 hover:border-rose-500/45'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Student Register Log</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('fee_verification')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 border cursor-pointer ${
              activeTab === 'fee_verification'
                ? 'bg-rose-700 text-white shadow-lg shadow-rose-950/50 border-rose-400/50'
                : 'bg-rose-950/30 text-slate-300 hover:text-white border-rose-500/25 hover:border-rose-500/45'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Payment Register</span>
          </button>

          {canViewParentsTab && (
            <button
              type="button"
              onClick={() => setActiveTab('parents')}
              data-testid="student-tab-parents"
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 border cursor-pointer ${
                activeTab === 'parents'
                  ? 'bg-sky-700 text-white shadow-lg shadow-sky-950/50 border-sky-400/50'
                  : 'bg-slate-900/60 text-slate-300 hover:text-white border-sky-500/25 hover:border-sky-400/45'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-sky-300" />
              <span>Parents</span>
            </button>
          )}

          {canViewIdCardsTab && (
            <button
              type="button"
              onClick={() => setActiveTab('id_cards')}
              data-testid="student-tab-id-cards"
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 border cursor-pointer ${
                activeTab === 'id_cards'
                  ? 'bg-indigo-700 text-white shadow-lg shadow-indigo-950/50 border-indigo-400/50'
                  : 'bg-slate-900/60 text-slate-300 hover:text-white border-indigo-500/25 hover:border-indigo-400/45'
              }`}
            >
              <IdCard className="w-3.5 h-3.5 text-indigo-300" />
              <span>ID Cards</span>
            </button>
          )}

          {canViewHostelTab && (
            <button
              type="button"
              onClick={() => setActiveTab('hostel')}
              data-testid="student-tab-hostel"
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 border cursor-pointer ${
                activeTab === 'hostel'
                  ? 'bg-emerald-700 text-white shadow-lg shadow-emerald-950/50 border-emerald-400/50'
                  : 'bg-slate-900/60 text-slate-300 hover:text-white border-emerald-500/25 hover:border-emerald-400/45'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-emerald-300" />
              <span>Hostel</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeTab === 'registry' && canUploadMarks && (
            <button
              type="button"
              onClick={() => onNavigateToModule?.('MOD-03')}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-100 bg-slate-900/90 rounded-xl hover:bg-slate-800 transition-all shrink-0 border border-rose-500/40 cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5 text-rose-400" />
              <span>Upload CA &amp; Exam</span>
            </button>
          )}

          {activeTab === 'registry' && canPromoteStudents && (
            <button
              type="button"
              onClick={openBulkPromoteModal}
              data-testid="student-log-promote-btn"
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-emerald-100 bg-emerald-950/80 rounded-xl hover:bg-emerald-900 transition-all shrink-0 border border-emerald-500/45 cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5 text-emerald-300" />
              <span>{t('promoteClass')}</span>
            </button>
          )}

          {activeTab === 'registry' && canEditStudent && (
            <button
              type="button"
              disabled={!studentRegistrationEnabled}
              title={
                studentRegistrationEnabled
                  ? 'Open Guided Student Admission'
                  : 'Student registration is currently disabled by School Admin'
              }
              onClick={() => onNavigateToModule?.('MOD-04')}
              data-testid="student-log-admit-btn"
              className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-rose-700 rounded-xl hover:bg-rose-600 transition-all shrink-0 shadow-lg shadow-rose-950/50 border border-rose-400/40 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>
                {studentRegistrationEnabled ? 'New Student' : 'Admission Disabled'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 1: STUDENT REGISTRY & SIS (CMD-008)                                */}
      {/* ========================================================================= */}
      {activeTab === 'registry' && (
        <div className="space-y-6">
          {studentActionSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{studentActionSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setStudentActionSuccess(null)}
                className="text-emerald-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* School Section Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 border-b border-rose-500/15 pb-2">
            {SECTION_OPTIONS.map((sec) => {
              const isSelected = selectedSection === sec.value;
              const count = sectionCounts[sec.value as keyof typeof sectionCounts] || 0;
              return (
                <button
                  key={sec.value}
                  onClick={() => setSelectedSection(sec.value)}
                  className={`px-3.5 py-1.5 text-xs font-medium transition-all flex items-center gap-2 border-b-2 ${
                    isSelected
                      ? 'border-rose-400 text-white bg-rose-950/40 rounded-t-lg'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{sec.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                      isSelected ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search and Filters Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-rose-400" />
              <input
                type="text"
                placeholder="Search student by name, admission no, or guardian..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-rose-500/25 bg-slate-900/80 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-rose-400 backdrop-blur-md"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs py-2 px-3 rounded-xl border border-rose-500/25 bg-slate-900/80 text-slate-200 focus:outline-none focus:ring-1 focus:ring-rose-400 backdrop-blur-md"
              >
                <option value="all" className="bg-slate-950">All Statuses</option>
                <option value="active" className="bg-slate-950">Active Only</option>
                <option value="graduated" className="bg-slate-950">Graduated</option>
                <option value="transferred" className="bg-slate-950">Transferred</option>
                <option value="suspended" className="bg-slate-950">Suspended</option>
                <option value="withdrawn" className="bg-slate-950">Withdrawn</option>
              </select>
            </div>
          </div>

          {/* Students Table */}
          <div className="m2-glass-card rounded-2xl overflow-hidden shadow-2xl border border-rose-500/20">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-rose-500/20 bg-rose-950/40 text-rose-300">
                    <th className="py-3 px-4 font-semibold">Admission No</th>
                    <th className="py-3 px-4 font-semibold">Student Name & Info</th>
                    <th className="py-3 px-4 font-semibold">Section & Class</th>
                    <th className="py-3 px-4 font-semibold">Guardian Contact</th>
                    <th className="py-3 px-4 font-semibold text-center">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-500/10 text-slate-200">
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No student records found in {selectedSection === 'all' ? 'the registry' : `${selectedSection} section`}.
                      </td>
                    </tr>
                  ) : (
                    students.map((s) => (
                      <tr key={s.id} className="hover:bg-rose-950/20 transition-colors">
                        <td className="py-3 px-4 font-mono font-medium text-rose-300">
                          <div className="font-bold text-white text-xs tracking-wide">
                            {s.publicId || referenceEngine.getPublicId(s.id) || s.admissionNumber}
                          </div>
                          <div className="text-[10px] text-rose-300/80 font-mono">ADM: {s.admissionNumber}</div>
                          {s.nationalIdNumber && (
                            <div className="text-[10px] text-slate-400 font-mono">NID: {s.nationalIdNumber}</div>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(s)}
                            className="flex items-center gap-2.5 text-left group cursor-pointer"
                            title="Tap to view full student details & academic grades"
                          >
                            <div className="w-8 h-8 rounded-full bg-slate-900 border border-rose-500/30 flex items-center justify-center font-bold text-rose-300 shrink-0 text-xs shadow-inner">
                              {s.photoUrl ? (
                                <img src={s.photoUrl} alt="" className="w-full h-full object-cover rounded-full" />
                              ) : (
                                s.fullName.charAt(0)
                              )}
                            </div>
                            <div>
                              <div className="font-semibold text-white group-hover:text-rose-300 group-hover:underline transition-colors">
                                {s.fullName}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                {s.gender} · DOB: {s.dateOfBirth}
                              </div>
                            </div>
                          </button>
                        </td>

                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(s)}
                            className="text-left group cursor-pointer"
                            title="Tap to inspect section, class & grades"
                          >
                            <div className="font-medium text-white flex items-center gap-1.5">
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-950 border border-rose-500/30 text-rose-300 group-hover:border-rose-400">
                                {s.sectionCategory || 'Secondary'}
                              </span>
                              <span className="group-hover:text-rose-200">{s.gradeLevel}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {s.stream ? `Class ${s.stream.replace(/^class\s+/i, '')}` : ''}
                            </div>
                          </button>
                        </td>

                        <td className="py-3 px-4 text-slate-300">
                          <div className="font-medium text-slate-100">{s.guardianName}</div>
                          <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1">
                            <Phone className="w-3 h-3 text-rose-400" />
                            <span>
                              {isStudent && s.id !== userSession?.studentId && s.admissionNumber.toLowerCase() !== userSession?.username.toLowerCase()
                                ? 'Protected (Private)'
                                : s.guardianPhone}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span
                            className={`text-xs font-medium ${
                              s.status === 'active'
                                ? 'text-emerald-400'
                                : s.status === 'graduated'
                                ? 'text-rose-400'
                                : s.status === 'suspended'
                                ? 'text-red-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {s.status.charAt(0).toUpperCase() + s.status.slice(1)}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedStudent(s)}
                              className="px-2.5 py-1 text-xs font-medium text-rose-300 bg-slate-900/90 border border-rose-500/30 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                              title="View Full Student Profile"
                            >
                              Profile
                            </button>

                            {canEditStudentName && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditNameTarget(s);
                                  setEditNameValue(s.fullName);
                                  setEditNameError(null);
                                }}
                                className="p-1 text-slate-300 hover:text-emerald-300 hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-emerald-400/30 cursor-pointer"
                                title="Edit Student Name"
                                aria-label={`Edit name for ${s.fullName}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {canEditStudent && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTransferTarget(s);
                                    setTargetClass(s.gradeLevel);
                                    setTargetStream(s.stream);
                                  }}
                                  className="p-1 text-slate-300 hover:text-rose-300 hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-rose-500/20 cursor-pointer"
                                  title="Transfer Class / Section"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setStatusModalTarget(s);
                                    setNewStatus(s.status);
                                  }}
                                  className="p-1 text-slate-300 hover:text-amber-300 hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-amber-400/20 cursor-pointer"
                                  title="Change Status"
                                >
                                  <GraduationCap className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}

                            {canDeleteStudent && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteStudentTarget(s);
                                  setDeleteStudentError(null);
                                }}
                                data-testid={`delete-student-${s.id}`}
                                className="p-1 text-rose-400 hover:text-rose-200 hover:bg-rose-950/60 rounded-lg transition-colors border border-transparent hover:border-rose-500/40 cursor-pointer"
                                title="Delete Student Registration (School Admin Only)"
                                aria-label={`Delete registration for ${s.fullName}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2: STUDENT FEE VERIFICATION & PAYMENT REGISTER                    */}
      {/* ========================================================================= */}
      {activeTab === 'fee_verification' && (
        <div className="space-y-6">
          {/* Security & Access Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/30 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              {canEditFees ? (
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <Lock className="w-5 h-5 text-rose-400 shrink-0" />
              )}
              <div>
                <div className="text-xs font-semibold text-white">Payment Register</div>
                <div className="text-[11px] text-slate-400">
                  {activeTenant.name} · {canEditFees ? 'School Admin' : isStudent ? 'Student View' : 'Read-Only'}
                </div>
              </div>
            </div>

            {/* Quick Session & Term Switchers */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={feeSession}
                onChange={(e) => setFeeSession(e.target.value)}
                className="text-xs py-1.5 px-2.5 rounded-xl border border-rose-500/30 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-rose-400 font-mono"
              >
                {Array.from(new Set([
                  ...yearSessions.map((ys) => ys.yearLabel),
                  '2026/2027',
                  '2025/2026',
                  feeSession,
                ])).map((label) => (
                  <option key={label} value={label}>
                    Session {label}
                  </option>
                ))}
              </select>

              <select
                value={feeTerm}
                onChange={(e) => setFeeTerm(e.target.value)}
                className="text-xs py-1.5 px-2.5 rounded-xl border border-rose-500/30 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-rose-400 font-mono"
              >
                <option value="Term 1">Term 1 (First Term)</option>
                <option value="Term 2">Term 2 (Second Term)</option>
                <option value="Term 3">Term 3 (Third Term)</option>
              </select>

              {canEditFees && (
                <button
                  type="button"
                  onClick={handleInitializeTermRegister}
                  className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 border border-rose-400/40 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  title="Initialize student payment ledger for selected session & term"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Init Register</span>
                </button>
              )}
            </div>
          </div>

          {/* Feedback messages */}
          {feeErrorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{feeErrorMessage}</span>
              </div>
              <button onClick={() => setFeeErrorMessage(null)} className="text-rose-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {feeSuccessMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{feeSuccessMessage}</span>
              </div>
              <button onClick={() => setFeeSuccessMessage(null)} className="text-emerald-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Financial Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl m2-glass-card border border-rose-500/25 bg-slate-950/60 shadow-lg">
              <span className="text-[11px] font-mono text-slate-400 block uppercase">Total Term Fees Billed</span>
              <span className="text-lg font-bold text-white font-mono mt-1 block">${totalBilled.toLocaleString()}</span>
              <span className="text-[10px] text-slate-500">{feeRecords.length} registered students</span>
            </div>

            <div className="p-4 rounded-2xl m2-glass-card border border-emerald-500/30 bg-emerald-950/20 shadow-lg">
              <span className="text-[11px] font-mono text-emerald-400 block uppercase">Collected & Verified</span>
              <span className="text-lg font-bold text-emerald-400 font-mono mt-1 block">${totalCollected.toLocaleString()}</span>
              <span className="text-[10px] text-emerald-500/80">{totalPaidVerifiedCount} fully cleared</span>
            </div>

            <div className="p-4 rounded-2xl m2-glass-card border border-rose-500/30 bg-rose-950/20 shadow-lg">
              <span className="text-[11px] font-mono text-rose-400 block uppercase">Outstanding Unpaid</span>
              <span className="text-lg font-bold text-rose-400 font-mono mt-1 block">${totalOutstanding.toLocaleString()}</span>
              <span className="text-[10px] text-rose-500/80">Pending payment reconciliation</span>
            </div>

            <div className="p-4 rounded-2xl m2-glass-card border border-rose-500/25 bg-slate-950/60 shadow-lg">
              <span className="text-[11px] font-mono text-slate-400 block uppercase">Verified Clearance Rate</span>
              <span className="text-lg font-bold text-white font-mono mt-1 block">{clearanceRate}%</span>
              <div className="w-full bg-slate-800 h-1.5 rounded-full mt-1.5 overflow-hidden">
                <div className="bg-emerald-400 h-full rounded-full" style={{ width: `${clearanceRate}%` }} />
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-rose-400" />
              <input
                type="text"
                placeholder="Search payment by student name, admission number, or receipt ref..."
                value={feeSearchTerm}
                onChange={(e) => setFeeSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-rose-500/25 bg-slate-900/80 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-rose-400 backdrop-blur-md"
              />
            </div>

            {/* Status Filter System: PAID (GREEN), PARTIALLY PAID (AMBER), UNPAID (RED) */}
            <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-rose-500/25 text-xs">
              <button
                onClick={() => setFeeStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  feeStatusFilter === 'all'
                    ? 'bg-rose-700 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All Statuses
              </button>
              <button
                onClick={() => setFeeStatusFilter('PAID')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                  feeStatusFilter === 'PAID'
                    ? 'bg-emerald-950 border border-emerald-500/50 text-emerald-300 shadow-sm'
                    : 'text-emerald-400/80 hover:text-emerald-300'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                <span>PAID (Green)</span>
              </button>
              <button
                onClick={() => setFeeStatusFilter('PARTIALLY_PAID')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                  feeStatusFilter === 'PARTIALLY_PAID'
                    ? 'bg-amber-950 border border-amber-500/50 text-amber-300 shadow-sm'
                    : 'text-amber-400/80 hover:text-amber-300'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
                <span>PARTIAL (Amber)</span>
              </button>
              <button
                onClick={() => setFeeStatusFilter('UNPAID')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                  feeStatusFilter === 'UNPAID'
                    ? 'bg-rose-950 border border-rose-500/50 text-rose-300 shadow-sm'
                    : 'text-rose-400/80 hover:text-rose-300'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                <span>UNPAID (Red)</span>
              </button>
            </div>
          </div>

          {/* School-Wide Fee Register Table */}
          <div className="m2-glass-card rounded-2xl overflow-hidden shadow-2xl border border-rose-500/25">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-rose-500/20 bg-rose-950/40 text-rose-300">
                    <th className="py-3 px-4 font-semibold">Student Name & ID</th>
                    <th className="py-3 px-4 font-semibold">Class & Section</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Fees</th>
                    <th className="py-3 px-4 font-semibold text-right">Amount Paid</th>
                    <th className="py-3 px-4 font-semibold text-right">Outstanding</th>
                    <th className="py-3 px-4 font-semibold text-center">Status</th>
                    <th className="py-3 px-4 font-semibold">Receipt / Reference</th>
                    <th className="py-3 px-4 font-semibold">Recorded By</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-500/10 text-slate-200">
                  {filteredFeeRecords.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500">
                        No financial records found for {feeSession} {feeTerm}.
                      </td>
                    </tr>
                  ) : (
                    filteredFeeRecords.map((r) => {
                      const isFullyPaid = r.paymentStatus === 'PAID';
                      const isPartial = r.paymentStatus === 'PARTIALLY_PAID';
                      const isUnpaid = r.paymentStatus === 'UNPAID';

                      return (
                        <tr key={r.id} className="hover:bg-rose-950/20 transition-colors">
                          {/* Student Name & ID */}
                          <td className="py-3 px-4">
                            <div className="font-semibold text-white">{r.studentName}</div>
                            <div className="text-[11px] text-rose-300 font-mono flex items-center gap-1.5">
                              <span>{referenceEngine.getPublicId(r.studentId) || r.admissionNumber}</span>
                              <span className="text-slate-500">·</span>
                              <span className="text-slate-400 text-[10px]">ADM: {r.admissionNumber}</span>
                            </div>
                          </td>

                          {/* Class & Section */}
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-100">{r.classLevel}</div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {r.sectionCategory} · {r.stream}
                            </div>
                          </td>

                          {/* Total Fees */}
                          <td className="py-3 px-4 text-right font-mono font-medium text-slate-100">
                            ${r.totalSchoolFees.toLocaleString()}
                          </td>

                          {/* Amount Paid */}
                          <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-400">
                            ${r.amountPaid.toLocaleString()}
                          </td>

                          {/* Outstanding Balance */}
                          <td className="py-3 px-4 text-right font-mono font-semibold">
                            <span className={r.outstandingBalance > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                              ${r.outstandingBalance.toLocaleString()}
                            </span>
                          </td>

                          {/* AUTHORITATIVE STATUS COLOR SYSTEM */}
                          <td className="py-3 px-4 text-center">
                            {isFullyPaid && (
                              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.25)] flex items-center justify-center gap-1 mx-auto max-w-[90px]">
                                <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> PAID
                              </span>
                            )}
                            {isPartial && (
                              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono bg-amber-950/80 border border-amber-500/50 text-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.2)] flex items-center justify-center gap-1 mx-auto max-w-[90px]">
                                PARTIAL
                              </span>
                            )}
                            {isUnpaid && (
                              <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono bg-rose-950/80 border border-rose-500/50 text-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.2)] flex items-center justify-center gap-1 mx-auto max-w-[90px]">
                                UNPAID
                              </span>
                            )}
                          </td>

                          {/* Receipt & Ref Number */}
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-300">
                            {r.receiptNumber ? (
                              <div>
                                <div className="text-rose-300">{r.receiptNumber}</div>
                                <div className="text-slate-400 text-[10px]">{r.referenceNumber}</div>
                              </div>
                            ) : (
                              <span className="text-slate-500 italic">No receipt issued</span>
                            )}
                          </td>

                          {/* Recording Bursar ID */}
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-400">
                            {r.recordingBursarId || <span className="text-slate-600">—</span>}
                          </td>

                          {/* Action Buttons with Strict RBAC Permissions */}
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Exclusive School Admin Operations */}
                              {canEditFees && (
                                <>
                                  <button
                                    onClick={() => {
                                      setPaymentModalRecord(r);
                                      setPaymentAmount(r.outstandingBalance > 0 ? r.outstandingBalance.toString() : '500');
                                    }}
                                    className="px-2 py-1 text-xs font-medium text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 rounded-lg hover:bg-emerald-900/60 transition-colors cursor-pointer"
                                    title="Record Student Fee Payment"
                                  >
                                    Pay
                                  </button>

                                  {!r.isVerified && r.amountPaid > 0 && (
                                    <button
                                      onClick={() => handleVerifyPayment(r)}
                                      className="px-2 py-1 text-xs font-medium text-sky-300 bg-sky-950/60 border border-sky-500/40 rounded-lg hover:bg-sky-900/60 transition-colors cursor-pointer"
                                      title="Verify Transaction"
                                    >
                                      Verify
                                    </button>
                                  )}

                                  <button
                                    onClick={() => {
                                      setAdjustmentModalRecord(r);
                                      setAdjustmentAmount(r.amountPaid.toString());
                                      setAdjustmentTotalFees(r.totalSchoolFees.toString());
                                      setAdjustmentReason('');
                                    }}
                                    className="p-1 text-slate-300 hover:text-amber-300 hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-amber-400/30 cursor-pointer"
                                    title="Audited Payment & Fee Adjustment"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}

                              {/* Print Official Receipt */}
                              <button
                                type="button"
                                onClick={() => setPrintableDoc({ kind: 'fee_receipt', feeRecord: r })}
                                className="p-1 text-slate-300 hover:text-sky-300 hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-sky-400/30 cursor-pointer"
                                title="Print or Send Official Fee Receipt"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>

                              {/* Pay Online via Paystack / Flutterwave */}
                              {(canEditFees || isStudent) && r.outstandingBalance > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setOnlineCheckoutRecord(r)}
                                  data-testid={`pay-online-row-${r.id}`}
                                  className="px-2 py-1 text-xs font-medium text-sky-200 bg-sky-950/70 border border-sky-500/45 rounded-lg hover:bg-sky-900/70 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                  title="Pay Online via Paystack or Flutterwave"
                                >
                                  <CreditCard className="w-3 h-3" />
                                  <span>{t('payOnline')}</span>
                                </button>
                              )}

                              {/* View Receipt & Audit Trail (Accessible to all authorized roles) */}
                              <button
                                onClick={() => setHistoryModalRecord(r)}
                                className="p-1 text-slate-300 hover:text-rose-300 hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-rose-400/30"
                                title="View Payment Details & Audit Trail"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            </div>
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
      )}

      {/* SECTION 3: INTEGRATED PARENTS & GUARDIANS (MOD-15) */}
      {activeTab === 'parents' && canViewParentsTab && <ParentGuardianModule />}

      {/* SECTION 4: INTEGRATED PRINTABLE ID CARDS (MOD-18) */}
      {activeTab === 'id_cards' && canViewIdCardsTab && <IdCardsModule />}

      {/* SECTION 5: INTEGRATED HOSTEL MANAGEMENT & BOOKING (MOD-23) */}
      {activeTab === 'hostel' && canViewHostelTab && <HostelModule />}

      {/* ========================================================================= */}
      {/* MODAL 1: SCHOOL ADMIN RECORD PAYMENT MODAL                                */}
      {/* ========================================================================= */}
      {paymentModalRecord && canEditFees && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <form
            onSubmit={handleRecordPaymentSubmit}
            className="w-full max-w-md bg-[#160408] rounded-2xl shadow-2xl border border-rose-500/30 p-6 space-y-4 text-slate-100"
          >
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span>Record Fee Payment (School Admin Authorization)</span>
              </h3>
              <button
                type="button"
                onClick={() => setPaymentModalRecord(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs p-3 rounded-xl bg-slate-900/70 border border-rose-500/20 space-y-1">
              <div className="font-semibold text-white">{paymentModalRecord.studentName}</div>
              <div className="text-rose-300 font-mono">Admission: {paymentModalRecord.admissionNumber}</div>
              <div className="flex justify-between font-mono text-[11px] text-slate-300 pt-1">
                <span>Total Term Fee: ${paymentModalRecord.totalSchoolFees}</span>
                <span>Current Balance: ${paymentModalRecord.outstandingBalance}</span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Payment Amount ($) *</label>
                <input
                  type="number"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  placeholder="e.g. 1200"
                  min="1"
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/30 bg-slate-950 font-mono text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Payment Method *</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as any)}
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/30 bg-slate-950 text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                >
                  <option value="Bank Transfer" className="bg-slate-950">Bank Transfer</option>
                  <option value="POS" className="bg-slate-950">POS Terminal</option>
                  <option value="Cash" className="bg-slate-950">Cash Collection</option>
                  <option value="Mobile Money" className="bg-slate-950">Mobile Money</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Bank Reference / TXN Slip (Optional)</label>
                <input
                  type="text"
                  value={paymentRefNumber}
                  onChange={(e) => setPaymentRefNumber(e.target.value)}
                  placeholder="e.g. TXN-APEX-90812"
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/30 bg-slate-950 font-mono text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="verifyNow"
                  checked={verifyImmediately}
                  onChange={(e) => setVerifyImmediately(e.target.checked)}
                  className="rounded bg-slate-950 border-rose-500/30 text-rose-500 focus:ring-0"
                />
                <label htmlFor="verifyNow" className="text-xs text-slate-300 cursor-pointer">
                  Mark transaction verified immediately
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-rose-500/20 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentModalRecord(null)}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paymentSubmitting}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-700 rounded-xl hover:bg-rose-600 disabled:opacity-50 transition-colors shadow-lg shadow-rose-950/60"
              >
                {paymentSubmitting ? 'Recording...' : 'Authorize & Issue Receipt'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: SCHOOL ADMIN AUDITED ADJUSTMENT MODAL                            */}
      {/* ========================================================================= */}
      {adjustmentModalRecord && canEditFees && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <form
            onSubmit={handleAdjustmentSubmit}
            className="w-full max-w-md bg-[#160408] rounded-2xl shadow-2xl border border-rose-500/30 p-6 space-y-4 text-slate-100"
          >
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-400" />
                <span>Audited Payment & Fee Correction</span>
              </h3>
              <button
                type="button"
                onClick={() => setAdjustmentModalRecord(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs text-amber-200">
              All fee adjustments are logged in the audit trail.
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Total School Fees ($) *</label>
                  <input
                    type="number"
                    value={adjustmentTotalFees}
                    onChange={(e) => setAdjustmentTotalFees(e.target.value)}
                    min="0"
                    className="w-full text-xs p-2.5 rounded-xl border border-rose-500/30 bg-slate-950 font-mono text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Corrected Amount Paid ($) *</label>
                  <input
                    type="number"
                    value={adjustmentAmount}
                    onChange={(e) => setAdjustmentAmount(e.target.value)}
                    min="0"
                    className="w-full text-xs p-2.5 rounded-xl border border-rose-500/30 bg-slate-950 font-mono text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Mandatory Audit Justification *</label>
                <textarea
                  value={adjustmentReason}
                  onChange={(e) => setAdjustmentReason(e.target.value)}
                  placeholder="e.g. Bank charge-back reconciliation, clerical duplicate entry correction, scholarship waiver deduction"
                  rows={3}
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/30 bg-slate-950 text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                  required
                />
              </div>
            </div>

            <div className="pt-3 border-t border-rose-500/20 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustmentModalRecord(null)}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjustmentSubmitting}
                className="px-4 py-2 text-xs font-medium text-white bg-amber-600 rounded-xl hover:bg-amber-500 disabled:opacity-50 transition-colors shadow-lg shadow-amber-950/60"
              >
                {adjustmentSubmitting ? 'Adjusting...' : 'Commit Audited Correction'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: TRANSACTION DETAILS & AUDIT TRAIL MODAL                          */}
      {/* ========================================================================= */}
      {historyModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-lg bg-[#160408] rounded-2xl shadow-2xl border border-rose-500/30 p-6 space-y-4 text-slate-100 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-rose-400" />
                <span>Financial Clearance & Audit Record</span>
              </h3>
              <button
                type="button"
                onClick={() => setHistoryModalRecord(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-rose-500/20 space-y-2 text-xs">
              <div className="flex justify-between items-center border-b border-rose-500/10 pb-2">
                <div>
                  <span className="font-bold text-white text-sm block">{historyModalRecord.studentName}</span>
                  <span className="text-rose-300 font-mono text-[11px]">Admission: {historyModalRecord.admissionNumber}</span>
                </div>
                <div className="text-right">
                  <span className="font-mono text-xs text-slate-300 block">{historyModalRecord.academicSession}</span>
                  <span className="text-rose-400 font-mono text-[11px]">{historyModalRecord.academicTerm}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
                <div className="p-2 rounded bg-slate-950">
                  <span className="text-slate-400 block text-[9px] uppercase">Billed Fee</span>
                  <span className="font-bold text-white">${historyModalRecord.totalSchoolFees}</span>
                </div>
                <div className="p-2 rounded bg-slate-950">
                  <span className="text-slate-400 block text-[9px] uppercase">Paid Sum</span>
                  <span className="font-bold text-emerald-400">${historyModalRecord.amountPaid}</span>
                </div>
                <div className="p-2 rounded bg-slate-950">
                  <span className="text-slate-400 block text-[9px] uppercase">Balance</span>
                  <span className="font-bold text-rose-400">${historyModalRecord.outstandingBalance}</span>
                </div>
              </div>

              <div className="pt-2 text-[11px] text-slate-300 space-y-1">
                <div>Receipt Number: <span className="font-mono text-white">{historyModalRecord.receiptNumber || 'None'}</span></div>
                <div>Transaction Reference: <span className="font-mono text-white">{historyModalRecord.referenceNumber || 'None'}</span></div>
                <div>Recorded By: <span className="font-mono text-rose-300">{historyModalRecord.recordingBursarName || historyModalRecord.recordingBursarId || 'Pending'}</span></div>
                <div>Verification Status: <span className="font-bold text-white">{historyModalRecord.isVerified ? 'VERIFIED' : 'UNVERIFIED'}</span></div>
              </div>
            </div>

            {/* Audit History Timeline */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Immutable Audit Trail
              </h4>
              <div className="space-y-2">
                {historyModalRecord.auditTrail.map((at) => (
                  <div key={at.id} className="p-2.5 rounded-xl bg-slate-950/80 border border-rose-500/15 text-xs space-y-1">
                    <div className="flex justify-between items-center text-[10px] font-mono text-slate-400">
                      <span className="text-rose-300 uppercase font-semibold">{at.action.replace('_', ' ')}</span>
                      <span>{at.timestamp.split('T')[0]} {at.timestamp.split('T')[1]?.substring(0, 5)}</span>
                    </div>
                    <div className="text-[11px] text-slate-300">{at.reason}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      Updated By: {at.bursarName} ({at.bursarId}) · Balance: ${at.newBalance}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-rose-500/20 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPrintableDoc({ kind: 'fee_receipt', feeRecord: historyModalRecord })}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-sky-200 bg-sky-950/70 border border-sky-400/40 rounded-xl hover:bg-sky-900/70 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryModalRecord(null)}
                className="px-4 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-xl hover:bg-rose-600 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: STUDENT DETAILS PROFILE (SIS)                                    */}
      {/* ========================================================================= */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#160408] rounded-2xl shadow-2xl border border-rose-500/30 p-6 space-y-5 text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-rose-500/20 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-slate-900 border border-rose-500/30 flex items-center justify-center text-xl font-bold text-rose-300 shadow-md">
                  {selectedStudent.photoUrl ? (
                    <img src={selectedStudent.photoUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                  ) : (
                    selectedStudent.fullName.charAt(0)
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-white">{selectedStudent.fullName}</h3>
                    {canEditStudentName && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditNameTarget(selectedStudent);
                          setEditNameValue(selectedStudent.fullName);
                          setEditNameError(null);
                        }}
                        className="px-2 py-0.5 text-[11px] rounded-lg bg-slate-900 border border-emerald-500/40 text-emerald-300 hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Edit Name
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-rose-400 font-mono">
                    Admission No: {selectedStudent.admissionNumber} · {selectedStudent.sectionCategory || 'Secondary'} Section
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedStudent(null)}
                className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-900/60 border border-rose-500/15">
                <span className="text-slate-400 block text-[10px] font-mono uppercase">Current Class</span>
                <span className="font-semibold text-white">{selectedStudent.gradeLevel}</span>
                <span className="text-slate-400 block text-[11px]">{selectedStudent.stream}</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/60 border border-rose-500/15">
                <span className="text-slate-400 block text-[10px] font-mono uppercase">Demographics</span>
                <span className="font-semibold text-white">{selectedStudent.gender}</span>
                <span className="text-slate-400 block text-[11px] font-mono">DOB: {selectedStudent.dateOfBirth}</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/60 border border-rose-500/15">
                <span className="text-slate-400 block text-[10px] font-mono uppercase">Academic Intake</span>
                <span className="font-semibold text-white">{selectedStudent.academicStartingYear || '2024/2025'}</span>
                <span className="text-slate-400 block text-[11px] font-mono">Admitted: {selectedStudent.admissionDate || selectedStudent.enrolledDate}</span>
              </div>
            </div>

            {/* Guardians Card */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Guardians & Emergency Contacts
              </h4>
              <div className="space-y-2">
                {selectedStudent.guardians && selectedStudent.guardians.length > 0 ? (
                  selectedStudent.guardians.map((g) => (
                    <div key={g.id} className="p-3 rounded-xl bg-slate-900/70 border border-rose-500/15 flex items-start justify-between text-xs">
                      <div>
                        <div className="font-semibold text-white flex items-center gap-2">
                          <span>{g.fullName}</span>
                          <span className="text-[10px] font-mono text-rose-300 px-1.5 py-0.2 rounded bg-rose-950 border border-rose-500/20">
                            {g.relationship}
                          </span>
                          {g.isEmergencyContact && (
                            <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-0.5">
                              <ShieldCheck className="w-3 h-3" /> Emergency
                            </span>
                          )}
                        </div>
                        <div className="text-slate-300 font-mono text-[11px] mt-0.5">
                          Phone: {g.phone} {g.alternativePhone ? `· Alt: ${g.alternativePhone}` : ''}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-3 rounded-xl bg-slate-900/70 border border-rose-500/15 text-xs text-slate-300">
                    <div className="font-semibold text-white">{selectedStudent.guardianName} (Primary)</div>
                    <div className="text-slate-400 font-mono text-[11px]">Phone: {selectedStudent.guardianPhone}</div>
                  </div>
                )}
              </div>
            </div>

            {/* Academic Prerequisites & Admission Clearance */}
            {selectedStudent.academicPrerequisites && (
              <div className="space-y-2" data-testid="student-profile-prerequisites">
                <h4 className="text-xs font-semibold text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> Academic Prerequisites & Clearance
                </h4>
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-rose-500/15 space-y-2.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <span className="text-slate-400 block text-[10px] font-mono uppercase">Entry Background</span>
                      <span className="font-medium text-white">
                        {selectedStudent.academicPrerequisites.isFirstTimeEntrant
                          ? 'First-Time Entrant'
                          : selectedStudent.academicPrerequisites.previousSchoolName || 'Prior School'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] font-mono uppercase">Last Completed Stage</span>
                      <span className="font-medium text-slate-200">
                        {selectedStudent.academicPrerequisites.lastCompletedClass || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] font-mono uppercase">TC / Prior Report</span>
                      <span className="font-mono text-slate-200">
                        {selectedStudent.academicPrerequisites.transferCertificateNumber || 'Exempt (First-Time)'}
                        {selectedStudent.academicPrerequisites.previousReportAverage !== undefined
                          ? ` · ${selectedStudent.academicPrerequisites.previousReportAverage}%`
                          : ''}
                      </span>
                    </div>
                  </div>

                  {selectedStudent.academicPrerequisites.prerequisiteSubjectClearance.length > 0 && (
                    <div className="text-[11px] text-emerald-300">
                      Cleared Subjects: {selectedStudent.academicPrerequisites.prerequisiteSubjectClearance.join(' · ')}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-4 text-[11px] text-slate-300 pt-1 border-t border-rose-500/10">
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Placement Assessment:{' '}
                      {selectedStudent.academicPrerequisites.placementAssessmentPassed ? 'Passed' : 'Pending'}
                    </span>
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Birth & Immunization:{' '}
                      {selectedStudent.academicPrerequisites.immunizationAndBirthCertVerified ? 'Verified' : 'Pending'}
                    </span>
                  </div>

                  {selectedStudent.academicPrerequisites.specialAcademicNotes && (
                    <div className="text-[11px] text-slate-400">
                      Notes: {selectedStudent.academicPrerequisites.specialAcademicNotes}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Academic Grades & Published CA/Exam Results */}
            <div className="space-y-2" data-testid="student-profile-grades">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" /> Academic Grades & Published Results
                </h4>
                {selectedStudentAcademic.publishedResults.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-500/35 text-amber-300">
                      Total GP: {Number(selectedStudentAcademic.totalGp ?? 0).toFixed(1)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-950/70 border border-rose-500/35 text-rose-300">
                      GPA: {Number(selectedStudentAcademic.overallGpa ?? 0).toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPrintableDoc({
                          kind: 'report_card',
                          studentName: selectedStudent.fullName,
                          admissionNumber: selectedStudent.admissionNumber,
                          classLevel: selectedStudent.gradeLevel,
                          stream: selectedStudent.stream,
                          academicSession:
                            activeTenant.configuration?.currentAcademicYear || '2026/2027',
                          academicTerm: 'Term 1',
                          results: selectedStudentAcademic.publishedResults,
                          totalGp: Number(selectedStudentAcademic.totalGp ?? 0),
                          overallGpa: Number(selectedStudentAcademic.overallGpa ?? 0),
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-sky-600/85 hover:bg-sky-500 text-white font-sans font-semibold cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Report Card</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-rose-500/15 bg-slate-900/50 overflow-hidden text-xs">
                {selectedStudentAcademic.loading ? (
                  <div className="p-4 text-center text-slate-400 text-xs">
                    Loading student grades...
                  </div>
                ) : selectedStudentAcademic.publishedResults.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-950 border-b border-rose-500/10 text-slate-400 text-[10px] uppercase font-mono">
                        <tr>
                          <th className="p-2">Subject</th>
                          <th className="p-2 text-center">CA 1</th>
                          <th className="p-2 text-center">CA 2</th>
                          <th className="p-2 text-center">Exam</th>
                          <th className="p-2 text-center">Total</th>
                          <th className="p-2 text-center">Grade</th>
                          <th className="p-2">Remark</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rose-500/10">
                        {selectedStudentAcademic.publishedResults.map((res) => (
                          <tr key={res.id}>
                            <td className="p-2">
                              <span className="font-mono text-rose-300 font-bold mr-1">{res.subjectCode}</span>
                              <span className="text-white font-medium">{res.subjectName}</span>
                            </td>
                            <td className="p-2 text-center font-mono">{res.ca1Score}</td>
                            <td className="p-2 text-center font-mono">{res.ca2Score}</td>
                            <td className="p-2 text-center font-mono text-amber-300">{res.examScore}</td>
                            <td className="p-2 text-center font-mono font-bold text-white">{res.totalScore}</td>
                            <td className="p-2 text-center font-mono font-bold text-emerald-300">{res.grade}</td>
                            <td className="p-2 text-slate-300">{res.gradeRemark}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 text-center text-slate-500 text-xs">
                    {selectedStudentAcademic.error || 'No published CA or examination grades recorded yet for this student.'}
                  </div>
                )}
              </div>
            </div>

            {/* Class Transfer History */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
                <ArrowRightLeft className="w-3.5 h-3.5" /> Class Transfer History
              </h4>
              <div className="rounded-xl border border-rose-500/15 bg-slate-900/50 overflow-hidden text-xs">
                {selectedStudent.transferHistory && selectedStudent.transferHistory.length > 0 ? (
                  <table className="w-full text-left">
                    <thead className="bg-slate-950 border-b border-rose-500/10 text-slate-400 text-[10px] uppercase font-mono">
                      <tr>
                        <th className="p-2">Transfer</th>
                        <th className="p-2">Date & Term</th>
                        <th className="p-2">Reason</th>
                        <th className="p-2 text-right">Authorized By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rose-500/10">
                      {selectedStudent.transferHistory.map((tr) => (
                        <tr key={tr.id}>
                          <td className="p-2 font-medium text-white">
                            {tr.fromGradeLevel} → <span className="text-rose-300">{tr.toGradeLevel}</span>
                          </td>
                          <td className="p-2 font-mono text-slate-300 text-[11px]">
                            {tr.effectiveDate} · {tr.academicTerm}
                          </td>
                          <td className="p-2 text-slate-400 text-[11px]">{tr.reason}</td>
                          <td className="p-2 text-right font-mono text-slate-400 text-[11px]">{tr.authorizedBy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-4 text-center text-slate-500 text-xs">
                    No class transfer events recorded. Student remains in initial intake class.
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-rose-500/20 flex items-center justify-between">
              {canEditStudent ? (
                <button
                  onClick={() => {
                    setTransferTarget(selectedStudent);
                    setTargetClass(selectedStudent.gradeLevel);
                    setTargetStream(selectedStudent.stream);
                    setSelectedStudent(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-rose-300 bg-slate-900 border border-rose-500/40 rounded-xl hover:bg-slate-800 transition-colors flex items-center gap-1.5"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer Class
                </button>
              ) : (
                <span />
              )}

              <button
                onClick={() => setSelectedStudent(null)}
                className="px-4 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-xl hover:bg-rose-600 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: CLASS TRANSFER MODAL                                             */}
      {/* ========================================================================= */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <form
            onSubmit={handleExecuteTransfer}
            className="w-full max-w-md bg-[#160408] rounded-2xl shadow-2xl border border-rose-500/30 p-6 space-y-4 text-slate-100"
          >
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-rose-400" />
                <span>Class Transfer Authorization</span>
              </h3>
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs p-3 rounded-xl bg-slate-900/70 border border-rose-500/15">
              <div className="font-semibold text-white">{transferTarget.fullName}</div>
              <div className="text-rose-300 font-mono">Admission: {transferTarget.admissionNumber}</div>
              <div className="text-slate-400 mt-1">
                Current: <span className="text-slate-200">{transferTarget.gradeLevel} · {transferTarget.stream}</span> ({transferTarget.sectionCategory})
              </div>
            </div>

            {transferError && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-300 text-xs">
                {transferError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">New Class Level *</label>
                <input
                  type="text"
                  value={targetClass}
                  onChange={(e) => setTargetClass(e.target.value)}
                  placeholder="e.g. SSS 2 (Grade 11)"
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/25 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">New Stream / Arm</label>
                <input
                  type="text"
                  value={targetStream}
                  onChange={(e) => setTargetStream(e.target.value)}
                  placeholder="e.g. Stream B or Science"
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/25 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Academic Term *</label>
                <select
                  value={transferTerm}
                  onChange={(e) => setTransferTerm(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/25 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                >
                  <option value="Term 1" className="bg-slate-950">Term 1</option>
                  <option value="Term 2" className="bg-slate-950">Term 2</option>
                  <option value="Term 3" className="bg-slate-950">Term 3</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Official Reason for Transfer *</label>
                <textarea
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="e.g. Academic progression assessment, stream balancing, or parental request"
                  rows={2}
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/25 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                  required
                />
              </div>
            </div>

            <div className="pt-3 border-t border-rose-500/20 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={transferLoading}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-700 rounded-xl hover:bg-rose-600 disabled:opacity-50 transition-colors"
              >
                {transferLoading ? 'Authorizing...' : 'Authorize Class Transfer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 6: STATUS CHANGE MODAL                                              */}
      {/* ========================================================================= */}
      {statusModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <form
            onSubmit={handleExecuteStatusChange}
            className="w-full max-w-sm bg-[#160408] rounded-2xl shadow-2xl border border-rose-500/30 p-6 space-y-4 text-slate-100"
          >
            <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
              <h3 className="text-sm font-semibold text-white">Update Enrollment Status</h3>
              <button
                type="button"
                onClick={() => setStatusModalTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs">
              <div className="font-semibold text-white">{statusModalTarget.fullName}</div>
              <div className="text-rose-300 font-mono">Admission: {statusModalTarget.admissionNumber}</div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">New Status *</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as StudentStatus)}
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/25 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                >
                  <option value="active" className="bg-slate-950">Active</option>
                  <option value="graduated" className="bg-slate-950">Graduated</option>
                  <option value="transferred" className="bg-slate-950">Transferred</option>
                  <option value="suspended" className="bg-slate-950">Suspended</option>
                  <option value="withdrawn" className="bg-slate-950">Withdrawn</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Status Note / Reason</label>
                <input
                  type="text"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="e.g. End of secondary school cycle"
                  className="w-full text-xs p-2.5 rounded-xl border border-rose-500/25 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-rose-400"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-rose-500/20 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusModalTarget(null)}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={statusLoading}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-700 rounded-xl hover:bg-rose-600 disabled:opacity-50 transition-colors"
              >
                {statusLoading ? 'Updating...' : 'Update Status'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 7: EDIT STUDENT NAME MODAL                                          */}
      {/* ========================================================================= */}
      {editNameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <form
            onSubmit={handleSaveStudentName}
            className="w-full max-w-md bg-[#160408] rounded-2xl shadow-2xl border border-emerald-500/35 p-6 space-y-4 text-slate-100"
          >
            <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-400" />
                <span>Edit Student Name</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditNameTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs p-3 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1">
              <div className="text-slate-400">
                Admission No: <span className="font-mono text-rose-300 font-semibold">{editNameTarget.admissionNumber}</span>
              </div>
              <div className="text-slate-400">
                Class: <span className="text-slate-200">{editNameTarget.gradeLevel} ({editNameTarget.stream})</span>
              </div>
            </div>

            {editNameError && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs">
                {editNameError}
              </div>
            )}

            <div className="space-y-2 text-xs">
              <label htmlFor="edit-student-fullname" className="block text-xs font-medium text-slate-300">
                Student Full Name *
              </label>
              <input
                id="edit-student-fullname"
                type="text"
                required
                minLength={2}
                value={editNameValue}
                onChange={(e) => setEditNameValue(e.target.value)}
                placeholder="Enter corrected full name"
                className="w-full text-xs p-2.5 rounded-xl border border-emerald-500/35 bg-slate-900/90 text-white focus:outline-none focus:ring-1 focus:ring-emerald-400"
              />
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditNameTarget(null)}
                className="px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editNameSaving}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-xl hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {editNameSaving ? 'Saving...' : 'Save Student Name'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 8: DELETE STUDENT REGISTRATION CONFIRMATION (SCHOOL ADMIN ONLY)     */}
      {/* ========================================================================= */}
      {deleteStudentTarget && canDeleteStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete Student Registration"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md bg-[#160408] rounded-2xl shadow-2xl border border-rose-500/45 p-6 space-y-4 text-slate-100">
            <div className="flex items-center justify-between border-b border-rose-500/25 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-400" />
                <span>Delete Student Registration</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeleteStudentTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-rose-500/25 text-xs space-y-1">
              <div className="font-semibold text-white">{deleteStudentTarget.fullName}</div>
              <div className="text-rose-300 font-mono">
                Registration / Admission No: {deleteStudentTarget.admissionNumber}
              </div>
              <div className="text-slate-400">
                {deleteStudentTarget.gradeLevel} · {deleteStudentTarget.stream}
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Confirm permanent deletion of this student registration from{' '}
              <strong className="text-white">{activeTenant.name}</strong>. The student&apos;s portal login credential will also be revoked.
            </p>

            {deleteStudentError && (
              <div className="p-3 rounded-xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs">
                {deleteStudentError}
              </div>
            )}

            <div className="pt-3 border-t border-rose-500/20 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteStudentTarget(null)}
                className="px-3.5 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteStudentLoading}
                onClick={handleConfirmDeleteStudent}
                data-testid="confirm-delete-student-btn"
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-700 rounded-xl hover:bg-rose-600 disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleteStudentLoading ? 'Deleting...' : 'Delete Student'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ========================================================================= */}
      {/* MODAL 9: END-OF-SESSION BULK CLASS PROMOTION & GRADUATION                 */}
      {/* ========================================================================= */}
      {showPromoteModal && canPromoteStudents && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bulk Class Promotion"
          data-testid="bulk-promotion-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
        >
          <form
            onSubmit={handleExecuteBulkPromotion}
            className="w-full max-w-lg bg-[#0d161b] rounded-2xl shadow-2xl border border-emerald-500/40 p-6 space-y-4 text-slate-100 max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-emerald-500/25 pb-3 shrink-0">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-emerald-400" />
                <span>{t('promoteClass')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPromoteModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs shrink-0">
              <div>
                <label className="block text-slate-300 mb-1">Current Class</label>
                <select
                  value={promoteSourceClass}
                  onChange={(e) => handlePromoteSourceChange(e.target.value)}
                  data-testid="promote-source-class-select"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
                >
                  {promotionClassOptions.map((cls) => (
                    <option key={cls} value={cls} className="bg-slate-950">
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Promote / Graduate To</label>
                <select
                  value={promoteTargetClass}
                  onChange={(e) => setPromoteTargetClass(e.target.value)}
                  data-testid="promote-target-class-select"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
                >
                  {promotionClassOptions
                    .filter((cls) => cls !== promoteSourceClass)
                    .map((cls) => (
                      <option key={cls} value={cls} className="bg-slate-950">
                        Promote to {cls}
                      </option>
                    ))}
                  <option value="GRADUATE" className="bg-slate-950 text-amber-300">
                    GRADUATE (Move to Graduation List)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Academic Session</label>
                <input
                  type="text"
                  value={promoteAcademicYear}
                  onChange={(e) => setPromoteAcademicYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-emerald-400"
                />
              </div>

              {promoteTargetClass !== 'GRADUATE' && (
                <div>
                  <label className="block text-slate-300 mb-1">Arm / Stream (Optional)</label>
                  <input
                    type="text"
                    value={promoteTargetStream}
                    onChange={(e) => setPromoteTargetStream(e.target.value)}
                    placeholder="Keep current arm"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs pt-1 shrink-0">
              <span className="text-slate-300">
                Students in <strong className="text-white">{promoteSourceClass || 'Class'}</strong>:{' '}
                <span className="font-mono text-emerald-300 font-bold tabular-nums">
                  {promoteSelectedIds.length} / {studentsInPromoteSource.length}
                </span>{' '}
                selected
              </span>
              {studentsInPromoteSource.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setPromoteSelectedIds(
                      promoteSelectedIds.length === studentsInPromoteSource.length
                        ? []
                        : studentsInPromoteSource.map((s) => s.id)
                    )
                  }
                  className="text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                >
                  {promoteSelectedIds.length === studentsInPromoteSource.length
                    ? 'Clear All'
                    : 'Select All'}
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto border border-slate-800 rounded-xl bg-slate-950/70 divide-y divide-slate-800/70 min-h-[140px]">
              {studentsInPromoteSource.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No active students enrolled in {promoteSourceClass || 'this class'}.
                </div>
              ) : (
                studentsInPromoteSource.map((stu) => {
                  const checked = promoteSelectedIds.includes(stu.id);
                  return (
                    <label
                      key={stu.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-900/60 cursor-pointer text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePromoteStudent(stu.id)}
                          className="accent-emerald-500 w-3.5 h-3.5"
                        />
                        <span className="font-semibold text-white truncate">{stu.fullName}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                        {stu.admissionNumber} · {stu.stream}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            {promoteError && (
              <div className="p-2.5 rounded-xl bg-rose-950/75 border border-rose-500/45 text-rose-200 text-xs shrink-0">
                {promoteError}
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowPromoteModal(false)}
                className="px-3.5 py-2 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={promoteLoading || promoteSelectedIds.length === 0}
                data-testid="confirm-bulk-promotion-btn"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>
                  {promoteLoading
                    ? 'Processing...'
                    : promoteTargetClass === 'GRADUATE'
                    ? `Graduate (${promoteSelectedIds.length})`
                    : `Promote (${promoteSelectedIds.length})`}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      <OfficialDocumentModal
        document={printableDoc}
        school={activeTenant}
        onClose={() => setPrintableDoc(null)}
      />

      <OnlinePaymentModal
        feeRecord={onlineCheckoutRecord}
        schoolName={activeTenant.name}
        defaultEmail={userSession?.email}
        defaultPhone={userSession?.phone}
        onClose={() => setOnlineCheckoutRecord(null)}
        onPaymentVerified={(updated) => {
          setFeeSuccessMessage(
            `Online gateway payment verified for ${updated.studentName} (${updated.receiptNumber || 'Receipt Issued'}).`
          );
          setPrintableDoc({ kind: 'fee_receipt', feeRecord: updated });
          void loadFeeRegister();
        }}
      />
    </div>
  );
};
