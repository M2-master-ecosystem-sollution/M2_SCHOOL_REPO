/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal App Release & Native Package Inspection Service
 * - Serves authoritative signed/hashed update manifest for all roles (read-only).
 * - Probes real filesystem packages under /public/downloads (never fabricates links).
 * - Allows ONLY authorized Super Admin to publish a new release manifest version.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_CURRENT_VERSION,
  APP_IDENTITY,
  AppUpdateManifest,
  PlatformPackageDescriptor,
  buildCanonicalManifestString,
  compareVersions,
} from '../core/app-install-config';

const DOWNLOADS_DIR = path.resolve(process.cwd(), 'public', 'downloads');
const RELEASE_STORE_PATH = path.resolve(process.cwd(), 'data', 'app-release-manifest.json');

interface PersistedReleaseState {
  version: string;
  minSupportedVersion: string;
  channel: 'stable' | 'beta';
  publishedAt: string;
  releaseNotes: string[];
  requiresReload: boolean;
  updatedBy?: string;
}

const PACKAGE_CANDIDATES: Array<{
  platform: 'android' | 'ios' | 'windows' | 'macos' | 'linux';
  label: string;
  packageType: string;
  extensions: string[];
  missingRequirements: string[];
}> = [
  {
    platform: 'android',
    label: 'Android APK',
    packageType: 'APK',
    extensions: ['.apk', '.aab'],
    missingRequirements: [
      'Android SDK / Gradle build toolchain',
      'Release signing keystore (.jks) & store credentials',
      'Capacitor or TWA native Android project wrapper',
    ],
  },
  {
    platform: 'ios',
    label: 'iPhone / iPad IPA',
    packageType: 'IPA',
    extensions: ['.ipa'],
    missingRequirements: [
      'macOS with Xcode build environment',
      'Apple Developer Program account',
      'Distribution signing certificate & provisioning profile',
    ],
  },
  {
    platform: 'windows',
    label: 'Windows Desktop',
    packageType: 'EXE / MSI',
    extensions: ['.exe', '.msi'],
    missingRequirements: [
      'Electron or Tauri desktop shell configuration',
      'Windows code-signing certificate',
    ],
  },
  {
    platform: 'macos',
    label: 'macOS Desktop',
    packageType: 'DMG / PKG',
    extensions: ['.dmg', '.pkg'],
    missingRequirements: [
      'Electron or Tauri macOS build target',
      'Apple Developer ID certificate & notarization',
    ],
  },
  {
    platform: 'linux',
    label: 'Linux Desktop',
    packageType: 'AppImage / DEB',
    extensions: ['.AppImage', '.deb'],
    missingRequirements: [
      'Electron or Tauri Linux packaging pipeline',
    ],
  },
];

export class AppReleaseService {
  private static instance: AppReleaseService | null = null;
  private state: PersistedReleaseState;

  private constructor() {
    this.state = this.loadState();
  }

  public static getInstance(): AppReleaseService {
    if (!AppReleaseService.instance) {
      AppReleaseService.instance = new AppReleaseService();
    }
    return AppReleaseService.instance;
  }

  private loadState(): PersistedReleaseState {
    try {
      if (fs.existsSync(RELEASE_STORE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(RELEASE_STORE_PATH, 'utf8')) as Partial<PersistedReleaseState>;
        if (parsed.version && Array.isArray(parsed.releaseNotes)) {
          return {
            version: String(parsed.version),
            minSupportedVersion: String(parsed.minSupportedVersion || '1.0.0'),
            channel: parsed.channel === 'beta' ? 'beta' : 'stable',
            publishedAt: String(parsed.publishedAt || new Date().toISOString()),
            releaseNotes: parsed.releaseNotes.map((n) => String(n)).slice(0, 20),
            requiresReload: Boolean(parsed.requiresReload ?? true),
            updatedBy: parsed.updatedBy ? String(parsed.updatedBy) : undefined,
          };
        }
      }
    } catch {
      // Fallback to default baseline state
    }

    return {
      version: APP_CURRENT_VERSION,
      minSupportedVersion: '1.0.0',
      channel: 'stable',
      publishedAt: new Date().toISOString(),
      releaseNotes: [
        'Installable multi-platform PWA with offline caching and safe update prompts.',
        'Universal Back Navigation across roles, modules, dialogs, and drawers.',
        'Cloud sync, online fee checkout, and automated WhatsApp/SMS/Email receipt dispatch.',
      ],
      requiresReload: false,
    };
  }

