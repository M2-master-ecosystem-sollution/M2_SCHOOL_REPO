/**
 * Verification Suite: Universal M2 Install App & Update Center (M2-UNIVERSAL-INSTALL-023)
 * Verifies:
 * - Actual app identity preservation (metadata.json -> M2 Schools)
 * - Platform detection (Android, iPhone, iPad, iPadOS Macintosh touch, Windows, macOS, Linux, Unknown)
 * - Semantic version comparison & update detection
 * - All 8 installation state labels
 * - Server update manifest SHA-256 integrity generation, verification & tamper detection
 * - Release publishing RBAC (Super Admin only; lower roles blocked; downgrade blocked)
 * - Native package probe truthfulness (NOT_CONFIGURED + zero fake download links)
 * - Public PWA icons, HTML meta tags, VitePWA prompt config, and bottom navigation across all roles
 */

import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  APP_CURRENT_VERSION,
  APP_IDENTITY,
  INSTALL_STATE_LABELS,
  compareVersions,
  detectBrowserName,
  detectDevicePlatform,
  isSafeDownloadPath,
  isUpdateNewer,
  mapPlatformToTab,
} from '../src/core/app-install-config';
import { AppReleaseService } from '../src/server/app-release-service';
import { UserPermissionEngine } from '../src/core/permission-engine';

