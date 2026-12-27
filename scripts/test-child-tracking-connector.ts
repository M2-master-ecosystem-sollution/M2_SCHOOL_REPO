/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Connector Automated Verification Suite
 * Command: M2-CMD-UNIVERSAL-CHILD-TRACKING-CONNECTOR-UPGRADE-009
 * Package: M2-UCTC v1.1.0 | Father Target: M2 AI MASTER v2.0 | Contract: 4.0.0-M2FT
 */

import fs from 'fs';
import path from 'path';
import { CoreApplicationEngine } from '../src/core/application-engine';
import { UserSession } from '../src/core/types';
import {
  CANONICAL_FATHER_API_CONTRACT,
  CHILD_CONNECTOR_COMMAND,
  CHILD_CONNECTOR_DISPLAY_NAME,
  CHILD_CONNECTOR_INTERNAL_ID,
  CHILD_CONNECTOR_VERSION,
  ChildConnectorHttpRequest,
  ChildConnectorHttpResponse,
  ChildConnectorTransportAdapter,
  DEFAULT_FATHER_API_IDENTIFIER,
  FATHER_DASHBOARD_TARGET,
  M2ChildTrackingConnector,
  UCTC_PACKAGE_NAME,
  UCTC_PACKAGE_VERSION,
  connectToM2Master,
  createConnectorIdentityAdapter,
  createConnectorMemoryStorage,
  disconnectFromM2Master,
  getM2ConnectionStatus,
  handleRemoteFatherCommand,
  importM2TrackingConfiguration,
  initializeM2Tracking,
  parseOfficialM2ConfigJson,
  registerChildApp,
  reportLocationUnavailable,
  requestTrackingPermission,
  revokeM2Authorization,
  sendHeartbeat,
  startAuthorizedTracking,
  startHeartbeatService,
  stopHeartbeatService,
  stopTracking,
  synchronizeTrackingData,
  validateChildRegistration,
  validateM2Connection,
  validateMasterHttpsEndpoint,
} from '../src/packages/m2-universal-child-tracking/index';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string, detail?: string): void {
  if (condition) {
    console.log(`✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`❌ FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

async function expectThrows(fn: () => Promise<unknown>, label: string): Promise<void> {
  try {
    await fn();
    assert(false, label, 'Expected promise to reject, but it resolved cleanly');
  } catch {
    assert(true, label);
  }
}

async function runSuite() {
  console.log('=============================================================================');
  console.log('M2-UCTC v1.1.0 VERIFICATION SUITE (FATHER v2.0 / CONTRACT 4.0.0-M2FT)');
  console.log('=============================================================================\n');

  // 1. Architecture & Registry Boundaries
  console.log('--- SECTION 1: Architecture, Registry & RBAC ---');
  assert(
    !fs.existsSync(path.resolve('src/modules/universal-child-tracking/UniversalChildTrackingModule.tsx')) &&
      !fs.existsSync(path.resolve('src/server/uctm-service.ts')),
    'Obsolete heavy child tracking hub files remain removed'
  );
  assert(
    !fs.existsSync(path.resolve('src/modules/app-tracking/AppTrackingModule.tsx')) &&
      !fs.existsSync(path.resolve('src/core/app-tracking-engine.ts')) &&
      fs.existsSync(path.resolve('src/modules/child-tracking-connector/ChildTrackingConnectorModule.tsx')) &&
      fs.existsSync(path.resolve('src/packages/m2-universal-child-tracking/m2-uctc.ts')),
    'Legacy App Tracking (MOD-09) files removed; M2-UCTC v1.1.0 facade and connector UI exist'
  );

  const core = CoreApplicationEngine.getInstance();
  const mod09 = core.moduleRegistry.getModule('MOD-09');
  const svc09 = core.moduleRegistry.getService('m2SuperAdminAppTrackingService');
  const mod14 = core.moduleRegistry.getModule('MOD-14');
  const svc14 = core.moduleRegistry.getService('m2ChildTrackingConnector');
  assert(
    !mod09 &&
      !svc09 &&
      core.moduleRegistry.getAllModules().length === 13 &&
      core.moduleRegistry.getAllServices().length === 16 &&
      mod14?.technicalName === CHILD_CONNECTOR_INTERNAL_ID &&
      mod14?.displayName === CHILD_CONNECTOR_DISPLAY_NAME &&
      mod14?.version === CHILD_CONNECTOR_VERSION &&
      svc14?.version === '2.0.0',
    'MOD-09 uninstalled cleanly; ONLY MOD-14 M2 Child Tracking v2.0.0 remains'
  );

  const superSession: UserSession = {
    id: 'usr-super',
    username: 'superadmin',
    fullName: 'Super Administrator',
    email: 'superadmin@m2schools.edu',
    role: 'super_admin',
    tenantId: 'system',
    allowedTenantIds: ['apex-high'],
  };
  const schoolAdminSession: UserSession = {
    id: 'usr-admin',
    username: 'schooladmin',
    fullName: 'School Administrator',
    email: 'schooladmin@m2schools.edu',
    role: 'school_admin',
    tenantId: 'apex-high',
    allowedTenantIds: ['apex-high'],
  };
  assert(
    core.permissionEngine.canAccessModule('MOD-14', superSession, 'apex-high') &&
      !core.permissionEngine.canAccessModule('MOD-14', schoolAdminSession, 'apex-high'),
    'MOD-14 remains strictly accessible only to Super Admin'
  );

  // 2. Config Import & URL Validation
  console.log('\n--- SECTION 2: Option A vs Option B Config & Dev-Preview Guard ---');
  assert(!validateMasterHttpsEndpoint('http://master.m2.example/api').valid, 'Rejects insecure http://');
  assert(!validateMasterHttpsEndpoint('{"apiContractVersion":"4.0.0-M2FT"}').valid, 'Rejects JSON in URL field');
  assert(
    validateMasterHttpsEndpoint('https://ais-dev-xqeeiapzh3at6tjduiiiky-20628825706.europe-west3.run.app/api').isDevelopmentPreviewUrl,
    'Flags development/preview hosts'
  );
  assert(!parseOfficialM2ConfigJson('https://master.m2.example/api').valid, 'Rejects URL inside Option B JSON importer');
  assert(
    !parseOfficialM2ConfigJson(JSON.stringify({ apiContractVersion: '4.0.0-M2FT', fatherApiEndpoint: 'https://master.m2.example/api', masterSecret: 'bad' })).valid,
    'Rejects forbidden secret fields in Config JSON'
  );

  // 3. Controlled Adapter Verification for All M2-UCTC v1.1.0 Flows
  console.log('\n--- SECTION 3: Registration, Handshake, Heartbeat, Location & Remote Lifecycle ---');
  let adapterMode:
    | 'unreachable'
    | 'bad_contract'
    | 'unauthorized'
    | 'approved'
    | 'offline_fail'
    | 'revoked_410' = 'unreachable';

  let heartbeatCalls = 0;
  const transmittedEventIds: string[] = [];
  const serverVerifiedTs = '2026-11-19T16:45:00.000Z';

  const mockTransport: ChildConnectorTransportAdapter = {
    async request<T = unknown>(req: ChildConnectorHttpRequest): Promise<ChildConnectorHttpResponse<T>> {
      const body = (req.body || {}) as Record<string, any>;
      const action = String(body.action || '');

      if (adapterMode === 'unreachable') {
        throw new Error('ECONNREFUSED: Remote M2 Master unreachable');
      }
      if (adapterMode === 'offline_fail') {
        return { ok: false, status: 503, latencyMs: 12, data: { error: 'Upstream unavailable' } as T };
      }
      if (adapterMode === 'revoked_410') {
        return { ok: false, status: 410, latencyMs: 8, data: { registrationRevoked: true, error: 'Registration permanently deleted' } as T };
      }
      if (adapterMode === 'unauthorized') {
        return { ok: false, status: 401, latencyMs: 9, data: { approved: false, authorizationRequired: true, error: 'Authorization required' } as T };
      }
      if (adapterMode === 'bad_contract') {
        return {
          ok: true,
          status: 200,
          latencyMs: 10,
          data: { approved: true, apiContractVersion: '3.0.0-LEGACY', registrationId: 'reg-old', accessToken: 'bad' } as T,
        };
      }

      if (action === 'heartbeat') heartbeatCalls++;
      if (action === 'sync_telemetry' && body.eventId) transmittedEventIds.push(String(body.eventId));

      return {
        ok: true,
        status: 200,
        latencyMs: 15,
        data: {
          approved: true,
          apiContractVersion: CANONICAL_FATHER_API_CONTRACT,
          apiIdentifier: DEFAULT_FATHER_API_IDENTIFIER,
          masterApiVersion: '4.0.0',
          serverTimestamp: serverVerifiedTs,
          registrationId: 'm2-reg-schools-v110',
          registeredAt: '2026-11-19T16:40:00.000Z',
          accessToken: 'm2_ft_v110_access_998877',
          refreshToken: 'm2_ft_v110_refresh_112233',
          expiresInSeconds: 900,
          trackingConfig: {
            syncIntervalSeconds: 30,
            heartbeatIntervalSeconds: 20,
            highAccuracyGps: true,
            retentionDays: 30,
          },
        } as T,
      };
    },
  };

  const memStorage = createConnectorMemoryStorage();
  const initState = await initializeM2Tracking({
    identity: {
      appId: 'app-m2-schools-core',
      appName: 'M2 Schools',
      appCategory: 'education',
      appVersion: '2.0.0',
      platform: 'web',
      tenantId: 'apex-high',
      familyId: 'fam-01',
    },
    storage: memStorage,
    transport: mockTransport,
    heartbeatMaxRetries: 1,
  });

  assert(
    initState.connectorPackage === UCTC_PACKAGE_NAME &&
      initState.connectorVersion === UCTC_PACKAGE_VERSION &&
      initState.fatherDashboardTarget === FATHER_DASHBOARD_TARGET &&
      initState.canonicalApiContract === CANONICAL_FATHER_API_CONTRACT &&
      initState.command === CHILD_CONNECTOR_COMMAND &&
      initState.canonicalStatus === 'NOT CONFIGURED' &&
      initState.trackingStatus === 'TRACKING INACTIVE',
    'Initialize reports M2-UCTC v1.1.0, Father v2.0, NOT CONFIGURED & TRACKING INACTIVE'
  );

  await importM2TrackingConfiguration(
    JSON.stringify({
      configId: 'cfg-prod',
      apiContractVersion: CANONICAL_FATHER_API_CONTRACT,
      apiIdentifier: DEFAULT_FATHER_API_IDENTIFIER,
      fatherApiEndpoint: 'https://master.m2.example/api/tracking',
      environment: 'production',
      heartbeatIntervalSeconds: 20,
    })
  );

  // Test bad contract & unauthorized
  adapterMode = 'bad_contract';
  const badContract = await validateM2Connection();
  assert(badContract.canonicalStatus === 'CONNECTION FAILED', 'Rejects incompatible 3.0.0-LEGACY contract with CONNECTION FAILED');

  adapterMode = 'unauthorized';
  const unauth = await connectToM2Master();
  assert(unauth.canonicalStatus === 'AUTHORIZATION REQUIRED', 'HTTP 401/403 maps cleanly to AUTHORIZATION REQUIRED');

  // Test Registration + Validation + Handshake
  adapterMode = 'approved';
  const regState = await registerChildApp();
  assert(
    regState.isRegistered &&
      regState.registrationId === 'm2-reg-schools-v110' &&
      regState.identity.capabilities.includes('remote_disconnect') &&
      regState.identity.capabilities.includes('heartbeat'),
    'Child App registers full v1.1.0 identity & capabilities'
  );

  const validatedReg = await validateChildRegistration();
  assert(Boolean(validatedReg.lastRegistrationValidatedAt), 'validateChildRegistration confirms active registration with M2 Master');

  await expectThrows(() => registerChildApp(), 'Prevents duplicate installation registration while active');

  const conn = await connectToM2Master();
  assert(
    conn.canonicalStatus === 'ONLINE' &&
      conn.trackingStatus === 'TRACKING INACTIVE' &&
      conn.lastOnlineAt === serverVerifiedTs,
    'Authenticated handshake enters ONLINE while keeping GPS strictly TRACKING INACTIVE'
  );

  // Heartbeat Transmission (Independent of GPS!) + Duplicate Protection
  const hbStarted = startHeartbeatService();
  assert(hbStarted && (await getM2ConnectionStatus()).heartbeatRunning, 'Automatic heartbeat service starts cleanly');

  const beforeHb = heartbeatCalls;
  const hb1 = await sendHeartbeat({ heartbeatId: 'hb-dedup-001' });
  const hb2 = await sendHeartbeat({ heartbeatId: 'hb-dedup-001' }); // duplicate ID suppressed
  assert(
    heartbeatCalls === beforeHb + 1 &&
      hb1.lastHeartbeatAt === serverVerifiedTs &&
      hb1.lastOnlineAt === serverVerifiedTs &&
      hb1.heartbeatCount === 1 &&
      hb2.heartbeatCount === 1,
    'Heartbeat sends independent of GPS, stores server-verified lastOnlineAt, and blocks duplicate heartbeatId'
  );

  // Consent + Location Permission + Sync + Offline Recovery + Location Unavailable
  await expectThrows(
    () => requestTrackingPermission({ actorName: 'Super Admin', consentGranted: true, osPermission: 'denied' }),
    'Blocks tracking activation when OS location permission is denied'
  );

  await requestTrackingPermission({ actorName: 'Super Admin', consentGranted: true, osPermission: 'granted' });
  const activeTracking = await startAuthorizedTracking();
  assert(activeTracking.trackingStatus === 'TRACKING ACTIVE', 'startAuthorizedTracking switches trackingStatus to TRACKING ACTIVE');

  // Offline detection during telemetry & heartbeat -> OFFLINE
  adapterMode = 'offline_fail';
  const offlineQueued = await synchronizeTrackingData({
    eventId: 'evt-v110-1',
    latitude: 9.0765,
    longitude: 7.3986,
    accuracyMeters: 12,
    capturedAt: new Date().toISOString(),
    source: 'browser_geolocation',
  });
  const hbOffline = await sendHeartbeat({ heartbeatId: 'hb-off-1' });
  assert(
    offlineQueued.offlineQueueCount === 1 && hbOffline.canonicalStatus === 'OFFLINE' && !hbOffline.networkAvailable,
    'Retries exhausted -> marks OFFLINE and queues telemetry cleanly'
  );

  // Recovery sync when network/Father comes back online
  adapterMode = 'approved';
  const recovered = await sendHeartbeat({ heartbeatId: 'hb-recover-1' });
  assert(
    recovered.canonicalStatus === 'ONLINE' &&
      recovered.networkAvailable &&
      recovered.offlineQueueCount === 0 &&
      transmittedEventIds.includes('evt-v110-1') &&
      Boolean(recovered.lastKnownLocation),
    'Network recovery via heartbeat transitions OFFLINE -> ONLINE and flushes queued location telemetry'
  );

  // Duplicate telemetry protection
  const prevSyncedCount = transmittedEventIds.length;
  await synchronizeTrackingData({
    eventId: 'evt-v110-1',
    latitude: 9.0765,
    longitude: 7.3986,
    accuracyMeters: 12,
    capturedAt: new Date().toISOString(),
    source: 'browser_geolocation',
  });
  assert(transmittedEventIds.length === prevSyncedCount, 'Duplicate telemetry eventId safely ignored');

  // Explicit LAST KNOWN LOCATION / LOCATION UNAVAILABLE reporting (never fabricating live coordinates)
  const locUnavail = await reportLocationUnavailable('GPS signal obstructed indoors');
  assert(
    locUnavail.locationAvailability === 'LAST KNOWN LOCATION' && locUnavail.locationSyncStatus === 'LOCATION UNAVAILABLE',
    'Reports explicit LAST KNOWN LOCATION / LOCATION UNAVAILABLE instead of fabricating live GPS'
  );

  // Remote Command Security: Unauthenticated / Replay / Target Mismatch / Expired rejected
  await expectThrows(
    () =>
      handleRemoteFatherCommand({
        commandId: 'cmd-unauth-1',
        command: 'DISCONNECT',
        issuedAt: new Date().toISOString(),
        targetAppId: 'app-m2-schools-core',
      }),
    'Rejects unauthenticated remote DISCONNECT command'
  );
  await expectThrows(
    () =>
      handleRemoteFatherCommand({
        commandId: 'cmd-stale-1',
        command: 'DISCONNECT',
        issuedAt: '2025-01-01T00:00:00.000Z',
        targetAppId: 'app-m2-schools-core',
        commandSignature: 'sig_valid_master_123456',
      }),
    'Rejects expired remote command timestamp'
  );
  await expectThrows(
    () =>
      handleRemoteFatherCommand({
        commandId: 'cmd-wrong-app-1',
        command: 'DISCONNECT',
        issuedAt: new Date().toISOString(),
        targetAppId: 'app-m2-hotels',
        commandSignature: 'sig_valid_master_123456',
      }),
    'Blocks cross-app impersonation on remote command targetAppId'
  );

  // Remote Command A: Authenticated DISCONNECT (preserves registration + consent, halts GPS & heartbeat)
  const discRes = await handleRemoteFatherCommand({
    commandId: 'cmd-disc-001',
    command: 'DISCONNECT',
    issuedAt: new Date().toISOString(),
    targetAppId: 'app-m2-schools-core',
    registrationId: 'm2-reg-schools-v110',
    apiIdentifier: DEFAULT_FATHER_API_IDENTIFIER,
    apiContractVersion: CANONICAL_FATHER_API_CONTRACT,
    commandSignature: 'sig_valid_master_123456',
    reason: 'Operator initiated remote disconnect',
  });
  assert(
    discRes.accepted &&
      discRes.state.canonicalStatus === 'DISCONNECTED' &&
      discRes.state.trackingStatus === 'TRACKING INACTIVE' &&
      !discRes.state.heartbeatRunning &&
      !discRes.state.tokenSummary.hasAccessToken &&
      discRes.state.isRegistered &&
      discRes.state.explicitLocationConsent,
    'Remote DISCONNECT halts tracking & heartbeat, clears tokens, preserves registration & consent, sets DISCONNECTED'
  );

  // Replay Attack check: reusing same commandId rejected
  await expectThrows(
    () =>
      handleRemoteFatherCommand({
        commandId: 'cmd-disc-001',
        command: 'DISCONNECT',
        issuedAt: new Date().toISOString(),
        targetAppId: 'app-m2-schools-core',
        commandSignature: 'sig_valid_master_123456',
      }),
    'Blocks replay of previously executed remote commandId'
  );

  // Remote Command B: Authenticated RECONNECT (reauthenticates + starts heartbeat, keeps GPS INACTIVE)
  const reconnRes = await handleRemoteFatherCommand({
    commandId: 'cmd-reconn-001',
    command: 'RECONNECT',
    issuedAt: new Date().toISOString(),
    targetAppId: 'app-m2-schools-core',
    registrationId: 'm2-reg-schools-v110',
    apiIdentifier: DEFAULT_FATHER_API_IDENTIFIER,
    apiContractVersion: CANONICAL_FATHER_API_CONTRACT,
    commandSignature: 'sig_valid_master_123456',
  });
  assert(
    reconnRes.accepted &&
      reconnRes.state.canonicalStatus === 'ONLINE' &&
      reconnRes.state.trackingStatus === 'TRACKING INACTIVE' &&
      reconnRes.state.heartbeatRunning,
    'Remote RECONNECT reauthenticates cleanly, starts heartbeat, and NEVER auto-restarts GPS tracking'
  );

  // Consent revocation immediate stop check
  await startAuthorizedTracking();
  const revConsent = await requestTrackingPermission({ actorName: 'Admin', consentGranted: false });
  assert(revConsent.trackingStatus === 'TRACKING INACTIVE', 'Revoking consent halts GPS tracking immediately');

  // Remote Command C: Authenticated DELETE_CONNECTION / DEREGISTER
  const delRes = await handleRemoteFatherCommand({
    commandId: 'cmd-delete-001',
    command: 'DELETE_CONNECTION',
    issuedAt: new Date().toISOString(),
    targetAppId: 'app-m2-schools-core',
    registrationId: 'm2-reg-schools-v110',
    commandSignature: 'sig_valid_master_123456',
    reason: 'Removed from M2 AI Master Dashboard',
  });
  assert(
    delRes.accepted &&
      delRes.state.canonicalStatus === 'REGISTRATION REVOKED' &&
      delRes.state.registrationRevoked &&
      !delRes.state.isRegistered &&
      !delRes.state.heartbeatRunning &&
      !delRes.state.tokenSummary.hasAccessToken &&
      delRes.state.offlineQueueCount === 0,
    'Remote DELETE_CONNECTION clears credentials/queue, stops heartbeat, and marks REGISTRATION REVOKED'
  );

  // Cannot reconnect or send heartbeat once REGISTRATION REVOKED
  await expectThrows(() => connectToM2Master(), 'Rejects direct connectToM2Master while REGISTRATION REVOKED');
  await expectThrows(() => sendHeartbeat(), 'Rejects heartbeat while REGISTRATION REVOKED');
  await expectThrows(
    () =>
      handleRemoteFatherCommand({
        commandId: 'cmd-reconn-after-del',
        command: 'RECONNECT',
        issuedAt: new Date().toISOString(),
        targetAppId: 'app-m2-schools-core',
        commandSignature: 'sig_valid_master_123456',
      }),
    'Rejects remote RECONNECT after permanent registration deletion'
  );

  // Fresh registration succeeds after revocation
  const freshReg = await registerChildApp('https://master.m2.example/api/tracking');
  assert(freshReg.isRegistered && !freshReg.registrationRevoked, 'Fresh registration clears REGISTRATION REVOKED cleanly');
  stopHeartbeatService();

  // Tenant isolation check
  await connectToM2Master();
  await requestTrackingPermission({ actorName: 'Admin', consentGranted: true, osPermission: 'granted' });
  await expectThrows(
    () =>
      synchronizeTrackingData({
        latitude: 9.0,
        longitude: 7.4,
        accuracyMeters: 10,
        capturedAt: new Date().toISOString(),
        source: 'browser_geolocation',
        tenantId: 'unauthorized-tenant',
      }),
    'Blocks cross-tenant telemetry injection'
  );

  await disconnectFromM2Master('Cleanup');
  await stopTracking();
  await revokeM2Authorization('Test complete');

  // 4. Live HTTP API Checks (Port 3000)
  console.log('\n--- SECTION 4: Live HTTP Server Endpoints (Port 3000) ---');
  const baseUrl = 'http://127.0.0.1:3000';
  let serverReachable = false;
  try {
    const health = await fetch(`${baseUrl}/api/health`);
    serverReachable = health.ok;
  } catch {
    serverReachable = false;
  }

  if (!serverReachable) {
    console.warn('⚠️ Server on port 3000 not reachable; skipping live HTTP checks.');
  } else {
    const loginWithRole = async (identifier: string, password: string) => {
      const csrfRes = await fetch(`${baseUrl}/api/auth/csrf`);
      const csrfCookies = csrfRes.headers.getSetCookie ? csrfRes.headers.getSetCookie() : [];
      const csrfData = await csrfRes.json();
      const csrfToken = csrfData.csrfToken;
      const csrfJar = csrfCookies.map((c) => c.split(';')[0]).join('; ');

      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: csrfJar,
          'X-CSRF-Token': csrfToken,
        },
        body: JSON.stringify({ identifier, password }),
      });
      const loginCookies = loginRes.headers.getSetCookie ? loginRes.headers.getSetCookie() : [];
      const allCookies = [...csrfCookies, ...loginCookies].map((c) => c.split(';')[0]).join('; ');
      return { status: loginRes.status, cookieJar: allCookies, csrfToken };
    };

    const superAuth = await loginWithRole('superadmin', '12345');
    const cookieJar = superAuth.cookieJar;
    const csrfToken = superAuth.csrfToken;

    const stateRes = await fetch(`${baseUrl}/api/child-connector/state`, {
      headers: { Cookie: cookieJar },
    });
    const stateJson = await stateRes.json();
    assert(
      stateRes.status === 200 &&
        stateJson.state?.connectorVersion === '1.1.0' &&
        stateJson.state?.canonicalApiContract === '4.0.0-M2FT' &&
        stateJson.state?.fatherDashboardTarget === 'v2.0',
      'Live GET /api/child-connector/state returns M2-UCTC v1.1.0 / Father v2.0 metadata'
    );

    const hbBlocked = await fetch(`${baseUrl}/api/child-connector/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieJar, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({}),
    });
    assert(hbBlocked.status === 400, 'Live POST /api/child-connector/heartbeat rejects unauthenticated heartbeat with 400');

    const unavailRes = await fetch(`${baseUrl}/api/child-connector/tracking/location-unavailable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieJar, 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ reason: 'Hardware GPS disabled' }),
    });
    const unavailJson = await unavailRes.json();
    assert(
      unavailRes.status === 200 && unavailJson.state?.locationAvailability === 'LOCATION UNAVAILABLE',
      'Live POST /api/child-connector/tracking/location-unavailable updates state honestly'
    );

    const remoteUnauth = await fetch(`${baseUrl}/api/child-connector/remote-command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commandId: 'x', command: 'DISCONNECT', targetAppId: 'app-m2-schools-core' }),
    });
    assert(remoteUnauth.status === 401, 'Live POST /api/child-connector/remote-command rejects unauthenticated requests with 401');

    const remoteDel = await fetch(`${baseUrl}/api/child-connector/remote-command`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-M2-Command-Signature': 'sig_live_test_master_command_009',
      },
      body: JSON.stringify({
        commandId: `cmd-live-del-${Date.now()}`,
        command: 'DELETE_CONNECTION',
        issuedAt: new Date().toISOString(),
        targetAppId: 'app-m2-schools-core',
        apiIdentifier: DEFAULT_FATHER_API_IDENTIFIER,
        apiContractVersion: CANONICAL_FATHER_API_CONTRACT,
        reason: 'Live remote deregistration test',
      }),
    });
    const remoteDelJson = await remoteDel.json();
    assert(
      remoteDel.status === 200 && remoteDelJson.state?.canonicalStatus === 'REGISTRATION REVOKED',
      'Live POST /api/child-connector/remote-command executes signed DELETE_CONNECTION cleanly -> REGISTRATION REVOKED'
    );

    const schoolAuth = await loginWithRole('schooladmin', '12345');
    const schoolDenied = await fetch(`${baseUrl}/api/child-connector/state`, {
      headers: { Cookie: schoolAuth.cookieJar },
    });
    assert(schoolDenied.status === 403, 'Non-Super-Admin denied with HTTP 403 on /api/child-connector/state');

    const oldUctmRes = await fetch(`${baseUrl}/api/uctm/health`, {
      headers: { Cookie: cookieJar },
    });
    assert(oldUctmRes.status === 404, 'Removed /api/uctm/health endpoint returns HTTP 404');

    const oldAppTrackingRes = await fetch(`${baseUrl}/api/tracking/overview`, {
      headers: { Cookie: cookieJar },
    });
    assert(oldAppTrackingRes.status === 404, 'Uninstalled MOD-09 /api/tracking/overview endpoint returns HTTP 404');
  }

  console.log('\n=============================================================================');
  console.log(`VERIFICATION SUMMARY: ${passed} / ${passed + failed} TESTS PASSED`);
  console.log('=============================================================================');
  if (failed > 0) process.exit(1);
}

runSuite().catch((err) => {
  console.error('Fatal suite failure:', err);
  process.exit(1);
});
