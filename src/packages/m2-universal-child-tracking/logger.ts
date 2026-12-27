/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Logging & Diagnostics Service
 * Enforces strict secret/token redaction before recording logs.
 */

import { UctmLogEntry } from './types';

const SENSITIVE_LOG_KEYS = new Set([
  'accesstoken',
  'refreshtoken',
  'token',
  'secret',
  'appclientkey',
  'devicecredential',
  'password',
  'authorization',
  'pairingtoken',
]);

export function redactSensitiveFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_LOG_KEYS.has(k.toLowerCase())) {
        out[k] = typeof v === 'string' && v.length > 6 ? `${v.slice(0, 4)}***[REDACTED]` : '[REDACTED]';
      } else {
        out[k] = redactSensitiveFields(v);
      }
    }
    return out;
  }
  return value;
}

export class UctmLogger {
  private entries: UctmLogEntry[] = [];
  private maxEntries: number;
  private listeners: Set<(entries: UctmLogEntry[]) => void> = new Set();

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  public log(
    level: UctmLogEntry['level'],
    category: UctmLogEntry['category'],
    message: string,
    metadata?: Record<string, unknown>
  ): UctmLogEntry {
    const entry: UctmLogEntry = {
      id: `uctm-log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      level,
      category,
      message,
      metadata: metadata ? (redactSensitiveFields(metadata) as Record<string, unknown>) : undefined,
    };

    this.entries.unshift(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.length = this.maxEntries;
    }

    for (const listener of this.listeners) {
      try {
        listener(this.getEntries());
      } catch {
        // Ignore subscriber failure
      }
    }

    return entry;
  }

  public info(category: UctmLogEntry['category'], message: string, metadata?: Record<string, unknown>): UctmLogEntry {
    return this.log('info', category, message, metadata);
  }

  public warn(category: UctmLogEntry['category'], message: string, metadata?: Record<string, unknown>): UctmLogEntry {
    return this.log('warn', category, message, metadata);
  }

  public error(category: UctmLogEntry['category'], message: string, metadata?: Record<string, unknown>): UctmLogEntry {
    return this.log('error', category, message, metadata);
  }

  public debug(category: UctmLogEntry['category'], message: string, metadata?: Record<string, unknown>): UctmLogEntry {
    return this.log('debug', category, message, metadata);
  }

  public getEntries(filterCategory?: UctmLogEntry['category']): UctmLogEntry[] {
    if (!filterCategory) return [...this.entries];
    return this.entries.filter((e) => e.category === filterCategory);
  }

  public clear(): void {
    this.entries = [];
    for (const listener of this.listeners) {
      try {
        listener([]);
      } catch {
        // Ignore
      }
    }
  }

  public subscribe(listener: (entries: UctmLogEntry[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
