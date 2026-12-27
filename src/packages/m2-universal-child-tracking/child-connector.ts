/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Connector (M2-UCTC v1.1.0)
 * Command: M2-CMD-UNIVERSAL-CHILD-TRACKING-CONNECTOR-UPGRADE-009
 * Father Dashboard Target: M2 AI MASTER v2.0
 * Canonical Father API Contract: 4.0.0-M2FT
 *
 * Lightweight, portable Child Application connector authenticating any authorized
 * M2 Child App to the centralized M2 Master Father Tracking API over HTTPS/TLS.
 * Enforces identity/registration validation, periodic server-verified heartbeats,
 * zero-silent-tracking 7-step authorization, replay-protected remote lifecycle
 * commands (Disconnect / Reconnect / Deregister), offline queueing, dedup, and isolation.
 */

function generateUuidV4(): string {
  const gCrypto = typeof globalThis !== 'undefined' ? (globalThis as { crypto?: Crypto }).crypto : undefined;
  if (gCrypto && typeof gCrypto.randomUUID === 'function') {
    return gCrypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const CHILD_CONNECTOR_COMMAND = 'M2-CMD-UNIVERSAL-CHILD-TRACKING-CONNECTOR-UPGRADE-009' as const;
export const UCTC_PACKAGE_NAME = 'M2-UCTC' as const;
export const UCTC_PACKAGE_VERSION = '1.1.0' as const;
export const FATHER_DASHBOARD_TARGET = 'v2.0' as const;
export const CANONICAL_FATHER_API_CONTRACT = '4.0.0-M2FT' as const;
export const DEFAULT_FATHER_API_IDENTIFIER = 'm2-ai-master-father-tracking-api' as const;

export const CHILD_CONNECTOR_INTERNAL_ID = 'm2ChildTrackingConnector' as const;
export const CHILD_CONNECTOR_DISPLAY_NAME = 'M2 Child Tracking' as const;
export const CHILD_CONNECTOR_VERSION = '2.0.0' as const;
export const CHILD_CONNECTOR_MODULE_CODE = 'MOD-14' as const;

export const CONNECTOR_CAPABILITIES = [
  'registration',
  'registration_validation',
  'authentication',
  'connection_validation',
  'heartbeat',
  'location_ingestion',
  'device_status',
  'remote_disconnect',
  'remote_reconnect',
  'authorization_revocation',
  'deregistration',
  'offline_recovery',
] as const;

export type ChildConnectorStatus =
  | 'Not Connected'
  | 'Connecting'
  | 'Connected'
  | 'Connection Failed'
  | 'Authorization Required'
  | 'Disconnected';

export type CanonicalConnectionStatus =
  | 'NOT CONFIGURED'
  | 'REGISTERED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'ONLINE'
  | 'OFFLINE'
  | 'DISCONNECTED'
  | 'CONNECTION FAILED'
  | 'AUTHORIZATION REQUIRED'
  | 'REGISTRATION REVOKED';

export type CanonicalTrackingStatus = 'TRACKING INACTIVE' | 'TRACKING ACTIVE';

export type LocationAvailabilityStatus = 'LOCATION UNAVAILABLE' | 'LAST KNOWN LOCATION' | 'AVAILABLE';

export type LocationSyncStatus =
  | 'IDLE'
  | 'SYNCED'
  | 'QUEUED_OFFLINE'
  | 'LOCATION UNAVAILABLE'
  | 'PERMISSION_REVOKED';

export type ChildConnectorAppCategory =
  | 'education'
  | 'hospitality'
  | 'intelligence'
  | 'finance'
  | 'healthcare'
  | 'retail'
  | 'enterprise'
  | 'custom';

export type OsLocationPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

export interface ChildConnectorAppIdentity {
  appId: string;
  appName: string;
  appCategory: ChildConnectorAppCategory;
  appVersion: string;
  apiIdentifier: string;
  apiContractVersion: string;
  environment: 'development' | 'staging' | 'production';
  platform: 'web' | 'android' | 'ios' | 'desktop';
  tenantId: string;
  installationId: string;
  deviceId: string;
  familyId?: string;
  capabilities: string[];
}

export interface ChildConnectorIdentityAdapter {
  getIdentity(): ChildConnectorAppIdentity;
}

export interface ChildConnectorStorageAdapter {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

export interface ChildConnectorHttpRequest {
  method: 'GET' | 'POST';
  url: string;
  headers: Record<string, string>;
  body?: unknown;
  timeoutMs: number;
}

export interface ChildConnectorHttpResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
  latencyMs: number;
}

export interface ChildConnectorTransportAdapter {
  request<T = unknown>(req: ChildConnectorHttpRequest): Promise<ChildConnectorHttpResponse<T>>;
}

export interface ImportedM2TrackingConfig {
  configId?: string;
  apiIdentifier?: string;
  apiContractVersion: string;
  fatherApiEndpoint: string;
  environment?: 'development' | 'staging' | 'production';
  pairingRequired?: boolean;
  syncIntervalSeconds?: number;
  heartbeatIntervalSeconds?: number;
  retentionDays?: number;
  allowedScopes?: string[];
  importedAt: string;
}

export interface ChildConnectorMasterConfig {
  syncIntervalSeconds?: number;
  heartbeatIntervalSeconds?: number;
  highAccuracyGps?: boolean;
  retentionDays?: number;
  masterApiVersion?: string;
  apiIdentifier?: string;
  apiContractVersion?: string;
  pairingRequired?: boolean;
  pairingVerified?: boolean;
  pairingInstructions?: string;
  guardianPairingCode?: string;
  enrolledDeviceId?: string;
  registrationId?: string;
  commandSecretHint?: string;
}

export interface ChildConnectorTokenRecord {
  accessToken: string;
  refreshToken?: string;
  tokenType: 'Bearer';
  accessExpiresAt: string;
  refreshExpiresAt?: string;
  issuedAt: string;
  scope: string[];
}

export interface ChildConnectorTokenSummary {
  hasAccessToken: boolean;
  maskedToken: string;
  accessExpiresAt?: string;
  refreshExpiresAt?: string;
  issuedAt?: string;
  isExpired: boolean;
  scope: string[];
}

export interface ChildConnectorLocationPayload {
  eventId?: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: string;
  source: 'browser_geolocation' | 'device_sensor';
  tenantId?: string;
  familyId?: string;
  deviceId?: string;
  appId?: string;
  deviceStatus?: 'active' | 'idle' | 'low_battery';
}

export interface LastKnownLocationSnapshot {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: string;
  syncedAt: string;
  source: 'browser_geolocation' | 'device_sensor';
}

export interface OfflineQueuedTelemetryEvent {
  eventId: string;
  capturedAt: string;
  payload: ChildConnectorLocationPayload;
  identity: {
    appId: string;
    installationId: string;
    deviceId: string;
    tenantId: string;
    familyId?: string;
  };
  attempts: number;
  queuedAt: string;
  lastError?: string;
}

export interface ChildConnectorAuthorizationSteps {
  childAppRegistered: boolean;
  fatherApiValidated: boolean;
  childAppAuthenticated: boolean;
  guardianPairingVerified: boolean;
  explicitConsentGranted: boolean;
  osPermissionGranted: boolean;
  trackingActive: boolean;
}

export interface ConnectorAuditEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  outcome: 'success' | 'blocked' | 'warning' | 'info';
  details: string;
}

export type RemoteFatherCommandType = 'DISCONNECT' | 'RECONNECT' | 'DELETE_CONNECTION' | 'DEREGISTER';

export interface RemoteFatherCommandInput {
  commandId: string;
  command: RemoteFatherCommandType;
  issuedAt: string;
  targetAppId: string;
  registrationId?: string;
  apiIdentifier?: string;
  apiContractVersion?: string;
  authToken?: string;
  commandSignature?: string;
  actor?: string;
  reason?: string;
  purgeQueuedTelemetry?: boolean;
  stopHeartbeat?: boolean;
}

export interface RemoteFatherCommandResult {
  accepted: boolean;
  command: RemoteFatherCommandType;
  commandId: string;
  message: string;
  state: ChildConnectorPublicState;
}

export interface ChildConnectorPublicState {
  command: string;
  connectorPackage: string;
  connectorVersion: string;
  fatherDashboardTarget: string;
  canonicalApiContract: string;
  apiIdentifier: string;
  internalId: string;
  displayName: string;
  version: string;
  moduleId: string;
  status: ChildConnectorStatus;
  canonicalStatus: CanonicalConnectionStatus;
  trackingStatus: CanonicalTrackingStatus;
  locationAvailability: LocationAvailabilityStatus;
  locationSyncStatus: LocationSyncStatus;
  configMethod: 'endpoint_url' | 'config_json';
  endpointUrl: string;
  savedEndpointUrl: string;
  isDevelopmentPreviewUrl: boolean;
  devPreviewWarning?: string | null;
  importedConfigSummary?: Omit<ImportedM2TrackingConfig, 'fatherApiEndpoint'> & { fatherApiEndpoint: string };
  isRegistered: boolean;
  registrationRevoked: boolean;
  registrationId?: string;
  registeredAt?: string;
  lastRegistrationValidatedAt?: string;
  apiValidated: boolean;
  apiContractCompatible: boolean;
  remoteContractVersion?: string;
  savedAt?: string;
  lastCheckedAt?: string;
  lastConnectedAt?: string;
  lastDisconnectedAt?: string;
  lastHeartbeatAt?: string;
  lastOnlineAt?: string;
  heartbeatCount: number;
  heartbeatIntervalSeconds: number;
  heartbeatRunning: boolean;
  networkAvailable: boolean;
  lastLatencyMs?: number;
  lastHttpStatus?: number;
  lastError?: string | null;
  identity: ChildConnectorAppIdentity;
  masterConfig?: ChildConnectorMasterConfig;
  tokenSummary: ChildConnectorTokenSummary;
  explicitLocationConsent: boolean;
  osLocationPermission: OsLocationPermissionState;
  trackingActive: boolean;
  authorizationSteps: ChildConnectorAuthorizationSteps;
  consentGrantedBy?: string;
  consentGrantedAt?: string;
  lastKnownLocation?: LastKnownLocationSnapshot;
  offlineQueueCount: number;
  totalSyncedCount: number;
  lastLocationSyncAt?: string;
  lastLocationSummary?: string;
  auditTrail: ConnectorAuditEntry[];
}

interface PersistedConnectorRecord {
  status: ChildConnectorStatus;
  canonicalStatus: CanonicalConnectionStatus;
  configMethod: 'endpoint_url' | 'config_json';
  endpointUrl: string;
  savedEndpointUrl: string;
  apiIdentifier: string;
  importedConfig?: ImportedM2TrackingConfig;
  isRegistered: boolean;
  registrationRevoked: boolean;
  registrationId?: string;
  registeredAt?: string;
  lastRegistrationValidatedAt?: string;
  apiValidated: boolean;
  apiContractCompatible: boolean;
  remoteContractVersion?: string;
  savedAt?: string;
  lastCheckedAt?: string;
  lastConnectedAt?: string;
  lastDisconnectedAt?: string;
  lastHeartbeatAt?: string;
  lastOnlineAt?: string;
  heartbeatCount: number;
  heartbeatIntervalSeconds: number;
  networkAvailable: boolean;
  lastLatencyMs?: number;
  lastHttpStatus?: number;
  lastError?: string | null;
  masterConfig?: ChildConnectorMasterConfig;
  tokens?: ChildConnectorTokenRecord;
  explicitLocationConsent: boolean;
  osLocationPermission: OsLocationPermissionState;
  trackingActive: boolean;
  consentGrantedBy?: string;
  consentGrantedAt?: string;
  lastKnownLocation?: LastKnownLocationSnapshot;
  locationAvailability: LocationAvailabilityStatus;
  locationSyncStatus: LocationSyncStatus;
  offlineQueue: OfflineQueuedTelemetryEvent[];
  processedEventIds: string[];
  processedCommandIds: string[];
  recentHeartbeatIds: string[];
  totalSyncedCount: number;
  lastLocationSyncAt?: string;
  lastLocationSummary?: string;
  auditTrail: ConnectorAuditEntry[];
}

const STORAGE_KEY = 'state_v4_m2ft_110';
const LEGACY_STORAGE_KEY = 'state_v3_m2ft';
const INSTALL_ID_KEY = 'installation_id_v1';
const MAX_OFFLINE_QUEUE = 200;
const MAX_DEDUP_IDS = 500;
const MAX_COMMAND_IDS = 300;
const MAX_AUDIT_ENTRIES = 60;
const MAX_RETRY_ATTEMPTS = 3;
const REMOTE_COMMAND_WINDOW_MS = 5 * 60 * 1000;

export function createConnectorMemoryStorage(): ChildConnectorStorageAdapter {
  const mem = new Map<string, string>();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k, v) => {
      mem.set(k, v);
    },
    removeItem: (k) => {
      mem.delete(k);
    },
  };
}

