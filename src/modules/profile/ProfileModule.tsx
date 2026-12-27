/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-12: Profile Module
 * Self-service profile creation & editing for every logged-in role
 * (Full Name, Profile Picture, Email, Phone Number, Role-Specific ID),
 * plus Super Admin Profile Module Monitor directory.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer, useNestedTabBack, useScreenBackGuard } from '../../hooks/useGlobalBackHandler';
import { getRoleSkinTheme } from '../../core/theme-skins';
import { useAppLanguage } from '../../core/i18n';
import { UserProfileRecord, UserRole } from '../../core/types';
import {
  MasterConsentState,
  MasterTrackingConsentEngine,
} from '../../core/master-tracking-consent';
import {
  canRoleChangeOwnPassword,
  DEFAULT_INITIAL_PASSWORD,
} from '../../core/identity-engine';
import {
  UserCircle,
  Camera,
  Trash2,
  Save,
  CheckCircle2,
  Mail,
  Phone,
  IdCard,
  Building2,
  ShieldCheck,
  Search,
  Users,
  Clock,
  AlertCircle,
  RefreshCw,
  MapPin,
  Crosshair,
  ShieldAlert,
  Edit2,
  X,
  Globe,
  Lock,
  KeyRound,
  RotateCcw,
  Landmark,
  Languages,
} from 'lucide-react';

type ProfileTab = 'my-profile' | 'monitor';