  private persistState(): void {
    try {
      const dir = path.dirname(RELEASE_STORE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(RELEASE_STORE_PATH, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Keep running in memory if read-only fs
    }
  }

  private sha256(content: string | Buffer): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  public probePlatformPackages(downloadsDir = DOWNLOADS_DIR): AppUpdateManifest['platformPackages'] {
    const result = {} as AppUpdateManifest['platformPackages'];
    let files: string[] = [];
    try {
      if (fs.existsSync(downloadsDir)) {
        files = fs.readdirSync(downloadsDir);
      }
    } catch {
      files = [];
    }

    for (const candidate of PACKAGE_CANDIDATES) {
      const matched = files.find((file) =>
        candidate.extensions.some((ext) => file.toLowerCase().endsWith(ext.toLowerCase())) &&
        !file.includes('..') &&
        !file.includes('/') &&
        !file.includes('\\')
      );

      if (matched) {
        try {
          const fullPath = path.join(downloadsDir, matched);
          const stat = fs.statSync(fullPath);
          if (stat.isFile() && stat.size > 0) {
            const fileHash = this.sha256(fs.readFileSync(fullPath));
            const descriptor: PlatformPackageDescriptor = {
              platform: candidate.platform,
              label: candidate.label,
              packageType: candidate.packageType,
              configured: true,
              status: 'AVAILABLE',
              version: this.state.version,
              fileName: matched,
              sizeBytes: stat.size,
              downloadUrl: `/downloads/${encodeURIComponent(matched)}`,
              sha256: fileHash,
              missingRequirements: [],
            };
            result[candidate.platform] = descriptor;
            continue;
          }
        } catch {
          // Treat unreadable file as NOT_CONFIGURED
        }
      }

      result[candidate.platform] = {
        platform: candidate.platform,
        label: candidate.label,
        packageType: candidate.packageType,
        configured: false,
        status: 'NOT_CONFIGURED',
        missingRequirements: candidate.missingRequirements,
      };
    }

    return result;
  }

  public getManifest(): AppUpdateManifest {
    const canonical = buildCanonicalManifestString({
      appName: APP_IDENTITY.name,
      version: this.state.version,
      minSupportedVersion: this.state.minSupportedVersion,
      publishedAt: this.state.publishedAt,
      channel: this.state.channel,
      releaseNotes: this.state.releaseNotes,
    });

    return {
      appId: APP_IDENTITY.id,
      appName: APP_IDENTITY.name,
      shortName: APP_IDENTITY.shortName,
      version: this.state.version,
      minSupportedVersion: this.state.minSupportedVersion,
      channel: this.state.channel,
      publishedAt: this.state.publishedAt,
      releaseNotes: [...this.state.releaseNotes],
      requiresReload: this.state.requiresReload,
      integrityAlgorithm: 'SHA-256',
      integrityHash: this.sha256(canonical),
      platformPackages: this.probePlatformPackages(),
      updatedBy: this.state.updatedBy,
    };
  }

  public verifyManifestIntegrity(manifest: AppUpdateManifest): boolean {
    if (!manifest || manifest.integrityAlgorithm !== 'SHA-256' || !manifest.integrityHash) {
      return false;
    }
    const canonical = buildCanonicalManifestString({
      appName: manifest.appName,
      version: manifest.version,
      minSupportedVersion: manifest.minSupportedVersion,
      publishedAt: manifest.publishedAt,
      channel: manifest.channel,
      releaseNotes: manifest.releaseNotes,
    });
    const expected = this.sha256(canonical);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(manifest.integrityHash), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  public publishRelease(params: {
    version: string;
    releaseNotes: string[];
    channel?: 'stable' | 'beta';
    requiresReload?: boolean;
    minSupportedVersion?: string;
    actorName: string;
    actorRole: string;
  }): { success: boolean; manifest?: AppUpdateManifest; error?: string } {
    if (params.actorRole !== 'super_admin') {
      return { success: false, error: 'Forbidden: Only authorized Super Admin may publish releases.' };
    }

    const version = String(params.version || '').trim().replace(/^v/i, '');
    if (!/^\d+\.\d+\.\d+$/.test(version)) {
      return { success: false, error: 'Invalid version format. Use semantic version (e.g., 1.1.0).' };
    }

    if (compareVersions(version, this.state.version) < 0) {
      return {
        success: false,
        error: `New version (${version}) cannot be lower than current published version (${this.state.version}).`,
      };
    }

    const notes = (params.releaseNotes || [])
      .map((n) => String(n || '').trim())
      .filter(Boolean)
      .slice(0, 15);
    if (notes.length === 0) {
      return { success: false, error: 'Provide at least one release note.' };
    }

    this.state = {
      version,
      minSupportedVersion: params.minSupportedVersion?.trim() || this.state.minSupportedVersion,
      channel: params.channel === 'beta' ? 'beta' : 'stable',
      publishedAt: new Date().toISOString(),
      releaseNotes: notes,
      requiresReload: params.requiresReload ?? true,
      updatedBy: params.actorName,
    };
    this.persistState();

    return { success: true, manifest: this.getManifest() };
  }
}
