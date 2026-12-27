/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Authentication & Token Rotation Adapter
 * Handles scoped per-app/per-device credentials, short-lived access tokens,
 * refresh token rotation, expiration detection, and immediate revocation.
 * Never embeds M2 Master admin secrets.
 */

import { UctmStorageAdapter, UctmTokenPair } from './types';
import { UctmError } from './errors';
import { UctmEventBus } from './events';
import { UctmLogger } from './logger';

const TOKEN_STORAGE_KEY = 'uctm_token_pair_v1';

export class UctmAuthAdapter {
  private tokenPair: UctmTokenPair | null = null;
  private storage: UctmStorageAdapter;
  private logger: UctmLogger;
  private events: UctmEventBus;

  constructor(options: {
    storage: UctmStorageAdapter;
    logger: UctmLogger;
    events: UctmEventBus;
  }) {
    this.storage = options.storage;
    this.logger = options.logger;
    this.events = options.events;
  }

  public async hydrate(): Promise<UctmTokenPair | null> {
    try {
      const raw = await this.storage.getItem(TOKEN_STORAGE_KEY);
      if (raw) {
        this.tokenPair = JSON.parse(raw) as UctmTokenPair;
      }
    } catch {
      this.tokenPair = null;
    }
    return this.getTokenSummary();
  }

  public getTokenPair(): UctmTokenPair | null {
    return this.tokenPair ? { ...this.tokenPair, scope: [...this.tokenPair.scope] } : null;
  }

  public getTokenSummary(): UctmTokenPair | null {
    return this.getTokenPair();
  }

  public async storeTokenPair(pair: UctmTokenPair): Promise<void> {
    this.tokenPair = { ...pair, scope: [...pair.scope] };
    try {
      await this.storage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(this.tokenPair));
    } catch {
      // Ignore storage error
    }
    const eventType = pair.rotationGeneration > 1 ? 'token:refreshed' : 'token:issued';
    this.events.emit(eventType, {
      token: {
        accessExpiresAt: pair.accessExpiresAt,
        rotationGeneration: pair.rotationGeneration,
        deviceId: pair.deviceId,
      },
    });
  }

  public isAccessTokenExpired(skewSeconds = 10): boolean {
    if (!this.tokenPair || this.tokenPair.revoked) return true;
    const expMs = new Date(this.tokenPair.accessExpiresAt).getTime();
    if (Number.isNaN(expMs)) return true;
    return Date.now() + skewSeconds * 1000 >= expMs;
  }

  public isRefreshTokenExpired(): boolean {
    if (!this.tokenPair || this.tokenPair.revoked) return true;
    const expMs = new Date(this.tokenPair.refreshExpiresAt).getTime();
    if (Number.isNaN(expMs)) return true;
    return Date.now() >= expMs;
  }

  public getAccessExpiresInSeconds(): number {
    if (!this.tokenPair || this.tokenPair.revoked) return 0;
    const expMs = new Date(this.tokenPair.accessExpiresAt).getTime();
    if (Number.isNaN(expMs)) return 0;
    return Math.max(0, Math.round((expMs - Date.now()) / 1000));
  }

  public getAuthorizationHeader(): Record<string, string> {
    if (!this.tokenPair) return {};
    if (this.tokenPair.revoked) {
      throw new UctmError('UCTM_TOKEN_REVOKED', 'Device credential token has been revoked.', { statusCode: 401 });
    }
    if (this.isAccessTokenExpired(0)) {
      throw new UctmError('UCTM_TOKEN_EXPIRED', 'Short-lived access token expired; refresh required.', {
        statusCode: 401,
        retryable: true,
      });
    }
    return {
      Authorization: `Bearer ${this.tokenPair.accessToken}`,
    };
  }

  public async clearAndMarkRevoked(reason = 'Credential revoked'): Promise<void> {
    const prevDevice = this.tokenPair?.deviceId || 'unknown-device';
    if (this.tokenPair) {
      this.tokenPair = { ...this.tokenPair, revoked: true };
    }
    try {
      await this.storage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore
    }
    this.tokenPair = null;
    this.logger.warn('auth', `Token cleared and marked revoked for device ${prevDevice}: ${reason}`);
    this.events.emit('credential:revoked', {
      targetType: 'token',
      targetId: prevDevice,
      reason,
    });
  }
}
