/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Student Repository
 * Centralized data ownership with strict school_id scoping.
 */

import { eq, and } from 'drizzle-orm';
import { getDb, schema } from '../index.ts';
import { DatabaseAbstractionLayer } from '../../core/database-layer';
import { RepositoryContext, StudentEntity } from './types.ts';

export class StudentRepository {
  private dal = DatabaseAbstractionLayer.getInstance();

  public async getStudents(ctx: RepositoryContext): Promise<StudentEntity[]> {
    if (!ctx.schoolId) {
      throw new Error('Tenant Security Violation: Cannot query students without authoritative school_id context.');
    }

    const db = getDb();
    if (db) {
      try {
        const rows = await db
          .select()
          .from(schema.students)
          .where(eq(schema.students.schoolId, ctx.schoolId));
        return rows as StudentEntity[];
      } catch (err) {
        console.warn('[StudentRepository] Drizzle query failed, falling back to local partition store', err);
      }
    }

    // Local partition fallback
    const local = await this.dal.getCollection<any>(ctx.schoolId, 'students');
    return local.map((s) => ({
      id: s.id,
      schoolId: s.tenantId || ctx.schoolId,
      admissionNumber: s.admissionNumber,
      nationalIdNumber: s.nationalIdNumber,
      fullName: s.fullName,
      gender: s.gender,
      dateOfBirth: s.dateOfBirth,
      status: s.status,
      enrolledDate: s.enrolledDate,
      graduatedDate: s.graduatedDate,
    }));
  }

  public async getStudentById(ctx: RepositoryContext, studentId: string): Promise<StudentEntity | null> {
    const all = await this.getStudents(ctx);
    return all.find((s) => s.id === studentId) || null;
  }

  public async createStudent(
    ctx: RepositoryContext,
    student: Omit<StudentEntity, 'id' | 'schoolId'>
  ): Promise<StudentEntity> {
    if (!ctx.schoolId) {
      throw new Error('Tenant Security Violation: Cannot create student without authoritative school_id context.');
    }

    // Duplicate prevention check
    const existing = await this.getStudents(ctx);
    const hasDuplicateAdmission = existing.some(
      (s) => s.admissionNumber.toLowerCase() === student.admissionNumber.trim().toLowerCase()
    );
    if (hasDuplicateAdmission) {
      throw new Error(`Duplicate Record Error: Student with admission number '${student.admissionNumber}' already exists.`);
    }

    if (student.nationalIdNumber) {
      const hasDuplicateNID = existing.some(
        (s) => s.nationalIdNumber && s.nationalIdNumber.toLowerCase() === student.nationalIdNumber?.trim().toLowerCase()
      );
      if (hasDuplicateNID) {
        throw new Error(`Duplicate Record Error: Student with national ID '${student.nationalIdNumber}' already exists.`);
      }
    }

    const newEntity: StudentEntity = {
      ...student,
      id: `stu-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      schoolId: ctx.schoolId,
    };

    const db = getDb();
    if (db) {
      try {
        await db.insert(schema.students).values({
          id: newEntity.id,
          schoolId: ctx.schoolId,
          admissionNumber: newEntity.admissionNumber,
          nationalIdNumber: newEntity.nationalIdNumber,
          fullName: newEntity.fullName,
          gender: newEntity.gender,
          dateOfBirth: newEntity.dateOfBirth,
          status: newEntity.status,
          enrolledDate: newEntity.enrolledDate,
          graduatedDate: newEntity.graduatedDate,
        });
      } catch (err) {
        console.warn('[StudentRepository] Drizzle insert failed, syncing to local partition store', err);
      }
    }

    // Always keep safe local store in sync
    const current = await this.dal.getCollection<any>(ctx.schoolId, 'students');
    await this.dal.saveCollection(ctx.schoolId, 'students', [
      {
        ...newEntity,
        tenantId: ctx.schoolId,
        gradeLevel: (student as any).gradeLevel || 'Grade 10',
        stream: (student as any).stream || 'General Stream',
        guardianName: (student as any).guardianName || 'Guardian',
        guardianPhone: (student as any).guardianPhone || '',
        guardianEmail: (student as any).guardianEmail || '',
        totalTuitionDue: (student as any).totalTuitionDue || 3000,
        totalTuitionPaid: 0,
      },
      ...current,
    ]);

    return newEntity;
  }
}
