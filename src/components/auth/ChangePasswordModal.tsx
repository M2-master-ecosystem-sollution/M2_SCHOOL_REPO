/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Component: Change Password Modal
 * Required Password Replacement for Temporary / Seed Accounts (CMD-009A)
 * Upgrades credentials to permanent Argon2id hash.
 */

import React, { useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { canRoleChangeOwnPassword } from '../../core/identity-engine';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';
import { KeyRound, Eye, EyeOff, CheckCircle2, AlertTriangle, X, ShieldAlert } from 'lucide-react';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose }) => {
  const { core, userSession } = useM2Core();
  const authEngine = core.authEngine;
  const canChangeOwnPassword = canRoleChangeOwnPassword(userSession?.role);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useBackLayer({
    id: 'global-change-password-modal',
    priority: 'modal',
    isOpen,
    onClose,
    label: 'Change Password',
    isDirty: () => Boolean(currentPassword || newPassword || confirmPassword) && !success && !isLoading,
    isTransactionPending: () => isLoading,
    unsavedMessage: 'You have entered password fields that have not been saved yet.',
    pendingTransactionMessage: 'Updating account credentials. Please wait until finished.',
    ignoreModuleActive: true,
  });

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!canChangeOwnPassword) {
      setError('Password changes are managed exclusively by your authorized School Administrator.');
      return;
    }

    if (!currentPassword) {
      setError('Please enter your current password.');
      return;
    }

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    if (newPassword === currentPassword) {
      setError('New password must be different from the temporary password.');
      return;
    }

    setIsLoading(true);

    try {
      const res = await authEngine.changePassword(currentPassword, newPassword);
      if (res.success) {
        setSuccess('Password updated successfully.');
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        setError(res.error || 'Failed to update password.');
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred during password change.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="m2-glass-card rounded-2xl max-w-md w-full p-6 space-y-4 border border-rose-500/30 shadow-2xl relative">
        <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <KeyRound className="w-4 h-4 text-rose-400" />
            <span>Update Account Password</span>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xs font-mono p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!canChangeOwnPassword ? (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-100 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-amber-100/90 leading-relaxed">
                Teachers and students cannot change their own passwords. Contact your School Admin for a reset.
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <>
            {userSession?.isTemporary && (
              <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Please replace your default password.</span>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Current Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  required
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-400 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">New Permanent Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  required
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-400 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Confirm New Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  required
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-400 font-mono"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-slate-400 hover:text-rose-300 flex items-center gap-1 text-[11px] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPassword ? 'Hide characters' : 'Show characters'}</span>
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-rose-500/20">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium shadow-md shadow-rose-950/60 border border-rose-400/40 disabled:opacity-60 cursor-pointer"
                >
                  {isLoading ? 'Saving...' : 'Save New Password'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
