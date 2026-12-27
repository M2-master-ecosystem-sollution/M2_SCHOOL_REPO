/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Synchronization Engine
 * Manages online transmission, offline persistent queue, deduplication,
 * automatic offline recovery, and retention enforcement.
 */

import {
  UctmConfig,
  UctmConnectionStatus,
  UctmLocationRecord,
  UctmStorageAdapter,
  UctmSyncStatus,
} from './types';
import { UctmApiConnector } from './api-connector';
import { UctmLocationAdapter } from './location-adapter';
import { UctmPermissionManager } from './permission-manager';
import { isUctmError } from './errors';
import { UctmEventBus } from './events';
import { UctmLogger } from './logger';

const OFFLINE_QUEUE_KEY = 'uctm_offline_sync_queue_v1';

export class UctmSyncEngine {
  private offlineQueue: UctmLocationRecord[] = [];
  private status: UctmSyncStatus = {
    connectionStatus: 'disconnected',
    isOnline: true,
    lastSyncSuccess: false,
    lastError: null,
    queuedCount: 0,
    totalSyncedCount: 0,
    consecutiveFailures: 0,
  };
  private storage: UctmStorageAdapter;
  private connector: UctmApiConnector;
  private locationAdapter: UctmLocationAdapter;
  private permissions: UctmPermissionManager;
  private logger: UctmLogger;
  private events: UctmEventBus;
  private getConfig: () => UctmConfig;
  private periodicTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: {
    storage: UctmStorageAdapter;
    connector: UctmApiConnector;
    locationAdapter: UctmLocationAdapter;
    permissions: UctmPermissionManager;
    logger: UctmLogger;
    events: UctmEventBus;
    getConfig: () => UctmConfig;
  }) {
    this.storage = options.storage;
    this.connector = options.connector;
    this.locationAdapter = options.locationAdapter;
    this.permissions = options.permissions;
    this.logger = options.logger;
    this.events = options.events;
    this.getConfig = options.getConfig;
  }

  public async hydrate(): Promise<void> {
    try {
      const raw = await this.storage.getItem(OFFLINE_QUEUE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as UctmLocationRecord[];
        if (Array.isArray(parsed)) {
          this.offlineQueue = parsed;
          this.status.queuedCount = parsed.length;
        }
      }
    } catch {
      this.offlineQueue = [];
    }
  }

  private async persistQueue(): Promise<void> {
    try {
      const max = this.getConfig().retention.offlineQueueMaxItems || 250;
      if (this.offlineQueue.length > max) {
        this.offlineQueue = this.offlineQueue.slice(this.offlineQueue.length - max);
      }
      this.status.queuedCount = this.offlineQueue.length;
      await this.storage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(this.offlineQueue));
    } catch {
      // Ignore storage error
    }
  }

  public getStatus(): UctmSyncStatus {
    return { ...this.status, queuedCount: this.offlineQueue.length };
  }

  public getOfflineQueue(): UctmLocationRecord[] {
    return [...this.offlineQueue];
  }

  public setConnectionStatus(connectionStatus: UctmConnectionStatus, reason?: string): void {
    this.status = {
      ...this.status,
      connectionStatus,
      isOnline: connectionStatus !== 'offline_queued' && connectionStatus !== 'disconnected' && connectionStatus !== 'revoked',
      lastError: reason !== undefined ? reason : this.status.lastError,
    };
    this.events.emit('connection:status', {
      status: connectionStatus,
      timestamp: new Date().toISOString(),
    });
  }

  public async syncLocationRecord(record: UctmLocationRecord): Promise<{ synced: boolean; queuedOffline: boolean }> {
    // Re-check explicit consent before any outbound network push
    this.permissions.assertCanTrack(false);

    try {
      const res = await this.connector.request<{
        success: boolean;
        syncedAt?: string;
        recordId?: string;
      }>({
        method: 'POST',
        path: '/api/uctm/locations/sync',
        useBearerToken: true,
        body: {
          record,
        },
      });

      const syncedAt = res.data?.syncedAt || new Date().toISOString();
      await this.locationAdapter.markRecordSynced(record.recordId, syncedAt);

      this.status = {
        ...this.status,
        connectionStatus: 'connected',
        isOnline: true,
        lastSyncTime: syncedAt,
        lastSyncSuccess: true,
        lastError: null,
        consecutiveFailures: 0,
        totalSyncedCount: this.status.totalSyncedCount + 1,
        lastLatencyMs: res.latencyMs,
      };

      const updatedRecord: UctmLocationRecord = { ...record, syncStatus: 'synced', syncedAt };
      this.logger.info('sync', `Location fix ${record.recordId} synchronized in ${res.latencyMs}ms.`);
      this.events.emit('location:synced', { record: updatedRecord });

      // Attempt recovery flush if any offline backlog exists
      if (this.offlineQueue.length > 0) {
        await this.flushOfflineQueue();
      }

      return { synced: true, queuedOffline: false };
    } catch (err) {
      const uctmErr = isUctmError(err) ? err : null;
      const shouldQueue =
        !uctmErr ||
        uctmErr.code === 'UCTM_NETWORK_ERROR' ||
        uctmErr.code === 'UCTM_TIMEOUT_ERROR' ||
        uctmErr.retryable;

      if (shouldQueue) {
        const alreadyQueued = this.offlineQueue.some((q) => q.recordId === record.recordId);
        if (!alreadyQueued) {
          this.offlineQueue.push({ ...record, syncStatus: 'queued_offline' });
          await this.persistQueue();
        }
        this.status = {
          ...this.status,
          connectionStatus: 'offline_queued',
          isOnline: false,
          lastSyncSuccess: false,
          lastError: uctmErr?.message || 'Offline — location queued safely for retry.',
          consecutiveFailures: this.status.consecutiveFailures + 1,
          queuedCount: this.offlineQueue.length,
        };
        this.logger.warn('sync', `Network unavailable; queued location ${record.recordId} (queue depth: ${this.offlineQueue.length}).`);
        this.events.emit('location:queued', { record, queueSize: this.offlineQueue.length });
        return { synced: false, queuedOffline: true };
      }

      this.status = {
        ...this.status,
        connectionStatus: uctmErr?.code === 'UCTM_TOKEN_REVOKED' ? 'revoked' : 'error',
        lastSyncSuccess: false,
        lastError: uctmErr?.message || 'Location sync rejected.',
        consecutiveFailures: this.status.consecutiveFailures + 1,
      };
      if (uctmErr) {
        this.events.emit('error', { error: uctmErr, context: 'syncLocationRecord' });
      }
      throw err;
    }
  }

  public async flushOfflineQueue(): Promise<{ flushedCount: number; remainingCount: number }> {
    if (this.offlineQueue.length === 0) {
      return { flushedCount: 0, remainingCount: 0 };
    }

    this.permissions.assertCanTrack(false);

    const pending = [...this.offlineQueue];
    let flushedCount = 0;

    for (let i = 0; i < pending.length; i++) {
      const item = pending[i];
      try {
        const res = await this.connector.request<{ success: boolean; syncedAt?: string }>({
          method: 'POST',
          path: '/api/uctm/locations/sync',
          useBearerToken: true,
          body: { record: item },
          skipRetry: true,
        });
        const syncedAt = res.data?.syncedAt || new Date().toISOString();
        await this.locationAdapter.markRecordSynced(item.recordId, syncedAt);
        this.offlineQueue = this.offlineQueue.filter((q) => q.recordId !== item.recordId);
        flushedCount++;
        this.status.totalSyncedCount++;
        this.status.lastSyncTime = syncedAt;
        this.status.lastLatencyMs = res.latencyMs;
        this.events.emit('location:synced', { record: { ...item, syncStatus: 'synced', syncedAt } });
      } catch {
        break;
      }
    }

    await this.persistQueue();

    if (this.offlineQueue.length === 0) {
      this.status.connectionStatus = 'connected';
      this.status.isOnline = true;
      this.status.lastSyncSuccess = true;
      this.status.lastError = null;
      this.status.consecutiveFailures = 0;
      this.logger.info('sync', `Offline recovery complete: flushed ${flushedCount} queued location fix(es).`);
    } else {
      this.status.queuedCount = this.offlineQueue.length;
    }

    return {
      flushedCount,
      remainingCount: this.offlineQueue.length,
    };
  }

  public startPeriodicRecovery(onTick?: () => Promise<void>): void {
    this.stopPeriodicRecovery();
    const intervalMs = Math.max(5000, (this.getConfig().syncIntervalSeconds || 30) * 1000);
    this.periodicTimer = setInterval(() => {
      if (this.offlineQueue.length > 0) {
        this.flushOfflineQueue().catch(() => {});
      }
      if (onTick) {
        onTick().catch(() => {});
      }
    }, intervalMs);
  }

  public stopPeriodicRecovery(): void {
    if (this.periodicTimer) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
  }
}
