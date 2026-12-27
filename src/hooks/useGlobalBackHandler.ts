/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * React Hooks & Module Active Context for Universal M2 Back Navigation
 * Connects modals, drawers, fullscreen views, nested tabs, unsaved form guards,
 * and pending financial transaction locks into UniversalNavigationEngine.
 */

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  NavigationSnapshot,
  OverlayPriority,
  UniversalNavigationEngine,
} from '../core/navigation-engine';
import { ModuleId } from '../core/types';

export const ModuleActiveContext = createContext<boolean>(true);

export function useIsModuleActive(): boolean {
  return useContext(ModuleActiveContext);
}

export function useNavigationSnapshot(): NavigationSnapshot {
  const engine = UniversalNavigationEngine.getInstance();
  const [snapshot, setSnapshot] = useState<NavigationSnapshot>(() => engine.getSnapshot());

  useEffect(() => {
    setSnapshot(engine.getSnapshot());
    return engine.subscribe(() => {
      setSnapshot(engine.getSnapshot());
    });
  }, [engine]);

  return snapshot;
}

export interface UseBackLayerOptions {
  id: string;
  priority: OverlayPriority;
  isOpen: boolean;
  onClose: () => void;
  label?: string;
  isDirty?: () => boolean;
  isTransactionPending?: () => boolean;
  unsavedMessage?: string;
  pendingTransactionMessage?: string;
  ignoreModuleActive?: boolean;
}

/**
 * Registers an open modal, dialog, fullscreen preview, drawer, or nested pane
 * onto the global back-navigation priority stack while `isOpen` and module active.
 */
export function useBackLayer({
  id,
  priority,
  isOpen,
  onClose,
  label,
  isDirty,
  isTransactionPending,
  unsavedMessage,
  pendingTransactionMessage,
  ignoreModuleActive = false,
}: UseBackLayerOptions): void {
  const isModuleActive = useIsModuleActive();
  const effectiveOpen = isOpen && (ignoreModuleActive || isModuleActive);

  const onCloseRef = useRef(onClose);
  const isDirtyRef = useRef(isDirty);
  const isTxPendingRef = useRef(isTransactionPending);

  onCloseRef.current = onClose;
  isDirtyRef.current = isDirty;
  isTxPendingRef.current = isTransactionPending;

  useEffect(() => {
    if (!effectiveOpen) return;
    const engine = UniversalNavigationEngine.getInstance();
    return engine.registerOverlay({
      id,
      priority,
      label,
      close: () => onCloseRef.current(),
      isDirty: () => Boolean(isDirtyRef.current?.()),
      isTransactionPending: () => Boolean(isTxPendingRef.current?.()),
      unsavedMessage,
      pendingTransactionMessage,
    });
  }, [effectiveOpen, id, priority, label, unsavedMessage, pendingTransactionMessage]);
}

export interface UseScreenBackGuardOptions {
  moduleId: ModuleId;
  subRoute?: string;
  isDirty?: () => boolean;
  isTransactionPending?: () => boolean;
  unsavedMessage?: string;
  pendingTransactionMessage?: string;
}

/**
 * Protects inline module forms and pending operations from accidental back navigation.
 */
export function useScreenBackGuard({
  moduleId,
  subRoute,
  isDirty,
  isTransactionPending,
  unsavedMessage,
  pendingTransactionMessage,
}: UseScreenBackGuardOptions): void {
  const isModuleActive = useIsModuleActive();
  const isDirtyRef = useRef(isDirty);
  const isTxPendingRef = useRef(isTransactionPending);

  isDirtyRef.current = isDirty;
  isTxPendingRef.current = isTransactionPending;

  useEffect(() => {
    if (!isModuleActive) return;
    const engine = UniversalNavigationEngine.getInstance();
    const key = subRoute ? `${moduleId}:${subRoute}` : moduleId;
    return engine.registerScreenGuard({
      key,
      moduleId,
      isDirty: () => Boolean(isDirtyRef.current?.()),
      isTransactionPending: () => Boolean(isTxPendingRef.current?.()),
      unsavedMessage,
      pendingTransactionMessage,
    });
  }, [isModuleActive, moduleId, subRoute, unsavedMessage, pendingTransactionMessage]);
}

export interface UseNestedTabBackOptions<T extends string> {
  moduleId: ModuleId;
  activeTab: T;
  setActiveTab: (tab: T) => void;
  getTabLabel: (tab: T) => string;
}

/**
 * Records nested tab switches onto the global step-by-step navigation stack
 * so device Back / Browser Back / Header Back restores each visited tab cleanly.
 */
export function useNestedTabBack<T extends string>({
  moduleId,
  activeTab,
  setActiveTab,
  getTabLabel,
}: UseNestedTabBackOptions<T>): void {
  const isModuleActive = useIsModuleActive();
  const setActiveTabRef = useRef(setActiveTab);
  const getTabLabelRef = useRef(getTabLabel);
  const restoringTabRef = useRef<T | null>(null);

  setActiveTabRef.current = setActiveTab;
  getTabLabelRef.current = getTabLabel;

  useEffect(() => {
    if (!isModuleActive) return;
    const engine = UniversalNavigationEngine.getInstance();

    if (restoringTabRef.current === activeTab) {
      restoringTabRef.current = null;
      return;
    }

    const label = getTabLabelRef.current(activeTab);
    engine.syncModuleSubStep(moduleId, activeTab, label, () => {
      restoringTabRef.current = activeTab;
      setActiveTabRef.current(activeTab);
    });
  }, [isModuleActive, moduleId, activeTab]);
}
