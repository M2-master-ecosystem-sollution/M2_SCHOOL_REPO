/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — GPS Location Capture Adapter
 * Collects authorized lat/lng, accuracy, timestamp, last known location, and local history.
 * Strictly blocked unless explicit consent + platform permissions are active.
 */

import {
  UctmConfig,
  UctmLocationCoordinates,
  UctmLocationRecord,
  UctmSensorProvider,
  UctmStorageAdapter,
} from './types';
import { UctmError } from './errors';
import { UctmPermissionManager } from './permission-manager';
import { UctmEventBus } from './events';
import { UctmLogger } from './logger';

const LOCATION_HISTORY_KEY = 'uctm_location_history_v1';

export class UctmLocationAdapter {
  private history: UctmLocationRecord[] = [];
  private storage: UctmStorageAdapter;
  private sensor?: UctmSensorProvider;
  private permissions: UctmPermissionManager;
  private logger: UctmLogger;
  private events: UctmEventBus;
  private getConfig: () => UctmConfig;

  constructor(options: {
    storage: UctmStorageAdapter;
    sensor?: UctmSensorProvider;
    permissions: UctmPermissionManager;
    logger: UctmLogger;
    events: UctmEventBus;
    getConfig: () => UctmConfig;
  }) {
    this.storage = options.storage;
    this.sensor = options.sensor;
    this.permissions = options.permissions;
    this.logger = options.logger;
    this.events = options.events;
    this.getConfig = options.getConfig;
  }

  public async hydrate(): Promise<void> {
    try {
      const raw = await this.storage.getItem(LOCATION_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as UctmLocationRecord[];
        if (Array.isArray(parsed)) {
          this.history = parsed;
        }
      }
    } catch {
      this.history = [];
    }
  }

  private async persist(): Promise<void> {
    try {
      await this.storage.setItem(LOCATION_HISTORY_KEY, JSON.stringify(this.history.slice(0, 200)));
    } catch {
      // Ignore quota errors
    }
  }

  public async captureLocation(params: {
    childId: string;
    guardianId?: string;
    familyId?: string;
    appRegistrationId: string;
    deviceId: string;
    requireBackground?: boolean;
    overrideCoordinates?: UctmLocationCoordinates;
  }): Promise<UctmLocationRecord> {
    // Enforce anti-silent-tracking consent + OS permission check
    this.permissions.assertCanTrack(Boolean(params.requireBackground));

    const cfg = this.getConfig();
    const permState = this.permissions.getState();
    let coordinates: UctmLocationCoordinates;
    let source: UctmLocationRecord['source'] = 'browser_geolocation';
    let capturedAt = new Date().toISOString();

    if (params.overrideCoordinates) {
      coordinates = { ...params.overrideCoordinates };
      source = 'manual_sensor_bridge';
    } else if (this.sensor) {
      const sensorRes = await this.sensor.getCurrentCoordinates({
        enableHighAccuracy: cfg.enableHighAccuracyGps,
        timeoutMs: cfg.requestTimeoutMs,
      });
      coordinates = sensorRes.coordinates;
      source = sensorRes.source;
      capturedAt = sensorRes.capturedAt;
    } else if (typeof navigator !== 'undefined' && navigator.geolocation) {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: cfg.enableHighAccuracyGps,
          timeout: cfg.requestTimeoutMs,
          maximumAge: 10000,
        });
      }).catch((geoErr: any) => {
        throw new UctmError(
          geoErr?.code === 1 ? 'UCTM_PERMISSION_DENIED' : 'UCTM_TIMEOUT_ERROR',
          geoErr?.message || 'Unable to acquire device GPS fix.',
          { statusCode: geoErr?.code === 1 ? 403 : 504, retryable: geoErr?.code !== 1 }
        );
      });

      coordinates = {
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
        accuracyMeters: Math.round(pos.coords.accuracy || 15),
        altitudeMeters: pos.coords.altitude,
        speedMetersPerSec: pos.coords.speed,
        headingDegrees: pos.coords.heading,
      };
    } else {
      throw new UctmError(
        'UCTM_PERMISSION_DENIED',
        'No GPS sensor provider or browser geolocation API is available in this runtime.',
        { statusCode: 412 }
      );
    }

    const retentionMs = Math.max(1, cfg.retention.locationHistoryDays) * 86400 * 1000;
    const record: UctmLocationRecord = {
      recordId: `loc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      childId: params.childId,
      guardianId: params.guardianId,
      familyId: params.familyId,
      tenantId: cfg.tenantId,
      appRegistrationId: params.appRegistrationId,
      deviceId: params.deviceId,
      coordinates: cfg.retention.dataMinimizationEnabled
        ? {
            latitude: Number(coordinates.latitude.toFixed(5)),
            longitude: Number(coordinates.longitude.toFixed(5)),
            accuracyMeters: Math.round(coordinates.accuracyMeters),
          }
        : coordinates,
      capturedAt,
      source,
      syncStatus: 'queued_offline',
      consentSnapshot: {
        explicitUserConsent: permState.explicitUserConsent,
        explicitGuardianConsent: permState.explicitGuardianConsent,
        platform: permState.platform,
      },
      retentionExpiresAt: new Date(Date.now() + retentionMs).toISOString(),
    };

    this.history.unshift(record);
    await this.persist();
    this.logger.info('location', `Captured authorized GPS fix (${record.coordinates.latitude}, ${record.coordinates.longitude}) ±${record.coordinates.accuracyMeters}m.`);
    this.events.emit('location:captured', { record: { ...record } });
    return { ...record };
  }

  public async markRecordSynced(recordId: string, syncedAt: string): Promise<void> {
    const idx = this.history.findIndex((r) => r.recordId === recordId);
    if (idx >= 0) {
      this.history[idx] = {
        ...this.history[idx],
        syncStatus: 'synced',
        syncedAt,
      };
      await this.persist();
    }
  }

  public async purgeExpiredRecords(nowMs = Date.now()): Promise<number> {
    const before = this.history.length;
    this.history = this.history.filter((r) => {
      const expMs = new Date(r.retentionExpiresAt).getTime();
      return Number.isNaN(expMs) || expMs > nowMs;
    });
    const removed = before - this.history.length;
    if (removed > 0) {
      await this.persist();
      this.logger.info('location', `Purged ${removed} expired location record(s) per retention policy.`);
    }
    return removed;
  }

  public getLastKnownLocation(childId?: string): UctmLocationRecord | null {
    const list = childId ? this.history.filter((h) => h.childId === childId) : this.history;
    return list[0] ? { ...list[0] } : null;
  }

  public getLocationHistory(childId?: string): UctmLocationRecord[] {
    const list = childId ? this.history.filter((h) => h.childId === childId) : this.history;
    return list.map((item) => ({ ...item, coordinates: { ...item.coordinates } }));
  }
}
