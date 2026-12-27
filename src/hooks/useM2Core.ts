/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * M2 Schools Core React Hook
 * Unified reactive state interface for all 12 Core Foundation Engines
 */

import { useEffect, useState, useTransition, useCallback, useMemo } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { CoreApplicationEngine } from '../core/application-engine';
import { StudentInformationEngine } from '../core/student-engine';
import { StudentFeeEngine } from '../core/fee-engine';
import { AcademicEngine } from '../core/academic-engine';
import { AppBackupEngine } from '../core/app-backup-engine';
import { AppUpdateEngine } from '../core/app-update-engine';
import { ModuleLifecycleEngine } from '../core/module-lifecycle-engine';
import { AuthoritativeChatEngine } from '../core/chat-engine';
import { UserProfileEngine } from '../core/profile-engine';
import { M2AlphaLibraryEngine } from '../core/library-engine';
import {
  ModuleId,
  ModuleMetadata,
  SchoolTenant,
  StudentRecord,
  SystemNotification,
  TeacherRecord,
  UserRole,
  UserSession,
} from '../core/types';

export function useM2Core() {
  const core = CoreApplicationEngine.getInstance();
  const [, startTransition] = useTransition();

  const [activeTenant, setActiveTenantState] = useState<SchoolTenant>(() =>
    core.tenantEngine.getActiveTenant()
  );
  const [tenants, setTenants] = useState<SchoolTenant[]>(() =>
    core.tenantEngine.getAllTenants(core.authEngine.getCurrentSession())
  );
  const [userSession, setUserSession] = useState<UserSession | null>(() =>
    core.authEngine.getCurrentSession()
  );
  const [modules, setModules] = useState<ModuleMetadata[]>(() =>
    core.moduleRegistry.getAllModules()
  );
  const [notifications, setNotifications] = useState<SystemNotification[]>(() =>
    core.visibilityEngine.getActionableNotifications(core.tenantEngine.getActiveTenantId())
  );
  const [isCleanerActive, setIsCleanerActive] = useState<boolean>(() =>
    core.visibilityEngine.isCleanerActive()
  );
  const [isInspectorMode, setIsInspectorMode] = useState<boolean>(() =>
    core.visibilityEngine.isInspectorMode()
  );

  // Global static subscriptions (registered once on mount)
  useEffect(() => {
    const unsubTenant = core.tenantEngine.subscribe((newTenant) => {
      startTransition(() => {
        setActiveTenantState(newTenant);
        setTenants(core.tenantEngine.getAllTenants(core.authEngine.getCurrentSession()));
        setNotifications(core.visibilityEngine.getActionableNotifications(newTenant.id));
      });
    });

    const unsubAuth = core.authEngine.subscribe((newSession) => {
      startTransition(() => {
        setUserSession(newSession);
        setTenants(core.tenantEngine.getAllTenants(newSession));
      });
    });

    const unsubModules = core.moduleRegistry.subscribe(() => {
      startTransition(() => {
        setModules([...core.moduleRegistry.getAllModules()]);
      });
    });

    return () => {
      unsubTenant();
      unsubAuth();
      unsubModules();
    };
  }, [core]);

  // Auto-scope school tenant & sync server schools + custom modules when userSession changes
  useEffect(() => {
    if (!userSession) return;
    let cancelled = false;

    const syncSessionContext = async () => {
      // 1. Sync custom modules registered by Super Admin so all roles & schools have identical availability
      try {
        const modRes = await fetch('/api/modules/custom', { credentials: 'include' });
        if (!cancelled && modRes.ok) {
          const modData = await modRes.json();
          if (Array.isArray(modData.modules)) {
            core.moduleRegistry.syncCustomModules(modData.modules);
          }
        }
      } catch {
        // Offline / local fallback already hydrated from localStorage
      }

      // 2. Sync authorized schools from server and bind non-Super-Admin directly into their school
      try {
        const schoolRes = await fetch('/api/schools', { credentials: 'include' });
        if (!cancelled && schoolRes.ok) {
          const schoolData = await schoolRes.json();
          if (Array.isArray(schoolData.schools) && schoolData.schools.length > 0) {
            if (userSession.role === 'super_admin') {
              core.tenantEngine.replaceTenantsFromAuthoritativeServer(schoolData.schools);
            } else {
              core.tenantEngine.syncTenantsFromServer(schoolData.schools);
            }
          }
        }
      } catch {
        // Offline fallback
      }

      if (!cancelled && userSession.role !== 'super_admin' && userSession.tenantId) {
        core.tenantEngine.setActiveTenant(userSession.tenantId);
        setTenants(core.tenantEngine.getAllTenants(userSession));
      }
    };

    syncSessionContext();
    return () => {
      cancelled = true;
    };
  }, [core, userSession]);

  // Tenant-scoped notification subscription
  useEffect(() => {
    const unsubNotifs = core.visibilityEngine.subscribe(
      activeTenant.id,
      (newNotifs) => {
        startTransition(() => {
          setNotifications(newNotifs);
        });
      }
    );

    return () => {
      unsubNotifs();
    };
  }, [core, activeTenant.id]);

  // Actions with stable callbacks
  const switchTenant = useCallback((tenantId: string): boolean => {
    if (userSession && userSession.role !== 'super_admin') {
      if (!userSession.allowedTenantIds.includes(tenantId)) {
        core.auditEngine.recordLog({
          tenantId: userSession.tenantId,
          actorId: userSession.id,
          actorName: userSession.fullName,
          actorRole: userSession.role,
          action: 'security:cross_tenant_violation_blocked',
          targetType: 'tenant',
          targetId: tenantId,
          details: `Tenant Switch Rejected: User ${userSession.username} (${userSession.role}) is bound to [${userSession.allowedTenantIds.join(', ')}]. Cross-tenant access denied.`,
          severity: 'security',
        });
        return false;
      }
    }
    const success = core.authEngine.switchTenantSession(tenantId);
    if (success) {
      core.tenantEngine.setActiveTenant(tenantId);
      setTenants(core.tenantEngine.getAllTenants());
      return true;
    }
    return false;
  }, [core, userSession]);

  const logout = useCallback(() => {
    core.authEngine.logout();
    void signOut(auth).catch(() => {});
  }, [core]);

  const setRole = useCallback((role: UserRole) => {
    core.authEngine.setRole(role);
  }, [core]);

  const toggleCleaner = useCallback(() => {
    setIsCleanerActive((prev) => {
      const next = !prev;
      core.visibilityEngine.setCleanerEnabled(next);
      return next;
    });
  }, [core]);

  const toggleInspector = useCallback(() => {
    const next = core.visibilityEngine.toggleInspectorMode();
    setIsInspectorMode(next);
  }, [core]);

  const dismissNotification = useCallback((id: string) => {
    core.visibilityEngine.dismissNotification(activeTenant.id, id);
    setNotifications(core.visibilityEngine.getActionableNotifications(activeTenant.id));
  }, [core, activeTenant.id]);

  const activeInstalledModules = useMemo(
    () => modules.filter((m) => m.status === 'installed'),
    [modules]
  );

  return {
    core,
    activeTenant,
    tenants,
    userSession,
    modules,
    activeInstalledModules,
    notifications,
    isCleanerActive,
    isInspectorMode,
    getHealthReport: useCallback(() => core.getHealthReport(), [core]),
    healthReport: core.getHealthReport(),
    // Core actions
    switchTenant,
    logout,
    setRole,
    toggleCleaner,
    toggleInspector,
    dismissNotification,
    // Engines direct access
    tenantEngine: core.tenantEngine,
    studentEngine: StudentInformationEngine.getInstance(),
    feeEngine: StudentFeeEngine.getInstance(),
    academicEngine: AcademicEngine.getInstance(),
    dataEngine: core.dataEngine,
    moduleRegistry: core.moduleRegistry,
    permissionEngine: core.permissionEngine,
    auditEngine: core.auditEngine,
    backupEngine: core.backupEngine,
    visibilityEngine: core.visibilityEngine,
    referenceEngine: core.referenceEngine,
    dal: core.dal,
    appBackupEngine: AppBackupEngine.getInstance(),
    appUpdateEngine: AppUpdateEngine.getInstance(),
    moduleLifecycleEngine: ModuleLifecycleEngine.getInstance(),
    chatEngine: AuthoritativeChatEngine.getInstance(),
    profileEngine: UserProfileEngine.getInstance(),
    libraryEngine: M2AlphaLibraryEngine.getInstance(),
    connectivityDriver: core.connectivityDriver,
  };
}

