/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Audit Inspector Modal
 * Governed administrative audit verification tool
 * Theme: M2 Glassy Black & Blue
 */

import React, { useEffect, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';
import { AuditLogEntry } from '../../core/types';
import { ShieldCheck, X, RefreshCw } from 'lucide-react';

export const AuditInspectorModal: React.FC = () => {
  const { isInspectorMode, toggleInspector, auditEngine, activeTenant } = useM2Core();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useBackLayer({
    id: 'global-audit-inspector',
    priority: 'modal',
    isOpen: isInspectorMode,
    onClose: toggleInspector,
    label: 'Audit Inspector',
    ignoreModuleActive: true,
  });

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const data = await auditEngine.getAuditLogs(activeTenant.id);
      setLogs(data);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isInspectorMode) {
      fetchLogs();
    }
  }, [isInspectorMode, activeTenant.id]);

  if (!isInspectorMode) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="w-full max-w-3xl bg-[#0b132b] rounded-xl shadow-2xl border border-blue-500/30 p-6 space-y-4 max-h-[85vh] flex flex-col text-slate-100">
        <div className="flex items-center justify-between border-b border-blue-500/20 pb-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-400" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Security & Audit Ledger Inspector
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchLogs}
              disabled={isLoading}
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={toggleInspector}
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs">
          {logs.length === 0 ? (
            <div className="text-center py-10 text-slate-500">No audit events logged yet.</div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-lg border border-blue-500/15 bg-slate-900/60 hover:bg-slate-900/90 transition-colors space-y-1 backdrop-blur-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-blue-400">{log.action}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-300 font-medium">{log.actorName} ({log.actorRole})</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-slate-200">{log.details}</p>
                <div className="text-[11px] text-slate-400 font-mono">
                  Target: {log.targetType} / {log.targetId}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="pt-2 border-t border-blue-500/20 flex justify-end items-center text-xs">
          <button
            onClick={toggleInspector}
            className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500 shadow-md shadow-blue-600/30"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
