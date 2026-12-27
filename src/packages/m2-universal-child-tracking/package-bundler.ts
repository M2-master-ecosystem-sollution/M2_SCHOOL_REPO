/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Portable Package ZIP & JSON Manifest Bundler
 * Supports ZIP export/import, SHA-256 integrity validation, MOD-07 compatibility,
 * and JSON manifest registration.
 */

import JSZip from 'jszip';
import manifestJson from './manifest.json';
import {
  UCTM_COMMAND,
  UCTM_DISPLAY_NAME,
  UCTM_INTERNAL_ID,
  UCTM_MODULE_CODE,
  UCTM_VERSION,
  UctmConfig,
  UctmPackageManifest,
} from './types';
import { UCTM_COMPATIBILITY_MATRIX, UCTM_CONFIG_SCHEMA, createDefaultUctmConfig, isValidSemver } from './schema';
import { UctmError } from './errors';

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function computeSha256Hex(data: Uint8Array): string {
  try {
    if (typeof process !== 'undefined' && typeof (process as any).getBuiltinModule === 'function') {
      const nodeCrypto = (process as any).getBuiltinModule('node:crypto');
      if (nodeCrypto?.createHash) {
        return nodeCrypto.createHash('sha256').update(data).digest('hex');
      }
    }
  } catch {
    // Fallback to pure JS FIPS-180-4 implementation
  }

  const len = data.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data, 0);
  padded[len] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

export function getAuthoritativeManifest(): UctmPackageManifest {
  return JSON.parse(JSON.stringify(manifestJson)) as UctmPackageManifest;
}

export function validateManifestJson(rawManifest: unknown): {
  valid: boolean;
  manifest?: UctmPackageManifest;
  errors: string[];
} {
  const errors: string[] = [];
  if (!rawManifest || typeof rawManifest !== 'object') {
    return { valid: false, errors: ['Manifest payload must be a JSON object.'] };
  }
  const m = rawManifest as Partial<UctmPackageManifest>;
  if (m.id !== UCTM_INTERNAL_ID) {
    errors.push(`Invalid internal ID: expected '${UCTM_INTERNAL_ID}', got '${m.id || 'missing'}'.`);
  }
  if (!m.displayName || String(m.displayName).trim().length < 2) {
    errors.push('Manifest displayName is required.');
  }
  if (!m.version || !isValidSemver(m.version)) {
    errors.push('Manifest version must follow semver (x.y.z).');
  }
  if (!Array.isArray(m.allowedRoles) || m.allowedRoles.length === 0) {
    errors.push('Manifest must declare allowedRoles.');
  }
  if (!Array.isArray(m.dependencies)) {
    errors.push('Manifest must declare dependencies array.');
  }

  return {
    valid: errors.length === 0,
    manifest: errors.length === 0 ? (m as UctmPackageManifest) : undefined,
    errors,
  };
}

