/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module (m2UniversalChildTrackingModule)
 * Portable Package Types & Adapter Contracts — Zero Child-App-Specific Coupling
 */

export const UCTM_INTERNAL_ID = 'm2UniversalChildTrackingModule' as const;
export const UCTM_DISPLAY_NAME = 'M2 Child Tracking' as const;
export const UCTM_VERSION = '1.0.0' as const;
export const UCTM_COMMAND = 'M2-CMD-UCTM-001' as const;
export const UCTM_MODULE_CODE = 'MOD-14' as const;

export type UctmPlatformType = 'web' | 'android' | 'ios';
export type UctmChildAppCategory =
  | 'education'
  | 'finance'
  | 'hospitality'
  | 'transport'
  | 'healthcare'
  | 'commerce'
  | 'enterprise'
  | 'custom';

export type UctmConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'offline_queued'
  | 'revoked'
  | 'error';

export type UctmPermissionGrant = 'granted' | 'denied' | 'prompt' | 'restricted' | 'unsupported';

export interface UctmPlatformPermissionState {
  platform: UctmPlatformType;
  foregroundLocation: UctmPermissionGrant;
  backgroundLocation: UctmPermissionGrant;
  preciseAccuracy: boolean;
  explicitUserConsent: boolean;
  explicitGuardianConsent: boolean;
  consentGrantedAt?: string;
  consentGrantedBy?: string;
  revokedAt?: string;
  lastCheckedAt: string;
}

export interface UctmRetentionPolicy {
  locationHistoryDays: number;
  auditLogDays: number;
  offlineQueueMaxItems: number;
  dataMinimizationEnabled: boolean;
  stripPassiveDeviceMetadata: boolean;
}

export interface UctmConfig {
  schemaVersion: string;
  moduleId: string;
  internalId: string;
  displayName: string;
  version: string;
  apiEndpoint: string;
  requireHttps: boolean;
  childAppId: string;
  childAppName: string;
  childAppCategory: UctmChildAppCategory;
  tenantId: string;
  syncIntervalSeconds: number;
  enableHighAccuracyGps: boolean;
  allowBackgroundLocation: boolean;
  maxRetryAttempts: number;
  retryBaseDelayMs: number;
  requestTimeoutMs: number;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  retention: UctmRetentionPolicy;
  updatedAt: string;
}

export interface UctmTokenPair {
  tokenType: 'Bearer';
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
  issuedAt: string;
  rotationGeneration: number;
  scope: string[];
  appId: string;
  deviceId: string;
  tenantId: string;
  revoked?: boolean;
}

export interface UctmChildAppRegistration {
  appRegistrationId: string;
  childAppName: string;
  childAppCategory: UctmChildAppCategory;
  tenantId: string;
  moduleId: string;
  internalId: string;
  packageVersion: string;
  apiEndpoint: string;
  appClientKey: string;
  status: 'registered' | 'active' | 'suspended' | 'revoked';
  registeredAt: string;
  lastHeartbeatAt?: string;
}

export interface UctmDeviceEnrollment {
  deviceId: string;
  appRegistrationId: string;
  tenantId: string;
  deviceName: string;
  platform: UctmPlatformType;
  osVersion?: string;
  appVersion: string;
  deviceCredentialId: string;
  status: 'paired' | 'offline' | 'revoked';
  pairedAt: string;
  lastSeenAt?: string;
}

export type UctmPairingStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type UctmPairingStatus =
  | 'initiated'
  | 'child_validated'
  | 'guardian_verified'
  | 'token_issued'
  | 'guardian_approved'
  | 'active'
  | 'revoked';

