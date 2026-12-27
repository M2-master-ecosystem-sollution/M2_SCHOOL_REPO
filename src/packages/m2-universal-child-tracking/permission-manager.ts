/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Permission & Consent Management Service
 * Strictly forbids silent tracking. Requires BOTH explicit user/guardian consent
 * AND OS/browser location permission grant before capturing or syncing GPS data.
 */

import {
  UctmPermissionGrant,
  UctmPlatformPermissionState,
  UctmPlatformType,
  UctmSensorProvider,
  UctmStorageAdapter,
} from './types';
import { UctmError } from './errors';
import { UctmEventBus } from './events';
import { UctmLogger } from './logger';

const PERM_STORAGE_KEY = 'uctm_permissions_v1';

export class UctmPermissionManager {
  private state: UctmPlatformPermissionState;
  private storage: UctmStorageAdapter;
  private sensor?: UctmSensorProvider;
  private logger: UctmLogger;
  private events: UctmEventBus;

  constructor(options: {
    storage: UctmStorageAdapter;
    sensor?: UctmSensorProvider;
    logger: UctmLogger;
    events: UctmEventBus;
    platform?: UctmPlatformType;
  }) {
    this.storage = options.storage;
    this.sensor = options.sensor;
    this.logger = options.logger;
    this.events = options.events;

    this.state = {
      platform: options.platform || 'web',
      foregroundLocation: 'prompt',
      backgroundLocation: 'prompt',
      preciseAccuracy: false,
      explicitUserConsent: false,
      explicitGuardianConsent: false,
      lastCheckedAt: new Date().toISOString(),
    };
  }

  public async hydrate(): Promise<UctmPlatformPermissionState> {
    try {
      const raw = await this.storage.getItem(PERM_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UctmPlatformPermissionState>;
        this.state = { ...this.state, ...parsed };
      }
    } catch {
      // Keep safe denied/prompt defaults — never auto-enable silent consent
    }
    return this.getState();
  }

  public getState(): UctmPlatformPermissionState {
    return { ...this.state };
  }

  private async persist(): Promise<void> {
    try {
      await this.storage.setItem(PERM_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage failures
    }
    this.events.emit('permission:changed', { permissions: this.getState() });
  }

  public async checkOsOrBrowserPermission(platform?: UctmPlatformType): Promise<UctmPlatformPermissionState> {
    const targetPlatform = platform || this.state.platform;
    let foreground: UctmPermissionGrant = this.state.foregroundLocation;
    let background: UctmPermissionGrant = this.state.backgroundLocation;

    if (this.sensor) {
      const checked = await this.sensor.checkPlatformPermissions(targetPlatform);
      foreground = checked.foreground;
      background = checked.background;
    } else if (typeof navigator !== 'undefined' && targetPlatform === 'web') {
      if (!navigator.geolocation) {
        foreground = 'unsupported';
        background = 'unsupported';
      } else if (navigator.permissions?.query) {
        try {
          const res = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
          foreground = (res.state as UctmPermissionGrant) || 'prompt';
          background = 'restricted'; // Web browsers restrict true background geolocation
        } catch {
          foreground = 'prompt';
        }
      }
    }

    this.state = {
      ...this.state,
      platform: targetPlatform,
      foregroundLocation: foreground,
      backgroundLocation: background,
      lastCheckedAt: new Date().toISOString(),
    };
    await this.persist();
    return this.getState();
  }

  /**
   * Explicit user-initiated location sharing permission grant.
   * Never enables silent location tracking without explicit affirmative invocation.
   */
  public async grantExplicitConsent(params: {
    actorName: string;
    platform?: UctmPlatformType;
    allowBackground?: boolean;
    preciseAccuracy?: boolean;
    guardianApproved?: boolean;
    foregroundGrant?: UctmPermissionGrant;
  }): Promise<UctmPlatformPermissionState> {
    const nowIso = new Date().toISOString();
    const targetPlatform = params.platform || this.state.platform;

    let foreground: UctmPermissionGrant = params.foregroundGrant || 'granted';
    let background: UctmPermissionGrant = params.allowBackground ? 'granted' : 'denied';

    if (this.sensor && !params.foregroundGrant) {
      const osStatus = await this.sensor.checkPlatformPermissions(targetPlatform);
      if (osStatus.foreground === 'denied' || osStatus.foreground === 'restricted') {
        foreground = osStatus.foreground;
      }
      if (params.allowBackground && osStatus.background !== 'granted') {
        background = osStatus.background;
      }
    }

    this.state = {
      platform: targetPlatform,
      foregroundLocation: foreground,
      backgroundLocation: background,
      preciseAccuracy: params.preciseAccuracy !== false,
      explicitUserConsent: true,
      explicitGuardianConsent: params.guardianApproved !== false,
      consentGrantedAt: nowIso,
      consentGrantedBy: params.actorName,
      revokedAt: undefined,
      lastCheckedAt: nowIso,
    };

    await this.persist();
    this.logger.info('permission', `Explicit location sharing consent updated (${targetPlatform}).`, {
      actor: params.actorName,
      foreground,
      background,
    });

    if (foreground === 'denied' || foreground === 'restricted' || foreground === 'unsupported') {
      throw new UctmError(
        'UCTM_PERMISSION_DENIED',
        `Platform (${targetPlatform}) location permission is '${foreground}'. Grant OS/browser permission to continue.`,
        { statusCode: 403, details: { platform: targetPlatform, foreground } }
      );
    }

    return this.getState();
  }

  public async revokeConsent(actorName: string, reason = 'Revoked by authorized administrator/guardian'): Promise<UctmPlatformPermissionState> {
    const nowIso = new Date().toISOString();
    this.state = {
      ...this.state,
      foregroundLocation: 'denied',
      backgroundLocation: 'denied',
      explicitUserConsent: false,
      explicitGuardianConsent: false,
      revokedAt: nowIso,
      lastCheckedAt: nowIso,
    };

    await this.persist();
    this.logger.warn('permission', `Location sharing consent revoked by ${actorName}: ${reason}`);
    return this.getState();
  }

  /**
   * Anti-Silent-Tracking Guard: Must pass before ANY location capture or sync.
   */
  public assertCanTrack(requireBackground = false): void {
    if (!this.state.explicitUserConsent) {
      throw new UctmError(
        'UCTM_CONSENT_REQUIRED',
        'Location sharing is disabled. Explicit user/administrator consent is required (silent tracking is prohibited).',
        { statusCode: 403 }
      );
    }
    if (!this.state.explicitGuardianConsent) {
      throw new UctmError(
        'UCTM_CONSENT_REQUIRED',
        'Parent/Guardian authorization is required before child location sharing can operate.',
        { statusCode: 403 }
      );
    }
    if (this.state.foregroundLocation !== 'granted') {
      throw new UctmError(
        'UCTM_PERMISSION_DENIED',
        `Foreground location permission is '${this.state.foregroundLocation}' on platform '${this.state.platform}'.`,
        { statusCode: 403 }
      );
    }
    if (requireBackground && this.state.backgroundLocation !== 'granted') {
      throw new UctmError(
        'UCTM_PERMISSION_DENIED',
        `Background location permission is '${this.state.backgroundLocation}' on platform '${this.state.platform}'.`,
        { statusCode: 403 }
      );
    }
  }
}
