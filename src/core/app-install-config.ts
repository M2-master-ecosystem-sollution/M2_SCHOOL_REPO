/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Install App & Update Center — Shared Config, Platform Detection & Version Utils
 * Automatically preserves the actual app identity from metadata.json.
 */

import appMetadata from '../../metadata.json';

export type InstallPlatformTab = 'android' | 'ios' | 'desktop';
export type DesktopOs = 'windows' | 'macos' | 'linux' | 'unknown';
export type DetectedPlatform = 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'unknown';

export type AppInstallState =
  | 'NOT_INSTALLED'
  | 'INSTALL_AVAILABLE'
  | 'INSTALLING'
  | 'INSTALLED'
  | 'UPDATE_AVAILABLE'
  | 'UP_TO_DATE'
  | 'INSTALLATION_FAILED'
  | 'PLATFORM_NOT_SUPPORTED';

export type PackageStatus = 'AVAILABLE' | 'NOT_CONFIGURED';

export interface PlatformPackageDescriptor {
  platform: 'android' | 'ios' | 'windows' | 'macos' | 'linux';
  label: string;
  packageType: string;
  configured: boolean;
  status: PackageStatus;
  version?: string;
  fileName?: string;
  sizeBytes?: number;
  downloadUrl?: string;
  sha256?: string;
  missingRequirements: string[];
}

export interface AppUpdateManifest {
  appId: string;
  appName: string;
  shortName: string;
  version: string;
  minSupportedVersion: string;
  channel: 'stable' | 'beta';
  publishedAt: string;
  releaseNotes: string[];
  requiresReload: boolean;
  integrityAlgorithm: 'SHA-256';
  integrityHash: string;
  platformPackages: Record<'android' | 'ios' | 'windows' | 'macos' | 'linux', PlatformPackageDescriptor>;
  updatedBy?: string;
}

export const APP_IDENTITY = {
  id: '/',
  name: (appMetadata?.name || 'M2 Schools').trim(),
  shortName: ((appMetadata?.name || 'M2 Schools').trim().slice(0, 12) || 'M2 Schools'),
  description:
    appMetadata?.description ||
    'Modular multi-school management system with strict tenant isolation and installable PWA support.',
  icon192: '/pwa-192x192.png',
  icon512: '/pwa-512x512.png',
  iconSvg: '/icon.svg',
};

export const APP_CURRENT_VERSION = '1.0.0';

export const INSTALL_STATE_LABELS: Record<AppInstallState, string> = {
  NOT_INSTALLED: 'Not Installed',
  INSTALL_AVAILABLE: 'Install Available',
  INSTALLING: 'Installing...',
  INSTALLED: 'Installed',
  UPDATE_AVAILABLE: 'Update Available',
  UP_TO_DATE: 'Up to Date',
  INSTALLATION_FAILED: 'Installation Failed',
  PLATFORM_NOT_SUPPORTED: 'Platform Not Supported',
};

export function parseSemanticVersion(version: string): [number, number, number] {
  const cleaned = String(version || '0.0.0')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = cleaned.split('.').map((p) => {
    const n = parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

/**
 * Returns:
 *   1 if versionA > versionB
 *  -1 if versionA < versionB
 *   0 if equal
 */
export function compareVersions(versionA: string, versionB: string): number {
  const [aMaj, aMin, aPat] = parseSemanticVersion(versionA);
  const [bMaj, bMin, bPat] = parseSemanticVersion(versionB);
  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}

export function isUpdateNewer(latestVersion: string, currentVersion: string): boolean {
  return compareVersions(latestVersion, currentVersion) > 0;
}

export function buildCanonicalManifestString(input: {
  appName: string;
  version: string;
  minSupportedVersion: string;
  publishedAt: string;
  channel: string;
  releaseNotes: string[];
}): string {
  return [
    input.appName,
    input.version,
    input.minSupportedVersion,
    input.publishedAt,
    input.channel,
    input.releaseNotes.join(';;'),
  ].join('|');
}

export async function sha256HexBrowser(text: string): Promise<string | null> {
  try {
    if (typeof globalThis === 'undefined' || !globalThis.crypto?.subtle) {
      return null;
    }
    const enc = new TextEncoder();
    const digest = await globalThis.crypto.subtle.digest('SHA-256', enc.encode(text));
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export function detectDevicePlatform(
  userAgent?: string,
  platform?: string,
  maxTouchPoints?: number
): DetectedPlatform {
  const ua = (
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();
  const plt = (
    platform ??
    (typeof navigator !== 'undefined' ? navigator.platform : '')
  ).toLowerCase();
  const touchPoints =
    maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0);

  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  // iPadOS 13+ often reports Macintosh with touch points
  if ((/macintel|macintosh/.test(ua) || /mac/.test(plt)) && touchPoints > 1) {
    return 'ios';
  }
  if (/win/.test(ua) || /win/.test(plt)) return 'windows';
  if (/mac os x|macintosh/.test(ua) || /mac/.test(plt)) return 'macos';
  if (/linux|x11|cros/.test(ua) || /linux/.test(plt)) return 'linux';
  return 'unknown';
}

export function mapPlatformToTab(platform: DetectedPlatform): InstallPlatformTab {
  if (platform === 'android') return 'android';
  if (platform === 'ios') return 'ios';
  return 'desktop';
}

export function getPlatformDisplayName(platform: DetectedPlatform): string {
  switch (platform) {
    case 'android':
      return 'Android';
    case 'ios':
      return 'iPhone / iPad';
    case 'windows':
      return 'Windows';
    case 'macos':
      return 'macOS';
    case 'linux':
      return 'Linux';
    default:
      return 'Computer / Web';
  }
}

export function detectBrowserName(userAgent?: string): string {
  const ua = (
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  ).toLowerCase();
  if (/edg\//.test(ua)) return 'Microsoft Edge';
  if (/opr\/|opera/.test(ua)) return 'Opera';
  if (/samsungbrowser/.test(ua)) return 'Samsung Internet';
  if (/firefox|fxios/.test(ua)) return 'Firefox';
  if (/crios|chrome\//.test(ua)) return 'Google Chrome';
  if (/safari\//.test(ua)) return 'Safari';
  return 'Web Browser';
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches ||
        window.matchMedia?.('(display-mode: minimal-ui)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

export function isSafeDownloadPath(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('/downloads/')) return !url.includes('..');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