export interface UctmGuardianPairingRecord {
  pairingId: string;
  tenantId: string;
  familyId: string;
  childId: string;
  childDisplayName: string;
  guardianId: string;
  guardianName: string;
  guardianContact: string;
  deviceId: string;
  appRegistrationId: string;
  pairingTokenHint: string;
  currentStep: UctmPairingStep;
  status: UctmPairingStatus;
  authorizedAt?: string;
  revokedAt?: string;
  revocationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UctmLocationCoordinates {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters?: number | null;
  speedMetersPerSec?: number | null;
  headingDegrees?: number | null;
}

export interface UctmLocationRecord {
  recordId: string;
  childId: string;
  guardianId?: string;
  familyId?: string;
  tenantId: string;
  appRegistrationId: string;
  deviceId: string;
  coordinates: UctmLocationCoordinates;
  capturedAt: string;
  syncedAt?: string;
  source: 'gps_hardware' | 'browser_geolocation' | 'manual_sensor_bridge';
  syncStatus: 'synced' | 'queued_offline' | 'rejected';
  consentSnapshot: {
    explicitUserConsent: boolean;
    explicitGuardianConsent: boolean;
    platform: UctmPlatformType;
  };
  retentionExpiresAt: string;
}

export interface UctmSyncStatus {
  connectionStatus: UctmConnectionStatus;
  isOnline: boolean;
  lastSyncTime?: string;
  lastSyncSuccess: boolean;
  lastError?: string | null;
  queuedCount: number;
  totalSyncedCount: number;
  consecutiveFailures: number;
  lastLatencyMs?: number;
}

export interface UctmConnectionDiagnostics {
  moduleId: string;
  internalId: string;
  displayName: string;
  version: string;
  endpointValid: boolean;
  httpsCompliant: boolean;
  endpointUrl: string;
  reachable: boolean;
  latencyMs?: number;
  masterApiVersion?: string;
  tokenValid: boolean;
  tokenExpiresInSeconds?: number;
  consentGranted: boolean;
  platformPermission: UctmPermissionGrant;
  offlineQueueDepth: number;
  checkedAt: string;
  details: string;
}

export interface UctmLogEntry {
  id: string;
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  category:
    | 'connection'
    | 'auth'
    | 'enrollment'
    | 'pairing'
    | 'location'
    | 'permission'
    | 'sync'
    | 'config'
    | 'generator'
    | 'security';
  message: string;
  metadata?: Record<string, unknown>;
}

/**
 * Portable Adapter Interfaces — Any Child App binds its own identity/storage/endpoint
 * without coupling the universal module to app-specific schemas or routes.
 */
export interface UctmStorageAdapter {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

export interface UctmIdentityContext {
  tenantId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
}

export interface UctmChildEntityRef {
  childId: string;
  familyId: string;
  tenantId: string;
  displayName: string;
  verified: boolean;
}

export interface UctmGuardianEntityRef {
  guardianId: string;
  familyId: string;
  tenantId: string;
  fullName: string;
  contact: string;
  verified: boolean;
}

export interface UctmIdentityAdapter {
  getActiveIdentityContext(): UctmIdentityContext;
  validateChildEntity(childId: string, tenantId: string): Promise<UctmChildEntityRef | null>;
  verifyGuardianIdentity(
    guardianId: string,
    familyId: string,
    tenantId: string
  ): Promise<UctmGuardianEntityRef | null>;
}

export interface UctmEndpointProvider {
  getDefaultApiEndpoint(): string;
  getFallbackEndpoints?(): string[];
}

export interface UctmSensorProvider {
  getCurrentCoordinates(options: {
    enableHighAccuracy: boolean;
    timeoutMs: number;
  }): Promise<{
    coordinates: UctmLocationCoordinates;
    source: UctmLocationRecord['source'];
    capturedAt: string;
  }>;
  checkPlatformPermissions(platform: UctmPlatformType): Promise<{
    foreground: UctmPermissionGrant;
    background: UctmPermissionGrant;
  }>;
}

export interface UctmHttpRequestOptions {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
}

export interface UctmHttpResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
  latencyMs: number;
}

export interface UctmTransportAdapter {
  request<T = unknown>(options: UctmHttpRequestOptions): Promise<UctmHttpResponse<T>>;
}

export interface UctmModuleDependencies {
  storage?: UctmStorageAdapter;
  identity?: UctmIdentityAdapter;
  endpointProvider?: UctmEndpointProvider;
  sensor?: UctmSensorProvider;
  transport?: UctmTransportAdapter;
  initialConfig?: Partial<UctmConfig>;
}

export interface UctmPackageManifest {
  command: string;
  id: string;
  moduleId: string;
  displayName: string;
  canonicalName: string;
  version: string;
  status: string;
  minMasterVersion: string;
  maxMasterVersion?: string;
  author: string;
  license: string;
  entry: string;
  runtimeEntry: string;
  dependencies: string[];
  allowedRoles: string[];
  permissions: string[];
  capabilities: Record<string, unknown>;
  configSchema: {
    version: string;
    required: string[];
  };
  changelog: string[];
}

export interface UctmAppGeneratorInput {
  appName: string;
  appCategory: UctmChildAppCategory;
  tenantId: string;
  targetPlatform: UctmPlatformType;
  defaultApiEndpoint?: string;
  customChildDomainLabel?: string;
}

export interface UctmAppGeneratorResult {
  success: boolean;
  generatedAppId: string;
  appName: string;
  appCategory: UctmChildAppCategory;
  injectedEndpoint: string;
  moduleVersion: string;
  internalId: string;
  displayName: string;
  config: UctmConfig;
  manifest: UctmPackageManifest;
  checklist: Array<{
    step: string;
    passed: boolean;
    details: string;
  }>;
}
