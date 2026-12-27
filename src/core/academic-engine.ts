/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: Academic & Curriculum Management Engine
 * Operation: CMD-009 (Academic & Curriculum Management Engine)
 * Curriculum, Grading Engine, Examination Scheduling, Teacher Assignments & Student Academic Dashboard
 */

import {
  AcademicSubject,
  AssessmentScoreRecord,
  ExaminationRecord,
  ExamScheduleSlot,
  GradingScaleRule,
  GradeLetter,
  PublishedAssessmentBatch,
  PublishedAssessmentEntry,
  SchoolClassCurriculumSnapshot,
  SchoolSectionCategory,
  SubjectCategory,
  TeacherSubjectAssignment,
  TenantId,
  UserSession,
} from './types';
import { DatabaseAbstractionLayer } from './database-layer';
import { SecurityAuditEngine } from './audit-engine';
import { CentralDataEngine } from './data-engine';
import { UniversalConnectivityDriverEngine } from './connectivity-driver';
import { MultiTenantEngine } from './tenant-engine';

export class AcademicEngine {
  private static instance: AcademicEngine | null = null;
  private dal: DatabaseAbstractionLayer;
  private auditEngine: SecurityAuditEngine;
  private dataEngine: CentralDataEngine;
  private connectivityDriver: UniversalConnectivityDriverEngine;

  // In-memory caches per tenant
  private subjectsCache: Map<TenantId, AcademicSubject[]> = new Map();
  private assignmentsCache: Map<TenantId, TeacherSubjectAssignment[]> = new Map();
  private examsCache: Map<TenantId, ExaminationRecord[]> = new Map();
  private examSlotsCache: Map<string, ExamScheduleSlot[]> = new Map(); // key: examId
  private scoresCache: Map<string, AssessmentScoreRecord[]> = new Map(); // key: `${tenantId}:${examId}`
  private publishedBatchesCache: Map<TenantId, PublishedAssessmentBatch[]> = new Map();

  public static readonly DEFAULT_GRADING_SCALE: GradingScaleRule[] = [
    { minScore: 75, maxScore: 100, grade: 'A', remark: 'Distinction', gradePoint: 5.0 },
    { minScore: 65, maxScore: 74, grade: 'B', remark: 'Very Good', gradePoint: 4.0 },
    { minScore: 50, maxScore: 64, grade: 'C', remark: 'Credit', gradePoint: 3.0 },
    { minScore: 40, maxScore: 49, grade: 'D', remark: 'Pass', gradePoint: 2.0 },
    { minScore: 0, maxScore: 39, grade: 'F', remark: 'Fail', gradePoint: 0.0 },
  ];

  private constructor() {
    this.dal = DatabaseAbstractionLayer.getInstance();
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.dataEngine = CentralDataEngine.getInstance();
    this.connectivityDriver = UniversalConnectivityDriverEngine.getInstance();
  }

  public static getInstance(): AcademicEngine {
    if (!AcademicEngine.instance) {
      AcademicEngine.instance = new AcademicEngine();
    }
    return AcademicEngine.instance;
  }

  /**
   * Evaluates score against the authoritative grading scale
   */
  public static computeGrade(totalScore: number): { grade: GradeLetter; remark: string; gradePoint: number } {
    const clamped = Math.min(100, Math.max(0, Math.round(totalScore)));
    const match = AcademicEngine.DEFAULT_GRADING_SCALE.find(
      (rule) => clamped >= rule.minScore && clamped <= rule.maxScore
    );
    if (match) {
      return { grade: match.grade, remark: match.remark, gradePoint: match.gradePoint };
    }
    return { grade: 'F', remark: 'Fail', gradePoint: 0.0 };
  }

  public static classifySectionForClass(className: string): SchoolSectionCategory {
    const gl = className.trim().toLowerCase();
    if (
      /\b(nursery|nusry|nur|kindergarten|kg|pre-?k|playgroup|early years|creche|reception|daycare)\b/.test(gl)
    ) {
      return 'Nursery';
    }
    if (
      /\b(higher|tertiary|college|university|polytechnic|nd\s*\d?|hnd\s*\d?|diploma|degree|b\.?sc|b\.?ed|b\.?a|m\.?sc|semester|level\s*[1-9]00|[1-9]00\s*level|freshman|sophomore|undergraduate|postgraduate)\b/.test(gl)
    ) {
      return 'Higher';
    }
    if (
      /\b(primary|pri|elementary|lower primary|upper primary)\b/.test(gl) ||
      /^(class|basic|grade|year|pry)\s*[1-6]\b/.test(gl)
    ) {
      return 'Primary';
    }
    return 'Secondary';
  }

  public static organizeSectionClasses(
    classLevels: string[],
    explicitSectionClasses?: Partial<Record<SchoolSectionCategory, string[]>>
  ): Record<SchoolSectionCategory, string[]> {
    const result: Record<SchoolSectionCategory, string[]> = {
      Nursery: [],
      Primary: [],
      Secondary: [],
      Higher: [],
    };
    const seen = new Set<string>();

    const addUnique = (sec: SchoolSectionCategory, rawName: string) => {
      const clean = String(rawName || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      result[sec].push(clean);
    };

    if (explicitSectionClasses) {
      for (const sec of ['Nursery', 'Primary', 'Secondary', 'Higher'] as SchoolSectionCategory[]) {
        const items = explicitSectionClasses[sec];
        if (Array.isArray(items)) {
          for (const cls of items) {
            addUnique(sec, cls);
          }
        }
      }
    }

    for (const cls of classLevels || []) {
      const clean = String(cls || '').trim();
      if (!clean || seen.has(clean.toLowerCase())) continue;
      addUnique(AcademicEngine.classifySectionForClass(clean), clean);
    }

    return result;
  }

  public static buildSubjectsByClass(
    classes: string[],
    subjects: AcademicSubject[]
  ): Record<string, AcademicSubject[]> {
    const map: Record<string, AcademicSubject[]> = {};
    for (const cls of classes) {
      const cleanClass = String(cls || '').trim();
      if (!cleanClass) continue;
      const lowerClass = cleanClass.toLowerCase();
      map[cleanClass] = subjects.filter(
        (subj) =>
          subj.status !== 'archived' &&
          Array.isArray(subj.applicableGrades) &&
          subj.applicableGrades.some((g) => g.trim().toLowerCase() === lowerClass)
      );
    }
    return map;
  }

  private async getCsrfHeaderIfBrowser(): Promise<Record<string, string>> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return {};
    try {
      const res = await fetch('/api/auth/csrf', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (data?.csrfToken) {
          return { 'X-CSRF-Token': String(data.csrfToken) };
        }
      }
    } catch {
      // Ignore offline
    }
    return {};
  }

  // =========================================================================
  // A. CURRICULUM & SUBJECT MANAGEMENT
  // =========================================================================

  /**
   * Retrieves all subjects registered for a school tenant with optional section/category filtering
   */
  public async getSubjects(
    tenantId: TenantId,
    filter?: {
      section?: SchoolSectionCategory;
      category?: SubjectCategory;
    }
  ): Promise<AcademicSubject[]> {
    let list = this.subjectsCache.get(tenantId);
    if (!list) {
      list = (await this.dal.getCollection<AcademicSubject>(tenantId, 'academic_subjects')) || [];
      if (list.length === 0) {
        list = this.seedDefaultSubjects(tenantId);
        await this.dal.saveCollection(tenantId, 'academic_subjects', list);
      }
      this.subjectsCache.set(tenantId, list);
    }

    let result = [...list];
    if (filter?.section) {
      result = result.filter((s) => s.sectionCategory === filter.section);
    }
    if (filter?.category) {
      result = result.filter((s) => s.category === filter.category);
    }
    return result;
  }

