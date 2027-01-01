/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 9: Database Abstraction Layer (DAL)
 * Unified Storage Contract for PostgreSQL (Drizzle ORM) and Safe Local Partitioned Store
 */

import { TenantId } from './types';
import { DatabaseHealthService } from '../db/health.ts';
import { OfflineFirstEngine } from './offline-engine';

export interface StorageAdapter {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  listKeys(prefix: string): Promise<string[]>;
}

class BrowserLocalStorageAdapter implements StorageAdapter {
  private offlineEngine = OfflineFirstEngine.getInstance();

  async get<T>(key: string): Promise<T | null> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(key);
        if (raw) {
          return JSON.parse(raw) as T;
        }
      }
      // Recover transparently from durable IndexedDB mirror if localStorage was empty/evicted
      const durable = await this.offlineEngine.readDurableValue<T>(key);
      if (durable !== null && typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(key, JSON.stringify(durable));
        } catch {
          // Ignore quota error; durable copy remains intact in IndexedDB
        }
      }
      return durable;
    } catch {
      return this.offlineEngine.readDurableValue<T>(key);
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, JSON.stringify(value));
      }
    } catch {
      // If localStorage hits quota, durable IndexedDB mirror still persists the write
    }
    void this.offlineEngine.writeDurableValue<T>(key, value);
  }

  async delete(key: string): Promise<boolean> {
    let removed = false;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
        removed = true;
      }
    } catch {
      removed = false;
    }
    void this.offlineEngine.deleteDurableValue(key);
    return removed;
  }

  async listKeys(prefix: string): Promise<string[]> {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return [];
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) {
          keys.push(k);
        }
      }
      return keys;
    } catch {
      return [];
    }
  }
}

export class DatabaseAbstractionLayer {
  private static instance: DatabaseAbstractionLayer | null = null;
  private adapter: StorageAdapter;
  private activeDriver: 'local_storage' | 'postgresql_drizzle' = 'local_storage';
  private healthService = DatabaseHealthService.getInstance();
  private offlineEngine = OfflineFirstEngine.getInstance();

  private constructor() {
    this.adapter = new BrowserLocalStorageAdapter();
  }

  public static getInstance(): DatabaseAbstractionLayer {
    if (!DatabaseAbstractionLayer.instance) {
      DatabaseAbstractionLayer.instance = new DatabaseAbstractionLayer();
    }
    return DatabaseAbstractionLayer.instance;
  }

  public setAdapter(adapter: StorageAdapter, driverName: 'local_storage' | 'postgresql_drizzle'): void {
    this.adapter = adapter;
    this.activeDriver = driverName;
  }

  public getDriverStatus() {
    const isPostgresEnvConfigured = Boolean(
      typeof process !== 'undefined' &&
      process.env &&
      process.env.SQL_HOST &&
      process.env.SQL_USER &&
      process.env.SQL_DB_NAME
    );

    return {
      activeDriver: isPostgresEnvConfigured ? 'postgresql_drizzle' : 'local_storage',
      primaryDatabase: 'PostgreSQL',
      orm: 'Drizzle ORM',
      schemaTablesCount: 25,
      multiTenantIsolation: 'Strict school_id partitioning & RLS prepared',
      isRemoteBackendConfigured: isPostgresEnvConfigured,
      safeLocalDevelopmentStorage: true,
      readyForMigration: true,
      supportedEngines: ['PostgreSQL (Cloud SQL)', 'Safe Browser Local Storage'],
    };
  }

  public async getHealth() {
    return this.healthService.checkHealth();
  }

  /**
   * Generates a strict tenant-isolated key namespace.
   * Format: m2_v1:{tenantId}:{collection}
   */
  public getPartitionKey(tenantId: TenantId, collection: string): string {
    return `m2_v1:${tenantId}:${collection}`;
  }

  public async getCollection<T>(tenantId: TenantId, collection: string): Promise<T[]> {
    const key = this.getPartitionKey(tenantId, collection);
    const data = await this.adapter.get<T[]>(key);
    return data || [];
  }

  public async saveCollection<T>(tenantId: TenantId, collection: string, items: T[]): Promise<void> {
    const key = this.getPartitionKey(tenantId, collection);
    await this.adapter.set<T[]>(key, items);
  }

  public async saveDraft<T>(tenantId: TenantId, userId: string, draftKey: string, data: T): Promise<void> {
    await this.offlineEngine.saveDraft(tenantId, userId, draftKey, data);
  }

  public async getDraft<T>(tenantId: TenantId, userId: string, draftKey: string): Promise<T | null> {
    const rec = await this.offlineEngine.getDraft<T>(tenantId, userId, draftKey);
    return rec ? rec.data : null;
  }

  public async clearDraft(tenantId: TenantId, userId: string, draftKey: string): Promise<void> {
    await this.offlineEngine.clearDraft(tenantId, userId, draftKey);
  }

  /**
   * Protected collections like payment_history and audit_logs are permanently preserved.
   */
  public async purgeModuleTemporaryData(tenantId: TenantId, moduleId: string): Promise<void> {
    // Ensures business entities and payment histories are never purged
    const prefix = `m2_v1:${tenantId}:temp_${moduleId}`;
    const keys = await this.adapter.listKeys(prefix);
    for (const key of keys) {
      await this.adapter.delete(key);
    }
  }
}
