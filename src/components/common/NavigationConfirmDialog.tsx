/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Safe Back Navigation Guard Dialog
 * Handles unsaved form exit confirmation and pending financial transaction protection
 * without discarding form drafts or interrupting in-flight payments.
 */

import React from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { PendingBackConfirmation } from '../../core/navigation-engine';

interface NavigationConfirmDialogProps {
  confirmation: PendingBackConfirmation | null;
  onDismiss: () => void;
  onConfirm: () => void;
}

export const NavigationConfirmDialog: React.FC<NavigationConfirmDialogProps> = ({
  confirmation,
  onDismiss,
  onConfirm,
}) => {
  if (!confirmation) return null;

  const isTxLock = confirmation.kind === 'transaction_locked';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="m2-nav-guard-title"
      data-testid="navigation-guard-dialog"
    >
      <div className="m2-glass-card w-full max-w-md rounded-2xl border-2 border-amber-400/50 p-5 sm:p-6 space-y-4 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isTxLock
                  ? 'bg-rose-950/80 border-rose-400/50 text-rose-300'
                  : 'bg-amber-950/80 border-amber-400/50 text-amber-300'
              }`}
            >
              {isTxLock ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <h3 id="m2-nav-guard-title" className="text-sm sm:text-base font-bold text-white truncate">
              {confirmation.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close confirmation dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
          {confirmation.message}
        </p>

        <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2">
          {isTxLock ? (
            <button
              type="button"
              onClick={onDismiss}
              data-testid="nav-guard-stay-btn"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 text-white text-xs font-bold cursor-pointer"
            >
              {confirmation.confirmLabel}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onDismiss}
                data-testid="nav-guard-cancel-btn"
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {confirmation.cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                data-testid="nav-guard-confirm-btn"
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 border border-amber-400/60 text-white text-xs font-bold cursor-pointer"
              >
                {confirmation.confirmLabel}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
