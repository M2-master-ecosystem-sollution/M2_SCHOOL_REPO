/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Authoritative Universal M2 Back Navigation Engine
 * Provides unified step-by-step visited history, priority overlay stack,
 * unsaved form protection, pending financial transaction safety, and scroll restoration.
 */

import { ModuleId } from './types';

export type OverlayPriority = 'confirm' | 'modal' | 'fullscreen' | 'drawer' | 'nested';

export type BackTriggerSource =
  | 'ui_button'
  | 'native_back'
  | 'escape_key'
  | 'edge_swipe'
  | 'keyboard_shortcut';

export interface NavigationStep {
  key: string;
  moduleId: ModuleId;
  subRoute?: string;
  label: string;
  onRestore?: () => void;
}

export interface OverlayLayerConfig {
  id: string;
  priority: OverlayPriority;
  label?: string;
  close: () => void;
  isDirty?: () => boolean;
  isTransactionPending?: () => boolean;
  unsavedMessage?: string;
  pendingTransactionMessage?: string;
}

interface OverlayLayerEntry extends OverlayLayerConfig {
  order: number;
}

export interface ScreenGuardConfig {
  key: string;
  moduleId: ModuleId;
  isDirty?: () => boolean;
  isTransactionPending?: () => boolean;
  unsavedMessage?: string;
  pendingTransactionMessage?: string;
}

export interface PendingBackConfirmation {
  id: string;
  kind: 'unsaved' | 'transaction_locked';
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export interface BackExecutionResult {
  handled: boolean;
  blocked: boolean;
  exitedToRoot: boolean;
  action:
    | 'confirm_closed'
    | 'overlay_closed'
    | 'step_back'
    | 'confirmation_opened'
    | 'transaction_blocked'
    | 'root';
  step?: NavigationStep;
}

export interface NavigationSnapshot {
  steps: NavigationStep[];
  cursor: number;
  currentStep: NavigationStep | null;
  overlayCount: number;
  topOverlayLabel: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  previousLabel: string | null;
  nextLabel: string | null;
  pendingConfirmation: PendingBackConfirmation | null;
  hasActiveOverlayOrNested: boolean;
}

const PRIORITY_RANK: Record<OverlayPriority, number> = {
  confirm: 5,
  modal: 4,
  fullscreen: 3,
  drawer: 2,
  nested: 1,
};

export class UniversalNavigationEngine {
  private static instance: UniversalNavigationEngine | null = null;

  private steps: NavigationStep[] = [{ key: 'MOD-01', moduleId: 'MOD-01', label: 'Dashboard' }];
  private cursor = 0;
  private overlays: OverlayLayerEntry[] = [];
  private screenGuards: Map<string, ScreenGuardConfig> = new Map();
  private scrollPositions: Map<string, number> = new Map();
  private pendingConfirmation: PendingBackConfirmation | null = null;
  private orderCounter = 0;
  private listeners: Set<() => void> = new Set();

  private constructor() {}

