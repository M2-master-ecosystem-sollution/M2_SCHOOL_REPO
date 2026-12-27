/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Universal HTTP API Connector
 * Handles HTTPS enforcement, CSRF + Bearer auth headers, automatic token refresh,
 * exponential backoff retries, structured responses, and connection health diagnostics.
 */

import {
  UCTM_VERSION,
  UctmConfig,
  UctmHttpRequestOptions,
  UctmHttpResponse,
  UctmTokenPair,
  UctmTransportAdapter,
} from './types';
import { UctmError, isUctmError } from './errors';
import { validateApiEndpointUrl } from './schema';
import { UctmAuthAdapter } from './auth-adapter';
import { UctmLogger } from './logger';
import { UctmEventBus } from './events';

function readCookieValue(name: string): string {
  if (typeof document === 'undefined') return '';
  const hit = document.cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.split('=')[1] || '') : '';
}

export class FetchTransportAdapter implements UctmTransportAdapter {
  public async request<T = unknown>(options: UctmHttpRequestOptions): Promise<UctmHttpResponse<T>> {
    if (typeof fetch === 'undefined') {
      throw new UctmError('UCTM_NETWORK_ERROR', 'Fetch API unavailable in this runtime.', {
        statusCode: 503,
        retryable: true,
      });
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId =
      controller && options.timeoutMs
        ? setTimeout(() => controller.abort(), options.timeoutMs)
        : undefined;

    const started = Date.now();
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      };

      const csrf = readCookieValue('m2_csrf');
      if (csrf && options.method !== 'GET' && !headers['X-CSRF-Token']) {
        headers['X-CSRF-Token'] = csrf;
      }

      const res = await fetch(options.url, {
        method: options.method,
        credentials: 'include',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller?.signal,
      });

      const latencyMs = Math.max(1, Date.now() - started);
      let data: unknown = null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await res.json().catch(() => null);
      } else {
        const text = await res.text().catch(() => '');
        data = text ? { message: text } : null;
      }

      return {
        ok: res.ok,
        status: res.status,
        data: data as T,
        latencyMs,
      };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new UctmError('UCTM_TIMEOUT_ERROR', `Request timed out after ${options.timeoutMs}ms`, {
          statusCode: 504,
          retryable: true,
          cause: err,
        });
      }
      throw new UctmError(
        'UCTM_NETWORK_ERROR',
        err?.message || 'Unable to reach M2 Master Tracking API.',
        { statusCode: 503, retryable: true, cause: err }
      );
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }
}

export class UctmApiConnector {
  private transport: UctmTransportAdapter;
  private authAdapter: UctmAuthAdapter;
  private logger: UctmLogger;
  private events: UctmEventBus;
  private getConfig: () => UctmConfig;

  constructor(options: {
    transport?: UctmTransportAdapter;
    authAdapter: UctmAuthAdapter;
    logger: UctmLogger;
    events: UctmEventBus;
    getConfig: () => UctmConfig;
  }) {
    this.transport = options.transport || new FetchTransportAdapter();
    this.authAdapter = options.authAdapter;
    this.logger = options.logger;
    this.events = options.events;
    this.getConfig = options.getConfig;
  }

  public resolveTargetUrl(path: string, explicitEndpoint?: string): string {
    const cfg = this.getConfig();
    const baseRaw = explicitEndpoint ?? cfg.apiEndpoint;
    const check = validateApiEndpointUrl(baseRaw, cfg.requireHttps);
    if (!check.valid) {
      throw new UctmError('UCTM_HTTPS_REQUIRED', check.error || 'Endpoint failed HTTPS validation.', {
        statusCode: 400,
      });
    }
    const cleanPath = path.startsWith('/') ? path : `/${path}`;

    // If base is already a sub-path like /api/uctm or https://host/api/uctm, avoid double prefixing
    if (check.normalized.endsWith('/api/uctm')) {
      return `${check.normalized}${cleanPath.replace(/^\/api\/uctm/, '')}`;
    }
    // If operator configured a root Father API endpoint (e.g., https://master.m2.io/api/m2-master/father/monitor), map UCTM subroute cleanly
    if (check.normalized.includes('/api/m2-master/father/monitor')) {
      const originPrefix = check.normalized.replace(/\/api\/m2-master\/father\/monitor.*$/, '');
      return `${originPrefix}${cleanPath.startsWith('/api/') ? cleanPath : `/api/uctm${cleanPath}`}`;
    }

    return `${check.normalized}${cleanPath}`;
  }

  private async ensureCsrfCookieIfBrowser(baseEndpoint?: string): Promise<void> {
    if (typeof document === 'undefined' || readCookieValue('m2_csrf')) return;
    try {
      const csrfUrl = this.resolveTargetUrl('/api/auth/csrf', baseEndpoint);
      if (csrfUrl.startsWith('/')) {
        await this.transport.request({ method: 'GET', url: csrfUrl, timeoutMs: 3000 });
      }
    } catch {
      // Ignore on cross-origin external M2 Master hosts
    }
  }

