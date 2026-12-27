/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared display helpers for M2 Universal Annual Subscription UI.
 * Status color discipline:
 * - Green: Active / Approved
 * - Amber: Pending / Registration Period / Grace Period
 * - Red: Expired / Restricted / Rejected
 */

import type { SubscriptionLifecycleStatus } from '../../core/subscription-engine';

export function formatUtcDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(0, 10);
}

export function statusColorClasses(status: SubscriptionLifecycleStatus): {
  text: string;
  surface: string;
  label: string;
} {
  switch (status) {
    case 'active':
      return {
        text: 'text-emerald-300',
        surface: 'bg-emerald-950/50 border-emerald-500/40',
        label: 'Active',
      };
    case 'registration_period':
      return {
        text: 'text-amber-300',
        surface: 'bg-amber-950/40 border-amber-500/40',
        label: 'Registration Period',
      };
    case 'grace_period':
      return {
        text: 'text-amber-300',
        surface: 'bg-amber-950/50 border-amber-500/50',
        label: 'Grace Period',
      };
    case 'restricted':
      return {
        text: 'text-rose-300',
        surface: 'bg-rose-950/50 border-rose-500/50',
        label: 'Expired / Restricted',
      };
    default:
      return {
        text: 'text-slate-300',
        surface: 'bg-slate-900 border-slate-700',
        label: String(status),
      };
  }
}

export function requestStatusColor(status: 'pending' | 'approved' | 'rejected'): string {
  if (status === 'approved') return 'text-emerald-300';
  if (status === 'rejected') return 'text-rose-300';
  return 'text-amber-300';
}
