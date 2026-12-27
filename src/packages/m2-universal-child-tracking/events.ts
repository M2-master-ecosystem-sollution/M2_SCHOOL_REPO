/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Event Handlers & Typed Event Bus
 */

import {
  UctmChildAppRegistration,
  UctmConfig,
  UctmConnectionStatus,
  UctmDeviceEnrollment,
  UctmGuardianPairingRecord,
  UctmLocationRecord,
  UctmPlatformPermissionState,
  UctmTokenPair,
} from './types';
import { UctmError } from './errors';

export interface UctmEventMap {
  connected: { endpoint: string; latencyMs: number; timestamp: string };
  disconnected: { reason: string; timestamp: string };
  'connection:status': { status: UctmConnectionStatus; timestamp: string };
  'config:saved': { config: UctmConfig };
  'app:registered': { app: UctmChildAppRegistration };
  'device:paired': { device: UctmDeviceEnrollment };
  'guardian:authorized': { pairing: UctmGuardianPairingRecord };
  'pairing:updated': { pairing: UctmGuardianPairingRecord };
  'permission:changed': { permissions: UctmPlatformPermissionState };
  'location:captured': { record: UctmLocationRecord };
  'location:synced': { record: UctmLocationRecord };
  'location:queued': { record: UctmLocationRecord; queueSize: number };
  'token:issued': { token: Pick<UctmTokenPair, 'accessExpiresAt' | 'rotationGeneration' | 'deviceId'> };
  'token:refreshed': { token: Pick<UctmTokenPair, 'accessExpiresAt' | 'rotationGeneration' | 'deviceId'> };
  'credential:revoked': { targetType: 'authorization' | 'device' | 'token' | 'app'; targetId: string; reason: string };
  error: { error: UctmError; context: string };
}

export type UctmEventName = keyof UctmEventMap;
export type UctmEventHandler<K extends UctmEventName> = (payload: UctmEventMap[K]) => void;

export class UctmEventBus {
  private handlers: Map<UctmEventName, Set<(payload: unknown) => void>> = new Map();

  public on<K extends UctmEventName>(event: K, handler: UctmEventHandler<K>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    const wrapped = handler as (payload: unknown) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  public emit<K extends UctmEventName>(event: K, payload: UctmEventMap[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of set) {
      try {
        handler(payload);
      } catch {
        // Keep bus resilient against listener exceptions
      }
    }
  }

  public removeAllListeners(): void {
    this.handlers.clear();
  }
}