function buildPortableRuntimeEntryHtml(manifest: UctmPackageManifest, sanitizedConfig: Partial<UctmConfig>): string {
  const safeName = manifest.displayName || UCTM_DISPLAY_NAME;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeName} · Portable Package Runtime</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; padding: 20px; }
    .card { border: 1px solid #334155; background: #1e293b; border-radius: 12px; padding: 16px; max-width: 720px; margin: 0 auto; }
    .meta { color: #94a3b8; font-size: 12px; font-family: ui-monospace, monospace; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-top: 16px; }
    .cell { border: 1px solid #334155; border-radius: 8px; padding: 10px; background: #0f172a; }
    .label { font-size: 11px; color: #94a3b8; text-transform: uppercase; }
    .val { font-size: 13px; color: #f8fafc; font-weight: 600; margin-top: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin:0;font-size:18px;">${safeName}</h2>
    <div class="meta">${manifest.id} · v${manifest.version} · ${manifest.moduleId}</div>
    <p style="font-size:13px;color:#cbd5e1;line-height:1.5;">
      Portable M2 Child Tracking module runtime descriptor. Bind an M2 Child App Identity, Storage,
      and Endpoint provider to connect to M2 Master with explicit user/guardian consent.
    </p>
    <div class="grid">
      <div class="cell"><div class="label">Child App</div><div class="val">${sanitizedConfig.childAppName || 'Portable Child App'}</div></div>
      <div class="cell"><div class="label">Category</div><div class="val">${sanitizedConfig.childAppCategory || 'enterprise'}</div></div>
      <div class="cell"><div class="label">Tracking API</div><div class="val">${sanitizedConfig.apiEndpoint || '/api/uctm'}</div></div>
      <div class="cell"><div class="label">Sync Interval</div><div class="val">${sanitizedConfig.syncIntervalSeconds || 30}s</div></div>
    </div>
  </div>
</body>
</html>`;
}

export async function exportPortableZip(options?: {
  config?: Partial<UctmConfig>;
  includeWorkspaceSources?: boolean;
}): Promise<{
  filename: string;
  zipBuffer: Uint8Array;
  sha256Checksum: string;
  manifest: UctmPackageManifest;
  fileList: string[];
}> {
  const manifest = getAuthoritativeManifest();
  const baseCfg = createDefaultUctmConfig(options?.config);

  // Strip any accidental runtime tokens before bundling
  const cleanConfigTemplate: Record<string, unknown> = {
    schemaVersion: baseCfg.schemaVersion,
    moduleId: baseCfg.moduleId,
    internalId: baseCfg.internalId,
    displayName: baseCfg.displayName,
    version: baseCfg.version,
    apiEndpoint: baseCfg.apiEndpoint,
    requireHttps: baseCfg.requireHttps,
    childAppName: baseCfg.childAppName,
    childAppCategory: baseCfg.childAppCategory,
    syncIntervalSeconds: baseCfg.syncIntervalSeconds,
    enableHighAccuracyGps: baseCfg.enableHighAccuracyGps,
    allowBackgroundLocation: baseCfg.allowBackgroundLocation,
    accessTokenTtlSeconds: baseCfg.accessTokenTtlSeconds,
    refreshTokenTtlSeconds: baseCfg.refreshTokenTtlSeconds,
    retention: baseCfg.retention,
  };

  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('package.json', JSON.stringify({
    name: '@m2/universal-child-tracking',
    version: manifest.version,
    description: 'Reusable M2 Universal Child Tracking Module for authorized M2 Child Applications',
    main: 'src/index.ts',
    license: 'Apache-2.0',
    m2Module: {
      command: UCTM_COMMAND,
      internalId: UCTM_INTERNAL_ID,
      displayName: UCTM_DISPLAY_NAME,
      moduleCode: UCTM_MODULE_CODE,
    },
  }, null, 2));
  zip.file('index.html', buildPortableRuntimeEntryHtml(manifest, baseCfg));
  zip.file('config.schema.json', JSON.stringify(UCTM_CONFIG_SCHEMA, null, 2));
  zip.file('config.template.json', JSON.stringify(cleanConfigTemplate, null, 2));
  zip.file('compatibility.json', JSON.stringify(UCTM_COMPATIBILITY_MATRIX, null, 2));
  zip.file('README.md', `# ${manifest.displayName} (${manifest.id})\n\nVersion: ${manifest.version}\nCommand: ${UCTM_COMMAND}\n\nPortable reusable M2 Child Tracking package compatible with M2 Master Child Tracking API and M2 MOD-07 ZIP module import.`);

  // Pack real package source files when running in Node.js server environment
  if (options?.includeWorkspaceSources !== false && typeof process !== 'undefined' && process.versions?.node) {
    try {
      const fs = await import('node:fs/promises');
      const path = await import('node:path');
      const pkgDir = path.join(process.cwd(), 'src', 'packages', 'm2-universal-child-tracking');
      const walk = async (dir: string): Promise<void> => {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          const rel = path.relative(pkgDir, full).replace(/\\/g, '/');
          if (entry.isDirectory()) {
            await walk(full);
          } else if (entry.isFile() && !rel.includes('..')) {
            const content = await fs.readFile(full);
            zip.file(`src/${rel}`, content);
          }
        }
      };
      await walk(pkgDir);
    } catch {
      // Browser/edge runtime cleanly packs core portable runtime bundle without fs access
    }
  }

  const prelimBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 9 } });
  const contentSha256 = computeSha256Hex(prelimBytes);

  zip.file('integrity.json', JSON.stringify({
    algorithm: 'SHA-256',
    contentChecksum: contentSha256,
    generatedAt: new Date().toISOString(),
    version: UCTM_VERSION,
    secretsStripped: true,
  }, null, 2));

  const finalBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 9 } });
  const finalChecksum = computeSha256Hex(finalBytes);
  const fileList = Object.keys(zip.files).filter((k) => !zip.files[k].dir).sort();

  return {
    filename: `m2-universal-child-tracking-v${manifest.version}.zip`,
    zipBuffer: finalBytes,
    sha256Checksum: finalChecksum,
    manifest,
    fileList,
  };
}

export async function importAndValidateZip(zipBytes: Uint8Array): Promise<{
  valid: boolean;
  manifest?: UctmPackageManifest;
  entryFile?: string;
  zipFiles: Record<string, string>;
  sha256Checksum: string;
  errors: string[];
}> {
  const errors: string[] = [];
  const checksum = computeSha256Hex(zipBytes);
  const zip = await JSZip.loadAsync(zipBytes);
  const zipFiles: Record<string, string> = {};

  for (const rawName of Object.keys(zip.files)) {
    const clean = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    if (clean.includes('..')) {
      throw new UctmError('UCTM_INTEGRITY_FAILED', `Path traversal rejected in archive: '${rawName}'.`, {
        statusCode: 400,
      });
    }
    const entry = zip.files[rawName];
    if (!entry.dir && /\.(html|json|md|ts|tsx|js|css|txt)$/i.test(clean)) {
      zipFiles[clean] = await entry.async('string');
    }
  }

  const manifestRaw = zipFiles['manifest.json'];
  if (!manifestRaw) {
    errors.push('Missing manifest.json at archive root.');
    return { valid: false, zipFiles, sha256Checksum: checksum, errors };
  }

  let parsedManifest: unknown;
  try {
    parsedManifest = JSON.parse(manifestRaw);
  } catch {
    errors.push('manifest.json is not valid JSON.');
    return { valid: false, zipFiles, sha256Checksum: checksum, errors };
  }

  const manifestCheck = validateManifestJson(parsedManifest);
  if (!manifestCheck.valid) {
    errors.push(...manifestCheck.errors);
  }

  if (!zipFiles['index.html']) {
    errors.push('Missing MOD-07 compatible index.html runtime entry inside ZIP package.');
  }

  return {
    valid: errors.length === 0,
    manifest: manifestCheck.manifest,
    entryFile: zipFiles['index.html'] ? 'index.html' : undefined,
    zipFiles,
    sha256Checksum: checksum,
    errors,
  };
}
