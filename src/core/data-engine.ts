/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 5: Central Data Engine
 * Centralized Data Ownership & Inter-Module Event Bus
 */

import { DatabaseAbstractionLayer } from './database-layer';
import { DEFAULT_INITIAL_PASSWORD, universalIdentityEngine } from './identity-engine';
import {
  AcademicTerm,
  AcademicYearSession,
  CommunicationLog,
  PaymentRecord,
  StudentRecord,
  TeacherRecord,
  TenantId,
  UserSession,
} from './types';

type EventCallback = (payload: any) => void;

export class CentralDataEngine {
  private static instance: CentralDataEngine | null = null;
  private dal: DatabaseAbstractionLayer;
  private eventBus: Map<string, Set<EventCallback>> = new Map();
  private cacheInitialized: Set<TenantId> = new Set();

  private studentsCache: Map<TenantId, StudentRecord[]> = new Map();
  private teachersCache: Map<TenantId, TeacherRecord[]> = new Map();
  private paymentsCache: Map<TenantId, PaymentRecord[]> = new Map();
  private termsCache: Map<TenantId, AcademicTerm[]> = new Map();
  private yearSessionsCache: Map<TenantId, AcademicYearSession[]> = new Map();
  private communicationsCache: Map<TenantId, CommunicationLog[]> = new Map();

  private constructor() {
    this.dal = DatabaseAbstractionLayer.getInstance();
  }

  public static getInstance(): CentralDataEngine {
    if (!CentralDataEngine.instance) {
      CentralDataEngine.instance = new CentralDataEngine();
    }
    return CentralDataEngine.instance;
  }

  public static deriveTenantPrefix(tenantId: string): string {
    if (tenantId === 'apex-high') return 'AAH';
    if (tenantId === 'beacon-prep') return 'BPS';
    if (tenantId === 'st-jude') return 'SJG';
    const parts = tenantId.split(/[^a-zA-Z0-9]+/).filter(Boolean);
    if (parts.length >= 2) {
      const initials = parts.map((p) => p[0]).join('').toUpperCase().slice(0, 4);
      if (initials.length >= 2) return initials;
    }
    const clean = tenantId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    return (clean.slice(0, 3) || 'SCH').padEnd(3, 'X');
  }

  /**
   * Initializes baseline records for a school tenant if not previously persisted.
   */
  public async initializeTenantData(tenantId: TenantId): Promise<void> {
    if (this.cacheInitialized.has(tenantId)) return;

    // Load or seed Students
    let students = await this.dal.getCollection<StudentRecord>(tenantId, 'students');
    if (!students || students.length === 0) {
      students = this.generateInitialStudents(tenantId);
      await this.dal.saveCollection(tenantId, 'students', students);
    }
    this.studentsCache.set(tenantId, students);

    // Load or seed Teachers
    let teachers = await this.dal.getCollection<TeacherRecord>(tenantId, 'teachers');
    if (!teachers || teachers.length === 0) {
      teachers = this.generateInitialTeachers(tenantId);
      await this.dal.saveCollection(tenantId, 'teachers', teachers);
    }
    this.teachersCache.set(tenantId, teachers);

    // Load or seed Payments (Permanent Ledger)
    let payments = await this.dal.getCollection<PaymentRecord>(tenantId, 'payment_history');
    if (!payments || payments.length === 0) {
      payments = this.generateInitialPayments(tenantId, students);
      await this.dal.saveCollection(tenantId, 'payment_history', payments);
    }
    this.paymentsCache.set(tenantId, payments);

    // Load or seed Academic Terms
    let terms = await this.dal.getCollection<AcademicTerm>(tenantId, 'terms');
    if (!terms || terms.length === 0) {
      terms = this.generateInitialTerms(tenantId);
      await this.dal.saveCollection(tenantId, 'terms', terms);
    }
    this.termsCache.set(tenantId, terms);

    // Load or seed Academic Year Sessions
    let yearSessions = await this.dal.getCollection<AcademicYearSession>(tenantId, 'academic_year_sessions');
    if (!yearSessions || yearSessions.length === 0) {
      yearSessions = this.generateInitialYearSessions(tenantId);
      await this.dal.saveCollection(tenantId, 'academic_year_sessions', yearSessions);
    }
    this.yearSessionsCache.set(tenantId, yearSessions);

    // Load or seed Communications
    let comms = await this.dal.getCollection<CommunicationLog>(tenantId, 'communications');
    if (!comms || comms.length === 0) {
      comms = this.generateInitialCommunications(tenantId);
      await this.dal.saveCollection(tenantId, 'communications', comms);
    }
    this.communicationsCache.set(tenantId, comms);

    this.cacheInitialized.add(tenantId);
  }

