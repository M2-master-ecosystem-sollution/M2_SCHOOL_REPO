/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Authoritative Package Entry Point
 * Internal ID: m2UniversalChildTrackingModule
 * Display Name: M2 Child Tracking
 * Version: 1.0.0
 */

import {
  UCTM_COMMAND,
  UCTM_DISPLAY_NAME,
  UCTM_INTERNAL_ID,
  UCTM_MODULE_CODE,
  UCTM_VERSION,
  UctmAppGeneratorInput,
  UctmAppGeneratorResult,
  UctmChildAppRegistration,
  UctmConfig,
  UctmConnectionDiagnostics,
  UctmDeviceEnrollment,
  UctmGuardianPairingRecord,
  UctmLocationCoordinates,
  UctmLocationRecord,
  UctmLogEntry,
  UctmModuleDependencies,
  UctmPlatformPermissionState,
  UctmPlatformType,
  UctmStorageAdapter,
  UctmSyncStatus,
  UctmTokenPair,
} from './types';
import { UctmLogger } from './logger';
import { UctmEventBus } from './events';
import { UctmConfigManager } from './config-manager';
import { UctmPermissionManager } from './permission-manager';
import { UctmAuthAdapter } from './auth-adapter';
import { UctmApiConnector } from './api-connector';
import { UctmEnrollmentAdapter } from './enrollment-adapter';
import { UctmLocationAdapter } from './location-adapter';
import { UctmSyncEngine } from './sync-engine';
import { UctmAppGenerator } from './app-generator';
import {
  UCTM_COMPATIBILITY_MATRIX,
  UCTM_CONFIG_SCHEMA,
  compareSemver,
  createDefaultUctmConfig,
  isValidSemver,
  migrateUctmConfig,
  validateApiEndpointUrl,
  validateUctmConfig,
} from './schema';
import {
  computeSha256Hex,
  exportPortableZip,
  getAuthoritativeManifest,
  importAndValidateZip,
  validateManifestJson,
} from './package-bundler';
import { UctmError, isUctmError, normalizeUctmError } from './errors';

export function createMemoryStorageAdapter(): UctmStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => (store.has(key) ? store.get(key)! : null),
    setItem: (key, val) => {
      store.set(key, val);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

export function createLocalStorageAdapter(namespacePrefix = 'm2_uctm:'): UctmStorageAdapter {
  const memoryFallback = createMemoryStorageAdapter();
  return {
    getItem(key: string) {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          return window.localStorage.getItem(`${namespacePrefix}${key}`);
        } catch {
          return memoryFallback.getItem(key);
        }
      }
      return memoryFallback.getItem(key);
    },
    setItem(key: string, value: string) {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(`${namespacePrefix}${key}`, value);
          return;
        } catch {
          memoryFallback.setItem(key, value);
          return;
        }
      }
      memoryFallback.setItem(key, value);
    },
    removeItem(key: string) {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.removeItem(`${namespacePrefix}${key}`);
          return;
        } catch {
          memoryFallback.removeItem(key);
          return;
        }
      }
      memoryFallback.removeItem(key);
    },
  };
}

/**
 * Facade & Orchestrator for M2 Universal Child Tracking Module.
 * Reusable across any authorized M2 Child Application without duplicating logic.
 */
export class M2UniversalChildTrackingModule {
  public readonly internalId = UCTM_INTERNAL_ID;
  public readonly displayName = UCTM_DISPLAY_NAME;
  public readonly version = UCTM_VERSION;
  public readonly command = UCTM_COMMAND;
  public readonly moduleCode = UCTM_MODULE_CODE;

  public readonly logger: UctmLogger;
  public readonly events: UctmEventBus;
  public readonly configManager: UctmConfigManager;
  public readonly permissionManager: UctmPermissionManager;
  public readonly authAdapter: UctmAuthAdapter;
  public readonly apiConnector: UctmApiConnector;
  public readonly enrollmentAdapter: UctmEnrollmentAdapter;
  public readonly locationAdapter: UctmLocationAdapter;
  public readonly syncEngine: UctmSyncEngine;
  public readonly appGenerator: UctmAppGenerator;

  private initialized = false;