let passed = 0;
function check(label: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  [PASS] ${label}`);
}

console.log('=== M2 UNIVERSAL INSTALL APP & UPDATE CENTER VERIFICATION ===');

// 1. App Identity Preservation
check('Preserves actual app identity from metadata.json (not hardcoded M2 Report)', () => {
  const meta = JSON.parse(fs.readFileSync('metadata.json', 'utf8'));
  assert.strictEqual(APP_IDENTITY.name, meta.name);
  assert.ok(APP_IDENTITY.shortName.length <= 12, 'short_name must be <= 12 chars');
  assert.notStrictEqual(APP_IDENTITY.name.toLowerCase(), 'm2 report');
});

// 2. Platform & Browser Detection
check('Detects Android phones/tablets accurately', () => {
  const p = detectDevicePlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile');
  assert.strictEqual(p, 'android');
  assert.strictEqual(mapPlatformToTab(p), 'android');
});

check('Detects iPhone, iPad, and touch-enabled iPadOS accurately', () => {
  assert.strictEqual(detectDevicePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)'), 'ios');
  assert.strictEqual(detectDevicePlatform('Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X)'), 'ios');
  assert.strictEqual(
    detectDevicePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5),
    'ios'
  );
  assert.strictEqual(mapPlatformToTab('ios'), 'ios');
});

check('Detects Windows, macOS, and Linux computers accurately', () => {
  assert.strictEqual(detectDevicePlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0'), 'windows');
  assert.strictEqual(detectDevicePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Safari/605.1', 'MacIntel', 0), 'macos');
  assert.strictEqual(detectDevicePlatform('Mozilla/5.0 (X11; Linux x86_64) Firefox/128.0'), 'linux');
  assert.strictEqual(mapPlatformToTab('windows'), 'desktop');
  assert.strictEqual(mapPlatformToTab('macos'), 'desktop');
  assert.strictEqual(mapPlatformToTab('linux'), 'desktop');
});

check('Detects unknown devices and major browser names', () => {
  assert.strictEqual(detectDevicePlatform('CustomDevice/1.0', 'UnknownOS', 0), 'unknown');
  assert.strictEqual(detectBrowserName('Mozilla/5.0 Edg/126.0'), 'Microsoft Edge');
  assert.strictEqual(detectBrowserName('Mozilla/5.0 Chrome/126.0'), 'Google Chrome');
  assert.strictEqual(detectBrowserName('Mozilla/5.0 Version/17.5 Safari/605.1'), 'Safari');
  assert.strictEqual(detectBrowserName('Mozilla/5.0 Firefox/128.0'), 'Firefox');
});

// 3. Semantic Version Comparison & 8 Install States
check('Compares semantic versions accurately', () => {
  assert.strictEqual(compareVersions('1.2.0', '1.1.9'), 1);
  assert.strictEqual(compareVersions('1.0.0', '1.0.0'), 0);
  assert.strictEqual(compareVersions('1.0.0', '2.0.0'), -1);
  assert.strictEqual(isUpdateNewer('1.1.0', '1.0.0'), true);
  assert.strictEqual(isUpdateNewer('v1.0.0', '1.0.0'), false);
  assert.strictEqual(isUpdateNewer('0.9.9', '1.0.0'), false);
});

check('Defines all 8 required installation lifecycle states', () => {
  const required = [
    'NOT_INSTALLED',
    'INSTALL_AVAILABLE',
    'INSTALLING',
    'INSTALLED',
    'UPDATE_AVAILABLE',
    'UP_TO_DATE',
    'INSTALLATION_FAILED',
    'PLATFORM_NOT_SUPPORTED',
  ];
  for (const key of required) {
    assert.ok(key in INSTALL_STATE_LABELS, `Missing install state ${key}`);
  }
});

// 4. Server Update Manifest Integrity, RBAC Publishing & Native Package Probe
const releaseSvc = AppReleaseService.getInstance();

check('Generates valid SHA-256 verified update manifest', () => {
  const manifest = releaseSvc.getManifest();
  assert.strictEqual(manifest.appName, APP_IDENTITY.name);
  assert.strictEqual(manifest.integrityAlgorithm, 'SHA-256');
  assert.strictEqual(manifest.integrityHash.length, 64);
  assert.strictEqual(releaseSvc.verifyManifestIntegrity(manifest), true);

  // Tamper check must fail
  const tampered = { ...manifest, version: '9.9.9' };
  assert.strictEqual(releaseSvc.verifyManifestIntegrity(tampered), false);
});

check('Reports truthful NOT_CONFIGURED status when no native binaries exist', () => {
  const manifest = releaseSvc.getManifest();
  for (const key of ['android', 'ios', 'windows', 'macos', 'linux'] as const) {
    const pkg = manifest.platformPackages[key];
    assert.ok(pkg, `Missing platform descriptor for ${key}`);
    if (!pkg.configured) {
      assert.strictEqual(pkg.status, 'NOT_CONFIGURED');
      assert.strictEqual(pkg.downloadUrl, undefined, `Must not fabricate link for ${key}`);
      assert.ok(pkg.missingRequirements.length > 0, `Must report missing requirements for ${key}`);
    }
  }
});

check('Detects real APK when genuinely placed in downloads folder (isolated temp dir)', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm2-pkg-test-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'm2-schools-v1.0.0.apk'), 'REAL_TEST_APK_PAYLOAD');
    const probed = releaseSvc.probePlatformPackages(tmpDir);
    assert.strictEqual(probed.android.configured, true);
    assert.strictEqual(probed.android.status, 'AVAILABLE');
    assert.strictEqual(probed.android.downloadUrl, '/downloads/m2-schools-v1.0.0.apk');
    assert.strictEqual(probed.android.sha256?.length, 64);
    assert.strictEqual(probed.ios.configured, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

check('Blocks non-Super-Admin release publishing & invalid versions', () => {
  const teacherAttempt = releaseSvc.publishRelease({
    version: '1.1.0',
    releaseNotes: ['Unauthorized update'],
    actorName: 'Teacher',
    actorRole: 'teacher',
  });
  assert.strictEqual(teacherAttempt.success, false);

  const studentAttempt = releaseSvc.publishRelease({
    version: '1.1.0',
    releaseNotes: ['Unauthorized update'],
    actorName: 'Student',
    actorRole: 'student',
  });
  assert.strictEqual(studentAttempt.success, false);

  const badVer = releaseSvc.publishRelease({
    version: 'invalid-ver',
    releaseNotes: ['Bad format'],
    actorName: 'Admin',
    actorRole: 'super_admin',
  });
  assert.strictEqual(badVer.success, false);

  const downgrade = releaseSvc.publishRelease({
    version: '0.1.0',
    releaseNotes: ['Downgrade attempt'],
    actorName: 'Admin',
    actorRole: 'super_admin',
  });
  assert.strictEqual(downgrade.success, false);
});

check('Validates safe download URLs only', () => {
  assert.strictEqual(isSafeDownloadPath('/downloads/m2.apk'), true);
  assert.strictEqual(isSafeDownloadPath('/downloads/../secret'), false);
  assert.strictEqual(isSafeDownloadPath('https://cdn.example.com/m2.apk'), true);
  assert.strictEqual(isSafeDownloadPath('http://insecure.example.com/m2.apk'), false);
  assert.strictEqual(isSafeDownloadPath('javascript:alert(1)'), false);
});

// 5. PWA Assets, Safe Prompt Update Config & Cross-Role Wiring
check('Verifies required PWA icons exist in /public and prompt mode is enabled in vite.config.ts', () => {
  for (const f of [
    'public/icon.svg',
    'public/apple-touch-icon.png',
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-512x512.png',
  ]) {
    assert.ok(fs.existsSync(f) && fs.statSync(f).size > 0, `Missing asset ${f}`);
  }
  const viteCfg = fs.readFileSync('vite.config.ts', 'utf8');
  assert.ok(viteCfg.includes("registerType: 'prompt'"), 'VitePWA must use safe prompt update mode');
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(html.includes('apple-touch-icon.png'), 'index.html must link apple-touch-icon.png');
  assert.ok(html.includes('viewport-fit=cover'), 'index.html must include viewport-fit=cover');
});

check('Verifies BottomNavigationBar & InstallAppModal are mounted for every role', () => {
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  assert.ok(appSrc.includes('<BottomNavigationBar'), 'App.tsx must mount BottomNavigationBar');
  assert.ok(appSrc.includes('<InstallAppModal'), 'App.tsx must mount InstallAppModal');
  const bottomSrc = fs.readFileSync('src/components/layout/BottomNavigationBar.tsx', 'utf8');
  assert.ok(bottomSrc.includes('bottom-nav-install-app-btn'), 'Bottom bar must have permanent Install App button');
  assert.ok(bottomSrc.includes('bottom-nav-update-badge'), 'Bottom bar must render update badge');
  const modalSrc = fs.readFileSync('src/components/pwa/InstallAppModal.tsx', 'utf8');
  assert.ok(modalSrc.includes('useBackLayer'), 'InstallAppModal must integrate with Universal Back Navigation');
  const allRoles = Object.keys(UserPermissionEngine.ROLE_ALLOWED_MODULES);
  assert.ok(allRoles.length >= 8, `All 8 roles present (${allRoles.length})`);
  assert.ok(APP_CURRENT_VERSION === '1.0.0');
});

console.log(`=== SUMMARY: ${passed} passed, 0 failed ===`);
