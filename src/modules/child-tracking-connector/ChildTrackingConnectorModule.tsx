/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 Universal Child Tracking Connector UI (M2-UCTC v1.1.0 / Father v2.0 / 4.0.0-M2FT / MOD-14)
 * Internal ID: m2ChildTrackingConnector
 * Display Name: M2 Child Tracking
 * Version: 2.0.0
 *
 * Lightweight Child Application connector UI displaying:
 * 1. Father API Address (Option A HTTPS URL vs Option B Config JSON)
 * 2. Child App Registration (+ clear REGISTRATION REVOKED alert state)
 * 3. API Connection Status (NOT CONFIGURED .. ONLINE / OFFLINE / DISCONNECTED / REGISTRATION REVOKED)
 * 4. Last Heartbeat & Automatic Heartbeat Service
 * 5. Last Synchronization & Server-Verified Last Online
 * 6. Location Permission Status & Location Availability
 * 7. Tracking Authorization Status (TRACKING INACTIVE / TRACKING ACTIVE)
 * 8. Disconnect / Reconnect / Revoke Controls
 * Secondary Collapsible Section: Advanced Diagnostics & Security Audit Trail.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer, useNestedTabBack, useScreenBackGuard } from '../../hooks/useGlobalBackHandler';
import {
  Activity,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  FileJson,
  KeyRound,
  Link2,
  Loader2,
  MapPin,
  Play,
  PlugZap,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Square,
  Unplug,
  Upload,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  CanonicalConnectionStatus,
  ChildConnectorPublicState,
  parseOfficialM2ConfigJson,
  validateMasterHttpsEndpoint,
} from '../../packages/m2-universal-child-tracking/child-connector';

