/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Configuration Manager
 * Manages persisted settings, approved default endpoint resolution,
 * retention policies, and version snapshot rollback.
 */

import {
  UctmConfig,
  UctmEndpointProvider,
  UctmStorageAdapter,
} from './types';
import {
  createDefaultUctmConfig,
  migrateUctmConfig,
  validateApiEndpointUrl,
  validateUctmConfig,
} from './schema';
import { UctmError } from './errors';
import { UctmEventBus } from './events';
import { UctmLogger } from './logger';

const CONFIG_STORAGE_KEY = 'uctm_config_v1';
const CONFIG_SNAPSHOT_KEY = 'uctm_config_rollback_v1';

export class UctmConfigManager {
  private config: UctmConfig;
  private storage: UctmStorageAdapter;
  private endpointProvider?: UctmEndpointProvider;
  private logger: UctmLogger;
  private events: UctmEventBus;
  private initialized = false;

  constructor(options: {
    storage: UctmStorageAdapter;
    endpointProvider?: UctmEndpointProvider;
    logger: UctmLogger;
    events: UctmEventBus;
    initialConfig?: Partial<UctmConfig>;
  }) {
    this.storage = options.storage;
    this.endpointProvider = options.endpointProvider;
    this.logger = options.logger;
    this.events = options.events;

    const approvedDefault = this.resolveApprovedDefaultEndpoint();
    this.config = createDefaultUctmConfig({
      ...options.initialConfig,
      apiEndpoint: options.initialConfig?.apiEndpoint ?? approvedDefault,
    });
  }

  public resolveApprovedDefaultEndpoint(): string {
    const fromProvider = this.endpointProvider?.getDefaultApiEndpoint()?.trim();
    if (fromProvider) {
      const check = validateApiEndpointUrl(fromProvider, true);
      if (check.valid) return check.normalized;
    }
    return '/api/uctm';
  }

  public async hydrate(): Promise<UctmConfig> {
    if (this.initialized) return this.getConfig();
    try {
      const raw = await this.storage.getItem(CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        this.config = migrateUctmConfig(parsed);
        const defaultEp = this.resolveApprovedDefaultEndpoint();
        if ((!this.config.apiEndpoint || this.config.apiEndpoint === '/api/uctm') && defaultEp && defaultEp !== '/api/uctm') {
          this.config.apiEndpoint = defaultEp;
        }
      }
      this.initialized = true;
    } catch (err) {
      this.logger.warn('config', 'Unable to parse persisted configuration; using defaults.', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
    return this.getConfig();
  }

  public getConfig(): UctmConfig {
    return {
      ...this.config,
      retention: { ...this.config.retention },
    };
  }

  public async saveConfig(patch: Partial<UctmConfig>): Promise<UctmConfig> {
    const candidate: UctmConfig = {
      ...this.config,
      ...patch,
      retention: {
        ...this.config.retention,
        ...(patch.retention || {}),
      },
      updatedAt: new Date().toISOString(),
    };

    const urlCheck = validateApiEndpointUrl(candidate.apiEndpoint, candidate.requireHttps);
    if (!urlCheck.valid) {
      throw new UctmError('UCTM_HTTPS_REQUIRED', urlCheck.error || 'Invalid API endpoint.', {
        statusCode: 400,
        details: { apiEndpoint: candidate.apiEndpoint },
      });
    }
    candidate.apiEndpoint = urlCheck.normalized;

    const validation = validateUctmConfig(candidate);
    if (!validation.valid) {
      throw new UctmError('UCTM_VALIDATION_ERROR', validation.errors.join(' '), {
        statusCode: 400,
        details: { errors: validation.errors },
      });
    }

    // Store rollback snapshot prior to overwriting
    try {
      await this.storage.setItem(CONFIG_SNAPSHOT_KEY, JSON.stringify(this.config));
      await this.storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(candidate));
    } catch (err) {
      this.logger.warn('config', 'Storage persistence warning while saving configuration.', {
        error: err instanceof Error ? err.message : String(err),
      });
    }

    this.config = candidate;
    this.initialized = true;
    this.logger.info('config', 'Configuration validated and saved cleanly.', {
      endpoint: candidate.apiEndpoint,
      syncIntervalSeconds: candidate.syncIntervalSeconds,
      retentionDays: candidate.retention.locationHistoryDays,
    });
    this.events.emit('config:saved', { config: this.getConfig() });
    return this.getConfig();
  }

  public async rollbackLastConfig(): Promise<UctmConfig | null> {
    const raw = await this.storage.getItem(CONFIG_SNAPSHOT_KEY);
    if (!raw) return null;
    const restored = migrateUctmConfig(JSON.parse(raw) as Record<string, unknown>);
    this.config = restored;
    await this.storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(restored));
    this.logger.warn('config', 'Rolled back UCTM configuration to previous saved snapshot.');
    this.events.emit('config:saved', { config: this.getConfig() });
    return this.getConfig();
  }
}