  constructor(deps: UctmModuleDependencies = {}) {
    const storage = deps.storage || createLocalStorageAdapter();
    this.logger = new UctmLogger(250);
    this.events = new UctmEventBus();

    this.configManager = new UctmConfigManager({
      storage,
      endpointProvider: deps.endpointProvider,
      logger: this.logger,
      events: this.events,
      initialConfig: deps.initialConfig,
    });

    this.permissionManager = new UctmPermissionManager({
      storage,
      sensor: deps.sensor,
      logger: this.logger,
      events: this.events,
      platform: 'web',
    });

    this.authAdapter = new UctmAuthAdapter({
      storage,
      logger: this.logger,
      events: this.events,
    });

    this.apiConnector = new UctmApiConnector({
      transport: deps.transport,
      authAdapter: this.authAdapter,
      logger: this.logger,
      events: this.events,
      getConfig: () => this.configManager.getConfig(),
    });

    this.enrollmentAdapter = new UctmEnrollmentAdapter({
      storage,
      identity: deps.identity,
      connector: this.apiConnector,
      authAdapter: this.authAdapter,
      logger: this.logger,
      events: this.events,
      getConfig: () => this.configManager.getConfig(),
    });

    this.locationAdapter = new UctmLocationAdapter({
      storage,
      sensor: deps.sensor,
      permissions: this.permissionManager,
      logger: this.logger,
      events: this.events,
      getConfig: () => this.configManager.getConfig(),
    });

    this.syncEngine = new UctmSyncEngine({
      storage,
      connector: this.apiConnector,
      locationAdapter: this.locationAdapter,
      permissions: this.permissionManager,
      logger: this.logger,
      events: this.events,
      getConfig: () => this.configManager.getConfig(),
    });

    this.appGenerator = new UctmAppGenerator({
      endpointProvider: deps.endpointProvider,
    });
  }

  public async initialize(): Promise<void> {
    if (this.initialized) return;
    await Promise.all([
      this.configManager.hydrate(),
      this.permissionManager.hydrate(),
      this.authAdapter.hydrate(),
      this.enrollmentAdapter.hydrate(),
      this.locationAdapter.hydrate(),
      this.syncEngine.hydrate(),
    ]);
    await this.locationAdapter.purgeExpiredRecords();
    this.initialized = true;
    this.logger.info('config', `Initialized ${UCTM_INTERNAL_ID} v${UCTM_VERSION} for '${this.configManager.getConfig().childAppName}'.`);
  }

  public async connectTrackingApi(explicitEndpoint?: string): Promise<{
    connected: boolean;
    endpoint: string;
    latencyMs: number;
    details: string;
  }> {
    this.syncEngine.setConnectionStatus('connecting', '');
    try {
      if (explicitEndpoint) {
        await this.configManager.saveConfig({ apiEndpoint: explicitEndpoint });
      }
      const probe = await this.apiConnector.testConnection();
      this.syncEngine.setConnectionStatus('connected', '');
      return probe;
    } catch (err) {
      const normalized = normalizeUctmError(err);
      this.syncEngine.setConnectionStatus('error', normalized.message);
      this.logger.error('connection', normalized.message, { code: normalized.code });
      throw normalized;
    }
  }

  public async disconnect(reason = 'Disconnected by Super Admin operator'): Promise<void> {
    this.syncEngine.stopPeriodicRecovery();
    this.syncEngine.setConnectionStatus('disconnected', reason);
    this.logger.info('connection', reason);
    this.events.emit('disconnected', { reason, timestamp: new Date().toISOString() });
  }

  public async registerChildApp(params?: {
    childAppName?: string;
    childAppCategory?: UctmConfig['childAppCategory'];
    tenantId?: string;
  }): Promise<UctmChildAppRegistration> {
    return this.enrollmentAdapter.registerChildApp(params);
  }

  public async pairDevice(params: {
    deviceName: string;
    platform: UctmPlatformType;
    osVersion?: string;
  }): Promise<{ device: UctmDeviceEnrollment; tokenPair: UctmTokenPair }> {
    return this.enrollmentAdapter.pairDevice(params);
  }

  public async authorizeParentGuardian(params: {
    childId: string;
    childDisplayName: string;
    familyId: string;
    guardianId: string;
    guardianName: string;
    guardianContact: string;
    tenantId?: string;
  }): Promise<UctmGuardianPairingRecord> {
    return this.enrollmentAdapter.executeSevenStepGuardianPairing(params);
  }

  public async enableLocationSharing(params: {
    actorName: string;
    platform?: UctmPlatformType;
    allowBackground?: boolean;
    preciseAccuracy?: boolean;
    childId?: string;
    guardianId?: string;
    familyId?: string;
    overrideCoordinates?: UctmLocationCoordinates;
    captureImmediately?: boolean;
  }): Promise<{
    permissions: UctmPlatformPermissionState;
    capturedRecord?: UctmLocationRecord;
    syncResult?: { synced: boolean; queuedOffline: boolean };
  }> {
    const permissions = await this.permissionManager.grantExplicitConsent({
      actorName: params.actorName,
      platform: params.platform,
      allowBackground: params.allowBackground,
      preciseAccuracy: params.preciseAccuracy,
      guardianApproved: true,
    });

    if (params.captureImmediately === false) {
      return { permissions };
    }

    const regApp = this.enrollmentAdapter.getRegisteredApp();
    const device = this.enrollmentAdapter.getPairedDevice();
    if (!regApp || !device) {
      return { permissions };
    }

    const record = await this.locationAdapter.captureLocation({
      childId: params.childId || 'primary-child',
      guardianId: params.guardianId,
      familyId: params.familyId,
      appRegistrationId: regApp.appRegistrationId,
      deviceId: device.deviceId,
      requireBackground: Boolean(params.allowBackground),
      overrideCoordinates: params.overrideCoordinates,
    });

    const syncResult = await this.syncEngine.syncLocationRecord(record);
    return { permissions, capturedRecord: record, syncResult };
  }

