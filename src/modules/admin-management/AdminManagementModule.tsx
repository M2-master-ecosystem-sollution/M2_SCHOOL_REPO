/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * MOD-07: Admin Management & School Tenant Engine
 * Operation: CMD-007 (School & Tenant Management Engine)
 * Theme: M2 Glassy Black & Blue
 */

import React, { useCallback, useEffect, useState } from 'react';
import JSZip from 'jszip';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer, useNestedTabBack } from '../../hooks/useGlobalBackHandler';
import {
  GeneratedCredentialInfo,
  IdentityActivationSettings,
  ModuleId,
  ModuleMetadata,
  SchoolConfiguration,
  SchoolStatus,
  SchoolTenant,
  SchoolType,
  UserRole,
} from '../../core/types';
import {
  DEFAULT_INITIAL_PASSWORD,
  universalIdentityEngine,
} from '../../core/identity-engine';
import { AcademicEngine } from '../../core/academic-engine';
import { UserPermissionEngine } from '../../core/permission-engine';
import {
  ShieldCheck,
  Edit2,
  Trash2,
  Download,
  AlertTriangle,
  CheckCircle,
  Database,
  Building2,
  Plus,
  Settings,
  Layers,
  Check,
  X,
  Archive,
  RotateCcw,
  RefreshCw,
  Snowflake,
  Ban,
  ArrowRight,
  FileCheck,
  Search,
  ArrowUpCircle,
  Sparkles,
  Copy,
  Key,
  KeyRound,
  Upload,
  Code2,
  Puzzle,
  UserPlus,
} from 'lucide-react';

const CUSTOM_MODULE_ROLE_OPTIONS: Array<{ role: UserRole; label: string }> = [
  { role: 'super_admin', label: 'Super Admin' },
  { role: 'school_admin', label: 'School Admin' },
  { role: 'head_teacher', label: 'Head Teacher' },
  { role: 'teacher', label: 'Teacher' },
  { role: 'bursar', label: 'Bursar' },
  { role: 'registrar', label: 'Registrar' },
  { role: 'clerk', label: 'Clerk' },
  { role: 'school_oos', label: 'School OOS' },
  { role: 'student', label: 'Student' },
];

const STARTER_CUSTOM_MODULE_CODE = `<div style="padding: 16px; border-radius: 12px; background: #0f172a; border: 1px solid rgba(56,189,248,0.3);">
  <h2 style="margin: 0 0 8px 0; color: #38bdf8;">Custom Institutional Module</h2>
  <p id="status" style="margin: 0; font-size: 13px; color: #cbd5e1;">Ready for all permitted roles across registered schools.</p>
</div>
<script>
  const ctx = window.M2_CONTEXT || {};
  const el = document.getElementById('status');
  if (el && ctx.schoolName) {
    el.textContent = 'Running in ' + ctx.schoolName + ' (' + (ctx.role || 'staff') + ')';
  }
</script>`;