function readCsrfCookie(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

const CANONICAL_STATUS_STYLES: Record<
  CanonicalConnectionStatus,
  { textClass: string; borderClass: string; bgClass: string; Icon: React.ElementType }
> = {
  'NOT CONFIGURED': {
    textClass: 'text-slate-300',
    borderClass: 'border-slate-700',
    bgClass: 'bg-slate-900/80',
    Icon: Unplug,
  },
  REGISTERED: {
    textClass: 'text-sky-300',
    borderClass: 'border-sky-500/40',
    bgClass: 'bg-sky-950/30',
    Icon: ShieldCheck,
  },
  CONNECTING: {
    textClass: 'text-amber-300',
    borderClass: 'border-amber-500/40',
    bgClass: 'bg-amber-950/30',
    Icon: Loader2,
  },
  CONNECTED: {
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/40',
    bgClass: 'bg-emerald-950/30',
    Icon: CheckCircle2,
  },
  ONLINE: {
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/50',
    bgClass: 'bg-emerald-950/40',
    Icon: Activity,
  },
  OFFLINE: {
    textClass: 'text-amber-300',
    borderClass: 'border-amber-500/40',
    bgClass: 'bg-amber-950/30',
    Icon: WifiOff,
  },
  DISCONNECTED: {
    textClass: 'text-slate-300',
    borderClass: 'border-slate-700',
    bgClass: 'bg-slate-900/80',
    Icon: Unplug,
  },
  'CONNECTION FAILED': {
    textClass: 'text-rose-300',
    borderClass: 'border-rose-500/40',
    bgClass: 'bg-rose-950/30',
    Icon: XCircle,
  },
  'AUTHORIZATION REQUIRED': {
    textClass: 'text-amber-300',
    borderClass: 'border-amber-500/50',
    bgClass: 'bg-amber-950/30',
    Icon: KeyRound,
  },
  'REGISTRATION REVOKED': {
    textClass: 'text-rose-200',
    borderClass: 'border-rose-500/60',
    bgClass: 'bg-rose-950/60',
    Icon: Ban,
  },
};

type ActiveAction =
  | 'import'
  | 'register'
  | 'validateReg'
  | 'validate'
  | 'connect'
  | 'save'
  | 'heartbeat'
  | 'hbToggle'
  | 'pairing'
  | 'permission'
  | 'start'
  | 'stop'
  | 'sync'
  | 'flush'
  | 'refresh'
  | 'disconnect'
  | 'reconnect'
  | 'revoke'
  | null;

export const ChildTrackingConnectorModule: React.FC = () => {
  const { userSession } = useM2Core();
  const [connectorState, setConnectorState] = useState<ChildConnectorPublicState | null>(null);
  const [configTab, setConfigTab] = useState<'endpoint_url' | 'config_json'>('endpoint_url');
  const [endpointInput, setEndpointInput] = useState('');
  const [configJsonInput, setConfigJsonInput] = useState('');
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [activeAction, setActiveAction] = useState<ActiveAction>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [statusOverride, setStatusOverride] = useState<CanonicalConnectionStatus | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  useNestedTabBack<'endpoint_url' | 'config_json'>({
    moduleId: 'MOD-14',
    activeTab: configTab,
    setActiveTab: setConfigTab,
    getTabLabel: (tab) => (tab === 'config_json' ? 'Config JSON' : 'HTTPS Endpoint'),
  });

  useBackLayer({
    id: 'mod14-diagnostics-drawer',
    priority: 'drawer',
    isOpen: showDiagnostics,
    onClose: () => setShowDiagnostics(false),
    label: 'Diagnostics & Audit',
  });

  useScreenBackGuard({
    moduleId: 'MOD-14',
    isTransactionPending: () => activeAction !== null,
  });

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/child-connector/state', {
        method: 'GET',
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data?.state) {
        setConnectorState(data.state);
        setEndpointInput(data.state.endpointUrl || data.state.savedEndpointUrl || '');
        if (data.state.configMethod === 'config_json') {
          setConfigTab('config_json');
        }
      } else {
        setFeedback({
          type: 'error',
          message: data?.error || 'Unable to load connector state.',
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        message: 'Failed to reach application backend for connector state.',
      });
    } finally {
      setIsLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  if (userSession?.role !== 'super_admin') {
    return (
      <section className="m2-glass-card rounded-xl border border-rose-500/30 p-6 max-w-2xl">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-white">Restricted Access</h2>
            <p className="text-sm text-slate-300">
              Restricted to Super Admin.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const urlValidation = endpointInput.trim() ? validateMasterHttpsEndpoint(endpointInput) : null;
  const jsonValidation = configJsonInput.trim() ? parseOfficialM2ConfigJson(configJsonInput) : null;

  const effectiveCanonicalStatus: CanonicalConnectionStatus =
    statusOverride || connectorState?.canonicalStatus || 'NOT CONFIGURED';
  const statusVisual = CANONICAL_STATUS_STYLES[effectiveCanonicalStatus] || CANONICAL_STATUS_STYLES['NOT CONFIGURED'];
  const StatusIcon = statusVisual.Icon;
  const isBusy = activeAction !== null;

  const steps = connectorState?.authorizationSteps || {
    childAppRegistered: false,
    fatherApiValidated: false,
    childAppAuthenticated: false,
    guardianPairingVerified: true,
    explicitConsentGranted: false,
    osPermissionGranted: false,
    trackingActive: false,
  };

  const postConnectorAction = async (
    path: string,
    body: Record<string, unknown> = {},
    actionName: ActiveAction,
    showConnectingState = false,
    successMessage?: string
  ) => {
    setActiveAction(actionName);
    setFeedback(null);
    if (showConnectingState) {
      setStatusOverride('CONNECTING');
    }

    try {
      const res = await fetch(path, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': readCsrfCookie(),
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      setStatusOverride(null);

      if (data?.state) {
        setConnectorState(data.state);
        if (data.state.endpointUrl) {
          setEndpointInput(data.state.endpointUrl);
        }
      }

      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data?.error || data?.state?.lastError || `Request rejected with HTTP ${res.status}.`,
        });
        return;
      }

      if (successMessage) {
        setFeedback({ type: 'success', message: successMessage });
      } else if (actionName === 'disconnect') {
        setFeedback({
          type: 'info',
          message: 'Disconnected from M2 Master. Session closed while registration & consent records remain preserved.',
        });
      } else if (actionName === 'revoke') {
        setFeedback({
          type: 'info',
          message: 'REGISTRATION REVOKED: Credentials invalidated and offline telemetry queue cleared. Fresh registration required.',
        });
      } else if (data?.state?.lastError) {
        setFeedback({ type: 'error', message: data.state.lastError });
      } else if (data?.state?.status === 'Connected') {
        setFeedback({
          type: 'success',
          message: `Connection status: ${data.state.canonicalStatus} (M2-UCTC v1.1.0 / 4.0.0-M2FT). Tracking remains inactive until explicit authorization.`,
        });
      } else if (actionName === 'register' && data?.state?.isRegistered) {
        setFeedback({
          type: 'success',
          message: `Child App registered under authoritative ID ${data.state.registrationId}.`,
        });
      } else if (actionName === 'validate' && data?.state?.apiValidated) {
        setFeedback({
          type: 'success',
          message: `Father API validated (${data.state.remoteContractVersion || '4.0.0-M2FT'}).`,
        });
      }
    } catch (err: any) {
      setStatusOverride(null);
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to execute connector action.',
      });
    } finally {
      setActiveAction(null);
    }
  };

  const handleImportConfig = () => {
    const check = parseOfficialM2ConfigJson(configJsonInput);
    if (!check.valid) {
      setFeedback({ type: 'error', message: check.error || 'Enter a valid official M2 API configuration JSON.' });
      return;
    }
    void postConnectorAction(
      '/api/child-connector/import-config',
      { configJson: configJsonInput },
      'import',
      false,
      `Imported official M2 configuration (${check.config?.apiContractVersion}) targeting ${check.config?.fatherApiEndpoint}.`
    );
  };

  const handleRegisterChildApp = () => {
    const check = validateMasterHttpsEndpoint(endpointInput);
    if (!check.valid) {
      setFeedback({ type: 'error', message: check.error || 'Enter a valid HTTPS M2 Master API Address first.' });
      return;
    }
    void postConnectorAction('/api/child-connector/register', { endpointUrl: check.normalized }, 'register', true);
  };

  const handleValidateApi = () => {
    const check = validateMasterHttpsEndpoint(endpointInput);
    if (!check.valid) {
      setFeedback({ type: 'error', message: check.error || 'Enter a valid HTTPS M2 Master API Address.' });
      return;
    }
    void postConnectorAction('/api/child-connector/validate', { endpointUrl: check.normalized }, 'validate', true);
  };

  const handleConnect = () => {
    const check = validateMasterHttpsEndpoint(endpointInput);
    if (!check.valid) {
      setFeedback({ type: 'error', message: check.error || 'Enter a valid HTTPS M2 Master API Address.' });
      return;
    }
    void postConnectorAction('/api/child-connector/connect', { endpointUrl: check.normalized }, 'connect', true);
  };

  const handleReconnect = () => {
    void postConnectorAction(
      '/api/child-connector/connect',
      endpointInput.trim() ? { endpointUrl: endpointInput.trim() } : {},
      'reconnect',
      true
    );
  };

  const handleSave = () => {
    const check = validateMasterHttpsEndpoint(endpointInput);
    if (!check.valid) {
      setFeedback({ type: 'error', message: check.error || 'Valid HTTPS endpoint URL is required before saving.' });
      return;
    }
    void postConnectorAction(
      '/api/child-connector/save',
      { endpointUrl: check.normalized },
      'save',
      false,
      'Saved HTTPS M2 Master Tracking API endpoint.'
    );
  };

  const handleGrantConsentAndOsPermission = () => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setActiveAction('permission');
      setFeedback(null);
      navigator.geolocation.getCurrentPosition(
        () => {
          void postConnectorAction(
            '/api/child-connector/permission',
            { consentGranted: true, osPermission: 'granted' },
            'permission',
            false,
            'Explicit consent and OS location permission granted. Activate tracking explicitly when ready.'
          );
        },
        (geoErr) => {
          const denied = geoErr.code === 1;
          void postConnectorAction(
            '/api/child-connector/permission',
            { consentGranted: true, osPermission: denied ? 'denied' : 'prompt' },
            'permission',
            false
          );
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
      return;
    }

    void postConnectorAction(
      '/api/child-connector/permission',
      { consentGranted: true, osPermission: 'unsupported' },
      'permission',
      false
    );
  };

  const handleSyncLocationNow = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      void postConnectorAction(
        '/api/child-connector/tracking/location-unavailable',
        { reason: 'Browser Geolocation API is unavailable on this device.' },
        'sync',
        false
      );
      return;
    }
    setActiveAction('sync');
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void postConnectorAction(
          '/api/child-connector/tracking/sync',
          {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
            capturedAt: new Date(pos.timestamp || Date.now()).toISOString(),
            source: 'browser_geolocation',
          },
          'sync',
          false,
          'Authorized GPS telemetry synchronized securely over HTTPS.'
        );
      },
      (geoErr) => {
        void postConnectorAction(
          '/api/child-connector/tracking/location-unavailable',
          { reason: geoErr.message || 'GPS access denied or unavailable.' },
          'sync',
          false
        );
      },
      { enableHighAccuracy: Boolean(connectorState?.masterConfig?.highAccuracyGps ?? true), timeout: 10000 }
    );
  };

  const stepChecklist = [
    { key: '1. Child App Registered', done: steps.childAppRegistered },
    { key: '2. Father API Validated (4.0.0-M2FT)', done: steps.fatherApiValidated },
    { key: '3. Authenticated (Short-Lived Bearer)', done: steps.childAppAuthenticated },
    { key: '4. Guardian / Pairing Verified', done: steps.guardianPairingVerified },
    { key: '5. Explicit Tracking Consent', done: steps.explicitConsentGranted },
    { key: '6. OS Location Permission', done: steps.osPermissionGranted },
    { key: '7. Tracking Active', done: steps.trackingActive },
  ];

  return (
    <div className="max-w-4xl space-y-5">
      {/* Revoked Registration Hard Stop Notice */}
      {connectorState?.registrationRevoked && (
        <div
          role="alert"
          data-testid="registration-revoked-banner"
          className="rounded-xl border border-rose-500/60 bg-rose-950/60 px-5 py-4 flex items-start gap-3"
        >
          <Ban className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <h2 className="text-sm font-semibold text-rose-100">REGISTRATION REVOKED</h2>
            <p className="text-rose-200 leading-relaxed">
              This Child App connection was permanently removed or revoked by M2 Master. Automatic reconnection using the
              previous registration is blocked. Register freshly via &ldquo;Register Child App&rdquo; to establish a new identity.
            </p>
          </div>
        </div>
      )}

      {/* Primary Section: 1. Father API Address + 3. API Connection Status + 8. Disconnect / Reconnect */}
      <section className="m2-glass-card rounded-xl border border-slate-800/90 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div className="space-y-1 min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-white">
              Connect to M2 Master Tracking API
            </h1>
            <p className="text-xs text-slate-400 font-mono tabular-nums pt-0.5">
              {connectorState?.trackingStatus || 'TRACKING INACTIVE'}
            </p>
          </div>

          <div
            data-testid="connector-status-indicator"
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${statusVisual.bgClass} ${statusVisual.borderClass} ${statusVisual.textClass}`}
          >
            <StatusIcon className={`w-3.5 h-3.5 shrink-0 ${effectiveCanonicalStatus === 'CONNECTING' ? 'animate-spin' : ''}`} />
            <span>{effectiveCanonicalStatus}</span>
          </div>
        </div>

        {/* 1. Father API Address */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              1. Father API Address
            </span>
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/90 p-0.5" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={configTab === 'endpoint_url'}
                onClick={() => {
                  setConfigTab('endpoint_url');
                  setFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  configTab === 'endpoint_url' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Option A: HTTPS URL
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={configTab === 'config_json'}
                onClick={() => {
                  setConfigTab('config_json');
                  setFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  configTab === 'config_json' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Option B: Config JSON
              </button>
            </div>
          </div>

          {configTab === 'endpoint_url' ? (
            <div className="space-y-2">
              <label htmlFor="m2-master-endpoint-input" className="sr-only">
                M2 Master Father Tracking API Endpoint URL
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="m2-master-endpoint-input"
                  type="url"
                  value={endpointInput}
                  onChange={(e) => setEndpointInput(e.target.value)}
                  placeholder="https://master.m2.example/api/tracking"
                  disabled={isLoadingInitial || isBusy}
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-slate-950/90 border border-slate-700/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 font-mono transition-colors"
                />
              </div>
              {urlValidation && !urlValidation.valid && (
                <p className="text-xs text-rose-400" role="alert">
                  {urlValidation.error}
                </p>
              )}
              {(urlValidation?.isDevelopmentPreviewUrl || connectorState?.isDevelopmentPreviewUrl) && (
                <p className="text-xs text-amber-300 flex items-center gap-1.5" role="note">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {urlValidation?.devPreviewWarning ||
                      connectorState?.devPreviewWarning ||
                      'Development or preview URL detected. Do not use preview URLs as permanent production M2 Master endpoints.'}
                  </span>
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <label htmlFor="m2-master-config-json-input" className="sr-only">
                Official M2 Master API Configuration JSON
              </label>
              <textarea
                id="m2-master-config-json-input"
                rows={4}
                value={configJsonInput}
                onChange={(e) => setConfigJsonInput(e.target.value)}
                placeholder={'{\n  "apiContractVersion": "4.0.0-M2FT",\n  "fatherApiEndpoint": "https://master.m2.example/api/tracking",\n  "environment": "production"\n}'}
                disabled={isLoadingInitial || isBusy}
                className="w-full p-3 rounded-lg bg-slate-950/90 border border-slate-700/90 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 font-mono transition-colors"
              />
              {jsonValidation && !jsonValidation.valid && (
                <p className="text-xs text-rose-400" role="alert">
                  {jsonValidation.error}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400 flex items-center gap-1.5">
                  <FileJson className="w-3.5 h-3.5 shrink-0" />
                  Requires contract 4.0.0-M2FT; rejects embedded secrets.
                </span>
                <button
                  type="button"
                  onClick={handleImportConfig}
                  disabled={isLoadingInitial || isBusy || !configJsonInput.trim()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {activeAction === 'import' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>Import Config</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Action Bar: Registration, Validation, Connection, Disconnect, Reconnect, Revoke */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRegisterChildApp}
              disabled={isLoadingInitial || isBusy}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {activeAction === 'register' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>Register</span>
            </button>

            <button
              type="button"
              onClick={handleValidateApi}
              disabled={isLoadingInitial || isBusy}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {activeAction === 'validate' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Validate</span>
            </button>

            {effectiveCanonicalStatus === 'DISCONNECTED' ? (
              <button
                type="button"
                onClick={handleReconnect}
                disabled={isLoadingInitial || isBusy || connectorState?.registrationRevoked}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {activeAction === 'reconnect' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                <span>Reconnect</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnect}
                disabled={isLoadingInitial || isBusy || connectorState?.registrationRevoked}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {activeAction === 'connect' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlugZap className="w-3.5 h-3.5" />}
                <span>Connect</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={isLoadingInitial || isBusy}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {activeAction === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void postConnectorAction('/api/child-connector/disconnect', {}, 'disconnect', false)}
              disabled={isLoadingInitial || isBusy || connectorState?.status === 'Not Connected'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {activeAction === 'disconnect' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unplug className="w-3.5 h-3.5" />}
              <span>Disconnect</span>
            </button>

            <button
              type="button"
              onClick={() => void postConnectorAction('/api/child-connector/revoke', {}, 'revoke', false)}
              disabled={isLoadingInitial || isBusy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 disabled:opacity-40 text-xs font-semibold text-rose-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {activeAction === 'revoke' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
              <span>Revoke</span>
            </button>
          </div>
        </div>

        {(feedback || connectorState?.lastError) && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-xs leading-relaxed ${
              feedback?.type === 'success'
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                : feedback?.type === 'info'
                ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
            }`}
          >
            {feedback?.message || connectorState?.lastError}
          </div>
        )}
      </section>

      {/* Section 2, 3, 4, 5: Child App Registration + Heartbeat & Last Synchronization */}
      <section className="m2-glass-card rounded-xl border border-slate-800/90 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
          <h2 className="text-sm font-semibold text-white">
            2. Child App Registration, Heartbeat & Synchronization
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {connectorState?.isRegistered && !connectorState?.registrationRevoked && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void postConnectorAction(
                    '/api/child-connector/register/validate',
                    {},
                    'validateReg',
                    false,
                    'Registration confirmed active with M2 Master.'
                  )
                }
                className="text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
              >
                Verify Registration
              </button>
            )}
            <button
              type="button"
              disabled={isBusy || connectorState?.status !== 'Connected'}
              onClick={() =>
                void postConnectorAction(
                  '/api/child-connector/heartbeat',
                  {},
                  'heartbeat',
                  false,
                  'Heartbeat acknowledged by M2 Master.'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>Send Heartbeat</span>
            </button>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-xs">
          <div>
            <dt className="text-slate-400">Child Application & App ID</dt>
            <dd className="text-slate-100 font-medium mt-0.5 font-mono">
              {connectorState?.identity.appName || 'M2 Schools'} · {connectorState?.identity.appId || 'app-m2-schools-core'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Version · Env · Platform</dt>
            <dd className="text-slate-100 font-mono tabular-nums mt-0.5">
              v{connectorState?.identity.appVersion || '2.0.0'} · {connectorState?.identity.environment || 'development'} · {connectorState?.identity.platform || 'web'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">API Identifier & Contract</dt>
            <dd className="text-slate-100 font-mono truncate mt-0.5">
              {connectorState?.apiIdentifier || 'm2-ai-master-father-tracking-api'} ({connectorState?.canonicalApiContract || '4.0.0-M2FT'})
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Registration ID</dt>
            <dd className="text-slate-100 font-mono tabular-nums mt-0.5">
              {connectorState?.registrationRevoked
                ? 'REGISTRATION REVOKED'
                : connectorState?.isRegistered && connectorState.registrationId
                ? connectorState.registrationId
                : 'Not Registered'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Device / Installation ID</dt>
            <dd className="text-slate-100 font-mono tabular-nums truncate mt-0.5" title={connectorState?.identity.installationId}>
              {connectorState?.identity.installationId || 'Generating...'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Registration Timestamp</dt>
            <dd className="text-slate-100 font-mono tabular-nums mt-0.5">
              {connectorState?.registeredAt ? new Date(connectorState.registeredAt).toLocaleString() : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Last Heartbeat</dt>
            <dd className="text-slate-100 font-mono tabular-nums mt-0.5">
              {connectorState?.lastHeartbeatAt
                ? `${new Date(connectorState.lastHeartbeatAt).toLocaleString()} (#${connectorState.heartbeatCount})`
                : 'No heartbeat sent'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Last Synchronization (Server Online)</dt>
            <dd className="text-slate-100 font-mono tabular-nums mt-0.5">
              {connectorState?.lastOnlineAt
                ? new Date(connectorState.lastOnlineAt).toLocaleString()
                : connectorState?.lastLocationSyncAt
                ? new Date(connectorState.lastLocationSyncAt).toLocaleString()
                : 'Not synchronized'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Disconnect / Reconnect Status</dt>
            <dd className="text-slate-100 font-mono tabular-nums mt-0.5">
              {connectorState?.registrationRevoked
                ? 'Revoked (Re-register Required)'
                : connectorState?.canonicalStatus === 'DISCONNECTED'
                ? 'Disconnected (Ready to Reconnect)'
                : connectorState?.status === 'Connected'
                ? 'Active Session'
                : 'Standby'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Section 6 & 7: Location Permission Status & Tracking Authorization Status */}
      <section className="m2-glass-card rounded-xl border border-slate-800/90 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="text-sm font-semibold text-white">Location Permission & Tracking Authorization</h2>
          </div>
          <span
            data-testid="tracking-status-indicator"
            className={`text-xs font-mono font-semibold tabular-nums ${
              steps.trackingActive ? 'text-emerald-300' : 'text-slate-300'
            }`}
          >
            {connectorState?.trackingStatus || 'TRACKING INACTIVE'} · {connectorState?.locationAvailability || 'LOCATION UNAVAILABLE'}
          </span>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {stepChecklist.map((s) => (
            <li key={s.key} className="flex items-center gap-2 py-1.5 text-slate-200">
              {s.done ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              )}
              <span className={s.done ? 'text-slate-100 font-medium' : 'text-slate-400'}>{s.key}</span>
            </li>
          ))}
        </ol>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-800/80">
          <div className="text-xs text-slate-400 font-mono tabular-nums space-y-0.5">
            <div>
              OS Permission: {connectorState?.osLocationPermission || 'prompt'} · Sync Status:{' '}
              {connectorState?.locationSyncStatus || 'IDLE'}
            </div>
            {connectorState?.lastKnownLocation ? (
              <div className="text-slate-300">
                Last Known: {connectorState.lastKnownLocation.latitude.toFixed(5)},{' '}
                {connectorState.lastKnownLocation.longitude.toFixed(5)} (±
                {Math.round(connectorState.lastKnownLocation.accuracyMeters)}m · Captured{' '}
                {new Date(connectorState.lastKnownLocation.capturedAt).toLocaleTimeString()})
              </div>
            ) : (
              <div>No coordinates reported.</div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {connectorState?.status === 'Connected' &&
              connectorState.masterConfig?.pairingRequired &&
              !connectorState.masterConfig?.pairingVerified && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void postConnectorAction(
                      '/api/child-connector/pairing/verify',
                      { verified: true },
                      'pairing',
                      false,
                      'Guardian / device pairing verified.'
                    )
                  }
                  className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                >
                  Confirm Pairing
                </button>
              )}

            {!steps.explicitConsentGranted || !steps.osPermissionGranted ? (
              <button
                type="button"
                disabled={isBusy || !steps.childAppAuthenticated || !steps.guardianPairingVerified}
                onClick={handleGrantConsentAndOsPermission}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                Grant Consent
              </button>
            ) : !steps.trackingActive ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void postConnectorAction(
                    '/api/child-connector/tracking/start',
                    {},
                    'start',
                    false,
                    'Authorized tracking activated cleanly.'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Start Tracking</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSyncLocationNow}
                  className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                >
                  {activeAction === 'sync' ? 'Syncing...' : 'Sync Now'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void postConnectorAction(
                      '/api/child-connector/tracking/stop',
                      {},
                      'stop',
                      false,
                      'Authorized tracking stopped.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop Tracking</span>
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Secondary Collapsible Section: Advanced Diagnostics */}
      <section className="m2-glass-card rounded-xl border border-slate-800/80 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDiagnostics((prev) => !prev)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
        >
          <span>Diagnostics & Audit</span>
          {showDiagnostics ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showDiagnostics && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-800/80 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-slate-300 space-y-1">
                <div>
                  Bearer Token: {connectorState?.tokenSummary.hasAccessToken ? connectorState.tokenSummary.maskedToken : 'Not Issued'} · Heartbeat Interval:{' '}
                  {connectorState?.heartbeatIntervalSeconds ?? 30}s · Auto-Heartbeat:{' '}
                  {connectorState?.heartbeatRunning ? 'Running' : 'Stopped'}
                </div>
                <div>
                  Offline Queue: {connectorState?.offlineQueueCount ?? 0} pending · Total Synced: {connectorState?.totalSyncedCount ?? 0}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {connectorState?.status === 'Connected' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void postConnectorAction(
                        connectorState.heartbeatRunning ? '/api/child-connector/heartbeat/stop' : '/api/child-connector/heartbeat/start',
                        {},
                        'hbToggle',
                        false
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold cursor-pointer"
                  >
                    {connectorState.heartbeatRunning ? 'Stop Heartbeat' : 'Start Heartbeat'}
                  </button>
                )}

                {connectorState?.status === 'Connected' && connectorState.tokenSummary.hasAccessToken && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void postConnectorAction(
                        '/api/child-connector/refresh',
                        {},
                        'refresh',
                        false,
                        'Short-lived Bearer token rotated.'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 font-semibold cursor-pointer"
                  >
                    Rotate Token
                  </button>
                )}

                {(connectorState?.offlineQueueCount ?? 0) > 0 && (
                  <button
                    type="button"
                    disabled={isBusy || !steps.childAppAuthenticated}
                    onClick={() =>
                      void postConnectorAction('/api/child-connector/tracking/flush', {}, 'flush', false)
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold cursor-pointer"
                  >
                    Flush Queue
                  </button>
                )}
              </div>
            </div>

            <div>
              <p className="text-slate-400 font-semibold mb-1.5">Connection Capabilities</p>
              <p className="font-mono text-slate-300 leading-relaxed">
                {(connectorState?.identity.capabilities || []).join(' · ')}
              </p>
            </div>

            {connectorState?.auditTrail && connectorState.auditTrail.length > 0 && (
              <div>
                <p className="text-slate-400 font-semibold mb-1.5">Recent Connector Audit Trail</p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {connectorState.auditTrail.slice(0, 12).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-1.5 border-b border-slate-800/60 font-mono text-[11px]"
                    >
                      <span className="text-slate-200">
                        [{entry.action}] {entry.details}
                      </span>
                      <span className="text-slate-400 shrink-0 tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