  public async refreshAccessToken(): Promise<UctmTokenPair> {
    const current = this.authAdapter.getTokenPair();
    if (!current || current.revoked || this.authAdapter.isRefreshTokenExpired()) {
      throw new UctmError('UCTM_TOKEN_REVOKED', 'Refresh token missing, expired, or revoked.', {
        statusCode: 401,
      });
    }

    const url = this.resolveTargetUrl('/api/uctm/tokens/refresh');
    const res = await this.transport.request<{ success: boolean; tokenPair?: UctmTokenPair; error?: string }>({
      method: 'POST',
      url,
      body: {
        refreshToken: current.refreshToken,
        appId: current.appId,
        deviceId: current.deviceId,
      },
      timeoutMs: this.getConfig().requestTimeoutMs,
    });

    if (!res.ok || !res.data?.tokenPair) {
      if (res.status === 401 || res.status === 403) {
        await this.authAdapter.clearAndMarkRevoked(res.data?.error || 'Refresh token rejected by M2 Master');
      }
      throw new UctmError('UCTM_TOKEN_REVOKED', res.data?.error || 'Failed to rotate refresh token.', {
        statusCode: res.status || 401,
      });
    }

    await this.authAdapter.storeTokenPair(res.data.tokenPair);
    this.logger.info('auth', 'Short-lived access token rotated cleanly via refresh token.', {
      generation: res.data.tokenPair.rotationGeneration,
      deviceId: res.data.tokenPair.deviceId,
    });
    return res.data.tokenPair;
  }

  public async request<T = unknown>(options: {
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    path: string;
    body?: unknown;
    useBearerToken?: boolean;
    explicitEndpoint?: string;
    skipRetry?: boolean;
  }): Promise<UctmHttpResponse<T>> {
    const cfg = this.getConfig();
    if (options.method !== 'GET') {
      await this.ensureCsrfCookieIfBrowser(options.explicitEndpoint);
    }

    const url = this.resolveTargetUrl(options.path, options.explicitEndpoint);
    const maxAttempts = options.skipRetry ? 1 : Math.max(1, cfg.maxRetryAttempts + 1);
    let attempt = 0;
    let refreshedOnce = false;

    while (attempt < maxAttempts) {
      attempt++;
      const headers: Record<string, string> = {
        'X-UCTM-Version': UCTM_VERSION,
        'X-UCTM-Child-App': cfg.childAppId,
      };

      if (options.useBearerToken) {
        if (this.authAdapter.getTokenPair() && this.authAdapter.isAccessTokenExpired() && !refreshedOnce) {
          refreshedOnce = true;
          await this.refreshAccessToken();
        }
        Object.assign(headers, this.authAdapter.getAuthorizationHeader());
      }

      try {
        const res = await this.transport.request<T & { error?: string }>({
          method: options.method,
          url,
          headers,
          body: options.body,
          timeoutMs: cfg.requestTimeoutMs,
        });

        if (res.status === 401 && options.useBearerToken && !refreshedOnce && this.authAdapter.getTokenPair()) {
          refreshedOnce = true;
          await this.refreshAccessToken();
          continue;
        }

        if (!res.ok) {
          const retryable = res.status >= 500 || res.status === 429;
          const errMsg = (res.data as any)?.error || `Tracking API responded with status ${res.status}`;
          if (retryable && attempt < maxAttempts) {
            await this.delayBackoff(attempt, cfg.retryBaseDelayMs);
            continue;
          }
          const code =
            res.status === 401
              ? 'UCTM_AUTH_FAILED'
              : res.status === 403
              ? 'UCTM_OWNERSHIP_VIOLATION'
              : 'UCTM_NETWORK_ERROR';
          throw new UctmError(code, errMsg, { statusCode: res.status, retryable });
        }

        return res;
      } catch (err) {
        const uctmErr = isUctmError(err)
          ? err
          : new UctmError('UCTM_NETWORK_ERROR', err instanceof Error ? err.message : String(err), {
              statusCode: 503,
              retryable: true,
            });

        if (uctmErr.retryable && attempt < maxAttempts) {
          this.logger.warn('connection', `Retrying request to ${options.path} (attempt ${attempt}/${maxAttempts - 1})`, {
            code: uctmErr.code,
          });
          await this.delayBackoff(attempt, cfg.retryBaseDelayMs);
          continue;
        }
        throw uctmErr;
      }
    }

    throw new UctmError('UCTM_NETWORK_ERROR', 'Exceeded maximum retry attempts contacting Tracking API.', {
      statusCode: 503,
      retryable: true,
    });
  }

  public async testConnection(
    explicitEndpoint?: string,
    options?: { skipRetry?: boolean }
  ): Promise<{
    connected: boolean;
    endpoint: string;
    latencyMs: number;
    apiVersion?: string;
    details: string;
  }> {
    const endpoint = explicitEndpoint || this.getConfig().apiEndpoint;
    const check = validateApiEndpointUrl(endpoint, this.getConfig().requireHttps);
    if (!check.valid) {
      throw new UctmError('UCTM_HTTPS_REQUIRED', check.error || 'Endpoint invalid.', { statusCode: 400 });
    }

    const res = await this.request<{
      ok?: boolean;
      service?: string;
      version?: string;
      status?: string;
    }>({
      method: 'GET',
      path: '/api/uctm/health',
      explicitEndpoint: check.normalized,
      skipRetry: options?.skipRetry ?? false,
    });

    this.logger.info('connection', `Verified Tracking API connectivity in ${res.latencyMs}ms.`, {
      endpoint: check.normalized,
      version: res.data?.version || UCTM_VERSION,
    });
    this.events.emit('connected', {
      endpoint: check.normalized,
      latencyMs: res.latencyMs,
      timestamp: new Date().toISOString(),
    });

    return {
      connected: true,
      endpoint: check.normalized,
      latencyMs: res.latencyMs,
      apiVersion: res.data?.version || UCTM_VERSION,
      details: res.data?.service
        ? `Connected to ${res.data.service} (v${res.data.version || UCTM_VERSION}) in ${res.latencyMs}ms.`
        : `Connected cleanly in ${res.latencyMs}ms.`,
    };
  }

  private async delayBackoff(attempt: number, baseMs: number): Promise<void> {
    const jitter = Math.floor(Math.random() * 60);
    const delay = Math.min(8000, baseMs * Math.pow(2, attempt - 1) + jitter);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
