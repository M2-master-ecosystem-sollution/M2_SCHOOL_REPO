/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Configuration Schema, Validation & Version Management
 */

import {
  UCTM_DISPLAY_NAME,
  UCTM_INTERNAL_ID,
  UCTM_MODULE_CODE,
  UCTM_VERSION,
  UctmConfig,
} from './types';

export const UCTM_CONFIG_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'M2 Universal Child Tracking Module Configuration Schema',
  version: '1.0.0',
  type: 'object',
  required: [
    'schemaVersion',
    'moduleId',
    'internalId',
    'displayName',
    'version',
    'apiEndpoint',
    'childAppName',
    'childAppCategory',
    'syncIntervalSeconds',
    'retention',
  ],
  properties: {
    schemaVersion: { type: 'string', const: '1.0.0' },
    moduleId: { type: 'string', minLength: 3 },
    internalId: { type: 'string', const: UCTM_INTERNAL_ID },
    displayName: { type: 'string', minLength: 2, maxLength: 60 },
    version: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+$' },
    apiEndpoint: { type: 'string', minLength: 1 },
    requireHttps: { type: 'boolean', default: true },
    childAppId: { type: 'string', minLength: 3 },
    childAppName: { type: 'string', minLength: 2, maxLength: 80 },
    childAppCategory: {
      type: 'string',
      enum: ['education', 'finance', 'hospitality', 'transport', 'healthcare', 'commerce', 'enterprise', 'custom'],
    },
    tenantId: { type: 'string', minLength: 1 },
    syncIntervalSeconds: { type: 'integer', minimum: 5, maximum: 86400 },
    enableHighAccuracyGps: { type: 'boolean', default: true },
    allowBackgroundLocation: { type: 'boolean', default: false },
    maxRetryAttempts: { type: 'integer', minimum: 0, maximum: 10 },
    retryBaseDelayMs: { type: 'integer', minimum: 100, maximum: 30000 },
    requestTimeoutMs: { type: 'integer', minimum: 1000, maximum: 60000 },
    accessTokenTtlSeconds: { type: 'integer', minimum: 60, maximum: 3600 },
    refreshTokenTtlSeconds: { type: 'integer', minimum: 300, maximum: 2592000 },
    retention: {
      type: 'object',
      required: ['locationHistoryDays', 'auditLogDays', 'offlineQueueMaxItems', 'dataMinimizationEnabled'],
      properties: {
        locationHistoryDays: { type: 'integer', minimum: 1, maximum: 365 },
        auditLogDays: { type: 'integer', minimum: 7, maximum: 730 },
        offlineQueueMaxItems: { type: 'integer', minimum: 10, maximum: 5000 },
        dataMinimizationEnabled: { type: 'boolean' },
        stripPassiveDeviceMetadata: { type: 'boolean' },
      },
    },
  },
} as const;

export const UCTM_COMPATIBILITY_MATRIX = {
  packageVersion: UCTM_VERSION,
  internalId: UCTM_INTERNAL_ID,
  displayName: UCTM_DISPLAY_NAME,
  moduleCode: UCTM_MODULE_CODE,
  minMasterApiVersion: '1.0.0',
  maxMasterApiVersion: '2.99.99',
  supportedSchemaVersions: ['0.9.0', '1.0.0'],
  supportedPlatforms: ['web', 'android', 'ios'],
  requiredCapabilities: ['csrf_headers', 'bearer_tokens', 'sha256_integrity'],
} as const;

export function isValidSemver(ver: string): boolean {
  return /^\d+\.\d+\.\d+$/.test(String(ver || '').trim());
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

export function validateApiEndpointUrl(
  rawUrl: string,
  requireHttps = true
): { valid: boolean; normalized: string; httpsCompliant: boolean; error?: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, normalized: '', httpsCompliant: false, error: 'Tracking API Endpoint is required.' };
  }

  // Relative same-origin endpoints (e.g. /api/uctm or /api/m2-master/father/monitor)
  if (trimmed.startsWith('/')) {
    return { valid: true, normalized: trimmed.replace(/\/+$/, ''), httpsCompliant: true };
  }

  try {
    const parsed = new URL(trimmed);
    const isLocalhost =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
    const isHttps = parsed.protocol === 'https:';
    const isHttp = parsed.protocol === 'http:';

    if (!isHttps && !isHttp) {
      return {
        valid: false,
        normalized: '',
        httpsCompliant: false,
        error: 'API Endpoint must use https:// (or localhost http:// / relative /api/... in local dev).',
      };
    }

    if (requireHttps && !isHttps && !isLocalhost) {
      return {
        valid: false,
        normalized: '',
        httpsCompliant: false,
        error: 'Security policy requires HTTPS (https://) for external M2 Master Tracking endpoints.',
      };
    }

    return {
      valid: true,
      normalized: trimmed.replace(/\/+$/, ''),
      httpsCompliant: isHttps || isLocalhost,
    };
  } catch {
    return {
      valid: false,
      normalized: '',
      httpsCompliant: false,
      error: 'Enter a valid URL (e.g. https://master.m2.example/api/uctm or /api/uctm).',
    };
  }
}