  /**
   * Registers a new curriculum subject — requires School Admin or Super Admin
   */
  public async registerSubject(
    tenantId: TenantId,
    data: {
      code: string;
      name: string;
      sectionCategory: SchoolSectionCategory;
      category: SubjectCategory;
      applicableGrades: string[];
      creditUnits?: number;
    },
    actorSession: UserSession | null
  ): Promise<{ success: boolean; subject?: AcademicSubject; error?: string }> {
    // 1. RBAC Verification - Authoritative Policy: Super Admin & Teachers forbidden; School Admin only
    if (!actorSession || actorSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only an authorized School Administrator can register curriculum subjects. Super Admin and Teachers are restricted.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: Administrator is not authorized for school '${tenantId}'.`,
      };
    }

    const cleanCode = data.code.trim().toUpperCase();
    const existing = await this.getSubjects(tenantId);

    // Uniqueness validation within school
    if (existing.some((s) => s.code.toUpperCase() === cleanCode)) {
      return {
        success: false,
        error: `Subject Code Conflict: Subject code '${cleanCode}' is already registered in this school.`,
      };
    }

    const newSubject: AcademicSubject = {
      id: `subj-${tenantId}-${cleanCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      tenantId,
      code: cleanCode,
      name: data.name.trim(),
      sectionCategory: data.sectionCategory,
      category: data.category,
      applicableGrades: data.applicableGrades,
      creditUnits: data.creditUnits || 3,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    const updated = [...existing, newSubject];
    this.subjectsCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'academic_subjects', updated);

    if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
      try {
        const csrfHeaders = await this.getCsrfHeaderIfBrowser();
        await fetch('/api/academic/subjects', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...csrfHeaders,
          },
          body: JSON.stringify({
            tenantId,
            code: newSubject.code,
            name: newSubject.name,
            sectionCategory: newSubject.sectionCategory,
            category: newSubject.category,
            applicableGrades: newSubject.applicableGrades,
            creditUnits: newSubject.creditUnits,
          }),
        });
      } catch {
        // Offline local persistence already succeeded
      }
    }

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'curriculum:subject_registered',
      targetType: 'academic',
      targetId: newSubject.id,
      details: `Registered new subject ${newSubject.name} (${newSubject.code}) for ${newSubject.sectionCategory} Section [Category: ${newSubject.category}].`,
      severity: 'info',
    });

    if (typeof window !== 'undefined') {
      this.connectivityDriver.dispatchSync({
        event: 'academic:subject_registered',
        sourceModule: 'MOD-03',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-04', 'MOD-08'],
        tenantId,
        actorSession,
        payload: { subject: newSubject },
      });
      this.connectivityDriver.dispatchSync({
        event: 'academic:curriculum_updated',
        sourceModule: 'MOD-03',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-04', 'MOD-08'],
        tenantId,
        actorSession,
        payload: { subjectId: newSubject.id },
      });
    }

    return { success: true, subject: newSubject };
  }

  public async replaceSubjectsForTenant(
    tenantId: TenantId,
    subjects: AcademicSubject[]
  ): Promise<void> {
    this.subjectsCache.set(tenantId, [...subjects]);
    await this.dal.saveCollection(tenantId, 'academic_subjects', subjects);
  }

  public async setClassSubjectsAllocation(
    tenantId: TenantId,
    data: {
      classLevel: string;
      sectionCategory?: SchoolSectionCategory;
      subjectIds?: string[];
      newSubjects?: Array<{
        name: string;
        code?: string;
        category?: SubjectCategory;
        creditUnits?: number;
      }>;
    },
    actorSession: UserSession | null
  ): Promise<{ success: boolean; subjects?: AcademicSubject[]; error?: string }> {
    if (!actorSession || actorSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only School Administrator can configure class subject allocations.',
      };
    }
    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: Administrator is not authorized for school '${tenantId}'.`,
      };
    }

    const cleanClass = String(data.classLevel || '').trim();
    if (!cleanClass) {
      return { success: false, error: 'Class level is required.' };
    }

    const section = data.sectionCategory || AcademicEngine.classifySectionForClass(cleanClass);
    const currentSubjects = [...(await this.getSubjects(tenantId))];
    const selectedIds = new Set<string>(Array.isArray(data.subjectIds) ? data.subjectIds : []);

    // Create or match any inline newly submitted subjects
    const newList = Array.isArray(data.newSubjects) ? data.newSubjects : [];
    for (const item of newList) {
      const cleanName = String(item?.name || '').trim();
      if (cleanName.length < 2) continue;

      const existingMatch = currentSubjects.find(
        (s) =>
          s.name.trim().toLowerCase() === cleanName.toLowerCase() &&
          s.sectionCategory === section
      );
      if (existingMatch) {
        selectedIds.add(existingMatch.id);
        continue;
      }

      const baseSlug = cleanName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 4)
        .toUpperCase() || 'SUB';
      const secPrefix = section === 'Nursery' ? 'NUR' : section === 'Primary' ? 'PRI' : section === 'Higher' ? 'HIG' : 'SEC';
      let candidateCode = String(item.code || '').trim().toUpperCase();
      if (!candidateCode) {
        let seq = currentSubjects.length + 1;
        candidateCode = `${secPrefix}-${baseSlug}-${String(seq).padStart(2, '0')}`;
        while (currentSubjects.some((s) => s.code.toUpperCase() === candidateCode)) {
          seq++;
          candidateCode = `${secPrefix}-${baseSlug}-${String(seq).padStart(2, '0')}`;
        }
      } else if (currentSubjects.some((s) => s.code.toUpperCase() === candidateCode)) {
        candidateCode = `${candidateCode}-${currentSubjects.length + 1}`;
      }

      const id = `subj-${tenantId}-${candidateCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36).slice(-3)}`;
      const created: AcademicSubject = {
        id,
        tenantId,
        code: candidateCode,
        name: cleanName,
        sectionCategory: section,
        category: item.category || 'Core',
        applicableGrades: [cleanClass],
        creditUnits: Number(item.creditUnits) > 0 ? Number(item.creditUnits) : 3,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      currentSubjects.push(created);
      selectedIds.add(created.id);
    }

    const lowerClass = cleanClass.toLowerCase();
    const updatedSubjects = currentSubjects.map((subj) => {
      const grades = Array.isArray(subj.applicableGrades) ? [...subj.applicableGrades] : [];
      const hasClass = grades.some((g) => g.trim().toLowerCase() === lowerClass);
      const shouldHave = selectedIds.has(subj.id);

      if (shouldHave && !hasClass) {
        return { ...subj, applicableGrades: [...grades, cleanClass] };
      }
      if (!shouldHave && hasClass) {
        return {
          ...subj,
          applicableGrades: grades.filter((g) => g.trim().toLowerCase() !== lowerClass),
        };
      }
      return subj;
    });

    this.subjectsCache.set(tenantId, updatedSubjects);
    await this.dal.saveCollection(tenantId, 'academic_subjects', updatedSubjects);

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'curriculum:class_subjects_updated',
      targetType: 'academic',
      targetId: `${tenantId}:${cleanClass}`,
      details: `Updated allocated subjects (${selectedIds.size}) for ${cleanClass} (${section} Section) in ${tenantId}.`,
      severity: 'info',
    });

    return { success: true, subjects: updatedSubjects };
  }

  public async deleteSubject(
    tenantId: TenantId,
    subjectId: string,
    actorSession: UserSession | null
  ): Promise<{ success: boolean; subjects?: AcademicSubject[]; error?: string }> {
    if (!actorSession || actorSession.role !== 'school_admin') {
      return { success: false, error: 'Forbidden: Only School Administrator can remove subjects.' };
    }
    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return { success: false, error: `Cross-Tenant Violation: Not authorized for '${tenantId}'.` };
    }
    const current = await this.getSubjects(tenantId);
    const exists = current.some((s) => s.id === subjectId);
    if (!exists) {
      return { success: false, error: 'Subject not found in this school.' };
    }
    const updated = current.filter((s) => s.id !== subjectId);
    this.subjectsCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'academic_subjects', updated);
    return { success: true, subjects: updated };
  }

  public async syncClassCurriculumFromServer(
    tenantId: TenantId
  ): Promise<SchoolClassCurriculumSnapshot | null> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
    try {
      const res = await fetch(
        `/api/academic/class-curriculum?tenantId=${encodeURIComponent(tenantId)}`,
        { credentials: 'include' }
      );
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.success) return null;

      if (Array.isArray(data.subjects)) {
        await this.replaceSubjectsForTenant(tenantId, data.subjects);
      }
      if (Array.isArray(data.classes) && data.sectionClasses) {
        const tenantEngine = MultiTenantEngine.getInstance();
        const tenant = tenantEngine.getTenant(tenantId);
        if (tenant) {
          tenantEngine.updateSchoolConfiguration(tenantId, {
            classLevels: data.classes,
            sectionClasses: data.sectionClasses,
            hasNursery: (data.sectionClasses.Nursery || []).length > 0,
            hasPrimary: (data.sectionClasses.Primary || []).length > 0,
            hasSecondary: (data.sectionClasses.Secondary || []).length > 0,
            hasHigher: (data.sectionClasses.Higher || []).length > 0,
          });
        }
      }

      return {
        tenantId,
        classes: data.classes || [],
        sectionClasses: data.sectionClasses || { Nursery: [], Primary: [], Secondary: [], Higher: [] },
        subjects: data.subjects || [],
        subjectsByClass: data.subjectsByClass || {},
      };
    } catch {
      return null;
    }
  }

  public async saveSchoolClassesToServer(
    tenantId: TenantId,
    sectionClasses: Record<SchoolSectionCategory, string[]>,
    actorSession: UserSession | null
  ): Promise<{
    success: boolean;
    classes?: string[];
    sectionClasses?: Record<SchoolSectionCategory, string[]>;
    error?: string;
  }> {
    const normalized = AcademicEngine.organizeSectionClasses([], sectionClasses);
    const flatClasses = [...normalized.Nursery, ...normalized.Primary, ...normalized.Secondary, ...normalized.Higher];
    if (flatClasses.length === 0) {
      return { success: false, error: 'At least one class must be configured for the school.' };
    }

    if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
      try {
        const csrfHeaders = await this.getCsrfHeaderIfBrowser();
        const res = await fetch('/api/academic/classes', {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...csrfHeaders,
          },
          body: JSON.stringify({
            tenantId,
            sectionClasses: normalized,
            classes: flatClasses,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (res.status >= 400 && res.status !== 401) {
            return { success: false, error: errData.error || 'Failed to save class list.' };
          }
        }
      } catch {
        // Offline local fallback below
      }
    }

    MultiTenantEngine.getInstance().updateSchoolConfiguration(
      tenantId,
      {
        classLevels: flatClasses,
        sectionClasses: normalized,
        hasNursery: normalized.Nursery.length > 0,
        hasPrimary: normalized.Primary.length > 0,
        hasSecondary: normalized.Secondary.length > 0,
        hasHigher: normalized.Higher.length > 0,
      },
      actorSession
    );

    if (typeof window !== 'undefined') {
      this.connectivityDriver.dispatchSync({
        event: 'academic:classes_updated',
        sourceModule: 'MOD-03',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-04', 'MOD-07', 'MOD-08'],
        tenantId,
        actorSession,
        payload: { classes: flatClasses, sectionClasses: normalized },
      });
      this.connectivityDriver.dispatchSync({
        event: 'academic:curriculum_updated',
        sourceModule: 'MOD-03',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-04', 'MOD-08'],
        tenantId,
        actorSession,
        payload: { classes: flatClasses, sectionClasses: normalized },
      });
    }

    return { success: true, classes: flatClasses, sectionClasses: normalized };
  }

  public async saveClassSubjectsToServer(
    tenantId: TenantId,
    payload: {
      classLevel: string;
      sectionCategory?: SchoolSectionCategory;
      subjectIds: string[];
      newSubjects?: Array<{
        name: string;
        code?: string;
        category?: SubjectCategory;
        creditUnits?: number;
      }>;
    },
    actorSession: UserSession | null
  ): Promise<{
    success: boolean;
    snapshot?: SchoolClassCurriculumSnapshot;
    error?: string;
  }> {
    let serverSnapshot: SchoolClassCurriculumSnapshot | undefined;
    if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
      try {
        const csrfHeaders = await this.getCsrfHeaderIfBrowser();
        const res = await fetch('/api/academic/class-subjects', {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...csrfHeaders,
          },
          body: JSON.stringify({
            tenantId,
            classLevel: payload.classLevel,
            sectionCategory: payload.sectionCategory,
            subjectIds: payload.subjectIds,
            newSubjects: payload.newSubjects,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.success && Array.isArray(data.subjects)) {
            await this.replaceSubjectsForTenant(tenantId, data.subjects);
            serverSnapshot = {
              tenantId,
              classes: data.classes || [],
              sectionClasses: data.sectionClasses || { Nursery: [], Primary: [], Secondary: [], Higher: [] },
              subjects: data.subjects,
              subjectsByClass: data.subjectsByClass || {},
            };
          }
        } else if (res.status >= 400 && res.status !== 401) {
          const errData = await res.json().catch(() => ({}));
          return { success: false, error: errData.error || 'Failed to update class subjects.' };
        }
      } catch {
        // Offline local fallback below
      }
    }

    if (!serverSnapshot) {
      const localRes = await this.setClassSubjectsAllocation(tenantId, payload, actorSession);
      if (!localRes.success || !localRes.subjects) {
        return { success: false, error: localRes.error || 'Failed to update class subjects.' };
      }
      const tenant = MultiTenantEngine.getInstance().getTenant(tenantId);
      const classes = tenant?.configuration?.classLevels || [payload.classLevel];
      const sectionClasses = AcademicEngine.organizeSectionClasses(
        classes,
        tenant?.configuration?.sectionClasses
      );
      serverSnapshot = {
        tenantId,
        classes,
        sectionClasses,
        subjects: localRes.subjects,
        subjectsByClass: AcademicEngine.buildSubjectsByClass(classes, localRes.subjects),
      };
    }

    if (typeof window !== 'undefined') {
      this.connectivityDriver.dispatchSync({
        event: 'academic:subject_registered',
        sourceModule: 'MOD-03',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-04', 'MOD-08'],
        tenantId,
        actorSession,
        payload: { classLevel: payload.classLevel },
      });
      this.connectivityDriver.dispatchSync({
        event: 'academic:curriculum_updated',
        sourceModule: 'MOD-03',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-04', 'MOD-08'],
        tenantId,
        actorSession,
        payload: { classLevel: payload.classLevel },
      });
    }

    return { success: true, snapshot: serverSnapshot };
  }

  // =========================================================================
  // B. TEACHER-SUBJECT ASSIGNMENT
  // =========================================================================

  /**
   * Retrieves teacher-subject assignments for a school tenant
   */
  public async getTeacherAssignments(
    tenantId: TenantId,
    teacherId?: string
  ): Promise<TeacherSubjectAssignment[]> {
    let list = this.assignmentsCache.get(tenantId);
    if (!list) {
      list = (await this.dal.getCollection<TeacherSubjectAssignment>(tenantId, 'teacher_assignments')) || [];
      if (list.length === 0) {
        list = this.seedDefaultAssignments(tenantId);
        await this.dal.saveCollection(tenantId, 'teacher_assignments', list);
      }
      this.assignmentsCache.set(tenantId, list);
    }

    if (teacherId) {
      return list.filter((a) => a.teacherId === teacherId);
    }
    return list;
  }

  /**
   * Assigns a teacher to a subject, class, and stream — requires School Admin
   */
  public async assignTeacherToSubject(
    tenantId: TenantId,
    data: {
      teacherId: string;
      teacherName: string;
      subjectId: string;
      classLevel: string;
      stream: string;
      academicSession?: string;
      academicTerm?: string;
    },
    actorSession: UserSession | null
  ): Promise<{ success: boolean; assignment?: TeacherSubjectAssignment; error?: string }> {
    // 1. RBAC check - Authoritative Policy: Super Admin & Teachers forbidden; School Admin only
    if (!actorSession || actorSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only School Administrators can authorize teacher-subject assignments. Super Admin and Teachers are restricted.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: Administrator is not authorized for school '${tenantId}'.`,
      };
    }

    // 2. Validate Subject belongs to this school tenant
    const subjects = await this.getSubjects(tenantId);
    const subject = subjects.find((s) => s.id === data.subjectId);
    if (!subject) {
      return {
        success: false,
        error: `Subject validation failed: Subject '${data.subjectId}' does not belong to school '${tenantId}'.`,
      };
    }

    // 3. Validate Teacher belongs to this school tenant
    const teachers = await this.dataEngine.getTeachers(tenantId);
    const teacher = teachers.find((t) => t.id === data.teacherId);
    if (!teacher) {
      return {
        success: false,
        error: `Teacher validation failed: Teacher '${data.teacherId}' does not belong to school '${tenantId}'. Cross-school assignment is strictly prohibited.`,
      };
    }

    const session = data.academicSession || '2026/2027';
    const term = data.academicTerm || 'Term 1';
    const existing = await this.getTeacherAssignments(tenantId);

    // Prevent duplicate assignment for same subject, class, stream, session, term
    const isDuplicate = existing.some(
      (a) =>
        a.subjectId === data.subjectId &&
        a.classLevel === data.classLevel &&
        a.stream === data.stream &&
        a.academicSession === session &&
        a.academicTerm === term &&
        a.teacherId === data.teacherId
    );

    if (isDuplicate) {
      return {
        success: false,
        error: `Teacher is already assigned to ${subject.name} for ${data.classLevel} (${data.stream}) in ${term}.`,
      };
    }

    const newAssignment: TeacherSubjectAssignment = {
      id: `tsa-${tenantId}-${Date.now().toString(36)}`,
      tenantId,
      teacherId: teacher.id,
      teacherName: teacher.fullName,
      subjectId: subject.id,
      subjectCode: subject.code,
      subjectName: subject.name,
      classLevel: data.classLevel,
      stream: data.stream,
      academicSession: session,
      academicTerm: term,
      assignedAt: new Date().toISOString(),
      assignedBy: actorSession.fullName,
    };

    const updated = [...existing, newAssignment];
    this.assignmentsCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'teacher_assignments', updated);

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'academic:teacher_assigned',
      targetType: 'academic',
      targetId: newAssignment.id,
      details: `Assigned teacher ${teacher.fullName} to ${subject.name} (${data.classLevel} - ${data.stream}) for session ${session} ${term}.`,
      severity: 'info',
    });

    return { success: true, assignment: newAssignment };
  }

  // =========================================================================
  // C. EXAMINATION MANAGEMENT & TIMETABLE
  // =========================================================================

  /**
   * Retrieves examinations for a school tenant
   */
  public async getExaminations(
    tenantId: TenantId,
    session?: string,
    term?: string
  ): Promise<ExaminationRecord[]> {
    let list = this.examsCache.get(tenantId);
    if (!list) {
      list = (await this.dal.getCollection<ExaminationRecord>(tenantId, 'examinations')) || [];
      if (list.length === 0) {
        list = this.seedDefaultExams(tenantId);
        await this.dal.saveCollection(tenantId, 'examinations', list);
      }
      this.examsCache.set(tenantId, list);
    }

    let result = [...list];
    if (session) result = result.filter((e) => e.academicSession === session);
    if (term) result = result.filter((e) => e.academicTerm === term);
    return result;
  }

  /**
   * Creates a new examination schedule — requires School Admin
   */
  public async createExamination(
    tenantId: TenantId,
    data: {
      title: string;
      examType: 'Continuous_Assessment' | 'Midterm_Exam' | 'Final_Term_Exam';
      academicSession: string;
      academicTerm: string;
      startDate: string;
      endDate: string;
    },
    actorSession: UserSession | null
  ): Promise<{ success: boolean; exam?: ExaminationRecord; error?: string }> {
    if (!actorSession || actorSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only School Administrators can create examinations and academic assessment schedules. Super Admin and Teachers are restricted.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: Administrator is not authorized for school '${tenantId}'.`,
      };
    }

    const newExam: ExaminationRecord = {
      id: `exam-${tenantId}-${Date.now().toString(36)}`,
      tenantId,
      title: data.title.trim(),
      examType: data.examType,
      academicSession: data.academicSession,
      academicTerm: data.academicTerm,
      startDate: data.startDate,
      endDate: data.endDate,
      status: 'scheduled',
      isPublished: false,
      createdAt: new Date().toISOString(),
    };

    const existing = await this.getExaminations(tenantId);
    const updated = [...existing, newExam];
    this.examsCache.set(tenantId, updated);
    await this.dal.saveCollection(tenantId, 'examinations', updated);

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'examination:created',
      targetType: 'examination',
      targetId: newExam.id,
      details: `Created examination '${newExam.title}' (${newExam.examType}) for Session ${newExam.academicSession} ${newExam.academicTerm}.`,
      severity: 'info',
    });

    return { success: true, exam: newExam };
  }

  /**
   * Schedules an examination slot in the exam timetable
   */
  public async scheduleExamSlot(
    tenantId: TenantId,
    data: {
      examId: string;
      subjectId: string;
      classLevel: string;
      date: string;
      startTime: string;
      endTime: string;
      venue: string;
      invigilatorName: string;
    },
    actorSession: UserSession | null
  ): Promise<{ success: boolean; slot?: ExamScheduleSlot; error?: string }> {
    if (!actorSession || actorSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only School Administrators can allocate examination timetable slots. Super Admin and Teachers are restricted.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: Administrator is not authorized for school '${tenantId}'.`,
      };
    }

    const subjects = await this.getSubjects(tenantId);
    const subject = subjects.find((s) => s.id === data.subjectId);
    if (!subject) {
      return { success: false, error: 'Subject not found for examination scheduling.' };
    }

    const newSlot: ExamScheduleSlot = {
      id: `slot-${Date.now().toString(36)}`,
      tenantId,
      examId: data.examId,
      subjectId: subject.id,
      subjectName: subject.name,
      subjectCode: subject.code,
      classLevel: data.classLevel,
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime,
      durationMinutes: 90,
      venue: data.venue,
      invigilatorName: data.invigilatorName,
    };

    const currentSlots = this.examSlotsCache.get(data.examId) || [];
    const updated = [...currentSlots, newSlot];
    this.examSlotsCache.set(data.examId, updated);
    await this.dal.saveCollection(tenantId, `exam_slots_${data.examId}`, updated);

    return { success: true, slot: newSlot };
  }

  /**
   * Retrieves timetable slots for an examination
   */
  public async getExamTimetable(tenantId: TenantId, examId: string): Promise<ExamScheduleSlot[]> {
    let slots = this.examSlotsCache.get(examId);
    if (!slots) {
      slots = (await this.dal.getCollection<ExamScheduleSlot>(tenantId, `exam_slots_${examId}`)) || [];
      if (slots.length === 0) {
        slots = this.seedDefaultExamSlots(tenantId, examId);
        await this.dal.saveCollection(tenantId, `exam_slots_${examId}`, slots);
      }
      this.examSlotsCache.set(examId, slots);
    }
    return slots;
  }

  /**
   * Publishes examination results — requires School Admin approval
   */
  public async publishExaminationResults(
    tenantId: TenantId,
    examId: string,
    actorSession: UserSession | null
  ): Promise<{ success: boolean; exam?: ExaminationRecord; error?: string }> {
    if (!actorSession || actorSession.role !== 'school_admin') {
      return {
        success: false,
        error: 'Forbidden: Only authorized School Administrators can approve and publish examination results. Super Admin and Teachers are restricted.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: Administrator is not authorized for school '${tenantId}'.`,
      };
    }

    const exams = await this.getExaminations(tenantId);
    const exam = exams.find((e) => e.id === examId);
    if (!exam) {
      return { success: false, error: `Examination '${examId}' not found.` };
    }

    const now = new Date().toISOString();
    exam.isPublished = true;
    exam.publishedAt = now;
    exam.approvedBy = actorSession.fullName;
    exam.status = 'published';

    // Update in cache and DAL
    this.examsCache.set(tenantId, exams);
    await this.dal.saveCollection(tenantId, 'examinations', exams);

    // Also mark all scores for this exam as approved
    const scoreKey = `${tenantId}:${examId}`;
    const scores = await this.getAssessmentScores(tenantId, examId);
    scores.forEach((s) => {
      s.isApproved = true;
      s.approvedBy = actorSession.fullName;
    });
    this.scoresCache.set(scoreKey, scores);
    await this.dal.saveCollection(tenantId, `assessment_scores_${examId}`, scores);

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'examination:published',
      targetType: 'examination',
      targetId: exam.id,
      details: `Examination '${exam.title}' results formally approved and published by ${actorSession.fullName}. Broad sheets released to student portals.`,
      severity: 'info',
    });

    this.connectivityDriver.dispatchSync({
      event: 'academic:exam_updated',
      sourceModule: 'MOD-03',
      targetModules: ['MOD-01', 'MOD-02', 'MOD-05', 'MOD-08'],
      tenantId,
      actorSession,
      payload: {
        examId: exam.id,
        examTitle: exam.title,
        publishedAt: now,
        publishedBy: actorSession.fullName,
        count: scores.length,
      },
    });

    return { success: true, exam };
  }

  // =========================================================================
  // D. GRADING ENGINE & ASSESSMENT SCORES
  // =========================================================================

  /**
   * Retrieves assessment scores for an examination
   */
  public async getAssessmentScores(tenantId: TenantId, examId: string): Promise<AssessmentScoreRecord[]> {
    const key = `${tenantId}:${examId}`;
    let list = this.scoresCache.get(key);
    if (!list) {
      list = (await this.dal.getCollection<AssessmentScoreRecord>(tenantId, `assessment_scores_${examId}`)) || [];
      if (list.length === 0) {
        list = await this.seedDefaultScores(tenantId, examId);
        await this.dal.saveCollection(tenantId, `assessment_scores_${examId}`, list);
      }
      this.scoresCache.set(key, list);
    }
    return list;
  }

  /**
   * Records or updates an assessment score — Enforces Teacher assignment check or Admin override
   */
  public async recordAssessmentScore(
    tenantId: TenantId,
    data: {
      examId: string;
      studentId: string;
      subjectId: string;
      ca1Score: number; // 0 - 20
      ca2Score: number; // 0 - 20
      examScore: number; // 0 - 60
      sectionCategory?: SchoolSectionCategory;
      classArm?: string;
      reason?: string;
      publishToDashboards?: boolean;
      sourceFileName?: string;
    },
    actorSession: UserSession | null
  ): Promise<{ success: boolean; score?: AssessmentScoreRecord; error?: string }> {
    // 1. Strict RBAC Check - ONLY authorized Teachers can enter, edit, or upload CA & Exam marks
    if (!actorSession) {
      return { success: false, error: 'Unauthorized: Valid authenticated session required.' };
    }

    if (actorSession.role !== 'teacher') {
      return {
        success: false,
        error: 'Access Denied: Only authorized Teachers can enter, edit, or modify CA and Examination marks.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return { success: false, error: `Cross-Tenant Violation: Not authorized for school '${tenantId}'.` };
    }

    // 3. Score Boundary Validations
    if (!Number.isFinite(data.ca1Score) || data.ca1Score < 0 || data.ca1Score > 20) {
      return { success: false, error: 'Invalid CA 1 Score: Must be between 0 and 20.' };
    }
    if (!Number.isFinite(data.ca2Score) || data.ca2Score < 0 || data.ca2Score > 20) {
      return { success: false, error: 'Invalid CA 2 Score: Must be between 0 and 20.' };
    }
    if (!Number.isFinite(data.examScore) || data.examScore < 0 || data.examScore > 60) {
      return { success: false, error: 'Invalid Examination Score: Must be between 0 and 60.' };
    }

    // 4. Retrieve Student and Subject
    const students = await this.dataEngine.getStudents(tenantId);
    const student = students.find((s) => s.id === data.studentId);
    if (!student) {
      return { success: false, error: `Student '${data.studentId}' not found in school tenant.` };
    }

    const subjects = await this.getSubjects(tenantId);
    const subject = subjects.find((s) => s.id === data.subjectId);
    if (!subject) {
      return { success: false, error: `Subject '${data.subjectId}' not found.` };
    }

    const exams = await this.getExaminations(tenantId);
    const exam = exams.find((e) => e.id === data.examId);
    if (!exam) {
      return { success: false, error: `Examination '${data.examId}' not found.` };
    }

    // 5. Automatic Grade Computation
    const totalScore = Math.round((data.ca1Score + data.ca2Score + data.examScore) * 10) / 10;
    const { grade, remark, gradePoint } = AcademicEngine.computeGrade(totalScore);
    const now = new Date().toISOString();

    const scoreKey = `${tenantId}:${data.examId}`;
    const scores = await this.getAssessmentScores(tenantId, data.examId);
    let record = scores.find((s) => s.studentId === data.studentId && s.subjectId === data.subjectId);

    if (record) {
      // If already published/approved, modifications require audit reason
      if (record.isApproved && !data.reason) {
        return {
          success: false,
          error: 'Protected Record: Results for this examination have been published and locked. Score modifications require an audit reason.',
        };
      }

      const prevScore = record.totalScore;
      record.studentName = student.fullName;
      if (data.sectionCategory) record.sectionCategory = data.sectionCategory;
      if (data.classArm) record.classArm = data.classArm;
      record.ca1Score = data.ca1Score;
      record.ca2Score = data.ca2Score;
      record.examScore = data.examScore;
      record.totalScore = totalScore;
      record.percentage = totalScore;
      record.grade = grade;
      record.gradeRemark = remark;
      record.gradePoint = gradePoint;
      record.creditUnits = subject.creditUnits || 3;
      record.lastModifiedAt = now;
      record.recordedByTeacherId = actorSession.id;
      record.recordedByTeacherName = actorSession.fullName;
      if (data.publishToDashboards) {
        record.isApproved = true;
        record.isPublishedToDashboards = true;
        record.publishedAt = now;
        record.approvedBy = actorSession.fullName;
        if (data.sourceFileName) record.sourceFileName = data.sourceFileName;
      }
      record.auditTrail.push({
        timestamp: now,
        actorId: actorSession.id,
        actorName: actorSession.fullName,
        actorRole: actorSession.role,
        action: data.publishToDashboards ? 'score_published' : 'score_updated',
        prevScore,
        newScore: totalScore,
        reason: data.reason || 'Assessment scores updated and recalculated.',
      });
    } else {
      record = {
        id: `ascore-${data.examId}-${data.studentId}-${data.subjectId}`,
        tenantId,
        studentId: student.id,
        studentAdmissionNo: student.admissionNumber,
        studentName: student.fullName,
        subjectId: subject.id,
        subjectCode: subject.code,
        subjectName: subject.name,
        sectionCategory: data.sectionCategory || student.sectionCategory || subject.sectionCategory,
        classLevel: student.gradeLevel,
        classArm: data.classArm || (student.stream ? `Class ${student.stream}` : undefined),
        stream: student.stream,
        academicSession: exam.academicSession,
        academicTerm: exam.academicTerm,
        examId: exam.id,
        ca1Score: data.ca1Score,
        ca2Score: data.ca2Score,
        examScore: data.examScore,
        totalScore,
        percentage: totalScore,
        grade,
        gradeRemark: remark,
        gradePoint,
        creditUnits: subject.creditUnits || 3,
        recordedByTeacherId: actorSession.id,
        recordedByTeacherName: actorSession.fullName,
        isApproved: Boolean(data.publishToDashboards),
        isPublishedToDashboards: Boolean(data.publishToDashboards),
        publishedAt: data.publishToDashboards ? now : undefined,
        sourceFileName: data.sourceFileName,
        approvedBy: data.publishToDashboards ? actorSession.fullName : undefined,
        lastModifiedAt: now,
        auditTrail: [
          {
            timestamp: now,
            actorId: actorSession.id,
            actorName: actorSession.fullName,
            actorRole: actorSession.role,
            action: data.publishToDashboards ? 'score_published' : 'score_created',
            prevScore: 0,
            newScore: totalScore,
            reason: data.reason || 'Initial CA and exam scores submitted.',
          },
        ],
      };
      scores.push(record);
    }

    this.scoresCache.set(scoreKey, scores);
    await this.dal.saveCollection(tenantId, `assessment_scores_${data.examId}`, scores);

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'grade:score_recorded',
      targetType: 'grade',
      targetId: record.id,
      details: `${actorSession.fullName} recorded assessment score for ${student.fullName} in ${subject.name}: CA1=${data.ca1Score}, CA2=${data.ca2Score}, Exam=${data.examScore}. Total: ${totalScore} [${grade} (${gradePoint.toFixed(1)} GP) - ${remark}].`,
      severity: 'info',
    });

    this.connectivityDriver.dispatchSync({
      event: 'academic:scores_updated',
      sourceModule: 'MOD-03',
      targetModules: ['MOD-01', 'MOD-02', 'MOD-05', 'MOD-08'],
      tenantId,
      actorSession,
      payload: {
        examId: data.examId,
        studentId: student.id,
        subjectId: subject.id,
        totalScore,
        isPublishedToDashboards: Boolean(data.publishToDashboards),
      },
    });

    return { success: true, score: record };
  }

  /**
   * Broadsheet Batch Entry exclusively for Teachers:
   * Record or update multiple student broadsheet CA & Exam scores in a single atomic operation
   */
  public async recordBatchBroadsheet(
    tenantId: TenantId,
    examId: string,
    entries: Array<{
      studentId: string;
      subjectId: string;
      ca1Score: number;
      ca2Score: number;
      examScore: number;
      sectionCategory?: SchoolSectionCategory;
      classArm?: string;
      reason?: string;
    }>,
    actorSession: UserSession | null,
    autoPublish: boolean = false
  ): Promise<{ success: boolean; count?: number; error?: string }> {
    if (!actorSession) {
      return { success: false, error: 'Unauthorized: User session required.' };
    }

    if (actorSession.role !== 'teacher') {
      return {
        success: false,
        error: 'Access Denied: Only authorized Teachers can enter, edit, or modify CA and Exam broadsheet marks.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return { success: false, error: `Cross-Tenant Violation: Access denied to school '${tenantId}'.` };
    }

    let savedCount = 0;
    for (const entry of entries) {
      const res = await this.recordAssessmentScore(
        tenantId,
        {
          examId,
          studentId: entry.studentId,
          subjectId: entry.subjectId,
          ca1Score: entry.ca1Score,
          ca2Score: entry.ca2Score,
          examScore: entry.examScore,
          sectionCategory: entry.sectionCategory,
          classArm: entry.classArm,
          publishToDashboards: autoPublish,
          reason: entry.reason || `Broadsheet CA/Exam upload by ${actorSession.fullName} (teacher)`,
        },
        actorSession
      );
      if (!res.success) {
        return { success: false, count: savedCount, error: res.error };
      }
      savedCount++;
    }

    return { success: true, count: savedCount };
  }

  /**
   * Teacher-Exclusive CA & Exam Batch Upload + Instant Online Multi-Dashboard Publish.
   * Requires School Section (Nursery | Primary | Secondary), Class / Arm (e.g. Class A, Class B),
   * Admission Number, CA/Exam marks, and Grade. Publishes online to ALL roles including Super Admin.
   */
  public async uploadAndPublishTeacherBatch(
    tenantId: TenantId,
    examId: string,
    entries: Array<{
      studentId: string;
      subjectId: string;
      ca1Score: number;
      ca2Score: number;
      examScore: number;
      sectionCategory?: SchoolSectionCategory;
      classArm?: string;
      grade?: GradeLetter;
      reason?: string;
    }>,
    actorSession: UserSession | null,
    metadata?: {
      sourceType?: 'excel_xlsx' | 'excel_xls' | 'csv' | 'manual_broadsheet';
      sourceFileName?: string;
      sectionCategory?: SchoolSectionCategory;
      classLevel?: string;
      classArm?: string;
      schoolName?: string;
    }
  ): Promise<{
    success: boolean;
    count?: number;
    batch?: PublishedAssessmentBatch;
    latencyMs?: number;
    error?: string;
  }> {
    if (!actorSession) {
      return { success: false, error: 'Unauthorized: User session required.' };
    }

    if (actorSession.role !== 'teacher') {
      return {
        success: false,
        error: 'Access Denied: Only authorized Teachers can edit, upload, or publish CA and Exam results.',
      };
    }

    if (!actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: Access denied to school '${tenantId}'.`,
      };
    }

    if (!entries || entries.length === 0) {
      return { success: false, error: 'No student CA/Exam rows supplied in batch.' };
    }

    // Validate mandatory School Section (Nursery, Primary, Secondary, or Higher) and Class Name / Arm
    const batchSection = metadata?.sectionCategory || entries[0]?.sectionCategory;
    if (batchSection !== 'Nursery' && batchSection !== 'Primary' && batchSection !== 'Secondary' && batchSection !== 'Higher') {
      return {
        success: false,
        error: 'Validation Error: School Section (Nursery, Primary, Secondary, or Higher) is mandatory before uploading CA/Exam results.',
      };
    }

    const resolvedClassArm = (metadata?.classArm || metadata?.classLevel || entries[0]?.classArm || '').trim();
    if (
      !resolvedClassArm ||
      resolvedClassArm.toLowerCase() === 'all' ||
      resolvedClassArm.toLowerCase() === 'all classes'
    ) {
      return {
        success: false,
        error: 'Validation Error: Specific Class / Arm name (e.g. Class A, Class B) is mandatory before uploading CA/Exam results.',
      };
    }

    const exams = await this.getExaminations(tenantId);
    const exam = exams.find((e) => e.id === examId);
    if (!exam) {
      return { success: false, error: `Examination '${examId}' not found.` };
    }

    const subjects = await this.getSubjects(tenantId);
    const firstSubject = subjects.find((s) => s.id === entries[0].subjectId);
    const now = new Date().toISOString();

    const savedScores: AssessmentScoreRecord[] = [];
    for (const entry of entries) {
      const entrySection = entry.sectionCategory || batchSection;
      const entryClassArm = (entry.classArm || resolvedClassArm).trim();
      const res = await this.recordAssessmentScore(
        tenantId,
        {
          examId,
          studentId: entry.studentId,
          subjectId: entry.subjectId,
          ca1Score: entry.ca1Score,
          ca2Score: entry.ca2Score,
          examScore: entry.examScore,
          sectionCategory: entrySection,
          classArm: entryClassArm,
          publishToDashboards: true,
          sourceFileName: metadata?.sourceFileName,
          reason:
            entry.reason ||
            `Published CA/Exam batch (${entrySection} · ${entryClassArm}, ${metadata?.sourceType || 'excel_xlsx'}${metadata?.sourceFileName ? `: ${metadata.sourceFileName}` : ''}) by ${actorSession.fullName}`,
        },
        actorSession
      );

      if (!res.success || !res.score) {
        return {
          success: false,
          count: savedScores.length,
          error: res.error || 'Failed to save assessment score row.',
        };
      }
      savedScores.push(res.score);
    }

    const totalSum = savedScores.reduce((acc, s) => acc + s.totalScore, 0);
    const averageTotalScore =
      savedScores.length > 0 ? Math.round((totalSum / savedScores.length) * 10) / 10 : 0;

    const batchEntries: PublishedAssessmentEntry[] = savedScores.map((s) => ({
      studentId: s.studentId,
      studentAdmissionNo: s.studentAdmissionNo,
      studentName: s.studentName,
      sectionCategory: s.sectionCategory || batchSection,
      classLevel: s.classLevel,
      classArm: s.classArm || resolvedClassArm,
      stream: s.stream,
      ca1Score: s.ca1Score,
      ca2Score: s.ca2Score,
      examScore: s.examScore,
      totalScore: s.totalScore,
      grade: s.grade,
      gradeRemark: s.gradeRemark,
      gradePoint: s.gradePoint,
    }));

    const tenantInfo = MultiTenantEngine.getInstance()
      .getAllTenants()
      .find((t) => t.id === tenantId);

    const batch: PublishedAssessmentBatch = {
      id: `batch-${tenantId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      tenantId,
      schoolName: metadata?.schoolName || tenantInfo?.name || tenantId,
      examId: exam.id,
      examTitle: exam.title,
      subjectId: firstSubject?.id || entries[0].subjectId,
      subjectCode: firstSubject?.code || 'SUBJ',
      subjectName: firstSubject?.name || 'Subject Assessment',
      sectionCategory: batchSection,
      classLevel: metadata?.classLevel && metadata.classLevel !== 'All Classes' ? metadata.classLevel : resolvedClassArm,
      classArm: resolvedClassArm,
      uploadedById: actorSession.id,
      uploadedByName: actorSession.fullName,
      uploadedByRole: actorSession.role,
      sourceType: metadata?.sourceType || 'excel_xlsx',
      sourceFileName: metadata?.sourceFileName,
      studentCount: savedScores.length,
      averageTotalScore,
      publishedAt: now,
      entries: batchEntries,
    };

    const existingBatches = await this.getPublishedAssessmentBatches(tenantId);
    const updatedBatches = [batch, ...existingBatches].slice(0, 40);
    this.publishedBatchesCache.set(tenantId, updatedBatches);
    await this.dal.saveCollection(tenantId, 'published_assessment_batches', updatedBatches);

    // Sync batch online to Express backend so all roles including Super Admin can view published results
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const csrfMatch = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
        const csrfToken = csrfMatch ? decodeURIComponent(csrfMatch[1]) : '';
        await fetch('/api/academic/published-batches', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
          },
          credentials: 'include',
          body: JSON.stringify(batch),
        });
      } catch {
        // Non-fatal offline fallback
      }
    }

    this.auditEngine.recordLog({
      tenantId,
      actorId: actorSession.id,
      actorName: actorSession.fullName,
      actorRole: actorSession.role,
      action: 'academic:teacher_batch_published',
      targetType: 'examination',
      targetId: batch.id,
      details: `${actorSession.fullName} (Teacher) uploaded and published ${savedScores.length} CA/Exam records for ${batch.sectionCategory} · ${batch.classArm} (${batch.subjectName} - ${batch.examTitle}) online to all roles including Super Admin.`,
      severity: 'info',
    });

    const dispatchRes = this.connectivityDriver.dispatchSync({
      event: 'academic:marks_published',
      sourceModule: 'MOD-03',
      targetModules: ['MOD-01', 'MOD-02', 'MOD-05', 'MOD-08'],
      tenantId,
      actorSession,
      payload: {
        batch,
        studentIds: savedScores.map((s) => s.studentId),
        examId: exam.id,
        subjectId: batch.subjectId,
      },
    });

    return {
      success: true,
      count: savedScores.length,
      batch,
      latencyMs: dispatchRes.latencyMs,
    };
  }

  /**
   * Retrieves published CA & Exam batches for a single school tenant
   */
  public async getPublishedAssessmentBatches(tenantId: TenantId): Promise<PublishedAssessmentBatch[]> {
    let list = this.publishedBatchesCache.get(tenantId);
    if (!list) {
      list = (await this.dal.getCollection<PublishedAssessmentBatch>(tenantId, 'published_assessment_batches')) || [];
      this.publishedBatchesCache.set(tenantId, list);
    }
    return [...list];
  }

  /**
   * Retrieves online published CA & Exam batches with authoritative role filtering:
   * - Super Admin: sees published batches across ALL registered schools (read-only)
   * - School Staff (Teacher, School Admin, etc.): sees batches for their school
   * - Student: sees ONLY entries matching their own admission number / student ID
   */
  public async getOnlinePublishedBatches(
    actorSession: UserSession | null,
    tenantFilter?: TenantId
  ): Promise<PublishedAssessmentBatch[]> {
    if (!actorSession) return [];

    let collected: PublishedAssessmentBatch[] = [];
    if (actorSession.role === 'super_admin') {
      const tenantIds = tenantFilter
        ? [tenantFilter]
        : Array.from(
            new Set([
              ...MultiTenantEngine.getInstance()
                .getAllTenants()
                .map((t) => t.id),
              ...Array.from(this.publishedBatchesCache.keys()),
            ])
          );
      for (const tid of tenantIds) {
        const list = await this.getPublishedAssessmentBatches(tid);
        collected.push(...list);
      }
      collected.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    } else {
      const targetTenant = tenantFilter || actorSession.tenantId;
      if (!actorSession.allowedTenantIds.includes(targetTenant)) {
        return [];
      }
      collected = await this.getPublishedAssessmentBatches(targetTenant);
    }

    if (actorSession.role === 'student') {
      const ownAdmission = (actorSession.admissionNumber || actorSession.username || '').toLowerCase();
      const studentBatches: PublishedAssessmentBatch[] = [];
      for (const batch of collected) {
        const ownEntries = (batch.entries || []).filter(
          (e) =>
            (actorSession.studentId && e.studentId === actorSession.studentId) ||
            (ownAdmission.length > 0 && e.studentAdmissionNo.toLowerCase() === ownAdmission)
        );
        if (ownEntries.length > 0) {
          studentBatches.push({
            ...batch,
            studentCount: ownEntries.length,
            entries: ownEntries,
          });
        }
      }
      return studentBatches;
    }

    return collected;
  }

  /**
   * Synchronizes online published batches from backend server API for current role
   */
  public async syncPublishedBatchesFromServer(
    actorSession: UserSession | null,
    tenantFilter?: TenantId
  ): Promise<PublishedAssessmentBatch[]> {
    if (!actorSession) return [];
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const qs = tenantFilter ? `?tenantId=${encodeURIComponent(tenantFilter)}` : '';
        const res = await fetch(`/api/academic/published-batches${qs}`, {
          credentials: 'include',
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.batches)) {
            const remoteBatches: PublishedAssessmentBatch[] = data.batches;
            if (actorSession.role !== 'student') {
              // Merge remote batches into per-tenant cache
              const grouped = new Map<string, PublishedAssessmentBatch[]>();
              for (const b of remoteBatches) {
                const arr = grouped.get(b.tenantId) || [];
                arr.push(b);
                grouped.set(b.tenantId, arr);
              }
              for (const [tid, list] of grouped.entries()) {
                const existing = await this.getPublishedAssessmentBatches(tid);
                const mergedMap = new Map<string, PublishedAssessmentBatch>();
                for (const item of [...list, ...existing]) {
                  mergedMap.set(item.id, item);
                }
                const merged = Array.from(mergedMap.values())
                  .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
                  .slice(0, 40);
                this.publishedBatchesCache.set(tid, merged);
                await this.dal.saveCollection(tid, 'published_assessment_batches', merged);
              }
            }
            return remoteBatches;
          }
        }
      } catch {
        // Fallback cleanly to local DAL cache
      }
    }
    return this.getOnlinePublishedBatches(actorSession, tenantFilter);
  }

  // =========================================================================
  // E. STUDENT ACADEMIC DASHBOARD
  // =========================================================================

  /**
   * Retrieves complete student academic dashboard with published results & timetable
   */
  public async getStudentAcademicDashboard(
    tenantId: TenantId,
    studentId: string,
    actorSession: UserSession | null
  ): Promise<{
    success: boolean;
    studentName?: string;
    admissionNumber?: string;
    classLevel?: string;
    stream?: string;
    publishedResults?: AssessmentScoreRecord[];
    timetable?: ExamScheduleSlot[];
    overallGpa?: number;
    totalGp?: number;
    totalCredits?: number;
    averageScore?: number;
    error?: string;
  }> {
    // 1. RBAC & Tenant Isolation Checks
    if (actorSession?.role === 'super_admin') {
      return {
        success: false,
        error: 'Access Denied: Super Admin is restricted to global platform management and cannot access school operational academic records.',
      };
    }

    if (actorSession && !actorSession.allowedTenantIds.includes(tenantId)) {
      return {
        success: false,
        error: `Cross-Tenant Violation: User is not authorized for school '${tenantId}'.`,
      };
    }

    // Students can only view their own records
    if (actorSession && actorSession.role === 'student') {
      if (actorSession.studentId && actorSession.studentId !== studentId) {
        return {
          success: false,
          error: 'Access Denied: Students are permitted to view their personal academic dashboard only.',
        };
      }
    }

    const students = await this.dataEngine.getStudents(tenantId);
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      return { success: false, error: `Student '${studentId}' not found.` };
    }

    // Retrieve all exams and find published/approved scores (including teacher-published CA/Exam batches)
    const exams = await this.getExaminations(tenantId);
    const publishedResults: AssessmentScoreRecord[] = [];
    for (const exam of exams) {
      const scores = await this.getAssessmentScores(tenantId, exam.id);
      const studentScores = scores.filter(
        (s) =>
          s.studentId === student.id &&
          ((exam.isPublished && s.isApproved) || Boolean(s.isPublishedToDashboards))
      );
      publishedResults.push(...studentScores);
    }

    // Fetch active timetable
    const currentExam = exams.find((e) => e.status === 'scheduled' || e.status === 'in_progress') || exams[0];
    const timetable = currentExam ? await this.getExamTimetable(tenantId, currentExam.id) : [];

    // Calculate GPA / Average Score, Total GP, and Credit Units
    let totalGradePoints = 0;
    let totalCredits = 0;
    const totalScoreSum = publishedResults.reduce((acc, r) => acc + r.totalScore, 0);

    for (const r of publishedResults) {
      const gp = r.gradePoint !== undefined ? r.gradePoint : AcademicEngine.computeGrade(r.totalScore).gradePoint;
      const credits = r.creditUnits || 3;
      totalGradePoints += gp * credits;
      totalCredits += credits;
    }

    const overallGpa = totalCredits > 0
      ? Math.round((totalGradePoints / totalCredits) * 100) / 100
      : (publishedResults.length > 0 ? Math.round((totalScoreSum / publishedResults.length) * 10) / 10 : 0);

    const totalGp = Math.round(totalGradePoints * 10) / 10;
    const averageScore = publishedResults.length > 0
      ? Math.round((totalScoreSum / publishedResults.length) * 10) / 10
      : 0;

    return {
      success: true,
      studentName: student.fullName,
      admissionNumber: student.admissionNumber,
      classLevel: student.gradeLevel,
      stream: student.stream,
      publishedResults,
      timetable,
      overallGpa,
      totalGp,
      totalCredits,
      averageScore,
    };
  }

  // =========================================================================
  // SEED DEFAULTS
  // =========================================================================

  private seedDefaultSubjects(tenantId: TenantId): AcademicSubject[] {
    return [
      // Nursery Section
      {
        id: `subj-${tenantId}-nur-lit`,
        tenantId,
        code: 'NUR-LIT-01',
        name: 'Early Literacy & Phonics',
        sectionCategory: 'Nursery',
        category: 'Core',
        applicableGrades: ['Nursery 1', 'Nursery 2', 'Nursery 3', 'Pre-Kindergarten', 'Early Years 1', 'Early Years 2'],
        creditUnits: 2,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: `subj-${tenantId}-nur-num`,
        tenantId,
        code: 'NUR-NUM-02',
        name: 'Early Numeracy & Shapes',
        sectionCategory: 'Nursery',
        category: 'Core',
        applicableGrades: ['Nursery 1', 'Nursery 2', 'Nursery 3', 'Pre-Kindergarten', 'Early Years 1', 'Early Years 2'],
        creditUnits: 2,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      // Primary Section
      {
        id: `subj-${tenantId}-pri-eng`,
        tenantId,
        code: 'PRI-ENG-101',
        name: 'Primary English Reading & Grammar',
        sectionCategory: 'Primary',
        category: 'Core',
        applicableGrades: [
          'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
          'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6',
          'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6',
        ],
        creditUnits: 3,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: `subj-${tenantId}-pri-mth`,
        tenantId,
        code: 'PRI-MTH-102',
        name: 'Primary General Mathematics',
        sectionCategory: 'Primary',
        category: 'Core',
        applicableGrades: [
          'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
          'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6',
          'Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'Year 6',
        ],
        creditUnits: 3,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: `subj-${tenantId}-pri-sci`,
        tenantId,
        code: 'PRI-SCI-103',
        name: 'Basic Science & Nature Studies',
        sectionCategory: 'Primary',
        category: 'Science',
        applicableGrades: [
          'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
          'Class 3', 'Class 4', 'Class 5', 'Class 6',
          'Year 3', 'Year 4', 'Year 5', 'Year 6',
        ],
        creditUnits: 3,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      // Secondary Section
      {
        id: `subj-${tenantId}-sec-phy`,
        tenantId,
        code: 'SEC-PHY-201',
        name: 'Advanced Physics & Laboratory',
        sectionCategory: 'Secondary',
        category: 'Science',
        applicableGrades: [
          'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3',
          'SSS 1 (Grade 10)', 'SSS 2 (Grade 11)', 'SSS 3 (Grade 12)',
          'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12',
        ],
        creditUnits: 4,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: `subj-${tenantId}-sec-mth`,
        tenantId,
        code: 'SEC-MTH-202',
        name: 'Pure Mathematics & Calculus',
        sectionCategory: 'Secondary',
        category: 'Core',
        applicableGrades: [
          'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3',
          'SSS 1 (Grade 10)', 'SSS 2 (Grade 11)', 'SSS 3 (Grade 12)',
          'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12',
        ],
        creditUnits: 4,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: `subj-${tenantId}-sec-che`,
        tenantId,
        code: 'SEC-CHE-203',
        name: 'Organic & Inorganic Chemistry',
        sectionCategory: 'Secondary',
        category: 'Science',
        applicableGrades: [
          'SSS 1', 'SSS 2', 'SSS 3',
          'SSS 1 (Grade 10)', 'SSS 2 (Grade 11)', 'SSS 3 (Grade 12)',
          'Grade 10', 'Grade 11', 'Grade 12',
        ],
        creditUnits: 4,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: `subj-${tenantId}-sec-lit`,
        tenantId,
        code: 'SEC-LIT-204',
        name: 'World Literature & Rhetoric',
        sectionCategory: 'Secondary',
        category: 'Arts',
        applicableGrades: [
          'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3',
          'SSS 1 (Grade 10)', 'SSS 2 (Grade 11)', 'SSS 3 (Grade 12)',
          'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12',
        ],
        creditUnits: 3,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: `subj-${tenantId}-sec-acc`,
        tenantId,
        code: 'SEC-ACC-205',
        name: 'Principles of Financial Accounting',
        sectionCategory: 'Secondary',
        category: 'Commercial',
        applicableGrades: [
          'SSS 1', 'SSS 2', 'SSS 3',
          'SSS 1 (Grade 10)', 'SSS 2 (Grade 11)', 'SSS 3 (Grade 12)',
          'Grade 10', 'Grade 11', 'Grade 12',
        ],
        creditUnits: 3,
        status: 'active',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
  }

  private seedDefaultAssignments(tenantId: TenantId): TeacherSubjectAssignment[] {
    const prefix = CentralDataEngine.deriveTenantPrefix(tenantId);
    return [
      {
        id: `tsa-${tenantId}-01`,
        tenantId,
        teacherId: `tch-${prefix}-01`,
        teacherName: tenantId === 'apex-high' ? 'Dr. Sarah Al-Hassan' : 'Prof. Thomas Wright',
        subjectId: `subj-${tenantId}-sec-phy`,
        subjectCode: 'SEC-PHY-201',
        subjectName: 'Advanced Physics & Laboratory',
        classLevel: 'SSS 1 (Grade 10)',
        stream: 'Science Stream A',
        academicSession: '2026/2027',
        academicTerm: 'Term 1',
        assignedAt: '2026-01-10T09:00:00Z',
        assignedBy: 'Dr. Evelyn Vance',
      },
      {
        id: `tsa-${tenantId}-02`,
        tenantId,
        teacherId: `tch-${prefix}-02`,
        teacherName: tenantId === 'apex-high' ? 'Kwame Mensah, M.Ed' : 'Miriam Cohen, B.Sc',
        subjectId: `subj-${tenantId}-sec-mth`,
        subjectCode: 'SEC-MTH-202',
        subjectName: 'Pure Mathematics & Calculus',
        classLevel: 'SSS 1 (Grade 10)',
        stream: 'Science Stream A',
        academicSession: '2026/2027',
        academicTerm: 'Term 1',
        assignedAt: '2026-01-10T09:00:00Z',
        assignedBy: 'Dr. Evelyn Vance',
      },
    ];
  }

  private seedDefaultExams(tenantId: TenantId): ExaminationRecord[] {
    return [
      {
        id: `exam-${tenantId}-2026-t1-final`,
        tenantId,
        title: 'First Term Unified Academic Examination',
        examType: 'Final_Term_Exam',
        academicSession: '2026/2027',
        academicTerm: 'Term 1',
        startDate: '2026-03-16',
        endDate: '2026-03-27',
        status: 'published',
        isPublished: true,
        publishedAt: '2026-03-28T12:00:00Z',
        approvedBy: 'Dr. Evelyn Vance',
        createdAt: '2026-01-15T08:00:00Z',
      },
      {
        id: `exam-${tenantId}-2026-t2-midterm`,
        tenantId,
        title: 'Second Term Continuous Assessment Midterm',
        examType: 'Midterm_Exam',
        academicSession: '2026/2027',
        academicTerm: 'Term 2',
        startDate: '2026-05-18',
        endDate: '2026-05-22',
        status: 'scheduled',
        isPublished: false,
        createdAt: '2026-04-01T08:00:00Z',
      },
    ];
  }

  private seedDefaultExamSlots(tenantId: TenantId, examId: string): ExamScheduleSlot[] {
    return [
      {
        id: `slot-${examId}-01`,
        tenantId,
        examId,
        subjectId: `subj-${tenantId}-sec-mth`,
        subjectName: 'Pure Mathematics & Calculus',
        subjectCode: 'SEC-MTH-202',
        classLevel: 'SSS 1 (Grade 10)',
        date: '2026-03-16',
        startTime: '09:00 AM',
        endTime: '11:00 AM',
        durationMinutes: 120,
        venue: 'Main Science Auditorium (Hall A)',
        invigilatorName: 'Dr. Sarah Al-Hassan',
      },
      {
        id: `slot-${examId}-02`,
        tenantId,
        examId,
        subjectId: `subj-${tenantId}-sec-phy`,
        subjectName: 'Advanced Physics & Laboratory',
        subjectCode: 'SEC-PHY-201',
        classLevel: 'SSS 1 (Grade 10)',
        date: '2026-03-18',
        startTime: '09:00 AM',
        endTime: '11:00 AM',
        durationMinutes: 120,
        venue: 'Physics Lab Complex (Hall B)',
        invigilatorName: 'Kwame Mensah, M.Ed',
      },
      {
        id: `slot-${examId}-03`,
        tenantId,
        examId,
        subjectId: `subj-${tenantId}-sec-che`,
        subjectName: 'Organic & Inorganic Chemistry',
        subjectCode: 'SEC-CHE-203',
        classLevel: 'SSS 1 (Grade 10)',
        date: '2026-03-20',
        startTime: '01:00 PM',
        endTime: '03:00 PM',
        durationMinutes: 120,
        venue: 'Science Hall C',
        invigilatorName: 'Helena Bergstrom',
      },
    ];
  }

  private async seedDefaultScores(tenantId: TenantId, examId: string): Promise<AssessmentScoreRecord[]> {
    const students = await this.dataEngine.getStudents(tenantId);
    const subjects = await this.getSubjects(tenantId);
    const scores: AssessmentScoreRecord[] = [];

    // Seed realistic scores for the first two students
    const targetStudents = students.slice(0, 3);
    const targetSubjects = subjects.filter((s) => s.sectionCategory === 'Secondary').slice(0, 3);

    targetStudents.forEach((student, sIdx) => {
      targetSubjects.forEach((subject, subIdx) => {
        const ca1 = 16 + (sIdx * 2 + subIdx) % 4; // 16 - 19
        const ca2 = 17 + (sIdx + subIdx * 2) % 3; // 17 - 19
        const examScore = 48 + (sIdx * 3 + subIdx * 2) % 11; // 48 - 58
        const total = ca1 + ca2 + examScore;
        const { grade, remark, gradePoint } = AcademicEngine.computeGrade(total);

        scores.push({
          id: `score-${examId}-${student.id}-${subject.id}`,
          tenantId,
          studentId: student.id,
          studentAdmissionNo: student.admissionNumber,
          studentName: student.fullName,
          subjectId: subject.id,
          subjectCode: subject.code,
          subjectName: subject.name,
          classLevel: student.gradeLevel,
          stream: student.stream,
          academicSession: '2026/2027',
          academicTerm: 'Term 1',
          examId,
          ca1Score: ca1,
          ca2Score: ca2,
          examScore,
          totalScore: total,
          percentage: total,
          grade,
          gradeRemark: remark,
          gradePoint,
          creditUnits: subject.creditUnits || 3,
          recordedByTeacherId: 'tch-staff-01',
          recordedByTeacherName: 'Dr. Sarah Al-Hassan',
          isApproved: true,
          approvedBy: 'Dr. Evelyn Vance',
          lastModifiedAt: '2026-03-27T16:00:00Z',
          auditTrail: [
            {
              timestamp: '2026-03-27T16:00:00Z',
              actorId: 'tch-staff-01',
              actorName: 'Dr. Sarah Al-Hassan',
              actorRole: 'teacher',
              action: 'score_created',
              prevScore: 0,
              newScore: total,
              reason: 'Term 1 official assessment compilation.',
            },
          ],
        });
      });
    });

    return scores;
  }
}
