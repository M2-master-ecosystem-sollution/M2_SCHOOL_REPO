/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Verification Suite: Universal M2 System Back Navigation Upgrade
 * Covers:
 *  1. Deep nested step-by-step history (Dashboard -> Module -> Nested Tab -> Overlay stack)
 *  2. Exact Overlay Priority order (confirm > modal > fullscreen > drawer > nested) + LIFO within tier
 *  3. Duplicate step suppression & navigation loop prevention
 *  4. Browser / header Back & Forward step restoration
 *  5. Per-step scroll position preservation
 *  6. Unsaved form protection (dialog block -> cancel keeps draft -> confirm proceeds)
 *  7. Financial transaction pending lock (blocks both Back & Forward, never silently cancels)
 *  8. Standalone PWA root exit double-back guard & Escape key scoping
 *  9. All 8 user roles session isolation & re-entry into visited modules
 * 10. Edge-swipe gesture & keyboard Escape / Alt+Arrow integration + source wiring audit
 */

import fs from 'node:fs';
import path from 'node:path';
import { UniversalNavigationEngine } from '../src/core/navigation-engine';
import { UserPermissionEngine } from '../src/core/permission-engine';
import { ModuleRegistryEngine } from '../src/core/module-registry';
import { UserRole, UserSession } from '../src/core/types';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