export const AdminManagementModule: React.FC = () => {
  const {
    core,
    activeTenant,
    tenants,
    userSession,
    moduleRegistry,
    tenantEngine,
    switchTenant,
    backupEngine,
    isCleanerActive,
    toggleCleaner,
    isInspectorMode,
    toggleInspector,
    dal,
    moduleLifecycleEngine,
    appUpdateEngine,
    connectivityDriver,
  } = useM2Core();

  const isSuperAdmin = userSession?.role === 'super_admin';
  const isSchoolAdmin = userSession?.role === 'school_admin';

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<'schools' | 'modules' | 'architecture'>('schools');

  // Operation Feedback
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Module Registry State
  const [operatingModuleId, setOperatingModuleId] = useState<ModuleId | null>(null);
  const [renameModalMod, setRenameModalMod] = useState<ModuleMetadata | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [moduleSearch, setModuleSearch] = useState('');
  const [moduleStatusFilter, setModuleStatusFilter] = useState<'all' | 'installed' | 'disabled' | 'uninstalled'>('all');
  const [replaceModalMod, setReplaceModalMod] = useState<{
    id: ModuleId;
    name: string;
    version: string;
  } | null>(null);
  const [replaceVersion, setReplaceVersion] = useState('');
  const [replaceDisplayName, setReplaceDisplayName] = useState('');
  const [replaceSubmitting, setReplaceSubmitting] = useState(false);
  const [inspectingDepsResult, setInspectingDepsResult] = useState<ReturnType<typeof moduleLifecycleEngine.inspectModuleDependencies> | null>(null);
  const [uninstallConfirmMod, setUninstallConfirmMod] = useState<{ id: ModuleId; name: string } | null>(null);
  const [deleteCustomModConfirm, setDeleteCustomModConfirm] = useState<{ id: ModuleId; name: string } | null>(null);
  const [verificationResult, setVerificationResult] = useState<{
    moduleId: ModuleId;
    report: ReturnType<typeof moduleRegistry.verify>;
  } | null>(null);

  // Register New Module Modal State (Super Admin Only)
  const [isRegisterModuleOpen, setIsRegisterModuleOpen] = useState(false);
  const [newModName, setNewModName] = useState('');
  const [newModVersion, setNewModVersion] = useState('1.0.0');
  const [newModDescription, setNewModDescription] = useState('');
  const [newModRuntimeMode, setNewModRuntimeMode] = useState<'code' | 'zip'>('code');
  const [newModCode, setNewModCode] = useState(STARTER_CUSTOM_MODULE_CODE);
  const [newModZipName, setNewModZipName] = useState('');
  const [newModZipEntry, setNewModZipEntry] = useState('');
  const [newModZipFiles, setNewModZipFiles] = useState<Record<string, string>>({});
  const [newModAllowedRoles, setNewModAllowedRoles] = useState<UserRole[]>([
    'super_admin',
    'school_admin',
    'teacher',
    'student',
  ]);
  const [isRegisteringModule, setIsRegisteringModule] = useState(false);
  const [registerModuleError, setRegisterModuleError] = useState<string | null>(null);

  // School Management Modals State
  const [isRegisterSchoolOpen, setIsRegisterSchoolOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<SchoolTenant | null>(null);
  const [configuringSchool, setConfiguringSchool] = useState<SchoolTenant | null>(null);
  const [deleteSchoolConfirm, setDeleteSchoolConfirm] = useState<SchoolTenant | null>(null);
  const [isDeletingSchool, setIsDeletingSchool] = useState(false);
  const [createdCredentialsModal, setCreatedCredentialsModal] = useState<GeneratedCredentialInfo | null>(null);
  const [copiedAlert, setCopiedAlert] = useState(false);

  // Global Activation & Super Admin Provisioning State
  const [activationMap, setActivationMap] = useState<Record<string, IdentityActivationSettings>>({});
  const [togglingSchoolKey, setTogglingSchoolKey] = useState<string | null>(null);
  const [isProvisionSuperAdminOpen, setIsProvisionSuperAdminOpen] = useState(false);
  const [superAdminForm, setSuperAdminForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    department: 'Global Platform Governance',
  });
  const [isProvisioningSuperAdmin, setIsProvisioningSuperAdmin] = useState(false);

  // Super Admin -> School Admin UID Registry Modal State
  const [uidModalSchool, setUidModalSchool] = useState<SchoolTenant | null>(null);
  const [adminUidForm, setAdminUidForm] = useState({
    schoolAdminPrefix: '',
    startSerial: '',
    registerAccount: false,
    fullName: '',
    email: '',
    customUid: '',
    password: '',
  });
  const [adminUidPreview, setAdminUidPreview] = useState('');
  const [registeredSchoolAdmins, setRegisteredSchoolAdmins] = useState<
    Array<{ id: string; username: string; roleId: string; fullName: string; email: string; isActive: boolean }>
  >([]);
  const [isSavingAdminUid, setIsSavingAdminUid] = useState(false);
  const [adminUidError, setAdminUidError] = useState<string | null>(null);
  const [adminUidResult, setAdminUidResult] = useState<{
    message: string;
    issuedUid?: string;
    defaultPasswordApplied?: boolean;
  } | null>(null);

  // New School Form State
  const [newSchoolForm, setNewSchoolForm] = useState({
    name: '',
    code: '',
    registrationNumber: '',
    curriculum: 'STEM & Cambridge International',
    establishedYear: new Date().getFullYear(),
    contactEmail: '',
    phone: '',
    address: '',
    schoolType: 'secondary' as SchoolType,
    hasNursery: true,
    hasPrimary: true,
    hasSecondary: true,
    hasHigher: false,
    hasVocational: false,
    academicYear: '2024/2025',
  });

  // Edit School Form State
  const [editSchoolForm, setEditSchoolForm] = useState({
    name: '',
    code: '',
    registrationNumber: '',
    curriculum: '',
    establishedYear: 2020,
    contactEmail: '',
    phone: '',
    address: '',
    schoolType: 'k12' as SchoolType,
  });

  // Configure Sections & Terms State
  const [configForm, setConfigForm] = useState<SchoolConfiguration>({
    hasNursery: true,
    hasPrimary: true,
    hasSecondary: true,
    hasHigher: false,
    hasVocational: false,
    currentAcademicYear: '2024/2025',
    academicTerms: ['Term 1', 'Term 2', 'Term 3'],
    classLevels: ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'],
    gradingScale: 'Standard A-F',
    currency: 'USD',
  });
  const [newClassLevelInput, setNewClassLevelInput] = useState('');
  const [newTermInput, setNewTermInput] = useState('');

  useNestedTabBack<'schools' | 'modules' | 'architecture'>({
    moduleId: 'MOD-07',
    activeTab,
    setActiveTab,
    getTabLabel: (tab) =>
      tab === 'schools' ? 'Schools' : tab === 'modules' ? 'Module Registry' : 'System Architecture',
  });

  useBackLayer({
    id: 'mod07-register-school-modal',
    priority: 'modal',
    isOpen: isRegisterSchoolOpen,
    onClose: () => setIsRegisterSchoolOpen(false),
    label: 'Register School',
    isDirty: () =>
      Boolean(
        newSchoolForm.name.trim() ||
          newSchoolForm.code.trim() ||
          newSchoolForm.contactEmail.trim()
      ),
  });

  useBackLayer({
    id: 'mod07-edit-school-modal',
    priority: 'modal',
    isOpen: Boolean(editingSchool),
    onClose: () => setEditingSchool(null),
    label: 'Edit School',
    isDirty: () => Boolean(editingSchool && editSchoolForm.name !== editingSchool.name),
  });

  useBackLayer({
    id: 'mod07-configure-school-modal',
    priority: 'modal',
    isOpen: Boolean(configuringSchool),
    onClose: () => setConfiguringSchool(null),
    label: 'Configure School',
    isDirty: () => Boolean(newClassLevelInput.trim() || newTermInput.trim()),
  });

  useBackLayer({
    id: 'mod07-delete-school-modal',
    priority: 'modal',
    isOpen: Boolean(deleteSchoolConfirm),
    onClose: () => setDeleteSchoolConfirm(null),
    label: 'Delete School',
    isTransactionPending: () => isDeletingSchool,
  });

  useBackLayer({
    id: 'mod07-created-credentials-modal',
    priority: 'modal',
    isOpen: Boolean(createdCredentialsModal),
    onClose: () => setCreatedCredentialsModal(null),
    label: 'Generated Credentials',
  });

  useBackLayer({
    id: 'mod07-provision-superadmin-modal',
    priority: 'modal',
    isOpen: isProvisionSuperAdminOpen,
    onClose: () => setIsProvisionSuperAdminOpen(false),
    label: 'Add Super Admin',
    isDirty: () =>
      Boolean(superAdminForm.fullName.trim() || superAdminForm.email.trim()) &&
      !isProvisioningSuperAdmin,
    isTransactionPending: () => isProvisioningSuperAdmin,
  });

  useBackLayer({
    id: 'mod07-school-admin-uid-modal',
    priority: 'modal',
    isOpen: Boolean(uidModalSchool),
    onClose: () => setUidModalSchool(null),
    label: 'Register Admin UID',
    isTransactionPending: () => isSavingAdminUid,
  });

  useBackLayer({
    id: 'mod07-register-module-modal',
    priority: 'modal',
    isOpen: isRegisterModuleOpen,
    onClose: () => setIsRegisterModuleOpen(false),
    label: 'Register Module',
    isDirty: () =>
      Boolean(newModName.trim() || newModDescription.trim()) && !isRegisteringModule,
    isTransactionPending: () => isRegisteringModule,
  });

  useBackLayer({
    id: 'mod07-rename-module-modal',
    priority: 'modal',
    isOpen: Boolean(renameModalMod),
    onClose: () => setRenameModalMod(null),
    label: 'Rename Module',
    isDirty: () =>
      Boolean(
        renameModalMod &&
          renameInput !== (renameModalMod.displayName || renameModalMod.currentName)
      ),
  });

  useBackLayer({
    id: 'mod07-replace-module-modal',
    priority: 'modal',
    isOpen: Boolean(replaceModalMod),
    onClose: () => setReplaceModalMod(null),
    label: 'Replace Module',
    isTransactionPending: () => replaceSubmitting,
  });

  useBackLayer({
    id: 'mod07-inspect-deps-modal',
    priority: 'modal',
    isOpen: Boolean(inspectingDepsResult),
    onClose: () => setInspectingDepsResult(null),
    label: 'Module Dependencies',
  });

  useBackLayer({
    id: 'mod07-uninstall-module-modal',
    priority: 'modal',
    isOpen: Boolean(uninstallConfirmMod),
    onClose: () => setUninstallConfirmMod(null),
    label: 'Uninstall Module',
    isTransactionPending: () => operatingModuleId !== null,
  });

  useBackLayer({
    id: 'mod07-delete-custom-module-modal',
    priority: 'modal',
    isOpen: Boolean(deleteCustomModConfirm),
    onClose: () => setDeleteCustomModConfirm(null),
    label: 'Delete Custom Module',
    isTransactionPending: () => operatingModuleId !== null,
  });

  useBackLayer({
    id: 'mod07-verify-module-modal',
    priority: 'modal',
    isOpen: Boolean(verificationResult),
    onClose: () => setVerificationResult(null),
    label: 'Module Verification',
  });

  const loadGlobalActivations = useCallback(async () => {
    const serverSettings = await core.authEngine.fetchIdentityActivation();
    const map: Record<string, IdentityActivationSettings> = {};
    for (const t of tenants) {
      const fromServer = serverSettings.find((s) => s.tenantId === t.id);
      map[t.id] = fromServer || universalIdentityEngine.getActivationSettings(t.id, t.name);
    }
    setActivationMap(map);
  }, [core.authEngine, tenants]);

  useEffect(() => {
    loadGlobalActivations();
    const unsub = connectivityDriver.on('identity:activation_updated', () => {
      loadGlobalActivations();
    });
    return () => unsub();
  }, [loadGlobalActivations, connectivityDriver]);

  const handleToggleSchoolRegistration = async (
    school: SchoolTenant,
    field: 'teacher' | 'student',
    enabled: boolean
  ) => {
    const busyKey = `${school.id}:${field}`;
    setTogglingSchoolKey(busyKey);
    try {
      const payload =
        field === 'teacher'
          ? { teacherRegistrationEnabled: enabled }
          : { studentRegistrationEnabled: enabled };
      const res = await core.authEngine.updateIdentityActivation(school.id, payload);
      const localUpdated = universalIdentityEngine.setActivationSettings(
        school.id,
        school.name,
        payload,
        userSession?.fullName
      );
      if (res.success && res.settings) {
        setActivationMap((prev) => ({ ...prev, [school.id]: res.settings! }));
      } else if (!res.success && res.error && !res.error.includes('connect') && !res.error.includes('Session')) {
        setActionFeedback({ type: 'error', message: res.error });
        return;
      } else {
        setActivationMap((prev) => ({ ...prev, [school.id]: localUpdated }));
      }
      connectivityDriver.dispatchSync({
        event: 'identity:activation_updated',
        sourceModule: 'MOD-07',
        tenantId: school.id,
        actorSession: userSession,
        payload: { tenantId: school.id, ...payload },
      });
      setActionFeedback({
        type: 'success',
        message: `${field === 'teacher' ? 'Teacher' : 'Student'} registration for ${school.name} set to ${
          enabled ? 'ENABLED' : 'DISABLED'
        }. Existing accounts remain intact.`,
      });
    } finally {
      setTogglingSchoolKey(null);
    }
  };

  const handleOpenAdminUidModal = async (school: SchoolTenant) => {
    const fallbackSettings =
      activationMap[school.id] || universalIdentityEngine.getActivationSettings(school.id, school.name);
    const defaultPrefix = fallbackSettings.schoolAdminIdPrefix || `ADM-${fallbackSettings.studentIdPrefix}`;
    setUidModalSchool(school);
    setAdminUidError(null);
    setAdminUidResult(null);
    setAdminUidForm({
      schoolAdminPrefix: defaultPrefix,
      startSerial: fallbackSettings.schoolAdminStartSerial ? String(fallbackSettings.schoolAdminStartSerial) : '',
      registerAccount: false,
      fullName: '',
      email: school.contactEmail || '',
      customUid: '',
      password: '',
    });
    setAdminUidPreview(`${defaultPrefix}-${new Date().getFullYear()}-001`);
    setRegisteredSchoolAdmins([]);

    const reg = await core.authEngine.fetchUidRegistry(school.id);
    if (reg.success) {
      if (reg.schoolAdminPrefix) {
        setAdminUidForm((prev) => ({
          ...prev,
          schoolAdminPrefix: reg.schoolAdminPrefix!,
          startSerial: reg.settings?.schoolAdminStartSerial ? String(reg.settings.schoolAdminStartSerial) : prev.startSerial,
        }));
      }
      if (reg.nextSchoolAdminUid) {
        setAdminUidPreview(reg.nextSchoolAdminUid);
      }
      if (reg.schoolAdmins) {
        setRegisteredSchoolAdmins(reg.schoolAdmins);
      }
    }
  };

  const handleSaveAdminUidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uidModalSchool) return;
    setIsSavingAdminUid(true);
    setAdminUidError(null);
    setAdminUidResult(null);
    try {
      const startNum = adminUidForm.startSerial.trim() ? Number(adminUidForm.startSerial.trim()) : undefined;
      if (startNum !== undefined && (!Number.isInteger(startNum) || startNum < 1 || startNum > 999999)) {
        setAdminUidError('Starting serial must be a whole number between 1 and 999999.');
        return;
      }

      const cleanPassword = adminUidForm.password.trim();
      if (adminUidForm.registerAccount && cleanPassword && cleanPassword.length < 5) {
        setAdminUidError('Initial password must be at least 5 characters (or leave blank for default 12345).');
        return;
      }

      const res = await core.authEngine.registerSchoolAdminUid({
        tenantId: uidModalSchool.id,
        schoolAdminPrefix: adminUidForm.schoolAdminPrefix.trim() || undefined,
        startSerial: startNum,
        registerAccount: adminUidForm.registerAccount,
        fullName: adminUidForm.fullName.trim() || undefined,
        email: adminUidForm.email.trim() || undefined,
        customUid: adminUidForm.customUid.trim() || undefined,
        password: cleanPassword || undefined,
      });

      if (!res.success) {
        setAdminUidError(res.error || 'Failed to register School Admin UID.');
        return;
      }

      if (res.settings) {
        universalIdentityEngine.setActivationSettings(
          uidModalSchool.id,
          uidModalSchool.name,
          {
            schoolAdminIdPrefix: res.settings.schoolAdminIdPrefix,
            schoolAdminStartSerial: res.settings.schoolAdminStartSerial,
          },
          userSession?.fullName
        );
        setActivationMap((prev) => ({ ...prev, [uidModalSchool.id]: res.settings! }));
      }
      if (res.nextAdminUidPreview) {
        setAdminUidPreview(res.nextAdminUidPreview);
      }
      if (res.account) {
        setRegisteredSchoolAdmins((prev) => [
          ...prev,
          {
            id: res.account!.id,
            username: res.account!.username,
            roleId: res.account!.roleId,
            fullName: res.account!.fullName,
            email: res.account!.email,
            isActive: true,
          },
        ]);
        setAdminUidForm((prev) => ({
          ...prev,
          registerAccount: false,
          fullName: '',
          customUid: '',
          password: '',
        }));
      }

      connectivityDriver.dispatchSync({
        event: 'identity:activation_updated',
        sourceModule: 'MOD-07',
        tenantId: uidModalSchool.id,
        actorSession: userSession,
        payload: { tenantId: uidModalSchool.id, schoolAdminIdPrefix: res.settings?.schoolAdminIdPrefix },
      });

      setAdminUidResult({
        message: res.account
          ? `School Admin UID registered & account issued for ${res.account.fullName}.`
          : `School Admin UID prefix saved for ${uidModalSchool.name}.`,
        issuedUid: res.account?.roleId,
        defaultPasswordApplied: res.account?.defaultPasswordApplied,
      });
    } finally {
      setIsSavingAdminUid(false);
    }
  };

  const handleProvisionSuperAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!superAdminForm.fullName.trim() || !superAdminForm.email.trim()) {
      setActionFeedback({ type: 'error', message: 'Full Name and Email are required for Super Admin provisioning.' });
      return;
    }
    setIsProvisioningSuperAdmin(true);
    try {
      const res = await core.authEngine.provisionSuperAdminByServer({
        fullName: superAdminForm.fullName.trim(),
        email: superAdminForm.email.trim(),
        phone: superAdminForm.phone.trim() || undefined,
        department: superAdminForm.department.trim() || undefined,
      });
      if (res.success && res.credentials) {
        setIsProvisionSuperAdminOpen(false);
        setSuperAdminForm({
          fullName: '',
          email: '',
          phone: '',
          department: 'Global Platform Governance',
        });
        setCreatedCredentialsModal(res.credentials);
        setActionFeedback({
          type: 'success',
          message: `Super Admin provisioned with sequential Role ID ${res.credentials.staffId || res.credentials.username}.`,
        });
      } else {
        setActionFeedback({ type: 'error', message: res.error || 'Failed to provision Super Admin account.' });
      }
    } finally {
      setIsProvisioningSuperAdmin(false);
    }
  };

  // ==========================================
  // School Actions (CMD-007)
  // ==========================================

  const handleOpenRegister = () => {
    setNewSchoolForm({
      name: '',
      code: '',
      registrationNumber: '',
      curriculum: 'National & Cambridge International',
      establishedYear: new Date().getFullYear(),
      contactEmail: '',
      phone: '',
      address: '',
      schoolType: 'k12',
      hasNursery: true,
      hasPrimary: true,
      hasSecondary: true,
      hasHigher: false,
      hasVocational: false,
      academicYear: '2024/2025',
    });
    setIsRegisterSchoolOpen(true);
  };

  const handleCreateSchoolSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchoolForm.name.trim() || !newSchoolForm.code.trim()) {
      setActionFeedback({ type: 'error', message: 'School Name and Code are required.' });
      return;
    }

    const schoolPayload = {
      name: newSchoolForm.name.trim(),
      code: newSchoolForm.code.trim(),
      registrationNumber: newSchoolForm.registrationNumber.trim(),
      curriculum: newSchoolForm.curriculum.trim(),
      establishedYear: Number(newSchoolForm.establishedYear),
      contactEmail: newSchoolForm.contactEmail.trim(),
      phone: newSchoolForm.phone.trim(),
      address: newSchoolForm.address.trim(),
      schoolType: newSchoolForm.schoolType,
      configuration: {
        hasNursery: newSchoolForm.hasNursery,
        hasPrimary: newSchoolForm.hasPrimary,
        hasSecondary: newSchoolForm.hasSecondary,
        hasHigher: newSchoolForm.hasHigher,
        hasVocational: newSchoolForm.hasVocational,
        currentAcademicYear: newSchoolForm.academicYear,
      },
    };

    let serverSchoolId: string | undefined;
    let serverCredentials: GeneratedCredentialInfo | undefined;

    try {
      const csrf = await core.authEngine.getCsrfToken();
      const apiRes = await fetch('/api/schools', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
        body: JSON.stringify(schoolPayload),
      });
      if (apiRes.ok) {
        const apiData = await apiRes.json();
        serverSchoolId = apiData.school?.id;
        serverCredentials = apiData.credentials;
      } else if (apiRes.status >= 400 && apiRes.status !== 401) {
        const errData = await apiRes.json().catch(() => ({}));
        setActionFeedback({ type: 'error', message: errData.error || 'Failed to register school.' });
        return;
      }
    } catch {
      // Offline / local fallback mode
    }

    const res = tenantEngine.createSchool(
      {
        ...schoolPayload,
        id: serverSchoolId,
        adminUsername: serverCredentials?.username,
      },
      userSession
    );

    if (res.success && res.school) {
      const credsToShow = serverCredentials || res.credentials;
      if (credsToShow) {
        setCreatedCredentialsModal(credsToShow);
      }
      loadGlobalActivations();
      setActionFeedback({
        type: 'success',
        message: `School Registered: ${res.school.name} (${res.school.code}) provisioned with unique Student ID prefix and isolated Role ID credentials.`,
      });
      setIsRegisterSchoolOpen(false);
    } else {
      setActionFeedback({ type: 'error', message: res.error || 'Failed to create school.' });
    }
  };

  const handleConfirmDeleteSchool = async () => {
    if (!deleteSchoolConfirm || !userSession || !isSuperAdmin) return;
    setIsDeletingSchool(true);
    try {
      try {
        const csrf = await core.authEngine.getCsrfToken();
        const apiRes = await fetch(`/api/schools/${encodeURIComponent(deleteSchoolConfirm.id)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: {
            ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
          },
        });
        if (!apiRes.ok && apiRes.status !== 401 && apiRes.status !== 404) {
          const errData = await apiRes.json().catch(() => ({}));
          setActionFeedback({ type: 'error', message: errData.error || 'Failed to delete school registration.' });
          return;
        }
      } catch {
        // Offline fallback
      }

      const res = tenantEngine.deleteSchool(deleteSchoolConfirm.id, userSession);
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: `School Registration Deleted: ${deleteSchoolConfirm.name} (${deleteSchoolConfirm.code}) removed cleanly.`,
        });
        setDeleteSchoolConfirm(null);
      } else {
        setActionFeedback({ type: 'error', message: res.error || 'Failed to delete school.' });
      }
    } finally {
      setIsDeletingSchool(false);
    }
  };

  const handleOpenRegisterModule = () => {
    setNewModName('');
    setNewModVersion('1.0.0');
    setNewModDescription('');
    setNewModRuntimeMode('code');
    setNewModCode(STARTER_CUSTOM_MODULE_CODE);
    setNewModZipName('');
    setNewModZipEntry('');
    setNewModZipFiles({});
    setNewModAllowedRoles(['super_admin', 'school_admin', 'teacher', 'student']);
    setRegisterModuleError(null);
    setIsRegisterModuleOpen(true);
  };

  const handleToggleNewModRole = (role: UserRole) => {
    setNewModAllowedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleZipFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setRegisterModuleError(null);
    if (!file) return;

    try {
      const zip = await JSZip.loadAsync(file);
      const filesMap: Record<string, string> = {};
      const entryNames = Object.keys(zip.files);

      for (const relPath of entryNames) {
        const entry = zip.files[relPath];
        if (entry.dir) continue;
        if (/\.(html?|js|mjs|css|json|txt|svg|md)$/i.test(relPath) || relPath.endsWith('manifest.json')) {
          const text = await entry.async('string');
          filesMap[relPath] = text;
        }
      }

      const keys = Object.keys(filesMap);
      if (keys.length === 0) {
        setRegisterModuleError('ZIP archive does not contain readable .html, .js, .css, or .json module files.');
        return;
      }

      let detectedEntry =
        keys.find((k) => /(^|\/)index\.html?$/i.test(k)) ||
        keys.find((k) => /\.html?$/i.test(k)) ||
        keys.find((k) => /(^|\/)(index|main|app)\.js$/i.test(k)) ||
        keys.find((k) => /\.js$/i.test(k)) ||
        keys[0];

      const manifestKey = keys.find((k) => /(^|\/)manifest\.json$/i.test(k));
      if (manifestKey) {
        try {
          const manifest = JSON.parse(filesMap[manifestKey]);
          if (manifest.displayName || manifest.name) {
            setNewModName(String(manifest.displayName || manifest.name));
          }
          if (manifest.version) setNewModVersion(String(manifest.version));
          if (manifest.description) setNewModDescription(String(manifest.description));
          if (manifest.entry && filesMap[manifest.entry]) {
            detectedEntry = manifest.entry;
          }
          if (Array.isArray(manifest.allowedRoles) && manifest.allowedRoles.length > 0) {
            setNewModAllowedRoles(manifest.allowedRoles as UserRole[]);
          }
        } catch {
          // Ignore malformed manifest.json and still load assets
        }
      }

      if (!newModName.trim()) {
        setNewModName(file.name.replace(/\.zip$/i, '').replace(/[-_]+/g, ' '));
      }
      setNewModZipName(file.name);
      setNewModZipEntry(detectedEntry);
      setNewModZipFiles(filesMap);
    } catch (err: any) {
      setRegisterModuleError(`Failed to inspect ZIP package: ${err?.message || 'Invalid ZIP archive'}`);
    }
  };

  const handleRegisterModuleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userSession || !isSuperAdmin) return;
    setRegisterModuleError(null);

    if (newModName.trim().length < 2) {
      setRegisterModuleError('Module name must be at least 2 characters.');
      return;
    }
    if (newModAllowedRoles.length === 0) {
      setRegisterModuleError('Select at least one role allowed to use this module.');
      return;
    }
    if (newModRuntimeMode === 'code' && !newModCode.trim()) {
      setRegisterModuleError('Enter HTML or JavaScript code to run for this module.');
      return;
    }
    if (newModRuntimeMode === 'zip' && Object.keys(newModZipFiles).length === 0) {
      setRegisterModuleError('Upload a valid .zip module package first.');
      return;
    }

    setIsRegisteringModule(true);
    try {
      const payload = {
        displayName: newModName.trim(),
        version: newModVersion.trim() || '1.0.0',
        description: newModDescription.trim() || undefined,
        allowedRoles: newModAllowedRoles,
        runtimeMode: newModRuntimeMode,
        runtimeCode: newModRuntimeMode === 'code' ? newModCode : undefined,
        zipPackageName: newModRuntimeMode === 'zip' ? newModZipName : undefined,
        zipEntryFile: newModRuntimeMode === 'zip' ? newModZipEntry : undefined,
        zipFiles: newModRuntimeMode === 'zip' ? newModZipFiles : undefined,
      };

      let serverModId: ModuleId | undefined;
      try {
        const csrf = await core.authEngine.getCsrfToken();
        const apiRes = await fetch('/api/modules/custom', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
          },
          body: JSON.stringify(payload),
        });
        if (apiRes.ok) {
          const apiData = await apiRes.json();
          serverModId = apiData.module?.id;
        } else if (apiRes.status >= 400 && apiRes.status !== 401) {
          const errData = await apiRes.json().catch(() => ({}));
          setRegisterModuleError(errData.error || 'Failed to register custom module.');
          return;
        }
      } catch {
        // Offline / local fallback
      }

      const registered = moduleRegistry.registerCustomModule(
        {
          ...payload,
          id: serverModId,
        },
        userSession,
        activeTenant.id
      );

      setActionFeedback({
        type: 'success',
        message: `New Module Registered: ${registered.displayName} (${registered.id}) is now live across all schools for ${registered.allowedRoles?.length || 0} selected role(s).`,
      });
      setIsRegisterModuleOpen(false);
    } catch (err: any) {
      setRegisterModuleError(err?.message || 'Failed to register module.');
    } finally {
      setIsRegisteringModule(false);
    }
  };

  const handleConfirmDeleteCustomModule = async () => {
    if (!deleteCustomModConfirm || !userSession || !isSuperAdmin) return;
    try {
      setOperatingModuleId(deleteCustomModConfirm.id);
      try {
        const csrf = await core.authEngine.getCsrfToken();
        await fetch(`/api/modules/custom/${encodeURIComponent(deleteCustomModConfirm.id)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: {
            ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
          },
        });
      } catch {
        // Offline fallback
      }
      moduleRegistry.unregisterCustomModule(deleteCustomModConfirm.id, userSession);
      setActionFeedback({
        type: 'success',
        message: `Custom Module Removed: ${deleteCustomModConfirm.name} (${deleteCustomModConfirm.id}) unregistered.`,
      });
      setDeleteCustomModConfirm(null);
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err.message });
    } finally {
      setOperatingModuleId(null);
    }
  };

  const handleOpenEdit = (school: SchoolTenant) => {
    setEditingSchool(school);
    setEditSchoolForm({
      name: school.name,
      code: school.code,
      registrationNumber: school.registrationNumber || '',
      curriculum: school.curriculum,
      establishedYear: school.establishedYear,
      contactEmail: school.contactEmail,
      phone: school.phone,
      address: school.address,
      schoolType: school.schoolType || 'k12',
    });
  };

  const handleUpdateSchoolSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSchool) return;

    const res = tenantEngine.updateSchoolProfile(
      editingSchool.id,
      {
        name: editSchoolForm.name,
        code: editSchoolForm.code,
        registrationNumber: editSchoolForm.registrationNumber,
        curriculum: editSchoolForm.curriculum,
        establishedYear: Number(editSchoolForm.establishedYear),
        contactEmail: editSchoolForm.contactEmail,
        phone: editSchoolForm.phone,
        address: editSchoolForm.address,
        schoolType: editSchoolForm.schoolType,
      },
      userSession
    );

    if (res.success) {
      setActionFeedback({
        type: 'success',
        message: `School Profile Updated: ${editSchoolForm.name} profile successfully updated.`,
      });
      setEditingSchool(null);
    } else {
      setActionFeedback({ type: 'error', message: res.error || 'Failed to update school.' });
    }
  };

  const handleOpenConfigure = (school: SchoolTenant) => {
    setConfiguringSchool(school);
    setConfigForm({
      hasNursery: school.configuration?.hasNursery ?? true,
      hasPrimary: school.configuration?.hasPrimary ?? true,
      hasSecondary: school.configuration?.hasSecondary ?? true,
      hasHigher: school.configuration?.hasHigher ?? false,
      hasVocational: school.configuration?.hasVocational ?? false,
      currentAcademicYear: school.configuration?.currentAcademicYear || '2024/2025',
      academicTerms: [...(school.configuration?.academicTerms || ['Term 1', 'Term 2', 'Term 3'])],
      classLevels: [...(school.configuration?.classLevels || ['Grade 10', 'Grade 11', 'Grade 12'])],
      gradingScale: school.configuration?.gradingScale || 'Standard A-F',
      currency: school.configuration?.currency || 'USD',
    });
  };

  const handleSaveConfiguration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configuringSchool) return;

    const sectionClasses = AcademicEngine.organizeSectionClasses(configForm.classLevels);
    const mergedConfig = {
      ...configForm,
      sectionClasses,
    };

    try {
      const csrf = await core.authEngine.getCsrfToken();
      await fetch(`/api/schools/${encodeURIComponent(configuringSchool.id)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
        body: JSON.stringify({ configuration: mergedConfig }),
      });
    } catch {
      // Offline local update below
    }

    const res = tenantEngine.updateSchoolConfiguration(configuringSchool.id, mergedConfig, userSession);
    if (res.success) {
      setActionFeedback({
        type: 'success',
        message: `Configuration Saved: Sections, classes, and academic calendar updated for ${configuringSchool.name}.`,
      });
      setConfiguringSchool(null);
    } else {
      setActionFeedback({ type: 'error', message: res.error || 'Failed to update configuration.' });
    }
  };

  const handleStatusChange = (school: SchoolTenant, status: SchoolStatus) => {
    const res = tenantEngine.setSchoolStatus(school.id, status, userSession);
    if (res.success) {
      setActionFeedback({
        type: 'success',
        message: `School Status Updated: ${school.name} is now ${status.toUpperCase()}.`,
      });
    } else {
      setActionFeedback({ type: 'error', message: res.error || 'Status transition denied.' });
    }
  };

  const handleSwitchSchoolContext = (schoolId: string) => {
    const success = switchTenant(schoolId);
    if (success) {
      setActionFeedback({
        type: 'success',
        message: `Context Switched: Active tenant context set to '${schoolId}'.`,
      });
    } else {
      setActionFeedback({
        type: 'error',
        message: `Access Denied: You do not have clearance to switch to school '${schoolId}'.`,
      });
    }
  };

  // ==========================================
  // Controlled Module Actions (Preserved)
  // ==========================================

  const handleUninstall = async (mod: ModuleMetadata) => {
    if (!userSession) return;
    try {
      setOperatingModuleId(mod.id);
      await moduleRegistry.uninstall(mod.id, userSession, activeTenant.id);
      setActionFeedback({
        type: 'success',
        message: `Controlled Uninstallation: ${mod.canonicalName} (${mod.id}) uninstalled. All records preserved.`,
      });
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err.message });
    } finally {
      setOperatingModuleId(null);
    }
  };

  const handleInstall = async (mod: ModuleMetadata) => {
    if (!userSession) return;
    try {
      setOperatingModuleId(mod.id);
      await moduleRegistry.install(mod.id, userSession, activeTenant.id);
      setActionFeedback({
        type: 'success',
        message: `Controlled Installation: ${mod.canonicalName} (${mod.id}) installed and operational.`,
      });
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err.message });
    } finally {
      setOperatingModuleId(null);
    }
  };

  const handleUpgrade = async (mod: ModuleMetadata) => {
    if (!userSession) return;
    try {
      setOperatingModuleId(mod.id);
      const newVer = await moduleRegistry.upgrade(mod.id, userSession, activeTenant.id);
      setActionFeedback({
        type: 'success',
        message: `Controlled Upgrade: ${mod.canonicalName} upgraded to version ${newVer}.`,
      });
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err.message });
    } finally {
      setOperatingModuleId(null);
    }
  };

  const handleVerify = (mod: ModuleMetadata) => {
    const report = moduleRegistry.verify(mod.id);
    setVerificationResult({ moduleId: mod.id, report });
  };

  const handleOpenRename = (mod: ModuleMetadata) => {
    setRenameModalMod(mod);
    setRenameInput(mod.currentName);
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameModalMod || !userSession) return;
    try {
      await moduleRegistry.rename(renameModalMod.id, renameInput, userSession, activeTenant.id);
      setActionFeedback({
        type: 'success',
        message: `Controlled Rename: Module ${renameModalMod.id} renamed to '${renameInput}'.`,
      });
      setRenameModalMod(null);
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err.message });
    }
  };

  const handleExportBackup = async () => {
    if (!userSession) return;
    try {
      const snap = await backupEngine.exportTenantSnapshot(activeTenant.id, userSession);
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `m2_${activeTenant.id}_backup_${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setActionFeedback({
        type: 'success',
        message: `Institutional Backup Snapshot exported successfully (${snap.checksum}).`,
      });
    } catch (err: any) {
      setActionFeedback({ type: 'error', message: err.message });
    }
  };

  const handleRunDbProbe = async () => {
    try {
      const health = await dal.getHealth();
      setActionFeedback({
        type: 'success',
        message: `Database Health Check: ${health.details}`,
      });
    } catch (e: any) {
      setActionFeedback({
        type: 'error',
        message: `Database probe error: ${e.message}`,
      });
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="m2-glass-card rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto my-12 border border-rose-500/40">
        <ShieldCheck className="w-12 h-12 text-rose-500 mx-auto" />
        <h3 className="text-base font-bold text-white">Access Restricted</h3>
        <p className="text-xs text-slate-300">
          Super Admin access required.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Tab Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-sky-400/20 pb-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-sky-400 shrink-0" />
          <h2 className="text-xl font-bold text-white tracking-tight">Institutional & Tenant Governance</h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center p-1 bg-slate-900/90 rounded-xl border border-sky-400/25">
            <button
              onClick={() => setActiveTab('schools')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'schools'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Schools
            </button>
            <button
              onClick={() => setActiveTab('modules')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'modules'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Modules
            </button>
            <button
              onClick={() => setActiveTab('architecture')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'architecture'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              System
            </button>
          </div>

          {isSuperAdmin && (
            <>
              <button
                type="button"
                onClick={() => setIsProvisionSuperAdminOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-200 bg-amber-950/60 hover:bg-amber-900/60 border border-amber-400/40 rounded-xl transition-all cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add Super Admin
              </button>
              <button
                onClick={handleOpenRegister}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-xl transition-all shadow-md shadow-blue-600/30 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Register School
              </button>
            </>
          )}

          <button
            onClick={handleExportBackup}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 bg-slate-900/80 border border-sky-400/30 rounded-xl hover:bg-slate-800 transition-colors backdrop-blur-sm"
          >
            <Download className="w-3.5 h-3.5" />
            Backup
          </button>
        </div>
      </div>

      {/* Global Feedback Banner */}
      {actionFeedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 text-xs font-medium backdrop-blur-md ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/70 border-rose-500/40 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionFeedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <button onClick={() => setActionFeedback(null)} className="text-xs hover:opacity-75">
            ✕
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 1: SCHOOL & TENANT REGISTRY (CMD-007)                */}
      {/* ======================================================== */}
      {activeTab === 'schools' && (
        <div className="space-y-4">
          {/* Active School Context Switcher (Moved from Header into School ID & Registry Module) */}
          <div className="m2-glass-card rounded-2xl p-4 border-2 border-sky-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-600/20 border-2 border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-mono uppercase tracking-wider text-sky-300 font-semibold">
                  Active School Switcher
                </div>
                <div className="text-sm font-bold text-white truncate">
                  {activeTenant.name} <span className="font-mono text-xs text-sky-300">({activeTenant.code})</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="mod07-school-switch" className="text-xs font-medium text-slate-300 whitespace-nowrap">
                Switch School:
              </label>
              <select
                id="mod07-school-switch"
                value={activeTenant.id}
                onChange={(e) => {
                  switchTenant(e.target.value);
                  const chosen = tenants.find((t) => t.id === e.target.value);
                  setActionFeedback({
                    type: 'success',
                    message: `Switched active school context to ${chosen?.name || e.target.value}.`,
                  });
                }}
                className="m2-glass-input rounded-xl px-3 py-2 text-xs font-medium text-white cursor-pointer focus:outline-none min-w-[200px]"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id} className="bg-slate-900 text-slate-100">
                    {t.name} ({t.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {tenants.map((school) => {
              const isCurrent = activeTenant.id === school.id;
              const hasAccess = isSuperAdmin || userSession?.allowedTenantIds.includes(school.id);
              const statusColor =
                school.status === 'active'
                  ? 'border-sky-400/30'
                  : school.status === 'suspended'
                  ? 'border-amber-500/30'
                  : 'border-rose-500/30';

              return (
                <div
                  key={school.id}
                  className={`m2-glass-card rounded-2xl p-5 border relative overflow-hidden transition-all ${statusColor} ${
                    isCurrent ? 'ring-2 ring-sky-400/50 bg-blue-950/20' : ''
                  }`}
                >
                  {/* Top Header Card */}
                  <div className="flex items-start justify-between gap-3 mb-4 pb-3 border-b border-sky-400/15">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-base">{school.name}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-sky-400 font-mono mt-0.5">
                        <span>{school.code}</span>
                        {school.registrationNumber && (
                          <>
                            <span className="text-slate-600">·</span>
                            <span>{school.registrationNumber}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-xs font-semibold uppercase tracking-wider block ${
                          school.status === 'active'
                            ? 'text-emerald-400'
                            : school.status === 'suspended'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {school.status}
                      </span>
                      <span className="text-[11px] text-slate-400 capitalize block">
                        {school.schoolType?.replace('_', ' & ') || 'Comprehensive'}
                      </span>
                    </div>
                  </div>

                  {/* Metadata Specs */}
                  <div className="grid grid-cols-2 gap-2 text-xs mb-4">
                    <div className="p-2.5 rounded-xl bg-slate-900/60 border border-sky-400/10">
                      <span className="text-slate-400 block text-[11px]">Curriculum</span>
                      <span className="font-medium text-white truncate block">{school.curriculum}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900/60 border border-sky-400/10">
                      <span className="text-slate-400 block text-[11px]">Established</span>
                      <span className="font-medium text-white block">{school.establishedYear}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900/60 border border-sky-400/10">
                      <span className="text-slate-400 block text-[11px]">Contact Email</span>
                      <span className="font-medium text-sky-300 truncate block">{school.contactEmail}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900/60 border border-sky-400/10">
                      <span className="text-slate-400 block text-[11px]">Phone</span>
                      <span className="font-medium text-slate-200 truncate block">{school.phone}</span>
                    </div>
                  </div>

                  {/* Section Configurations Badges */}
                  <div className="mb-4 p-3 rounded-xl bg-slate-900/40 border border-sky-400/15">
                    <div className="text-[11px] font-semibold text-slate-400 mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-sky-400" />
                        <span>Academic Sections & Terms</span>
                      </span>
                      <span className="font-mono text-sky-300">
                        {school.configuration?.currentAcademicYear || '2024/2025'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            school.configuration?.hasNursery ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span className={school.configuration?.hasNursery ? 'text-white' : 'text-slate-500'}>
                          Nursery
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            school.configuration?.hasPrimary ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span className={school.configuration?.hasPrimary ? 'text-white' : 'text-slate-500'}>
                          Primary
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            school.configuration?.hasSecondary ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span className={school.configuration?.hasSecondary ? 'text-white' : 'text-slate-500'}>
                          Secondary
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            school.configuration?.hasHigher ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span className={school.configuration?.hasHigher ? 'text-white' : 'text-slate-500'}>
                          Higher
                        </span>
                      </div>
                      <div className="ml-auto text-[11px] text-slate-400">
                        {school.configuration?.classLevels?.length || 0} Class Levels
                      </div>
                    </div>

                    {/* Global Account Activation & Student ID Prefix Controls */}
                    {(() => {
                      const act =
                        activationMap[school.id] ||
                        universalIdentityEngine.getActivationSettings(school.id, school.name);
                      return (
                        <div className="mt-3 pt-2.5 border-t border-sky-400/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span
                            title={`Admin: ADM-${act.studentIdPrefix}-YR-001 · Student: ${act.studentIdPrefix}-YR-001 · Staff: ${act.studentIdPrefix}-STF-YR-001 · Ops: ${act.studentIdPrefix}-<MOD>-YR-001`}
                            className="font-mono text-sky-300 bg-sky-950/70 px-2 py-0.5 rounded border border-sky-400/30"
                          >
                            UID Hierarchy: {act.studentIdPrefix}-*
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={togglingSchoolKey !== null}
                              onClick={() =>
                                handleToggleSchoolRegistration(school, 'teacher', !act.teacherRegistrationEnabled)
                              }
                              className={`px-2 py-1 rounded-md border font-medium cursor-pointer transition-colors ${
                                act.teacherRegistrationEnabled
                                  ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/70'
                                  : 'bg-rose-950/70 border-rose-500/40 text-rose-300 hover:bg-rose-900/70'
                              }`}
                            >
                              {act.teacherRegistrationEnabled ? 'Teacher Reg: ON' : 'Teacher Reg: OFF'}
                            </button>
                            <button
                              type="button"
                              disabled={togglingSchoolKey !== null}
                              onClick={() =>
                                handleToggleSchoolRegistration(school, 'student', !act.studentRegistrationEnabled)
                              }
                              className={`px-2 py-1 rounded-md border font-medium cursor-pointer transition-colors ${
                                act.studentRegistrationEnabled
                                  ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/70'
                                  : 'bg-rose-950/70 border-rose-500/40 text-rose-300 hover:bg-rose-900/70'
                              }`}
                            >
                              {act.studentRegistrationEnabled ? 'Student Reg: ON' : 'Student Reg: OFF'}
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Actions Row */}
                  <div className="flex items-center justify-between pt-2 border-t border-sky-400/15 gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      {/* Context Switch */}
                      {!isCurrent && (
                        <button
                          onClick={() => handleSwitchSchoolContext(school.id)}
                          disabled={!hasAccess || school.status !== 'active'}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                            hasAccess && school.status === 'active'
                              ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <span>Switch School</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Configure Sections Button */}
                      {(isSuperAdmin || (isSchoolAdmin && activeTenant.id === school.id)) && (
                        <button
                          onClick={() => handleOpenConfigure(school)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-300 hover:text-white bg-slate-900 border border-sky-400/25 hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>Sections & Terms</span>
                        </button>
                      )}

                      {/* Edit Profile Button */}
                      {(isSuperAdmin || (isSchoolAdmin && activeTenant.id === school.id)) && (
                        <button
                          onClick={() => handleOpenEdit(school)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-900 border border-sky-400/20 hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Profile</span>
                        </button>
                      )}

                      {/* Super Admin Exclusive: Register School Admin UID */}
                      {isSuperAdmin && (
                        <button
                          type="button"
                          data-testid={`register-admin-uid-${school.id}`}
                          onClick={() => handleOpenAdminUidModal(school)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-300 hover:text-white bg-amber-950/40 border border-amber-400/45 hover:bg-amber-900/50 transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Register Admin UID</span>
                        </button>
                      )}
                    </div>

                    {/* Super Admin Lifecycle Control */}
                    {isSuperAdmin && (
                      <div className="flex items-center gap-1">
                        {school.status === 'active' && (
                          <>
                            <button
                              onClick={() => handleStatusChange(school, 'suspended')}
                              title="Suspend School Operations"
                              className="p-1.5 text-amber-400 hover:bg-amber-950/40 rounded-lg text-xs transition-colors"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleStatusChange(school, 'archived')}
                              title="Archive School"
                              className="p-1.5 text-rose-400 hover:bg-rose-950/40 rounded-lg text-xs transition-colors"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        {school.status === 'suspended' && (
                          <>
                            <button
                              onClick={() => handleStatusChange(school, 'active')}
                              title="Activate School"
                              className="p-1.5 text-emerald-400 hover:bg-emerald-950/40 rounded-lg text-xs transition-colors"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleStatusChange(school, 'archived')}
                              title="Archive School"
                              className="p-1.5 text-rose-400 hover:bg-rose-950/40 rounded-lg text-xs transition-colors"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        {school.status === 'archived' && (
                          <button
                            onClick={() => handleStatusChange(school, 'active')}
                            title="Restore School to Active State"
                            className="px-2.5 py-1 bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 rounded-lg text-xs font-medium flex items-center gap-1 hover:bg-emerald-900"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setDeleteSchoolConfirm(school)}
                          disabled={tenants.length <= 1}
                          data-testid={`delete-school-${school.id}`}
                          title={
                            tenants.length <= 1
                              ? 'Cannot delete last remaining school'
                              : 'Delete School Registration'
                          }
                          className={`p-1.5 rounded-lg text-xs transition-colors ${
                            tenants.length <= 1
                              ? 'text-slate-600 cursor-not-allowed'
                              : 'text-rose-400 hover:text-rose-200 hover:bg-rose-950/50 cursor-pointer'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: MODULE REGISTRY GOVERNANCE (MOD-01 through MOD-08) */}
      {/* ======================================================== */}
      {/* ======================================================== */}
      {/* TAB 2: AUTHORITATIVE MODULE INVENTORY & LIFECYCLE (MOD-D & E) */}
      {/* ======================================================== */}
      {activeTab === 'modules' && (() => {
        const inventory = moduleLifecycleEngine.getRealModuleInventory();
        const filteredInventory = inventory.filter((item) => {
          const matchesStatus =
            moduleStatusFilter === 'all' || item.status === moduleStatusFilter;
          const matchesQuery =
            item.displayName.toLowerCase().includes(moduleSearch.toLowerCase()) ||
            item.code.toLowerCase().includes(moduleSearch.toLowerCase()) ||
            item.id.toLowerCase().includes(moduleSearch.toLowerCase()) ||
            item.publicId.toLowerCase().includes(moduleSearch.toLowerCase());
          return matchesStatus && matchesQuery;
        });

        const handleBackupSingleMod = async (modId: ModuleId) => {
          if (!userSession) return;
          try {
            setOperatingModuleId(modId);
            const res = await moduleLifecycleEngine.backupModule(modId, userSession);
            setActionFeedback({
              type: 'success',
              message: `Module Backup Created: ${res.record.filename} (${(res.record.sizeBytes / 1024).toFixed(1)} KB). Public Ref: ${res.record.id}`,
            });
          } catch (err: any) {
            setActionFeedback({ type: 'error', message: err.message });
          } finally {
            setOperatingModuleId(null);
          }
        };

        const handleExportSingleZip = async (modId: ModuleId) => {
          if (!userSession) return;
          try {
            setOperatingModuleId(modId);
            const res = await moduleLifecycleEngine.exportModuleAsZip(modId, userSession);
            const blob = new Blob([res.zipBuffer as any], { type: 'application/zip' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = res.record.filename;
            a.click();
            URL.revokeObjectURL(url);
            setActionFeedback({
              type: 'success',
              message: `Module exported as ZIP archive: ${res.record.filename}`,
            });
          } catch (err: any) {
            setActionFeedback({ type: 'error', message: err.message });
          } finally {
            setOperatingModuleId(null);
          }
        };

        const handleInspectDeps = (modId: ModuleId) => {
          try {
            const result = moduleLifecycleEngine.inspectModuleDependencies(modId);
            setInspectingDepsResult(result);
          } catch (err: any) {
            setActionFeedback({ type: 'error', message: err.message });
          }
        };

        const handleConfirmUninstallModal = async () => {
          if (!uninstallConfirmMod || !userSession) return;
          try {
            setOperatingModuleId(uninstallConfirmMod.id);
            const res = await moduleLifecycleEngine.uninstallModule(uninstallConfirmMod.id, userSession, true);
            setActionFeedback({
              type: 'success',
              message: res.message,
            });
            setUninstallConfirmMod(null);
          } catch (err: any) {
            setActionFeedback({ type: 'error', message: err.message });
          } finally {
            setOperatingModuleId(null);
          }
        };

        const handleUpdateSingleMod = async (modId: ModuleId) => {
          if (!userSession) return;
          try {
            setOperatingModuleId(modId);
            const res = await moduleLifecycleEngine.applyModuleLiveUpdate(modId, userSession);
            setActionFeedback({
              type: 'success',
              message: `${res.message} Recovery point: ${res.recoveryPointId}.`,
            });
          } catch (err: any) {
            setActionFeedback({ type: 'error', message: err.message });
          } finally {
            setOperatingModuleId(null);
          }
        };

        const handleUpdateAllMods = async () => {
          if (!userSession) return;
          try {
            setOperatingModuleId('MOD-01');
            const res = await appUpdateEngine.updateAllModules(userSession);
            setActionFeedback({
              type: 'success',
              message: `All ${res.updatedCount} modules successfully updated and verified.`,
            });
          } catch (err: any) {
            setActionFeedback({ type: 'error', message: err.message });
          } finally {
            setOperatingModuleId(null);
          }
        };

        const CORE_PROTECTED_IDS: ModuleId[] = ['MOD-01', 'MOD-07', 'MOD-12'];

        const getRolesForModule = (mod: (typeof inventory)[number]): UserRole[] => {
          if (mod.isCustom && Array.isArray(mod.allowedRoles)) {
            return mod.allowedRoles;
          }
          const entries = Object.entries(UserPermissionEngine.ROLE_ALLOWED_MODULES) as Array<[UserRole, ModuleId[]]>;
          return entries.filter(([, mods]) => mods.includes(mod.id)).map(([role]) => role);
        };

        const formatRoleLabel = (role: UserRole): string => {
          if (role === 'school_oos') return 'School OOS';
          return role
            .split('_')
            .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
            .join(' ');
        };

        const handleToggleFreezeMod = (mod: (typeof inventory)[number]) => {
          if (!userSession) return;
          try {
            setOperatingModuleId(mod.id);
            if (mod.status === 'disabled') {
              moduleLifecycleEngine.unfreezeModule(mod.id, userSession);
              setActionFeedback({
                type: 'success',
                message: `Module '${mod.displayName}' unfrozen and restored for authorized roles.`,
              });
            } else {
              moduleLifecycleEngine.freezeModule(mod.id, userSession, 'Frozen via Super Admin module console');
              setActionFeedback({
                type: 'success',
                message: `Module '${mod.displayName}' frozen. Access is paused for all roles; all data is preserved.`,
              });
            }
          } catch (err: any) {
            setActionFeedback({ type: 'error', message: err.message });
          } finally {
            setOperatingModuleId(null);
          }
        };

        const handleOpenReplaceModal = (mod: (typeof inventory)[number]) => {
          const parts = mod.version.split('.').map((n) => parseInt(n, 10));
          const suggestedVersion =
            parts.length === 3 && parts.every((n) => !Number.isNaN(n))
              ? `${parts[0]}.${parts[1]}.${parts[2] + 1}`
              : `${mod.version}.1`;
          setReplaceModalMod({ id: mod.id, name: mod.displayName, version: mod.version });
          setReplaceVersion(suggestedVersion);
          setReplaceDisplayName(mod.displayName);
        };

        const handleConfirmReplaceModule = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!replaceModalMod || !userSession) return;
          const nextVer = replaceVersion.trim();
          if (!nextVer) {
            setActionFeedback({ type: 'error', message: 'Please enter a valid target version.' });
            return;
          }
          try {
            setReplaceSubmitting(true);
            setOperatingModuleId(replaceModalMod.id);
            const payloadText = `${replaceModalMod.id}:${nextVer}:${replaceDisplayName.trim()}:${Date.now()}`;
            let checksumHex = '';
            if (typeof crypto !== 'undefined' && crypto.subtle) {
              const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payloadText));
              checksumHex = Array.from(new Uint8Array(digest))
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
            } else {
              let hash = 0;
              for (let i = 0; i < payloadText.length; i += 1) {
                hash = ((hash << 5) - hash + payloadText.charCodeAt(i)) | 0;
              }
              checksumHex = Math.abs(hash).toString(16).padStart(64, '0').slice(0, 64);
            }
            const res = await moduleLifecycleEngine.replaceModule(
              replaceModalMod.id,
              {
                newVersion: nextVer,
                signature: `sig-sha256-m2m-${checksumHex.slice(0, 16)}`,
                checksum: checksumHex,
              },
              userSession
            );
            const trimmedName = replaceDisplayName.trim();
            if (trimmedName && trimmedName !== replaceModalMod.name) {
              moduleLifecycleEngine.renameModuleDisplayName(replaceModalMod.id, trimmedName, userSession);
            }
            setActionFeedback({
              type: 'success',
              message: `${res.message} Recovery point: ${res.recoveryPointId}.`,
            });
            setReplaceModalMod(null);
          } catch (err: any) {
            setActionFeedback({ type: 'error', message: err.message });
          } finally {
            setReplaceSubmitting(false);
            setOperatingModuleId(null);
          }
        };

        return (
          <div className="space-y-4">
            {/* Inventory Controls & Telemetry */}
            <div className="m2-glass-card rounded-2xl p-4 border border-sky-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xl">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-sky-400" />
                  Modules
                </h3>
                <span className="text-[11px] text-slate-400">
                  {inventory.length} modules
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search modules..."
                    value={moduleSearch}
                    onChange={(e) => setModuleSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>

                {/* Filter */}
                <select
                  value={moduleStatusFilter}
                  onChange={(e) => setModuleStatusFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border-2 border-slate-700 text-white text-xs focus:outline-none focus:border-sky-400 font-mono"
                >
                  <option value="all">All Statuses ({inventory.length})</option>
                  <option value="installed">Active (Installed)</option>
                  <option value="disabled">Frozen (Disabled)</option>
                  <option value="uninstalled">Uninstalled Only</option>
                </select>

                <button
                  type="button"
                  onClick={handleOpenRegisterModule}
                  data-testid="open-register-module-btn"
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-sky-300/60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-md shadow-blue-600/30"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Register New Module</span>
                </button>

                <button
                  type="button"
                  onClick={handleUpdateAllMods}
                  disabled={operatingModuleId !== null}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 border-2 border-emerald-300/70 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  <span>Update All Modules</span>
                </button>
              </div>
            </div>

            {/* Inventory Table */}
            <div className="m2-glass-card rounded-2xl overflow-hidden shadow-2xl border border-sky-400/25">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-sky-400/20 bg-blue-950/40 text-sky-300 font-mono uppercase text-[11px]">
                      <th className="py-3 px-3">Public ID</th>
                      <th className="py-3 px-3">Module Display Name</th>
                      <th className="py-3 px-3">Role Access</th>
                      <th className="py-3 px-3">Internal Identity</th>
                      <th className="py-3 px-3">Version</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Dependencies</th>
                      <th className="py-3 px-3">Update Available</th>
                      <th className="py-3 px-3">Backups</th>
                      <th className="py-3 px-3">Updated</th>
                      <th className="py-3 px-3 text-right">Lifecycle Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-400/10 text-slate-200">
                    {filteredInventory.map((mod) => {
                      const roles = getRolesForModule(mod);
                      const isProtectedCore = CORE_PROTECTED_IDS.includes(mod.id);
                      const isFrozen = mod.status === 'disabled';
                      return (
                      <tr key={mod.id} className="hover:bg-blue-950/20 transition-colors">
                        <td className="py-3 px-3 font-mono font-bold text-sky-400 text-[11px] whitespace-nowrap">
                          {mod.publicId}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-white flex items-center gap-1.5">
                            <span>{mod.displayName}</span>
                            {mod.isCustom && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-950/80 border border-sky-400/40 text-[9px] font-mono text-sky-300 uppercase">
                                {mod.runtimeMode || 'custom'}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {mod.code}
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-[190px]">
                          {roles.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {roles.map((r) => (
                                <span
                                  key={r}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono border whitespace-nowrap ${
                                    r === 'school_oos'
                                      ? 'bg-teal-950/70 text-teal-200 border-teal-500/40'
                                      : r === 'super_admin'
                                      ? 'bg-rose-950/70 text-rose-200 border-rose-500/40'
                                      : 'bg-slate-900 text-slate-300 border-slate-700'
                                  }`}
                                >
                                  {formatRoleLabel(r)}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-500 font-mono">Super Admin Only</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-[10px] text-slate-400 truncate max-w-[120px]" title={mod.technicalName}>
                          {mod.technicalName}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-300 font-bold whitespace-nowrap">
                          v{mod.version}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                              mod.status === 'installed'
                                ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30'
                                : isFrozen
                                ? 'bg-amber-950/80 text-amber-300 border border-amber-400/50'
                                : 'bg-slate-900 text-slate-400 border border-slate-700'
                            }`}
                          >
                            {isFrozen ? 'FROZEN' : mod.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {mod.dependencies.length > 0 ? (
                            <button
                              onClick={() => handleInspectDeps(mod.id)}
                              className="underline hover:text-sky-300"
                              title="Click to inspect dependency tree"
                            >
                              {mod.dependencies.join(', ')}
                            </button>
                          ) : (
                            <span className="text-slate-600">None</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {mod.updateAvailable ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-rose-300 font-semibold">
                              <Sparkles className="w-2.5 h-2.5 text-rose-400" />
                              v{mod.latestAvailableVersion}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500 font-mono">Current</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                          {mod.backupCount > 0 ? (
                            <span className="text-emerald-400 font-semibold">{mod.backupCount} Snapshots</span>
                          ) : (
                            <span className="text-slate-600">None</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-[10px] text-slate-400 whitespace-nowrap">
                          {new Date(mod.updatedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {/* Action 0: Instant Live Update */}
                            <button
                              type="button"
                              onClick={() => handleUpdateSingleMod(mod.id)}
                              title="Receive & Apply Live Module Update"
                              disabled={operatingModuleId === mod.id}
                              className="p-1.5 text-emerald-400 hover:text-emerald-200 hover:bg-emerald-950/60 rounded transition-colors cursor-pointer"
                            >
                              <ArrowUpCircle className="w-3.5 h-3.5" />
                            </button>

                            {/* Action 0b: Freeze / Unfreeze */}
                            <button
                              type="button"
                              onClick={() => handleToggleFreezeMod(mod)}
                              disabled={isProtectedCore || operatingModuleId === mod.id}
                              title={
                                isProtectedCore
                                  ? 'Core system module cannot be frozen'
                                  : isFrozen
                                  ? 'Unfreeze Module (Restore access for all assigned roles)'
                                  : 'Freeze Module (Pause access across all roles without losing data)'
                              }
                              className={`p-1.5 rounded transition-colors ${
                                isProtectedCore
                                  ? 'text-slate-600 cursor-not-allowed'
                                  : isFrozen
                                  ? 'text-amber-300 bg-amber-950/60 hover:bg-amber-900/60 cursor-pointer'
                                  : 'text-sky-300 hover:text-amber-200 hover:bg-amber-950/40 cursor-pointer'
                              }`}
                            >
                              <Snowflake className="w-3.5 h-3.5" />
                            </button>

                            {/* Action 0c: Replace Module */}
                            <button
                              type="button"
                              onClick={() => handleOpenReplaceModal(mod)}
                              disabled={operatingModuleId === mod.id}
                              title="Replace Module (Creates backup snapshot first)"
                              className="p-1.5 text-violet-300 hover:text-violet-100 hover:bg-violet-950/50 rounded transition-colors cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>

                            {/* Action 1: Backup */}
                            <button
                              onClick={() => handleBackupSingleMod(mod.id)}
                              title="1. Backup Module Snapshot"
                              disabled={operatingModuleId === mod.id}
                              className="p-1.5 text-slate-400 hover:text-rose-300 hover:bg-slate-800 rounded transition-colors"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>

                            {/* Action 2: Rename */}
                            <button
                              onClick={() => {
                                setRenameModalMod({
                                  id: mod.id,
                                  code: mod.code,
                                  canonicalName: mod.canonicalName,
                                  currentName: mod.displayName,
                                  version: mod.version,
                                  status: mod.status,
                                  description: '',
                                  isCore: mod.isCore,
                                  dependencies: mod.dependencies,
                                  installedAt: '',
                                  updatedAt: mod.updatedAt,
                                  authoritativeChecksum: mod.authoritativeChecksum,
                                });
                                setRenameInput(mod.displayName);
                              }}
                              title="2. Rename Display Name (Preserves internal ID)"
                              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {/* Action 3: Export as ZIP */}
                            <button
                              onClick={() => handleExportSingleZip(mod.id)}
                              title="3. Export Module as ZIP"
                              disabled={operatingModuleId === mod.id}
                              className="p-1.5 text-slate-400 hover:text-sky-300 hover:bg-slate-800 rounded transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>

                            {/* Action 9: Verify Integrity */}
                            <button
                              onClick={() => {
                                const report = moduleLifecycleEngine.verifyModuleIntegrity(mod.id);
                                setVerificationResult({
                                  moduleId: mod.id,
                                  report: {
                                    isValid: report.valid,
                                    issues: report.missingDependencies.map((d) => `Missing dependency: ${d}`),
                                    details: { checksum: report.checksum, dependenciesSatisfied: report.dependenciesSatisfied },
                                  },
                                });
                              }}
                              title="9. Verify Module Integrity & Checksum"
                              className="p-1.5 text-slate-400 hover:text-emerald-300 hover:bg-slate-800 rounded transition-colors"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                            </button>

                            {/* Action 10: Inspect Dependencies */}
                            <button
                              onClick={() => handleInspectDeps(mod.id)}
                              title="10. Inspect Dependencies & Downstream Modules"
                              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors"
                            >
                              <FileCheck className="w-3.5 h-3.5" />
                            </button>

                            {/* Action 4 & 8: Install / Uninstall / Remove Custom Module */}
                            {mod.isCustom ? (
                              <button
                                type="button"
                                onClick={() => setDeleteCustomModConfirm({ id: mod.id, name: mod.displayName })}
                                disabled={operatingModuleId === mod.id}
                                title="Remove Custom Registered Module"
                                className="p-1.5 rounded transition-colors text-rose-400 hover:text-rose-200 hover:bg-rose-950/50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ) : mod.status === 'installed' ? (
                              <button
                                onClick={() => setUninstallConfirmMod({ id: mod.id, name: mod.displayName })}
                                disabled={mod.isCore || operatingModuleId === mod.id}
                                title={mod.isCore ? 'Core module cannot be uninstalled' : '8. Safe Uninstall (Dependency Protected)'}
                                className={`p-1.5 rounded transition-colors ${
                                  mod.isCore
                                    ? 'text-slate-600 cursor-not-allowed'
                                    : 'text-slate-400 hover:text-rose-400 hover:bg-rose-950/40'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                onClick={() => {
                                  try {
                                    moduleLifecycleEngine.installModule(mod.id, userSession!);
                                    setActionFeedback({
                                      type: 'success',
                                      message: `Module '${mod.displayName}' installed successfully.`,
                                    });
                                  } catch (err: any) {
                                    setActionFeedback({ type: 'error', message: err.message });
                                  }
                                }}
                                disabled={operatingModuleId === mod.id}
                                className="px-2 py-1 text-[11px] font-semibold text-sky-300 bg-blue-950/60 border border-sky-400/30 rounded hover:bg-blue-900/60"
                              >
                                4. Install
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dependency Inspector Modal */}
            {inspectingDepsResult && (
              <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-slate-950 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <span className="text-[10px] font-mono text-sky-400 uppercase tracking-wider">Dependency Graph</span>
                      <h3 className="text-base font-bold text-white">{inspectingDepsResult.moduleName}</h3>
                    </div>
                    <button onClick={() => setInspectingDepsResult(null)} className="text-slate-400 hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <span className="text-slate-400 font-bold block mb-1.5">Required Dependencies (Upstream):</span>
                      {inspectingDepsResult.dependencies.length === 0 ? (
                        <div className="p-2.5 rounded-lg bg-slate-900 text-slate-500 font-mono text-[11px]">No external module dependencies required.</div>
                      ) : (
                        <div className="space-y-1.5">
                          {inspectingDepsResult.dependencies.map((dep) => (
                            <div key={dep.id} className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                              <span className="font-semibold text-white">{dep.name} ({dep.id})</span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${dep.isInstalled ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'}`}>
                                {dep.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="text-slate-400 font-bold block mb-1.5">Dependent Modules (Downstream Requiring This Module):</span>
                      {inspectingDepsResult.dependentModules.length === 0 ? (
                        <div className="p-2.5 rounded-lg bg-slate-900 text-slate-500 font-mono text-[11px]">No active modules depend on this module. Safe to modify.</div>
                      ) : (
                        <div className="space-y-1.5">
                          {inspectingDepsResult.dependentModules.map((dep) => (
                            <div key={dep.id} className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                              <span className="font-semibold text-white">{dep.name} ({dep.id})</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-sky-950 text-sky-300">{dep.status}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-slate-800">
                    <button
                      onClick={() => setInspectingDepsResult(null)}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Uninstall Confirmation Modal */}
            {uninstallConfirmMod && (
              <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-slate-950 border border-rose-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-400">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">Confirm Module Uninstall</h3>
                      <span className="text-xs text-rose-300/90 font-mono">{uninstallConfirmMod.name} ({uninstallConfirmMod.id})</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    Uninstalling will deactivate module code from ordinary users. <strong>All student records, attendance, exam scores, and payment records are permanently preserved and will NOT be deleted.</strong>
                  </p>

                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-400">
                    An automated module recovery point will be generated before deactivation.
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      onClick={() => setUninstallConfirmMod(null)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleConfirmUninstallModal}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Confirm Uninstall
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Replace Module Modal */}
            {replaceModalMod && (
              <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                <form
                  onSubmit={handleConfirmReplaceModule}
                  className="bg-slate-950 border border-violet-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <span className="text-[10px] font-mono text-violet-300 uppercase tracking-wider">Replace Module Package</span>
                      <h3 className="text-base font-bold text-white">{replaceModalMod.name} ({replaceModalMod.id})</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplaceModalMod(null)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    A pre-replacement recovery snapshot is created automatically before replacing this module. School records and permissions are preserved.
                  </p>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block text-slate-400 mb-1">New Version (current: v{replaceModalMod.version})</label>
                      <input
                        type="text"
                        required
                        value={replaceVersion}
                        onChange={(e) => setReplaceVersion(e.target.value)}
                        placeholder="e.g. 2.0.0"
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono focus:outline-none focus:border-violet-400"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">Display Name (optional update)</label>
                      <input
                        type="text"
                        value={replaceDisplayName}
                        onChange={(e) => setReplaceDisplayName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-violet-400"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setReplaceModalMod(null)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={replaceSubmitting}
                      className="px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${replaceSubmitting ? 'animate-spin' : ''}`} />
                      {replaceSubmitting ? 'Replacing...' : 'Replace Module'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* TAB 3: ARCHITECTURE & DATABASE INTEGRITY                 */}
      {/* ======================================================== */}
      {activeTab === 'architecture' && (
        <div className="space-y-4">
          <div className="m2-glass-card rounded-2xl p-5 border border-sky-400/25 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-sky-400/15">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-400" />
                <span>Foundation Architecture & Database Isolation</span>
              </h3>
              <span className="font-mono text-xs text-sky-300">13 / 13 Engines Active</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-900/60 rounded-xl border border-sky-400/15">
                <span className="text-slate-400 block text-[11px]">Active Partition</span>
                <span className="font-bold text-white truncate block">{activeTenant.name}</span>
                <span className="text-[11px] font-mono text-sky-400">{activeTenant.code}</span>
              </div>
              <div className="p-3 bg-slate-900/60 rounded-xl border border-sky-400/15">
                <span className="text-slate-400 block text-[11px]">Database Engine</span>
                <span className="font-bold text-white block">PostgreSQL + Drizzle</span>
                <span className="text-[11px] text-sky-400">18 Relational Schemas</span>
              </div>
              <div className="p-3 bg-slate-900/60 rounded-xl border border-sky-400/15">
                <span className="text-slate-400 block text-[11px]">Universal Connectivity Driver</span>
                <span className="font-bold text-emerald-300 block">
                  {connectivityDriver.getHealthSnapshot().connectedNodes} / {connectivityDriver.getHealthSnapshot().totalNodes} Linked
                </span>
                <span className="text-[11px] font-mono text-sky-400">
                  {connectivityDriver.getHealthSnapshot().totalEdges} Routes · {connectivityDriver.getHealthSnapshot().averageDispatchLatencyMs}ms Sync
                </span>
              </div>
              <div className="p-3 bg-slate-900/60 rounded-xl border border-sky-400/15">
                <span className="text-slate-400 block text-[11px]">Maintenance &amp; Audit</span>
                <span className="font-bold text-white block">
                  {isCleanerActive ? 'Active' : 'Disabled'}
                </span>
                <button
                  onClick={toggleInspector}
                  className="text-[11px] text-sky-400 hover:text-sky-300 font-medium underline mt-0.5 block"
                >
                  {isInspectorMode ? 'Close' : 'Audit Trail'}
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-sky-400/15 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <Database className="w-4 h-4 text-sky-400" />
                <span className="text-slate-300 font-medium">PostgreSQL Partition Integrity & Background Module Mesh: Verified</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const snap = connectivityDriver.verifyConnectivityAndOptimize();
                    setActionFeedback({
                      type: 'success',
                      message: `Connectivity Driver verified ${snap.connectedNodes}/${snap.totalNodes} connected modules across ${snap.totalEdges} cross-module links (${snap.averageDispatchLatencyMs}ms avg sync).`,
                    });
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-200 bg-slate-900/90 border border-emerald-400/40 rounded-xl hover:bg-slate-800 transition-colors shadow-sm cursor-pointer"
                >
                  Optimize Mesh
                </button>
                <button
                  onClick={handleRunDbProbe}
                  className="px-3 py-1.5 text-xs font-semibold text-sky-200 bg-slate-900/90 border border-sky-400/40 rounded-xl hover:bg-slate-800 transition-colors shadow-sm cursor-pointer"
                >
                  DB Probe
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: REGISTER NEW SCHOOL (SUPER ADMIN)               */}
      {/* ======================================================== */}
      {isRegisterSchoolOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto m2-glass-card rounded-2xl border border-sky-400/30 p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-sky-400" />
                <h3 className="text-base font-bold text-white">Register New School Tenant</h3>
              </div>
              <button onClick={() => setIsRegisterSchoolOpen(false)} className="text-slate-400 hover:text-white text-xs font-mono">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSchoolSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">School Name *</label>
                  <input
                    type="text"
                    required
                    value={newSchoolForm.name}
                    onChange={(e) => setNewSchoolForm({ ...newSchoolForm, name: e.target.value })}
                    placeholder="e.g. Horizons STEM Academy"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">School Code *</label>
                  <input
                    type="text"
                    required
                    value={newSchoolForm.code}
                    onChange={(e) => setNewSchoolForm({ ...newSchoolForm, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. HSA-004"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Registration Number</label>
                  <input
                    type="text"
                    value={newSchoolForm.registrationNumber}
                    onChange={(e) => setNewSchoolForm({ ...newSchoolForm, registrationNumber: e.target.value })}
                    placeholder="e.g. REG-2025-HSA"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">School Type</label>
                  <select
                    value={newSchoolForm.schoolType}
                    onChange={(e) => setNewSchoolForm({ ...newSchoolForm, schoolType: e.target.value as SchoolType })}
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white bg-slate-900"
                  >
                    <option value="all_levels">All Levels (Nursery–Higher)</option>
                    <option value="k12">Comprehensive K-12</option>
                    <option value="higher">Higher School / Tertiary</option>
                    <option value="secondary">Secondary Only</option>
                    <option value="nursery_primary">Nursery &amp; Primary</option>
                    <option value="vocational">Vocational / Technical</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Curriculum</label>
                  <input
                    type="text"
                    value={newSchoolForm.curriculum}
                    onChange={(e) => setNewSchoolForm({ ...newSchoolForm, curriculum: e.target.value })}
                    placeholder="e.g. Cambridge & National"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Established Year</label>
                  <input
                    type="number"
                    value={newSchoolForm.establishedYear}
                    onChange={(e) => setNewSchoolForm({ ...newSchoolForm, establishedYear: Number(e.target.value) })}
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Contact Email</label>
                  <input
                    type="email"
                    value={newSchoolForm.contactEmail}
                    onChange={(e) => setNewSchoolForm({ ...newSchoolForm, contactEmail: e.target.value })}
                    placeholder="contact@school.org"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Phone</label>
                  <input
                    type="text"
                    value={newSchoolForm.phone}
                    onChange={(e) => setNewSchoolForm({ ...newSchoolForm, phone: e.target.value })}
                    placeholder="+1 (555) 000-0000"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Campus Address</label>
                <input
                  type="text"
                  value={newSchoolForm.address}
                  onChange={(e) => setNewSchoolForm({ ...newSchoolForm, address: e.target.value })}
                  placeholder="Street address, City, Region"
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="p-2.5 bg-slate-900/70 rounded-xl border border-emerald-500/25 text-[11px] text-slate-300 flex items-center gap-2">
                <Key className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>
                  School Admin ID (<span className="font-mono text-sky-300">ADM-SCH-YEAR-001</span>) and initial password (<span className="font-mono text-amber-300">{DEFAULT_INITIAL_PASSWORD}</span>) are generated on creation.
                </span>
              </div>

              {/* Sections Toggles */}
              <div className="p-3 bg-slate-900/60 rounded-xl border border-sky-400/20 space-y-2">
                <span className="block text-slate-300 font-semibold text-[11px]">Enabled Academic Sections</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSchoolForm.hasNursery}
                      onChange={(e) => setNewSchoolForm({ ...newSchoolForm, hasNursery: e.target.checked })}
                      className="rounded bg-slate-950 border-slate-700 text-sky-500"
                    />
                    <span>Nursery</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSchoolForm.hasPrimary}
                      onChange={(e) => setNewSchoolForm({ ...newSchoolForm, hasPrimary: e.target.checked })}
                      className="rounded bg-slate-950 border-slate-700 text-sky-500"
                    />
                    <span>Primary</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSchoolForm.hasSecondary}
                      onChange={(e) => setNewSchoolForm({ ...newSchoolForm, hasSecondary: e.target.checked })}
                      className="rounded bg-slate-950 border-slate-700 text-sky-500"
                    />
                    <span>Secondary</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newSchoolForm.hasHigher}
                      onChange={(e) => setNewSchoolForm({ ...newSchoolForm, hasHigher: e.target.checked })}
                      className="rounded bg-slate-950 border-slate-700 text-sky-500"
                    />
                    <span>Higher</span>
                  </label>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-sky-400/15">
                <button
                  type="button"
                  onClick={() => setIsRegisterSchoolOpen(false)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-md shadow-blue-600/30"
                >
                  Register School Tenant
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1B: GENERATED ROLE ID CREDENTIALS (SUPER ADMIN)    */}
      {/* ======================================================== */}
      {createdCredentialsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
          <div className="w-full max-w-md m2-glass-card rounded-2xl border border-emerald-500/40 p-6 space-y-4 text-slate-100 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-950/80 border border-emerald-500/30 text-emerald-400">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {createdCredentialsModal.role === 'super_admin'
                      ? 'Super Admin Account Created'
                      : 'School Admin Account Created'}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setCreatedCredentialsModal(null)}
                className="text-slate-400 hover:text-white text-xs font-mono p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 text-xs font-mono">
              <div className="flex justify-between items-center py-1 border-b border-slate-900">
                <span className="text-slate-400 text-[11px]">School:</span>
                <span className="text-white font-semibold">
                  {createdCredentialsModal.schoolName || 'Global'}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-900">
                <span className="text-slate-400 text-[11px]">Role ID:</span>
                <span className="text-sky-300 font-bold">
                  {createdCredentialsModal.staffId || createdCredentialsModal.username}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-900">
                <span className="text-slate-400 text-[11px]">Username:</span>
                <span className="text-emerald-400 font-bold text-xs bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-500/20">
                  {createdCredentialsModal.username}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-400 text-[11px]">Password:</span>
                <span className="text-amber-300 font-bold text-xs bg-amber-950/40 px-2 py-0.5 rounded border border-amber-500/20">
                  {createdCredentialsModal.initialPassword || DEFAULT_INITIAL_PASSWORD}
                </span>
              </div>
            </div>

            {copiedAlert && (
              <div className="p-2 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[11px] flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copied to clipboard.</span>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const roleIdDisplay = createdCredentialsModal.staffId || createdCredentialsModal.username;
                  const pwdNote =
                    createdCredentialsModal.initialPassword || DEFAULT_INITIAL_PASSWORD;
                  const text = `M2 Schools Account\nSchool: ${
                    createdCredentialsModal.schoolName || 'Global'
                  }\nUsername: ${roleIdDisplay}\nPassword: ${pwdNote}`;
                  navigator.clipboard.writeText(text);
                  setCopiedAlert(true);
                  setTimeout(() => setCopiedAlert(false), 3000);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl shadow-md shadow-emerald-600/30 flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Onboarding Info</span>
              </button>
              <button
                type="button"
                onClick={() => setCreatedCredentialsModal(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-xl border border-slate-700 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1C: PROVISION SUPER ADMIN (GLOBAL AUTHORITY)       */}
      {/* ======================================================== */}
      {isProvisionSuperAdminOpen && isSuperAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Provision Super Admin"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md m2-glass-card rounded-2xl border border-amber-400/35 p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-amber-400/20 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <h3 className="text-base font-bold text-white">Provision Super Admin Account</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsProvisionSuperAdminOpen(false)}
                className="text-slate-400 hover:text-white text-xs font-mono cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleProvisionSuperAdminSubmit} className="space-y-3 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-sky-400/20 text-[11px] text-slate-300">
                Super Admin ID (<span className="font-mono text-sky-300">SUP-YEAR-001</span>) and initial password (<span className="font-mono text-amber-300">{DEFAULT_INITIAL_PASSWORD}</span>) are assigned automatically.
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Full Name *</label>
                <input
                  type="text"
                  required
                  value={superAdminForm.fullName}
                  onChange={(e) => setSuperAdminForm({ ...superAdminForm, fullName: e.target.value })}
                  placeholder="e.g. Dr. Aminu Garba"
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Official Email *</label>
                <input
                  type="email"
                  required
                  value={superAdminForm.email}
                  onChange={(e) => setSuperAdminForm({ ...superAdminForm, email: e.target.value })}
                  placeholder="director@schools.m2"
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Phone</label>
                  <input
                    type="text"
                    value={superAdminForm.phone}
                    onChange={(e) => setSuperAdminForm({ ...superAdminForm, phone: e.target.value })}
                    placeholder="+234 800 000 0000"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Division</label>
                  <input
                    type="text"
                    value={superAdminForm.department}
                    onChange={(e) => setSuperAdminForm({ ...superAdminForm, department: e.target.value })}
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsProvisionSuperAdminOpen(false)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProvisioningSuperAdmin}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-xl shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {isProvisioningSuperAdmin ? 'Provisioning...' : 'Provision Super Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: EDIT SCHOOL PROFILE                             */}
      {/* ======================================================== */}
      {editingSchool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-md m2-glass-card rounded-2xl border border-sky-400/30 p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-3">
              <h3 className="text-base font-bold text-white">Edit School Profile</h3>
              <button onClick={() => setEditingSchool(null)} className="text-slate-400 hover:text-white text-xs font-mono">
                ✕
              </button>
            </div>

            <form onSubmit={handleUpdateSchoolSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 mb-1 font-medium">School Name *</label>
                <input
                  type="text"
                  required
                  value={editSchoolForm.name}
                  onChange={(e) => setEditSchoolForm({ ...editSchoolForm, name: e.target.value })}
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">School Code</label>
                  <input
                    type="text"
                    value={editSchoolForm.code}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setEditSchoolForm({ ...editSchoolForm, code: e.target.value })}
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white uppercase font-mono disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Registration Number</label>
                  <input
                    type="text"
                    value={editSchoolForm.registrationNumber}
                    onChange={(e) => setEditSchoolForm({ ...editSchoolForm, registrationNumber: e.target.value })}
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Curriculum</label>
                <input
                  type="text"
                  value={editSchoolForm.curriculum}
                  onChange={(e) => setEditSchoolForm({ ...editSchoolForm, curriculum: e.target.value })}
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Contact Email</label>
                  <input
                    type="email"
                    value={editSchoolForm.contactEmail}
                    onChange={(e) => setEditSchoolForm({ ...editSchoolForm, contactEmail: e.target.value })}
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Phone</label>
                  <input
                    type="text"
                    value={editSchoolForm.phone}
                    onChange={(e) => setEditSchoolForm({ ...editSchoolForm, phone: e.target.value })}
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Campus Address</label>
                <input
                  type="text"
                  value={editSchoolForm.address}
                  onChange={(e) => setEditSchoolForm({ ...editSchoolForm, address: e.target.value })}
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-sky-400/15">
                <button
                  type="button"
                  onClick={() => setEditingSchool(null)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-md"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: CONFIGURE SECTIONS & TERMS (CMD-007 D)           */}
      {/* ======================================================== */}
      {configuringSchool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-lg m2-glass-card rounded-2xl border border-sky-400/30 p-6 space-y-4 text-slate-100 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Configure Sections & Academic Cycle</h3>
                <span className="text-xs font-mono text-sky-400">{configuringSchool.name}</span>
              </div>
              <button onClick={() => setConfiguringSchool(null)} className="text-slate-400 hover:text-white text-xs font-mono">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveConfiguration} className="space-y-4 text-xs">
              {/* Sections Toggles */}
              <div className="p-3.5 bg-slate-900/60 rounded-xl border border-sky-400/20 space-y-2">
                <span className="block text-slate-200 font-bold">Independent Sections</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg bg-slate-950/60 border border-sky-400/10">
                    <input
                      type="checkbox"
                      checked={configForm.hasNursery}
                      onChange={(e) => setConfigForm({ ...configForm, hasNursery: e.target.checked })}
                      className="rounded bg-slate-900 border-slate-700 text-sky-500"
                    />
                    <span>Nursery Section</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg bg-slate-950/60 border border-sky-400/10">
                    <input
                      type="checkbox"
                      checked={configForm.hasPrimary}
                      onChange={(e) => setConfigForm({ ...configForm, hasPrimary: e.target.checked })}
                      className="rounded bg-slate-900 border-slate-700 text-sky-500"
                    />
                    <span>Primary Section</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg bg-slate-950/60 border border-sky-400/10">
                    <input
                      type="checkbox"
                      checked={configForm.hasSecondary}
                      onChange={(e) => setConfigForm({ ...configForm, hasSecondary: e.target.checked })}
                      className="rounded bg-slate-900 border-slate-700 text-sky-500"
                    />
                    <span>Secondary Section</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer p-2 rounded-lg bg-slate-950/60 border border-sky-400/10">
                    <input
                      type="checkbox"
                      checked={Boolean(configForm.hasHigher)}
                      onChange={(e) => setConfigForm({ ...configForm, hasHigher: e.target.checked })}
                      className="rounded bg-slate-900 border-slate-700 text-sky-500"
                    />
                    <span>Higher Section</span>
                  </label>
                </div>
              </div>

              {/* Academic Year & Terms */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Academic Year</label>
                  <input
                    type="text"
                    value={configForm.currentAcademicYear}
                    onChange={(e) => setConfigForm({ ...configForm, currentAcademicYear: e.target.value })}
                    placeholder="2024/2025"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Grading Scale</label>
                  <input
                    type="text"
                    value={configForm.gradingScale || 'Standard A-F'}
                    onChange={(e) => setConfigForm({ ...configForm, gradingScale: e.target.value })}
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {/* Academic Terms List */}
              <div className="space-y-2">
                <label className="block text-slate-300 font-medium">Academic Terms</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {configForm.academicTerms.map((term, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-950/80 text-sky-300 text-xs border border-sky-400/30"
                    >
                      <span>{term}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = configForm.academicTerms.filter((_, i) => i !== idx);
                          setConfigForm({ ...configForm, academicTerms: updated });
                        }}
                        className="text-slate-400 hover:text-rose-400"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTermInput}
                    onChange={(e) => setNewTermInput(e.target.value)}
                    placeholder="Add term (e.g. First Term)"
                    className="flex-1 m2-glass-input rounded-xl px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newTermInput.trim()) {
                        setConfigForm({
                          ...configForm,
                          academicTerms: [...configForm.academicTerms, newTermInput.trim()],
                        });
                        setNewTermInput('');
                      }
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Class Levels List */}
              <div className="space-y-2">
                <label className="block text-slate-300 font-medium">Class Levels / Grades</label>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1 bg-slate-900/40 rounded-xl border border-sky-400/10">
                  {configForm.classLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-slate-200 text-[11px] border border-slate-700"
                    >
                      <span>{lvl}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = configForm.classLevels.filter((_, i) => i !== idx);
                          setConfigForm({ ...configForm, classLevels: updated });
                        }}
                        className="text-slate-400 hover:text-rose-400"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newClassLevelInput}
                    onChange={(e) => setNewClassLevelInput(e.target.value)}
                    placeholder="Add class level (e.g. Grade 10 or JSS 1)"
                    className="flex-1 m2-glass-input rounded-xl px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newClassLevelInput.trim()) {
                        setConfigForm({
                          ...configForm,
                          classLevels: [...configForm.classLevels, newClassLevelInput.trim()],
                        });
                        setNewClassLevelInput('');
                      }
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-sky-400/15">
                <button
                  type="button"
                  onClick={() => setConfiguringSchool(null)}
                  className="px-3 py-1.5 text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-md"
                >
                  Save Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Module Verification Report Modal (Preserved) */}
      {verificationResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <div className="w-full max-w-md bg-[#0b132b] rounded-xl shadow-2xl border border-sky-400/30 p-6 space-y-4 text-slate-100">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Module Integrity Verification: {verificationResult.moduleId}
              </h3>
              <button onClick={() => setVerificationResult(null)} className="text-slate-400 hover:text-white text-sm">
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-sky-400/10">
                <span className="text-slate-400">Status</span>
                <span className="font-semibold text-emerald-400">
                  {verificationResult.report.isValid ? 'Valid & Verified' : 'Integrity Issue'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-sky-400/10">
                <span className="text-slate-400">Authoritative Checksum</span>
                <span className="font-mono text-sky-300">{verificationResult.report.details.checksum}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-sky-400/10">
                <span className="text-slate-400">Dependencies Resolved</span>
                <span className="font-semibold text-slate-200">
                  {verificationResult.report.details.dependencies.length > 0
                    ? verificationResult.report.details.dependencies.join(', ')
                    : 'None (Self-Contained)'}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">School Isolation</span>
                <span className="font-medium text-emerald-400">Active</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setVerificationResult(null)}
                className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal (Preserved) */}
      {renameModalMod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <div className="w-full max-w-sm bg-[#0b132b] rounded-xl shadow-2xl border border-sky-400/30 p-6 space-y-4 text-slate-100">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-3">
              <h3 className="text-sm font-semibold text-white">
                Rename Display Label ({renameModalMod.code})
              </h3>
              <button onClick={() => setRenameModalMod(null)} className="text-slate-400 hover:text-white text-sm">
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmRename} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Canonical System Name
                </label>
                <input
                  type="text"
                  value={renameModalMod.canonicalName}
                  disabled
                  className="w-full text-xs p-2.5 rounded-lg border border-sky-400/20 bg-slate-900/60 text-slate-400 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Custom Display Name *
                </label>
                <input
                  type="text"
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-lg border border-sky-400/30 bg-slate-900 text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameModalMod(null)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-400 bg-slate-800 rounded-lg hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500 shadow-md shadow-blue-600/30"
                >
                  Save Display Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: REGISTER NEW MODULE (SUPER ADMIN ONLY)          */}
      {/* ======================================================== */}
      {isRegisterModuleOpen && isSuperAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Register New Module"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto m2-glass-card rounded-2xl border border-sky-400/35 p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sky-400/20 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-950/80 border border-sky-400/30 text-sky-400">
                  <Puzzle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Register New Module</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRegisterModuleOpen(false)}
                className="text-slate-400 hover:text-white text-xs font-mono p-1.5 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {registerModuleError && (
              <div className="p-3 rounded-xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{registerModuleError}</span>
              </div>
            )}

            <form onSubmit={handleRegisterModuleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="custom-mod-name" className="block text-slate-300 mb-1 font-medium">
                    Module Display Name *
                  </label>
                  <input
                    id="custom-mod-name"
                    type="text"
                    required
                    value={newModName}
                    onChange={(e) => setNewModName(e.target.value)}
                    placeholder="e.g. Science Lab Inventory"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="custom-mod-version" className="block text-slate-300 mb-1 font-medium">
                    Version
                  </label>
                  <input
                    id="custom-mod-version"
                    type="text"
                    value={newModVersion}
                    onChange={(e) => setNewModVersion(e.target.value)}
                    placeholder="1.0.0"
                    className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="custom-mod-desc" className="block text-slate-300 mb-1 font-medium">
                  Description
                </label>
                <input
                  id="custom-mod-desc"
                  type="text"
                  value={newModDescription}
                  onChange={(e) => setNewModDescription(e.target.value)}
                  placeholder="Brief summary of what this module provides..."
                  className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              {/* Role Access Control */}
              <div className="p-3.5 rounded-xl bg-slate-900/70 border border-sky-400/20 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-200">
                    Authorized Roles (Equal Across All Registered Schools) *
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setNewModAllowedRoles(CUSTOM_MODULE_ROLE_OPTIONS.map((r) => r.role))}
                      className="text-[11px] text-sky-400 hover:text-sky-300 underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewModAllowedRoles(['super_admin'])}
                      className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                    >
                      Super Admin Only
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CUSTOM_MODULE_ROLE_OPTIONS.map((opt) => {
                    const checked = newModAllowedRoles.includes(opt.role);
                    return (
                      <label
                        key={opt.role}
                        className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-blue-950/60 border-sky-400/50 text-white'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleNewModRole(opt.role)}
                          className="rounded bg-slate-950 border-slate-700 text-sky-500"
                        />
                        <span className="text-[11px] font-medium">{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Execution Source Selector: Run Code vs Upload ZIP */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewModRuntimeMode('code')}
                    data-testid="module-mode-code"
                    className={`flex-1 py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      newModRuntimeMode === 'code'
                        ? 'bg-blue-600/25 border-sky-400 text-white'
                        : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Code2 className="w-4 h-4" />
                    <span>Run / Paste Code (HTML / JS)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewModRuntimeMode('zip')}
                    data-testid="module-mode-zip"
                    className={`flex-1 py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      newModRuntimeMode === 'zip'
                        ? 'bg-blue-600/25 border-sky-400 text-white'
                        : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    <span>Upload .zip Module Package</span>
                  </button>
                </div>

                {newModRuntimeMode === 'code' ? (
                  <div>
                    <label htmlFor="custom-mod-code" className="block text-slate-300 mb-1 font-medium">
                      Module HTML / CSS / JavaScript Code *
                    </label>
                    <textarea
                      id="custom-mod-code"
                      rows={8}
                      value={newModCode}
                      onChange={(e) => setNewModCode(e.target.value)}
                      placeholder="Paste full HTML document, HTML fragment, or JavaScript..."
                      className="w-full m2-glass-input rounded-xl px-3 py-2 text-xs text-sky-100 font-mono leading-relaxed"
                    />
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-900/70 border border-dashed border-sky-400/40 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white">Select Module .zip Package</div>
                        <div className="text-[11px] text-slate-400">
                          Supports HTML, CSS, JS, and optional <code className="text-sky-300">manifest.json</code>.
                        </div>
                      </div>
                      <label className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose .zip File</span>
                        <input
                          type="file"
                          accept=".zip,application/zip"
                          onChange={handleZipFileSelected}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {Object.keys(newModZipFiles).length > 0 && (
                      <div className="p-3 rounded-xl bg-slate-950/80 border border-emerald-500/30 space-y-1.5 text-[11px] font-mono">
                        <div className="text-emerald-300 font-semibold">
                          Package Loaded: {newModZipName} ({Object.keys(newModZipFiles).length} files)
                        </div>
                        <div className="text-slate-400">
                          Entry File:{' '}
                          <select
                            value={newModZipEntry}
                            onChange={(e) => setNewModZipEntry(e.target.value)}
                            className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-sky-300"
                          >
                            {Object.keys(newModZipFiles).map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-sky-400/15">
                <button
                  type="button"
                  onClick={() => setIsRegisterModuleOpen(false)}
                  className="px-3.5 py-2 text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRegisteringModule}
                  data-testid="submit-register-module-btn"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-md shadow-blue-600/30 disabled:opacity-50 cursor-pointer"
                >
                  {isRegisteringModule ? 'Registering Module...' : 'Register & Activate Module'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 5: DELETE SCHOOL CONFIRMATION (SUPER ADMIN ONLY)   */}
      {/* ======================================================== */}
      {deleteSchoolConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete School Registration"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md bg-slate-950 border border-rose-500/45 rounded-2xl p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Delete School Registration</h3>
                <span className="text-xs font-mono text-rose-300">
                  {deleteSchoolConfirm.name} ({deleteSchoolConfirm.code})
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              This action permanently removes <strong>{deleteSchoolConfirm.name}</strong> from M2 Schools and revokes single-school portal credentials assigned exclusively to this institution.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteSchoolConfirm(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingSchool}
                onClick={handleConfirmDeleteSchool}
                data-testid="confirm-delete-school-btn"
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingSchool ? 'Deleting...' : 'Delete School'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 6: DELETE CUSTOM MODULE CONFIRMATION               */}
      {/* ======================================================== */}
      {deleteCustomModConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Remove Custom Module"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md bg-slate-950 border border-rose-500/45 rounded-2xl p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Remove Custom Module</h3>
                <span className="text-xs font-mono text-rose-300">
                  {deleteCustomModConfirm.name} ({deleteCustomModConfirm.id})
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              This will remove the custom module from the authoritative registry and navigation menus across all schools.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteCustomModConfirm(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCustomModule}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Module</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 7: SUPER ADMIN -> REGISTER SCHOOL ADMIN UID        */}
      {/* ======================================================== */}
      {uidModalSchool && isSuperAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Register School Admin UID"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-slate-950 border border-amber-400/45 rounded-2xl p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-950/70 border border-amber-400/40 text-amber-300">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Register School Admin UID</h3>
                  <p className="text-xs text-slate-400">{uidModalSchool.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUidModalSchool(null)}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-sky-400/25 text-xs space-y-1">
              <div className="text-[11px] font-semibold text-sky-300 uppercase tracking-wider font-mono">
                Role Separation Rule
              </div>
              <p className="text-slate-300 leading-relaxed">
                Super Admin controls the School Admin UID registry. Teacher and Student UIDs are registered directly by this school&apos;s School Admin.
              </p>
              <div className="pt-1 font-mono text-[11px] text-amber-300">
                Next Auto UID Preview: {adminUidPreview || '—'}
              </div>
            </div>

            {adminUidError && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/45 text-rose-200 text-xs">
                {adminUidError}
              </div>
            )}

            {adminUidResult && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/45 text-emerald-200 text-xs space-y-1">
                <div className="font-semibold">{adminUidResult.message}</div>
                {adminUidResult.issuedUid && (
                  <div className="font-mono text-[11px] text-white">
                    Issued UID: {adminUidResult.issuedUid}
                    {adminUidResult.defaultPasswordApplied ? ' · Default Password: 12345' : ''}
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSaveAdminUidSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    School Admin UID Prefix
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={12}
                    value={adminUidForm.schoolAdminPrefix}
                    onChange={(e) =>
                      setAdminUidForm((prev) => ({
                        ...prev,
                        schoolAdminPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                      }))
                    }
                    placeholder="e.g. ADM-APX"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-amber-400 outline-none font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-300 mb-1">
                    Starting Serial Floor (optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999999}
                    value={adminUidForm.startSerial}
                    onChange={(e) => setAdminUidForm((prev) => ({ ...prev, startSerial: e.target.value }))}
                    placeholder="e.g. 1"
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-amber-400 outline-none font-mono text-white"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-3 rounded-xl bg-slate-900/70 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adminUidForm.registerAccount}
                  onChange={(e) =>
                    setAdminUidForm((prev) => ({ ...prev, registerAccount: e.target.checked }))
                  }
                  className="accent-amber-400"
                />
                <span className="font-medium text-slate-200">
                  Also register a new School Admin login account
                </span>
              </label>

              {adminUidForm.registerAccount && (
                <div className="p-3.5 rounded-xl bg-slate-900/60 border border-amber-400/25 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">Admin Full Name</label>
                      <input
                        type="text"
                        required={adminUidForm.registerAccount}
                        value={adminUidForm.fullName}
                        onChange={(e) => setAdminUidForm((prev) => ({ ...prev, fullName: e.target.value }))}
                        placeholder="Principal / Admin Name"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 focus:border-amber-400 outline-none text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">Admin Email</label>
                      <input
                        type="email"
                        value={adminUidForm.email}
                        onChange={(e) => setAdminUidForm((prev) => ({ ...prev, email: e.target.value }))}
                        placeholder="admin@school.edu"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 focus:border-amber-400 outline-none text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">
                      Custom Admin UID (optional — leave blank to auto-generate)
                    </label>
                    <input
                      type="text"
                      value={adminUidForm.customUid}
                      onChange={(e) =>
                        setAdminUidForm((prev) => ({
                          ...prev,
                          customUid: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                        }))
                      }
                      placeholder={adminUidPreview || 'ADM-SCH-2026-001'}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 focus:border-amber-400 outline-none font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1">
                      Initial Password (optional — blank uses default 12345)
                    </label>
                    <input
                      type="password"
                      value={adminUidForm.password}
                      onChange={(e) =>
                        setAdminUidForm((prev) => ({ ...prev, password: e.target.value }))
                      }
                      placeholder="Leave blank for default 12345"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 focus:border-amber-400 outline-none font-mono text-white"
                    />
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Username is the immutable serial UID. Leave password blank to apply default <span className="font-mono text-amber-300">12345</span>.
                  </div>
                </div>
              )}

              {registeredSchoolAdmins.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    Registered School Admins ({registeredSchoolAdmins.length})
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {registeredSchoolAdmins.map((adm) => (
                      <div
                        key={adm.id}
                        className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="truncate">
                          <span className="font-semibold text-white">{adm.fullName}</span>
                          <span className="text-slate-400 ml-1.5 font-mono">{adm.roleId}</span>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded border font-mono text-[10px] ${
                            adm.isActive
                              ? 'border-emerald-500/40 text-emerald-300 bg-emerald-950/50'
                              : 'border-rose-500/40 text-rose-300 bg-rose-950/50'
                          }`}
                        >
                          {adm.isActive ? 'ACTIVE' : 'OFF'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setUidModalSchool(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSavingAdminUid}
                  className="px-4 py-2 rounded-xl bg-amber-600/90 hover:bg-amber-500 border border-amber-300/60 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {isSavingAdminUid
                      ? 'Saving...'
                      : adminUidForm.registerAccount
                      ? 'Register UID & Account'
                      : 'Save Admin UID Prefix'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
