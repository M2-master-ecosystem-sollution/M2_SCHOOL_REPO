/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * M2 Schools - Multi-School Management System
 * Version 1.0.0
 * Master Application Root
 * Role-Isolated Routing, Silent Responsive Auto-Fit, Profile Management & Locked Nav Actions
 */

import React, { Suspense, lazy, useState, useEffect, useCallback, useMemo, useRef, useLayoutEffect } from 'react';
import { useM2Core } from './hooks/useM2Core';
import { useViewportAutoFit } from './hooks/useViewportAutoFit';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { useAppLanguage } from './core/i18n';
import { ModuleId } from './core/types';
import { UserPermissionEngine } from './core/permission-engine';
import {
  BackTriggerSource,
  UniversalNavigationEngine,
} from './core/navigation-engine';
import {
  ModuleActiveContext,
  useBackLayer,
  useNavigationSnapshot,
} from './hooks/useGlobalBackHandler';
import { TopBar } from './components/layout/TopBar';
import { NavigationSidebar, MODULE_ICONS } from './components/layout/NavigationSidebar';
import { ModuleNavigationHeader } from './components/layout/ModuleNavigationHeader';
import { BottomNavigationBar } from './components/layout/BottomNavigationBar';
import { InstallAppModal } from './components/pwa/InstallAppModal';
import { AuditInspectorModal } from './components/common/AuditInspectorModal';
import { ChangePasswordModal } from './components/auth/ChangePasswordModal';
import { AutoRecoveryBoundary } from './components/common/AutoRecoveryBoundary';
import { MasterTrackingConsentModal } from './components/common/MasterTrackingConsentModal';
import { NavigationConfirmDialog } from './components/common/NavigationConfirmDialog';
import { MasterTrackingConsentEngine } from './core/master-tracking-consent';

// Authoritative Modules (Dashboard eager; secondary modules code-split with React.lazy)
import { DashboardModule } from './modules/dashboard/DashboardModule';
import { LoginView } from './components/auth/LoginView';
import { WelcomeLoadingScreen } from './components/auth/WelcomeLoadingScreen';
import { AlertCircle, ArrowRight, LayoutDashboard, Puzzle, WifiOff, X } from 'lucide-react';
import { getRoleSkinTheme } from './core/theme-skins';
import { fetchMySubscriptionStatus } from './lib/subscription-api';

const StudentLogModule = lazy(() =>
  import('./modules/student-log/StudentLogModule').then((m) => ({ default: m.StudentLogModule }))
);
const CurrentTermModule = lazy(() =>
  import('./modules/current-term/CurrentTermModule').then((m) => ({ default: m.CurrentTermModule }))
);
const NewStudentModule = lazy(() =>
  import('./modules/new-student/NewStudentModule').then((m) => ({ default: m.NewStudentModule }))
);
const GraduationListModule = lazy(() =>
  import('./modules/graduation-list/GraduationListModule').then((m) => ({ default: m.GraduationListModule }))
);
const CommunicationModule = lazy(() =>
  import('./modules/communication/CommunicationModule').then((m) => ({ default: m.CommunicationModule }))
);
const AdminManagementModule = lazy(() =>
  import('./modules/admin-management/AdminManagementModule').then((m) => ({ default: m.AdminManagementModule }))
);
const TeacherManagementModule = lazy(() =>
  import('./modules/teacher-management/TeacherManagementModule').then((m) => ({ default: m.TeacherManagementModule }))
);
const AppBackupModule = lazy(() =>
  import('./modules/app-backup/AppBackupModule').then((m) => ({ default: m.AppBackupModule }))
);
const AppUpdateModule = lazy(() =>
  import('./modules/app-update/AppUpdateModule').then((m) => ({ default: m.AppUpdateModule }))
);
const ProfileModule = lazy(() =>
  import('./modules/profile/ProfileModule').then((m) => ({ default: m.ProfileModule }))
);
const M2AlphaLibraryModule = lazy(() =>
  import('./modules/library/M2AlphaLibraryModule').then((m) => ({ default: m.M2AlphaLibraryModule }))
);
const ChildTrackingConnectorModule = lazy(() =>
  import('./modules/child-tracking-connector/ChildTrackingConnectorModule').then((m) => ({
    default: m.ChildTrackingConnectorModule,
  }))
);
const DynamicModuleRenderer = lazy(() =>
  import('./components/modules/DynamicModuleRenderer').then((m) => ({ default: m.DynamicModuleRenderer }))
);
const ParentGuardianModule = lazy(() =>
  import('./modules/parent-guardian/ParentGuardianModule').then((m) => ({ default: m.ParentGuardianModule }))
);
const ExpensesModule = lazy(() =>
  import('./modules/expenses/ExpensesModule').then((m) => ({ default: m.ExpensesModule }))
);
const PayrollModule = lazy(() =>
  import('./modules/payroll/PayrollModule').then((m) => ({ default: m.PayrollModule }))
);
const IdCardsModule = lazy(() =>
  import('./modules/id-cards/IdCardsModule').then((m) => ({ default: m.IdCardsModule }))
);
const CbtExamsModule = lazy(() =>
  import('./modules/cbt/CbtExamsModule').then((m) => ({ default: m.CbtExamsModule }))
);
const TimetableModule = lazy(() =>
  import('./modules/timetable/TimetableModule').then((m) => ({ default: m.TimetableModule }))
);
const WhatsAppAlertsModule = lazy(() =>
  import('./modules/whatsapp-alerts/WhatsAppAlertsModule').then((m) => ({ default: m.WhatsAppAlertsModule }))
);
const InventoryModule = lazy(() =>
  import('./modules/inventory/InventoryModule').then((m) => ({ default: m.InventoryModule }))
);
const HostelModule = lazy(() =>
  import('./modules/hostel/HostelModule').then((m) => ({ default: m.HostelModule }))
);
const StockManagementModule = lazy(() =>
  import('./modules/operations/SchoolOosModules').then((m) => ({ default: m.StockManagementModule }))
);
const RequestManagementModule = lazy(() =>
  import('./modules/operations/SchoolOosModules').then((m) => ({ default: m.RequestManagementModule }))
);
const ProcurementManagementModule = lazy(() =>
  import('./modules/operations/SchoolOosModules').then((m) => ({ default: m.ProcurementManagementModule }))
);
const MaintenanceManagementModule = lazy(() =>
  import('./modules/operations/SchoolOosModules').then((m) => ({ default: m.MaintenanceManagementModule }))
);
const SchoolActivitiesModule = lazy(() =>
  import('./modules/operations/SchoolOosModules').then((m) => ({ default: m.SchoolActivitiesModule }))
);
const OperationsReportsModule = lazy(() =>
  import('./modules/operations/SchoolOosModules').then((m) => ({ default: m.OperationsReportsModule }))
);
const SubscriptionModule = lazy(() =>
  import('./modules/subscriptions/SubscriptionModule').then((m) => ({ default: m.SubscriptionModule }))
);
const SubscriptionRecoveryPortal = lazy(() =>
  import('./modules/subscriptions/SubscriptionRecoveryPortal').then((m) => ({
    default: m.SubscriptionRecoveryPortal,
  }))
);

