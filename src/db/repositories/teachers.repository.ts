/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Teacher Repository
 * Centralized faculty directory with strict school_id scoping.
 */

import { eq } from 'drizzle-orm';
import { getDb, schema } from '../index.ts';
import { DatabaseAbstractionLayer } from '../../core/database-layer';
import { RepositoryContext, TeacherEntity } from './types.ts';

export class TeacherRepository {
  private dal = DatabaseAbstractionLayer.getInstance();

  public async getTeachers(ctx: RepositoryContext): Promise<TeacherEntity[]> {
    if (!ctx.schoolId) {
      throw new Error('Tenant Security Violation: Cannot query teachers without authoritative school_id context.');
    }

    const db = getDb();
    if (db) {
      try {
        const rows = await db
          .select()
          .from(schema.teachers)
          .where(eq(schema.teachers.schoolId, ctx.schoolId));
        return rows as TeacherEntity[];
      } catch (err) {
        console.warn('[TeacherRepository] Drizzle query failed, falling back to local partition store', err);
      }
    }

    const local = await this.dal.getCollection<any>(ctx.schoolId, 'teachers');
    return local.map((t) => ({
      id: t.id,
      schoolId: t.tenantId || ctx.schoolId,
      staffId: t.staffId,
      fullName: t.fullName,
      email: t.email,
      phone: t.phone,
      specialization: t.specialization,
      status: t.status,
      hiredDate: t.hiredDate,
    }));
  }

  public async createTeacher(
    ctx: RepositoryContext,
    teacher: Omit<TeacherEntity, 'id' | 'schoolId'>
  ): Promise<TeacherEntity> {
    if (!ctx.schoolId) {
      throw new Error('Tenant Security Violation: Cannot create teacher without authoritative school_id context.');
    }

    const existing = await this.getTeachers(ctx);
    const isDuplicate = existing.some(
      (t) =>
        t.staffId.toLowerCase() === teacher.staffId.trim().toLowerCase() ||
        t.email.toLowerCase() === teacher.email.trim().toLowerCase()
    );
    if (isDuplicate) {
      throw new Error(`Duplicate Record Error: Teacher with staff ID '${teacher.staffId}' or email already exists.`);
    }

    const newEntity: TeacherEntity = {
      ...teacher,
      id: `tch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      schoolId: ctx.schoolId,
    };

    const db = getDb();
    if (db) {
      try {
        await db.insert(schema.teachers).values({
          id: newEntity.id,
          schoolId: ctx.schoolId,
          staffId: newEntity.staffId,
          fullName: newEntity.fullName,
          email: newEntity.email,
          phone: newEntity.phone,
          specialization: newEntity.specialization,
          status: newEntity.status,
          hiredDate: newEntity.hiredDate,
        });
      } catch (err) {
        console.warn('[TeacherRepository] Drizzle insert failed, syncing to local partition store', err);
      }
    }

    const current = await this.dal.getCollection<any>(ctx.schoolId, 'teachers');
    await this.dal.saveCollection(ctx.schoolId, 'teachers', [
      {
        ...newEntity,
        tenantId: ctx.schoolId,
        assignedGrades: (teacher as any).assignedGrades || ['Grade 10', 'Grade 11'],
      },
      ...current,
    ]);

    return newEntity;
  }
}