async function resizeImageToDataUrl(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const targetW = Math.max(1, Math.round(img.width * ratio));
        const targetH = Math.max(1, Math.round(img.height * ratio));
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable for image processing.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function getRoleIdMeta(role: UserRole): {
  field: 'staffId' | 'admissionNumber' | 'schoolId';
  label: string;
  placeholder: string;
  helper: string;
} {
  if (role === 'student') {
    return {
      field: 'admissionNumber',
      label: 'Student Admission No',
      placeholder: 'e.g. AAH-2024-001',
      helper: 'Your official student admission number',
    };
  }
  if (role === 'school_admin') {
    return {
      field: 'schoolId',
      label: 'School ID',
      placeholder: 'e.g. SCH-AAH-001',
      helper: 'Institutional school identifier',
    };
  }
  if (role === 'super_admin') {
    return {
      field: 'staffId',
      label: 'Super Admin ID',
      placeholder: 'e.g. M2-SUPER-01',
      helper: 'Platform authority identifier',
    };
  }
  return {
    field: 'staffId',
    label: role === 'teacher' || role === 'head_teacher' ? 'Teacher ID No' : 'Staff ID No',
    placeholder: 'e.g. TCH-AAH-01',
    helper: 'Faculty / staff identification number',
  };
}

function formatRoleLabel(role: UserRole): string {
  return role
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const ProfileModule: React.FC = () => {
  const { core, userSession, activeTenant, tenants, profileEngine } = useM2Core();
  const { language, setLanguage } = useAppLanguage();
  const roleSkin = getRoleSkinTheme(userSession?.role);
  const isSuperAdmin = userSession?.role === 'super_admin';
  const canChangeOwnPwd = canRoleChangeOwnPassword(userSession?.role);

  const [activeTab, setActiveTab] = useState<ProfileTab>('my-profile');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roleIdValue, setRoleIdValue] = useState('');
  const [department, setDepartment] = useState('');
  const [bio, setBio] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [isCreated, setIsCreated] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>('');
  const isStaffRole = Boolean(userSession && userSession.role !== 'student');

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Inline Password Change State (Super Admin & School Admin only)
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const consentEngine = MasterTrackingConsentEngine.getInstance();
  const [trackingConsent, setTrackingConsent] = useState<MasterConsentState>(() =>
    consentEngine.getState()
  );

  useEffect(() => {
    setTrackingConsent(consentEngine.getState());
    const unsub = consentEngine.subscribe(setTrackingConsent);
    consentEngine.checkBrowserPermissionState();
    return () => unsub();
  }, [consentEngine]);

  // Super Admin Monitor State
  const [monitorVersion, setMonitorVersion] = useState(0);
  const [serverMonitorData, setServerMonitorData] = useState<{
    profiles: UserProfileRecord[];
    stats: {
      totalUsers: number;
      completedProfiles: number;
      pendingProfiles: number;
    };
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [schoolFilter, setSchoolFilter] = useState<string>('ALL');
  const [fatherAddressDraft, setFatherAddressDraft] = useState<string>(
    () => consentEngine.getState().fatherTrackingApiAddress || ''
  );

  // Super Admin Monitor Account Edit / Delete Modal State
  const [editingMonitorAccount, setEditingMonitorAccount] = useState<UserProfileRecord | null>(null);
  const [monitorEditForm, setMonitorEditForm] = useState<{
    fullName: string;
    email: string;
    phone: string;
    role: UserRole;
    tenantId: string;
    isActive: boolean;
    department: string;
  }>({
    fullName: '',
    email: '',
    phone: '',
    role: 'teacher',
    tenantId: 'apex-high',
    isActive: true,
    department: '',
  });
  const [monitorActionBusy, setMonitorActionBusy] = useState(false);
  const [deletingMonitorAccount, setDeletingMonitorAccount] = useState<UserProfileRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useNestedTabBack<ProfileTab>({
    moduleId: 'MOD-12',
    activeTab,
    setActiveTab,
    getTabLabel: (t) => (t === 'monitor' ? 'Profile Monitor' : 'My Profile'),
  });

  useBackLayer({
    id: 'mod12-monitor-edit-modal',
    priority: 'modal',
    isOpen: Boolean(editingMonitorAccount),
    onClose: () => setEditingMonitorAccount(null),
    label: 'Edit Account',
    isDirty: () =>
      Boolean(
        editingMonitorAccount &&
          (monitorEditForm.fullName !== (editingMonitorAccount.fullName || '') ||
            monitorEditForm.email !== (editingMonitorAccount.email || '') ||
            monitorEditForm.phone !== (editingMonitorAccount.phone || ''))
      ) && !monitorActionBusy,
    isTransactionPending: () => monitorActionBusy,
  });

  useBackLayer({
    id: 'mod12-monitor-delete-modal',
    priority: 'modal',
    isOpen: Boolean(deletingMonitorAccount),
    onClose: () => setDeletingMonitorAccount(null),
    label: 'Delete Account',
    isTransactionPending: () => monitorActionBusy,
  });

  useScreenBackGuard({
    moduleId: 'MOD-12',
    isTransactionPending: () => isSaving || isUpdatingPassword,
  });

  const roleIdMeta = useMemo(
    () => getRoleIdMeta(userSession?.role || 'student'),
    [userSession?.role]
  );

  // Load current user's profile and subscribe to updates
  useEffect(() => {
    if (!userSession) return;

    const syncProfile = () => {
      const rec = profileEngine.getProfile(userSession, activeTenant);
      setFullName(rec.fullName || '');
      setEmail(rec.email || '');
      setPhone(rec.phone || '');
      setDepartment(rec.department || '');
      setBio(rec.bio || '');
      setBankName(rec.bankName || '');
      setBankAccountNumber(rec.bankAccountNumber || '');
      setBankAccountName(rec.bankAccountName || '');
      setAvatarUrl(rec.avatarUrl || '');
      setIsCreated(rec.isProfileCreated);
      setLastUpdatedAt(rec.updatedAt || '');

      if (roleIdMeta.field === 'admissionNumber') {
        setRoleIdValue(rec.admissionNumber || '');
      } else if (roleIdMeta.field === 'schoolId') {
        setRoleIdValue(rec.schoolId || activeTenant.code || '');
      } else {
        setRoleIdValue(rec.staffId || '');
      }
      setMonitorVersion((v) => v + 1);
    };

    syncProfile();

    // Hydrate latest server profile (ensures saved bank details persist across reloads)
    let cancelled = false;
    fetch('/api/profile/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.profile) return;
        const srv = data.profile;
        if (typeof srv.fullName === 'string' && srv.fullName.trim()) setFullName(srv.fullName);
        if (typeof srv.email === 'string' && srv.email.trim()) setEmail(srv.email);
        if (typeof srv.phone === 'string') setPhone(srv.phone);
        if (typeof srv.department === 'string') setDepartment(srv.department);
        if (typeof srv.bio === 'string') setBio(srv.bio);
        if (userSession.role !== 'student') {
          if (typeof srv.bankName === 'string') setBankName(srv.bankName);
          if (typeof srv.bankAccountNumber === 'string') setBankAccountNumber(srv.bankAccountNumber);
          if (typeof srv.bankAccountName === 'string') setBankAccountName(srv.bankAccountName);
        }
        if (typeof srv.avatarUrl === 'string' && srv.avatarUrl) setAvatarUrl(srv.avatarUrl);
        if (typeof srv.updatedAt === 'string' && srv.updatedAt) setLastUpdatedAt(srv.updatedAt);
      })
      .catch(() => {
        // Keep local profile state when offline
      });

    const unsub = profileEngine.subscribe(syncProfile);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [userSession?.id, userSession?.role, activeTenant.id, profileEngine, roleIdMeta.field]);

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', text: 'Please select a valid image file (PNG, JPG, or WEBP).' });
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file, 256);
      setAvatarUrl(dataUrl);
      setFeedback({ type: 'success', text: 'Profile picture loaded. Click Save Profile to apply changes.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to process image file.' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userSession) return;

    setFeedback(null);
    setIsSaving(true);
    try {
      const payload = {
        fullName,
        email,
        phone,
        avatarUrl,
        department,
        bio,
        ...(isStaffRole
          ? {
              bankName: bankName.trim(),
              bankAccountNumber: bankAccountNumber.trim(),
              bankAccountName: bankAccountName.trim(),
            }
          : {}),
      };

      const saved = await profileEngine.saveProfile(userSession, payload, activeTenant);
      setIsCreated(saved.isProfileCreated);
      setLastUpdatedAt(saved.updatedAt);
      setFeedback({
        type: 'success',
        text: isCreated
          ? 'Your profile has been updated across all modules.'
          : 'Your profile has been created successfully.',
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Unable to save profile changes.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userSession || !canChangeOwnPwd) return;
    setFeedback(null);

    if (newPasswordInput.length < 5) {
      setFeedback({ type: 'error', text: 'New password must be at least 5 characters long.' });
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await core.authEngine.changePassword(currentPasswordInput, newPasswordInput);
      if (res.success) {
        setCurrentPasswordInput('');
        setNewPasswordInput('');
        setConfirmPasswordInput('');
        setFeedback({ type: 'success', text: 'Password updated successfully.' });
      } else {
        setFeedback({ type: 'error', text: res.error || 'Failed to update password.' });
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  useEffect(() => {
    if (!isSuperAdmin || !userSession) return;
    let cancelled = false;
    fetch('/api/profile/directory', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.success || !Array.isArray(data.profiles)) return;
        const profiles = data.profiles as UserProfileRecord[];
        const totalUsers = typeof data.totalUsers === 'number' ? data.totalUsers : profiles.length;
        const completedProfiles =
          typeof data.completedProfiles === 'number'
            ? data.completedProfiles
            : profiles.filter((p) => p.isProfileCreated).length;
        setServerMonitorData({
          profiles,
          stats: {
            totalUsers,
            completedProfiles,
            pendingProfiles: Math.max(0, totalUsers - completedProfiles),
          },
        });
      })
      .catch(() => {
        // Keep local fallback when offline
      });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, userSession?.id, monitorVersion]);

  const superAdminMonitorData = useMemo(() => {
    if (!isSuperAdmin || !userSession) return null;
    if (serverMonitorData) return serverMonitorData;
    try {
      return profileEngine.getAllProfilesForSuperAdmin(userSession);
    } catch {
      return null;
    }
  }, [isSuperAdmin, userSession, profileEngine, monitorVersion, serverMonitorData]);

  const filteredMonitorProfiles = useMemo(() => {
    if (!superAdminMonitorData) return [];
    const q = searchQuery.trim().toLowerCase();
    return superAdminMonitorData.profiles.filter((p) => {
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (schoolFilter !== 'ALL' && p.tenantId !== schoolFilter) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.staffId || '').toLowerCase().includes(q) ||
        (p.admissionNumber || '').toLowerCase().includes(q) ||
        (p.schoolId || '').toLowerCase().includes(q)
      );
    });
  }, [superAdminMonitorData, searchQuery, roleFilter, schoolFilter]);

  const handleOpenEditMonitor = (p: UserProfileRecord) => {
    setEditingMonitorAccount(p);
    setMonitorEditForm({
      fullName: p.fullName || '',
      email: p.email || '',
      phone: p.phone || '',
      role: p.role,
      tenantId: p.tenantId || 'apex-high',
      isActive: p.isActive !== false,
      department: p.department || '',
    });
    setFeedback(null);
  };

  const handleSaveMonitorAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMonitorAccount || !userSession) return;
    setMonitorActionBusy(true);
    setFeedback(null);
    try {
      const updated = await profileEngine.updateMonitoredAccount(
        editingMonitorAccount.userId,
        monitorEditForm,
        userSession
      );
      setEditingMonitorAccount(null);
      setMonitorVersion((v) => v + 1);
      setFeedback({
        type: 'success',
        text: `Monitor account "${updated.fullName}" updated successfully.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Failed to update monitor account.',
      });
    } finally {
      setMonitorActionBusy(false);
    }
  };

  const handleConfirmDeleteMonitor = async () => {
    if (!deletingMonitorAccount || !userSession) return;
    setMonitorActionBusy(true);
    setFeedback(null);
    try {
      await profileEngine.deleteMonitoredAccount(deletingMonitorAccount.userId, userSession);
      const removedName = deletingMonitorAccount.fullName;
      setDeletingMonitorAccount(null);
      setMonitorVersion((v) => v + 1);
      setFeedback({
        type: 'success',
        text: `Monitor account "${removedName}" has been deleted.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Failed to delete monitor account.',
      });
    } finally {
      setMonitorActionBusy(false);
    }
  };

  const handleResetMonitorAccountPassword = async () => {
    if (!editingMonitorAccount || !userSession || !isSuperAdmin) return;
    setMonitorActionBusy(true);
    setFeedback(null);
    try {
      const res = await core.authEngine.resetUserPasswordByAdmin(editingMonitorAccount.userId);
      if (res.success) {
        setFeedback({
          type: 'success',
          text:
            res.message ||
            `Password for "${editingMonitorAccount.fullName}" (@${editingMonitorAccount.username}) reset to default (${DEFAULT_INITIAL_PASSWORD}).`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: res.error || 'Failed to reset user password.',
        });
      }
    } finally {
      setMonitorActionBusy(false);
    }
  };

  if (!userSession) return null;

  const initials = (fullName || userSession.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="space-y-6 m2-auto-fit-page">
      {/* Header Banner */}
      <div className="m2-glass-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={fullName || userSession.fullName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border-2 border-sky-400/50 shadow-[0_6px_18px_rgba(0,0,0,0.7)] shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-slate-900/90 border-2 border-sky-400/40 flex items-center justify-center text-white font-bold text-base shadow-[0_6px_18px_rgba(0,0,0,0.7)] shrink-0">
              {initials || <UserCircle className="w-6 h-6 text-sky-400" />}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight truncate">
              {isCreated ? 'My Profile' : 'Create Your Profile'}
            </h2>
            <p className="text-xs text-slate-400 truncate mt-0.5">
              {formatRoleLabel(userSession.role)} · {activeTenant.name}
            </p>
          </div>
        </div>

        {/* Super Admin Dual View Switcher */}
        {isSuperAdmin && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab('my-profile')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border-2 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'my-profile'
                  ? `${roleSkin.activeModuleClass} text-white`
                  : 'bg-slate-950/75 border-slate-700/80 text-slate-300 hover:text-white'
              }`}
            >
              <UserCircle className="w-3.5 h-3.5" />
              My Profile
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('monitor')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border-2 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'monitor'
                  ? `${roleSkin.activeModuleClass} text-white`
                  : 'bg-slate-950/75 border-slate-700/80 text-slate-300 hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Monitor
            </button>
          </div>
        )}
      </div>

      {/* Feedback Message */}
      {feedback && (
        <div
          className={`rounded-xl p-3.5 border-2 text-xs font-medium flex items-center gap-2.5 shadow-[0_10px_24px_rgba(0,0,0,0.75)] ${
            feedback.type === 'success'
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: SELF-SERVICE PROFILE CREATE / UPDATE FORM */}
      {activeTab === 'my-profile' && (
        <>
        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Avatar Card */}
          <div className="m2-glass-card rounded-2xl p-5 flex flex-col items-center text-center space-y-4">
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName || userSession.fullName}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl object-cover border-2 border-sky-400/55 shadow-[0_14px_34px_rgba(0,0,0,0.85)]"
                />
              ) : (
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-slate-950/85 border-2 border-sky-400/45 flex items-center justify-center text-3xl font-bold text-white shadow-[0_14px_34px_rgba(0,0,0,0.85)]">
                  {initials || 'M2'}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`absolute -bottom-2 -right-2 p-2.5 rounded-xl border-2 text-white shadow-lg cursor-pointer ${roleSkin.activeModuleClass}`}
                title="Upload profile picture"
                aria-label="Upload profile picture"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarSelected}
              className="hidden"
            />

            <div className="space-y-1 min-w-0 w-full">
              <div className="text-sm font-bold text-white truncate">
                {fullName || userSession.fullName}
              </div>
              <div className="text-xs text-slate-400 truncate">{email || userSession.email}</div>
              <div className="text-[11px] font-mono text-sky-300 pt-1">
                {roleIdMeta.label}: {roleIdValue || 'Not set'}
              </div>
            </div>

            <div className="flex items-center gap-2 w-full justify-center pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border-2 border-slate-600/80 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer shadow-[0_6px_16px_rgba(0,0,0,0.6)]"
              >
                <Camera className="w-3.5 h-3.5 text-sky-400" />
                Upload Photo
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl('')}
                  className="px-3 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900/80 border-2 border-rose-500/45 text-xs font-medium text-rose-200 flex items-center gap-1.5 cursor-pointer shadow-[0_6px_16px_rgba(0,0,0,0.6)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>

            <div className="w-full pt-3 border-t-2 border-slate-800/80 text-[11px] text-slate-400 space-y-1">
              <div className="flex items-center justify-between">
                <span>Profile Status:</span>
                <span className={isCreated ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                  {isCreated ? 'Complete' : 'Needs Setup'}
                </span>
              </div>
              {lastUpdatedAt && (
                <div className="flex items-center justify-between">
                  <span>Last Updated:</span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    {new Date(lastUpdatedAt).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Form Fields Card */}
          <div className="lg:col-span-2 m2-glass-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="border-b-2 border-slate-800/80 pb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold text-white">
                Personal &amp; Institutional Details
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name */}
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <UserCircle className="w-3.5 h-3.5 text-sky-400" />
                  Full Name <span className="text-rose-400">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </label>

              {/* Role-Specific ID (Immutable Generated Role ID / Username) */}
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <IdCard className="w-3.5 h-3.5 text-sky-400" />
                  {roleIdMeta.label}
                  <Lock className="w-3 h-3 text-slate-400" />
                </span>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={roleIdValue || userSession.username}
                  placeholder={roleIdMeta.placeholder}
                  className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono text-sky-200 opacity-85 cursor-not-allowed focus:outline-none"
                />
              </label>

              {/* Email */}
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-sky-400" />
                  Email Address <span className="text-rose-400">*</span>
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.edu"
                  className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </label>

              {/* Phone Number */}
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-sky-400" />
                  Phone Number
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +234 800 000 0000"
                  className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono focus:outline-none"
                />
              </label>

              {/* Department / Unit */}
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-sky-400" />
                  Department / Class Stream
                </span>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Sciences / SS 2A"
                  className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </label>

              {/* Assigned School Read-Only Context */}
              <label className="space-y-1.5 block">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-sky-400" />
                  Assigned School
                </span>
                <input
                  type="text"
                  readOnly
                  value={`${activeTenant.name} (${activeTenant.code})`}
                  className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-300 opacity-85 cursor-not-allowed focus:outline-none"
                />
              </label>
            </div>

            {/* Bio */}
            <label className="space-y-1.5 block">
              <span className="text-xs font-semibold text-slate-200">Short Bio / Notes</span>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Brief academic bio, subjects taught, or office contact notes..."
                className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none resize-none"
              />
            </label>

            {/* Bank Account Details (Staff Only — Syncs to School Admin Payroll Sheet) */}
            {isStaffRole && (
              <div className="pt-4 border-t-2 border-slate-800/80 space-y-3">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-white">
                      Bank Account Details (For Payroll)
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Visible only to you and your School Administrator for salary payroll preparation.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-semibold text-slate-200">Bank Name</span>
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="e.g. First Bank / GTBank"
                      maxLength={120}
                      className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-semibold text-slate-200">Account Number</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={bankAccountNumber}
                      onChange={(e) =>
                        setBankAccountNumber(e.target.value.replace(/[^\dA-Za-z\s-]/g, ''))
                      }
                      placeholder="e.g. 0123456789"
                      maxLength={34}
                      className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-semibold text-slate-200">Account Name (Optional)</span>
                    <input
                      type="text"
                      value={bankAccountName}
                      onChange={(e) => setBankAccountName(e.target.value)}
                      placeholder="Defaults to your full name"
                      maxLength={120}
                      className="m2-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t-2 border-slate-800/80">
              <button
                type="submit"
                disabled={isSaving}
                className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white border-2 flex items-center gap-2 cursor-pointer transition-all shadow-[0_10px_24px_rgba(0,0,0,0.75)] disabled:opacity-60 ${roleSkin.activeModuleClass}`}
              >
                <Save className="w-4 h-4" />
                {isSaving
                  ? 'Saving Profile...'
                  : isCreated
                  ? 'Update Profile'
                  : 'Create Profile'}
              </button>
            </div>
          </div>
        </form>

          {/* Language Preference Card (English / Hausa) — available to all roles */}
          <div
            data-testid="profile-language-card"
            className="m2-glass-card rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-slate-800/80 pb-3">
              <div className="flex items-center gap-2.5">
                <Languages className="w-5 h-5 text-sky-400 shrink-0" />
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    {language === 'ha' ? 'Harshe (Language)' : 'Language Preference'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {language === 'ha'
                      ? 'Zaɓi harshen da kake so a cikin asusunka'
                      : 'Choose your preferred interface language (English / Hausa)'}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-950/75 border border-slate-700 text-[11px] font-mono font-bold text-sky-300 uppercase self-start sm:self-auto">
                {language === 'ha' ? 'HA · Hausa' : 'EN · English'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-md">
              <button
                type="button"
                data-testid="profile-lang-en"
                onClick={() => setLanguage('en')}
                className={`px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  language === 'en'
                    ? `${roleSkin.activeModuleClass} text-white shadow-[0_8px_20px_rgba(0,0,0,0.65)]`
                    : 'bg-slate-950/70 hover:bg-slate-900 border-slate-700/80 text-slate-300 hover:text-white'
                }`}
              >
                <span className="font-mono text-[11px] opacity-80">EN</span>
                <span>English</span>
                {language === 'en' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              </button>
              <button
                type="button"
                data-testid="profile-lang-ha"
                onClick={() => setLanguage('ha')}
                className={`px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  language === 'ha'
                    ? `${roleSkin.activeModuleClass} text-white shadow-[0_8px_20px_rgba(0,0,0,0.65)]`
                    : 'bg-slate-950/70 hover:bg-slate-900 border-slate-700/80 text-slate-300 hover:text-white'
                }`}
              >
                <span className="font-mono text-[11px] opacity-80">HA</span>
                <span>Hausa</span>
                {language === 'ha' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              </button>
            </div>
          </div>

          {/* Password & Username Identity Security Card */}
          <div className="m2-glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-slate-800/80 pb-3">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-sky-400 shrink-0" />
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    Password &amp; Identity Security
                  </h3>
                  <p className="text-xs text-slate-400">
                    Username: <span className="font-mono text-sky-300 font-semibold">{userSession.username}</span>
                  </p>
                </div>
              </div>
            </div>

            {canChangeOwnPwd ? (
              <form onSubmit={handleChangeOwnPassword} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
                <div>
                  <label htmlFor="profile-current-password" className="block text-slate-300 font-medium mb-1">
                    Current Password
                  </label>
                  <input
                    id="profile-current-password"
                    type="password"
                    required
                    value={currentPasswordInput}
                    onChange={(e) => setCurrentPasswordInput(e.target.value)}
                    placeholder="Current password"
                    className="m2-glass-input w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-new-password" className="block text-slate-300 font-medium mb-1">
                    New Password
                  </label>
                  <input
                    id="profile-new-password"
                    type="password"
                    required
                    minLength={5}
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder="At least 5 chars"
                    className="m2-glass-input w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="profile-confirm-password" className="block text-slate-300 font-medium mb-1">
                    Confirm Password
                  </label>
                  <input
                    id="profile-confirm-password"
                    type="password"
                    required
                    minLength={5}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Repeat new password"
                    className="m2-glass-input w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isUpdatingPassword}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{isUpdatingPassword ? 'Updating...' : 'Update Password'}</span>
                </button>
              </form>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 text-xs text-slate-300 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  Contact your School Administrator to reset your password.
                </div>
              </div>
            )}
          </div>

          {/* M2 AI Master Tracking & Father API Permission (SUPER ADMIN EXCLUSIVE) */}
          {isSuperAdmin && (
            <div className="m2-glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-slate-800/80">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border-2 border-sky-400/50 flex items-center justify-center text-sky-400 shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-white">
                      M2 AI Master Tracking &amp; Father API Setup
                    </h3>
                  </div>
                </div>

                {trackingConsent.consentStatus === 'granted' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Authorized</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 shrink-0">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{trackingConsent.consentStatus === 'denied' ? 'Revoked' : 'Not Configured'}</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950/75 border-2 border-slate-800 space-y-1">
                  <div className="text-slate-400">Child App</div>
                  <div className="font-mono font-semibold text-white">M2 Schools</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/75 border-2 border-slate-800 space-y-1">
                  <div className="text-slate-400">Father API Address</div>
                  <div className="font-mono text-sky-300 font-semibold truncate">
                    {trackingConsent.fatherTrackingApiAddress || 'Not configured'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/75 border-2 border-slate-800 space-y-1">
                  <div className="text-slate-400">Live Device Coordinates</div>
                  <div className="font-mono tabular-nums text-emerald-300 font-semibold">
                    {trackingConsent.allowLocation && typeof trackingConsent.latitude === 'number'
                      ? `${trackingConsent.latitude.toFixed(4)}°, ${trackingConsent.longitude?.toFixed(4)}°`
                      : 'Optional / Not shared'}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <label htmlFor="profile-father-api-address" className="block font-medium text-slate-300">
                  Father API Tracking Address
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Globe className="w-4 h-4 text-sky-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-father-api-address"
                      type="text"
                      value={fatherAddressDraft}
                      onChange={(e) => setFatherAddressDraft(e.target.value)}
                      placeholder="https://master.m2.ai/api/father/monitor"
                      className="m2-glass-input w-full rounded-xl pl-9 pr-3 py-2 text-xs font-mono focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await consentEngine.saveFatherTrackingAddressOnly(
                        fatherAddressDraft,
                        userSession,
                        'MOD-12 Profile'
                      );
                      setFeedback(
                        res.success
                          ? { type: 'success', text: 'Father API Tracking Address saved and synced.' }
                          : { type: 'error', text: res.error || 'Enter a valid Father API Tracking Address.' }
                      );
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 border border-sky-400/50 cursor-pointer whitespace-nowrap"
                  >
                    Save Father API Address
                  </button>
                </div>
              </div>

              {trackingConsent.lastError && (
                <div className="p-3 rounded-xl bg-amber-950/60 border-2 border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{trackingConsent.lastError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={trackingConsent.isRequesting}
                  onClick={() =>
                    consentEngine.requestTrackingAndLocationPermission({
                      trigger: 'manual',
                      allowLocation: true,
                      allowOperationalTelemetry: true,
                      fatherTrackingApiAddress: fatherAddressDraft || undefined,
                      session: userSession,
                      activeModuleLabel: 'MOD-12 Profile',
                      activeTenantName: activeTenant.name,
                    })
                  }
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 border-2 border-emerald-300/70 shadow-[0_8px_20px_rgba(16,185,129,0.3)] flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {trackingConsent.isRequesting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Crosshair className="w-3.5 h-3.5" />
                  )}
                  <span>Sync Location & Tracking</span>
                </button>

                {trackingConsent.consentStatus === 'granted' && (
                  <button
                    type="button"
                    disabled={trackingConsent.isRequesting}
                    onClick={() => consentEngine.revokePermission(userSession)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-rose-200 bg-rose-600/20 hover:bg-rose-600/35 border-2 border-rose-400/60 cursor-pointer whitespace-nowrap"
                  >
                    Revoke Permission
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: SUPER ADMIN PROFILE MODULE MONITOR */}
      {isSuperAdmin && activeTab === 'monitor' && superAdminMonitorData && (
        <div className="space-y-5">
          {/* Monitoring Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="m2-glass-card rounded-2xl p-4 space-y-1">
              <span className="text-slate-400 font-semibold uppercase text-[11px] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                Total Monitored Accounts
              </span>
              <div className="text-2xl font-black text-white font-mono tabular-nums">
                {superAdminMonitorData.stats.totalUsers}
              </div>
            </div>

            <div className="m2-glass-card rounded-2xl p-4 space-y-1">
              <span className="text-slate-400 font-semibold uppercase text-[11px] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Completed Profiles
              </span>
              <div className="text-2xl font-black text-emerald-400 font-mono tabular-nums">
                {superAdminMonitorData.stats.completedProfiles}
              </div>
            </div>

            <div className="m2-glass-card rounded-2xl p-4 space-y-1">
              <span className="text-slate-400 font-semibold uppercase text-[11px] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                Pending Profile Setup
              </span>
              <div className="text-2xl font-black text-amber-300 font-mono tabular-nums">
                {superAdminMonitorData.stats.pendingProfiles}
              </div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="m2-glass-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, phone, Teacher ID, Admission No, or School ID..."
                className="m2-glass-input w-full rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="m2-glass-input rounded-xl px-3 py-2 text-xs focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900">All Roles</option>
                <option value="super_admin" className="bg-slate-900">Super Admin</option>
                <option value="school_admin" className="bg-slate-900">School Admin</option>
                <option value="head_teacher" className="bg-slate-900">Head Teacher</option>
                <option value="teacher" className="bg-slate-900">Teacher</option>
                <option value="bursar" className="bg-slate-900">Bursar</option>
                <option value="registrar" className="bg-slate-900">Registrar</option>
                <option value="clerk" className="bg-slate-900">Clerk</option>
                <option value="school_oos" className="bg-slate-900">School OOS</option>
                <option value="student" className="bg-slate-900">Student</option>
              </select>

              <select
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                className="m2-glass-input rounded-xl px-3 py-2 text-xs focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900">All Schools</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id} className="bg-slate-900">
                    {t.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setMonitorVersion((v) => v + 1)}
                className="px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border-2 border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                Refresh
              </button>
            </div>
          </div>

          {/* Monitored User Profiles Directory Table */}
          <div className="m2-glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/90 border-b-2 border-slate-800 text-slate-400 uppercase font-semibold text-[11px]">
                  <tr>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Role ID</th>
                    <th className="py-3 px-4">Email & Phone</th>
                    <th className="py-3 px-4">School</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredMonitorProfiles.map((p: UserProfileRecord) => {
                    const roleBadgeId =
                      p.admissionNumber || p.staffId || p.schoolId || p.username;
                    const schoolName =
                      tenants.find((t) => t.id === p.tenantId)?.name || p.tenantId;
                    const userInitial = (p.fullName || 'U').charAt(0).toUpperCase();
                    const isSelf = p.userId === userSession.id;
                    const isAccountActive = p.isActive !== false;

                    return (
                      <tr key={p.userId} className="hover:bg-slate-900/50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5 min-w-[160px]">
                            {p.avatarUrl ? (
                              <img
                                src={p.avatarUrl}
                                alt={p.fullName}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-lg object-cover border-2 border-sky-400/45 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-slate-900 border-2 border-slate-700 flex items-center justify-center text-white font-bold shrink-0">
                                {userInitial}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{p.fullName}</div>
                              <div className="text-[11px] font-mono text-slate-400 truncate">
                                @{p.username}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-200">
                          {formatRoleLabel(p.role)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-sky-300 tabular-nums">
                          {roleBadgeId}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-200 truncate max-w-[200px]">{p.email}</div>
                          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {p.phone || 'No phone number'}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                          {schoolName}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className={isAccountActive ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                              {isAccountActive ? 'Active' : 'Disabled'}
                            </span>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className="text-slate-400">
                              {p.isProfileCreated ? 'Updated' : 'Default'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditMonitor(p)}
                              aria-label={`Edit monitor account ${p.fullName}`}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-sky-200 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 cursor-pointer inline-flex items-center gap-1"
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>Update</span>
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setDeletingMonitorAccount(p)}
                              aria-label={`Delete monitor account ${p.fullName}`}
                              title={isSelf ? 'Cannot delete active Super Admin session' : 'Delete monitor account'}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredMonitorProfiles.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No user profiles match the current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin: Edit Monitor Account Modal */}
      {isSuperAdmin && editingMonitorAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-monitor-account-title"
        >
          <form
            onSubmit={handleSaveMonitorAccount}
            className="w-full max-w-md rounded-2xl bg-[#070d1a] border border-slate-700 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 id="edit-monitor-account-title" className="text-sm font-bold text-white">
                  Update Monitor Account
                </h3>
                <p className="text-[11px] font-mono text-slate-400">
                  @{editingMonitorAccount.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMonitorAccount(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close edit monitor modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">
                    Immutable Generated Username / Role ID
                  </span>
                  <span className="font-mono font-bold text-sky-300">
                    {editingMonitorAccount.admissionNumber ||
                      editingMonitorAccount.staffId ||
                      editingMonitorAccount.schoolId ||
                      editingMonitorAccount.username}
                  </span>
                </div>
                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
              </div>

              <div>
                <label htmlFor="edit-monitor-fullname" className="block text-slate-300 font-medium mb-1">
                  Full Name *
                </label>
                <input
                  id="edit-monitor-fullname"
                  type="text"
                  required
                  minLength={2}
                  value={monitorEditForm.fullName}
                  onChange={(e) => setMonitorEditForm({ ...monitorEditForm, fullName: e.target.value })}
                  className="m2-glass-input w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="edit-monitor-email" className="block text-slate-300 font-medium mb-1">
                  Email Address *
                </label>
                <input
                  id="edit-monitor-email"
                  type="email"
                  required
                  value={monitorEditForm.email}
                  onChange={(e) => setMonitorEditForm({ ...monitorEditForm, email: e.target.value })}
                  className="m2-glass-input w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-monitor-phone" className="block text-slate-300 font-medium mb-1">
                    Phone Number
                  </label>
                  <input
                    id="edit-monitor-phone"
                    type="text"
                    value={monitorEditForm.phone}
                    onChange={(e) => setMonitorEditForm({ ...monitorEditForm, phone: e.target.value })}
                    className="m2-glass-input w-full rounded-xl px-3 py-2 text-xs font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="edit-monitor-role" className="block text-slate-300 font-medium mb-1">
                    Account Role
                  </label>
                  <select
                    id="edit-monitor-role"
                    value={monitorEditForm.role}
                    onChange={(e) =>
                      setMonitorEditForm({ ...monitorEditForm, role: e.target.value as UserRole })
                    }
                    className="m2-glass-input w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
                  >
                    <option value="super_admin" className="bg-slate-900">Super Admin</option>
                    <option value="school_admin" className="bg-slate-900">School Admin</option>
                    <option value="head_teacher" className="bg-slate-900">Head Teacher</option>
                    <option value="teacher" className="bg-slate-900">Teacher</option>
                    <option value="bursar" className="bg-slate-900">Bursar</option>
                    <option value="registrar" className="bg-slate-900">Registrar</option>
                    <option value="clerk" className="bg-slate-900">Clerk</option>
                    <option value="school_oos" className="bg-slate-900">School OOS</option>
                    <option value="student" className="bg-slate-900">Student</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-monitor-tenant" className="block text-slate-300 font-medium mb-1">
                    Assigned School
                  </label>
                  <select
                    id="edit-monitor-tenant"
                    value={monitorEditForm.tenantId}
                    onChange={(e) => setMonitorEditForm({ ...monitorEditForm, tenantId: e.target.value })}
                    className="m2-glass-input w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
                  >
                    {tenants.map((t) => (
                      <option key={t.id} value={t.id} className="bg-slate-900">
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      id="edit-monitor-active"
                      type="checkbox"
                      checked={monitorEditForm.isActive}
                      onChange={(e) => setMonitorEditForm({ ...monitorEditForm, isActive: e.target.checked })}
                      className="rounded border-slate-700 bg-slate-950 text-emerald-500"
                    />
                    <span>Account Active</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                disabled={monitorActionBusy || editingMonitorAccount.userId === userSession.id}
                onClick={handleResetMonitorAccountPassword}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 cursor-pointer disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset PWD</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMonitorAccount(null)}
                  className="px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={monitorActionBusy}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/50 cursor-pointer disabled:opacity-60"
                >
                  {monitorActionBusy ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Super Admin: Delete Monitor Account Confirmation Modal */}
      {isSuperAdmin && deletingMonitorAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-monitor-account-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#070d1a] border border-rose-500/45 p-5 space-y-4 shadow-2xl text-xs">
            <div className="space-y-1">
              <h3 id="delete-monitor-account-title" className="text-sm font-bold text-white">
                Delete Monitor Account?
              </h3>
              <p className="text-slate-300">
                Permanently delete <strong className="text-white">{deletingMonitorAccount.fullName}</strong> (
                <span className="font-mono text-rose-300">@{deletingMonitorAccount.username}</span>) and revoke
                all active sessions for this account?
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeletingMonitorAccount(null)}
                className="px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={monitorActionBusy}
                onClick={handleConfirmDeleteMonitor}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 border border-rose-400/50 cursor-pointer disabled:opacity-60"
              >
                {monitorActionBusy ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