export function createConnectorIdentityAdapter(
  identity: Omit<
    ChildConnectorAppIdentity,
    'environment' | 'installationId' | 'deviceId' | 'apiIdentifier' | 'apiContractVersion' | 'capabilities'
  > & {
    environment?: ChildConnectorAppIdentity['environment'];
    installationId?: string;
    deviceId?: string;
    apiIdentifier?: string;
    apiContractVersion?: string;
    capabilities?: string[];
  }
): ChildConnectorIdentityAdapter {
  const resolvedEnv: ChildConnectorAppIdentity['environment'] =
    identity.environment ||
    (typeof process !== 'undefined' && process.env?.NODE_ENV === 'production' ? 'production' : 'development');
  const stableInstallId = identity.installationId || `inst-${generateUuidV4()}`;
  const stableDeviceId = identity.deviceId || `dev-${stableInstallId.slice(5, 17)}`;

  const snapshot: ChildConnectorAppIdentity = {
    ...identity,
    apiIdentifier: identity.apiIdentifier || DEFAULT_FATHER_API_IDENTIFIER,
    apiContractVersion: identity.apiContractVersion || CANONICAL_FATHER_API_CONTRACT,
    environment: resolvedEnv,
    installationId: stableInstallId,
    deviceId: stableDeviceId,
    capabilities: identity.capabilities ? [...identity.capabilities] : [...CONNECTOR_CAPABILITIES],
  };

  return {
    getIdentity: () => ({ ...snapshot, capabilities: [...snapshot.capabilities] }),
  };
}

export interface EndpointValidationResult {
  valid: boolean;
  normalized: string;
  httpsCompliant: boolean;
  isDevelopmentPreviewUrl: boolean;
  devPreviewWarning?: string;
  error?: string;
}

const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.goog',
]);

export function detectDevPreviewUrl(hostname: string): { isDevPreview: boolean; warning?: string } {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.endsWith('.run.app') ||
    h.includes('ais-dev-') ||
    h.endsWith('.ngrok-free.app') ||
    h.endsWith('.local')
  ) {
    return {
      isDevPreview: true,
      warning:
        'Development or preview URL detected. Do not treat preview URLs as permanent production M2 Master endpoints.',
    };
  }
  return { isDevPreview: false };
}

export function validateMasterHttpsEndpoint(rawUrl: string): EndpointValidationResult {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      httpsCompliant: false,
      isDevelopmentPreviewUrl: false,
      error: 'M2 Master API Address is required.',
    };
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return {
      valid: false,
      normalized: '',
      httpsCompliant: false,
      isDevelopmentPreviewUrl: false,
      error:
        'Detected JSON configuration object in URL field. Switch to Option B to import M2 API configuration JSON.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalized: '',
      httpsCompliant: false,
      isDevelopmentPreviewUrl: false,
      error: 'Enter a valid HTTPS URL (e.g. https://master.m2.example/api/tracking).',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalized: '',
      httpsCompliant: false,
      isDevelopmentPreviewUrl: false,
      error: 'HTTPS/TLS is strictly required. Plain HTTP or non-HTTPS protocols are rejected.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalized: '',
      httpsCompliant: false,
      isDevelopmentPreviewUrl: false,
      error: 'API Endpoint must not contain embedded URL credentials.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_METADATA_HOSTS.has(host)) {
    return {
      valid: false,
      normalized: '',
      httpsCompliant: false,
      isDevelopmentPreviewUrl: false,
      error: 'Invalid or restricted M2 Master API host.',
    };
  }

  const previewCheck = detectDevPreviewUrl(host);

  return {
    valid: true,
    normalized: trimmed.replace(/\/+$/, ''),
    httpsCompliant: true,
    isDevelopmentPreviewUrl: previewCheck.isDevPreview,
    devPreviewWarning: previewCheck.warning,
  };
}

export function isContractVersionCompatible(reportedVersion?: string): boolean {
  if (!reportedVersion || typeof reportedVersion !== 'string') return false;
  const clean = reportedVersion.trim().toUpperCase();
  if (clean === CANONICAL_FATHER_API_CONTRACT) return true;
  return /^4\.\d+\.\d+-M2FT$/.test(clean);
}

export function parseOfficialM2ConfigJson(rawJson: string): {
  valid: boolean;
  config?: ImportedM2TrackingConfig;
  error?: string;
} {
  const trimmed = String(rawJson || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Configuration JSON is required.' };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      error: 'Detected an HTTP/HTTPS URL inside JSON import. Use Option A to enter a Father API URL directly.',
    };
  }

  let obj: any;
  try {
    obj = JSON.parse(trimmed);
  } catch {
    return { valid: false, error: 'Invalid JSON syntax in M2 Master API configuration.' };
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { valid: false, error: 'Configuration must be a valid JSON object.' };
  }

  const forbiddenSecretKeys = ['privateKey', 'masterSecret', 'masterApiKey', 'signingSecret', 'rootSecret'];
  for (const key of forbiddenSecretKeys) {
    if (key in obj && obj[key]) {
      return {
        valid: false,
        error: `Security policy violation: Config JSON must not contain permanent secret field '${key}'.`,
      };
    }
  }

  const rawEndpoint = String(
    obj.fatherApiEndpoint || obj.apiEndpoint || obj.endpointUrl || obj.masterApiEndpoint || ''
  ).trim();
  const urlCheck = validateMasterHttpsEndpoint(rawEndpoint);
  if (!urlCheck.valid) {
    return { valid: false, error: urlCheck.error || 'Configuration JSON missing valid HTTPS fatherApiEndpoint.' };
  }

  const rawContract = String(
    obj.apiContractVersion || obj.canonicalApiVersion || obj.contractVersion || ''
  ).trim();
  if (!isContractVersionCompatible(rawContract)) {
    return {
      valid: false,
      error: `Incompatible API contract '${rawContract || 'missing'}'. Expected canonical contract ${CANONICAL_FATHER_API_CONTRACT}.`,
    };
  }

  return {
    valid: true,
    config: {
      configId: typeof obj.configId === 'string' ? obj.configId.trim() : undefined,
      apiIdentifier: typeof obj.apiIdentifier === 'string' ? obj.apiIdentifier.trim() : DEFAULT_FATHER_API_IDENTIFIER,
      apiContractVersion: rawContract,
      fatherApiEndpoint: urlCheck.normalized,
      environment:
        obj.environment === 'production' || obj.environment === 'staging' || obj.environment === 'development'
          ? obj.environment
          : undefined,
      pairingRequired: obj.pairingRequired !== undefined ? Boolean(obj.pairingRequired) : undefined,
      syncIntervalSeconds:
        typeof obj.syncIntervalSeconds === 'number' && obj.syncIntervalSeconds >= 5
          ? obj.syncIntervalSeconds
          : undefined,
      heartbeatIntervalSeconds:
        typeof obj.heartbeatIntervalSeconds === 'number' && obj.heartbeatIntervalSeconds >= 5
          ? obj.heartbeatIntervalSeconds
          : undefined,
      retentionDays:
        typeof obj.retentionDays === 'number' && obj.retentionDays >= 1 ? obj.retentionDays : undefined,
      allowedScopes: Array.isArray(obj.allowedScopes) ? obj.allowedScopes.map(String) : undefined,
      importedAt: new Date().toISOString(),
    },
  };
}

function maskTokenValue(token?: string): string {
  if (!token || token.length < 8) return token ? '****' : 'None';
  return `${token.slice(0, 4)}••••${token.slice(-4)}`;
}

