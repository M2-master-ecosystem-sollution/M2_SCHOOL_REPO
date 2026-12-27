/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Connector — Standardized M2-UCTC v1.1.0 API Facade
 * Command: M2-CMD-UNIVERSAL-CHILD-TRACKING-CONNECTOR-UPGRADE-009
 * Father Dashboard Target: M2 AI MASTER v2.0
 * Canonical Father API Contract: 4.0.0-M2FT
 */

import {
  CANONICAL_FATHER_API_CONTRACT,
  ChildConnectorAppIdentity,
  ChildConnectorLocationPayload,
  ChildConnectorPublicState,
  ChildConnectorStorageAdapter,
  ChildConnectorTransportAdapter,
  DEFAULT_FATHER_API_IDENTIFIER,
  M2ChildTrackingConnector,
  OsLocationPermissionState,
  RemoteFatherCommandInput,
  RemoteFatherCommandResult,
  UCTC_PACKAGE_NAME,
  UCTC_PACKAGE_VERSION,
  createConnectorIdentityAdapter,
  createConnectorMemoryStorage,
} from './child-connector';

export interface M2UctcInitOptions {
  identity: Omit<
    ChildConnectorAppIdentity,
    'environment' | 'installationId' | 'deviceId' | 'apiIdentifier' | 'apiContractVersion' | 'capabilities'
  > & {
    environment?: ChildConnectorAppIdentity['environment'];
    installationId?: string;
    deviceId?: string;
    apiIdentifier?: string;
    apiContractVersion?: string;
    capabilities?: string[];
  };
  storage?: ChildConnectorStorageAdapter;
  transport?: ChildConnectorTransportAdapter;
  requestTimeoutMs?: number;
  heartbeatMaxRetries?: number;
}

export interface M2UctcClient {
  readonly packageName: typeof UCTC_PACKAGE_NAME;
  readonly packageVersion: typeof UCTC_PACKAGE_VERSION;
  readonly canonicalContract: typeof CANONICAL_FATHER_API_CONTRACT;
  readonly apiIdentifier: string;
  readonly connector: M2ChildTrackingConnector;
  initializeM2Tracking(): Promise<ChildConnectorPublicState>;
  importM2TrackingConfiguration(rawConfigJson: string): Promise<ChildConnectorPublicState>;
  registerChildApp(endpointUrl?: string): Promise<ChildConnectorPublicState>;
  validateChildRegistration(): Promise<ChildConnectorPublicState>;
  validateM2Connection(endpointUrl?: string): Promise<ChildConnectorPublicState>;
  connectToM2Master(endpointUrl?: string): Promise<ChildConnectorPublicState>;
  disconnectFromM2Master(reason?: string): Promise<ChildConnectorPublicState>;
  getM2ConnectionStatus(): Promise<ChildConnectorPublicState>;
  sendHeartbeat(options?: {
    heartbeatId?: string;
    deviceStatus?: 'active' | 'idle' | 'low_battery';
    networkAvailable?: boolean;
  }): Promise<ChildConnectorPublicState>;
  startHeartbeatService(): boolean;
  stopHeartbeatService(): void;
  setHeartbeatIntervalSeconds(intervalSeconds: number): Promise<ChildConnectorPublicState>;
  handleRemoteFatherCommand(command: RemoteFatherCommandInput): Promise<RemoteFatherCommandResult>;
  requestTrackingPermission(params: {
    actorName: string;
    consentGranted: boolean;
    osPermission?: OsLocationPermissionState;
  }): Promise<ChildConnectorPublicState>;
  reportLocationUnavailable(reason?: string): Promise<ChildConnectorPublicState>;
  startAuthorizedTracking(): Promise<ChildConnectorPublicState>;
  stopTracking(): Promise<ChildConnectorPublicState>;
  synchronizeTrackingData(payload?: ChildConnectorLocationPayload): Promise<ChildConnectorPublicState>;
  revokeM2Authorization(reason?: string): Promise<ChildConnectorPublicState>;
}

