/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: Super Admin App Backup Center (MOD-10)
 * Internal ID: "m2AppBackupCenterService"
 * Public ID Prefix: "M2-BKP-"
 * Authority: Super Admin Exclusive
 * 
 * Provides centralized full application backup, downloadable ZIP generation (m2school.zip),
 * sensitive secret exclusion assurance, cryptographic SHA-256 integrity checks,
 * and disaster recovery restoration with safe rollback.
 */

import React, { useState, useEffect } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';
import { AppBackupRecord } from '../../core/types';
import {
  Archive,
  Download,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  RotateCcw,
  Plus,
  Eye,
  Info,
  Server,
  X,
  FileText,
} from 'lucide-react';

export const AppBackupModule: React.FC = () => {
  const { appBackupEngine, userSession } = useM2Core();
  const [backups, setBackups] = useState<AppBackupRecord[]>(() => appBackupEngine.getBackups());
  const [isCreating, setIsCreating] = useState(false);
  const [encryptDbOption, setEncryptDbOption] = useState(false);
  const [customFilename, setCustomFilename] = useState('m2school.zip');
  const [customNotes, setCustomNotes] = useState('');

  // Modals
  const [selectedBackup, setSelectedBackup] = useState<AppBackupRecord | null>(null);
  const [renameTarget, setRenameTarget] = useState<AppBackupRecord | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [restoreConfirmTarget, setRestoreConfirmTarget] = useState<AppBackupRecord | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<AppBackupRecord | null>(null);

  // Operation Feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useBackLayer({
    id: 'mod10-backup-details-modal',
    priority: 'modal',
    isOpen: Boolean(selectedBackup),
    onClose: () => setSelectedBackup(null),
    label: 'Archive Details',
  });

  useBackLayer({
    id: 'mod10-backup-rename-modal',
    priority: 'modal',
    isOpen: Boolean(renameTarget),
    onClose: () => setRenameTarget(null),
    label: 'Rename Backup',
    isDirty: () => Boolean(renameTarget && renameInput !== renameTarget.displayName),
  });

  useBackLayer({
    id: 'mod10-backup-restore-modal',
    priority: 'modal',
    isOpen: Boolean(restoreConfirmTarget),
    onClose: () => setRestoreConfirmTarget(null),
    label: 'Restore Backup',
  });

  useBackLayer({
    id: 'mod10-backup-delete-modal',
    priority: 'modal',
    isOpen: Boolean(deleteConfirmTarget),
    onClose: () => setDeleteConfirmTarget(null),
    label: 'Delete Backup',
  });

  useEffect(() => {
    const unsub = appBackupEngine.subscribe(() => {
      setBackups(appBackupEngine.getBackups());
    });
    return unsub;
  }, [appBackupEngine]);

  const isSuperAdmin = userSession?.role === 'super_admin';

  if (!isSuperAdmin) {
    return (
      <div className="m2-glass-card rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto my-12 border border-rose-500/40">
        <ShieldCheck className="w-12 h-12 text-rose-500 mx-auto" />
        <h3 className="text-base font-bold text-white">Restricted Access</h3>
        <p className="text-xs text-slate-300">
          App backups are restricted to Super Admin.
        </p>
      </div>
    );
  }

  const handleCreateFullBackup = async () => {
    try {
      setIsCreating(true);
      setFeedback(null);
      const res = await appBackupEngine.createFullApplicationBackup(userSession!, {
        filename: customFilename.trim() || 'm2school.zip',
        displayName: `Full App Backup (${new Date().toLocaleDateString()})`,
        encryptDb: encryptDbOption,
        notes: customNotes || 'Manual Super Admin backup snapshot',
      });
      setFeedback({
        type: 'success',
        message: `Backup archive created successfully: ${res.record.filename} (${(res.record.sizeBytes / 1024).toFixed(1)} KB). SHA256: ${res.record.sha256Checksum.substring(0, 16)}...`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setIsCreating(false);
    }
  };

  const handleDownloadZip = (backup: AppBackupRecord) => {
    try {
      const buffer = appBackupEngine.getBackupZipBuffer(backup.id);
      if (!buffer) {
        // Create synthetic download blob if buffer was in-memory baseline
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${backup.filename.replace('.zip', '')}-descriptor.json`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
      const blob = new Blob([buffer as any], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = backup.filename || 'm2school.zip';
      a.click();
      URL.revokeObjectURL(url);

      setFeedback({
        type: 'success',
        message: `Download started for archive '${backup.filename}'.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: `Download failed: ${err.message}` });
    }
  };

  const handleVerifyIntegrity = (backupId: string) => {
    const report = appBackupEngine.verifyBackupIntegrity(backupId);
    if (report.valid) {
      setFeedback({
        type: 'success',
        message: `Integrity Verified: ${report.details}`,
      });
    } else {
      setFeedback({
        type: 'error',
        message: `Integrity Check Failed: ${report.details}`,
      });
    }
  };

  const handleExecuteRestore = async () => {
    if (!restoreConfirmTarget) return;
    try {
      const res = await appBackupEngine.restoreBackup(restoreConfirmTarget.id, userSession!, true);
      setFeedback({ type: 'success', message: res.message });
      setRestoreConfirmTarget(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleExecuteRename = () => {
    if (!renameTarget) return;
    try {
      appBackupEngine.renameBackup(renameTarget.id, renameInput, userSession!);
      setFeedback({ type: 'success', message: `Backup renamed successfully to '${renameInput}'.` });
      setRenameTarget(null);
      setRenameInput('');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  const handleExecuteDelete = () => {
    if (!deleteConfirmTarget) return;
    try {
      appBackupEngine.deleteBackup(deleteConfirmTarget.id, userSession!, true);
      setFeedback({ type: 'success', message: `Backup '${deleteConfirmTarget.displayName}' deleted.` });
      setDeleteConfirmTarget(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Authority Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-rose-500/20 pb-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Archive className="w-5 h-5 text-rose-400" />
            App Backup Center
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCreateFullBackup}
            disabled={isCreating}
            className="px-3.5 py-2 rounded-lg bg-rose-700/90 hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-2 shadow-md shadow-rose-950/50 transition-all border border-rose-500/40 disabled:opacity-50"
          >
            {isCreating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Create Backup
          </button>
        </div>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-2.5 transition-all ${
            feedback.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/70 border-rose-500/40 text-rose-200'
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
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Backup Archives Matrix */}
      <div className="m2-glass-card rounded-xl border border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Archive className="w-4 h-4 text-rose-400" />
            Application Backup Archives ({backups.length})
          </h3>
        </div>

        {backups.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-xs">
            No application backups currently registered. Click &quot;Generate Full Backup&quot; above to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400 font-mono uppercase bg-slate-950/30">
                  <th className="py-2.5 px-3">Public Ref ID</th>
                  <th className="py-2.5 px-3">Archive Display Name</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Filename</th>
                  <th className="py-2.5 px-3">Size</th>
                  <th className="py-2.5 px-3">SHA-256 Checksum</th>
                  <th className="py-2.5 px-3">Created</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-sans">
                {backups.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-900/40 transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-rose-300 text-[11px]">{b.id}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{b.displayName}</div>
                      <div className="text-[11px] text-slate-400 truncate max-w-xs">{b.notes}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                          b.type === 'full_application'
                            ? 'bg-rose-950/80 text-rose-300 border border-rose-500/30'
                            : 'bg-sky-950/80 text-sky-300 border border-sky-500/30'
                        }`}
                      >
                        {b.type === 'full_application' ? 'Full App' : 'Module'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-300">{b.filename}</td>
                    <td className="py-3 px-3 font-mono text-slate-300">{(b.sizeBytes / 1024).toFixed(1)} KB</td>
                    <td className="py-3 px-3 font-mono text-[10px] text-slate-400" title={b.sha256Checksum}>
                      {b.sha256Checksum.substring(0, 10)}...{b.sha256Checksum.slice(-6)}
                    </td>
                    <td className="py-3 px-3 text-[11px] text-slate-400">
                      {new Date(b.createdAt).toLocaleDateString()} {new Date(b.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                          b.status === 'ready'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                            : 'bg-rose-950 text-rose-300 border border-rose-500/30'
                        }`}
                      >
                        {b.status === 'ready' ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <AlertTriangle className="w-3 h-3 text-rose-400" />}
                        {b.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleDownloadZip(b)}
                          title="Download ZIP Archive"
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-rose-300 border border-slate-700 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setSelectedBackup(b)}
                          title="View Details & Manifest"
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleVerifyIntegrity(b.id)}
                          title="Verify SHA-256 Integrity"
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-sky-400 border border-slate-700 transition-colors"
                        >
                          <FileCheck className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setRenameTarget(b);
                            setRenameInput(b.displayName);
                          }}
                          title="Rename Backup"
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setRestoreConfirmTarget(b)}
                          title="Restore Application"
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-amber-950/70 text-amber-400 border border-slate-700 hover:border-amber-500/40 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteConfirmTarget(b)}
                          title="Delete Backup Archive"
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 text-rose-400 border border-slate-700 hover:border-rose-500/40 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Details Modal */}
      {selectedBackup && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono text-rose-400 uppercase tracking-wider">Archive Details & Manifest</span>
                <h3 className="text-base font-bold text-white">{selectedBackup.displayName}</h3>
              </div>
              <button onClick={() => setSelectedBackup(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-900/60 rounded-xl border border-slate-800 font-mono">
                <div>
                  <span className="text-slate-500 block text-[10px]">BACKUP ID</span>
                  <span className="text-rose-300 font-bold">{selectedBackup.id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">FILENAME</span>
                  <span className="text-white">{selectedBackup.filename}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">SIZE</span>
                  <span className="text-white">{(selectedBackup.sizeBytes / 1024).toFixed(2)} KB</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">DATABASE ENCRYPTION</span>
                  <span className={selectedBackup.isEncryptedDb ? 'text-emerald-400' : 'text-slate-400'}>
                    {selectedBackup.isEncryptedDb ? 'Encrypted' : 'Standard Structural Schema'}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-bold block mb-1">Cryptographic Checksum (SHA-256):</span>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[10px] text-emerald-400 break-all select-all">
                  {selectedBackup.sha256Checksum}
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-bold block mb-1">Included Modules:</span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedBackup.includedModules.map((m) => (
                    <span key={m} className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-900 border border-slate-700 text-slate-300">
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-bold block mb-1">Excluded Sensitive Items (Security Assurance):</span>
                <ul className="list-disc list-inside space-y-0.5 text-slate-400 text-[11px]">
                  {selectedBackup.excludedItems.map((item, idx) => (
                    <li key={idx} className="font-mono">{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
              <button
                onClick={() => handleDownloadZip(selectedBackup)}
                className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download Archive
              </button>
              <button
                onClick={() => setSelectedBackup(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Rename Backup Archive</h3>
            <p className="text-xs text-slate-400">
              Update display name for <code>{renameTarget.id}</code>.
            </p>
            <input
              type="text"
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setRenameTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteRename}
                className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold"
              >
                Save Name
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Confirmation Modal */}
      {restoreConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-amber-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-950/80 border border-amber-500/40 text-amber-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Confirm Application Restore</h3>
                <span className="text-xs text-amber-300/90 font-mono">Archive: {restoreConfirmTarget.id}</span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Restoring from <strong>{restoreConfirmTarget.displayName}</strong> will align application modules with this snapshot.
              An automated pre-restoration recovery point will be created before proceeding, allowing instant rollback.
            </p>

            <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 text-[11px] text-slate-400 space-y-1">
              <div>Archive Filename: <span className="font-mono text-white">{restoreConfirmTarget.filename}</span></div>
              <div>SHA-256 Checksum: <span className="font-mono text-emerald-400">{restoreConfirmTarget.sha256Checksum.substring(0, 20)}...</span></div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setRestoreConfirmTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteRestore}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-black font-bold text-xs flex items-center gap-1.5 shadow-md"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Confirm & Restore
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-rose-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-400">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Delete Backup Archive</h3>
                <span className="text-xs text-rose-300/90 font-mono">Reference: {deleteConfirmTarget.id}</span>
              </div>
            </div>

            <p className="text-xs text-slate-300">
              Are you sure you want to delete <strong>{deleteConfirmTarget.displayName}</strong>? This action cannot be undone.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteDelete}
                className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold text-xs"
              >
                Delete Archive
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
