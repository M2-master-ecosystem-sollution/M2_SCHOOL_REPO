/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: Student Information System & Admission Engine
 * Centralized Student Registry, Section Management & Enrollment History
 * Operation: CMD-008 (Student Information System & Admission Engine)
 */

import {
  AcademicPrerequisiteRecord,
  ClassTransferRecord,
  EnrollmentHistoryRecord,
  GeneratedCredentialInfo,
  GuardianRecord,
  SchoolSectionCategory,
  StudentRecord,
  StudentStatus,
  TenantId,
  UserSession,
} from './types';
import { CentralDataEngine } from './data-engine';
import { SecurityAuditEngine } from './audit-engine';
import { DatabaseAbstractionLayer } from './database-layer';
import { UniversalReferenceGenerator } from './reference-engine';
import { DEFAULT_INITIAL_PASSWORD, universalIdentityEngine } from './identity-engine';

export const SECTION_PREREQUISITE_SUBJECTS: Record<SchoolSectionCategory, string[]> = {
  Nursery: ['Early Childhood Readiness', 'Oral Communication Screening'],
  Primary: ['English Literacy', 'Foundation Numeracy'],
  Secondary: ['English Language', 'Mathematics', 'General Science Readiness'],
  Higher: ['O-Level Credits Screening', 'English Language', 'Program Entry Assessment'],
};

export interface EnrollmentValidationResult {
  valid: boolean;
  fieldErrors: Record<string, string>;
  errors: string[];
}

export interface AdmitStudentPayload {
  admissionNumber?: string;
  nationalIdNumber?: string;
  firstName?: string;
  middleName?: string;
  surname?: string;
  fullName?: string;
  gender: 'Female' | 'Male' | 'Other';
  dateOfBirth: string;
  admissionDate?: string;
  academicStartingYear?: string;
  sectionCategory?: SchoolSectionCategory;
  gradeLevel: string;
  stream?: string;
  photoUrl?: string;
  guardians?: Array<{
    fullName: string;
    relationship: string;
    phone: string;
    alternativePhone?: string;
    email?: string;
    address?: string;
    isEmergencyContact?: boolean;
  }>;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  academicPrerequisites?: AcademicPrerequisiteRecord;
  requireGuidedValidation?: boolean;
  useProvidedAdmissionNumber?: boolean;
  totalTuitionDue?: number;
  initialPassword?: string;
}

export class StudentInformationEngine {
  private static instance: StudentInformationEngine | null = null;
  private dataEngine: CentralDataEngine;
  private auditEngine: SecurityAuditEngine;
  private dal: DatabaseAbstractionLayer;

  private constructor() {
    this.dataEngine = CentralDataEngine.getInstance();
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.dal = DatabaseAbstractionLayer.getInstance();
  }

  public static getInstance(): StudentInformationEngine {
    if (!StudentInformationEngine.instance) {
      StudentInformationEngine.instance = new StudentInformationEngine();
    }
    return StudentInformationEngine.instance;
  }

  /**
   * Helper to derive School Section Category from Grade Level
   */
  public static deriveSectionCategory(gradeLevel: string): SchoolSectionCategory {
    const gl = gradeLevel.toLowerCase();
    if (gl.includes('nursery') || gl.includes('kindergarten') || gl.includes('pre-k') || gl.includes('early years')) {
      return 'Nursery';
    }
    if (gl.includes('primary') || gl.includes('elementary') || gl.includes('grade 1') || gl.includes('grade 2') || gl.includes('grade 3') || gl.includes('grade 4') || gl.includes('grade 5') || gl.includes('year 1') || gl.includes('year 2') || gl.includes('year 3') || gl.includes('year 4') || gl.includes('year 5') || gl.includes('year 6')) {
      return 'Primary';
    }
    return 'Secondary';
  }

  /**
   * Validates essential student personal, placement, and single-guardian fields before enrollment.
   * Prerequisites, NIN, URL, and secondary guardian fields are not required.
   */
  public static validateEnrollmentInput(
    data: AdmitStudentPayload,
    existingStudents: StudentRecord[] = []
  ): EnrollmentValidationResult {
    const fieldErrors: Record<string, string> = {};

    const cleanAdm = (data.admissionNumber || '').trim();
    if (!cleanAdm) {
      fieldErrors.admissionNumber = 'Admission number is required.';
    } else if (!/^[A-Za-z0-9-]{4,32}$/.test(cleanAdm)) {
      fieldErrors.admissionNumber = 'Admission number must be 4–32 characters using letters, numbers, or hyphens.';
    } else if (existingStudents.some((s) => s.admissionNumber.trim().toUpperCase() === cleanAdm.toUpperCase())) {
      fieldErrors.admissionNumber = `Admission number '${cleanAdm.toUpperCase()}' is already assigned in this school.`;
    }

    const fullNameComputed = data.fullName
      ? data.fullName.trim()
      : [data.firstName, data.middleName, data.surname].filter(Boolean).join(' ').trim();

    if (!data.fullName) {
      if (!(data.firstName || '').trim() || (data.firstName || '').trim().length < 2) {
        fieldErrors.firstName = 'First name must be at least 2 characters.';
      }
      if (!(data.surname || '').trim() || (data.surname || '').trim().length < 2) {
        fieldErrors.surname = 'Surname must be at least 2 characters.';
      }
    } else if (fullNameComputed.length < 2) {
      fieldErrors.fullName = 'Student full name is required.';
    }

    if (!['Female', 'Male', 'Other'].includes(data.gender)) {
      fieldErrors.gender = 'Please select a valid gender.';
    }

    const dob = (data.dateOfBirth || '').trim();
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(Date.parse(dob))) {
      fieldErrors.dateOfBirth = 'Valid date of birth (YYYY-MM-DD) is required.';
    } else {
      const dobDate = new Date(dob);
      const refDate =
        data.admissionDate && !Number.isNaN(Date.parse(data.admissionDate))
          ? new Date(data.admissionDate)
          : new Date();
      if (dobDate >= new Date()) {
        fieldErrors.dateOfBirth = 'Date of birth must be strictly in the past.';
      } else {
        const ageYears = (refDate.getTime() - dobDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
        if (ageYears < 2 || ageYears > 25) {
          fieldErrors.dateOfBirth = 'Student age must be between 2 and 25 years.';
        }
      }
    }

    if (data.admissionDate) {
      const admDate = data.admissionDate.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(admDate) || Number.isNaN(Date.parse(admDate))) {
        fieldErrors.admissionDate = 'Valid admission date is required.';
      } else if (dob && new Date(admDate) < new Date(dob)) {
        fieldErrors.admissionDate = 'Admission date cannot be earlier than date of birth.';
      }
    }

