/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component 1: Core Application Engine
 * Master Orchestrator for M2 Schools Architecture
 */

import { AuthenticationEngine } from './auth-engine';
import { DatabaseAbstractionLayer } from './database-layer';
import { CentralDataEngine } from './data-engine';
import { ModuleRegistryEngine } from './module-registry';
import { UserPermissionEngine } from './permission-engine';
import { MultiTenantEngine } from './tenant-engine';
import { VisibilityEngine } from './visibility-engine';
import { SecurityAuditEngine } from './audit-engine';
import { InstallationDeploymentEngine } from './lifecycle-engine';
import { UpdateManagementEngine } from './update-engine';
import { BackupRecoveryEngine } from './backup-engine';
import { UniversalReferenceGenerator } from './reference-engine';
import { UniversalConnectivityDriverEngine } from './connectivity-driver';
import { OfflineFirstEngine } from './offline-engine';
import { chatEngine } from './chat-engine';

export interface ArchitectureHealthReport {
  appName: string;
  version: string;
  architectureStatus: 'nominal' | 'degraded' | 'critical';
  initializedAt: string;
  activeTenantId: string;
  activeSchoolName: string;
  engines: {
    coreAppEngine: boolean;
    authEngine: boolean;
    tenantEngine: boolean;
    permissionEngine: boolean;
    dataEngine: boolean;
    moduleRegistryEngine: boolean;
    visibilityEngine: boolean;
    auditEngine: boolean;
    databaseLayer: boolean;
    deploymentEngine: boolean;
    updateEngine: boolean;
    backupEngine: boolean;
    referenceEngine: boolean;
    connectivityDriver: boolean;
    offlineEngine: boolean;
  };
  authoritativeModulesCount: number;
  installedModulesCount: number;
  uiCleanerActive: boolean;
  databaseReadyForRemote: boolean;
}

export class CoreApplicationEngine {
  private static instance: CoreApplicationEngine | null = null;
  private isBootstrapped: boolean = false;
  private bootTimestamp: string = '';

  // 12 Core Foundation Engines
  public tenantEngine: MultiTenantEngine;
  public authEngine: AuthenticationEngine;
  public permissionEngine: UserPermissionEngine;
  public dal: DatabaseAbstractionLayer;
  public dataEngine: CentralDataEngine;
  public moduleRegistry: ModuleRegistryEngine;
  public visibilityEngine: VisibilityEngine;
  public auditEngine: SecurityAuditEngine;
  public deploymentEngine: InstallationDeploymentEngine;
  public updateEngine: UpdateManagementEngine;
  public backupEngine: BackupRecoveryEngine;
  public referenceEngine: UniversalReferenceGenerator;
  public connectivityDriver: UniversalConnectivityDriverEngine;
  public offlineEngine: OfflineFirstEngine;

  private constructor() {
    this.tenantEngine = MultiTenantEngine.getInstance();
    this.authEngine = AuthenticationEngine.getInstance();
    this.permissionEngine = UserPermissionEngine.getInstance();
    this.dal = DatabaseAbstractionLayer.getInstance();
    this.dataEngine = CentralDataEngine.getInstance();
    this.moduleRegistry = ModuleRegistryEngine.getInstance();
    this.visibilityEngine = VisibilityEngine.getInstance();
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.deploymentEngine = InstallationDeploymentEngine.getInstance();
    this.updateEngine = UpdateManagementEngine.getInstance();
    this.backupEngine = BackupRecoveryEngine.getInstance();
    this.referenceEngine = UniversalReferenceGenerator.getInstance();
    this.connectivityDriver = UniversalConnectivityDriverEngine.getInstance();
    this.offlineEngine = OfflineFirstEngine.getInstance();

    this.bootstrap();
  }

  public static getInstance(): CoreApplicationEngine {
    if (!CoreApplicationEngine.instance) {
      CoreApplicationEngine.instance = new CoreApplicationEngine();
    }
    return CoreApplicationEngine.instance;
  }