  public static getInstance(): UniversalNavigationEngine {
    if (!UniversalNavigationEngine.instance) {
      UniversalNavigationEngine.instance = new UniversalNavigationEngine();
    }
    return UniversalNavigationEngine.instance;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[UniversalNavigationEngine] Listener error:', err);
      }
    }
  }

  public resetSession(initialModuleId: ModuleId = 'MOD-01', label = 'Dashboard'): void {
    this.steps = [{ key: initialModuleId, moduleId: initialModuleId, label }];
    this.cursor = 0;
    this.overlays = [];
    this.screenGuards.clear();
    this.scrollPositions.clear();
    this.pendingConfirmation = null;
    this.emit();
  }

  public pushStep(step: NavigationStep): boolean {
    const current = this.steps[this.cursor];
    if (current && current.key === step.key) {
      this.steps[this.cursor] = {
        ...current,
        label: step.label || current.label,
        onRestore: step.onRestore || current.onRestore,
      };
      return false;
    }

    const base = this.steps.slice(0, this.cursor + 1);
    base.push({ ...step });
    this.steps = base;
    this.cursor = this.steps.length - 1;
    this.emit();
    return true;
  }

  /**
   * Synchronizes a nested tab/sub-view transition inside the currently active module.
   * If the current top step is the bare module root (no subRoute), records the initial tab
   * cleanly without creating an artificial extra back hop, then pushes distinct sub-views.
   */
  public syncModuleSubStep(
    moduleId: ModuleId,
    subRoute: string,
    label: string,
    onRestore?: () => void
  ): boolean {
    const key = `${moduleId}:${subRoute}`;
    const current = this.steps[this.cursor];
    if (!current) {
      return this.pushStep({ key, moduleId, subRoute, label, onRestore });
    }

    if (current.key === key) {
      this.steps[this.cursor] = { ...current, label, onRestore };
      return false;
    }

    if (current.moduleId === moduleId && !current.subRoute) {
      this.steps[this.cursor] = {
        key,
        moduleId,
        subRoute,
        label,
        onRestore,
      };
      this.emit();
      return false;
    }

    return this.pushStep({ key, moduleId, subRoute, label, onRestore });
  }

  public registerOverlay(config: OverlayLayerConfig): () => void {
    this.orderCounter += 1;
    const entry: OverlayLayerEntry = { ...config, order: this.orderCounter };
    const existingIdx = this.overlays.findIndex((o) => o.id === config.id);
    if (existingIdx >= 0) {
      this.overlays[existingIdx] = { ...entry, order: this.overlays[existingIdx].order };
    } else {
      this.overlays.push(entry);
    }
    this.emit();

    return () => {
      const idx = this.overlays.findIndex((o) => o.id === config.id);
      if (idx >= 0) {
        this.overlays.splice(idx, 1);
        this.emit();
      }
    };
  }

  public registerScreenGuard(guard: ScreenGuardConfig): () => void {
    this.screenGuards.set(guard.key, guard);
    return () => {
      const current = this.screenGuards.get(guard.key);
      if (current === guard) {
        this.screenGuards.delete(guard.key);
      }
    };
  }

  public saveScrollPosition(key: string, scrollTop: number): void {
    if (!key) return;
    this.scrollPositions.set(key, Math.max(0, scrollTop));
  }

  public getScrollPosition(key: string): number {
    return this.scrollPositions.get(key) ?? 0;
  }

  public getTopOverlay(allowedPriorities?: OverlayPriority[]): OverlayLayerEntry | null {
    const candidates = allowedPriorities
      ? this.overlays.filter((o) => allowedPriorities.includes(o.priority))
      : this.overlays;

    if (candidates.length === 0) return null;

    const sorted = [...candidates].sort((a, b) => {
      const rankDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (rankDiff !== 0) return rankDiff;
      return b.order - a.order;
    });
    return sorted[0];
  }

  public hasAnyTransactionPending(): boolean {
    for (const overlay of this.overlays) {
      if (overlay.isTransactionPending?.()) return true;
    }
    const current = this.steps[this.cursor];
    if (current) {
      const guardByKey = this.screenGuards.get(current.key);
      const guardByModule = this.screenGuards.get(current.moduleId);
      if (guardByKey?.isTransactionPending?.() || guardByModule?.isTransactionPending?.()) {
        return true;
      }
    }
    return false;
  }

  public dismissPendingConfirmation(): void {
    if (this.pendingConfirmation) {
      this.pendingConfirmation = null;
      this.emit();
    }
  }

  public confirmPendingBack(): void {
    const pending = this.pendingConfirmation;
    if (!pending) return;
    this.pendingConfirmation = null;
    this.emit();
    pending.onConfirm();
  }

  private getActiveScreenGuard(): ScreenGuardConfig | null {
    const current = this.steps[this.cursor];
    if (!current) return null;
    return this.screenGuards.get(current.key) || this.screenGuards.get(current.moduleId) || null;
  }

  public requestBack(
    source: BackTriggerSource = 'ui_button',
    options?: { bypassConfirmation?: boolean }
  ): BackExecutionResult {
    // 1. If a safety confirmation dialog is already open, Back/Escape cancels it safely.
    if (this.pendingConfirmation) {
      const currentConfirm = this.pendingConfirmation;
      this.pendingConfirmation = null;
      this.emit();
      currentConfirm.onCancel();
      return {
        handled: true,
        blocked: false,
        exitedToRoot: false,
        action: 'confirm_closed',
      };
    }

    // 2. Priority overlay stack: confirm -> modal -> fullscreen -> drawer -> nested
    const allowedForEscape: OverlayPriority[] = ['confirm', 'modal', 'fullscreen', 'drawer'];
    const topOverlay = this.getTopOverlay(
      source === 'escape_key' ? allowedForEscape : undefined
    );

    if (topOverlay) {
      if (topOverlay.isTransactionPending?.()) {
        this.pendingConfirmation = {
          id: `tx-lock-${Date.now()}`,
          kind: 'transaction_locked',
          title: 'Transaction In Progress',
          message:
            topOverlay.pendingTransactionMessage ||
            'A financial transaction is currently processing. Leaving now could hide confirmation status, and it will not cancel a submitted payment.',
          confirmLabel: 'Stay on Payment Screen',
          cancelLabel: 'Close Notice',
          onConfirm: () => {},
          onCancel: () => {},
        };
        this.emit();
        return {
          handled: true,
          blocked: true,
          exitedToRoot: false,
          action: 'transaction_blocked',
        };
      }

      if (!options?.bypassConfirmation && topOverlay.isDirty?.()) {
        this.pendingConfirmation = {
          id: `unsaved-overlay-${Date.now()}`,
          kind: 'unsaved',
          title: 'Discard Unsaved Changes?',
          message:
            topOverlay.unsavedMessage ||
            `You have unsaved entries${topOverlay.label ? ` in ${topOverlay.label}` : ''}. Going back will close this view without saving.`,
          confirmLabel: 'Discard & Go Back',
          cancelLabel: 'Keep Editing',
          onConfirm: () => {
            topOverlay.close();
          },
          onCancel: () => {},
        };
        this.emit();
        return {
          handled: true,
          blocked: true,
          exitedToRoot: false,
          action: 'confirmation_opened',
        };
      }

      topOverlay.close();
      this.emit();
      return {
        handled: true,
        blocked: false,
        exitedToRoot: false,
        action: 'overlay_closed',
      };
    }

    // Escape key ONLY closes overlays/dialogs/drawers, not top-level page history
    if (source === 'escape_key') {
      return {
        handled: false,
        blocked: false,
        exitedToRoot: false,
        action: 'root',
      };
    }

    // 3. Screen-level guard (inline forms & pending transactions) before leaving module/tab
    const currentStep = this.steps[this.cursor];
    const screenGuard = this.getActiveScreenGuard();
    const canStepBack =
      this.cursor > 0 || (currentStep && currentStep.moduleId !== 'MOD-01');

    if (screenGuard) {
      if (screenGuard.isTransactionPending?.()) {
        this.pendingConfirmation = {
          id: `screen-tx-lock-${Date.now()}`,
          kind: 'transaction_locked',
          title: 'Financial Operation Pending',
          message:
            screenGuard.pendingTransactionMessage ||
            'Please wait until the current financial operation finishes before navigating back.',
          confirmLabel: 'Stay & Wait',
          cancelLabel: 'Close',
          onConfirm: () => {},
          onCancel: () => {},
        };
        this.emit();
        return {
          handled: true,
          blocked: true,
          exitedToRoot: false,
          action: 'transaction_blocked',
        };
      }

      if (canStepBack && !options?.bypassConfirmation && screenGuard.isDirty?.()) {
        this.pendingConfirmation = {
          id: `unsaved-screen-${Date.now()}`,
          kind: 'unsaved',
          title: 'Leave Screen With Unsaved Form Data?',
          message:
            screenGuard.unsavedMessage ||
            'You have unfinished entries on this screen. Your draft stays saved for this session, or you can stay to finish submitting.',
          confirmLabel: 'Go Back (Keep Draft)',
          cancelLabel: 'Stay Here',
          onConfirm: () => {
            this.performStepBack();
          },
          onCancel: () => {},
        };
        this.emit();
        return {
          handled: true,
          blocked: true,
          exitedToRoot: false,
          action: 'confirmation_opened',
        };
      }
    }

    // 4. Step-by-step visited history back
    if (this.cursor > 0) {
      const targetStep = this.performStepBack();
      return {
        handled: true,
        blocked: false,
        exitedToRoot: false,
        action: 'step_back',
        step: targetStep || undefined,
      };
    }

    // Fallback if deep-linked to a non-Dashboard module at index 0
    if (currentStep && currentStep.moduleId !== 'MOD-01') {
      this.steps = [
        { key: 'MOD-01', moduleId: 'MOD-01', label: 'Dashboard' },
        currentStep,
      ];
      this.cursor = 0;
      this.emit();
      return {
        handled: true,
        blocked: false,
        exitedToRoot: false,
        action: 'step_back',
        step: this.steps[0],
      };
    }

    // 5. At Root (MOD-01, cursor === 0, no overlays)
    return {
      handled: false,
      blocked: false,
      exitedToRoot: true,
      action: 'root',
    };
  }

  private performStepBack(): NavigationStep | null {
    if (this.cursor <= 0) return null;
    this.cursor -= 1;
    const target = this.steps[this.cursor] || null;
    if (target?.onRestore) {
      try {
        target.onRestore();
      } catch (err) {
        console.error('[UniversalNavigationEngine] Restore step error:', err);
      }
    }
    this.emit();
    return target;
  }

  public goForward(): NavigationStep | null {
    if (this.pendingConfirmation || this.overlays.length > 0) {
      return null;
    }
    if (this.cursor >= this.steps.length - 1) {
      return null;
    }
    const guard = this.getActiveScreenGuard();
    if (guard?.isTransactionPending?.()) {
      return null;
    }
    this.cursor += 1;
    const target = this.steps[this.cursor] || null;
    if (target?.onRestore) {
      try {
        target.onRestore();
      } catch (err) {
        console.error('[UniversalNavigationEngine] Forward restore error:', err);
      }
    }
    this.emit();
    return target;
  }

  public getSnapshot(): NavigationSnapshot {
    const currentStep = this.steps[this.cursor] || null;
    const topOverlay = this.getTopOverlay();
    const canStepBack =
      this.cursor > 0 || Boolean(currentStep && currentStep.moduleId !== 'MOD-01');
    const canGoBack = this.overlays.length > 0 || canStepBack;
    const canGoForward = this.cursor < this.steps.length - 1 && this.overlays.length === 0;

    let previousLabel: string | null = null;
    if (topOverlay?.label) {
      previousLabel = `Close ${topOverlay.label}`;
    } else if (this.cursor > 0) {
      previousLabel = this.steps[this.cursor - 1]?.label || 'Previous';
    } else if (currentStep && currentStep.moduleId !== 'MOD-01') {
      previousLabel = 'Dashboard';
    }

    const nextLabel =
      this.cursor < this.steps.length - 1 ? this.steps[this.cursor + 1]?.label || 'Next' : null;

    return {
      steps: [...this.steps],
      cursor: this.cursor,
      currentStep,
      overlayCount: this.overlays.length,
      topOverlayLabel: topOverlay?.label || null,
      canGoBack,
      canGoForward,
      previousLabel,
      nextLabel,
      pendingConfirmation: this.pendingConfirmation,
      hasActiveOverlayOrNested: this.overlays.length > 0,
    };
  }
}