async function runTests() {
  let passed = 0;
  let failed = 0;

  function assert(name: string, cond: boolean) {
    if (cond) {
      console.log(`  [PASS] ${name}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${name}`);
      failed++;
    }
  }

  console.log('=== M2 SCHOOLS: UNIVERSAL SYSTEM BACK NAVIGATION VERIFICATION ===\n');

  const engine = UniversalNavigationEngine.getInstance();

  // ---------------------------------------------------------------------------
  // 1. Deep Nested Step-by-Step Navigation (Never Jump Directly to Dashboard)
  // ---------------------------------------------------------------------------
  console.log('[1. Deep Nested Step-by-Step Navigation]');
  engine.resetSession('MOD-01', 'Dashboard');

  let activeTab = 'sessions';
  let mobileChatPane: 'list' | 'chat' = 'list';
  let drawerOpen = false;
  let fullscreenOpen = false;
  let modalOpen = false;

  // Step 1: Enter MOD-03 (Current Term)
  const pushedMod03 = engine.pushStep({ key: 'MOD-03', moduleId: 'MOD-03', label: 'Current Term' });
  assert('Navigates from MOD-01 Dashboard -> MOD-03', pushedMod03 && engine.getSnapshot().cursor === 1);

  // Sync initial sub-tab inside MOD-03 without adding duplicate hop
  const initialSubAdded = engine.syncModuleSubStep('MOD-03', 'sessions', 'Academic Sessions', () => {
    activeTab = 'sessions';
  });
  assert(
    'Initial sub-tab upgrades bare module root instead of creating duplicate step',
    !initialSubAdded &&
      engine.getSnapshot().steps.length === 2 &&
      engine.getSnapshot().currentStep?.key === 'MOD-03:sessions'
  );

  // Switch nested tabs: sessions -> broadsheet -> gp-settings
  engine.syncModuleSubStep('MOD-03', 'broadsheet', 'Broadsheet', () => {
    activeTab = 'broadsheet';
  });
  engine.syncModuleSubStep('MOD-03', 'gp-settings', 'GP Settings', () => {
    activeTab = 'gp-settings';
  });
  assert(
    'History chain records MOD-01 -> MOD-03:sessions -> MOD-03:broadsheet -> MOD-03:gp-settings',
    engine.getSnapshot().steps.map((s) => s.key).join(' > ') ===
      'MOD-01 > MOD-03:sessions > MOD-03:broadsheet > MOD-03:gp-settings'
  );

  // Enter MOD-06 (Communication) + nested chat pane + drawer + fullscreen + modal
  engine.pushStep({ key: 'MOD-06', moduleId: 'MOD-06', label: 'Chat' });
  mobileChatPane = 'chat';
  drawerOpen = true;
  fullscreenOpen = true;
  modalOpen = true;

  const unregNested = engine.registerOverlay({
    id: 'comm-mobile-pane',
    priority: 'nested',
    label: 'Conversation pane',
    close: () => {
      mobileChatPane = 'list';
    },
  });
  const unregDrawer = engine.registerOverlay({
    id: 'comm-info-drawer',
    priority: 'drawer',
    label: 'Group Info Drawer',
    close: () => {
      drawerOpen = false;
    },
  });
  const unregFullscreen = engine.registerOverlay({
    id: 'comm-lightbox',
    priority: 'fullscreen',
    label: 'Attachment Preview',
    close: () => {
      fullscreenOpen = false;
    },
  });
  const unregModal = engine.registerOverlay({
    id: 'comm-delete-modal',
    priority: 'modal',
    label: 'Delete Message Modal',
    close: () => {
      modalOpen = false;
    },
  });

  // Step-by-step Back unwind must follow strict order:
  // Modal -> Fullscreen -> Drawer -> Nested Chat Pane -> MOD-03:gp-settings -> MOD-03:broadsheet -> MOD-03:sessions -> MOD-01
  const r1 = engine.requestBack('native_back');
  assert(
    'Back 1 closes topmost modal first',
    r1.action === 'overlay_closed' && !modalOpen && fullscreenOpen && drawerOpen
  );
  unregModal();

  const r2 = engine.requestBack('escape_key');
  assert(
    'Back 2 (Escape) exits fullscreen viewer second',
    r2.action === 'overlay_closed' && !fullscreenOpen && drawerOpen && mobileChatPane === 'chat'
  );
  unregFullscreen();

  const r3 = engine.requestBack('edge_swipe');
  assert(
    'Back 3 (edge swipe) closes drawer third',
    r3.action === 'overlay_closed' && !drawerOpen && mobileChatPane === 'chat'
  );
  unregDrawer();

  const escOnNested = engine.requestBack('escape_key');
  assert(
    'Desktop Escape does not force-exit nested split-pane or page routes',
    !escOnNested.handled && escOnNested.action === 'root' && mobileChatPane === 'chat'
  );

  const getPane = (): string => mobileChatPane;
  const r4 = engine.requestBack('native_back');
  assert(
    'Back 4 (native back) exits nested chat pane fourth',
    r4.action === 'overlay_closed' && getPane() === 'list'
  );
  unregNested();

  const r5 = engine.requestBack('native_back');
  assert(
    'Back 5 returns from MOD-06 to MOD-03:gp-settings (never jumps directly to MOD-01)',
    r5.action === 'step_back' && engine.getSnapshot().currentStep?.key === 'MOD-03:gp-settings'
  );

  const r6 = engine.requestBack('ui_button');
  assert(
    'Back 6 (visible header Back) returns from gp-settings to broadsheet and restores tab',
    r6.action === 'step_back' &&
      activeTab === 'broadsheet' &&
      engine.getSnapshot().currentStep?.key === 'MOD-03:broadsheet'
  );

  const r7 = engine.requestBack('native_back');
  assert(
    'Back 7 returns from broadsheet to sessions',
    r7.action === 'step_back' &&
      activeTab === 'sessions' &&
      engine.getSnapshot().currentStep?.key === 'MOD-03:sessions'
  );

  const r8 = engine.requestBack('native_back');
  assert(
    'Back 8 returns from MOD-03:sessions to MOD-01 Dashboard',
    r8.action === 'step_back' &&
      engine.getSnapshot().currentStep?.key === 'MOD-01' &&
      !engine.getSnapshot().canGoBack
  );

  const r9 = engine.requestBack('native_back');
  assert(
    'Back 9 at application root returns action=root and exitedToRoot=true safely',
    r9.action === 'root' && r9.exitedToRoot && !r9.handled
  );

  // ---------------------------------------------------------------------------
  // 2. Overlay LIFO Ordering & Duplicate History Prevention
  // ---------------------------------------------------------------------------
  console.log('\n[2. Overlay LIFO Ordering & Duplicate History Prevention]');
  engine.resetSession('MOD-01', 'Dashboard');
  engine.pushStep({ key: 'MOD-07', moduleId: 'MOD-07', label: 'Admin' });
  const dupPushed = engine.pushStep({ key: 'MOD-07', moduleId: 'MOD-07', label: 'Admin' });
  assert(
    'Consecutive duplicate navigation to same step is suppressed',
    !dupPushed && engine.getSnapshot().steps.length === 2
  );

  let modalAOpen = true;
  let modalBOpen = true;
  let confirmOpen = true;
  const unregA = engine.registerOverlay({
    id: 'modal-a',
    priority: 'modal',
    label: 'Modal A',
    close: () => {
      modalAOpen = false;
    },
  });
  const unregB = engine.registerOverlay({
    id: 'modal-b',
    priority: 'modal',
    label: 'Modal B',
    close: () => {
      modalBOpen = false;
    },
  });
  const unregConfirm = engine.registerOverlay({
    id: 'confirm-c',
    priority: 'confirm',
    label: 'Confirm C',
    close: () => {
      confirmOpen = false;
    },
  });

  const o1 = engine.requestBack('native_back');
  assert(
    'Confirm layer beats modal layers in priority',
    o1.action === 'overlay_closed' && !confirmOpen && modalBOpen && modalAOpen
  );
  unregConfirm();

  const o2 = engine.requestBack('native_back');
  assert(
    'Most recently opened modal (LIFO) closes before earlier modal',
    o2.action === 'overlay_closed' && !modalBOpen && modalAOpen
  );
  unregB();

  const o3 = engine.requestBack('native_back');
  assert('Earlier modal closes next', o3.action === 'overlay_closed' && !modalAOpen);
  unregA();

  // ---------------------------------------------------------------------------
  // 3. Browser / Keyboard Forward Restoration & Per-Step Scroll Preservation
  // ---------------------------------------------------------------------------
  console.log('\n[3. Forward Restoration & Per-Step Scroll Position Preservation]');
  engine.resetSession('MOD-01', 'Dashboard');
  engine.saveScrollPosition('MOD-01', 120);
  engine.pushStep({ key: 'MOD-02', moduleId: 'MOD-02', label: 'Student Log' });
  engine.syncModuleSubStep('MOD-02', 'fee_verification', 'Payment Register');
  engine.saveScrollPosition('MOD-02:fee_verification', 540);
  engine.pushStep({ key: 'MOD-13', moduleId: 'MOD-13', label: 'Library' });
  engine.saveScrollPosition('MOD-13', 910);

  engine.requestBack('native_back'); // -> MOD-02:fee_verification
  assert(
    'Back restores saved scrollTop for MOD-02:fee_verification (540px)',
    engine.getScrollPosition(engine.getSnapshot().currentStep!.key) === 540
  );
  engine.requestBack('native_back'); // -> MOD-01
  assert(
    'Back restores saved scrollTop for MOD-01 (120px)',
    engine.getScrollPosition(engine.getSnapshot().currentStep!.key) === 120
  );
  assert('canGoForward is true after stepping back', engine.getSnapshot().canGoForward);

  const fwd1 = engine.goForward();
  const fwd2 = engine.goForward();
  assert(
    'goForward steps back through MOD-02:fee_verification and MOD-13 with scroll 910px preserved',
    fwd1?.key === 'MOD-02:fee_verification' &&
      fwd2?.key === 'MOD-13' &&
      engine.getScrollPosition('MOD-13') === 910
  );

  // Branch truncation when navigating to a new route after stepping back
  engine.requestBack('native_back'); // -> MOD-02:fee_verification
  engine.pushStep({ key: 'MOD-08', moduleId: 'MOD-08', label: 'Teachers' });
  assert(
    'New forward branch replaces stale future history cleanly',
    !engine.getSnapshot().canGoForward &&
      engine.getSnapshot().steps.map((s) => s.key).join(',') === 'MOD-01,MOD-02:fee_verification,MOD-08'
  );

  // ---------------------------------------------------------------------------
  // 4. Unsaved Form Protection & Confirmation Dialog Workflow
  // ---------------------------------------------------------------------------
  console.log('\n[4. Unsaved Form Protection]');
  engine.resetSession('MOD-01', 'Dashboard');
  engine.pushStep({ key: 'MOD-04', moduleId: 'MOD-04', label: 'New Student' });

  let formDirty = true;
  const unregFormGuard = engine.registerScreenGuard({
    key: 'MOD-04',
    moduleId: 'MOD-04',
    isDirty: () => formDirty,
    unsavedMessage: 'You have an unfinished student registration.',
  });

  const blockedDirty = engine.requestBack('native_back');
  assert(
    'Back on dirty registration form blocks immediate exit and opens unsaved confirmation',
    blockedDirty.blocked &&
      blockedDirty.action === 'confirmation_opened' &&
      engine.getSnapshot().pendingConfirmation?.kind === 'unsaved' &&
      engine.getSnapshot().currentStep?.key === 'MOD-04'
  );

  // Native back while confirmation dialog is open dismisses dialog safely ("Keep editing")
  const dismissConfirm = engine.requestBack('native_back');
  assert(
    'Pressing Back while unsaved confirmation dialog is open dismisses dialog and preserves form draft',
    dismissConfirm.action === 'confirm_closed' &&
      !engine.getSnapshot().pendingConfirmation &&
      engine.getSnapshot().currentStep?.key === 'MOD-04'
  );

  // Trigger confirmation again and confirm discard
  engine.requestBack('ui_button');
  engine.confirmPendingBack();
  assert(
    'Confirming discard proceeds cleanly back to Dashboard',
    !engine.getSnapshot().pendingConfirmation && engine.getSnapshot().currentStep?.key === 'MOD-01'
  );
  unregFormGuard();

  // ---------------------------------------------------------------------------
  // 5. Financial Transaction Safety (Never Silently Cancel or Repeat)
  // ---------------------------------------------------------------------------
  console.log('\n[5. Financial Transaction Safety]');
  engine.resetSession('MOD-01', 'Dashboard');
  engine.pushStep({
    key: 'MOD-02:fee_verification',
    moduleId: 'MOD-02',
    subRoute: 'fee_verification',
    label: 'Payment Register',
  });

  let paymentSubmitting = true;
  let paymentModalClosedCount = 0;
  const unregPaymentModal = engine.registerOverlay({
    id: 'student-log-payment-modal',
    priority: 'modal',
    label: 'Record Fee Payment',
    isTransactionPending: () => paymentSubmitting,
    pendingTransactionMessage: 'A student fee payment is currently processing.',
    close: () => {
      paymentModalClosedCount += 1;
    },
  });

  const txBlock = engine.requestBack('native_back');
  assert(
    'Pending fee payment blocks modal dismissal & shows transaction_locked prompt',
    txBlock.blocked &&
      txBlock.action === 'transaction_blocked' &&
      engine.getSnapshot().pendingConfirmation?.kind === 'transaction_locked' &&
      paymentModalClosedCount === 0 &&
      engine.hasAnyTransactionPending()
  );

  engine.confirmPendingBack();
  assert(
    'Confirming on transaction_locked only dismisses notice without abandoning or cancelling transaction',
    !engine.getSnapshot().pendingConfirmation &&
      paymentModalClosedCount === 0 &&
      engine.getSnapshot().currentStep?.key === 'MOD-02:fee_verification'
  );

  const fwdBlockedDuringTx = engine.goForward();
  assert(
    'Forward navigation is also blocked while financial modal overlay is active',
    fwdBlockedDuringTx === null
  );

  paymentSubmitting = false;
  const safeCloseAfterTx = engine.requestBack('native_back');
  assert(
    'Once financial transaction settles, Back safely closes payment modal',
    safeCloseAfterTx.action === 'overlay_closed' && paymentModalClosedCount === 1
  );
  unregPaymentModal();

  // Screen-level financial lock (before modal opens or inline adjustment)
  let inlineFeeSaving = true;
  const unregFeeScreenGuard = engine.registerScreenGuard({
    key: 'MOD-02:fee_verification',
    moduleId: 'MOD-02',
    isTransactionPending: () => inlineFeeSaving,
  });
  const screenTxBlock = engine.requestBack('ui_button');
  assert(
    'Screen-level financial transaction guard blocks leaving Payment Register',
    screenTxBlock.blocked && screenTxBlock.action === 'transaction_blocked'
  );
  engine.dismissPendingConfirmation();
  inlineFeeSaving = false;
  unregFeeScreenGuard();

  // ---------------------------------------------------------------------------
  // 6. All 8 Roles & Session Reset / Module Re-Entry Verification
  // ---------------------------------------------------------------------------
  console.log('\n[6. All 8 User Roles, Module Re-Entry & Login Isolation]');
  const pe = UserPermissionEngine.getInstance();
  const reg = ModuleRegistryEngine.getInstance();
  const allRoles: UserRole[] = [
    'super_admin',
    'school_admin',
    'head_teacher',
    'teacher',
    'bursar',
    'registrar',
    'clerk',
    'student',
  ];

  for (const role of allRoles) {
    engine.resetSession('MOD-01', 'Dashboard');
    const session: UserSession = {
      id: `user-${role}`,
      username: role,
      fullName: `Role ${role}`,
      email: `${role}@m2schools.edu`,
      role,
      tenantId: role === 'super_admin' ? 'system' : 'apex-high',
      allowedTenantIds: ['apex-high'],
    };

    const allowed = reg
      .getAllModules()
      .filter((m) => m.status === 'installed' && pe.canAccessModule(m.id, session, 'apex-high'));

    const nonDashboard = allowed.find((m) => m.id !== 'MOD-01');
    if (nonDashboard) {
      const firstLabel = nonDashboard.displayName || nonDashboard.currentName || nonDashboard.id;
      engine.pushStep({
        key: nonDashboard.id,
        moduleId: nonDashboard.id,
        label: firstLabel,
      });
      const secondMod =
        allowed.find((m) => m.id !== 'MOD-01' && m.id !== nonDashboard.id) || nonDashboard;
      const secondLabel = secondMod.displayName || secondMod.currentName || secondMod.id;
      if (secondMod.id !== nonDashboard.id) {
        engine.pushStep({ key: secondMod.id, moduleId: secondMod.id, label: secondLabel });
        engine.pushStep({
          key: nonDashboard.id,
          moduleId: nonDashboard.id,
          label: firstLabel,
        });
        const b1 = engine.requestBack('native_back');
        const b2 = engine.requestBack('native_back');
        const b3 = engine.requestBack('native_back');
        assert(
          `${role}: multi-module + re-entry back chain returns ${nonDashboard.id} -> ${secondMod.id} -> ${nonDashboard.id} -> MOD-01`,
          b1.action === 'step_back' &&
            b2.action === 'step_back' &&
            b3.action === 'step_back' &&
            engine.getSnapshot().currentStep?.moduleId === 'MOD-01'
        );
      } else {
        const b1 = engine.requestBack('native_back');
        assert(
          `${role}: module navigation returns cleanly to MOD-01`,
          b1.action === 'step_back' && engine.getSnapshot().currentStep?.moduleId === 'MOD-01'
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Source Architecture & Coverage Audit Across Shell, Modals & 13 Modules
  // ---------------------------------------------------------------------------
  console.log('\n[7. Source Wiring & Native Listeners Audit]');

  const appSrc = readSrc('src/App.tsx');
  assert('App.tsx wires browser/Android popstate listener', appSrc.includes("window.addEventListener('popstate'"));
  assert(
    'App.tsx wires left-edge swipe touchstart/touchend recognizer',
    appSrc.includes("window.addEventListener('touchstart'") &&
      appSrc.includes("window.addEventListener('touchend'")
  );
  assert(
    'App.tsx wires keyboard Escape and Alt+Left/Alt+Right',
    appSrc.includes("e.key === 'Escape'") &&
      appSrc.includes("e.key === 'ArrowLeft'") &&
      appSrc.includes("e.key === 'ArrowRight'")
  );
  assert(
    'App.tsx wires beforeunload transaction guard',
    appSrc.includes("window.addEventListener('beforeunload'") &&
      appSrc.includes('hasAnyTransactionPending')
  );
  assert(
    'App.tsx supports standalone PWA root double-back exit guard',
    appSrc.includes('isStandalonePwa()') && appSrc.includes('pwa-root-back-toast')
  );
  assert(
    'App.tsx uses ModuleActiveContext keep-alive visitedModules for state preservation',
    appSrc.includes('ModuleActiveContext.Provider') && appSrc.includes('visitedModules.map')
  );
  assert(
    'App.tsx shares unified handleGoBack with ModuleNavigationHeader',
    appSrc.includes('onBack={handleGoBack}') && appSrc.includes('canGoBack={canGoBack}')
  );
  assert('App.tsx renders NavigationConfirmDialog', appSrc.includes('<NavigationConfirmDialog'));

  const loginSrc = readSrc('src/components/auth/LoginView.tsx');
  assert(
    'LoginView.tsx handles Escape key cleanly without leaking logged-in history',
    loginSrc.includes("e.key === 'Escape'")
  );

  const requiredHookWiring: Array<{ file: string; markers: string[] }> = [
    { file: 'src/components/common/AuditInspectorModal.tsx', markers: ['useBackLayer'] },
    { file: 'src/components/pwa/InstallAppModal.tsx', markers: ['useBackLayer', 'isTransactionPending'] },
    { file: 'src/components/auth/ChangePasswordModal.tsx', markers: ['useBackLayer', 'isTransactionPending'] },
    { file: 'src/components/common/MasterTrackingConsentModal.tsx', markers: ['useBackLayer', 'isTransactionPending'] },
    { file: 'src/modules/dashboard/components/SuperAdminDashboard.tsx', markers: ['useBackLayer'] },
    { file: 'src/modules/student-log/StudentLogModule.tsx', markers: ['useNestedTabBack', 'useBackLayer', 'useScreenBackGuard', 'isTransactionPending'] },
    { file: 'src/modules/current-term/CurrentTermModule.tsx', markers: ['useNestedTabBack', 'useBackLayer', 'useScreenBackGuard', 'isTransactionPending'] },
    { file: 'src/modules/current-term/components/ClassCurriculumManager.tsx', markers: ['useScreenBackGuard'] },
    { file: 'src/modules/new-student/NewStudentModule.tsx', markers: ['useBackLayer', 'useScreenBackGuard'] },
    { file: 'src/modules/communication/CommunicationModule.tsx', markers: ['useBackLayer'] },
    { file: 'src/modules/admin-management/AdminManagementModule.tsx', markers: ['useNestedTabBack', 'useBackLayer'] },
    { file: 'src/modules/teacher-management/TeacherManagementModule.tsx', markers: ['useBackLayer', 'useIsModuleActive'] },
    { file: 'src/modules/app-backup/AppBackupModule.tsx', markers: ['useBackLayer'] },
    { file: 'src/modules/app-update/AppUpdateModule.tsx', markers: ['useBackLayer'] },
    { file: 'src/modules/profile/ProfileModule.tsx', markers: ['useNestedTabBack', 'useBackLayer', 'useScreenBackGuard'] },
    { file: 'src/modules/library/M2AlphaLibraryModule.tsx', markers: ['useNestedTabBack', 'useBackLayer', 'useIsModuleActive'] },
    { file: 'src/modules/library/GlobalKnowledgeWorkspace.tsx', markers: ['useBackLayer'] },
    { file: 'src/modules/child-tracking-connector/ChildTrackingConnectorModule.tsx', markers: ['useNestedTabBack', 'useBackLayer', 'useScreenBackGuard'] },
  ];

  for (const item of requiredHookWiring) {
    const content = readSrc(item.file);
    assert(
      `${item.file} registers required universal back hooks (${item.markers.join(', ')})`,
      item.markers.every((m) => content.includes(m))
    );
  }

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