  // --- Student Records (Centralized Ownership) ---

  public async getStudents(tenantId: TenantId): Promise<StudentRecord[]> {
    await this.initializeTenantData(tenantId);
    return this.studentsCache.get(tenantId) || [];
  }

  public async addStudent(tenantId: TenantId, studentData: Omit<StudentRecord, 'id' | 'tenantId'>): Promise<StudentRecord> {
    await this.initializeTenantData(tenantId);
    const existing = this.studentsCache.get(tenantId) || [];

    // Rule: Do not create duplicate student records
    const isDuplicateAdmission = existing.some(
      (s) => s.admissionNumber.toLowerCase() === studentData.admissionNumber.trim().toLowerCase()
    );
    if (isDuplicateAdmission) {
      throw new Error(`Duplicate Record Error: Student with admission number '${studentData.admissionNumber}' already exists in this school.`);
    }

    if (studentData.nationalIdNumber) {
      const isDuplicateNID = existing.some(
        (s) => s.nationalIdNumber && s.nationalIdNumber.toLowerCase() === studentData.nationalIdNumber?.trim().toLowerCase()
      );
      if (isDuplicateNID) {
        throw new Error(`Duplicate Record Error: Student with national ID '${studentData.nationalIdNumber}' already exists.`);
      }
    }

    const providedId = (studentData as Partial<StudentRecord>).id;
    const newStudent: StudentRecord = {
      ...studentData,
      id: providedId || `stu-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      tenantId,
    };

    const updated = [newStudent, ...existing];
    this.studentsCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'students', updated);

    this.emit('student:created', { tenantId, student: newStudent });
    return newStudent;
  }

  public async deleteStudent(tenantId: TenantId, studentId: string): Promise<boolean> {
    await this.initializeTenantData(tenantId);
    const list = this.studentsCache.get(tenantId) || [];
    const target = list.find((s) => s.id === studentId);
    if (!target) {
      return false;
    }
    const updated = list.filter((s) => s.id !== studentId);
    this.studentsCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'students', updated);
    this.emit('student:deleted', { tenantId, studentId, student: target });
    return true;
  }

  public async updateStudent(tenantId: TenantId, studentId: string, partial: Partial<StudentRecord>): Promise<StudentRecord> {
    await this.initializeTenantData(tenantId);
    const list = this.studentsCache.get(tenantId) || [];
    const index = list.findIndex((s) => s.id === studentId);
    if (index === -1) {
      throw new Error(`Student with id '${studentId}' not found.`);
    }

    const updatedStudent: StudentRecord = {
      ...list[index],
      ...partial,
      id: studentId,
      tenantId, // Immutable tenant boundary
    };

    list[index] = updatedStudent;
    this.studentsCache.set(tenantId, [...list]);
    await this.dal.saveCollection(tenantId, 'students', list);

    this.emit('student:updated', { tenantId, student: updatedStudent });
    return updatedStudent;
  }

  // --- Teacher Records (Centralized Ownership) ---

  public async getTeachers(tenantId: TenantId): Promise<TeacherRecord[]> {
    await this.initializeTenantData(tenantId);
    return this.teachersCache.get(tenantId) || [];
  }

  public async generateNextTeacherId(tenantId: TenantId): Promise<string> {
    await this.initializeTenantData(tenantId);
    const existing = this.teachersCache.get(tenantId) || [];
    const schoolTeacherIds = existing.map((t) => t.staffId).filter(Boolean);
    let schoolName = tenantId;
    try {
      const { MultiTenantEngine } = await import('./tenant-engine');
      schoolName = MultiTenantEngine.getInstance().getTenant(tenantId)?.name || tenantId;
    } catch {
      // ignore fallback
    }
    return universalIdentityEngine.peekNextTeacherId(
      schoolTeacherIds,
      new Date().getFullYear(),
      tenantId,
      schoolName
    );
  }

  public async addTeacher(
    tenantId: TenantId,
    teacherData: Omit<TeacherRecord, 'id' | 'tenantId' | 'staffId'> & { staffId?: string },
    _customCredentials?: { username?: string; password?: string }
  ): Promise<TeacherRecord> {
    await this.initializeTenantData(tenantId);
    const existing = this.teachersCache.get(tenantId) || [];

    let schoolName = tenantId;
    try {
      const { MultiTenantEngine } = await import('./tenant-engine');
      schoolName = MultiTenantEngine.getInstance().getTenant(tenantId)?.name || tenantId;
    } catch {
      // ignore fallback
    }

    const activation = universalIdentityEngine.getActivationSettings(tenantId, schoolName);
    if (!activation.teacherRegistrationEnabled) {
      throw new Error('Teacher Registration Disabled: Activate teacher registration in School Admin controls before adding staff.');
    }

    const emailDuplicate = existing.some(
      (t) => t.email.toLowerCase() === teacherData.email.trim().toLowerCase()
    );
    if (emailDuplicate) {
      throw new Error(`Duplicate Record Error: Teacher with email '${teacherData.email}' already exists.`);
    }

    const providedStaffId = (teacherData.staffId || '').trim();
    const canReuseServerStaffId =
      /^[A-Z0-9][A-Z0-9-]{1,15}-\d{4}-\d{3,}$/i.test(providedStaffId) &&
      !existing.some((t) => t.staffId.toUpperCase() === providedStaffId.toUpperCase());

    const cleanStaffId = canReuseServerStaffId
      ? providedStaffId
      : await universalIdentityEngine.allocateNextTeacherId(
          async () => existing.map((t) => t.staffId).filter(Boolean),
          new Date().getFullYear(),
          tenantId,
          schoolName
        );

    const newTeacher: TeacherRecord = {
      ...(teacherData as Omit<TeacherRecord, 'id' | 'tenantId'>),
      staffId: cleanStaffId,
      id: (teacherData as Partial<TeacherRecord>).id || `tch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      tenantId,
    };

    // Teacher logs in strictly with their generated Staff-YEAR-001 Teacher ID and default password policy
    newTeacher.generatedCredentials = {
      identifier: cleanStaffId,
      username: cleanStaffId,
      email: newTeacher.email,
      defaultPasswordApplied: true,
      credentialPolicy: 'Initial login uses generated Teacher ID and standard default onboarding password.',
      role: 'teacher',
      staffId: cleanStaffId,
      tenantId,
      createdAt: new Date().toISOString(),
    };

    try {
      const { AuthenticationEngine } = await import('./auth-engine');
      const auth = AuthenticationEngine.getInstance();
      await auth.registerUserWithCredential(
        {
          id: `usr-${newTeacher.id}`,
          username: cleanStaffId,
          staffId: cleanStaffId,
          email: newTeacher.email,
          fullName: newTeacher.fullName,
          role: 'teacher',
          allowedTenantIds: [tenantId],
          assignedGrades: newTeacher.assignedGrades,
          isActive: true,
          isTemporary: true,
          requiresPasswordChange: false,
        },
        DEFAULT_INITIAL_PASSWORD
      );
    } catch (e) {
      // offline/fallback
    }

    const updated = [newTeacher, ...existing];
    this.teachersCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'teachers', updated);