  private bootstrap(): void {
    if (this.isBootstrapped) return;

    this.bootTimestamp = new Date().toISOString();
    const activeTenant = this.tenantEngine.getActiveTenant();

    // Warm tenant data in central data engine
    this.dataEngine.initializeTenantData(activeTenant.id);

    // Connect dynamic auth users directory to WhatsApp Chat Engine
    chatEngine.registerUserDirectoryProvider(() => this.authEngine.getAllRegisteredUsers());

    // Wire invisible background offline-first engine to current auth session
    this.offlineEngine.setSessionProvider(() => this.authEngine.getCurrentSession());
    void this.offlineEngine.ensureInitialized().then(() => {
      if (this.authEngine.getCurrentSession() && this.offlineEngine.isOnline()) {
        this.offlineEngine.scheduleFlush(500);
      }
    });

    // Silently resume pending background sync when a verified session becomes active
    this.authEngine.subscribe((session) => {
      if (session && this.offlineEngine.isOnline()) {
        this.offlineEngine.scheduleFlush(250);
      }
    });

    // Notify existing internal modules when background sync confirms server persistence
    this.offlineEngine.onSyncCompleted((summary, syncedOps) => {
      if (summary.synced > 0 || summary.conflictsResolved > 0) {
        const tenantIds = new Set(syncedOps.map((op) => op.tenantId));
        tenantIds.forEach((tid) => {
          this.connectivityDriver.dispatchSync({
            event: 'system:refresh_requested',
            sourceModule: 'SYSTEM',
            targetModules: ['MOD-01', 'MOD-02', 'MOD-03'],
            tenantId: tid,
            payload: { backgroundRecoveredCount: syncedOps.length },
          });
        });
      }
    });

    // Keep auth engine synced with active tenant & notify connectivity driver
    this.tenantEngine.subscribe((tenant) => {
      this.authEngine.switchTenantSession(tenant.id);
      this.dataEngine.initializeTenantData(tenant.id);
      if (this.authEngine.getCurrentSession() && this.offlineEngine.isOnline()) {
        this.offlineEngine.scheduleFlush(300);
      }
      this.connectivityDriver.dispatchSync({
        event: 'tenant:switched',
        sourceModule: 'SYSTEM',
        targetModules: ['MOD-01', 'MOD-02', 'MOD-03', 'MOD-05', 'MOD-08'],
        tenantId: tenant.id,
        payload: { tenantId: tenant.id },
      });
    });

    // Bridge CentralDataEngine mutations into Universal Connectivity Driver (0ms cross-module propagation)
    this.dataEngine.on('student:created', (payload) => {
      this.connectivityDriver.dispatchSync({
        event: 'student:created',
        sourceModule: 'MOD-04',
        targetModules: ['MOD-01', 'MOD-02', 'MOD-03', 'MOD-05'],
        tenantId: payload?.tenantId || activeTenant.id,
        payload,
      });
    });

    this.dataEngine.on('student:updated', (payload) => {
      this.connectivityDriver.dispatchSync({
        event: 'student:updated',
        sourceModule: 'MOD-02',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-05'],
        tenantId: payload?.tenantId || activeTenant.id,
        payload,
      });
    });

    this.dataEngine.on('student:deleted', (payload) => {
      this.connectivityDriver.dispatchSync({
        event: 'student:deleted',
        sourceModule: 'MOD-02',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-05'],
        tenantId: payload?.tenantId || activeTenant.id,
        payload,
      });
    });

    this.dataEngine.on('teacher:created', (payload) => {
      this.connectivityDriver.dispatchSync({
        event: 'teacher:created',
        sourceModule: 'MOD-08',
        targetModules: ['MOD-01', 'MOD-03', 'MOD-06'],
        tenantId: payload?.tenantId || activeTenant.id,
        payload,
      });
    });

    this.isBootstrapped = true;
  }

  public getHealthReport(): ArchitectureHealthReport {
    const activeTenant = this.tenantEngine.getActiveTenant();
    const allModules = this.moduleRegistry.getAllModules();
    const installed = this.moduleRegistry.getActiveInstalledModules();

    return {
      appName: 'M2 Schools',
      version: '1.0.0',
      architectureStatus: 'nominal',
      initializedAt: this.bootTimestamp,
      activeTenantId: activeTenant.id,
      activeSchoolName: activeTenant.name,
      engines: {
        coreAppEngine: this.isBootstrapped,
        authEngine: !!this.authEngine,
        tenantEngine: !!this.tenantEngine,
        permissionEngine: !!this.permissionEngine,
        dataEngine: !!this.dataEngine,
        moduleRegistryEngine: !!this.moduleRegistry,
        visibilityEngine: !!this.visibilityEngine,
        auditEngine: !!this.auditEngine,
        databaseLayer: !!this.dal,
        deploymentEngine: !!this.deploymentEngine,
        updateEngine: !!this.updateEngine,
        backupEngine: !!this.backupEngine,
        referenceEngine: !!this.referenceEngine,
        connectivityDriver: !!this.connectivityDriver,
        offlineEngine: !!this.offlineEngine,
      },
      authoritativeModulesCount: allModules.length,
      installedModulesCount: installed.length,
      uiCleanerActive: this.visibilityEngine.isCleanerActive(),
      databaseReadyForRemote: this.dal.getDriverStatus().readyForMigration,
    };
  }
}