const ModuleChunkFallback: React.FC = () => (
  <div className="m2-glass-card rounded-2xl p-6 space-y-4 animate-pulse">
    <div className="h-5 w-48 bg-slate-800 rounded-lg" />
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="h-20 bg-slate-900/80 rounded-xl" />
      <div className="h-20 bg-slate-900/80 rounded-xl" />
      <div className="h-20 bg-slate-900/80 rounded-xl" />
    </div>
    <div className="h-44 bg-slate-900/70 rounded-xl" />
  </div>
);

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as any)?.standalone === true
  );
}

export default function App() {
  // Silent background auto-fit engine across all device screens
  useViewportAutoFit();

  const { modules, activeTenant, permissionEngine, userSession, chatEngine, logout } = useM2Core();
  const isOnline = useNetworkStatus();
  const { t } = useAppLanguage();
  const navEngine = UniversalNavigationEngine.getInstance();
  const navSnapshot = useNavigationSnapshot();
  const [isAdminSubRestricted, setIsAdminSubRestricted] = useState(false);
  const [hasEnteredPortal, setHasEnteredPortal] = useState(false);

  const checkAdminSubscription = useCallback(async () => {
    if (!userSession || userSession.role !== 'school_admin') {
      setIsAdminSubRestricted(false);
      return;
    }
    try {
      const sub = await fetchMySubscriptionStatus();
      setIsAdminSubRestricted(Boolean(sub?.isAdminRestricted));
    } catch {
      // Do not falsely lock admin out if network check temporarily fails
    }
  }, [userSession]);

  useEffect(() => {
    void checkAdminSubscription();
  }, [checkAdminSubscription, activeTenant.id]);

  // Visited modules cache for preserving form drafts, filters, pagination, and tabs across Back/Forward
  const [visitedModules, setVisitedModules] = useState<ModuleId[]>(['MOD-01']);
  const lastSessionKeyRef = useRef<string>('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshRevision, setRefreshRevision] = useState(0);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isTrackingConsentOpen, setIsTrackingConsentOpen] = useState(false);
  const [trackingPromptTrigger, setTrackingPromptTrigger] = useState<'post_login' | 'manual'>('manual');
  const [rootBackToastVisible, setRootBackToastVisible] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const suppressPopCountRef = useRef(0);
  const lastSyncedCursorRef = useRef(0);
  const prevOverlayCountRef = useRef(0);
  const lastBackActionAtRef = useRef(0);
  const rootExitArmedAtRef = useRef(0);
  const touchSwipeStartRef = useRef<{ x: number; y: number; ts: number } | null>(null);

  const activeModuleId: ModuleId = navSnapshot.currentStep?.moduleId || 'MOD-01';
  const activeStepKey: string = navSnapshot.currentStep?.key || activeModuleId;
  const roleSkin = getRoleSkinTheme(userSession?.role);
  const consentEngine = MasterTrackingConsentEngine.getInstance();

  const getModuleLabel = useCallback(
    (id: ModuleId): string => {
      const meta = modules.find((m) => m.id === id);
      return meta?.displayName || meta?.currentName || (id === 'MOD-01' ? 'Dashboard' : id);
    },
    [modules]
  );

  // Register mobile navigation drawer in global overlay priority stack
  useBackLayer({
    id: 'app-mobile-nav-drawer',
    priority: 'drawer',
    isOpen: isMobileMenuOpen,
    onClose: () => setIsMobileMenuOpen(false),
    label: 'Navigation Menu',
    ignoreModuleActive: true,
  });

  useEffect(() => {
    const syncUnread = () => {
      setUnreadChatCount(chatEngine.getTotalUnreadCount(userSession, activeTenant.id));
    };
    syncUnread();
    const unsub = chatEngine.subscribe(syncUnread);
    return () => unsub();
  }, [chatEngine, userSession, activeTenant.id]);

  // Save & restore scroll position per screen key across step-by-step Back/Forward
  const prevStepKeyRef = useRef<string>(activeStepKey);
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (prevStepKeyRef.current !== activeStepKey) {
      navEngine.saveScrollPosition(prevStepKeyRef.current, container.scrollTop);
      prevStepKeyRef.current = activeStepKey;
    }
    const targetTop = navEngine.getScrollPosition(activeStepKey);
    const rafId = window.requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = targetTop;
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeStepKey, navEngine]);

  const handleModuleContainerScroll = useCallback(() => {
    if (scrollContainerRef.current) {
      navEngine.saveScrollPosition(activeStepKey, scrollContainerRef.current.scrollTop);
    }
  }, [activeStepKey, navEngine]);

  // Refresh & Optimize whole app safely across server-session and fallback modes
  const handleRefreshAndOptimize = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const { clearTransientCaches } = await import('./core/auto-recovery');
      await clearTransientCaches();

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('resize'));
        window.scrollTo({ top: 0, behavior: 'smooth' });

        try {
          const res = await fetch('/api/auth/session', {
            method: 'GET',
            credentials: 'include',
          });
          if (res.ok) {
            const data = await res.json();
            if (data.authenticated) {
              window.location.reload();
              return;
            }
          }
        } catch {
          // Offline fallback handled below
        }
      }

      setVisitedModules([activeModuleId]);
      setRefreshRevision((prev) => prev + 1);
      setIsMobileMenuOpen(false);
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, activeModuleId]);

  // Navigate to module with duplicate click prevention & unified history recording
  const handleNavigateToModule = useCallback(
    (id: string) => {
      const target = id as ModuleId;
      if (target === activeModuleId && !navEngine.getSnapshot().overlayCount) {
        setIsMobileMenuOpen(false);
        return;
      }

      if (navEngine.hasAnyTransactionPending()) {
        navEngine.requestBack('ui_button');
        return;
      }

      if (scrollContainerRef.current) {
        navEngine.saveScrollPosition(activeStepKey, scrollContainerRef.current.scrollTop);
      }

      setVisitedModules((prev) => (prev.includes(target) ? prev : [...prev, target]));
      navEngine.pushStep({
        key: target,
        moduleId: target,
        label: getModuleLabel(target),
      });
      setIsMobileMenuOpen(false);
    },
    [activeModuleId, activeStepKey, getModuleLabel, navEngine]
  );

  // Ordered list of installed & authorized modules matching the sidebar sequence
  const orderedAccessibleModules = useMemo(() => {
    if (!userSession) return [];
    const authorized = modules.filter(
      (mod) =>
        mod.status === 'installed' &&
        permissionEngine.canAccessModule(mod.id, userSession, activeTenant.id)
    );
    const standardModules = authorized.filter((m) => m.id !== 'MOD-07');
    const adminModule = authorized.find((m) => m.id === 'MOD-07');
    return adminModule ? [...standardModules, adminModule] : standardModules;
  }, [modules, permissionEngine, userSession, activeTenant.id]);

  const currentModuleIndex = orderedAccessibleModules.findIndex((m) => m.id === activeModuleId);
  const sequentialNextModule =
    currentModuleIndex >= 0 && currentModuleIndex < orderedAccessibleModules.length - 1
      ? orderedAccessibleModules[currentModuleIndex + 1]
      : null;

  const canGoBack = navSnapshot.canGoBack;
  const canGoForward =
    navSnapshot.canGoForward ||
    (navSnapshot.overlayCount === 0 && Boolean(sequentialNextModule));

  const executeUnifiedBack = useCallback(
    (source: BackTriggerSource = 'ui_button') => {
      const now = Date.now();
      if (source === 'edge_swipe' && now - lastBackActionAtRef.current < 260) {
        return;
      }
      lastBackActionAtRef.current = now;

      if (scrollContainerRef.current) {
        navEngine.saveScrollPosition(activeStepKey, scrollContainerRef.current.scrollTop);
      }

      const prevCursor = navEngine.getSnapshot().cursor;
      const result = navEngine.requestBack(source);

      if (source !== 'native_back' && result.action === 'step_back') {
        const nextSnap = navEngine.getSnapshot();
        if (nextSnap.cursor < prevCursor && typeof window !== 'undefined') {
          lastSyncedCursorRef.current = nextSnap.cursor;
          if (window.history.state?.__m2Nav && window.history.state?.kind === 'step') {
            suppressPopCountRef.current += 1;
            window.history.back();
          } else {
            window.history.replaceState(
              {
                __m2Nav: true,
                kind: nextSnap.cursor === 0 ? 'root' : 'step',
                stepIndex: nextSnap.cursor,
                moduleId: nextSnap.currentStep?.moduleId || 'MOD-01',
                subRoute: nextSnap.currentStep?.subRoute,
              },
              '',
              `#${nextSnap.currentStep?.moduleId || 'MOD-01'}`
            );
          }
        }
      }

      if (result.step?.moduleId) {
        setVisitedModules((prev) =>
          prev.includes(result.step!.moduleId) ? prev : [...prev, result.step!.moduleId]
        );
      }
    },
    [activeStepKey, navEngine]
  );

  const handleGoBack = useCallback(() => {
    executeUnifiedBack('ui_button');
  }, [executeUnifiedBack]);

  const handleGoForward = useCallback(() => {
    if (navSnapshot.canGoForward) {
      const nextStep = navEngine.goForward();
      if (nextStep) {
        setVisitedModules((prev) =>
          prev.includes(nextStep.moduleId) ? prev : [...prev, nextStep.moduleId]
        );
        if (typeof window !== 'undefined') {
          lastSyncedCursorRef.current = navEngine.getSnapshot().cursor;
          window.history.pushState(
            {
              __m2Nav: true,
              kind: 'step',
              stepIndex: lastSyncedCursorRef.current,
              moduleId: nextStep.moduleId,
              subRoute: nextStep.subRoute,
            },
            '',
            `#${nextStep.moduleId}`
          );
        }
      }
      return;
    }

    if (sequentialNextModule) {
      handleNavigateToModule(sequentialNextModule.id);
    }
  }, [navSnapshot.canGoForward, navEngine, sequentialNextModule, handleNavigateToModule]);

  // Synchronize step advances & overlay guards with browser history for Android/iOS/Desktop native Back & Forward
  useEffect(() => {
    if (!userSession || typeof window === 'undefined') return;

    const currentCursor = navSnapshot.cursor;
    const overlayCount = navSnapshot.overlayCount;

    if (currentCursor > lastSyncedCursorRef.current) {
      lastSyncedCursorRef.current = currentCursor;
      window.history.pushState(
        {
          __m2Nav: true,
          kind: 'step',
          stepIndex: currentCursor,
          moduleId: activeModuleId,
          subRoute: navSnapshot.currentStep?.subRoute,
        },
        '',
        `#${activeModuleId}`
      );
    } else if (currentCursor < lastSyncedCursorRef.current) {
      lastSyncedCursorRef.current = currentCursor;
    }

    if (overlayCount > 0 && prevOverlayCountRef.current === 0) {
      if (window.history.state?.kind !== 'overlay_guard') {
        window.history.pushState(
          {
            __m2Nav: true,
            kind: 'overlay_guard',
            stepIndex: currentCursor,
            moduleId: activeModuleId,
          },
          '',
          `#${activeModuleId}`
        );
      }
    } else if (overlayCount === 0 && prevOverlayCountRef.current > 0) {
      if (window.history.state?.__m2Nav && window.history.state?.kind === 'overlay_guard') {
        suppressPopCountRef.current += 1;
        window.history.back();
      }
    }

    prevOverlayCountRef.current = overlayCount;
  }, [
    userSession,
    navSnapshot.cursor,
    navSnapshot.overlayCount,
    navSnapshot.currentStep?.subRoute,
    activeModuleId,
  ]);

  // Native Browser / Android Back / Forward listener (`popstate`) + Hash deep-link listener
  useEffect(() => {
    if (!userSession || typeof window === 'undefined') return;

    const handlePopState = (event: PopStateEvent) => {
      if (suppressPopCountRef.current > 0) {
        suppressPopCountRef.current -= 1;
        return;
      }

      const snap = navEngine.getSnapshot();
      const incomingState = event.state;

      // Browser Forward pressed across recorded step history
      if (
        incomingState?.__m2Nav &&
        incomingState.kind === 'step' &&
        typeof incomingState.stepIndex === 'number' &&
        incomingState.stepIndex > snap.cursor
      ) {
        const forwarded = navEngine.goForward();
        if (forwarded) {
          lastSyncedCursorRef.current = navEngine.getSnapshot().cursor;
          setVisitedModules((prev) =>
            prev.includes(forwarded.moduleId) ? prev : [...prev, forwarded.moduleId]
          );
        }
        return;
      }

      // Native Back (Android hardware back / edge-swipe / iOS swipe / Browser back)
      lastBackActionAtRef.current = Date.now();
      const result = navEngine.requestBack('native_back');
      const afterSnap = navEngine.getSnapshot();

      if (result.blocked) {
        window.history.pushState(
          {
            __m2Nav: true,
            kind: 'overlay_guard',
            stepIndex: afterSnap.cursor,
            moduleId: afterSnap.currentStep?.moduleId || 'MOD-01',
          },
          '',
          `#${afterSnap.currentStep?.moduleId || 'MOD-01'}`
        );
        return;
      }

      if (result.action === 'confirm_closed' || result.action === 'overlay_closed') {
        if (afterSnap.overlayCount > 0) {
          window.history.pushState(
            {
              __m2Nav: true,
              kind: 'overlay_guard',
              stepIndex: afterSnap.cursor,
              moduleId: afterSnap.currentStep?.moduleId || 'MOD-01',
            },
            '',
            `#${afterSnap.currentStep?.moduleId || 'MOD-01'}`
          );
        }
        return;
      }

      if (result.action === 'step_back') {
        lastSyncedCursorRef.current = afterSnap.cursor;
        if (result.step?.moduleId) {
          setVisitedModules((prev) =>
            prev.includes(result.step!.moduleId) ? prev : [...prev, result.step!.moduleId]
          );
        }
        const targetId = afterSnap.currentStep?.moduleId || 'MOD-01';
        if (window.location.hash !== `#${targetId}`) {
          window.history.replaceState(
            {
              __m2Nav: true,
              kind: afterSnap.cursor === 0 ? 'root' : 'step',
              stepIndex: afterSnap.cursor,
              moduleId: targetId,
              subRoute: afterSnap.currentStep?.subRoute,
            },
            '',
            `#${targetId}`
          );
        }
        return;
      }

      if (result.exitedToRoot && isStandalonePwa()) {
        const now = Date.now();
        if (now - rootExitArmedAtRef.current < 2200) {
          return;
        }
        rootExitArmedAtRef.current = now;
        setRootBackToastVisible(true);
        window.setTimeout(() => setRootBackToastVisible(false), 2200);
        window.history.pushState(
          { __m2Nav: true, kind: 'root_guard', stepIndex: 0, moduleId: 'MOD-01' },
          '',
          '#MOD-01'
        );
      }
    };

    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '') as ModuleId;
      const currentId = navEngine.getSnapshot().currentStep?.moduleId;
      if (modules.some((m) => m.id === hash) && hash !== currentId) {
        handleNavigateToModule(hash);
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [userSession, navEngine, modules, handleNavigateToModule]);

  // Left-edge swipe-back gesture fallback (iOS standalone PWA & touch devices)
  useEffect(() => {
    if (!userSession || typeof window === 'undefined') return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (t.clientX <= 28) {
        touchSwipeStartRef.current = { x: t.clientX, y: t.clientY, ts: Date.now() };
      } else {
        touchSwipeStartRef.current = null;
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const start = touchSwipeStartRef.current;
      touchSwipeStartRef.current = null;
      if (!start || e.changedTouches.length === 0) return;

      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = Math.abs(t.clientY - start.y);
      const dt = Date.now() - start.ts;

      if (dt < 600 && dx >= 68 && dx > dy * 1.6 && navEngine.getSnapshot().canGoBack) {
        executeUnifiedBack('edge_swipe');
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [userSession, navEngine, executeUnifiedBack]);

  // Keyboard navigation shortcuts (Escape for overlays/dialogs, Alt+Left for Back, Alt+Right for Forward)
  useEffect(() => {
    if (!userSession) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const snap = navEngine.getSnapshot();
        if (snap.pendingConfirmation || snap.overlayCount > 0) {
          e.preventDefault();
          executeUnifiedBack('escape_key');
        }
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        executeUnifiedBack('keyboard_shortcut');
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleGoForward();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [userSession, navEngine, executeUnifiedBack, handleGoForward]);

  // Warn before page unload ONLY when an active financial transaction is in flight
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (navEngine.hasAnyTransactionPending()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [navEngine]);

  // Always open on Dashboard (MOD-01) on login, logout, or role/tenant change, and fallback if unauthorized
  useEffect(() => {
    const currentKey = userSession ? `${userSession.id}:${userSession.role}:${activeTenant.id}` : '';

    if (currentKey !== lastSessionKeyRef.current) {
      const hadSession = Boolean(lastSessionKeyRef.current);
      lastSessionKeyRef.current = currentKey;
      navEngine.resetSession('MOD-01', 'Dashboard');
      lastSyncedCursorRef.current = 0;
      prevOverlayCountRef.current = 0;
      setVisitedModules(['MOD-01']);
      setIsMobileMenuOpen(false);
      setIsPasswordModalOpen(false);
      if (hadSession && !currentKey) {
        setHasEnteredPortal(false);
      }
      if (typeof window !== 'undefined') {
        if (userSession) {
          window.history.replaceState(
            { __m2Nav: true, kind: 'root', stepIndex: 0, moduleId: 'MOD-01' },
            '',
            '#MOD-01'
          );
          if (isStandalonePwa()) {
            window.history.pushState(
              { __m2Nav: true, kind: 'root_guard', stepIndex: 0, moduleId: 'MOD-01' },
              '',
              '#MOD-01'
            );
          }
        } else if (window.location.hash) {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
      }

      if (userSession?.role === 'super_admin') {
        const consentState = consentEngine.getState();
        if (
          !consentState.hasPromptedOnce &&
          consentState.consentStatus === 'pending' &&
          !consentState.dismissedPostLoginForSession
        ) {
          setTrackingPromptTrigger('post_login');
          setIsTrackingConsentOpen(true);
        }
      } else {
        setIsTrackingConsentOpen(false);
      }
      return;
    }

    if (!userSession) return;
    if (!permissionEngine.canAccessModule(activeModuleId, userSession, activeTenant.id)) {
      const allowed = UserPermissionEngine.ROLE_ALLOWED_MODULES[userSession.role] || ['MOD-01'];
      const defaultTarget = allowed.includes('MOD-01') ? 'MOD-01' : (allowed[0] || 'MOD-01');
      handleNavigateToModule(defaultTarget);
    }
  }, [
    userSession,
    activeModuleId,
    activeTenant.id,
    permissionEngine,
    handleNavigateToModule,
    consentEngine,
    navEngine,
  ]);

  // Continuous operational telemetry ("how M2 Schools works") for M2 AI Master when consented
  useEffect(() => {
    if (!userSession) return;
    const currentMeta = modules.find((m) => m.id === activeModuleId);
    const activeModuleName = currentMeta?.displayName || currentMeta?.currentName || activeModuleId;
    const installedCount = modules.filter((m) => m.status === 'installed').length;

    const pushOperationalTelemetry = () => {
      consentEngine.reportOperationalHeartbeat({
        activeModuleId,
        activeModuleName,
        activeModulesCount: installedCount,
        session: userSession,
        tenantName: activeTenant.name,
      });
    };

    pushOperationalTelemetry();
    const timer = window.setInterval(pushOperationalTelemetry, 30000);
    return () => window.clearInterval(timer);
  }, [userSession, activeModuleId, modules, activeTenant.name, consentEngine]);

  // If unauthenticated, show the M2 Schools welcome/loading portal screen first, then LoginView
  if (!userSession) {
    if (!hasEnteredPortal) {
      return (
        <>
          <WelcomeLoadingScreen onEnterPortal={() => setHasEnteredPortal(true)} />
          <InstallAppModal />
        </>
      );
    }
    return (
      <>
        <LoginView onReopenWelcome={() => setHasEnteredPortal(false)} />
        <InstallAppModal />
      </>
    );
  }

  // Redirect ONLY restricted organization administrators (school_admin) to the Recovery Portal.
  // Ordinary users (teachers, students, School OOS, etc.) and Super Admin continue uninterrupted.
  if (userSession.role === 'school_admin' && isAdminSubRestricted) {
    return (
      <Suspense fallback={<div className="min-h-[100dvh] bg-[#020617]" />}>
        <SubscriptionRecoveryPortal
          onLogout={logout}
          onSubscriptionRestored={() => {
            setIsAdminSubRestricted(false);
            void checkAdminSubscription();
          }}
        />
      </Suspense>
    );
  }

  const activeModuleMeta = modules.find((m) => m.id === activeModuleId);
  const isInstalled = activeModuleMeta?.status === 'installed';
  const hasAccess = permissionEngine.canAccessModule(activeModuleId, userSession, activeTenant.id);

  const renderBuiltinModule = (modId: ModuleId) => {
    switch (modId) {
      case 'MOD-01':
        return <DashboardModule onNavigateToModule={handleNavigateToModule} />;
      case 'MOD-02':
        return <StudentLogModule onNavigateToModule={handleNavigateToModule} />;
      case 'MOD-03':
        return <CurrentTermModule />;
      case 'MOD-04':
        return <NewStudentModule onSuccessNavigate={() => handleNavigateToModule('MOD-02')} />;
      case 'MOD-05':
        return <GraduationListModule />;
      case 'MOD-06':
        return <CommunicationModule />;
      case 'MOD-07':
        return <AdminManagementModule />;
      case 'MOD-08':
        return <TeacherManagementModule />;
      case 'MOD-10':
        return <AppBackupModule />;
      case 'MOD-11':
        return <AppUpdateModule />;
      case 'MOD-12':
        return <ProfileModule />;
      case 'MOD-13':
        return <M2AlphaLibraryModule />;
      case 'MOD-14':
        return <ChildTrackingConnectorModule />;
      case 'MOD-15':
        return <ParentGuardianModule />;
      case 'MOD-16':
        return <ExpensesModule />;
      case 'MOD-17':
        return <PayrollModule />;
      case 'MOD-18':
        return <IdCardsModule />;
      case 'MOD-19':
        return <CbtExamsModule />;
      case 'MOD-20':
        return <TimetableModule />;
      case 'MOD-21':
        return <WhatsAppAlertsModule />;
      case 'MOD-22':
        return <InventoryModule />;
      case 'MOD-23':
        return <HostelModule />;
      case 'MOD-24':
        return <StockManagementModule />;
      case 'MOD-25':
        return <RequestManagementModule />;
      case 'MOD-26':
        return <ProcurementManagementModule />;
      case 'MOD-27':
        return <MaintenanceManagementModule />;
      case 'MOD-28':
        return <SchoolActivitiesModule />;
      case 'MOD-29':
        return <OperationsReportsModule />;
      case 'MOD-30':
        return <SubscriptionModule />;
      default:
        return <DashboardModule onNavigateToModule={handleNavigateToModule} />;
    }
  };

  const renderActiveModule = () => {
    if (!hasAccess) {
      return (
        <AutoRecoveryBoundary
          key={`fallback:${refreshRevision}`}
          mode="module"
          onRecover={() => handleNavigateToModule('MOD-01')}
        >
          <DashboardModule onNavigateToModule={handleNavigateToModule} />
        </AutoRecoveryBoundary>
      );
    }

    const activeBuiltinVisible = isInstalled && !activeModuleMeta?.isCustom;

    return (
      <>
        {visitedModules.map((modId) => {
          const modMeta = modules.find((m) => m.id === modId);
          if (
            !modMeta ||
            modMeta.status !== 'installed' ||
            modMeta.isCustom ||
            !permissionEngine.canAccessModule(modId, userSession, activeTenant.id)
          ) {
            return null;
          }
          const isCurrent = activeBuiltinVisible && activeModuleId === modId;
          return (
            <ModuleActiveContext.Provider key={modId} value={isCurrent}>
              <div className={isCurrent ? 'block' : 'hidden'} aria-hidden={!isCurrent}>
                <AutoRecoveryBoundary
                  key={`${modId}:${refreshRevision}`}
                  mode="module"
                  onRecover={() => handleNavigateToModule('MOD-01')}
                >
                  <Suspense fallback={<ModuleChunkFallback />}>
                    {renderBuiltinModule(modId)}
                  </Suspense>
                </AutoRecoveryBoundary>
              </div>
            </ModuleActiveContext.Provider>
          );
        })}

        {!isInstalled && (
          <div className="m2-glass-card rounded-xl p-8 text-center space-y-4">
            <div className="p-3 bg-slate-900/80 border border-slate-700/50 rounded-full w-12 h-12 flex items-center justify-center mx-auto text-slate-300">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">
                {activeModuleMeta?.canonicalName} ({activeModuleId}) is Uninstalled
              </h3>
            </div>
            <button
              type="button"
              onClick={() => handleNavigateToModule('MOD-07')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg transition-colors shadow-md cursor-pointer ${roleSkin.activeModuleClass}`}
            >
              Manage in Admin Module <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isInstalled && activeModuleMeta?.isCustom && (
          <AutoRecoveryBoundary
            key={`custom:${activeModuleId}:${refreshRevision}`}
            mode="module"
            onRecover={() => handleNavigateToModule('MOD-01')}
          >
            <Suspense fallback={<ModuleChunkFallback />}>
              <DynamicModuleRenderer
                module={activeModuleMeta}
                activeTenant={activeTenant}
                userSession={userSession}
              />
            </Suspense>
          </AutoRecoveryBoundary>
        )}
      </>
    );
  };

  const resolvedNextName =
    navSnapshot.nextLabel ||
    (sequentialNextModule
      ? sequentialNextModule.displayName || sequentialNextModule.currentName
      : null);

  return (
    <div className={`m2-auto-fit-shell h-[100dvh] overflow-hidden bg-[#020617] text-slate-100 flex flex-col font-sans ${roleSkin.selectionClass} ${roleSkin.rootClass} relative transition-colors duration-300`}>
      {/* Radiant Glass Accent Ambient Lights (Dynamically color-tinted by Role Skin) */}
      <div className={`fixed top-0 left-1/4 w-96 h-96 ${roleSkin.ambientPrimary} rounded-full blur-3xl pointer-events-none -z-10 transition-all duration-500`} />
      <div className={`fixed bottom-10 right-1/4 w-[30rem] h-[30rem] ${roleSkin.ambientSecondary} rounded-full blur-3xl pointer-events-none -z-10 transition-all duration-500`} />
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[40rem] h-[40rem] bg-slate-950/60 rounded-full blur-[140px] pointer-events-none -z-10" />

      {/* Stationary Top Bar (Pinned across every role) */}
      <TopBar
        onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        onOpenProfile={() => handleNavigateToModule('MOD-12')}
        onOpenTrackingConsent={() => {
          setTrackingPromptTrigger('manual');
          setIsTrackingConsentOpen(true);
        }}
      />

      {!isOnline && (
        <div
          role="status"
          data-testid="offline-mode-banner"
          className="no-print bg-amber-950/90 border-b border-amber-500/40 px-3 py-1.5 text-center text-[11px] font-medium text-amber-200 flex items-center justify-center gap-2 shrink-0"
        >
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{t('offlineNotice')}</span>
        </div>
      )}

      <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden relative">
        {/* Desktop Locked Height Navigation Sidebar */}
        <div className="hidden md:flex shrink-0 h-full">
          <NavigationSidebar
            activeModuleId={activeModuleId}
            onSelectModule={handleNavigateToModule}
            onOpenPasswordModal={() => setIsPasswordModalOpen(true)}
            onOpenProfile={() => handleNavigateToModule('MOD-12')}
            onRefreshApp={handleRefreshAndOptimize}
            isRefreshing={isRefreshing}
          />
        </div>

        {/* Mobile Navigation Drawer */}
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-40 md:hidden flex h-[100dvh] w-full">
            <div className="relative flex flex-col w-[14rem] max-w-[82vw] shrink-0 h-full overflow-hidden shadow-[6px_0_24px_rgba(0,0,0,0.55)]">
              <div className={`p-3 flex items-center justify-between ${roleSkin.headerClass} border-r-2 ${roleSkin.sidebarBorder} shrink-0`}>
                <span className="text-xs font-bold text-white">Modules</span>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="text-white/90 hover:text-white cursor-pointer"
                  aria-label="Close navigation bar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                <NavigationSidebar
                  activeModuleId={activeModuleId}
                  onSelectModule={handleNavigateToModule}
                  onOpenPasswordModal={() => setIsPasswordModalOpen(true)}
                  onOpenProfile={() => handleNavigateToModule('MOD-12')}
                  onRefreshApp={handleRefreshAndOptimize}
                  isRefreshing={isRefreshing}
                />
              </div>
            </div>
            <div
              className="flex-1 h-full bg-black/65 backdrop-blur-sm"
              onClick={() => setIsMobileMenuOpen(false)}
            />
          </div>
        )}

        {/* Main Viewport Column with Stationary Module Header & Independently Scrollable Module Content */}
        <main className="flex-1 min-w-0 h-full overflow-hidden flex flex-col bg-transparent relative">
          {/* Stationary Unified Module Navigation Header (Pinned, non-scrolling) */}
          <div className="shrink-0 w-full max-w-[1600px] mx-auto px-3 pt-2.5 pb-1.5 sm:px-5 sm:pt-4 sm:pb-2 lg:px-8 lg:pt-5 lg:pb-2 min-w-0">
            <ModuleNavigationHeader
              moduleName={activeModuleMeta?.displayName || activeModuleMeta?.currentName || activeModuleId}
              previousModuleName={navSnapshot.previousLabel}
              nextModuleName={resolvedNextName}
              canGoBack={canGoBack}
              canGoNext={canGoForward}
              isHome={activeModuleId === 'MOD-01' && !navSnapshot.hasActiveOverlayOrNested}
              onBack={handleGoBack}
              onHome={() => handleNavigateToModule('MOD-01')}
              onNext={handleGoForward}
              currentStep={navSnapshot.cursor + 1}
              totalSteps={Math.max(navSnapshot.steps.length, orderedAccessibleModules.length)}
              roleSkin={roleSkin}
            />
          </div>

          {/* Independently Scrollable Module Content Area */}
          <div
            ref={scrollContainerRef}
            onScroll={handleModuleContainerScroll}
            data-testid="module-scroll-container"
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scroll-smooth"
          >
            <div
              key={refreshRevision}
              className="w-full max-w-[1600px] mx-auto px-3 pt-2 pb-4 sm:px-5 sm:pt-3 sm:pb-5 lg:px-8 lg:pt-3 lg:pb-6 min-w-0"
            >
              {/* Mobile Role Modules Bar (Scrolls inside page content so only Header, Module Nav Header & Footer stay fixed) */}
              {orderedAccessibleModules.length > 0 && (
                <nav
                  aria-label="Role Modules Bar"
                  className={`md:hidden mb-3 rounded-xl border-2 ${roleSkin.sidebarBorder} bg-slate-950/75 backdrop-blur-md p-2`}
                >
                  <div
                    className={`grid gap-1.5 w-full ${
                      orderedAccessibleModules.length <= 3
                        ? 'grid-cols-3'
                        : orderedAccessibleModules.length === 4
                        ? 'grid-cols-4'
                        : 'grid-cols-3 min-[360px]:grid-cols-4 min-[500px]:grid-cols-5 sm:grid-cols-6'
                    }`}
                  >
                    {orderedAccessibleModules.map((mod) => {
                      const Icon = MODULE_ICONS[mod.id] || (mod.isCustom ? Puzzle : LayoutDashboard);
                      const isActive = activeModuleId === mod.id;
                      const showUnread = mod.id === 'MOD-06' && unreadChatCount > 0;
                      const label = mod.displayName || mod.currentName;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => handleNavigateToModule(mod.id)}
                          title={label}
                          className={`relative flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 rounded-xl border text-[10px] leading-tight font-medium cursor-pointer transition-all min-w-0 ${
                            isActive
                              ? `${roleSkin.activeModuleClass} text-white font-semibold border-2`
                              : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                          <span className="truncate w-full text-center">{label}</span>
                          {showUnread && (
                            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 font-bold text-[9px] flex items-center justify-center shadow-sm">
                              {unreadChatCount > 99 ? '99+' : unreadChatCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </nav>
              )}

              {/* Active Authoritative Module Content wrapped in keep-alive boundaries */}
              <div className="m2-auto-fit-page">
                {renderActiveModule()}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Permanent Responsive Bottom Navigation Bar (Visible across ALL authorized roles) */}
      <BottomNavigationBar
        activeModuleId={activeModuleId}
        accessibleModules={orderedAccessibleModules}
        unreadChatCount={unreadChatCount}
        roleSkin={roleSkin}
        onSelectModule={handleNavigateToModule}
      />

      {/* Unified Install App & Update Center Modal */}
      <InstallAppModal />

      {/* Governed Audit Inspector Modal */}
      <AuditInspectorModal />

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      {/* M2 AI Master Tracking & Father API Permission Modal (Exclusive to Super Admin, Ask Once) */}
      {userSession?.role === 'super_admin' && (
        <MasterTrackingConsentModal
          isOpen={isTrackingConsentOpen}
          onClose={() => setIsTrackingConsentOpen(false)}
          activeModuleLabel={`${activeModuleId} · ${activeModuleMeta?.displayName || activeModuleMeta?.currentName || 'Dashboard'}`}
          triggerContext={trackingPromptTrigger}
        />
      )}

      {/* Safe Unsaved Form & Pending Transaction Guard Dialog */}
      <NavigationConfirmDialog
        confirmation={navSnapshot.pendingConfirmation}
        onDismiss={() => navEngine.dismissPendingConfirmation()}
        onConfirm={() => navEngine.confirmPendingBack()}
      />

      {/* Standalone PWA Double-Back Root Exit Notice */}
      {rootBackToastVisible && (
        <div
          role="status"
          aria-live="polite"
          data-testid="pwa-root-back-toast"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[65] px-4 py-2 rounded-xl bg-slate-900/95 border border-slate-600/80 text-white text-xs font-semibold shadow-2xl pointer-events-none"
        >
          Press Back again to exit M2 Schools
        </div>
      )}
    </div>
  );
}
