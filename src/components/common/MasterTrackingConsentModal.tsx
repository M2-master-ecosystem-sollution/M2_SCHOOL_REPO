/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * M2 AI Master (Father System) Tracking & Father API Setup Modal
 * Exclusive to Super Admin role. Prompts only ONCE when initially unconfigured,
 * and allows entering ONLY the Father API Tracking Address for child-app tracking.
 */

import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Globe,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  MasterConsentState,
  MasterTrackingConsentEngine,
} from '../../core/master-tracking-consent';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';

interface MasterTrackingConsentModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeModuleLabel?: string;
  triggerContext?: 'post_login' | 'manual';
}

export const MasterTrackingConsentModal: React.FC<MasterTrackingConsentModalProps> = ({
  isOpen,
  onClose,
  activeModuleLabel = 'Dashboard',
  triggerContext = 'manual',
}) => {
  const { userSession, activeTenant } = useM2Core();
  const consentEngine = MasterTrackingConsentEngine.getInstance();

  const [consentState, setConsentState] = useState<MasterConsentState>(() =>
    consentEngine.getState()
  );
  const [fatherAddressInput, setFatherAddressInput] = useState<string>(
    () => consentEngine.getState().fatherTrackingApiAddress || ''
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [includeBrowserLocation, setIncludeBrowserLocation] = useState<boolean>(false);

  const handleDismissOnce = () => {
    consentEngine.dismissPostLoginPromptForSession();
    onClose();
  };

  useBackLayer({
    id: 'global-master-tracking-consent',
    priority: 'modal',
    isOpen: isOpen && userSession?.role === 'super_admin',
    onClose: handleDismissOnce,
    label: 'M2 Tracking Permission',
    isDirty: () =>
      fatherAddressInput.trim() !== (consentState.fatherTrackingApiAddress || '').trim() &&
      !consentState.isRequesting,
    isTransactionPending: () => consentState.isRequesting,
    ignoreModuleActive: true,
  });

  useEffect(() => {
    const sync = (next: MasterConsentState) => {
      setConsentState(next);
      if (next.fatherTrackingApiAddress) {
        setFatherAddressInput(next.fatherTrackingApiAddress);
      }
    };
    sync(consentEngine.getState());
    const unsub = consentEngine.subscribe(sync);
    if (isOpen) {
      setFormError(null);
      setFatherAddressInput(consentEngine.getState().fatherTrackingApiAddress || '');
      consentEngine.checkBrowserPermissionState();
    }
    return () => unsub();
  }, [consentEngine, isOpen]);

  // Strict RBAC guard: M2 Tracking Permission is exclusive to Super Admin
  if (!isOpen || userSession?.role !== 'super_admin') return null;

  const isGranted = consentState.consentStatus === 'granted';

  const handleSaveTrackingSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = MasterTrackingConsentEngine.validateFatherTrackingUrl(fatherAddressInput);
    if (!validation.valid) {
      setFormError(validation.error || 'Enter a valid Father API Tracking Address.');
      return;
    }

    const res = await consentEngine.requestTrackingAndLocationPermission({
      trigger: triggerContext,
      allowLocation: includeBrowserLocation,
      allowOperationalTelemetry: true,
      fatherTrackingApiAddress: validation.normalized,
      session: userSession,
      activeModuleLabel,
      activeTenantName: activeTenant.name,
    });

    if (res.granted) {
      onClose();
    } else if (res.error) {
      setFormError(res.error);
    }
  };

  const handleRevoke = async () => {
    await consentEngine.revokePermission(userSession);
    setFormError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="m2-master-consent-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#070d1a] border border-slate-700/80 shadow-[0_28px_80px_rgba(0,0,0,0.95)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="m2-master-consent-title"
                className="text-base font-bold text-white tracking-tight truncate"
              >
                M2 AI Master Tracking Permission
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Super Admin · M2 Schools
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismissOnce}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer shrink-0"
            aria-label="Close tracking permission dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSaveTrackingSetup} className="p-5 space-y-4 text-xs">
          {/* Current Status Summary */}
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400 font-medium">Status</span>
              {isGranted ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Active</span>
                </span>
              ) : consentState.consentStatus === 'denied' ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-400">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>Revoked</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Not Configured</span>
                </span>
              )}
            </div>

            {consentState.fatherTrackingApiAddress && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <span className="text-slate-400 shrink-0">Saved Father API</span>
                <span className="font-mono text-sky-300 truncate max-w-[260px]">
                  {consentState.fatherTrackingApiAddress}
                </span>
              </div>
            )}
          </div>

          {/* Single Focused Field: Father API Tracking Address ONLY */}
          <div className="space-y-1.5">
            <label
              htmlFor="father-api-tracking-address"
              className="block text-xs font-semibold text-slate-200"
            >
              Father API Tracking Address *
            </label>
            <div className="relative">
              <Globe className="w-4 h-4 text-sky-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="father-api-tracking-address"
                type="text"
                required
                value={fatherAddressInput}
                onChange={(e) => {
                  setFatherAddressInput(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="https://master.m2.ai/api/father/monitor"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeBrowserLocation}
              onChange={(e) => setIncludeBrowserLocation(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-0"
            />
            <span>Also attach browser GPS location (optional)</span>
          </label>

          {(formError || consentState.lastError) && (
            <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{formError || consentState.lastError}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={consentState.isRequesting}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/50 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {consentState.isRequesting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>Connecting to Father API...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{isGranted ? 'Update Father API & Sync' : 'Save Father API & Allow Tracking'}</span>
                </>
              )}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {isGranted && (
                <button
                  type="button"
                  onClick={handleRevoke}
                  disabled={consentState.isRequesting}
                  className="py-2 px-3 rounded-xl text-xs font-semibold text-rose-200 bg-rose-600/20 hover:bg-rose-600/35 border border-rose-400/50 transition-all cursor-pointer whitespace-nowrap"
                >
                  Revoke Permission
                </button>
              )}

              <button
                type="button"
                onClick={handleDismissOnce}
                className={`py-2 px-3 rounded-xl text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700 transition-all cursor-pointer whitespace-nowrap ${
                  !isGranted ? 'sm:col-span-2' : ''
                }`}
              >
                {isGranted ? 'Close' : 'Skip Setup (Do Not Ask Again)'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