    if (data.academicStartingYear) {
      const startYear = data.academicStartingYear.trim();
      if (!/^\d{4}\/\d{4}$/.test(startYear)) {
        fieldErrors.academicStartingYear = 'Academic session must use YYYY/YYYY format (e.g. 2026/2027).';
      }
    }

    if (!(data.gradeLevel || '').trim()) {
      fieldErrors.gradeLevel = 'Target class level is required.';
    }

    if (data.photoUrl && data.photoUrl.trim()) {
      const p = data.photoUrl.trim();
      if (!/^https?:\/\/.+/i.test(p) && !/^data:image\/.+/.test(p)) {
        fieldErrors.photoUrl = 'Student photograph must be a valid image file.';
      }
    }

    if (
      data.totalTuitionDue !== undefined &&
      (!Number.isFinite(Number(data.totalTuitionDue)) || Number(data.totalTuitionDue) < 0)
    ) {
      fieldErrors.totalTuitionDue = 'Session tuition amount must be 0 or greater.';
    }

    // Simplified Guardian Validation: ONE guardian record (Full Name, Phone, Relationship)
    const hasGuardiansArray = Array.isArray(data.guardians) && data.guardians.length > 0;
    if (hasGuardiansArray) {
      const primary = data.guardians![0];
      if (!primary.fullName || primary.fullName.trim().length < 2) {
        fieldErrors.guardianName = 'Guardian full name is required (min 2 characters).';
      }
      if (!primary.relationship || !primary.relationship.trim()) {
        fieldErrors.guardianRelationship = 'Relationship to student is required.';
      }
      const phoneDigits = (primary.phone || '').replace(/\D/g, '');
      if (phoneDigits.length < 7) {
        fieldErrors.guardianPhone = 'Valid guardian phone number is required (at least 7 digits).';
      }
    } else {
      if (!data.guardianName || data.guardianName.trim().length < 2) {
        fieldErrors.guardianName = 'Guardian full name is required.';
      }
      const phoneDigits = (data.guardianPhone || '').replace(/\D/g, '');
      if (phoneDigits.length < 7) {
        fieldErrors.guardianPhone = 'Valid guardian phone number is required (at least 7 digits).';
      }
    }

