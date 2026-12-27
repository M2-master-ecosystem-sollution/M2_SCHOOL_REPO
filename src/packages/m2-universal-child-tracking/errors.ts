/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Structured Error Handling Service
 */

export type UctmErrorCode =
  | 'UCTM_VALIDATION_ERROR'
  | 'UCTM_HTTPS_REQUIRED'
  | 'UCTM_NETWORK_ERROR'
  | 'UCTM_TIMEOUT_ERROR'
  | 'UCTM_OFFLINE_QUEUED'
  | 'UCTM_AUTH_FAILED'
  | 'UCTM_TOKEN_EXPIRED'
  | 'UCTM_TOKEN_REVOKED'
  | 'UCTM_PERMISSION_DENIED'
  | 'UCTM_CONSENT_REQUIRED'
  | 'UCTM_OWNERSHIP_VIOLATION'
  | 'UCTM_PAIRING_INVALID'
  | 'UCTM_SCHEMA_MIGRATION_FAILED'
  | 'UCTM_INTEGRITY_FAILED';

export class UctmError extends Error {
  public readonly code: UctmErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly details?: Record<string, unknown>;
  public readonly timestamp: string;

  constructor(
    code: UctmErrorCode,
    message: string,
    options?: {
      statusCode?: number;
      retryable?: boolean;
      details?: Record<string, unknown>;
      cause?: unknown;
    }
  ) {
    super(message);
    this.name = 'UctmError';
    this.code = code;
    this.statusCode = options?.statusCode ?? 400;
    this.retryable = options?.retryable ?? false;
    this.details = options?.details;
    this.timestamp = new Date().toISOString();
    if (options?.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }

  public toSafeJSON(): {
    code: UctmErrorCode;
    message: string;
    statusCode: number;
    retryable: boolean;
    timestamp: string;
    details?: Record<string, unknown>;
  } {
    return {
      code: this.code,
      message: this.message,
      statusCode: this.statusCode,
      retryable: this.retryable,
      timestamp: this.timestamp,
      details: this.details,
    };
  }
}

export function isUctmError(err: unknown): err is UctmError {
  return err instanceof UctmError || (typeof err === 'object' && err !== null && (err as UctmError).name === 'UctmError');
}

export function normalizeUctmError(err: unknown, fallbackCode: UctmErrorCode = 'UCTM_NETWORK_ERROR'): UctmError {
  if (err instanceof UctmError) return err;
  if (err instanceof Error) {
    return new UctmError(fallbackCode, err.message, { retryable: fallbackCode === 'UCTM_NETWORK_ERROR', cause: err });
  }
  return new UctmError(fallbackCode, String(err || 'Unknown tracking error'), { retryable: false });
}
