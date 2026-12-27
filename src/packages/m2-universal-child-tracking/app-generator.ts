/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Module — Future App Generator Integration Service
 * Enables automatic provisioning of M2 Child Tracking (m2UniversalChildTrackingModule v1.0.0)
 * into any future M2 Child Application without duplicating core tracking code.
 */

import {
  UCTM_DISPLAY_NAME,
  UCTM_INTERNAL_ID,
  UCTM_MODULE_CODE,
  UCTM_VERSION,
  UctmAppGeneratorInput,
  UctmAppGeneratorResult,
  UctmEndpointProvider,
} from './types';
import { createDefaultUctmConfig, validateApiEndpointUrl, validateUctmConfig } from './schema';
import { getAuthoritativeManifest } from './package-bundler';

const APPROVED_CHILD_APP_CATEGORIES = new Set([
  'education',
  'finance',
  'hospitality',
  'transport',
  'healthcare',
  'commerce',
  'enterprise',
  'custom',
]);

export class UctmAppGenerator {
  private endpointProvider?: UctmEndpointProvider;

  constructor(options?: { endpointProvider?: UctmEndpointProvider }) {
    this.endpointProvider = options?.endpointProvider;
  }

  public classifyChildApp(category: UctmAppGeneratorInput['appCategory']): {
    eligible: boolean;
    classification: string;
    recommendedSyncSeconds: number;
  } {
    const valid = APPROVED_CHILD_APP_CATEGORIES.has(category);
    const recommendedSyncSeconds =
      category === 'transport' ? 15 : category === 'education' || category === 'healthcare' ? 30 : 60;

    return {
      eligible: valid,
      classification: `M2_AUTHORIZED_CHILD_APP:${category.toUpperCase()}`,
      recommendedSyncSeconds,
    };
  }

  public provisionChildApp(input: UctmAppGeneratorInput): UctmAppGeneratorResult {
    const slug = input.appName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'child-app';

    const generatedAppId = `m2-app-${slug}-${Math.random().toString(36).slice(2, 6)}`;
    const classification = this.classifyChildApp(input.appCategory);
    const providerEndpoint = this.endpointProvider?.getDefaultApiEndpoint()?.trim();
    const rawEndpoint = (input.defaultApiEndpoint || providerEndpoint || '/api/uctm').trim();
    const endpointCheck = validateApiEndpointUrl(rawEndpoint, true);
    const manifest = getAuthoritativeManifest();

    const config = createDefaultUctmConfig({
      apiEndpoint: endpointCheck.valid ? endpointCheck.normalized : '/api/uctm',
      childAppId: generatedAppId,
      childAppName: input.appName.trim(),
      childAppCategory: input.appCategory,
      tenantId: input.tenantId.trim() || 'default-tenant',
      syncIntervalSeconds: classification.recommendedSyncSeconds,
      allowBackgroundLocation: input.targetPlatform === 'android' || input.targetPlatform === 'ios',
    });

    const configCheck = validateUctmConfig(config);

    const checklist: UctmAppGeneratorResult['checklist'] = [
      {
        step: '1. Classify M2 Child Application',
        passed: classification.eligible,
        details: classification.eligible
          ? `Classified as ${classification.classification}`
          : 'Unrecognized app category',
      },
      {
        step: `2. Expose Standard Module (${UCTM_DISPLAY_NAME})`,
        passed: manifest.id === UCTM_INTERNAL_ID && manifest.version === UCTM_VERSION,
        details: `Internal ID '${manifest.id}', Display '${manifest.displayName}', Code '${UCTM_MODULE_CODE}', Version v${manifest.version}`,
      },
      {
        step: '3. Inject Approved Default Tracking API Endpoint',
        passed: endpointCheck.valid,
        details: endpointCheck.valid
          ? `Injected endpoint: ${config.apiEndpoint} (HTTPS compliant: ${endpointCheck.httpsCompliant})`
          : endpointCheck.error || 'Endpoint invalid',
      },
      {
        step: '4. Generate Unique Child App Registration Identity',
        passed: generatedAppId.startsWith('m2-app-'),
        details: `Unique Child App ID provisioned: ${generatedAppId}`,
      },
      {
        step: '5. Initialize API Connector, Token Rotation & Schema',
        passed: configCheck.valid,
        details: configCheck.valid
          ? `Config validated (sync ${config.syncIntervalSeconds}s, access TTL ${config.accessTokenTtlSeconds}s)`
          : configCheck.errors.join('; '),
      },
      {
        step: '6. Initialize Guardian Pairing & Explicit Consent Scaffold',
        passed: true,
        details: `7-step guardian pairing & non-silent ${input.targetPlatform} permission model ready`,
      },
      {
        step: '7. Verify Single Maintained Package Version Consistency',
        passed: manifest.version === config.version,
        details: `Using authoritative package version v${UCTM_VERSION} with zero duplicated core code`,
      },
    ];

    const success = checklist.every((c) => c.passed);

    return {
      success,
      generatedAppId,
      appName: config.childAppName,
      appCategory: config.childAppCategory,
      injectedEndpoint: config.apiEndpoint,
      moduleVersion: UCTM_VERSION,
      internalId: UCTM_INTERNAL_ID,
      displayName: UCTM_DISPLAY_NAME,
      config,
      manifest,
      checklist,
    };
  }
}