    this.emit('teacher:created', { tenantId, teacher: newTeacher });
    return newTeacher;
  }

  // --- Payment History (Permanent & Immutable) ---

  public async getPayments(tenantId: TenantId): Promise<PaymentRecord[]> {
    await this.initializeTenantData(tenantId);
    return this.paymentsCache.get(tenantId) || [];
  }

  public async recordPayment(tenantId: TenantId, paymentData: Omit<PaymentRecord, 'id' | 'tenantId'>): Promise<PaymentRecord> {
    await this.initializeTenantData(tenantId);
    const existing = this.paymentsCache.get(tenantId) || [];

    const newPayment: PaymentRecord = {
      ...paymentData,
      id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      tenantId,
    };

    const updated = [newPayment, ...existing];
    this.paymentsCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'payment_history', updated);

    // Update student's tuition paid in central student record
    const studentList = this.studentsCache.get(tenantId) || [];
    const student = studentList.find((s) => s.id === paymentData.studentId);
    if (student) {
      await this.updateStudent(tenantId, student.id, {
        totalTuitionPaid: student.totalTuitionPaid + paymentData.amount,
      });
    }

    this.emit('payment:recorded', { tenantId, payment: newPayment });
    return newPayment;
  }

  // --- Terms ---

  public async getTerms(tenantId: TenantId): Promise<AcademicTerm[]> {
    await this.initializeTenantData(tenantId);
    return this.termsCache.get(tenantId) || [];
  }

  public async getActiveTerm(tenantId: TenantId): Promise<AcademicTerm | undefined> {
    const terms = await this.getTerms(tenantId);
    return terms.find((t) => t.isCurrent) || terms[0];
  }

  // --- Academic Year Sessions (School Admin Controlled) ---

  public async getAcademicYearSessions(tenantId: TenantId): Promise<AcademicYearSession[]> {
    await this.initializeTenantData(tenantId);
    return this.yearSessionsCache.get(tenantId) || [];
  }

  public async addAcademicYearSession(
    tenantId: TenantId,
    data: {
      yearLabel: string;
      startDate: string;
      endDate: string;
      isCurrent?: boolean;
      createDefaultTerms?: boolean;
    },
    actorSession: UserSession | null
  ): Promise<{ success: boolean; session?: AcademicYearSession; termsCreated?: AcademicTerm[]; error?: string }> {
    if (!actorSession || actorSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only authorized School Administrators can create new academic year sessions.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: School Admin is not authorized for school '${tenantId}'.`,
      };
    }

    const yearLabel = data.yearLabel.trim();
    if (!yearLabel || yearLabel.length < 4) {
      return { success: false, error: 'Validation Error: Academic year session label (e.g. 2027/2028) is required.' };
    }
    if (!data.startDate || !data.endDate || data.endDate <= data.startDate) {
      return { success: false, error: 'Validation Error: Session closing date must be after start date.' };
    }

    await this.initializeTenantData(tenantId);
    const existingSessions = this.yearSessionsCache.get(tenantId) || [];
    if (existingSessions.some((s) => s.yearLabel.toLowerCase() === yearLabel.toLowerCase())) {
      return { success: false, error: `Duplicate Session: Academic year '${yearLabel}' already exists.` };
    }

    const isCurrent = Boolean(data.isCurrent);
    const normalizedExisting = isCurrent
      ? existingSessions.map((s) => ({
          ...s,
          isCurrent: false,
          status: s.status === 'active' ? ('concluded' as const) : s.status,
        }))
      : existingSessions;

    const newYearSession: AcademicYearSession = {
      id: `yr-${tenantId}-${yearLabel.replace(/[^a-zA-Z0-9]/g, '-')}-${Date.now().toString(36)}`,
      tenantId,
      yearLabel,
      startDate: data.startDate,
      endDate: data.endDate,
      isCurrent,
      status: isCurrent ? 'active' : 'upcoming',
      createdBy: actorSession.fullName,
      createdAt: new Date().toISOString(),
    };

    const updatedSessions = [newYearSession, ...normalizedExisting];
    this.yearSessionsCache.set(tenantId, updatedSessions);
    await this.dal.saveCollection(tenantId, 'academic_year_sessions', updatedSessions);

    const termsCreated: AcademicTerm[] = [];
    if (data.createDefaultTerms !== false) {
      const existingTerms = this.termsCache.get(tenantId) || [];
      const baseTerms = isCurrent
        ? existingTerms.map((t) => ({
            ...t,
            isCurrent: false,
            status: t.status === 'in_session' ? ('concluded' as const) : t.status,
          }))
        : existingTerms;

      const startMs = new Date(data.startDate).getTime();
      const endMs = new Date(data.endDate).getTime();
      const span = Math.max(30 * 86400000, endMs - startMs);
      const t1End = new Date(startMs + Math.floor(span * 0.32)).toISOString().split('T')[0];
      const t2Start = new Date(startMs + Math.floor(span * 0.35)).toISOString().split('T')[0];
      const t2End = new Date(startMs + Math.floor(span * 0.67)).toISOString().split('T')[0];
      const t3Start = new Date(startMs + Math.floor(span * 0.7)).toISOString().split('T')[0];

      const slug = yearLabel.replace(/[^a-zA-Z0-9]/g, '');
      const generated: AcademicTerm[] = [
        {
          id: `term-${tenantId}-${slug}-1`,
          tenantId,
          name: `First Term (${yearLabel})`,
          academicYear: yearLabel,
          startDate: data.startDate,
          endDate: t1End,
          isCurrent,
          totalInstructionalDays: 82,
          status: isCurrent ? 'in_session' : 'upcoming',
        },
        {
          id: `term-${tenantId}-${slug}-2`,
          tenantId,
          name: `Second Term (${yearLabel})`,
          academicYear: yearLabel,
          startDate: t2Start,
          endDate: t2End,
          isCurrent: false,
          totalInstructionalDays: 80,
          status: 'upcoming',
        },
        {
          id: `term-${tenantId}-${slug}-3`,
          tenantId,
          name: `Third Term (${yearLabel})`,
          academicYear: yearLabel,
          startDate: t3Start,
          endDate: data.endDate,
          isCurrent: false,
          totalInstructionalDays: 78,
          status: 'upcoming',
        },
      ];
      termsCreated.push(...generated);
      const mergedTerms = [...generated, ...baseTerms];
      this.termsCache.set(tenantId, mergedTerms);
      await this.dal.saveCollection(tenantId, 'terms', mergedTerms);
    }

    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const csrfMatch = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
        const csrfToken = csrfMatch ? decodeURIComponent(csrfMatch[1]) : '';
        await fetch('/api/academic/year-sessions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
          },
          credentials: 'include',
          body: JSON.stringify({
            tenantId,
            yearLabel,
            startDate: data.startDate,
            endDate: data.endDate,
            isCurrent,
            createDefaultTerms: data.createDefaultTerms !== false,
          }),
        });
      } catch {
        // Offline fallback
      }
    }

    this.emit('academic:year_session_added', { tenantId, session: newYearSession, termsCreated });
    this.emit('terms:updated', { tenantId, terms: this.termsCache.get(tenantId) || [] });

    return { success: true, session: newYearSession, termsCreated };
  }

  // --- Communications ---

  public async getCommunications(tenantId: TenantId): Promise<CommunicationLog[]> {
    await this.initializeTenantData(tenantId);
    return this.communicationsCache.get(tenantId) || [];
  }

  public async sendCommunication(tenantId: TenantId, commData: Omit<CommunicationLog, 'id' | 'tenantId'>): Promise<CommunicationLog> {
    await this.initializeTenantData(tenantId);
    const existing = this.communicationsCache.get(tenantId) || [];

    const newComm: CommunicationLog = {
      ...commData,
      id: `comm-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      tenantId,
    };

    const updated = [newComm, ...existing];
    this.communicationsCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'communications', updated);

    this.emit('communication:sent', { tenantId, communication: newComm });
    return newComm;
  }

  // --- Inter-Module Event Bus ---

  public on(event: string, callback: EventCallback): () => void {
    if (!this.eventBus.has(event)) {
      this.eventBus.set(event, new Set());
    }
    this.eventBus.get(event)!.add(callback);
    return () => this.off(event, callback);
  }

  public off(event: string, callback: EventCallback): void {
    const listeners = this.eventBus.get(event);
    if (listeners) {
      listeners.delete(callback);
    }
  }

  public emit(event: string, payload: any): void {
    const listeners = this.eventBus.get(event);
    if (listeners) {
      for (const cb of listeners) {
        try {
          cb(payload);
        } catch (e) {
          console.error(`[CentralDataEngine EventBus] Error in listener for '${event}'`, e);
        }
      }
    }
  }

  // --- Baseline Seed Generator for Multi-Tenant Isolation Verification ---

  private generateInitialStudents(tenantId: TenantId): StudentRecord[] {
    const prefix = CentralDataEngine.deriveTenantPrefix(tenantId);
    return [
      {
        id: `stu-${prefix}-101`,
        tenantId,
        admissionNumber: `${prefix}-2024-001`,
        nationalIdNumber: `NID-${prefix}-9801`,
        fullName: tenantId === 'apex-high' ? 'Amara Okafor' : tenantId === 'beacon-prep' ? 'Liam Chen' : 'Julianne Vance',
        gender: 'Female',
        dateOfBirth: '2008-05-14',
        gradeLevel: 'Grade 12',
        stream: 'Science Stream A',
        guardianName: 'Dr. Joseph Okafor',
        guardianPhone: '+1 (555) 789-0123',
        guardianEmail: 'j.okafor@example.com',
        status: 'active',
        enrolledDate: '2022-09-01',
        totalTuitionDue: 3600,
        totalTuitionPaid: 3600,
      },
      {
        id: `stu-${prefix}-102`,
        tenantId,
        admissionNumber: `${prefix}-2024-002`,
        nationalIdNumber: `NID-${prefix}-9802`,
        fullName: tenantId === 'apex-high' ? 'Marcus Sterling' : tenantId === 'beacon-prep' ? 'Sophia Martinez' : 'Arthur Pendelton',
        gender: 'Male',
        dateOfBirth: '2008-11-20',
        gradeLevel: 'Grade 12',
        stream: 'Science Stream B',
        guardianName: 'Claire Sterling',
        guardianPhone: '+1 (555) 890-1234',
        guardianEmail: 'c.sterling@example.com',
        status: 'active',
        enrolledDate: '2022-09-01',
        totalTuitionDue: 3600,
        totalTuitionPaid: 2400,
      },
      {
        id: `stu-${prefix}-103`,
        tenantId,
        admissionNumber: `${prefix}-2023-088`,
        fullName: tenantId === 'apex-high' ? 'Chloe Danvers' : tenantId === 'beacon-prep' ? 'Zane Al-Mansoor' : 'Beatrice Montgomery',
        gender: 'Female',
        dateOfBirth: '2007-02-18',
        gradeLevel: 'Class of 2025',
        stream: 'Humanities & Arts',
        guardianName: 'Robert Danvers',
        guardianPhone: '+1 (555) 901-2345',
        guardianEmail: 'r.danvers@example.com',
        status: 'graduated',
        enrolledDate: '2021-09-01',
        graduatedDate: '2025-06-28',
        totalTuitionDue: 3200,
        totalTuitionPaid: 3200,
      },
      {
        id: `stu-${prefix}-104`,
        tenantId,
        admissionNumber: `${prefix}-2025-015`,
        fullName: tenantId === 'apex-high' ? 'David Nnamdi' : tenantId === 'beacon-prep' ? 'Elena Rostova' : 'Sebastian Thorne',
        gender: 'Male',
        dateOfBirth: '2010-08-09',
        gradeLevel: 'Grade 10',
        sectionCategory: 'Secondary',
        stream: 'General Studies',
        guardianName: 'Ngozi Nnamdi',
        guardianPhone: '+1 (555) 432-1098',
        guardianEmail: 'n.nnamdi@example.com',
        status: 'active',
        enrolledDate: '2024-09-01',
        totalTuitionDue: 3000,
        totalTuitionPaid: 1500,
      },
      {
        id: `stu-${prefix}-nur-01`,
        tenantId,
        admissionNumber: `${prefix}-NUR-2026-001`,
        fullName: 'Zainab Kabir',
        gender: 'Female',
        dateOfBirth: '2022-03-14',
        gradeLevel: 'Nursery 2',
        sectionCategory: 'Nursery',
        stream: 'Butterflies',
        guardianName: 'Hauwa Kabir',
        guardianPhone: '+1 (555) 321-7654',
        guardianEmail: 'h.kabir@example.com',
        status: 'active',
        enrolledDate: '2026-01-10',
        totalTuitionDue: 2200,
        totalTuitionPaid: 2200,
      },
      {
        id: `stu-${prefix}-pri-01`,
        tenantId,
        admissionNumber: `${prefix}-PRI-2025-042`,
        fullName: 'Tariq Al-Mansoor',
        gender: 'Male',
        dateOfBirth: '2016-11-05',
        gradeLevel: 'Primary 4',
        sectionCategory: 'Primary',
        stream: 'Emerald Stream',
        guardianName: 'Farida Al-Mansoor',
        guardianPhone: '+1 (555) 987-6543',
        guardianEmail: 'f.mansoor@example.com',
        status: 'active',
        enrolledDate: '2025-09-01',
        totalTuitionDue: 2800,
        totalTuitionPaid: 2800,
      },
    ];
  }

  private generateInitialTeachers(tenantId: TenantId): TeacherRecord[] {
    const prefix = CentralDataEngine.deriveTenantPrefix(tenantId);
    return [
      {
        id: `tch-${prefix}-01`,
        tenantId,
        staffId: `STAFF-${prefix}-01`,
        fullName: tenantId === 'apex-high' ? 'Dr. Sarah Al-Hassan' : 'Prof. Thomas Wright',
        email: `s.alhassan@${tenantId}.edu`,
        phone: '+1 (555) 678-9012',
        specialization: 'Advanced Physics & Robotics',
        assignedGrades: ['Grade 11', 'Grade 12'],
        status: 'active',
        hiredDate: '2018-08-15',
      },
      {
        id: `tch-${prefix}-02`,
        tenantId,
        staffId: `STAFF-${prefix}-02`,
        fullName: tenantId === 'apex-high' ? 'Kwame Mensah, M.Ed' : 'Miriam Cohen, B.Sc',
        email: `k.mensah@${tenantId}.edu`,
        phone: '+1 (555) 789-0124',
        specialization: 'Pure Mathematics & Calculus',
        assignedGrades: ['Grade 10', 'Grade 12'],
        status: 'active',
        hiredDate: '2020-01-10',
      },
      {
        id: `tch-${prefix}-03`,
        tenantId,
        staffId: `STAFF-${prefix}-03`,
        fullName: 'Helena Bergstrom',
        email: `h.bergstrom@${tenantId}.edu`,
        phone: '+1 (555) 890-1235',
        specialization: 'World Literature & Rhetoric',
        assignedGrades: ['Grade 10', 'Grade 11'],
        status: 'active',
        hiredDate: '2021-09-01',
      },
    ];
  }

  private generateInitialPayments(tenantId: TenantId, students: StudentRecord[]): PaymentRecord[] {
    return [
      {
        id: `pay-${tenantId}-001`,
        tenantId,
        studentId: students[0].id,
        studentAdmissionNo: students[0].admissionNumber,
        studentName: students[0].fullName,
        amount: 3600,
        paymentDate: '2026-01-15T10:30:00Z',
        paymentMethod: 'Bank Transfer',
        referenceNumber: `TXN-${tenantId.toUpperCase()}-90881`,
        termId: `term-${tenantId}-2026-1`,
        purpose: 'Tuition',
        recordedBy: 'Bursar Office',
      },
      {
        id: `pay-${tenantId}-002`,
        tenantId,
        studentId: students[1].id,
        studentAdmissionNo: students[1].admissionNumber,
        studentName: students[1].fullName,
        amount: 2400,
        paymentDate: '2026-02-02T14:15:00Z',
        paymentMethod: 'Mobile Money',
        referenceNumber: `TXN-${tenantId.toUpperCase()}-90924`,
        termId: `term-${tenantId}-2026-1`,
        purpose: 'Tuition',
        recordedBy: 'Bursar Office',
      },
    ];
  }

  private generateInitialYearSessions(tenantId: TenantId): AcademicYearSession[] {
    const now = new Date().toISOString();
    return [
      {
        id: `yr-${tenantId}-2026-2027`,
        tenantId,
        yearLabel: '2026/2027',
        startDate: '2026-09-07',
        endDate: '2027-07-16',
        isCurrent: true,
        status: 'active',
        createdBy: 'System Baseline',
        createdAt: now,
      },
      {
        id: `yr-${tenantId}-2025-2026`,
        tenantId,
        yearLabel: '2025/2026',
        startDate: '2025-09-08',
        endDate: '2026-07-18',
        isCurrent: false,
        status: 'concluded',
        createdBy: 'System Baseline',
        createdAt: now,
      },
    ];
  }

  private generateInitialTerms(tenantId: TenantId): AcademicTerm[] {
    return [
      {
        id: `term-${tenantId}-2026-1`,
        tenantId,
        name: 'First Term (2026/2027)',
        academicYear: '2026/2027',
        startDate: '2026-09-07',
        endDate: '2026-12-18',
        isCurrent: true,
        totalInstructionalDays: 95,
        status: 'in_session',
      },
      {
        id: `term-${tenantId}-2025-3`,
        tenantId,
        name: 'Third Term (2025/2026)',
        academicYear: '2025/2026',
        startDate: '2026-04-20',
        endDate: '2026-07-18',
        isCurrent: false,
        totalInstructionalDays: 80,
        status: 'concluded',
      },
    ];
  }

  private generateInitialCommunications(tenantId: TenantId): CommunicationLog[] {
    return [
      {
        id: `comm-${tenantId}-01`,
        tenantId,
        recipientGroup: 'All Parents',
        channel: 'SMS',
        subject: 'Midterm Progress Report Schedule',
        content: 'Midterm assessment evaluations and guardian-teacher consultations begin next Monday.',
        sentAt: '2026-02-20T09:00:00Z',
        sentBy: 'Principal Evelyn Vance',
        deliveredCount: 420,
      },
      {
        id: `comm-${tenantId}-02`,
        tenantId,
        recipientGroup: 'Graduating Class',
        channel: 'Email',
        subject: 'Graduation Regalia & Valedictory Preparations',
        content: 'Commencement rehearsal schedule and gown measurements deadline is March 15th.',
        sentAt: '2026-02-25T11:30:00Z',
        sentBy: 'Academic Registry',
        deliveredCount: 88,
      },
    ];
  }
}
