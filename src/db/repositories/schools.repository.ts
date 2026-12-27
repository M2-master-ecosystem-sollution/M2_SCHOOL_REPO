/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * School Tenant Repository
 * Multi-school registry and tenant metadata management.
 */

import { eq } from 'drizzle-orm';
import { getDb, schema } from '../index.ts';
import { MultiTenantEngine } from '../../core/tenant-engine';
import { SchoolTenant } from '../../core/types';

export class SchoolRepository {
  private tenantEngine = MultiTenantEngine.getInstance();

  public async getSchools(): Promise<SchoolTenant[]> {
    const db = getDb();
    if (db) {
      try {
        const rows = await db.select().from(schema.schools);
        if (rows.length > 0) {
          return rows.map((r: any) => ({
            id: r.id,
            name: r.name,
            code: r.code,
            curriculum: r.curriculum,
            establishedYear: r.establishedYear,
            contactEmail: r.contactEmail,
            phone: r.phone,
            address: r.address,
            isActive: r.isActive,
            createdAt: r.createdAt.toISOString(),
          }));
        }
      } catch (err) {
        console.warn('[SchoolRepository] Drizzle query failed, falling back to local tenant engine', err);
      }
    }

    return this.tenantEngine.getAllTenants();
  }

  public async getSchoolById(schoolId: string): Promise<SchoolTenant | undefined> {
    const all = await this.getSchools();
    return all.find((s) => s.id === schoolId);
  }
}
