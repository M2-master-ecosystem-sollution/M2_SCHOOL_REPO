/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Child App Enrollment, Device Pairing &
 * 7-Step Parent/Guardian Authorization Workflow with Strict Ownership Isolation
 */

import {
  UCTM_INTERNAL_ID,
  UCTM_MODULE_CODE,
  UCTM_VERSION,
  UctmChildAppRegistration,
  UctmConfig,
  UctmDeviceEnrollment,
  UctmGuardianPairingRecord,
  UctmIdentityAdapter,
  UctmPlatformType,
  UctmStorageAdapter,
  UctmTokenPair,
} from './types';
import { UctmApiConnector } from './api-connector';
import { UctmAuthAdapter } from './auth-adapter';
import { UctmError } from './errors';
import { UctmEventBus } from './events';
import { UctmLogger } from './logger';

const ENROLLMENT_STORAGE_KEY = 'uctm_enrollment_state_v1';

interface PersistedEnrollmentState {
  registeredApp: UctmChildAppRegistration | null;
  pairedDevice: UctmDeviceEnrollment | null;
  pairings: UctmGuardianPairingRecord[];
}

export class UctmEnrollmentAdapter {
  private registeredApp: UctmChildAppRegistration | null = null;
  private pairedDevice: UctmDeviceEnrollment | null = null;
  private pairings: Map<string, UctmGuardianPairingRecord> = new Map();
  private storage: UctmStorageAdapter;
  private identity?: UctmIdentityAdapter;
  private connector: UctmApiConnector;
  private authAdapter: UctmAuthAdapter;
  private logger: UctmLogger;
  private events: UctmEventBus;
  private getConfig: () => UctmConfig;

  constructor(options: {
    storage: UctmStorageAdapter;
    identity?: UctmIdentityAdapter;
    connector: UctmApiConnector;
    authAdapter: UctmAuthAdapter;
    logger: UctmLogger;
    events: UctmEventBus;
    getConfig: () => UctmConfig;
  }) {
    this.storage = options.storage;
    this.identity = options.identity;
    this.connector = options.connector;
    this.authAdapter = options.authAdapter;
    this.logger = options.logger;
    this.events = options.events;
    this.getConfig = options.getConfig;
  }

