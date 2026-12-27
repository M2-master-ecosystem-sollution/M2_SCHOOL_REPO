/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Auto-Recovery ErrorBoundary
 * Catches React startup/render crashes silently, auto-refreshes or resets to Dashboard
 * cleanly, and never exposes crash codes, stack traces, or technical error strings.
 */

import React from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { canAutoRefreshNow, clearTransientCaches, triggerSilentRecoveryRefresh } from '../../core/auto-recovery';

interface AutoRecoveryBoundaryProps {
  children: React.ReactNode;
  mode?: 'root' | 'module';
  onRecover?: () => void;
}

interface AutoRecoveryBoundaryState {
  hasCrashed: boolean;
  softRetryCount: number;
  awaitingAutoRefresh: boolean;
}

export class AutoRecoveryBoundary extends React.Component<
  AutoRecoveryBoundaryProps,
  AutoRecoveryBoundaryState
> {
  private recoveryTimer: number | null = null;

  constructor(props: AutoRecoveryBoundaryProps) {
    super(props);
    this.state = {
      hasCrashed: false,
      softRetryCount: 0,
      awaitingAutoRefresh: false,
    };
  }

  public static getDerivedStateFromError(): Partial<AutoRecoveryBoundaryState> {
    return { hasCrashed: true };
  }

  public componentDidCatch(): void {
    // Perform silent self-healing without logging or exposing crash codes to the UI
    if (typeof window === 'undefined') return;

    void clearTransientCaches();

    // Step 1: Immediate silent soft remount (resets back to Dashboard when in module mode)
    if (this.state.softRetryCount < 1) {
      this.setState({ awaitingAutoRefresh: true });
      this.recoveryTimer = window.setTimeout(() => {
        if (this.props.onRecover) {
          this.props.onRecover();
        }
        this.setState((prev) => ({
          hasCrashed: false,
          softRetryCount: prev.softRetryCount + 1,
          awaitingAutoRefresh: false,
        }));
      }, 150);
      return;
    }

    // Step 2: Silent full browser refresh & reopen if soft remount failed
    if (canAutoRefreshNow()) {
      this.setState({ awaitingAutoRefresh: true });
      this.recoveryTimer = window.setTimeout(() => {
        triggerSilentRecoveryRefresh(false);
      }, 220);
    } else {
      this.setState({ awaitingAutoRefresh: false });
    }
  }

  public componentWillUnmount(): void {
    if (this.recoveryTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.recoveryTimer);
    }
  }

  private handleManualCleanReopen = () => {
    this.setState({ awaitingAutoRefresh: true });
    if (this.props.onRecover) {
      this.props.onRecover();
    }
    triggerSilentRecoveryRefresh(true);
  };

  public render(): React.ReactNode {
    if (!this.state.hasCrashed) {
      return this.props.children;
    }

    // While silent auto-refresh is executing, render a calm non-crash transition card
    if (this.state.awaitingAutoRefresh) {
      return (
        <div className="min-h-[60dvh] w-full flex items-center justify-center p-6 bg-[#020617] text-slate-100">
          <div className="m2-glass-card rounded-2xl p-6 sm:p-8 max-w-sm w-full text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-600/20 border-2 border-emerald-400/50 flex items-center justify-center mx-auto text-emerald-300 shadow-[0_8px_20px_rgba(16,185,129,0.25)]">
              <RefreshCw className="w-6 h-6 animate-spin" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-white">Refreshing Workspace</h2>
              <p className="text-xs text-slate-300">
                Optimizing and reopening your workspace cleanly...
              </p>
            </div>
          </div>
        </div>
      );
    }

    // Fallback safe recovery card (zero crash codes, zero stack traces)
    return (
      <div className="min-h-[60dvh] w-full flex items-center justify-center p-6 bg-[#020617] text-slate-100">
        <div className="m2-glass-card rounded-2xl p-6 sm:p-8 max-w-md w-full text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-sky-600/20 border-2 border-sky-400/50 flex items-center justify-center mx-auto text-sky-300 shadow-[0_8px_20px_rgba(56,189,248,0.25)]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-bold text-white">
              {this.props.mode === 'root' ? 'Restoring M2 Schools' : 'Restoring Dashboard View'}
            </h2>
            <p className="text-xs text-slate-300">
              A temporary display interruption occurred. Tap below to refresh caches and reopen cleanly.
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleManualCleanReopen}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border-2 border-emerald-300/70 text-white text-xs sm:text-sm font-bold shadow-[0_8px_22px_rgba(16,185,129,0.38)] cursor-pointer transition-all"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh &amp; Open App</span>
          </button>
        </div>
      </div>
    );
  }
}
