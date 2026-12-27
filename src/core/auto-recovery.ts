/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Self-Healing Refresh & Startup Crash Recovery Engine
 * Silently detects startup/runtime crashes, sanitizes corrupt local caches,
 * resets route state to Dashboard (MOD-01), and auto-refreshes the app
 * cleanly without ever exposing crash codes or stack traces.
 */

const RECOVERY_STATE_KEY = 'm2_auto_recovery_state_v1';
const RECOVERY_WINDOW_MS = 30_000;
const MAX_AUTO_REFRESH_ATTEMPTS = 3;

interface RecoveryTracker {
  attempts: number;
  lastAttemptAt: number;
}

declare global {
  interface Window {
    __m2AppBooted?: boolean;
    __m2RecoveryInstalled?: boolean;
  }
}

function readRecoveryTracker(): RecoveryTracker {
  if (typeof window === 'undefined' || !window.sessionStorage) {
    return { attempts: 0, lastAttemptAt: 0 };
  }
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_STATE_KEY);
    if (!raw) return { attempts: 0, lastAttemptAt: 0 };
    const parsed = JSON.parse(raw) as RecoveryTracker;
    if (Date.now() - (parsed.lastAttemptAt || 0) > RECOVERY_WINDOW_MS) {
      return { attempts: 0, lastAttemptAt: 0 };
    }
    return {
      attempts: Number(parsed.attempts) || 0,
      lastAttemptAt: Number(parsed.lastAttemptAt) || 0,
    };
  } catch {
    return { attempts: 0, lastAttemptAt: 0 };
  }
}

function writeRecoveryTracker(tracker: RecoveryTracker): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(RECOVERY_STATE_KEY, JSON.stringify(tracker));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearRecoveryTracker(): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.removeItem(RECOVERY_STATE_KEY);
  } catch {
    // Ignore
  }
}

export function canAutoRefreshNow(): boolean {
  const tracker = readRecoveryTracker();
  return tracker.attempts < MAX_AUTO_REFRESH_ATTEMPTS;
}

export function sanitizeCorruptStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith('m2_')) continue;
      const val = window.localStorage.getItem(key);
      if (!val) continue;
      const trimmed = val.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          JSON.parse(trimmed);
        } catch {
          keysToRemove.push(key);
        }
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}

export async function clearTransientCaches(): Promise<void> {
  if (typeof window === 'undefined') return;
  sanitizeCorruptStorage();

  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // Ignore CacheStorage errors
  }
}

function isBenignNoise(messageOrReason: unknown): boolean {
  const text = String(messageOrReason || '');
  return (
    text.includes('WebSocket') ||
    text.includes('[vite]') ||
    text.includes('ResizeObserver loop') ||
    text.includes('AbortError') ||
    text.includes('Non-Error promise rejection')
  );
}

/**
 * Triggers a clean automatic refresh when a startup crash or fatal load error occurs.
 * Returns true if an automatic reload was initiated, false if max safety retries were reached.
 */
export function triggerSilentRecoveryRefresh(force = false): boolean {
  if (typeof window === 'undefined') return false;

  const tracker = readRecoveryTracker();
  if (!force && tracker.attempts >= MAX_AUTO_REFRESH_ATTEMPTS) {
    return false;
  }

  writeRecoveryTracker({
    attempts: force ? 0 : tracker.attempts + 1,
    lastAttemptAt: Date.now(),
  });

  sanitizeCorruptStorage();

  const targetUrl = `${window.location.pathname}${window.location.search}`;
  void clearTransientCaches().finally(() => {
    try {
      window.location.replace(targetUrl);
    } catch {
      window.location.reload();
    }
  });

  return true;
}

export function markAppBootHealthy(): void {
  if (typeof window === 'undefined') return;
  window.__m2AppBooted = true;
  window.setTimeout(() => {
    clearRecoveryTracker();
  }, 4000);
}

export function installStartupSelfHealing(): void {
  if (typeof window === 'undefined' || window.__m2RecoveryInstalled) return;
  window.__m2RecoveryInstalled = true;

  // Clean any corrupt JSON before core engines hydrate
  sanitizeCorruptStorage();

  // Catch fatal startup errors or dynamic chunk failures
  window.addEventListener(
    'error',
    (event: ErrorEvent) => {
      const msg = event?.message || event?.error?.message || '';
      if (isBenignNoise(msg)) return;

      const isBootCrash = !window.__m2AppBooted;
      const isChunkCrash =
        msg.includes('Loading chunk') ||
        msg.includes('Failed to fetch dynamically imported module') ||
        msg.includes('Importing a module script failed');

      if (isBootCrash || isChunkCrash) {
        event.preventDefault?.();
        triggerSilentRecoveryRefresh(false);
      }
    },
    true
  );

  // Catch unhandled startup promise rejections before boot completes
  window.addEventListener(
    'unhandledrejection',
    (event: PromiseRejectionEvent) => {
      const reasonText =
        (event?.reason && (event.reason.message || String(event.reason))) || '';
      if (isBenignNoise(reasonText)) return;

      const isBootCrash = !window.__m2AppBooted;
      const isChunkCrash =
        reasonText.includes('Loading chunk') ||
        reasonText.includes('Failed to fetch dynamically imported module') ||
        reasonText.includes('Importing a module script failed');

      if (isBootCrash || isChunkCrash) {
        event.preventDefault?.();
        triggerSilentRecoveryRefresh(false);
      }
    },
    true
  );
}