  public async captureAndSyncLocation(params: {
    childId: string;
    guardianId?: string;
    familyId?: string;
    overrideCoordinates?: UctmLocationCoordinates;
  }): Promise<{ record: UctmLocationRecord; synced: boolean; queuedOffline: boolean }> {
    const regApp = this.enrollmentAdapter.getRegisteredApp();
    const device = this.enrollmentAdapter.getPairedDevice();
    if (!regApp || !device) {
      throw new UctmError(
        'UCTM_AUTH_FAILED',
        'Child App and Device must be registered and paired before syncing location telemetry.',
        { statusCode: 400 }
      );
    }

    const record = await this.locationAdapter.captureLocation({
      childId: params.childId,
      guardianId: params.guardianId,
      familyId: params.familyId,
      appRegistrationId: regApp.appRegistrationId,
      deviceId: device.deviceId,
      overrideCoordinates: params.overrideCoordinates,
    });
    const syncRes = await this.syncEngine.syncLocationRecord(record);
    return { record, ...syncRes };
  }

  public async revokeAuthorization(params: {
    actorName: string;
    pairingId?: string;
    deviceId?: string;
    reason?: string;
  }): Promise<void> {
    await this.enrollmentAdapter.revokeAuthorization({
      pairingId: params.pairingId,
      deviceId: params.deviceId,
      reason: params.reason,
    });
    await this.permissionManager.revokeConsent(params.actorName, params.reason);
    this.syncEngine.setConnectionStatus('revoked', params.reason || 'Authorization revoked.');
  }

  public async getDiagnostics(): Promise<UctmConnectionDiagnostics> {
    const cfg = this.configManager.getConfig();
    const urlCheck = validateApiEndpointUrl(cfg.apiEndpoint, cfg.requireHttps);
    const perm = this.permissionManager.getState();
    const token = this.authAdapter.getTokenSummary();
    const queue = this.syncEngine.getOfflineQueue();

    let reachable = false;
    let latencyMs: number | undefined;
    let masterApiVersion: string | undefined;
    let details = 'Endpoint not yet tested.';

    if (urlCheck.valid) {
      try {
        const probe = await this.apiConnector.testConnection();
        reachable = probe.connected;
        latencyMs = probe.latencyMs;
        masterApiVersion = probe.apiVersion;
        details = probe.details;
      } catch (err) {
        details = err instanceof Error ? err.message : String(err);
      }
    } else {
      details = urlCheck.error || 'Invalid endpoint configuration';
    }

    return {
      moduleId: UCTM_MODULE_CODE,
      internalId: UCTM_INTERNAL_ID,
      displayName: UCTM_DISPLAY_NAME,
      version: UCTM_VERSION,
      endpointValid: urlCheck.valid,
      httpsCompliant: urlCheck.httpsCompliant,
      endpointUrl: cfg.apiEndpoint,
      reachable,
      latencyMs,
      masterApiVersion,
      tokenValid: Boolean(token && !this.authAdapter.isAccessTokenExpired(0)),
      tokenExpiresInSeconds: this.authAdapter.getAccessExpiresInSeconds(),
      consentGranted: perm.explicitUserConsent && perm.explicitGuardianConsent,
      platformPermission: perm.foregroundLocation,
      offlineQueueDepth: queue.length,
      checkedAt: new Date().toISOString(),
      details,
    };
  }

  public provisionForFutureApp(input: UctmAppGeneratorInput): UctmAppGeneratorResult {
    return this.appGenerator.provisionChildApp(input);
  }

  public getLogs(): UctmLogEntry[] {
    return this.logger.getEntries();
  }

  public getSyncStatus(): UctmSyncStatus {
    return this.syncEngine.getStatus();
  }
}

export * from './types';
export * from './errors';
export * from './schema';
export * from './logger';
export * from './events';
export * from './config-manager';
export * from './permission-manager';
export * from './auth-adapter';
export * from './api-connector';
export * from './enrollment-adapter';
export * from './location-adapter';
export * from './sync-engine';
export * from './package-bundler';
export * from './app-generator';
export * from './child-connector';
export * from './m2-uctc';
export {
  UCTM_COMPATIBILITY_MATRIX,
  UCTM_CONFIG_SCHEMA,
  compareSemver,
  createDefaultUctmConfig,
  isValidSemver,
  migrateUctmConfig,
  validateApiEndpointUrl,
  validateUctmConfig,
  computeSha256Hex,
  exportPortableZip,
  getAuthoritativeManifest,
  importAndValidateZip,
  validateManifestJson,
  isUctmError,
  normalizeUctmError,
};
