/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Actionable Notifications Banner
 * Sanitized via VisibilityEngine; Never hides critical user alerts
 * Theme: M2 Glassy Black & Blue
 */

import React from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { AlertCircle, AlertTriangle, Info, ShieldAlert, X } from 'lucide-react';

interface ActionableNotificationsProps {
  onActionClick?: (actionLabel?: string) => void;
}

export const ActionableNotifications: React.FC<ActionableNotificationsProps> = ({ onActionClick }) => {
  const { notifications, dismissNotification, visibilityEngine } = useM2Core();

  if (notifications.length === 0) return null;

  return (
    <div className="space-y-2 mb-4">
      {notifications.map((n) => {
        const cleanedMessage = visibilityEngine.cleanUserFacingText(n.message);
        const cleanedTitle = visibilityEngine.cleanUserFacingText(n.title);

        const icon =
          n.type === 'security' ? (
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          ) : n.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : n.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-blue-400 shrink-0" />
          );

        const bgColor =
          n.type === 'security' || n.type === 'error'
            ? 'bg-rose-950/80 border-rose-500/40 text-rose-200'
            : n.type === 'warning'
            ? 'bg-amber-950/80 border-amber-500/40 text-amber-200'
            : 'bg-blue-950/80 border-blue-500/40 text-blue-200';

        return (
          <div
            key={n.id}
            className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs backdrop-blur-md shadow-lg shadow-black/40 ${bgColor}`}
          >
            <div className="flex items-center gap-2.5">
              {icon}
              <div>
                <strong className="font-semibold text-white">{cleanedTitle}: </strong>
                <span>{cleanedMessage}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {n.isActionable && n.actionLabel && (
                <button
                  onClick={() => onActionClick?.(n.actionLabel)}
                  className="font-medium underline hover:text-white transition-colors"
                >
                  {n.actionLabel}
                </button>
              )}
              <button
                onClick={() => dismissNotification(n.id)}
                className="text-slate-400 hover:text-white p-1"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
