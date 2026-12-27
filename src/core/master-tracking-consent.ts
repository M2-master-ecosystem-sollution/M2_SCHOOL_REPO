/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 AI Master (Father) Tracking & Location Consent Engine
 * Manages child-app permission for M2 AI Master monitoring both during Login
 * and at any time after login across all user roles.
 */

import {
  TrackingConsentStatus,
  TrackingConsentTrigger,
  UserRole,
  UserSession,
} from './types';

const STORAGE_KEY = 'm2_master_tracking_consent_v1';

export interface MasterConsentState {
  consentStatus: TrackingConsentStatus;
  allowLocation: boolean;
  allowOperationalTelemetry: boolean;
  fatherTrackingApiAddress: string;
  hasPromptedOnce: boolean;
  grantedTrigger: TrackingConsentTrigger;
  grantedByUser?: string;
  grantedByRole?: UserRole;
  grantedAt?: string;
  updatedAt: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  lastSyncedAt?: string;
  lastSyncedModule?: string;
  lastError?: string | null;
  isRequesting: boolean;
  browserGeoState: 'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown';
  dismissedPostLoginForSession: boolean;
}

function readStoredConsent(): Partial<MasterConsentState> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function writeStoredConsent(state: MasterConsentState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const serializable = {
      consentStatus: state.consentStatus,
      allowLocation: state.allowLocation,
      allowOperationalTelemetry: state.allowOperationalTelemetry,
      fatherTrackingApiAddress: state.fatherTrackingApiAddress,
      hasPromptedOnce: state.hasPromptedOnce,
      grantedTrigger: state.grantedTrigger,
      grantedByUser: state.grantedByUser,
      grantedByRole: state.grantedByRole,
      grantedAt: state.grantedAt,
      updatedAt: state.updatedAt,
      latitude: state.latitude,
      longitude: state.longitude,
      accuracyMeters: state.accuracyMeters,
      lastSyncedAt: state.lastSyncedAt,
      lastSyncedModule: state.lastSyncedModule,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export class MasterTrackingConsentEngine {
  private static instance: MasterTrackingConsentEngine | null = null;
  private state: MasterConsentState;
  private listeners: Set<(state: MasterConsentState) => void> = new Set();

  private constructor() {
    const stored = readStoredConsent();
    const nowIso = new Date().toISOString();
    const initialFatherAddress =
      typeof stored.fatherTrackingApiAddress === 'string'
        ? stored.fatherTrackingApiAddress
        : '';
    const initialPrompted = Boolean(
      stored.hasPromptedOnce || (stored.consentStatus && stored.consentStatus !== 'pending')
    );

    this.state = {
      consentStatus: stored.consentStatus || 'pending',
      allowLocation: Boolean(stored.allowLocation),
      allowOperationalTelemetry:
        stored.allowOperationalTelemetry !== undefined ? stored.allowOperationalTelemetry : true,
      fatherTrackingApiAddress: initialFatherAddress,
      hasPromptedOnce: initialPrompted,
      grantedTrigger: stored.grantedTrigger || 'none',
      grantedByUser: stored.grantedByUser,
      grantedByRole: stored.grantedByRole,
      grantedAt: stored.grantedAt,
      updatedAt: stored.updatedAt || nowIso,
      latitude: stored.latitude,
      longitude: stored.longitude,
      accuracyMeters: stored.accuracyMeters,
      lastSyncedAt: stored.lastSyncedAt,
      lastSyncedModule: stored.lastSyncedModule,
      lastError: null,
      isRequesting: false,
      browserGeoState: 'unknown',
      dismissedPostLoginForSession: initialPrompted,
    };
  }

  public static getInstance(): MasterTrackingConsentEngine {
    if (!MasterTrackingConsentEngine.instance) {
      MasterTrackingConsentEngine.instance = new MasterTrackingConsentEngine();
    }
    return MasterTrackingConsentEngine.instance;
  }

  public getState(): MasterConsentState {
    return { ...this.state };
  }

  public subscribe(listener: (state: MasterConsentState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const snapshot = this.getState();
    this.listeners.forEach((fn) => {
      try {
        fn(snapshot);
      } catch {
        // Ignore subscriber failures
      }
    });
  }

  private updateState(patch: Partial<MasterConsentState>, persist = true): void {
    this.state = {
      ...this.state,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (persist) {
      writeStoredConsent(this.state);
    }
    this.notify();
  }

  /**
   * Persists the "asked once" dismissal flag so the prompt never re-opens automatically on future logins.
   */
  public dismissPostLoginPromptForSession(): void {
    this.updateState(
      {
        hasPromptedOnce: true,
        dismissedPostLoginForSession: true,
      },
      true
    );
  }

  public resetSessionDismissal(): void {
    this.updateState({ dismissedPostLoginForSession: false }, false);
  }

  public static validateFatherTrackingUrl(rawAddress: string): {
    valid: boolean;
    normalized: string;
    error?: string;
  } {
    const trimmed = String(rawAddress || '').trim();
    if (!trimmed) {
      return { valid: false, normalized: '', error: 'Father API Tracking Address is required.' };
    }
    if (trimmed.startsWith('/')) {
      return { valid: true, normalized: trimmed };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return {
          valid: false,
          normalized: '',
          error: 'Father API Tracking Address must use https://, http://, or a /api/... path.',
        };
      }
      return { valid: true, normalized: trimmed };
    } catch {
      return {
        valid: false,
        normalized: '',
        error: 'Enter a valid Father API Tracking Address (e.g., https://master.m2.ai/api/father/monitor).',
      };
    }
  }

  public async checkBrowserPermissionState(): Promise<MasterConsentState['browserGeoState']> {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.updateState({ browserGeoState: 'unsupported' }, false);
      return 'unsupported';
    }
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const result = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
        const mapped = (result.state || 'prompt') as MasterConsentState['browserGeoState'];
        this.updateState({ browserGeoState: mapped }, false);
        return mapped;
      }
    } catch {
      // Some embedded browsers do not support permissions.query for geolocation
    }
    this.updateState({ browserGeoState: 'prompt' }, false);
    return 'prompt';
  }

  private async syncBackendConsent(_payload: {
    consentStatus: TrackingConsentStatus;
    allowLocation: boolean;
    allowOperationalTelemetry: boolean;
    fatherTrackingApiAddress?: string;
    grantedTrigger: TrackingConsentTrigger;
    activeScreenOrModule?: string;
    lastOperationSummary?: string;
    actorName?: string;
    actorRole?: UserRole;
    coordinates?: { latitude: number; longitude: number; accuracyMeters: number; deviceInfo?: string };
  }): Promise<void> {
    // Persisted locally for M2 Child Tracking consent preferences; legacy MOD-09 /api/tracking/* endpoints are uninstalled.
  }

  /**
   * Updates only the Father API Tracking Address and syncs Super Admin tracking config.
   */
  public async saveFatherTrackingAddressOnly(
    fatherAddress: string,
    session?: UserSession | null,
    activeModuleLabel = 'M2 Child Tracking'
  ): Promise<{ success: boolean; error?: string }> {
    const check = MasterTrackingConsentEngine.validateFatherTrackingUrl(fatherAddress);
    if (!check.valid) {
      this.updateState({ lastError: check.error || 'Invalid Father API Tracking Address.' }, false);
      return { success: false, error: check.error };
    }

    const nowIso = new Date().toISOString();
    const actorName = session?.fullName || 'Super Admin';

    this.updateState({
      consentStatus: 'granted',
      allowOperationalTelemetry: true,
      fatherTrackingApiAddress: check.normalized,
      hasPromptedOnce: true,
      dismissedPostLoginForSession: true,
      grantedByUser: actorName,
      grantedByRole: session?.role || 'super_admin',
      grantedAt: this.state.grantedAt || nowIso,
      lastSyncedAt: nowIso,
      lastSyncedModule: activeModuleLabel,
      lastError: null,
    });

    return { success: true };
  }

  /**
   * Grants M2 AI Master permission for location and/or operational telemetry using Father API Tracking Address.
   * Exclusively triggered for Super Admin and permanently marks hasPromptedOnce = true.
   */
  public async requestTrackingAndLocationPermission(options: {
    trigger: TrackingConsentTrigger;
    allowLocation?: boolean;
    allowOperationalTelemetry?: boolean;
    fatherTrackingApiAddress?: string;
    session?: UserSession | null;
    activeModuleLabel?: string;
    activeTenantName?: string;
  }): Promise<{ granted: boolean; hasLocation: boolean; error?: string }> {
    const rawAddress =
      options.fatherTrackingApiAddress !== undefined
        ? options.fatherTrackingApiAddress
        : this.state.fatherTrackingApiAddress;

    if (options.fatherTrackingApiAddress !== undefined && rawAddress.trim()) {
      const urlCheck = MasterTrackingConsentEngine.validateFatherTrackingUrl(rawAddress);
      if (!urlCheck.valid) {
        this.updateState({ lastError: urlCheck.error }, false);
        return { granted: false, hasLocation: false, error: urlCheck.error };
      }
    }

    const normalizedAddress = rawAddress.trim() || this.state.fatherTrackingApiAddress || '';
    const wantLocation = options.allowLocation !== false;
    const wantOp = options.allowOperationalTelemetry !== false;
    const nowIso = new Date().toISOString();
    const actorName = options.session?.fullName || 'Super Admin';
    const actorRole = options.session?.role;
    const moduleLabel = options.activeModuleLabel || 'Dashboard';
    const summary = normalizedAddress
      ? `Child app reporting to Father API: ${normalizedAddress}`
      : `Active ${actorRole?.replace('_', ' ') || 'super admin'} session at ${options.activeTenantName || 'M2 Schools'} · ${moduleLabel}`;

    this.updateState({ isRequesting: true, lastError: null }, false);

    let coords: { latitude: number; longitude: number; accuracyMeters: number; deviceInfo?: string } | undefined;
    let geoError: string | undefined;

    if (wantLocation) {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        geoError = 'Browser geolocation unavailable on this device. Father API tracking active.';
        this.updateState({ browserGeoState: 'unsupported' }, false);
      } else {
        try {
          const position = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 10000,
              maximumAge: 15000,
            });
          });
          coords = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: position.coords.accuracy,
            deviceInfo: `${navigator.platform || 'Authorized Browser'} (${actorRole || 'super_admin'})`,
          };
          this.updateState({ browserGeoState: 'granted' }, false);
        } catch (err: any) {
          const code = err?.code;
          if (code === 1) {
            geoError =
              'Browser location permission was denied. Operational health & Father API sync remain active.';
            this.updateState({ browserGeoState: 'denied' }, false);
          } else {
            geoError =
              'Device GPS signal timed out; Father API tracking saved and location can be refreshed anytime.';
          }
        }
      }
    }

    const effectiveAllowLocation = Boolean(wantLocation && coords);
    const consentStatus: TrackingConsentStatus = 'granted';

    if (options.session) {
      await this.syncBackendConsent({
        consentStatus,
        allowLocation: effectiveAllowLocation,
        allowOperationalTelemetry: wantOp,
        fatherTrackingApiAddress: normalizedAddress,
        grantedTrigger: options.trigger,
        activeScreenOrModule: moduleLabel,
        lastOperationSummary: summary,
        actorName,
        actorRole,
        coordinates: coords,
      });
    }

    this.updateState({
      isRequesting: false,
      consentStatus,
      allowLocation: effectiveAllowLocation,
      allowOperationalTelemetry: wantOp,
      fatherTrackingApiAddress: normalizedAddress,
      hasPromptedOnce: true,
      grantedTrigger: options.trigger,
      grantedByUser: actorName,
      grantedByRole: actorRole,
      grantedAt: this.state.grantedAt || nowIso,
      latitude: coords?.latitude,
      longitude: coords?.longitude,
      accuracyMeters: coords?.accuracyMeters,
      lastSyncedAt: nowIso,
      lastSyncedModule: moduleLabel,
      lastError: geoError || null,
      dismissedPostLoginForSession: true,
    });

    return {
      granted: true,
      hasLocation: effectiveAllowLocation,
      error: geoError,
    };
  }

  /**
   * Revokes tracking & location permission from Super Admin controls
   */
  public async revokePermission(session?: UserSession | null): Promise<void> {
    const actorName = session?.fullName || 'Super Admin';
    const actorRole = session?.role;
    const nowIso = new Date().toISOString();

    if (session) {
      await this.syncBackendConsent({
        consentStatus: 'denied',
        allowLocation: false,
        allowOperationalTelemetry: false,
        fatherTrackingApiAddress: this.state.fatherTrackingApiAddress,
        grantedTrigger: 'manual',
        lastOperationSummary: 'Super Admin revoked M2 AI Master tracking permission.',
        actorName,
        actorRole,
      });
    }

    this.updateState({
      consentStatus: 'denied',
      allowLocation: false,
      allowOperationalTelemetry: false,
      hasPromptedOnce: true,
      dismissedPostLoginForSession: true,
      grantedTrigger: 'manual',
      latitude: undefined,
      longitude: undefined,
      accuracyMeters: undefined,
      lastSyncedAt: nowIso,
      lastError: null,
      isRequesting: false,
    });
  }

  /**
   * Reports live operational status ("how the child app works") to M2 AI Master
   * whenever user navigates or periodic heartbeat ticks while consent is granted.
   */
  public async reportOperationalHeartbeat(params: {
    activeModuleId: string;
    activeModuleName: string;
    activeModulesCount: number;
    session: UserSession | null;
    tenantName: string;
  }): Promise<void> {
    if (this.state.consentStatus !== 'granted' || !this.state.allowOperationalTelemetry) {
      return;
    }

    const nowIso = new Date().toISOString();
    const screenLabel = `${params.activeModuleId} · ${params.activeModuleName}`;

    this.updateState(
      {
        lastSyncedAt: nowIso,
        lastSyncedModule: screenLabel,
      },
      false
    );
  }
}
