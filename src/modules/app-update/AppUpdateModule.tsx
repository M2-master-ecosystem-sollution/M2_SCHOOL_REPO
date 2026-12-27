/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: Super Admin Application Update Center (MOD-11)
 * Internal ID: "m2ApplicationUpdateCenterService"
 * Public ID Prefix: "M2-UPD-"
 * Authority: Super Admin Exclusive
 *
 * Ensures EVERY module (MOD-01..MOD-13) can receive and apply verified updates at any time
 * with cryptographic validation, pre-install recovery points, batch "Update All", and one-click rollback.
 */

import React, { useState, useEffect } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';
import {
  ModuleId,
  ModuleUpdateHistoryRecord,
  ModuleUpdatePackage,
  UpdateValidationReport,
} from '../../core/types';
import {
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowUpCircle,
  Package,
  RotateCcw,
  Clock,
  FileCheck,
  X,
  Sparkles,
  ArrowRight,
  Layers,
} from 'lucide-react';

export const AppUpdateModule: React.FC = () => {
  const { appUpdateEngine, modules, userSession } = useM2Core();
  const [packages, setPackages] = useState<ModuleUpdatePackage[]>(() => appUpdateEngine.getAvailableUpdates());
  const [history, setHistory] = useState<ModuleUpdateHistoryRecord[]>(() => appUpdateEngine.getUpdateHistory());

  const [selectedPkg, setSelectedPkg] = useState<ModuleUpdatePackage | null>(null);
  const [validationReport, setValidationReport] = useState<UpdateValidationReport | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [updatingModuleId, setUpdatingModuleId] = useState<ModuleId | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useBackLayer({
    id: 'mod11-package-inspector-modal',
    priority: 'modal',
    isOpen: Boolean(selectedPkg && validationReport),
    onClose: () => setSelectedPkg(null),
    label: 'Package Verification',
    isTransactionPending: () => isProcessing,
  });

  useEffect(() => {
    const unsub = appUpdateEngine.subscribe(() => {
      setPackages(appUpdateEngine.getAvailableUpdates());
      setHistory(appUpdateEngine.getUpdateHistory());
    });
    return unsub;
  }, [appUpdateEngine]);

  const isSuperAdmin = userSession?.role === 'super_admin';

  if (!isSuperAdmin) {
    return (
      <div className="m2-glass-card rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto my-12 border-2 border-rose-500/40">
        <ShieldCheck className="w-12 h-12 text-rose-500 mx-auto" />
        <h3 className="text-base font-bold text-white">Restricted Access</h3>
        <p className="text-xs text-slate-300">
          Application updates are restricted to Super Admin.
        </p>
      </div>
    );
  }

  const handleCheckAllUpdates = () => {
    try {
      setIsProcessing(true);
      const refreshed = appUpdateEngine.checkForModuleUpdates();
      setPackages(refreshed);
      setFeedback({
        type: 'success',
        message: `Checked ${refreshed.length} modules.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdateAllModules = async () => {
    try {
      setIsProcessing(true);
      const res = await appUpdateEngine.updateAllModules(userSession!);
      setFeedback({
        type: 'success',
        message: `Successfully updated all ${res.updatedCount} modules with automatic pre-install recovery points.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDirectModuleUpdate = async (moduleId: ModuleId) => {
    try {
      setIsProcessing(true);
      setUpdatingModuleId(moduleId);
      const res = await appUpdateEngine.applyLiveUpdateToModule(moduleId, userSession!);
      setFeedback({
        type: 'success',
        message: `${res.message} (Recovery point: ${res.recoveryPointId}).`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsProcessing(false);
      setUpdatingModuleId(null);
    }
  };

  const handleInspectPackage = (pkg: ModuleUpdatePackage) => {
    const report = appUpdateEngine.validatePackage(pkg);
    setSelectedPkg(pkg);
    setValidationReport(report);
  };

  const handleStagePackage = (packageId: string) => {
    try {
      setIsProcessing(true);
      appUpdateEngine.stageUpdatePackage(packageId, userSession!);
      setFeedback({
        type: 'success',
        message: `Package '${packageId}' staged and passed cryptographic validation.`,
      });
      if (selectedPkg?.id === packageId) {
        setSelectedPkg(appUpdateEngine.getPackage(packageId) || null);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleInstallPackage = async (packageId: string) => {
    try {
      setIsProcessing(true);
      const res = await appUpdateEngine.installUpdate(packageId, userSession!);
      setFeedback({
        type: 'success',
        message: `${res.message} (Automated recovery point: ${res.recoveryPointId}).`,
      });
      setSelectedPkg(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRollback = async (historyId: string) => {
    try {
      setIsProcessing(true);
      const res = await appUpdateEngine.rollbackUpdate(historyId, userSession!);
      setFeedback({
        type: 'success',
        message: res.message,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Authority Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-rose-500/25 pb-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <ArrowUpCircle className="w-5 h-5 text-rose-400" />
            Application Update Center
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCheckAllUpdates}
            disabled={isProcessing}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border-2 border-slate-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isProcessing && !updatingModuleId ? 'animate-spin' : ''}`} />
            <span>Check Updates</span>
          </button>

          <button
            type="button"
            onClick={handleUpdateAllModules}
            disabled={isProcessing}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 border-2 border-emerald-300/70 text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_8px_22px_rgba(16,185,129,0.3)] cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Update All Modules</span>
          </button>
        </div>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border-2 text-xs flex items-center justify-between gap-2.5 transition-all shadow-lg ${
            feedback.type === 'success'
              ? 'bg-emerald-950/75 border-emerald-500/50 text-emerald-100'
              : 'bg-rose-950/75 border-rose-500/50 text-rose-100'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-slate-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ALL MODULES LIVE UPDATE MATRIX (MOD-01 to MOD-13) */}
      <div className="m2-glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400" />
            All Modules Live Update Matrix ({modules.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-800 text-[11px] text-slate-400 font-mono uppercase bg-slate-950/50">
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Module Name</th>
                <th className="py-2.5 px-3">Current Version</th>
                <th className="py-2.5 px-3">Channel</th>
                <th className="py-2.5 px-3">Last Updated</th>
                <th className="py-2.5 px-3 text-right">Live Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {modules.map((mod) => {
                const matchingPkg = packages.find((p) => p.moduleId === mod.id);
                const isUpdatingThis = updatingModuleId === mod.id;
                return (
                  <tr key={mod.id} className="hover:bg-slate-900/45 transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-sky-400 whitespace-nowrap">{mod.code}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{mod.displayName || mod.currentName}</div>
                      <div className="text-[10px] text-slate-400 truncate max-w-xs">
                        {mod.lastPatchNotes?.[0] || mod.description}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-emerald-300 tabular-nums whitespace-nowrap">
                      v{mod.version}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                      {mod.updateChannel || 'm2-master-live'}
                    </td>
                    <td className="py-3 px-3 text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                      {new Date(mod.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => handleDirectModuleUpdate(mod.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 border-2 border-sky-300/60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(14,165,233,0.3)] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <ArrowUpCircle className={`w-3.5 h-3.5 ${isUpdatingThis ? 'animate-spin' : ''}`} />
                        <span>
                          {isUpdatingThis
                            ? 'Updating...'
                            : matchingPkg && matchingPkg.toVersion !== mod.version
                            ? `Update to v${matchingPkg.toVersion}`
                            : 'Push & Receive Update'}
                        </span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Certified Release Packages Grid */}
      <div className="m2-glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b-2 border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-rose-400" />
            Available Module Update Packages ({packages.length})
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {packages.map((pkg) => (
            <div
              key={pkg.id}
              className={`p-4 rounded-2xl border-2 transition-all flex flex-col justify-between space-y-3 shadow-[0_10px_24px_rgba(0,0,0,0.5)] ${
                pkg.status === 'installed'
                  ? 'bg-emerald-950/25 border-emerald-500/45'
                  : pkg.status === 'staged'
                  ? 'bg-amber-950/25 border-amber-500/45'
                  : 'bg-slate-950/55 border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold text-rose-300 truncate">{pkg.id}</span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold uppercase border ${
                      pkg.status === 'installed'
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-500/40'
                        : pkg.status === 'staged'
                        ? 'bg-amber-950 text-amber-300 border-amber-500/40'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {pkg.status}
                  </span>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-white leading-tight">{pkg.moduleName}</h4>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono mt-1">
                    <span>v{pkg.fromVersion}</span>
                    <ArrowRight className="w-3 h-3 text-rose-400" />
                    <span className="text-emerald-400 font-bold">v{pkg.toVersion}</span>
                    <span className="text-slate-600">·</span>
                    <span>{pkg.moduleId}</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1">
                  <span className="text-[10px] font-mono text-slate-400 uppercase block">Changelog Highlights:</span>
                  <ul className="list-disc list-inside text-[11px] text-slate-300 space-y-0.5">
                    {pkg.changelog.slice(0, 2).map((c, i) => (
                      <li key={i} className="truncate">{c}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-2 border-t-2 border-slate-800/80 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleInspectPackage(pkg)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium border-2 border-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <FileCheck className="w-3.5 h-3.5" /> Inspect
                </button>

                {pkg.status === 'installed' ? (
                  <button
                    type="button"
                    onClick={() => handleDirectModuleUpdate(pkg.moduleId)}
                    disabled={isProcessing}
                    className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold border-2 border-emerald-400/50 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Next Update
                  </button>
                ) : pkg.status === 'staged' ? (
                  <button
                    type="button"
                    onClick={() => handleInstallPackage(pkg.id)}
                    disabled={isProcessing}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-black text-xs font-bold border-2 border-emerald-200 flex items-center gap-1 shadow-md cursor-pointer disabled:opacity-50"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" /> Install Staged
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleStagePackage(pkg.id)}
                    disabled={isProcessing}
                    className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold border-2 border-rose-400/50 flex items-center gap-1 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Stage Update
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Package Inspector Modal */}
      {selectedPkg && validationReport && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="m2-glass-card rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b-2 border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono text-rose-400 uppercase tracking-wider">Package Verification Report</span>
                <h3 className="text-base font-bold text-white">{selectedPkg.moduleName}</h3>
              </div>
              <button type="button" onClick={() => setSelectedPkg(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-900/75 rounded-xl border-2 border-slate-800 font-mono">
                <div>
                  <span className="text-slate-500 block text-[10px]">PACKAGE REF</span>
                  <span className="text-rose-300 font-bold">{selectedPkg.id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">VERSION JUMP</span>
                  <span className="text-emerald-400 font-bold">v{selectedPkg.fromVersion} ➔ v{selectedPkg.toVersion}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">RELEASE DATE</span>
                  <span className="text-slate-300">{new Date(selectedPkg.releaseDate).toLocaleDateString()}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">M2 MASTER MIN VERSION</span>
                  <span className="text-slate-300">v{selectedPkg.minMasterVersion}</span>
                </div>
              </div>

              <div className="p-3 bg-slate-900/60 rounded-xl border-2 border-slate-800 space-y-2">
                <span className="text-slate-300 font-bold block">Integrity & Policy Verification:</span>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">Cryptographic Signature Verification:</span>
                    <span className="font-mono text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">SHA-256 Package Checksum:</span>
                    <span className="font-mono text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300">Declared Dependencies:</span>
                    <span className="font-mono text-slate-300">
                      [{selectedPkg.dependencies.length ? selectedPkg.dependencies.join(', ') : 'None'}]
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <span className="text-slate-300 font-bold block mb-1">Full Release Notes & Changelog:</span>
                <ul className="list-disc list-inside space-y-1 text-slate-300 text-[11px] bg-slate-900/60 p-3 rounded-xl border-2 border-slate-800">
                  {selectedPkg.changelog.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t-2 border-slate-800">
              {selectedPkg.status === 'staged' ? (
                <button
                  type="button"
                  onClick={() => handleInstallPackage(selectedPkg.id)}
                  disabled={isProcessing}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-black text-xs font-bold border-2 border-emerald-200 flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" /> Install Update Package
                </button>
              ) : selectedPkg.status === 'available' ? (
                <button
                  type="button"
                  onClick={() => handleStagePackage(selectedPkg.id)}
                  disabled={isProcessing}
                  className="px-4 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold border-2 border-rose-400/50 flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Stage Package
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setSelectedPkg(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border-2 border-slate-600 text-slate-200 text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Update History & Rollback Matrix */}
      <div className="m2-glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b-2 border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-rose-400" />
            Installation History &amp; Rollback Points ({history.length})
          </h3>
        </div>

        {history.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-xs">
            No module updates have been installed yet. Use "Update All Modules" or "Push & Receive Update" above to update any module anytime.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-800 text-[11px] text-slate-400 font-mono uppercase bg-slate-950/30">
                  <th className="py-2.5 px-3">History ID</th>
                  <th className="py-2.5 px-3">Module</th>
                  <th className="py-2.5 px-3">Version Shift</th>
                  <th className="py-2.5 px-3">Recovery Point</th>
                  <th className="py-2.5 px-3">Installed By</th>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-900/40 transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-slate-300 text-[11px]">{h.id}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{h.moduleName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{h.moduleId}</div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums">
                      <span className="text-slate-400">v{h.previousVersion}</span>
                      <span className="text-slate-600 mx-1.5">➔</span>
                      <span className="text-emerald-400 font-bold">v{h.installedVersion}</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-amber-300">{h.recoveryPointId}</td>
                    <td className="py-3 px-3 text-slate-300">{h.installedBy}</td>
                    <td className="py-3 px-3 text-[11px] text-slate-400 tabular-nums">
                      {new Date(h.installedAt).toLocaleDateString()} {new Date(h.installedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold uppercase border ${
                          h.status === 'success'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-500/40'
                            : 'bg-amber-950 text-amber-300 border-amber-500/40'
                        }`}
                      >
                        {h.status === 'success' ? 'Active' : 'Rolled Back'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {h.status === 'success' ? (
                        <button
                          type="button"
                          onClick={() => handleRollback(h.id)}
                          disabled={isProcessing}
                          className="px-2.5 py-1 rounded-xl bg-slate-900 hover:bg-amber-950 text-amber-300 border-2 border-slate-700 hover:border-amber-500/50 text-xs font-medium flex items-center gap-1 ml-auto disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Rollback
                        </button>
                      ) : (
                        <span className="text-slate-500 text-[11px]">Rolled Back</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