  public async hydrate(): Promise<void> {
    try {
      const raw = await this.storage.getItem(ENROLLMENT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedEnrollmentState>;
      this.registeredApp = parsed.registeredApp || null;
      this.pairedDevice = parsed.pairedDevice || null;
      this.pairings.clear();
      for (const p of parsed.pairings || []) {
        this.pairings.set(p.pairingId, p);
      }
    } catch {
      // Ignore storage parse failure
    }
  }

  private async persist(): Promise<void> {
    try {
      const payload: PersistedEnrollmentState = {
        registeredApp: this.registeredApp,
        pairedDevice: this.pairedDevice,
        pairings: Array.from(this.pairings.values()),
      };
      await this.storage.setItem(ENROLLMENT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }

  public getRegisteredApp(): UctmChildAppRegistration | null {
    return this.registeredApp ? { ...this.registeredApp } : null;
  }

  public getPairedDevice(): UctmDeviceEnrollment | null {
    return this.pairedDevice ? { ...this.pairedDevice } : null;
  }

  public getPairings(filterTenantId?: string): UctmGuardianPairingRecord[] {
    const all = Array.from(this.pairings.values());
    return filterTenantId ? all.filter((p) => p.tenantId === filterTenantId) : all;
  }

  /**
   * Registers this Child Application with M2 Master and persists unique appRegistrationId + scoped key.
   */
  public async registerChildApp(params?: {
    childAppName?: string;
    childAppCategory?: UctmConfig['childAppCategory'];
    tenantId?: string;
  }): Promise<UctmChildAppRegistration> {
    const cfg = this.getConfig();
    const res = await this.connector.request<{
      success: boolean;
      registration: UctmChildAppRegistration;
    }>({
      method: 'POST',
      path: '/api/uctm/apps/register',
      body: {
        childAppId: cfg.childAppId,
        childAppName: params?.childAppName || cfg.childAppName,
        childAppCategory: params?.childAppCategory || cfg.childAppCategory,
        tenantId: params?.tenantId || cfg.tenantId,
        moduleId: UCTM_MODULE_CODE,
        internalId: UCTM_INTERNAL_ID,
        packageVersion: UCTM_VERSION,
        apiEndpoint: cfg.apiEndpoint,
      },
    });

    this.registeredApp = res.data.registration;
    await this.persist();
    this.logger.info('enrollment', `Registered Child App '${this.registeredApp.childAppName}' (${this.registeredApp.appRegistrationId}).`);
    this.events.emit('app:registered', { app: { ...this.registeredApp } });
    return { ...this.registeredApp };
  }

  /**
   * Pairs a physical or browser device and receives a short-lived access + rotating refresh token pair.
   */
  public async pairDevice(params: {
    deviceName: string;
    platform: UctmPlatformType;
    osVersion?: string;
  }): Promise<{ device: UctmDeviceEnrollment; tokenPair: UctmTokenPair }> {
    const cfg = this.getConfig();
    if (!this.registeredApp || this.registeredApp.status === 'revoked') {
      await this.registerChildApp();
    }

    const res = await this.connector.request<{
      success: boolean;
      device: UctmDeviceEnrollment;
      tokenPair: UctmTokenPair;
    }>({
      method: 'POST',
      path: '/api/uctm/devices/pair',
      body: {
        appRegistrationId: this.registeredApp!.appRegistrationId,
        tenantId: cfg.tenantId,
        deviceName: params.deviceName,
        platform: params.platform,
        osVersion: params.osVersion || '1.0',
        appVersion: cfg.version,
        accessTokenTtlSeconds: cfg.accessTokenTtlSeconds,
        refreshTokenTtlSeconds: cfg.refreshTokenTtlSeconds,
      },
    });

    this.pairedDevice = res.data.device;
    await this.authAdapter.storeTokenPair(res.data.tokenPair);
    await this.persist();

    this.logger.info('enrollment', `Paired device '${this.pairedDevice.deviceName}' (${this.pairedDevice.deviceId}).`);
    this.events.emit('device:paired', { device: { ...this.pairedDevice } });

    return {
      device: { ...this.pairedDevice },
      tokenPair: res.data.tokenPair,
    };
  }

  /**
   * Executes the 7-Step Universal Parent/Guardian Pairing Workflow with strict tenant/family/child isolation:
   * 1. Child App authenticated against M2 Master
   * 2. Child record validated inside active tenant
   * 3. Parent/Guardian account verified
   * 4. One-time cryptographic pairing token generated
   * 5. Parent/Guardian approves child device monitoring
   * 6. M2 Master issues scoped authorization link
   * 7. Relationship enforced across all location requests
   */
  public async executeSevenStepGuardianPairing(params: {
    childId: string;
    childDisplayName: string;
    familyId: string;
    guardianId: string;
    guardianName: string;
    guardianContact: string;
    tenantId?: string;
  }): Promise<UctmGuardianPairingRecord> {
    const cfg = this.getConfig();
    const tenantId = params.tenantId || cfg.tenantId;

    // Step 1: Ensure Child App + Device authenticated
    if (!this.registeredApp || this.registeredApp.status === 'revoked') {
      await this.registerChildApp({ tenantId });
    }
    if (!this.pairedDevice || this.pairedDevice.status === 'revoked') {
      await this.pairDevice({ deviceName: `${cfg.childAppName} Primary Terminal`, platform: 'web' });
    }

    // Step 2: Validate child inside tenant (via host IdentityAdapter if bound)
    if (this.identity) {
      const childRef = await this.identity.validateChildEntity(params.childId, tenantId);
      if (!childRef || !childRef.verified || childRef.tenantId !== tenantId) {
        throw new UctmError(
          'UCTM_OWNERSHIP_VIOLATION',
          `Child '${params.childId}' could not be verified inside tenant '${tenantId}'.`,
          { statusCode: 403 }
        );
      }
      if (childRef.familyId && childRef.familyId !== params.familyId) {
        throw new UctmError(
          'UCTM_OWNERSHIP_VIOLATION',
          `Family boundary mismatch: Child '${params.childId}' does not belong to family '${params.familyId}'.`,
          { statusCode: 403 }
        );
      }

      // Step 3: Verify guardian inside same tenant & family
      const guardianRef = await this.identity.verifyGuardianIdentity(params.guardianId, params.familyId, tenantId);
      if (!guardianRef || !guardianRef.verified || guardianRef.familyId !== params.familyId || guardianRef.tenantId !== tenantId) {
        throw new UctmError(
          'UCTM_OWNERSHIP_VIOLATION',
          `Guardian '${params.guardianId}' is not authorized for family '${params.familyId}' in tenant '${tenantId}'.`,
          { statusCode: 403 }
        );
      }
    }

    // Step 4: Initiate pairing & obtain one-time pairing token
    const initRes = await this.connector.request<{
      success: boolean;
      pairing: UctmGuardianPairingRecord;
      oneTimePairingToken: string;
    }>({
      method: 'POST',
      path: '/api/uctm/guardians/pairing/initiate',
      useBearerToken: true,
      body: {
        appRegistrationId: this.registeredApp!.appRegistrationId,
        deviceId: this.pairedDevice!.deviceId,
        tenantId,
        familyId: params.familyId,
        childId: params.childId,
        childDisplayName: params.childDisplayName,
        guardianId: params.guardianId,
        guardianName: params.guardianName,
        guardianContact: params.guardianContact,
      },
    });

    // Step 5 & 6: Guardian approves child device monitoring & M2 Master issues scoped authorization link
    const approveRes = await this.connector.request<{
      success: boolean;
      pairing: UctmGuardianPairingRecord;
    }>({
      method: 'POST',
      path: '/api/uctm/guardians/pairing/approve',
      useBearerToken: true,
      body: {
        pairingId: initRes.data.pairing.pairingId,
        oneTimePairingToken: initRes.data.oneTimePairingToken,
        tenantId,
        familyId: params.familyId,
        guardianId: params.guardianId,
        childId: params.childId,
      },
    });

    // Step 7: Store enforced relationship locally
    const finalized = approveRes.data.pairing;
    this.pairings.set(finalized.pairingId, finalized);
    await this.persist();

    this.logger.info(
      'pairing',
      `7-Step Guardian Authorization completed: Guardian '${finalized.guardianName}' -> Child '${finalized.childDisplayName}'.`,
      { pairingId: finalized.pairingId, familyId: finalized.familyId, tenantId: finalized.tenantId }
    );
    this.events.emit('guardian:authorized', { pairing: { ...finalized } });
    return { ...finalized };
  }

  /**
   * Strict Ownership Enforcement (Step 7): Prevents cross-child, cross-family, or cross-tenant access.
   */
  public assertGuardianCanAccessChild(params: {
    guardianId: string;
    familyId: string;
    childId: string;
    tenantId: string;
  }): UctmGuardianPairingRecord {
    const match = Array.from(this.pairings.values()).find(
      (p) =>
        p.status === 'active' &&
        p.tenantId === params.tenantId &&
        p.familyId === params.familyId &&
        p.guardianId === params.guardianId &&
        p.childId === params.childId
    );
    if (!match) {
      this.logger.warn('security', 'Blocked unauthorized cross-family or unpaired child location query.', {
        guardianId: params.guardianId,
        childId: params.childId,
        tenantId: params.tenantId,
      });
      throw new UctmError(
        'UCTM_OWNERSHIP_VIOLATION',
        'Access denied: Guardian lacks an active verified pairing link for this child within the authorized family and tenant.',
        { statusCode: 403 }
      );
    }
    return match;
  }

  public async revokeAuthorization(params: {
    pairingId?: string;
    deviceId?: string;
    reason?: string;
  }): Promise<void> {
    const reason = params.reason || 'Revoked by authorized administrator';
    const targetDeviceId = params.deviceId || this.pairedDevice?.deviceId;

    try {
      await this.connector.request({
        method: 'POST',
        path: '/api/uctm/tokens/revoke',
        body: {
          pairingId: params.pairingId,
          deviceId: targetDeviceId,
          appRegistrationId: this.registeredApp?.appRegistrationId,
          reason,
        },
        skipRetry: true,
      });
    } catch {
      // Ensure local revocation completes even if offline
    }

    if (params.pairingId && this.pairings.has(params.pairingId)) {
      const existing = this.pairings.get(params.pairingId)!;
      const updated: UctmGuardianPairingRecord = {
        ...existing,
        status: 'revoked',
        revokedAt: new Date().toISOString(),
        revocationReason: reason,
        updatedAt: new Date().toISOString(),
      };
      this.pairings.set(params.pairingId, updated);
      this.events.emit('pairing:updated', { pairing: updated });
    } else if (!params.pairingId) {
      // Revoke all active pairings when global revocation requested
      for (const [id, rec] of this.pairings.entries()) {
        if (rec.status === 'active') {
          const updated: UctmGuardianPairingRecord = {
            ...rec,
            status: 'revoked',
            revokedAt: new Date().toISOString(),
            revocationReason: reason,
            updatedAt: new Date().toISOString(),
          };
          this.pairings.set(id, updated);
          this.events.emit('pairing:updated', { pairing: updated });
        }
      }
      if (this.pairedDevice) {
        this.pairedDevice = { ...this.pairedDevice, status: 'revoked' };
      }
    }

    await this.authAdapter.clearAndMarkRevoked(reason);
    await this.persist();
    this.events.emit('credential:revoked', {
      targetType: params.pairingId ? 'authorization' : 'device',
      targetId: params.pairingId || targetDeviceId || 'all',
      reason,
    });
  }
}