export function createM2UctcClient(options: M2UctcInitOptions): M2UctcClient {
  const connector = new M2ChildTrackingConnector({
    identityAdapter: createConnectorIdentityAdapter(options.identity),
    storage: options.storage || createConnectorMemoryStorage(),
    transport: options.transport,
    requestTimeoutMs: options.requestTimeoutMs ?? 10000,
    heartbeatMaxRetries: options.heartbeatMaxRetries ?? 2,
  });

  return {
    packageName: UCTC_PACKAGE_NAME,
    packageVersion: UCTC_PACKAGE_VERSION,
    canonicalContract: CANONICAL_FATHER_API_CONTRACT,
    apiIdentifier: options.identity.apiIdentifier || DEFAULT_FATHER_API_IDENTIFIER,
    connector,
    async initializeM2Tracking() {
      await connector.hydrate();
      return connector.getPublicState();
    },
    importM2TrackingConfiguration(rawConfigJson: string) {
      return connector.importM2TrackingConfiguration(rawConfigJson);
    },
    registerChildApp(endpointUrl?: string) {
      return connector.registerChildApp(endpointUrl);
    },
    validateChildRegistration() {
      return connector.validateChildRegistration();
    },
    validateM2Connection(endpointUrl?: string) {
      return connector.testConnection(endpointUrl);
    },
    connectToM2Master(endpointUrl?: string) {
      return connector.connectToM2Master(endpointUrl);
    },
    disconnectFromM2Master(reason?: string) {
      return connector.disconnect(reason);
    },
    async getM2ConnectionStatus() {
      await connector.hydrate();
      return connector.getPublicState();
    },
    sendHeartbeat(hbOptions) {
      return connector.sendHeartbeat(hbOptions);
    },
    startHeartbeatService() {
      return connector.startHeartbeatService();
    },
    stopHeartbeatService() {
      connector.stopHeartbeatService();
    },
    setHeartbeatIntervalSeconds(intervalSeconds: number) {
      return connector.setHeartbeatIntervalSeconds(intervalSeconds);
    },
    handleRemoteFatherCommand(command: RemoteFatherCommandInput) {
      return connector.handleRemoteFatherCommand(command);
    },
    requestTrackingPermission(params) {
      return connector.requestTrackingPermission(params);
    },
    reportLocationUnavailable(reason?: string) {
      return connector.reportLocationUnavailable(reason);
    },
    startAuthorizedTracking() {
      return connector.startAuthorizedTracking();
    },
    stopTracking() {
      return connector.stopTracking();
    },
    async synchronizeTrackingData(payload?: ChildConnectorLocationPayload) {
      if (payload) {
        return connector.syncExplicitLocation(payload);
      }
      await connector.flushOfflineQueue();
      return connector.getPublicState();
    },
    revokeM2Authorization(reason?: string) {
      return connector.revokeAuthorization(reason);
    },
  };
}

let activeClient: M2UctcClient | null = null;

function requireActiveClient(): M2UctcClient {
  if (!activeClient) {
    throw new Error('M2-UCTC is not initialized. Call initializeM2Tracking(options) first.');
  }
  return activeClient;
}

export async function initializeM2Tracking(options: M2UctcInitOptions): Promise<ChildConnectorPublicState> {
  if (activeClient) {
    activeClient.stopHeartbeatService();
  }
  activeClient = createM2UctcClient(options);
  return activeClient.initializeM2Tracking();
}

export function importM2TrackingConfiguration(rawConfigJson: string): Promise<ChildConnectorPublicState> {
  return requireActiveClient().importM2TrackingConfiguration(rawConfigJson);
}

export function registerChildApp(endpointUrl?: string): Promise<ChildConnectorPublicState> {
  return requireActiveClient().registerChildApp(endpointUrl);
}

export function validateChildRegistration(): Promise<ChildConnectorPublicState> {
  return requireActiveClient().validateChildRegistration();
}

export function validateM2Connection(endpointUrl?: string): Promise<ChildConnectorPublicState> {
  return requireActiveClient().validateM2Connection(endpointUrl);
}

export function connectToM2Master(endpointUrl?: string): Promise<ChildConnectorPublicState> {
  return requireActiveClient().connectToM2Master(endpointUrl);
}

export function disconnectFromM2Master(reason?: string): Promise<ChildConnectorPublicState> {
  return requireActiveClient().disconnectFromM2Master(reason);
}

export function getM2ConnectionStatus(): Promise<ChildConnectorPublicState> {
  return requireActiveClient().getM2ConnectionStatus();
}

export function sendHeartbeat(options?: {
  heartbeatId?: string;
  deviceStatus?: 'active' | 'idle' | 'low_battery';
  networkAvailable?: boolean;
}): Promise<ChildConnectorPublicState> {
  return requireActiveClient().sendHeartbeat(options);
}

export function startHeartbeatService(): boolean {
  return requireActiveClient().startHeartbeatService();
}

export function stopHeartbeatService(): void {
  requireActiveClient().stopHeartbeatService();
}

export function handleRemoteFatherCommand(command: RemoteFatherCommandInput): Promise<RemoteFatherCommandResult> {
  return requireActiveClient().handleRemoteFatherCommand(command);
}

export function requestTrackingPermission(params: {
  actorName: string;
  consentGranted: boolean;
  osPermission?: OsLocationPermissionState;
}): Promise<ChildConnectorPublicState> {
  return requireActiveClient().requestTrackingPermission(params);
}

export function reportLocationUnavailable(reason?: string): Promise<ChildConnectorPublicState> {
  return requireActiveClient().reportLocationUnavailable(reason);
}

export function startAuthorizedTracking(): Promise<ChildConnectorPublicState> {
  return requireActiveClient().startAuthorizedTracking();
}

export function stopTracking(): Promise<ChildConnectorPublicState> {
  return requireActiveClient().stopTracking();
}

export function synchronizeTrackingData(payload?: ChildConnectorLocationPayload): Promise<ChildConnectorPublicState> {
  return requireActiveClient().synchronizeTrackingData(payload);
}

export function revokeM2Authorization(reason?: string): Promise<ChildConnectorPublicState> {
  return requireActiveClient().revokeM2Authorization(reason);
}