    const errors = Object.values(fieldErrors);
    return {
      valid: errors.length === 0,
      fieldErrors,
      errors,
    };
  }

  /**
   * Fetches students for a specific school tenant with optional filtering
   * "Everybody excluding superadmin have access to student list all and view, but editing is base on role."
   */
  public async getStudents(
    tenantId: TenantId,
    filter?: {
      section?: SchoolSectionCategory;
      status?: StudentStatus;
      search?: string;
    },
    actorSession?: UserSession | null
  ): Promise<StudentRecord[]> {
    if (actorSession) {
      // Super Admin: prohibited from school operational records
      if (actorSession.role === 'super_admin') {
        throw new Error('Access Denied: Super Admin is restricted to global platform administration and must not access school operational student records.');
      }
      // Tenant boundary enforcement
      if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
        throw new Error(`Cross-school unauthorized access rejected. Tenant boundary violation for '${tenantId}'.`);
      }
    }

    const all = await this.dataEngine.getStudents(tenantId);
    const refGen = UniversalReferenceGenerator.getInstance();
    let result = all.map((s) => ({
      ...s,
      publicId: s.publicId || refGen.issuePublicId('student', s.id, s.tenantId),
      sectionCategory: s.sectionCategory || StudentInformationEngine.deriveSectionCategory(s.gradeLevel),
      transferHistory: s.transferHistory || [],
      enrollmentHistory: s.enrollmentHistory || [],
      guardians: s.guardians || (s.guardianName ? [
        {
          id: `grd-${s.id}-primary`,
          tenantId: s.tenantId,
          studentId: s.id,
          fullName: s.guardianName,
          relationship: 'Primary Guardian',
          phone: s.guardianPhone,
          email: s.guardianEmail,
          isEmergencyContact: true,
        },
      ] : []),
    }));

    if (filter?.section) {
      result = result.filter((s) => s.sectionCategory === filter.section);
    }

    if (filter?.status) {
      result = result.filter((s) => s.status === filter.status);
    }

    if (filter?.search) {
      const q = filter.search.toLowerCase().trim();
      result = result.filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.admissionNumber.toLowerCase().includes(q) ||
          (s.nationalIdNumber && s.nationalIdNumber.toLowerCase().includes(q))
      );
    }

    // Strict Student Privacy: Students can ONLY view their own personal student information & results
    if (actorSession && actorSession.role === 'student') {
      const ownAdmission = (actorSession.admissionNumber || actorSession.username || '').toLowerCase();
      result = result.filter((s) => {
        return (
          (actorSession.studentId && s.id === actorSession.studentId) ||
          (ownAdmission.length > 0 && s.admissionNumber.toLowerCase() === ownAdmission)
        );
      });
    }

    return result;
  }

  /**
   * Fetches single student profile with full historical context
   */
  public async getStudentProfile(
    tenantId: TenantId,
    studentId: string,
    actorSession?: UserSession | null
  ): Promise<StudentRecord | null> {
    if (actorSession?.role === 'super_admin') {
      throw new Error('Access Denied: Super Admin cannot access student profiles.');
    }
    const students = await this.getStudents(tenantId, undefined, actorSession);
    const student = students.find((s) => s.id === studentId);
    if (!student) return null;
    return student;
  }

  public async generateNextStudentId(tenantId: TenantId, schoolNameOverride?: string): Promise<string> {
    const existing = await this.dataEngine.getStudents(tenantId);
    let schoolName = schoolNameOverride || tenantId;
    if (!schoolNameOverride) {
      try {
        const { MultiTenantEngine } = await import('./tenant-engine');
        schoolName = MultiTenantEngine.getInstance().getTenant(tenantId)?.name || tenantId;
      } catch {
        // fallback
      }
    }
    return universalIdentityEngine.peekNextStudentId(
      tenantId,
      schoolName,
      existing.map((s) => s.admissionNumber)
    );
  }

  /**
   * Admits a new student with comprehensive field validation, prerequisite clearance,
   * automatic SCH-YEAR-001 Student ID generation, and initial enrollment
   */
  public async admitStudent(
    tenantId: TenantId,
    data: AdmitStudentPayload,
    actorSession?: UserSession | null
  ): Promise<{ success: boolean; student?: StudentRecord; credentials?: GeneratedCredentialInfo; error?: string; fieldErrors?: Record<string, string> }> {
    // 0. Authoritative Role Access Policy Enforcement
    if (actorSession) {
      if (actorSession.role === 'super_admin') {
        return {
          success: false,
          error: 'Access Denied: Super Admin is restricted from school operational records and student admissions.',
        };
      }
      if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
        return {
          success: false,
          error: `Cross-school unauthorized access rejected. Tenant boundary violation for '${tenantId}'.`,
        };
      }
      if (actorSession.role !== 'school_admin' && actorSession.role !== 'registrar') {
        return {
          success: false,
          error: `Unauthorized: Role '${actorSession.role}' does not have permission to admit students. Strictly restricted to School Admin and Registrar.`,
        };
      }
    }

    let schoolName = tenantId;
    try {
      const { MultiTenantEngine } = await import('./tenant-engine');
      schoolName = MultiTenantEngine.getInstance().getTenant(tenantId)?.name || tenantId;
    } catch {
      // fallback
    }

    const activation = universalIdentityEngine.getActivationSettings(tenantId, schoolName);
    if (!activation.studentRegistrationEnabled) {
      return {
        success: false,
        error: 'Student Registration Disabled: School Admin must enable student registration before admitting students.',
      };
    }

    // 1. Pre-validate non-ID enrollment fields before consuming a sequential ID
    const existing = await this.dataEngine.getStudents(tenantId);
    const previewAdm = await this.generateNextStudentId(tenantId, schoolName);
    const validation = StudentInformationEngine.validateEnrollmentInput(
      { ...data, admissionNumber: previewAdm },
      existing
    );
    if (!validation.valid) {
      return {
        success: false,
        error: validation.errors[0] || 'Required enrollment fields failed validation.',
        fieldErrors: validation.fieldErrors,
      };
    }

    // Build comprehensive full name
    const computedFullName = data.fullName
      ? data.fullName.trim()
      : [data.firstName, data.middleName, data.surname].filter(Boolean).join(' ').trim();

    if (!computedFullName) {
      return { success: false, error: 'Student full name is required.', fieldErrors: { firstName: 'First name is required.' } };
    }

    // 2. Atomically allocate SCH-YEAR-001 Student ID via centralized sequence lock (or preserve server-allocated ID)
    const providedAdm = (data.admissionNumber || '').trim().toUpperCase();
    const canReuseServerId =
      Boolean(data.useProvidedAdmissionNumber) &&
      /^[A-Z0-9]{3}-\d{4}-\d{3,}$/.test(providedAdm) &&
      !existing.some((s) => s.admissionNumber.trim().toUpperCase() === providedAdm);

    const cleanAdmissionNo = canReuseServerId
      ? providedAdm
      : await universalIdentityEngine.allocateNextStudentId(
          tenantId,
          schoolName,
          async () => (await this.dataEngine.getStudents(tenantId)).map((s) => s.admissionNumber)
        );

    const studentId = `stu-${tenantId}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const sectionCategory = data.sectionCategory || StudentInformationEngine.deriveSectionCategory(data.gradeLevel);
    const admissionDate = data.admissionDate || new Date().toISOString().split('T')[0];
    const academicStartingYear = data.academicStartingYear || '2026/2027';

    // Prepare ONE Guardian record
    const guardiansList: GuardianRecord[] = [];
    if (data.guardians && data.guardians.length > 0) {
      const g = data.guardians[0];
      if (g.fullName.trim() || g.phone.trim()) {
        guardiansList.push({
          id: `grd-${studentId}-1`,
          tenantId,
          studentId,
          fullName: g.fullName.trim(),
          relationship: (g.relationship || 'Parent').trim(),
          phone: g.phone.trim(),
          isEmergencyContact: true,
        });
      }
    } else if (data.guardianName) {
      guardiansList.push({
        id: `grd-${studentId}-1`,
        tenantId,
        studentId,
        fullName: data.guardianName.trim(),
        relationship: 'Primary Guardian',
        phone: data.guardianPhone || '',
        isEmergencyContact: true,
      });
    }

    // Prepare Initial Immutable Enrollment History
    const initialEnrollment: EnrollmentHistoryRecord = {
      id: `enr-${Date.now()}`,
      tenantId,
      studentId,
      academicYear: academicStartingYear,
      termName: 'Initial Admission',
      classLevel: data.gradeLevel,
      gradeLevel: data.gradeLevel,
      stream: (data.stream || 'Stream A').trim(),
      enrollmentDate: admissionDate,
      date: admissionDate,
      eventType: 'admission',
      status: 'enrolled',
    };

    const publicId = UniversalReferenceGenerator.getInstance().issuePublicId('student', studentId, tenantId, {
      id: actorSession ? actorSession.id : 'system',
      name: actorSession ? actorSession.fullName : 'Registrar',
      role: actorSession ? actorSession.role : 'registrar',
    });

    const sanitizedPrerequisites: AcademicPrerequisiteRecord | undefined = data.academicPrerequisites
      ? {
          isFirstTimeEntrant: Boolean(data.academicPrerequisites.isFirstTimeEntrant),
          previousSchoolName: (data.academicPrerequisites.previousSchoolName || '').trim(),
          lastCompletedClass: (data.academicPrerequisites.lastCompletedClass || '').trim(),
          transferCertificateNumber: data.academicPrerequisites.transferCertificateNumber?.trim() || undefined,
          previousReportAverage:
            data.academicPrerequisites.previousReportAverage !== undefined
              ? Number(data.academicPrerequisites.previousReportAverage)
              : undefined,
          placementAssessmentPassed: Boolean(data.academicPrerequisites.placementAssessmentPassed),
          immunizationAndBirthCertVerified: Boolean(data.academicPrerequisites.immunizationAndBirthCertVerified),
          prerequisiteSubjectClearance: [...(data.academicPrerequisites.prerequisiteSubjectClearance || [])],
          specialAcademicNotes: data.academicPrerequisites.specialAcademicNotes?.trim() || undefined,
          verifiedAt: new Date().toISOString(),
        }
      : undefined;

    const newStudent: StudentRecord = {
      id: studentId,
      publicId,
      tenantId,
      admissionNumber: cleanAdmissionNo,
      nationalIdNumber: data.nationalIdNumber?.trim(),
      firstName: data.firstName?.trim(),
      middleName: data.middleName?.trim(),
      surname: data.surname?.trim(),
      fullName: computedFullName,
      gender: data.gender,
      dateOfBirth: data.dateOfBirth,
      admissionDate,
      academicStartingYear,
      sectionCategory,
      gradeLevel: data.gradeLevel,
      stream: (data.stream || 'Stream A').trim(),
      photoUrl: data.photoUrl,
      guardians: guardiansList,
      guardianName: guardiansList[0]?.fullName || data.guardianName || 'Unassigned',
      guardianPhone: guardiansList[0]?.phone || data.guardianPhone || 'Unassigned',
      guardianEmail: guardiansList[0]?.email || data.guardianEmail || '',
      academicPrerequisites: sanitizedPrerequisites,
      status: 'active',
      enrolledDate: admissionDate,
      totalTuitionDue: data.totalTuitionDue ?? 1200,
      totalTuitionPaid: 0,
      transferHistory: [],
      enrollmentHistory: [initialEnrollment],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const cleanAdm = newStudent.admissionNumber.trim().toUpperCase();
    const cleanAdmSlug = cleanAdm.toLowerCase().replace(/[^a-z0-9]/g, '');
    const studentUsername = cleanAdm;

    const credentials: GeneratedCredentialInfo = {
      identifier: cleanAdm,
      username: studentUsername,
      email: newStudent.guardianEmail || `${cleanAdmSlug}@${tenantId}.edu`,
      defaultPasswordApplied: true,
      credentialPolicy: 'Initial login uses generated Student ID and standard default onboarding password.',
      role: 'student',
      admissionNumber: cleanAdm,
      tenantId,
      createdAt: new Date().toISOString(),
    };

    newStudent.generatedCredentials = credentials;

    try {
      const { AuthenticationEngine } = await import('./auth-engine');
      const auth = AuthenticationEngine.getInstance();
      await auth.registerUserWithCredential(
        {
          id: `usr-stu-${newStudent.id}`,
          username: studentUsername,
          email: newStudent.guardianEmail || `${cleanAdmSlug}@${tenantId}.edu`,
          fullName: newStudent.fullName,
          role: 'student',
          allowedTenantIds: [tenantId],
          studentId: newStudent.id,
          admissionNumber: cleanAdm,
          isActive: true,
          isTemporary: true,
          requiresPasswordChange: false,
        },
        DEFAULT_INITIAL_PASSWORD
      );
    } catch (e) {
      // offline/fallback handler
    }

    // Save to central data engine
    await this.dataEngine.addStudent(tenantId, newStudent);

    // Audit Logging
    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Registrar',
      actorRole: actorSession ? actorSession.role : 'clerk',
      action: 'student:admitted',
      targetType: 'student',
      targetId: newStudent.id,
      details: `Student admitted: ${newStudent.fullName} (${newStudent.admissionNumber}) enrolled in ${newStudent.gradeLevel} - ${newStudent.stream} (${sectionCategory}). Login credential provisioned.`,
      severity: 'info',
    });

    return { success: true, student: newStudent, credentials };
  }

  /**
   * Registers a guardian to an existing student
   */
  public async addGuardian(
    tenantId: TenantId,
    studentId: string,
    guardianData: {
      fullName: string;
      relationship: string;
      phone: string;
      alternativePhone?: string;
      email?: string;
      address?: string;
      isEmergencyContact?: boolean;
    },
    actorSession?: UserSession | null
  ): Promise<{ success: boolean; guardian?: GuardianRecord; error?: string }> {
    if (actorSession) {
      if (actorSession.role === 'super_admin') {
        return { success: false, error: 'Access Denied: Super Admin cannot modify student guardian records.' };
      }
      if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
        return { success: false, error: 'Cross-school unauthorized access rejected.' };
      }
      if (actorSession.role !== 'school_admin' && actorSession.role !== 'registrar') {
        return { success: false, error: `Unauthorized: Role '${actorSession.role}' cannot add student guardians. Teachers and Students have read-only access.` };
      }
    }

    const student = await this.getStudentProfile(tenantId, studentId);
    if (!student) {
      return { success: false, error: `Student '${studentId}' not found.` };
    }

    const newGuardian: GuardianRecord = {
      id: `grd-${studentId}-${Date.now().toString(36)}`,
      tenantId,
      studentId,
      fullName: guardianData.fullName.trim(),
      relationship: guardianData.relationship.trim(),
      phone: guardianData.phone.trim(),
      alternativePhone: guardianData.alternativePhone?.trim(),
      email: guardianData.email?.trim(),
      address: guardianData.address?.trim(),
      isEmergencyContact: guardianData.isEmergencyContact ?? false,
    };

    const currentGuardians = student.guardians || [];
    const updatedGuardians = [...currentGuardians, newGuardian];

    await this.dataEngine.updateStudent(tenantId, studentId, {
      guardians: updatedGuardians,
      updatedAt: new Date().toISOString(),
    });

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Registrar',
      actorRole: actorSession ? actorSession.role : 'clerk',
      action: 'guardian:registered',
      targetType: 'student',
      targetId: studentId,
      details: `Guardian ${newGuardian.fullName} (${newGuardian.relationship}) registered for student ${student.fullName}.`,
      severity: 'info',
    });

    return { success: true, guardian: newGuardian };
  }

  /**
   * Executes a class transfer while immutably appending transfer and enrollment history
   */
  public async transferClass(
    tenantId: TenantId,
    studentId: string,
    paramsOrTargetClass: string | {
      toGradeLevel?: string;
      targetClass?: string;
      toStream?: string;
      targetStream?: string;
      reason?: string;
      academicTerm?: string;
      academicYear?: string;
    },
    streamOrSession?: string | UserSession | null,
    reasonParam?: string,
    academicYearParam?: string,
    actorSessionParam?: UserSession | null
  ): Promise<{ success: boolean; student?: StudentRecord; error?: string }> {
    const student = await this.getStudentProfile(tenantId, studentId);
    if (!student || student.tenantId !== tenantId) {
      return { success: false, error: `Student '${studentId}' not found in school tenant '${tenantId}'.` };
    }

    let targetClass = '';
    let targetStream = '';
    let reason = 'Academic class transfer';
    let academicTerm = 'Term 1';
    let academicYear = '2026/2027';
    let actorSession: UserSession | null | undefined = null;

    if (typeof paramsOrTargetClass === 'object' && paramsOrTargetClass !== null) {
      targetClass = paramsOrTargetClass.toGradeLevel || paramsOrTargetClass.targetClass || '';
      targetStream = paramsOrTargetClass.toStream || paramsOrTargetClass.targetStream || student.stream;
      reason = paramsOrTargetClass.reason || reason;
      academicTerm = paramsOrTargetClass.academicTerm || academicTerm;
      academicYear = paramsOrTargetClass.academicYear || academicYear;
      actorSession = (streamOrSession as UserSession) || null;
    } else {
      targetClass = paramsOrTargetClass || '';
      targetStream = (streamOrSession as string) || student.stream;
      reason = reasonParam || reason;
      academicYear = academicYearParam || academicYear;
      actorSession = actorSessionParam || null;
    }

    if (actorSession) {
      if (actorSession.role === 'super_admin') {
        return { success: false, error: 'Access Denied: Super Admin is restricted from school operational student records.' };
      }
      if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
        return { success: false, error: 'Cross-school unauthorized access rejected. Tenant boundary violation.' };
      }
      if (actorSession.role !== 'school_admin' && actorSession.role !== 'registrar') {
        return { success: false, error: `Unauthorized: Role '${actorSession.role}' cannot transfer students. Teachers and Students have read-only access.` };
      }
    }

    if (!targetClass.trim()) {
      return { success: false, error: 'Target class level is required for transfer.' };
    }

    const previousClass = student.gradeLevel;
    const previousStream = student.stream;

    // Create immutable transfer audit record
    const transferRecord: ClassTransferRecord = {
      id: `xfer-${Date.now()}`,
      tenantId,
      studentId,
      fromClass: `${previousClass} (${previousStream})`,
      toClass: `${targetClass} (${targetStream})`,
      fromGradeLevel: previousClass,
      toGradeLevel: targetClass,
      fromStream: previousStream,
      toStream: targetStream,
      transferDate: new Date().toISOString().split('T')[0],
      effectiveDate: new Date().toISOString().split('T')[0],
      academicTerm,
      academicYear,
      reason,
      authorizedBy: actorSession?.fullName || 'Administrator',
      createdAt: new Date().toISOString(),
    };

    // Create new enrollment history entry
    const newEnrollment: EnrollmentHistoryRecord = {
      id: `enr-${Date.now()}`,
      tenantId,
      studentId,
      academicYear,
      termName: academicTerm,
      classLevel: targetClass,
      stream: targetStream,
      enrollmentDate: new Date().toISOString().split('T')[0],
      date: new Date().toISOString().split('T')[0],
      gradeLevel: targetClass,
      eventType: 'class_transfer',
      status: 'transferred',
    };

    const updatedTransfers = [...(student.transferHistory || []), transferRecord];
    const updatedEnrollments = [...(student.enrollmentHistory || []), newEnrollment];
    const targetSection = StudentInformationEngine.deriveSectionCategory(targetClass);

    const updated = await this.dataEngine.updateStudent(tenantId, studentId, {
      gradeLevel: targetClass,
      stream: targetStream,
      sectionCategory: targetSection,
      transferHistory: updatedTransfers,
      enrollmentHistory: updatedEnrollments,
      updatedAt: new Date().toISOString(),
    });

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession ? (actorSession as any).userId || actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Administrator',
      actorRole: actorSession ? actorSession.role : 'school_admin',
      action: 'student:class_transferred',
      targetType: 'student',
      targetId: studentId,
      details: `Class transfer executed for ${student.fullName}: from ${previousClass} to ${targetClass} (${targetStream}). Reason: ${reason}`,
      severity: 'info',
    });

    return { success: true, student: updated };
  }

  /**
   * Updates student lifecycle status: active, transferred, graduated, suspended, withdrawn
   */
  public async updateStudentStatus(
    tenantId: TenantId,
    studentId: string,
    newStatus: StudentStatus,
    reason?: string,
    actorSession?: UserSession | null
  ): Promise<{ success: boolean; student?: StudentRecord; error?: string }> {
    if (actorSession) {
      if (actorSession.role === 'super_admin') {
        return { success: false, error: 'Access Denied: Super Admin is restricted from school operational student records.' };
      }
      if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
        return { success: false, error: 'Cross-school unauthorized access rejected. Tenant boundary violation.' };
      }
      if (actorSession.role !== 'school_admin' && actorSession.role !== 'registrar') {
        return { success: false, error: `Unauthorized: Role '${actorSession.role}' cannot modify student status. Strictly reserved for School Admin and Registrar.` };
      }
    }

    const student = await this.getStudentProfile(tenantId, studentId);
    if (!student) {
      return { success: false, error: `Student '${studentId}' not found.` };
    }

    const previousStatus = student.status;
    const graduatedDate = newStatus === 'graduated' ? new Date().toISOString().split('T')[0] : student.graduatedDate;

    const updated = await this.dataEngine.updateStudent(tenantId, studentId, {
      status: newStatus,
      graduatedDate,
      updatedAt: new Date().toISOString(),
    });

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession ? actorSession.id : 'system',
      actorName: actorSession ? actorSession.fullName : 'Administrator',
      actorRole: actorSession ? actorSession.role : 'school_admin',
      action: 'student:status_updated',
      targetType: 'student',
      targetId: studentId,
      details: `Student status changed for ${student.fullName} (${student.admissionNumber}): ${previousStatus} -> ${newStatus}. Reason: ${reason}`,
      severity: newStatus === 'active' ? 'info' : 'warning',
    });

    return { success: true, student: updated };
  }

  /**
   * Updates an existing student's name (firstName, middleName, surname, fullName).
   * Authorized for: school_admin, registrar, head_teacher, and teacher.
   * Strictly denied for: super_admin, student, bursar, clerk, and cross-tenant actors.
   */
  public async updateStudentName(
    tenantId: TenantId,
    studentId: string,
    payload: {
      fullName: string;
      firstName?: string;
      middleName?: string;
      surname?: string;
    },
    actorSession: UserSession | null
  ): Promise<{ success: boolean; student?: StudentRecord; error?: string }> {
    if (!actorSession) {
      return { success: false, error: 'Unauthorized: Valid authenticated session required.' };
    }
    if (actorSession.role === 'super_admin') {
      return { success: false, error: 'Access Denied: Super Admin is restricted from school operational student records.' };
    }
    if (actorSession.role === 'student') {
      return { success: false, error: 'Forbidden: Students have zero write permissions across the platform.' };
    }
    if (!['school_admin', 'registrar', 'head_teacher', 'teacher'].includes(actorSession.role)) {
      return {
        success: false,
        error: `Forbidden: Role '${actorSession.role}' is not authorized to edit student names.`,
      };
    }
    if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
      return { success: false, error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.` };
    }

    const cleanFullName = (payload.fullName || '').replace(/\s+/g, ' ').trim();
    if (cleanFullName.length < 2) {
      return { success: false, error: 'Student full name must be at least 2 characters.' };
    }

    const student = await this.getStudentProfile(tenantId, studentId);
    if (!student || student.tenantId !== tenantId) {
      return { success: false, error: `Student '${studentId}' not found in school '${tenantId}'.` };
    }

    const parts = cleanFullName.split(' ');
    const derivedFirst = payload.firstName?.trim() || parts[0];
    const derivedMiddle =
      payload.middleName !== undefined
        ? payload.middleName.trim() || undefined
        : parts.length > 2
        ? parts.slice(1, -1).join(' ')
        : undefined;
    const derivedSurname =
      payload.surname?.trim() || (parts.length > 1 ? parts[parts.length - 1] : student.surname || '');

    const previousName = student.fullName;
    const updated = await this.dataEngine.updateStudent(tenantId, studentId, {
      firstName: derivedFirst,
      middleName: derivedMiddle,
      surname: derivedSurname,
      fullName: cleanFullName,
      updatedAt: new Date().toISOString(),
    });

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'student:name_updated',
      targetType: 'student',
      targetId: studentId,
      details: `${actorSession.fullName} (${actorSession.role}) updated student name for ${student.admissionNumber}: '${previousName}' -> '${cleanFullName}'.`,
      severity: 'info',
    });

    return { success: true, student: updated };
  }

  /**
   * Batch updates student names (e.g., from CA / Exam broadsheet sheet or CSV upload).
   */
  public async batchUpdateStudentNames(
    tenantId: TenantId,
    updates: Array<{
      studentId: string;
      fullName: string;
      firstName?: string;
      middleName?: string;
      surname?: string;
    }>,
    actorSession: UserSession | null
  ): Promise<{ success: boolean; updatedCount: number; updatedStudents: StudentRecord[]; error?: string }> {
    if (!actorSession) {
      return { success: false, updatedCount: 0, updatedStudents: [], error: 'Unauthorized: Valid authenticated session required.' };
    }
    if (!['school_admin', 'registrar', 'head_teacher', 'teacher'].includes(actorSession.role)) {
      return {
        success: false,
        updatedCount: 0,
        updatedStudents: [],
        error: `Forbidden: Role '${actorSession.role}' is not authorized to upload student name updates.`,
      };
    }
    if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
      return {
        success: false,
        updatedCount: 0,
        updatedStudents: [],
        error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
      };
    }

    const updatedStudents: StudentRecord[] = [];
    for (const item of updates) {
      const res = await this.updateStudentName(
        tenantId,
        item.studentId,
        {
          fullName: item.fullName,
          firstName: item.firstName,
          middleName: item.middleName,
          surname: item.surname,
        },
        actorSession
      );
      if (!res.success) {
        return {
          success: false,
          updatedCount: updatedStudents.length,
          updatedStudents,
          error: res.error,
        };
      }
      if (res.student) {
        updatedStudents.push(res.student);
      }
    }

    return {
      success: true,
      updatedCount: updatedStudents.length,
      updatedStudents,
    };
  }

  /**
   * Permanently deletes a student registration and revokes their portal credential.
   * Strictly restricted to School Admin within their own school tenant.
   */
  public async deleteStudent(
    tenantId: TenantId,
    studentId: string,
    actorSession: UserSession | null
  ): Promise<{ success: boolean; error?: string }> {
    if (!actorSession) {
      return { success: false, error: 'Unauthorized: Valid authenticated session required.' };
    }
    if (actorSession.role !== 'school_admin') {
      this.auditEngine.recordLog({
        tenantId,
        actorId: actorSession.id,
        actorName: actorSession.fullName,
        actorRole: actorSession.role,
        action: 'security:unauthorized_student_deletion',
        targetType: 'student',
        targetId: studentId,
        details: `Access Denied: Role '${actorSession.role}' attempted to delete student '${studentId}'. Strictly reserved for School Admin.`,
        severity: 'security',
      });
      return {
        success: false,
        error: `Forbidden: Only School Administrator can delete student registrations (role '${actorSession.role}' denied).`,
      };
    }
    if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
      this.auditEngine.recordLog({
        tenantId,
        actorId: actorSession.id,
        actorName: actorSession.fullName,
        actorRole: actorSession.role,
        action: 'security:cross_tenant_student_deletion_blocked',
        targetType: 'student',
        targetId: studentId,
        details: `Cross-Tenant Violation: School Admin ${actorSession.username} denied deletion in foreign school '${tenantId}'.`,
        severity: 'security',
      });
      return {
        success: false,
        error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
      };
    }

    const student = await this.getStudentProfile(tenantId, studentId);
    if (!student || student.tenantId !== tenantId) {
      return { success: false, error: `Student '${studentId}' not found in school '${tenantId}'.` };
    }

    const removed = await this.dataEngine.deleteStudent(tenantId, studentId);
    if (!removed) {
      return { success: false, error: `Failed to delete student '${studentId}'.` };
    }

    try {
      const { AuthenticationEngine } = await import('./auth-engine');
      AuthenticationEngine.getInstance().removeUserAccount(`usr-stu-${studentId}`);
    } catch {
      // ignore fallback errors
    }

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'student:deleted',
      targetType: 'student',
      targetId: studentId,
      details: `School Admin deleted student registration: ${student.fullName} (${student.admissionNumber}).`,
      severity: 'warning',
    });

    return { success: true };
  }

  /**
   * Bulk end-of-session promotion or graduation for a selected student cohort.
   * Authorized for: school_admin, head_teacher, and registrar within active tenant.
   */
  public async promoteClassCohort(
    tenantId: TenantId,
    payload: {
      studentIds: string[];
      targetClassLevel: string; // e.g. 'SS2' or 'GRADUATE'
      targetStream?: string;
      academicYear?: string;
      reason?: string;
    },
    actorSession: UserSession | null
  ): Promise<{
    success: boolean;
    promotedCount?: number;
    graduatedCount?: number;
    error?: string;
  }> {
    if (!actorSession) {
      return { success: false, error: 'Unauthorized: Valid authenticated session required.' };
    }
    if (actorSession.role === 'super_admin') {
      return {
        success: false,
        error: 'Access Denied: Super Admin is restricted from school operational student records.',
      };
    }
    if (!['school_admin', 'head_teacher', 'registrar'].includes(actorSession.role)) {
      return {
        success: false,
        error: `Forbidden: Role '${actorSession.role}' is not authorized to promote class cohorts.`,
      };
    }
    if (actorSession.tenantId !== tenantId && !actorSession.allowedTenantIds?.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.`,
      };
    }

    const ids = Array.from(new Set(payload.studentIds.filter(Boolean)));
    if (ids.length === 0) {
      return { success: false, error: 'Select at least one active student to promote.' };
    }

    const targetClass = (payload.targetClassLevel || '').trim();
    if (!targetClass) {
      return { success: false, error: 'Target destination class or GRADUATE option is required.' };
    }

    const isGraduation = targetClass.toUpperCase() === 'GRADUATE';
    const todayIso = new Date().toISOString().split('T')[0];
    const academicYear = payload.academicYear?.trim() || '2026/2027';
    const reason =
      payload.reason?.trim() ||
      (isGraduation ? 'End-of-session graduation clearance' : `End-of-session promotion to ${targetClass}`);

    let promotedCount = 0;
    let graduatedCount = 0;

    for (const studentId of ids) {
      const student = await this.getStudentProfile(tenantId, studentId);
      if (!student || student.tenantId !== tenantId || student.status !== 'active') {
        continue;
      }

      if (isGraduation) {
        const newHistory: EnrollmentHistoryRecord = {
          id: `grad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId,
          studentId,
          academicYear,
          termName: 'Term 3',
          classLevel: student.gradeLevel,
          stream: student.stream,
          enrollmentDate: todayIso,
          date: todayIso,
          gradeLevel: student.gradeLevel,
          eventType: 'status_change',
          status: 'graduated',
        };

        await this.dataEngine.updateStudent(tenantId, studentId, {
          status: 'graduated',
          graduatedDate: todayIso,
          enrollmentHistory: [...(student.enrollmentHistory || []), newHistory],
          updatedAt: new Date().toISOString(),
        });
        graduatedCount++;
      } else {
        const nextStream = payload.targetStream?.trim() || student.stream;
        const nextSection = StudentInformationEngine.deriveSectionCategory(targetClass);
        const promoTransfer: ClassTransferRecord = {
          id: `promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId,
          studentId,
          fromClass: `${student.gradeLevel} (${student.stream})`,
          toClass: `${targetClass} (${nextStream})`,
          fromGradeLevel: student.gradeLevel,
          toGradeLevel: targetClass,
          fromStream: student.stream,
          toStream: nextStream,
          transferDate: todayIso,
          effectiveDate: todayIso,
          academicTerm: 'Term 1',
          academicYear,
          reason,
          authorizedBy: actorSession.fullName,
          createdAt: new Date().toISOString(),
        };
        const newHistory: EnrollmentHistoryRecord = {
          id: `enr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tenantId,
          studentId,
          academicYear,
          termName: 'Term 1',
          classLevel: targetClass,
          stream: nextStream,
          enrollmentDate: todayIso,
          date: todayIso,
          gradeLevel: targetClass,
          eventType: 'promotion',
          status: 'promoted',
        };

        await this.dataEngine.updateStudent(tenantId, studentId, {
          gradeLevel: targetClass,
          stream: nextStream,
          sectionCategory: nextSection,
          transferHistory: [...(student.transferHistory || []), promoTransfer],
          enrollmentHistory: [...(student.enrollmentHistory || []), newHistory],
          updatedAt: new Date().toISOString(),
        });
        promotedCount++;
      }
    }

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: isGraduation ? 'student:cohort_graduated' : 'student:cohort_promoted',
      targetType: 'student',
      targetId: tenantId,
      details: isGraduation
        ? `Graduated ${graduatedCount} student(s) (${academicYear}) to Alumni / MOD-05.`
        : `Promoted ${promotedCount} student(s) to ${targetClass} (${academicYear}).`,
      severity: 'info',
    });

    return {
      success: promotedCount > 0 || graduatedCount > 0,
      promotedCount,
      graduatedCount,
      error:
        promotedCount === 0 && graduatedCount === 0
          ? 'No eligible active students were updated.'
          : undefined,
    };
  }
}