export function createDefaultUctmConfig(overrides?: Partial<UctmConfig>): UctmConfig {
  const nowIso = new Date().toISOString();
  return {
    schemaVersion: '1.0.0',
    moduleId: overrides?.moduleId || UCTM_MODULE_CODE,
    internalId: UCTM_INTERNAL_ID,
    displayName: overrides?.displayName || UCTM_DISPLAY_NAME,
    version: UCTM_VERSION,
    apiEndpoint: overrides?.apiEndpoint ?? '/api/uctm',
    requireHttps: overrides?.requireHttps ?? true,
    childAppId: overrides?.childAppId || 'm2-child-app-default',
    childAppName: overrides?.childAppName || 'M2 Child Application',
    childAppCategory: overrides?.childAppCategory || 'enterprise',
    tenantId: overrides?.tenantId || 'default-tenant',
    syncIntervalSeconds: overrides?.syncIntervalSeconds ?? 30,
    enableHighAccuracyGps: overrides?.enableHighAccuracyGps ?? true,
    allowBackgroundLocation: overrides?.allowBackgroundLocation ?? false,
    maxRetryAttempts: overrides?.maxRetryAttempts ?? 3,
    retryBaseDelayMs: overrides?.retryBaseDelayMs ?? 350,
    requestTimeoutMs: overrides?.requestTimeoutMs ?? 8000,
    accessTokenTtlSeconds: overrides?.accessTokenTtlSeconds ?? 900,
    refreshTokenTtlSeconds: overrides?.refreshTokenTtlSeconds ?? 86400 * 7,
    retention: {
      locationHistoryDays: overrides?.retention?.locationHistoryDays ?? 30,
      auditLogDays: overrides?.retention?.auditLogDays ?? 90,
      offlineQueueMaxItems: overrides?.retention?.offlineQueueMaxItems ?? 250,
      dataMinimizationEnabled: overrides?.retention?.dataMinimizationEnabled ?? true,
      stripPassiveDeviceMetadata: overrides?.retention?.stripPassiveDeviceMetadata ?? true,
    },
    updatedAt: overrides?.updatedAt || nowIso,
  };
}

export function validateUctmConfig(config: Partial<UctmConfig>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!config.internalId || config.internalId !== UCTM_INTERNAL_ID) {
    errors.push(`Internal technical ID must be '${UCTM_INTERNAL_ID}'.`);
  }
  if (!config.displayName || String(config.displayName).trim().length < 2) {
    errors.push('Display name must be at least 2 characters.');
  }
  if (!config.version || !isValidSemver(config.version)) {
    errors.push('Module version must follow semantic versioning (x.y.z).');
  }
  const urlCheck = validateApiEndpointUrl(config.apiEndpoint || '', config.requireHttps !== false);
  if (!urlCheck.valid) {
    errors.push(urlCheck.error || 'Invalid API endpoint.');
  }
  if (!config.childAppName || String(config.childAppName).trim().length < 2) {
    errors.push('Child application name is required.');
  }
  if (typeof config.syncIntervalSeconds !== 'number' || config.syncIntervalSeconds < 5 || config.syncIntervalSeconds > 86400) {
    errors.push('Sync interval must be between 5 and 86400 seconds.');
  }
  if (typeof config.accessTokenTtlSeconds !== 'number' || config.accessTokenTtlSeconds < 60 || config.accessTokenTtlSeconds > 3600) {
    errors.push('Short-lived access token TTL must be between 60 and 3600 seconds.');
  }
  if (!config.retention || config.retention.locationHistoryDays < 1 || config.retention.locationHistoryDays > 365) {
    errors.push('Location retention days must be between 1 and 365.');
  }
  if (!config.retention || config.retention.offlineQueueMaxItems < 10 || config.retention.offlineQueueMaxItems > 5000) {
    errors.push('Offline queue capacity must be between 10 and 5000 items.');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Upgrade / migration hook supporting backward-compatible schema transitions & rollback.
 */
export function migrateUctmConfig(raw: Record<string, unknown>, targetSchemaVersion = '1.0.0'): UctmConfig {
  const incomingVersion = String(raw.schemaVersion || '0.9.0');
  const base = createDefaultUctmConfig();
  const merged: UctmConfig = {
    ...base,
    ...(raw as Partial<UctmConfig>),
    schemaVersion: targetSchemaVersion,
    internalId: UCTM_INTERNAL_ID,
    retention: {
      ...base.retention,
      ...((raw.retention as Partial<UctmConfig['retention']>) || {}),
    },
    updatedAt: new Date().toISOString(),
  };

  if (incomingVersion === '0.9.0' && typeof raw.trackingApiUrl === 'string' && !raw.apiEndpoint) {
    merged.apiEndpoint = raw.trackingApiUrl;
  }

  return merged;
}
