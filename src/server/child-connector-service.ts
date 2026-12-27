/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Child Tracking API Connector — Lightweight Server Service (M2-UCTC v1.1.0)
 * Command: M2-CMD-UNIVERSAL-CHILD-TRACKING-CONNECTOR-UPGRADE-009
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  ChildConnectorLocationPayload,
  ChildConnectorPublicState,
  ChildConnectorStorageAdapter,
  ChildConnectorTransportAdapter,
  M2ChildTrackingConnector,
  OsLocationPermissionState,
  RemoteFatherCommandInput,
  RemoteFatherCommandResult,
  createConnectorIdentityAdapter,
  parseOfficialM2ConfigJson,
  validateMasterHttpsEndpoint,
} from '../packages/m2-universal-child-tracking/child-connector';

function createTempFileStorageAdapter(filePath: string): ChildConnectorStorageAdapter {
  const memory = new Map<string, string>();
  const readFileMap = (): Record<string, string> => {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed as Record<string, string>;
        }
      }
    } catch {
      // Ignore corrupt temp cache
    }
    return {};
  };

  return {
    getItem(key: string): string | null {
      if (memory.has(key)) return memory.get(key)!;
      const disk = readFileMap();
      if (key in disk) {
        memory.set(key, disk[key]);
        return disk[key];
      }
      return null;
    },
    setItem(key: string, value: string): void {
      memory.set(key, value);
      try {
        const disk = readFileMap();
        disk[key] = value;
        fs.writeFileSync(filePath, JSON.stringify(disk, null, 2), { encoding: 'utf8', mode: 0o600 });
      } catch {
        // Fallback safely to memory
      }
    },
    removeItem(key: string): void {
      memory.delete(key);
      try {
        const disk = readFileMap();
        delete disk[key];
        fs.writeFileSync(filePath, JSON.stringify(disk, null, 2), { encoding: 'utf8', mode: 0o600 });
      } catch {
        // Ignore
      }
    },
  };
}

export class ServerChildConnectorService {
  private static instance: ServerChildConnectorService | null = null;
  private connector: M2ChildTrackingConnector;

  private constructor(options?: {
    storage?: ChildConnectorStorageAdapter;
    transport?: ChildConnectorTransportAdapter;
  }) {
    const stateFile = path.join(os.tmpdir(), 'm2-schools-child-connector-v2.json');
    this.connector = new M2ChildTrackingConnector({
      identityAdapter: createConnectorIdentityAdapter({
        appId: 'app-m2-schools-core',
        appName: 'M2 Schools',
        appCategory: 'education',
        appVersion: '2.0.0',
        platform: 'web',
        tenantId: 'global',
      }),
      storage: options?.storage || createTempFileStorageAdapter(stateFile),
      transport: options?.transport,
      requestTimeoutMs: 10000,
    });
  }

  public static getInstance(): ServerChildConnectorService {
    if (!ServerChildConnectorService.instance) {
      ServerChildConnectorService.instance = new ServerChildConnectorService();
    }
    return ServerChildConnectorService.instance;
  }

  public async getState(): Promise<ChildConnectorPublicState> {
    await this.connector.hydrate();
    return this.connector.getPublicState();
  }

  public validateEndpoint(url: string) {
    return validateMasterHttpsEndpoint(url);
  }

  public parseConfigJson(rawJson: string) {
    return parseOfficialM2ConfigJson(rawJson);
  }

  public async importConfig(rawJson: string): Promise<ChildConnectorPublicState> {
    return this.connector.importM2TrackingConfiguration(rawJson);
  }

  public async registerChildApp(endpointUrl?: string): Promise<ChildConnectorPublicState> {
    return this.connector.registerChildApp(endpointUrl);
  }

  public async validateRegistration(): Promise<ChildConnectorPublicState> {
    return this.connector.validateChildRegistration();
  }

  public async testConnection(endpointUrl?: string): Promise<ChildConnectorPublicState> {
    return this.connector.testConnection(endpointUrl);
  }

  public async connect(endpointUrl?: string): Promise<ChildConnectorPublicState> {
    return this.connector.connectToM2Master(endpointUrl);
  }

  public async saveConnection(endpointUrl: string): Promise<ChildConnectorPublicState> {
    return this.connector.saveConnection(endpointUrl);
  }

  public async sendHeartbeat(options?: {
    heartbeatId?: string;
    deviceStatus?: 'active' | 'idle' | 'low_battery';
    networkAvailable?: boolean;
  }): Promise<ChildConnectorPublicState> {
    return this.connector.sendHeartbeat(options);
  }

  public startHeartbeatService(): boolean {
    return this.connector.startHeartbeatService();
  }

  public stopHeartbeatService(): void {
    this.connector.stopHeartbeatService();
  }

  public async setHeartbeatInterval(intervalSeconds: number): Promise<ChildConnectorPublicState> {
    return this.connector.setHeartbeatIntervalSeconds(intervalSeconds);
  }

  public async handleRemoteCommand(command: RemoteFatherCommandInput): Promise<RemoteFatherCommandResult> {
    return this.connector.handleRemoteFatherCommand(command);
  }

  public async verifyGuardianPairing(verified = true): Promise<ChildConnectorPublicState> {
    return this.connector.verifyGuardianPairing(verified);
  }

  public async disconnect(reason?: string): Promise<ChildConnectorPublicState> {
    return this.connector.disconnect(reason);
  }

  public async revokeAuthorization(reason?: string): Promise<ChildConnectorPublicState> {
    return this.connector.revokeAuthorization(reason);
  }

  public async refreshToken(): Promise<ChildConnectorPublicState> {
    return this.connector.refreshAccessToken();
  }

  public async requestTrackingPermission(params: {
    actorName: string;
    consentGranted: boolean;
    osPermission?: OsLocationPermissionState;
  }): Promise<ChildConnectorPublicState> {
    return this.connector.requestTrackingPermission(params);
  }

  public async reportLocationUnavailable(reason?: string): Promise<ChildConnectorPublicState> {
    return this.connector.reportLocationUnavailable(reason);
  }

  public async setLocationConsent(granted: boolean, actorName: string): Promise<ChildConnectorPublicState> {
    if (granted) {
      return this.connector.grantExplicitLocationConsent(actorName);
    }
    return this.connector.revokeLocationConsent();
  }

  public async startAuthorizedTracking(): Promise<ChildConnectorPublicState> {
    return this.connector.startAuthorizedTracking();
  }

  public async stopTracking(): Promise<ChildConnectorPublicState> {
    return this.connector.stopTracking();
  }

  public async syncLocation(payload: ChildConnectorLocationPayload): Promise<ChildConnectorPublicState> {
    return this.connector.syncExplicitLocation(payload);
  }

  public async flushOfflineQueue(): Promise<{
    flushedCount: number;
    remainingCount: number;
    state: ChildConnectorPublicState;
  }> {
    const res = await this.connector.flushOfflineQueue();
    const state = this.connector.getPublicState();
    return { ...res, state };
  }
}