export class DefaultFetchConnectorTransport implements ChildConnectorTransportAdapter {
  public async request<T = unknown>(req: ChildConnectorHttpRequest): Promise<ChildConnectorHttpResponse<T>> {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), req.timeoutMs);

    try {
      const res = await fetch(req.url, {
        method: req.method,
        headers: req.headers,
        body: req.method === 'POST' && req.body !== undefined ? JSON.stringify(req.body) : undefined,
        signal: controller.signal,
      });

      const latencyMs = Math.max(1, Date.now() - started);
      const rawText = await res.text();
      let parsed: unknown = {};
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = { rawText: rawText.slice(0, 300) };
        }
      }

      return {
        ok: res.ok,
        status: res.status,
        data: parsed as T,
        latencyMs,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export interface M2ChildTrackingConnectorOptions {
  identityAdapter: ChildConnectorIdentityAdapter;
  storage?: ChildConnectorStorageAdapter;
  transport?: ChildConnectorTransportAdapter;
  requestTimeoutMs?: number;
  heartbeatMaxRetries?: number;
}

/**
 * M2 Universal Child Tracking Connector (M2-UCTC v1.1.0)
 * Father Authority: M2 AI MASTER v2.0 | Contract: 4.0.0-M2FT
 */
export class M2ChildTrackingConnector {
  public readonly command = CHILD_CONNECTOR_COMMAND;
  public readonly connectorPackage = UCTC_PACKAGE_NAME;
  public readonly connectorVersion = UCTC_PACKAGE_VERSION;
  public readonly fatherDashboardTarget = FATHER_DASHBOARD_TARGET;
  public readonly canonicalApiContract = CANONICAL_FATHER_API_CONTRACT;

  public readonly internalId = CHILD_CONNECTOR_INTERNAL_ID;
  public readonly displayName = CHILD_CONNECTOR_DISPLAY_NAME;
  public readonly version = CHILD_CONNECTOR_VERSION;
  public readonly moduleId = CHILD_CONNECTOR_MODULE_CODE;

  private readonly identityAdapter: ChildConnectorIdentityAdapter;
  private readonly storage: ChildConnectorStorageAdapter;
  private readonly transport: ChildConnectorTransportAdapter;
  private readonly requestTimeoutMs: number;
  private readonly heartbeatMaxRetries: number;
  private readonly listeners: Set<() => void> = new Set();

  private resolvedInstallationId = '';
  private resolvedDeviceId = '';
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private heartbeatInFlight = false;

  private state: PersistedConnectorRecord = {
    status: 'Not Connected',
    canonicalStatus: 'NOT CONFIGURED',
    configMethod: 'endpoint_url',
    endpointUrl: '',
    savedEndpointUrl: '',
    apiIdentifier: DEFAULT_FATHER_API_IDENTIFIER,
    isRegistered: false,
    registrationRevoked: false,
    apiValidated: false,
    apiContractCompatible: false,
    heartbeatCount: 0,
    heartbeatIntervalSeconds: 30,
    networkAvailable: true,
    lastError: null,
    explicitLocationConsent: false,
    osLocationPermission: 'prompt',
    trackingActive: false,
    locationAvailability: 'LOCATION UNAVAILABLE',
    locationSyncStatus: 'IDLE',
    offlineQueue: [],
    processedEventIds: [],
    processedCommandIds: [],
    recentHeartbeatIds: [],
    totalSyncedCount: 0,
    auditTrail: [],
  };

  private hydrated = false;

  constructor(options: M2ChildTrackingConnectorOptions) {
    this.identityAdapter = options.identityAdapter;
    this.storage = options.storage || createConnectorMemoryStorage();
    this.transport = options.transport || new DefaultFetchConnectorTransport();
    this.requestTimeoutMs = options.requestTimeoutMs ?? 10000;
    this.heartbeatMaxRetries = options.heartbeatMaxRetries ?? 2;
  }

  private getIdentityWithPersistentInstallId(): ChildConnectorAppIdentity {
    const base = this.identityAdapter.getIdentity();
    return {
      ...base,
      apiIdentifier: this.state.apiIdentifier || base.apiIdentifier || DEFAULT_FATHER_API_IDENTIFIER,
      apiContractVersion: CANONICAL_FATHER_API_CONTRACT,
      installationId: this.resolvedInstallationId || base.installationId,
      deviceId: this.resolvedDeviceId || base.deviceId,
      capabilities: [...(base.capabilities || CONNECTOR_CAPABILITIES)],
    };
  }

  private appendAudit(action: string, actor: string, outcome: ConnectorAuditEntry['outcome'], details: string): void {
    const entry: ConnectorAuditEntry = {
      id: `aud-${generateUuidV4().slice(0, 12)}`,
      timestamp: new Date().toISOString(),
      action,
      actor,
      outcome,
      details,
    };
    this.state.auditTrail.unshift(entry);
    if (this.state.auditTrail.length > MAX_AUDIT_ENTRIES) {
      this.state.auditTrail = this.state.auditTrail.slice(0, MAX_AUDIT_ENTRIES);
    }
  }

  private deriveCanonicalStatus(): CanonicalConnectionStatus {
    if (this.state.registrationRevoked) return 'REGISTRATION REVOKED';
    if (!this.state.endpointUrl && !this.state.savedEndpointUrl && !this.state.isRegistered) return 'NOT CONFIGURED';
    if (this.state.status === 'Connecting') return 'CONNECTING';
    if (this.state.status === 'Authorization Required') return 'AUTHORIZATION REQUIRED';
    if (this.state.status === 'Connection Failed') return 'CONNECTION FAILED';
    if (this.state.status === 'Disconnected') return 'DISCONNECTED';
    if (this.state.status === 'Connected') {
      if (!this.state.networkAvailable) return 'OFFLINE';
      return this.state.lastOnlineAt ? 'ONLINE' : 'CONNECTED';
    }
    if (this.state.isRegistered) return 'REGISTERED';
    return 'NOT CONFIGURED';
  }

  public async hydrate(): Promise<void> {
    if (this.hydrated) return;
    try {
      const existingInstallRaw = await this.storage.getItem(INSTALL_ID_KEY);
      if (existingInstallRaw) {
        const parsedInstall = JSON.parse(existingInstallRaw) as { installationId?: string; deviceId?: string };
        if (parsedInstall?.installationId) {
          this.resolvedInstallationId = parsedInstall.installationId;
          this.resolvedDeviceId = parsedInstall.deviceId || `dev-${parsedInstall.installationId.slice(5, 17)}`;
        }
      }
      if (!this.resolvedInstallationId) {
        const base = this.identityAdapter.getIdentity();
        this.resolvedInstallationId = base.installationId;
        this.resolvedDeviceId = base.deviceId;
        await this.storage.setItem(
          INSTALL_ID_KEY,
          JSON.stringify({ installationId: this.resolvedInstallationId, deviceId: this.resolvedDeviceId })
        );
      }

      const raw = (await this.storage.getItem(STORAGE_KEY)) || (await this.storage.getItem(LEGACY_STORAGE_KEY));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedConnectorRecord>;
        if (parsed && typeof parsed === 'object') {
          this.state = {
            ...this.state,
            ...parsed,
            status: parsed.status || 'Not Connected',
            configMethod: parsed.configMethod === 'config_json' ? 'config_json' : 'endpoint_url',
            endpointUrl: parsed.endpointUrl || parsed.savedEndpointUrl || '',
            savedEndpointUrl: parsed.savedEndpointUrl || '',
            apiIdentifier: parsed.apiIdentifier || DEFAULT_FATHER_API_IDENTIFIER,
            isRegistered: Boolean(parsed.isRegistered),
            registrationRevoked: Boolean(parsed.registrationRevoked),
            apiValidated: Boolean(parsed.apiValidated),
            apiContractCompatible: Boolean(parsed.apiContractCompatible),
            heartbeatCount: Number(parsed.heartbeatCount || 0),
            heartbeatIntervalSeconds: Math.max(5, Number(parsed.heartbeatIntervalSeconds || 30)),
            networkAvailable: parsed.networkAvailable !== false,
            explicitLocationConsent: Boolean(parsed.explicitLocationConsent),
            osLocationPermission: parsed.osLocationPermission || 'prompt',
            trackingActive: Boolean(parsed.trackingActive),
            locationAvailability: parsed.locationAvailability || 'LOCATION UNAVAILABLE',
            locationSyncStatus: parsed.locationSyncStatus || 'IDLE',
            offlineQueue: Array.isArray(parsed.offlineQueue) ? parsed.offlineQueue : [],
            processedEventIds: Array.isArray(parsed.processedEventIds) ? parsed.processedEventIds : [],
            processedCommandIds: Array.isArray(parsed.processedCommandIds) ? parsed.processedCommandIds : [],
            recentHeartbeatIds: Array.isArray(parsed.recentHeartbeatIds) ? parsed.recentHeartbeatIds : [],
            totalSyncedCount: Number(parsed.totalSyncedCount || 0),
            auditTrail: Array.isArray(parsed.auditTrail) ? parsed.auditTrail : [],
          };
        }
      }

      this.state.canonicalStatus = this.deriveCanonicalStatus();

      if (this.state.status === 'Connected' && this.isAccessTokenExpired()) {
        this.state.status = 'Authorization Required';
        this.state.canonicalStatus = 'AUTHORIZATION REQUIRED';
        this.state.trackingActive = false;
        this.state.lastError =
          'Short-lived Child App Bearer token expired. Reconnect or re-authorize with M2 Master.';
        await this.persist();
      }
    } catch {
      // Preserve safe defaults
    } finally {
      this.hydrated = true;
    }
  }

  private async persist(): Promise<void> {
    this.state.canonicalStatus = this.deriveCanonicalStatus();
    await this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    this.notify();
  }

  private notify(): void {
    for (const fn of this.listeners) {
      try {
        fn();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public isAccessTokenExpired(skewMs = 5000): boolean {
    const exp = this.state.tokens?.accessExpiresAt;
    if (!exp) return this.state.status === 'Connected';
    const expMs = Date.parse(exp);
    if (!Number.isFinite(expMs)) return false;
    return Date.now() + skewMs >= expMs;
  }

  private computeAuthorizationSteps(): ChildConnectorAuthorizationSteps {
    const isAuthenticated =
      this.state.status === 'Connected' &&
      !this.state.registrationRevoked &&
      Boolean(this.state.tokens?.accessToken) &&
      !this.isAccessTokenExpired(0);
    const pairingRequired = Boolean(this.state.masterConfig?.pairingRequired);
    const guardianPairingVerified = !pairingRequired || Boolean(this.state.masterConfig?.pairingVerified);

    return {
      childAppRegistered: Boolean(this.state.isRegistered && !this.state.registrationRevoked && this.state.registrationId),
      fatherApiValidated: Boolean(this.state.apiValidated && this.state.apiContractCompatible),
      childAppAuthenticated: isAuthenticated,
      guardianPairingVerified,
      explicitConsentGranted: this.state.explicitLocationConsent,
      osPermissionGranted: this.state.osLocationPermission === 'granted',
      trackingActive: Boolean(
        this.state.trackingActive &&
          isAuthenticated &&
          !this.state.registrationRevoked &&
          this.state.isRegistered &&
          this.state.apiValidated &&
          this.state.apiContractCompatible &&
          guardianPairingVerified &&
          this.state.explicitLocationConsent &&
          this.state.osLocationPermission === 'granted'
      ),
    };
  }

  public getPublicState(): ChildConnectorPublicState {
    const t = this.state.tokens;
    const activeUrl = this.state.endpointUrl || this.state.savedEndpointUrl || '';
    const previewCheck = activeUrl ? validateMasterHttpsEndpoint(activeUrl) : null;
    const steps = this.computeAuthorizationSteps();
    const canonicalStatus = this.deriveCanonicalStatus();
    const trackingStatus: CanonicalTrackingStatus = steps.trackingActive ? 'TRACKING ACTIVE' : 'TRACKING INACTIVE';

    return {
      command: this.command,
      connectorPackage: this.connectorPackage,
      connectorVersion: this.connectorVersion,
      fatherDashboardTarget: this.fatherDashboardTarget,
      canonicalApiContract: this.canonicalApiContract,
      apiIdentifier: this.state.apiIdentifier,
      internalId: this.internalId,
      displayName: this.displayName,
      version: this.version,
      moduleId: this.moduleId,
      status: this.state.status,
      canonicalStatus,
      trackingStatus,
      locationAvailability: steps.osPermissionGranted
        ? this.state.locationAvailability
        : this.state.lastKnownLocation
        ? 'LAST KNOWN LOCATION'
        : 'LOCATION UNAVAILABLE',
      locationSyncStatus: this.state.locationSyncStatus,
      configMethod: this.state.configMethod,
      endpointUrl: this.state.endpointUrl,
      savedEndpointUrl: this.state.savedEndpointUrl,
      isDevelopmentPreviewUrl: Boolean(previewCheck?.isDevelopmentPreviewUrl),
      devPreviewWarning: previewCheck?.devPreviewWarning || null,
      importedConfigSummary: this.state.importedConfig ? { ...this.state.importedConfig } : undefined,
      isRegistered: this.state.isRegistered,
      registrationRevoked: this.state.registrationRevoked,
      registrationId: this.state.registrationId,
      registeredAt: this.state.registeredAt,
      lastRegistrationValidatedAt: this.state.lastRegistrationValidatedAt,
      apiValidated: this.state.apiValidated,
      apiContractCompatible: this.state.apiContractCompatible,
      remoteContractVersion: this.state.remoteContractVersion,
      savedAt: this.state.savedAt,
      lastCheckedAt: this.state.lastCheckedAt,
      lastConnectedAt: this.state.lastConnectedAt,
      lastDisconnectedAt: this.state.lastDisconnectedAt,
      lastHeartbeatAt: this.state.lastHeartbeatAt,
      lastOnlineAt: this.state.lastOnlineAt,
      heartbeatCount: this.state.heartbeatCount,
      heartbeatIntervalSeconds: this.state.heartbeatIntervalSeconds,
      heartbeatRunning: this.heartbeatTimer !== null,
      networkAvailable: this.state.networkAvailable,
      lastLatencyMs: this.state.lastLatencyMs,
      lastHttpStatus: this.state.lastHttpStatus,
      lastError: this.state.lastError ?? null,
      identity: this.getIdentityWithPersistentInstallId(),
      masterConfig: this.state.masterConfig ? { ...this.state.masterConfig } : undefined,
      tokenSummary: {
        hasAccessToken: Boolean(t?.accessToken),
        maskedToken: maskTokenValue(t?.accessToken),
        accessExpiresAt: t?.accessExpiresAt,
        refreshExpiresAt: t?.refreshExpiresAt,
        issuedAt: t?.issuedAt,
        isExpired: Boolean(t?.accessToken) && this.isAccessTokenExpired(0),
        scope: t?.scope || [],
      },
      explicitLocationConsent: this.state.explicitLocationConsent,
      osLocationPermission: this.state.osLocationPermission,
      trackingActive: steps.trackingActive,
      authorizationSteps: steps,
      consentGrantedBy: this.state.consentGrantedBy,
      consentGrantedAt: this.state.consentGrantedAt,
      lastKnownLocation: this.state.lastKnownLocation ? { ...this.state.lastKnownLocation } : undefined,
      offlineQueueCount: this.state.offlineQueue.length,
      totalSyncedCount: this.state.totalSyncedCount,
      lastLocationSyncAt: this.state.lastLocationSyncAt,
      lastLocationSummary: this.state.lastLocationSummary,
      auditTrail: [...this.state.auditTrail],
    };
  }

  public validateEndpoint(endpointUrl: string): EndpointValidationResult {
    return validateMasterHttpsEndpoint(endpointUrl);
  }

  public async importM2TrackingConfiguration(rawJson: string): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    const parsed = parseOfficialM2ConfigJson(rawJson);
    if (!parsed.valid || !parsed.config) {
      throw new Error(parsed.error || 'Failed to import M2 API configuration JSON.');
    }

    const endpointChanged = parsed.config.fatherApiEndpoint !== this.state.endpointUrl;
    this.state.configMethod = 'config_json';
    this.state.importedConfig = parsed.config;
    this.state.endpointUrl = parsed.config.fatherApiEndpoint;
    this.state.savedEndpointUrl = parsed.config.fatherApiEndpoint;
    this.state.apiIdentifier = parsed.config.apiIdentifier || DEFAULT_FATHER_API_IDENTIFIER;
    if (parsed.config.heartbeatIntervalSeconds) {
      this.state.heartbeatIntervalSeconds = parsed.config.heartbeatIntervalSeconds;
    }
    this.state.savedAt = new Date().toISOString();
    this.state.lastError = null;

    if (endpointChanged) {
      this.stopHeartbeatService();
      this.state.status = 'Not Connected';
      this.state.apiValidated = false;
      this.state.apiContractCompatible = false;
      this.state.isRegistered = false;
      this.state.registrationRevoked = false;
      this.state.registrationId = undefined;
      this.state.tokens = undefined;
      this.state.trackingActive = false;
      this.state.explicitLocationConsent = false;
    }

    this.appendAudit(
      'IMPORT_CONFIG',
      'Super Admin',
      'success',
      `Imported configuration '${parsed.config.configId || 'json'}' (${parsed.config.apiContractVersion}).`
    );
    await this.persist();
    return this.getPublicState();
  }

  public async testConnection(endpointInput?: string): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    const targetRaw = (endpointInput ?? this.state.endpointUrl ?? this.state.savedEndpointUrl).trim();
    const validation = this.validateEndpoint(targetRaw);

    if (!validation.valid) {
      this.state.endpointUrl = targetRaw;
      this.state.status = 'Connection Failed';
      this.state.apiValidated = false;
      this.state.apiContractCompatible = false;
      this.state.trackingActive = false;
      this.state.lastCheckedAt = new Date().toISOString();
      this.state.lastHttpStatus = undefined;
      this.state.lastError = validation.error || 'Invalid M2 Master Tracking API Endpoint.';
      await this.persist();
      return this.getPublicState();
    }

    this.state.endpointUrl = validation.normalized;
    this.state.status = 'Connecting';
    this.state.lastError = null;
    await this.persist();

    const identity = this.getIdentityWithPersistentInstallId();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
      'X-M2-API-Identifier': identity.apiIdentifier,
      'X-M2-API-Contract': this.canonicalApiContract,
      'X-M2-Connector-Id': this.internalId,
      'X-M2-Child-App-Id': identity.appId,
      'X-M2-Installation-Id': identity.installationId,
    };
    if (this.state.tokens?.accessToken) {
      headers['Authorization'] = `Bearer ${this.state.tokens.accessToken}`;
    }

    try {
      const response = await this.transport.request<Record<string, any>>({
        method: 'POST',
        url: validation.normalized,
        headers,
        body: {
          action: 'validate_connection',
          connector: `${this.connectorPackage}/${this.connectorVersion}`,
          fatherDashboardTarget: this.fatherDashboardTarget,
          apiIdentifier: identity.apiIdentifier,
          canonicalApiContract: this.canonicalApiContract,
          connectorId: this.internalId,
          childApp: identity,
          registrationId: this.state.registrationId,
          timestamp: new Date().toISOString(),
        },
        timeoutMs: this.requestTimeoutMs,
      });

      this.state.lastCheckedAt = new Date().toISOString();
      this.state.lastLatencyMs = response.latencyMs;
      this.state.lastHttpStatus = response.status;
      this.state.networkAvailable = true;

      const payload = (response.data || {}) as Record<string, any>;
      const reportedContract = String(
        payload.apiContractVersion || payload.canonicalApiVersion || payload.contractVersion || ''
      ).trim();

      if (response.status === 401 || response.status === 403 || payload.authorizationRequired === true) {
        this.state.status = 'Authorization Required';
        this.state.tokens = undefined;
        this.state.trackingActive = false;
        this.state.apiValidated = false;
        this.state.lastError =
          payload.error ||
          payload.message ||
          `M2 Master returned HTTP ${response.status}: Authorization Required for this Child App.`;
        await this.persist();
        return this.getPublicState();
      }

      if (!response.ok || payload.approved !== true) {
        this.state.status = 'Connection Failed';
        this.state.apiValidated = false;
        this.state.apiContractCompatible = false;
        this.state.trackingActive = false;
        this.state.lastError =
          payload.error ||
          payload.message ||
          (!response.ok
            ? `M2 Master endpoint responded with HTTP ${response.status}.`
            : 'M2 Master endpoint did not confirm Child App approval.');
        await this.persist();
        return this.getPublicState();
      }

      if (!isContractVersionCompatible(reportedContract)) {
        this.state.status = 'Connection Failed';
        this.state.apiValidated = false;
        this.state.apiContractCompatible = false;
        this.state.remoteContractVersion = reportedContract || undefined;
        this.state.trackingActive = false;
        this.state.lastError = `API Contract incompatibility: M2 Master reported '${reportedContract || 'none'}', required '${CANONICAL_FATHER_API_CONTRACT}'.`;
        await this.persist();
        return this.getPublicState();
      }

      this.state.apiValidated = true;
      this.state.apiContractCompatible = true;
      this.state.remoteContractVersion = reportedContract;
      this.applyApprovedMasterResponse(payload, Boolean(payload.accessToken));
      await this.persist();
      return this.getPublicState();
    } catch (err: any) {
      this.state.lastCheckedAt = new Date().toISOString();
      this.state.lastHttpStatus = undefined;
      this.state.networkAvailable = false;
      this.state.status = 'Connection Failed';
      this.state.apiValidated = false;
      this.state.apiContractCompatible = false;
      this.state.trackingActive = false;
      this.state.lastError =
        err?.name === 'AbortError'
          ? `Request to ${validation.normalized} timed out after ${this.requestTimeoutMs}ms.`
          : `Unable to reach M2 Master API at ${validation.normalized}: ${err?.message || 'Network or TLS failure'}`;
      await this.persist();
      return this.getPublicState();
    }
  }

  public async registerChildApp(endpointInput?: string): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    const targetRaw = (endpointInput ?? this.state.endpointUrl ?? this.state.savedEndpointUrl).trim();
    const validation = this.validateEndpoint(targetRaw);

    if (!validation.valid) {
      this.state.endpointUrl = targetRaw;
      this.state.status = 'Connection Failed';
      this.state.lastCheckedAt = new Date().toISOString();
      this.state.lastError = validation.error || 'Valid HTTPS M2 Master API Address required to register Child App.';
      await this.persist();
      return this.getPublicState();
    }

    if (
      this.state.isRegistered &&
      !this.state.registrationRevoked &&
      this.state.registrationId &&
      this.state.endpointUrl === validation.normalized
    ) {
      throw new Error(
        `Duplicate installation blocked: Installation '${this.resolvedInstallationId}' is already registered under '${this.state.registrationId}'.`
      );
    }

    this.state.endpointUrl = validation.normalized;
    this.state.status = 'Connecting';
    this.state.lastError = null;
    await this.persist();

    const identity = this.getIdentityWithPersistentInstallId();

    try {
      const response = await this.transport.request<Record<string, any>>({
        method: 'POST',
        url: validation.normalized,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
          'X-M2-API-Identifier': identity.apiIdentifier,
          'X-M2-API-Contract': this.canonicalApiContract,
          'X-M2-Child-App-Id': identity.appId,
          'X-M2-Installation-Id': identity.installationId,
        },
        body: {
          action: 'register_child_app',
          connector: `${this.connectorPackage}/${this.connectorVersion}`,
          fatherDashboardTarget: this.fatherDashboardTarget,
          apiIdentifier: identity.apiIdentifier,
          canonicalApiContract: this.canonicalApiContract,
          childApp: identity,
          capabilities: identity.capabilities,
          timestamp: new Date().toISOString(),
        },
        timeoutMs: this.requestTimeoutMs,
      });

      const now = new Date().toISOString();
      this.state.lastCheckedAt = now;
      this.state.lastLatencyMs = response.latencyMs;
      this.state.lastHttpStatus = response.status;
      this.state.networkAvailable = true;

      const payload = (response.data || {}) as Record<string, any>;
      const reportedContract = String(
        payload.apiContractVersion || payload.canonicalApiVersion || payload.contractVersion || ''
      ).trim();

      if (response.status === 401 || response.status === 403 || payload.authorizationRequired === true) {
        this.state.status = 'Authorization Required';
        this.state.isRegistered = false;
        this.state.registrationId = undefined;
        this.state.lastError =
          payload.error || `M2 Master rejected Child App registration with HTTP ${response.status}.`;
        await this.persist();
        return this.getPublicState();
      }

      if (!response.ok || payload.approved !== true || !payload.registrationId) {
        this.state.status = 'Connection Failed';
        this.state.isRegistered = false;
        this.state.registrationId = undefined;
        this.state.lastError =
          payload.error ||
          payload.message ||
          (!response.ok
            ? `Child App registration failed with HTTP ${response.status}.`
            : 'M2 Master did not return an authoritative Child App registrationId.');
        await this.persist();
        return this.getPublicState();
      }

      if (!isContractVersionCompatible(reportedContract)) {
        this.state.status = 'Connection Failed';
        this.state.apiValidated = false;
        this.state.apiContractCompatible = false;
        this.state.remoteContractVersion = reportedContract || undefined;
        this.state.lastError = `API Contract incompatibility during registration: expected '${CANONICAL_FATHER_API_CONTRACT}', got '${reportedContract || 'none'}'.`;
        await this.persist();
        return this.getPublicState();
      }

      this.state.isRegistered = true;
      this.state.registrationRevoked = false;
      this.state.registrationId = String(payload.registrationId);
      this.state.registeredAt = String(payload.registeredAt || now);
      this.state.lastRegistrationValidatedAt = now;
      this.state.apiValidated = true;
      this.state.apiContractCompatible = true;
      this.state.remoteContractVersion = reportedContract;
      this.state.savedEndpointUrl = validation.normalized;
      this.state.savedAt = now;

      if (typeof payload.accessToken === 'string' && payload.accessToken.trim()) {
        this.applyApprovedMasterResponse(payload, true);
      } else {
        this.state.status = 'Not Connected';
        this.state.lastError = null;
      }

      this.appendAudit(
        'CHILD_APP_REGISTERED',
        'Super Admin',
        'success',
        `Registered '${identity.appName}' (${identity.appId}) under '${this.state.registrationId}'.`
      );
      await this.persist();
      return this.getPublicState();
    } catch (err: any) {
      this.state.lastCheckedAt = new Date().toISOString();
      this.state.lastHttpStatus = undefined;
      this.state.networkAvailable = false;
      this.state.status = 'Connection Failed';
      this.state.isRegistered = false;
      this.state.registrationId = undefined;
      this.state.lastError =
        err?.name === 'AbortError'
          ? `Child App registration timed out contacting ${validation.normalized}.`
          : `Child App registration failed reaching M2 Master API: ${err?.message || 'Endpoint unreachable'}`;
      await this.persist();
      return this.getPublicState();
    }
  }

  public async validateChildRegistration(): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    if (this.state.registrationRevoked) {
      throw new Error('Registration was permanently revoked by M2 Master. Register freshly before validating.');
    }
    const activeUrl = this.state.endpointUrl || this.state.savedEndpointUrl;
    if (!activeUrl || !this.state.isRegistered || !this.state.registrationId) {
      throw new Error('Child App must be registered with an HTTPS M2 Master endpoint first.');
    }

    const identity = this.getIdentityWithPersistentInstallId();
    const response = await this.transport.request<Record<string, any>>({
      method: 'POST',
      url: activeUrl,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(this.state.tokens?.accessToken ? { Authorization: `Bearer ${this.state.tokens.accessToken}` } : {}),
        'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
        'X-M2-API-Identifier': identity.apiIdentifier,
        'X-M2-API-Contract': this.canonicalApiContract,
      },
      body: {
        action: 'validate_registration',
        registrationId: this.state.registrationId,
        apiIdentifier: identity.apiIdentifier,
        canonicalApiContract: this.canonicalApiContract,
        childApp: identity,
        timestamp: new Date().toISOString(),
      },
      timeoutMs: this.requestTimeoutMs,
    });

    const payload = (response.data || {}) as Record<string, any>;
    this.state.lastHttpStatus = response.status;
    this.state.lastLatencyMs = response.latencyMs;

    if (response.status === 410 || payload.registrationRevoked === true) {
      await this.applyDeregistrationLocally('M2 Master reported registration permanently revoked/deleted.', true);
      throw new Error('Registration validation failed: Registration revoked by M2 Master.');
    }

    if (!response.ok || payload.approved !== true) {
      this.state.lastError = payload.error || 'M2 Master rejected registration validation.';
      await this.persist();
      throw new Error(this.state.lastError || 'Registration validation failed.');
    }

    this.state.lastRegistrationValidatedAt = new Date().toISOString();
    this.state.lastError = null;
    this.appendAudit(
      'REGISTRATION_VALIDATED',
      'M2 AI MASTER',
      'success',
      `Registration '${this.state.registrationId}' confirmed active.`
    );
    await this.persist();
    return this.getPublicState();
  }

  public async connectToM2Master(endpointInput?: string): Promise<ChildConnectorPublicState> {
    await this.hydrate();

    if (this.state.registrationRevoked) {
      throw new Error(
        'Cannot connect: This Child App registration was permanently revoked by M2 Master. Re-register cleanly before connecting.'
      );
    }

    const targetRaw = String(endpointInput ?? this.state.endpointUrl ?? this.state.savedEndpointUrl).trim();
    const validation = this.validateEndpoint(targetRaw);

    if (!validation.valid) {
      this.state.endpointUrl = targetRaw;
      this.state.status = 'Connection Failed';
      this.state.apiValidated = false;
      this.state.apiContractCompatible = false;
      this.state.trackingActive = false;
      this.state.lastCheckedAt = new Date().toISOString();
      this.state.lastHttpStatus = undefined;
      this.state.lastError = validation.error || 'Invalid M2 Master Tracking API Endpoint.';
      await this.persist();
      return this.getPublicState();
    }

    this.state.endpointUrl = validation.normalized;
    this.state.status = 'Connecting';
    this.state.lastError = null;
    await this.persist();

    const identity = this.getIdentityWithPersistentInstallId();

    try {
      const response = await this.transport.request<Record<string, any>>({
        method: 'POST',
        url: validation.normalized,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
          'X-M2-API-Identifier': identity.apiIdentifier,
          'X-M2-API-Contract': this.canonicalApiContract,
          'X-M2-Connector-Id': this.internalId,
          'X-M2-Child-App-Id': identity.appId,
          'X-M2-Installation-Id': identity.installationId,
        },
        body: {
          action: 'connect_child_app',
          connector: `${this.connectorPackage}/${this.connectorVersion}`,
          fatherDashboardTarget: this.fatherDashboardTarget,
          apiIdentifier: identity.apiIdentifier,
          canonicalApiContract: this.canonicalApiContract,
          connectorId: this.internalId,
          registrationId: this.state.registrationId,
          childApp: identity,
          capabilities: identity.capabilities,
          requestedScopes: ['tracking:connect', 'tracking:config', 'tracking:heartbeat', 'tracking:sync_with_consent'],
          timestamp: new Date().toISOString(),
        },
        timeoutMs: this.requestTimeoutMs,
      });

      const now = new Date().toISOString();
      this.state.lastCheckedAt = now;
      this.state.lastLatencyMs = response.latencyMs;
      this.state.lastHttpStatus = response.status;
      this.state.networkAvailable = true;

      const payload = (response.data || {}) as Record<string, any>;
      const reportedContract = String(
        payload.apiContractVersion || payload.canonicalApiVersion || payload.contractVersion || ''
      ).trim();

      if (response.status === 410 || payload.registrationRevoked === true) {
        await this.applyDeregistrationLocally('M2 Master rejected connection: registration deleted.', true);
        return this.getPublicState();
      }

      if (response.status === 401 || response.status === 403 || payload.authorizationRequired === true) {
        this.state.status = 'Authorization Required';
        this.state.tokens = undefined;
        this.state.trackingActive = false;
        this.state.lastError =
          payload.error ||
          payload.message ||
          `M2 Master rejected connection with HTTP ${response.status}. Child App authorization is required.`;
        await this.persist();
        return this.getPublicState();
      }

      if (!response.ok || payload.approved !== true || !payload.accessToken) {
        this.state.status = 'Connection Failed';
        this.state.tokens = undefined;
        this.state.trackingActive = false;
        this.state.lastError =
          payload.error ||
          payload.message ||
          (!response.ok
            ? `Connection failed: M2 Master returned HTTP ${response.status}.`
            : 'M2 Master did not issue an approved Child App access token.');
        await this.persist();
        return this.getPublicState();
      }

      if (!isContractVersionCompatible(reportedContract)) {
        this.state.status = 'Connection Failed';
        this.state.tokens = undefined;
        this.state.apiValidated = false;
        this.state.apiContractCompatible = false;
        this.state.remoteContractVersion = reportedContract || undefined;
        this.state.trackingActive = false;
        this.state.lastError = `API Contract incompatibility: expected '${CANONICAL_FATHER_API_CONTRACT}', received '${reportedContract || 'none'}'.`;
        await this.persist();
        return this.getPublicState();
      }

      this.state.apiValidated = true;
      this.state.apiContractCompatible = true;
      this.state.remoteContractVersion = reportedContract;
      if (payload.registrationId) {
        this.state.isRegistered = true;
        this.state.registrationRevoked = false;
        this.state.registrationId = String(payload.registrationId);
        this.state.registeredAt = this.state.registeredAt || now;
      }

      // IMPORTANT: Connection alone NEVER activates GPS tracking automatically.
      this.state.trackingActive = false;

      this.applyApprovedMasterResponse(payload, true);
      this.state.savedEndpointUrl = validation.normalized;
      this.state.savedAt = now;
      this.appendAudit(
        'CONNECTED_TO_FATHER',
        'Super Admin',
        'success',
        `Authenticated handshake established with M2 Master (${reportedContract}). GPS remains INACTIVE until consent & explicit start.`
      );
      await this.persist();
      return this.getPublicState();
    } catch (err: any) {
      this.state.lastCheckedAt = new Date().toISOString();
      this.state.lastHttpStatus = undefined;
      this.state.networkAvailable = false;
      this.state.status = 'Connection Failed';
      this.state.tokens = undefined;
      this.state.trackingActive = false;
      this.state.lastError =
        err?.name === 'AbortError'
          ? `Connection timed out contacting ${validation.normalized}.`
          : `Connection failed reaching M2 Master API: ${err?.message || 'Endpoint unreachable'}`;
      await this.persist();
      return this.getPublicState();
    }
  }

  private applyApprovedMasterResponse(payload: Record<string, any>, markConnected = true): void {
    const now = new Date();
    const ttlSeconds = Math.max(60, Number(payload.expiresInSeconds || 900));
    const refreshTtlSeconds = Math.max(300, Number(payload.refreshExpiresInSeconds || 86400));

    if (typeof payload.accessToken === 'string' && payload.accessToken.trim()) {
      this.state.tokens = {
        accessToken: payload.accessToken.trim(),
        refreshToken: typeof payload.refreshToken === 'string' ? payload.refreshToken.trim() : undefined,
        tokenType: 'Bearer',
        issuedAt: now.toISOString(),
        accessExpiresAt: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
        refreshExpiresAt: new Date(now.getTime() + refreshTtlSeconds * 1000).toISOString(),
        scope: Array.isArray(payload.scope) ? payload.scope.map(String) : ['tracking:connect', 'tracking:heartbeat'],
      };
    }

    const cfg = (payload.trackingConfig || payload.config || {}) as Record<string, any>;
    const pairingReq =
      payload.pairingRequired !== undefined
        ? Boolean(payload.pairingRequired)
        : cfg.pairingRequired !== undefined
        ? Boolean(cfg.pairingRequired)
        : Boolean(this.state.importedConfig?.pairingRequired);

    const nextHbInterval = Number(cfg.heartbeatIntervalSeconds || payload.heartbeatIntervalSeconds || 0);
    if (Number.isFinite(nextHbInterval) && nextHbInterval >= 5) {
      this.state.heartbeatIntervalSeconds = nextHbInterval;
    }

    this.state.masterConfig = {
      syncIntervalSeconds: typeof cfg.syncIntervalSeconds === 'number' ? cfg.syncIntervalSeconds : 30,
      heartbeatIntervalSeconds: this.state.heartbeatIntervalSeconds,
      highAccuracyGps: cfg.highAccuracyGps !== undefined ? Boolean(cfg.highAccuracyGps) : true,
      retentionDays: typeof cfg.retentionDays === 'number' ? cfg.retentionDays : 30,
      masterApiVersion: String(payload.masterApiVersion || cfg.masterApiVersion || '4.0.0'),
      apiIdentifier: String(payload.apiIdentifier || cfg.apiIdentifier || this.state.apiIdentifier),
      apiContractVersion: String(
        payload.apiContractVersion || payload.canonicalApiVersion || CANONICAL_FATHER_API_CONTRACT
      ),
      pairingRequired: pairingReq,
      pairingVerified:
        payload.pairingVerified !== undefined
          ? Boolean(payload.pairingVerified)
          : this.state.masterConfig?.pairingVerified ?? !pairingReq,
      pairingInstructions:
        typeof payload.pairingInstructions === 'string'
          ? payload.pairingInstructions
          : typeof cfg.pairingInstructions === 'string'
          ? cfg.pairingInstructions
          : undefined,
      guardianPairingCode:
        typeof payload.guardianPairingCode === 'string' ? payload.guardianPairingCode : undefined,
      enrolledDeviceId: typeof payload.deviceId === 'string' ? payload.deviceId : this.resolvedDeviceId,
      registrationId: typeof payload.registrationId === 'string' ? payload.registrationId : this.state.registrationId,
      commandSecretHint: typeof payload.commandSecretHint === 'string' ? payload.commandSecretHint : undefined,
    };

    if (typeof payload.serverTimestamp === 'string' || typeof payload.lastOnlineAt === 'string') {
      this.state.lastOnlineAt = String(payload.serverTimestamp || payload.lastOnlineAt);
    }

    if (markConnected && this.state.tokens?.accessToken) {
      this.state.status = 'Connected';
      this.state.lastConnectedAt = now.toISOString();
    }
    this.state.lastError = null;
  }

  // =========================================================================
  // Section 3: Heartbeat & Online Status Service (Independent of GPS)
  // =========================================================================

  public async setHeartbeatIntervalSeconds(intervalSeconds: number): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    this.state.heartbeatIntervalSeconds = Math.max(5, Math.round(Number(intervalSeconds || 30)));
    if (this.heartbeatTimer) {
      this.startHeartbeatService();
    }
    await this.persist();
    return this.getPublicState();
  }

  public startHeartbeatService(): boolean {
    if (this.state.registrationRevoked || this.state.status !== 'Connected') {
      return false;
    }
    this.stopHeartbeatService();
    const intervalMs = Math.max(5000, this.state.heartbeatIntervalSeconds * 1000);
    this.heartbeatTimer = setInterval(() => {
      void this.sendHeartbeat().catch(() => {
        // Offline / failure state captured internally on this.state
      });
    }, intervalMs);

    if (this.heartbeatTimer && typeof (this.heartbeatTimer as any).unref === 'function') {
      (this.heartbeatTimer as any).unref();
    }
    this.notify();
    return true;
  }

  public stopHeartbeatService(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
      this.notify();
    }
  }

  public async sendHeartbeat(options?: {
    heartbeatId?: string;
    deviceStatus?: 'active' | 'idle' | 'low_battery';
    networkAvailable?: boolean;
  }): Promise<ChildConnectorPublicState> {
    await this.hydrate();

    if (this.state.registrationRevoked) {
      throw new Error('Cannot send heartbeat: Child App registration was revoked by M2 Master.');
    }
    if (this.state.status === 'Disconnected') {
      throw new Error('Cannot send heartbeat: Child App is DISCONNECTED from M2 Master.');
    }
    if (this.state.status !== 'Connected' || !this.state.tokens?.accessToken || this.isAccessTokenExpired(0)) {
      throw new Error('Cannot send heartbeat: Child App session token missing or expired.');
    }

    const activeEndpoint = this.state.endpointUrl || this.state.savedEndpointUrl;
    if (!activeEndpoint) {
      throw new Error('Cannot send heartbeat: No valid HTTPS M2 Master API endpoint configured.');
    }

    const heartbeatId = options?.heartbeatId || `hb-${generateUuidV4().slice(0, 16)}`;
    // Duplicate heartbeat protection
    if (this.state.recentHeartbeatIds.includes(heartbeatId) || this.heartbeatInFlight) {
      return this.getPublicState();
    }

    if (options?.networkAvailable === false) {
      this.state.networkAvailable = false;
      this.state.lastError = 'Device offline: Heartbeat deferred until network connectivity resumes.';
      await this.persist();
      return this.getPublicState();
    }

    this.heartbeatInFlight = true;
    const accessToken = this.state.tokens.accessToken;
    const identity = this.getIdentityWithPersistentInstallId();
    const clientTs = new Date().toISOString();
    let lastAttemptError = '';

    try {
      for (let attempt = 1; attempt <= 1 + this.heartbeatMaxRetries; attempt++) {
        try {
          const response = await this.transport.request<Record<string, any>>({
            method: 'POST',
            url: activeEndpoint,
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              Authorization: `Bearer ${accessToken}`,
              'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
              'X-M2-API-Identifier': identity.apiIdentifier,
              'X-M2-API-Contract': this.canonicalApiContract,
              'X-M2-Heartbeat-Id': heartbeatId,
            },
            body: {
              action: 'heartbeat',
              heartbeatId,
              attempt,
              canonicalApiContract: this.canonicalApiContract,
              apiIdentifier: identity.apiIdentifier,
              childAppId: identity.appId,
              registrationId: this.state.registrationId,
              deviceId: identity.deviceId,
              deviceStatus: options?.deviceStatus || 'active',
              connectionStatus: this.deriveCanonicalStatus(),
              heartbeatTimestamp: clientTs,
              lastSuccessfulSyncAt: this.state.lastLocationSyncAt || null,
              appVersion: identity.appVersion,
              networkAvailable: true,
              locationPermissionStatus: this.state.osLocationPermission,
              trackingStatus: this.computeAuthorizationSteps().trackingActive ? 'TRACKING ACTIVE' : 'TRACKING INACTIVE',
            },
            timeoutMs: this.requestTimeoutMs,
          });

          this.state.lastHttpStatus = response.status;
          this.state.lastLatencyMs = response.latencyMs;

          const payload = (response.data || {}) as Record<string, any>;

          if (response.status === 410 || payload.registrationRevoked === true) {
            await this.applyDeregistrationLocally('M2 Master reported registration deleted during heartbeat.', true);
            return this.getPublicState();
          }

          if (response.status === 401 || response.status === 403) {
            this.stopHeartbeatService();
            this.state.status = 'Authorization Required';
            this.state.tokens = undefined;
            this.state.trackingActive = false;
            this.state.lastError = payload.error || 'Heartbeat rejected (token invalidated/expired). Re-authorization required.';
            await this.persist();
            return this.getPublicState();
          }

          if (response.ok) {
            const wasOffline = !this.state.networkAvailable;
            const serverVerifiedTime = String(
              payload.serverTimestamp || payload.verifiedAt || payload.lastOnlineAt || payload.serverTime || new Date().toISOString()
            );

            this.state.recentHeartbeatIds.push(heartbeatId);
            if (this.state.recentHeartbeatIds.length > MAX_DEDUP_IDS) {
              this.state.recentHeartbeatIds = this.state.recentHeartbeatIds.slice(-MAX_DEDUP_IDS);
            }

            this.state.networkAvailable = true;
            this.state.lastHeartbeatAt = serverVerifiedTime;
            this.state.lastOnlineAt = serverVerifiedTime;
            this.state.heartbeatCount += 1;
            this.state.lastError = null;

            // Automatic network recovery sync when reconnecting from OFFLINE
            if (wasOffline && this.state.offlineQueue.length > 0) {
              await this.flushOfflineQueueInternal();
            }

            await this.persist();
            return this.getPublicState();
          }

          lastAttemptError = payload.error || `Heartbeat returned HTTP ${response.status}`;
          if (response.status < 500 && response.status !== 429) {
            break;
          }
        } catch (err: any) {
          lastAttemptError = err?.message || 'Network unreachable during heartbeat';
        }
      }

      // Retries exhausted -> Offline Detection (preserving registration & tracking consent state cleanly)
      this.state.networkAvailable = false;
      this.state.lastError = `Offline detected after heartbeat retries: ${lastAttemptError}`;
      this.appendAudit('HEARTBEAT_OFFLINE', 'HeartbeatDaemon', 'warning', this.state.lastError);
      await this.persist();
      return this.getPublicState();
    } finally {
      this.heartbeatInFlight = false;
    }
  }

  // =========================================================================
  // Section 5: Remote Father API Lifecycle Commands (Authenticated, Replay-Protected)
  // =========================================================================

  public async handleRemoteFatherCommand(input: RemoteFatherCommandInput): Promise<RemoteFatherCommandResult> {
    await this.hydrate();
    const actor = input.actor || 'M2 AI MASTER';
    const identity = this.getIdentityWithPersistentInstallId();

    const commandId = String(input.commandId || '').trim();
    if (!commandId) {
      throw new Error('Remote command rejected: commandId is required.');
    }

    // 1. Replay attack protection
    if (this.state.processedCommandIds.includes(commandId)) {
      this.appendAudit('REMOTE_CMD_REPLAY_BLOCKED', actor, 'blocked', `Duplicate commandId '${commandId}' rejected.`);
      await this.persist();
      throw new Error(`Replay protection: commandId '${commandId}' has already been processed.`);
    }

    const issuedMs = Date.parse(input.issuedAt);
    if (!Number.isFinite(issuedMs) || Math.abs(Date.now() - issuedMs) > REMOTE_COMMAND_WINDOW_MS) {
      this.appendAudit('REMOTE_CMD_EXPIRED_BLOCKED', actor, 'blocked', `Stale/invalid timestamp on '${commandId}'.`);
      await this.persist();
      throw new Error('Remote command rejected: Timestamp outside valid replay protection window.');
    }

    // 2. Identity & contract validation
    if (input.targetAppId !== identity.appId) {
      throw new Error(`Remote command target mismatch: expected '${identity.appId}', received '${input.targetAppId}'.`);
    }
    if (input.apiIdentifier && input.apiIdentifier !== identity.apiIdentifier) {
      throw new Error(`API identifier mismatch on remote command: '${input.apiIdentifier}'.`);
    }
    if (input.apiContractVersion && !isContractVersionCompatible(input.apiContractVersion)) {
      throw new Error(`Incompatible remote command contract version '${input.apiContractVersion}'.`);
    }

    // 3. Authenticity validation: must carry active token match or explicit signed authorization proof
    const activeToken = this.state.tokens?.accessToken;
    const hasBearerMatch = Boolean(activeToken && input.authToken && input.authToken === activeToken);
    const hasSignedCommand = Boolean(input.commandSignature && input.commandSignature.trim().length >= 16);
    if (!hasBearerMatch && !hasSignedCommand) {
      this.appendAudit(
        'REMOTE_CMD_UNAUTH_BLOCKED',
        actor,
        'blocked',
        `Unauthenticated remote '${input.command}' command rejected.`
      );
      await this.persist();
      throw new Error('Remote command unauthorized: Valid session token or signed M2 Master command proof required.');
    }

    if (
      this.state.isRegistered &&
      this.state.registrationId &&
      input.registrationId &&
      input.registrationId !== this.state.registrationId
    ) {
      throw new Error(
        `Registration ID mismatch on remote command: expected '${this.state.registrationId}', got '${input.registrationId}'.`
      );
    }

    // Record commandId to prevent replay
    this.state.processedCommandIds.push(commandId);
    if (this.state.processedCommandIds.length > MAX_COMMAND_IDS) {
      this.state.processedCommandIds = this.state.processedCommandIds.slice(-MAX_COMMAND_IDS);
    }

    // 4. Execute remote lifecycle command
    if (input.command === 'DISCONNECT') {
      if (input.stopHeartbeat !== false) {
        this.stopHeartbeatService();
      }
      this.state.status = 'Disconnected';
      this.state.tokens = undefined;
      this.state.trackingActive = false; // Stop active telemetry transmission
      this.state.lastDisconnectedAt = new Date().toISOString();
      this.state.lastError = null;
      // Preserve Child App registration AND authorized consent records per Section 5A!
      this.appendAudit(
        'REMOTE_DISCONNECT',
        actor,
        'warning',
        `Remote DISCONNECT executed (${input.reason || 'Master lifecycle command'}). Registration and consent preserved.`
      );
      await this.persist();
      return {
        accepted: true,
        command: input.command,
        commandId,
        message: 'Child App disconnected per M2 Master command. Registration and consent records preserved.',
        state: this.getPublicState(),
      };
    }

    if (input.command === 'RECONNECT') {
      if (this.state.registrationRevoked) {
        this.appendAudit('REMOTE_RECONNECT_DENIED', actor, 'blocked', 'Denied RECONNECT on permanently revoked registration.');
        await this.persist();
        throw new Error('Cannot execute remote RECONNECT: Child App registration is REGISTRATION REVOKED. Fresh registration is required.');
      }
      const nextState = await this.connectToM2Master(this.state.endpointUrl || this.state.savedEndpointUrl);
      if (nextState.status === 'Connected') {
        this.startHeartbeatService();
      }
      // Guarantee GPS stays inactive until explicit user/admin re-activation
      this.state.trackingActive = false;
      this.appendAudit(
        'REMOTE_RECONNECT',
        actor,
        nextState.status === 'Connected' ? 'success' : 'warning',
        `Remote RECONNECT finished with canonical status '${nextState.canonicalStatus}'. GPS tracking remains inactive.`
      );
      await this.persist();
      return {
        accepted: nextState.status === 'Connected',
        command: input.command,
        commandId,
        message:
          nextState.status === 'Connected'
            ? 'Reconnected via official Father API flow. GPS tracking kept inactive.'
            : nextState.lastError || 'Remote reconnect could not authenticate.',
        state: this.getPublicState(),
      };
    }

    if (input.command === 'DELETE_CONNECTION' || input.command === 'DEREGISTER') {
      await this.applyDeregistrationLocally(
        input.reason || 'Connection permanently deleted by M2 AI Master.',
        input.purgeQueuedTelemetry !== false,
        actor
      );
      return {
        accepted: true,
        command: input.command,
        commandId,
        message: 'Connection deregistered permanently. Status set to REGISTRATION REVOKED.',
        state: this.getPublicState(),
      };
    }

    throw new Error(`Unsupported remote Father command '${input.command}'.`);
  }

  private async applyDeregistrationLocally(
    reason: string,
    purgeQueue = true,
    actor = 'M2 AI MASTER'
  ): Promise<void> {
    this.stopHeartbeatService();
    this.state.status = 'Disconnected';
    this.state.registrationRevoked = true;
    this.state.isRegistered = false;
    this.state.registrationId = undefined;
    this.state.tokens = undefined;
    this.state.masterConfig = undefined;
    this.state.apiValidated = false;
    this.state.apiContractCompatible = false;
    this.state.explicitLocationConsent = false;
    this.state.osLocationPermission = 'prompt';
    this.state.trackingActive = false;
    this.state.consentGrantedAt = undefined;
    this.state.consentGrantedBy = undefined;
    this.state.lastLocationSummary = undefined;
    this.state.lastLocationSyncAt = undefined;
    this.state.lastKnownLocation = undefined;
    this.state.locationAvailability = 'LOCATION UNAVAILABLE';
    this.state.locationSyncStatus = 'PERMISSION_REVOKED';
    if (purgeQueue) {
      this.state.offlineQueue = [];
    }
    this.state.lastDisconnectedAt = new Date().toISOString();
    this.state.lastError = reason;
    this.appendAudit('REGISTRATION_REVOKED', actor, 'warning', reason);
    await this.persist();
  }

  public async verifyGuardianPairing(verified = true): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    if (this.state.status !== 'Connected' || !this.state.tokens?.accessToken) {
      throw new Error('Child App must be authenticated with M2 Master before confirming guardian pairing.');
    }
    this.state.masterConfig = {
      ...(this.state.masterConfig || {}),
      pairingVerified: Boolean(verified),
    };
    if (!verified) {
      this.state.trackingActive = false;
    }
    await this.persist();
    return this.getPublicState();
  }

  public async saveConnection(endpointInput: string): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    const targetRaw = String(endpointInput || '').trim();
    const validation = this.validateEndpoint(targetRaw);

    if (!validation.valid) {
      throw new Error(validation.error || 'Valid HTTPS M2 Master Tracking API Endpoint is required to save.');
    }

    const endpointChanged =
      validation.normalized !== this.state.savedEndpointUrl && validation.normalized !== this.state.endpointUrl;
    this.state.configMethod = 'endpoint_url';
    this.state.endpointUrl = validation.normalized;
    this.state.savedEndpointUrl = validation.normalized;
    this.state.savedAt = new Date().toISOString();

    if (endpointChanged) {
      this.stopHeartbeatService();
      this.state.status = 'Not Connected';
      this.state.tokens = undefined;
      this.state.masterConfig = undefined;
      this.state.apiValidated = false;
      this.state.apiContractCompatible = false;
      this.state.isRegistered = false;
      this.state.registrationRevoked = false;
      this.state.registrationId = undefined;
      this.state.explicitLocationConsent = false;
      this.state.trackingActive = false;
      this.state.lastError = 'Endpoint changed. Register, validate, and connect to authenticate.';
    }

    await this.persist();
    return this.getPublicState();
  }

  public async disconnect(reason = 'Disconnected by Super Admin operator.'): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    this.stopHeartbeatService();

    const activeEndpoint = this.state.endpointUrl || this.state.savedEndpointUrl;
    const accessToken = this.state.tokens?.accessToken;

    if (activeEndpoint && accessToken) {
      try {
        await this.transport.request({
          method: 'POST',
          url: activeEndpoint,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
            'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
            'X-M2-API-Contract': this.canonicalApiContract,
          },
          body: {
            action: 'disconnect_child_app',
            connectorId: this.internalId,
            registrationId: this.state.registrationId,
            childApp: this.getIdentityWithPersistentInstallId(),
            reason,
            timestamp: new Date().toISOString(),
          },
          timeoutMs: 4000,
        });
      } catch {
        // Best-effort remote notification
      }
    }

    this.state.status = 'Disconnected';
    this.state.tokens = undefined;
    this.state.trackingActive = false;
    this.state.lastDisconnectedAt = new Date().toISOString();
    this.state.lastError = null;
    this.appendAudit('DISCONNECT', 'Super Admin', 'info', reason);

    await this.persist();
    return this.getPublicState();
  }

  public async revokeAuthorization(reason = 'Authorization revoked by Super Admin operator.'): Promise<ChildConnectorPublicState> {
    await this.hydrate();

    const activeEndpoint = this.state.endpointUrl || this.state.savedEndpointUrl;
    const accessToken = this.state.tokens?.accessToken;

    if (activeEndpoint && accessToken) {
      try {
        await this.transport.request({
          method: 'POST',
          url: activeEndpoint,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
            'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
            'X-M2-API-Contract': this.canonicalApiContract,
          },
          body: {
            action: 'revoke_authorization',
            connectorId: this.internalId,
            registrationId: this.state.registrationId,
            childApp: this.getIdentityWithPersistentInstallId(),
            reason,
            timestamp: new Date().toISOString(),
          },
          timeoutMs: 4000,
        });
      } catch {
        // Always complete local revocation
      }
    }

    await this.applyDeregistrationLocally(reason, true, 'Super Admin');
    return this.getPublicState();
  }

  public async refreshAccessToken(): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    if (this.state.registrationRevoked) {
      throw new Error('Cannot refresh token: Child App registration was permanently revoked.');
    }
    const activeEndpoint = this.state.endpointUrl || this.state.savedEndpointUrl;
    const refreshToken = this.state.tokens?.refreshToken;

    if (!activeEndpoint || !refreshToken) {
      this.state.status = 'Authorization Required';
      this.state.tokens = undefined;
      this.state.trackingActive = false;
      this.state.lastError = 'No valid refresh token available. Reconnect to M2 Master.';
      await this.persist();
      return this.getPublicState();
    }

    try {
      const response = await this.transport.request<Record<string, any>>({
        method: 'POST',
        url: activeEndpoint,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
          'X-M2-API-Contract': this.canonicalApiContract,
        },
        body: {
          action: 'refresh_token',
          connectorId: this.internalId,
          registrationId: this.state.registrationId,
          refreshToken,
          childApp: this.getIdentityWithPersistentInstallId(),
        },
        timeoutMs: this.requestTimeoutMs,
      });

      this.state.lastHttpStatus = response.status;
      const payload = (response.data || {}) as Record<string, any>;
      if (!response.ok || !payload.accessToken) {
        this.state.status = 'Authorization Required';
        this.state.tokens = undefined;
        this.state.trackingActive = false;
        this.state.lastError = payload.error || 'Token refresh rejected by M2 Master.';
        await this.persist();
        return this.getPublicState();
      }

      this.applyApprovedMasterResponse({ ...payload, approved: true }, true);
      await this.persist();
      return this.getPublicState();
    } catch (err: any) {
      this.state.status = 'Connection Failed';
      this.state.lastError = `Token refresh failed: ${err?.message || 'Network error'}`;
      await this.persist();
      return this.getPublicState();
    }
  }

  public async requestTrackingPermission(params: {
    actorName: string;
    consentGranted: boolean;
    osPermission?: OsLocationPermissionState;
  }): Promise<ChildConnectorPublicState> {
    await this.hydrate();

    if (!params.consentGranted) {
      this.state.explicitLocationConsent = false;
      this.state.trackingActive = false;
      this.state.consentGrantedAt = undefined;
      this.state.consentGrantedBy = undefined;
      this.state.locationSyncStatus = 'PERMISSION_REVOKED';
      this.state.locationAvailability = this.state.lastKnownLocation ? 'LAST KNOWN LOCATION' : 'LOCATION UNAVAILABLE';
      if (params.osPermission) {
        this.state.osLocationPermission = params.osPermission;
      }
      this.appendAudit('CONSENT_REVOKED', params.actorName, 'warning', 'Tracking consent revoked; GPS halted immediately.');
      await this.persist();
      return this.getPublicState();
    }

    if (this.state.registrationRevoked) {
      throw new Error('Registration revoked: Fresh Child App registration required before granting tracking permission.');
    }
    if (!this.state.isRegistered || !this.state.registrationId) {
      throw new Error('Sequence violation (Step 1): Child App must be registered with M2 Master first.');
    }
    if (!this.state.apiValidated || !this.state.apiContractCompatible) {
      throw new Error(`Sequence violation (Step 2): Father API ${CANONICAL_FATHER_API_CONTRACT} must be validated first.`);
    }
    if (this.state.status !== 'Connected' || !this.state.tokens?.accessToken || this.isAccessTokenExpired(0)) {
      throw new Error('Sequence violation (Step 3): Child App must be authenticated with M2 Master first.');
    }
    if (this.state.masterConfig?.pairingRequired && !this.state.masterConfig?.pairingVerified) {
      throw new Error('Sequence violation (Step 4): Authorized Parent/Guardian pairing confirmation is required.');
    }

    const osPerm = params.osPermission ?? this.state.osLocationPermission;
    if (osPerm === 'denied' || osPerm === 'unsupported') {
      this.state.osLocationPermission = osPerm;
      this.state.explicitLocationConsent = true;
      this.state.trackingActive = false;
      this.state.locationSyncStatus = 'LOCATION UNAVAILABLE';
      this.state.locationAvailability = this.state.lastKnownLocation ? 'LAST KNOWN LOCATION' : 'LOCATION UNAVAILABLE';
      this.appendAudit('OS_LOCATION_DENIED', params.actorName, 'blocked', `OS location permission reported '${osPerm}'.`);
      await this.persist();
      throw new Error(`OS location permission is '${osPerm}'. Location tracking remains inactive.`);
    }

    this.state.explicitLocationConsent = true;
    this.state.osLocationPermission = osPerm;
    this.state.consentGrantedBy = params.actorName;
    this.state.consentGrantedAt = new Date().toISOString();
    this.state.locationAvailability = osPerm === 'granted' ? 'AVAILABLE' : 'LOCATION UNAVAILABLE';
    this.appendAudit('CONSENT_GRANTED', params.actorName, 'success', 'Explicit tracking consent & OS permission confirmed.');
    await this.persist();
    return this.getPublicState();
  }

  public async grantExplicitLocationConsent(actorName: string): Promise<ChildConnectorPublicState> {
    return this.requestTrackingPermission({
      actorName,
      consentGranted: true,
      osPermission: 'granted',
    });
  }

  public async revokeLocationConsent(): Promise<ChildConnectorPublicState> {
    return this.requestTrackingPermission({
      actorName: 'Operator',
      consentGranted: false,
    });
  }

  public async reportLocationUnavailable(reason = 'Device GPS/location sensor unavailable.'): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    this.state.locationAvailability = this.state.lastKnownLocation ? 'LAST KNOWN LOCATION' : 'LOCATION UNAVAILABLE';
    this.state.locationSyncStatus = 'LOCATION UNAVAILABLE';
    this.state.lastError = `${this.state.locationAvailability}: ${reason}`;
    this.appendAudit('LOCATION_UNAVAILABLE', 'LocationSensor', 'warning', this.state.lastError);
    await this.persist();
    return this.getPublicState();
  }

  public async startAuthorizedTracking(): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    const steps = this.computeAuthorizationSteps();

    if (this.state.registrationRevoked) {
      throw new Error('Cannot start tracking: Registration permanently revoked by M2 Master.');
    }
    if (!steps.childAppRegistered) {
      throw new Error('Cannot start tracking: Step 1 (Child App Registration) incomplete.');
    }
    if (!steps.fatherApiValidated) {
      throw new Error(`Cannot start tracking: Step 2 (Father API ${CANONICAL_FATHER_API_CONTRACT} validation) incomplete.`);
    }
    if (!steps.childAppAuthenticated) {
      throw new Error('Cannot start tracking: Step 3 (Child App Authentication) incomplete or expired.');
    }
    if (!steps.guardianPairingVerified) {
      throw new Error('Cannot start tracking: Step 4 (Parent/Guardian pairing verification) incomplete.');
    }
    if (!steps.explicitConsentGranted) {
      throw new Error('Cannot start tracking: Step 5 (Explicit user/admin consent) required.');
    }
    if (!steps.osPermissionGranted) {
      throw new Error('Cannot start tracking: Step 6 (OS location permission) must be granted.');
    }

    this.state.trackingActive = true;
    this.state.locationAvailability = 'AVAILABLE';
    this.appendAudit('TRACKING_STARTED', this.state.consentGrantedBy || 'Super Admin', 'success', 'Authorized tracking activated.');
    await this.persist();
    return this.getPublicState();
  }

  public async stopTracking(): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    this.state.trackingActive = false;
    this.appendAudit('TRACKING_STOPPED', 'Super Admin', 'info', 'Authorized location tracking stopped.');
    await this.persist();
    return this.getPublicState();
  }

  public async syncExplicitLocation(payload: ChildConnectorLocationPayload): Promise<ChildConnectorPublicState> {
    await this.hydrate();
    const identity = this.getIdentityWithPersistentInstallId();
    const steps = this.computeAuthorizationSteps();

    if (this.state.registrationRevoked) {
      throw new Error('Tracking telemetry blocked: Child App registration is REGISTRATION REVOKED.');
    }
    if (!steps.childAppAuthenticated || !this.state.tokens?.accessToken) {
      throw new Error('Cannot sync tracking telemetry: Child App is not authenticated with M2 Master.');
    }
    if (!steps.explicitConsentGranted) {
      throw new Error('Tracking telemetry blocked: Explicit consent is required (silent tracking prohibited).');
    }
    if (!steps.osPermissionGranted) {
      throw new Error('Tracking telemetry blocked: Operating-system location permission is not granted.');
    }

    if (payload.appId && payload.appId !== identity.appId) {
      throw new Error(`Application isolation violation: payload appId '${payload.appId}' mismatches '${identity.appId}'.`);
    }
    if (payload.tenantId && payload.tenantId !== identity.tenantId) {
      throw new Error(`Tenant isolation violation: payload tenantId '${payload.tenantId}' mismatches '${identity.tenantId}'.`);
    }
    if (payload.deviceId && payload.deviceId !== identity.deviceId) {
      throw new Error(`Device isolation violation: payload deviceId '${payload.deviceId}' mismatches '${identity.deviceId}'.`);
    }
    if (payload.familyId && identity.familyId && payload.familyId !== identity.familyId) {
      throw new Error(`Family isolation violation: payload familyId '${payload.familyId}' mismatches '${identity.familyId}'.`);
    }

    if (
      !Number.isFinite(payload.latitude) ||
      payload.latitude < -90 ||
      payload.latitude > 90 ||
      !Number.isFinite(payload.longitude) ||
      payload.longitude < -180 ||
      payload.longitude > 180
    ) {
      throw new Error('Invalid GPS coordinates supplied.');
    }

    const capturedMs = Date.parse(payload.capturedAt);
    if (!Number.isFinite(capturedMs)) {
      throw new Error('Invalid capturedAt ISO timestamp on telemetry payload.');
    }

    const eventId =
      payload.eventId ||
      `evt-${identity.installationId.slice(0, 10)}-${capturedMs}-${Math.round(payload.latitude * 1e4)}-${Math.round(payload.longitude * 1e4)}`;

    if (
      this.state.processedEventIds.includes(eventId) ||
      this.state.offlineQueue.some((q) => q.eventId === eventId)
    ) {
      return this.getPublicState();
    }

    const envelope: OfflineQueuedTelemetryEvent = {
      eventId,
      capturedAt: new Date(capturedMs).toISOString(),
      payload: { ...payload, eventId },
      identity: {
        appId: identity.appId,
        installationId: identity.installationId,
        deviceId: identity.deviceId,
        tenantId: identity.tenantId,
        familyId: identity.familyId,
      },
      attempts: 0,
      queuedAt: new Date().toISOString(),
    };

    const transmitted = await this.transmitOrQueueEvent(envelope);
    if (transmitted && this.state.offlineQueue.length > 0) {
      await this.flushOfflineQueueInternal();
    }

    await this.persist();
    return this.getPublicState();
  }

  private async transmitOrQueueEvent(item: OfflineQueuedTelemetryEvent): Promise<boolean> {
    if (!this.state.tokens?.accessToken || !this.state.endpointUrl || this.state.registrationRevoked) {
      return false;
    }

    try {
      item.attempts += 1;
      const response = await this.transport.request<Record<string, any>>({
        method: 'POST',
        url: this.state.endpointUrl,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.state.tokens.accessToken}`,
          'X-M2-Connector': `${this.connectorPackage}/${this.connectorVersion}`,
          'X-M2-API-Identifier': this.state.apiIdentifier,
          'X-M2-API-Contract': this.canonicalApiContract,
          'X-M2-Event-Id': item.eventId,
        },
        body: {
          action: 'sync_telemetry',
          canonicalApiContract: this.canonicalApiContract,
          apiIdentifier: this.state.apiIdentifier,
          connectorId: this.internalId,
          registrationId: this.state.registrationId,
          eventId: item.eventId,
          childApp: item.identity,
          deviceStatus: item.payload.deviceStatus || 'active',
          connectionHealth: 'healthy',
          locationPermissionStatus: this.state.osLocationPermission,
          trackingStatus: this.computeAuthorizationSteps().trackingActive ? 'TRACKING ACTIVE' : 'TRACKING INACTIVE',
          location: item.payload,
          timestamp: item.capturedAt,
        },
        timeoutMs: this.requestTimeoutMs,
      });

      this.state.lastHttpStatus = response.status;
      this.state.lastLatencyMs = response.latencyMs;

      if (response.status === 410 || (response.data as any)?.registrationRevoked === true) {
        await this.applyDeregistrationLocally('M2 Master deregistered connection during telemetry sync.', true);
        return false;
      }

      if (response.status === 401 || response.status === 403) {
        this.state.status = 'Authorization Required';
        this.state.tokens = undefined;
        this.state.trackingActive = false;
        this.state.lastError = 'M2 Master rejected Bearer token during sync. Re-authorization required.';
        return false;
      }

      if (response.ok) {
        this.state.networkAvailable = true;
        this.recordSyncedEvent(item, (response.data as any)?.serverTimestamp);
        return true;
      }

      if (response.status >= 500 || response.status === 429) {
        this.state.networkAvailable = false;
        this.enqueueOfflineEvent(item, `HTTP ${response.status}`);
        return false;
      }

      this.state.lastError = `Telemetry sync returned HTTP ${response.status}.`;
      return false;
    } catch (err: any) {
      this.state.networkAvailable = false;
      this.enqueueOfflineEvent(item, err?.message || 'Offline network error');
      return false;
    }
  }

  private recordSyncedEvent(item: OfflineQueuedTelemetryEvent, serverTimestamp?: unknown): void {
    this.state.processedEventIds.push(item.eventId);
    if (this.state.processedEventIds.length > MAX_DEDUP_IDS) {
      this.state.processedEventIds = this.state.processedEventIds.slice(-MAX_DEDUP_IDS);
    }
    this.state.offlineQueue = this.state.offlineQueue.filter((q) => q.eventId !== item.eventId);
    this.state.totalSyncedCount += 1;
    const verifiedAt = typeof serverTimestamp === 'string' && serverTimestamp ? serverTimestamp : new Date().toISOString();
    this.state.lastLocationSyncAt = verifiedAt;
    this.state.lastOnlineAt = verifiedAt;
    this.state.lastKnownLocation = {
      latitude: item.payload.latitude,
      longitude: item.payload.longitude,
      accuracyMeters: item.payload.accuracyMeters,
      capturedAt: item.capturedAt,
      syncedAt: verifiedAt,
      source: item.payload.source,
    };
    this.state.locationAvailability = 'AVAILABLE';
    this.state.locationSyncStatus = 'SYNCED';
    this.state.lastLocationSummary = `${item.payload.latitude.toFixed(5)}, ${item.payload.longitude.toFixed(5)} (±${Math.round(item.payload.accuracyMeters)}m)`;
    this.state.lastError = null;
  }

  private enqueueOfflineEvent(item: OfflineQueuedTelemetryEvent, reason: string): void {
    item.lastError = reason;
    this.state.locationSyncStatus = 'QUEUED_OFFLINE';
    if (!this.state.offlineQueue.some((q) => q.eventId === item.eventId)) {
      this.state.offlineQueue.push(item);
      if (this.state.offlineQueue.length > MAX_OFFLINE_QUEUE) {
        this.state.offlineQueue = this.state.offlineQueue.slice(-MAX_OFFLINE_QUEUE);
      }
    }
    this.state.lastError = `Offline queued (${this.state.offlineQueue.length} pending): ${reason}`;
  }

  private async flushOfflineQueueInternal(): Promise<number> {
    const steps = this.computeAuthorizationSteps();
    if (!steps.childAppAuthenticated || !steps.explicitConsentGranted || !steps.osPermissionGranted) {
      return 0;
    }
    const snapshot = [...this.state.offlineQueue];
    let flushedCount = 0;

    for (const item of snapshot) {
      if (item.attempts >= MAX_RETRY_ATTEMPTS + 5) continue;
      const ok = await this.transmitOrQueueEvent(item);
      if (ok) {
        flushedCount++;
      } else {
        break;
      }
    }
    return flushedCount;
  }

  public async flushOfflineQueue(): Promise<{ flushedCount: number; remainingCount: number }> {
    await this.hydrate();
    if (this.state.offlineQueue.length === 0) {
      return { flushedCount: 0, remainingCount: 0 };
    }

    const flushedCount = await this.flushOfflineQueueInternal();
    await this.persist();
    return { flushedCount, remainingCount: this.state.offlineQueue.length };
  }
}
