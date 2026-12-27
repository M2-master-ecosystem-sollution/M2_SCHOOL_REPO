/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: M2-SCHOOLS Authentication Page
 * Compact single-screen dark navy glowing login card with inline campus banner,
 * UID + Password fields, Remember me, Forgot Password help, Sign In pill, and 2x2 Login As buttons.
 */

import React, { useEffect, useState } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useAppLanguage } from '../../core/i18n';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  GraduationCap,
  IdCard,
  Layers,
  Lock,
  LogIn,
  RefreshCw,
  Shield,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';

interface LoginViewProps {
  onSuccess?: () => void;
  onReopenWelcome?: () => void;
}

interface LoginRoleOption {
  role: 'school_admin' | 'teacher' | 'student' | 'super_admin' | 'school_oos';
  label: string;
  labelHa: string;
  defaultId: string;
  icon: React.ElementType;
  buttonClass: string;
  selectedRingClass: string;
  iconCircleClass: string;
  fullWidth?: boolean;
}

const LOGIN_ROLE_OPTIONS: LoginRoleOption[] = [
  {
    role: 'school_admin',
    label: 'School Admin',
    labelHa: 'Shugaba',
    defaultId: 'schooladmin',
    icon: Shield,
    buttonClass:
      'bg-gradient-to-r from-[#1d4ed8]/90 via-[#2b3ba8]/90 to-[#312e81]/95 border-indigo-300/90 shadow-[0_0_18px_rgba(79,70,229,0.4)]',
    selectedRingClass: 'ring-2 ring-sky-300 shadow-[0_0_24px_rgba(99,102,241,0.7)]',
    iconCircleClass: 'bg-gradient-to-br from-sky-400 to-blue-700 border-sky-200/80',
  },
  {
    role: 'school_oos',
    label: 'School OOS',
    labelHa: 'School OOS',
    defaultId: 'OOS-AAH-01',
    icon: Layers,
    buttonClass:
      'bg-gradient-to-r from-[#0891b2]/92 via-[#0e7490]/92 to-[#164e63]/95 border-cyan-300/95 shadow-[0_0_18px_rgba(6,182,212,0.4)]',
    selectedRingClass: 'ring-2 ring-cyan-200 shadow-[0_0_24px_rgba(34,211,238,0.7)]',
    iconCircleClass: 'bg-gradient-to-br from-cyan-300 to-teal-700 border-cyan-100/80',
  },
  {
    role: 'teacher',
    label: 'Teacher',
    labelHa: 'Malami',
    defaultId: 'STAFF-AAH-01',
    icon: GraduationCap,
    buttonClass:
      'bg-gradient-to-r from-[#10b981]/90 via-[#047857]/92 to-[#064e3b]/95 border-emerald-300/90 shadow-[0_0_18px_rgba(16,185,129,0.4)]',
    selectedRingClass: 'ring-2 ring-emerald-200 shadow-[0_0_24px_rgba(16,185,129,0.7)]',
    iconCircleClass: 'bg-gradient-to-br from-emerald-300 to-emerald-700 border-emerald-100/80',
  },
  {
    role: 'student',
    label: 'Student',
    labelHa: 'Dalibi',
    defaultId: 'AAH-2024-001',
    icon: Users,
    buttonClass:
      'bg-gradient-to-r from-[#f59e0b]/95 via-[#d97706]/92 to-[#92400e]/95 border-amber-200/95 shadow-[0_0_18px_rgba(245,158,11,0.4)]',
    selectedRingClass: 'ring-2 ring-amber-200 shadow-[0_0_24px_rgba(245,158,11,0.7)]',
    iconCircleClass: 'bg-gradient-to-br from-amber-300 to-orange-600 border-amber-100/80',
  },
  {
    role: 'super_admin',
    label: 'Super Admin',
    labelHa: 'Babban Admin',
    defaultId: 'superadmin',
    icon: ShieldCheck,
    buttonClass:
      'bg-gradient-to-r from-[#e11d48]/92 via-[#be123c]/92 to-[#881337]/95 border-rose-300/95 shadow-[0_0_18px_rgba(244,63,94,0.4)]',
    selectedRingClass: 'ring-2 ring-rose-200 shadow-[0_0_24px_rgba(244,63,94,0.7)]',
    iconCircleClass: 'bg-gradient-to-br from-rose-300 to-rose-700 border-rose-100/80',
    fullWidth: true,
  },
];

const SchoolBannerIllustration: React.FC = () => (
  <svg
    viewBox="0 0 460 112"
    className="w-full h-full object-cover select-none pointer-events-none"
    preserveAspectRatio="xMidYMax slice"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="bannerArc" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
        <stop offset="40%" stopColor="#38bdf8" stopOpacity="0.65" />
        <stop offset="78%" stopColor="#22d3ee" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.1" />
      </linearGradient>
      <linearGradient id="schoolBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.95" />
      </linearGradient>
      <linearGradient id="schoolRoof" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#93c5fd" />
        <stop offset="100%" stopColor="#2563eb" />
      </linearGradient>
      <linearGradient id="winGlow" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.55" />
      </linearGradient>
      <linearGradient id="bookBlue" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#1d4ed8" />
        <stop offset="100%" stopColor="#38bdf8" />
      </linearGradient>
      <linearGradient id="bookGold" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#d97706" />
        <stop offset="100%" stopColor="#fde047" />
      </linearGradient>
      <radialGradient id="topCenterGlow" cx="44%" cy="95%" r="48%">
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.65" />
        <stop offset="100%" stopColor="#020817" stopOpacity="0" />
      </radialGradient>
    </defs>

    {/* Glow arc behind building */}
    <path d="M-10,72 Q190,10 470,58" fill="none" stroke="url(#bannerArc)" strokeWidth="2.5" opacity="0.85" />
    <path d="M40,98 Q250,24 460,42" fill="none" stroke="url(#bannerArc)" strokeWidth="5" opacity="0.3" />
    <ellipse cx="195" cy="110" rx="180" ry="52" fill="url(#topCenterGlow)" />

    {/* Flag pole & blue flag */}
    <line x1="20" y1="22" x2="20" y2="112" stroke="#93c5fd" strokeWidth="2" />
    <path d="M21,24 Q34,20 48,26 L46,43 Q33,38 21,42 Z" fill="#0ea5e9" stroke="#bae6fd" strokeOpacity="0.6" strokeWidth="0.8" />

    {/* Side school wings */}
    <rect x="26" y="64" width="90" height="48" fill="url(#schoolBody)" stroke="#7dd3fc" strokeOpacity="0.55" strokeWidth="1" />
    <rect x="218" y="66" width="82" height="46" fill="url(#schoolBody)" stroke="#7dd3fc" strokeOpacity="0.5" strokeWidth="1" />
    {[36, 56, 76, 96].map((x) => (
      <rect key={`lw-${x}`} x={x} y="75" width="12" height="17" rx="1.5" fill="url(#winGlow)" opacity="0.85" />
    ))}
    {[228, 248, 268, 286].map((x) => (
      <rect key={`rw-${x}`} x={x} y="77" width="11" height="16" rx="1.5" fill="url(#winGlow)" opacity="0.8" />
    ))}

    {/* Main neoclassical facade */}
    <polygon points="104,54 168,26 232,54" fill="url(#schoolRoof)" stroke="#e0f2fe" strokeOpacity="0.8" strokeWidth="1.2" />
    <polygon points="116,52 168,31 220,52" fill="#e0f2fe" opacity="0.92" />
    <text x="168" y="45" textAnchor="middle" fill="#0c234c" fontSize="9.5" fontWeight="900" letterSpacing="0.8" fontFamily="system-ui, sans-serif">
      M2
    </text>
    <text x="168" y="53" textAnchor="middle" fill="#0c234c" fontSize="7" fontWeight="800" letterSpacing="0.8" fontFamily="system-ui, sans-serif">
      SCHOOLS
    </text>
    <rect x="112" y="54" width="112" height="58" fill="#1e40af" stroke="#93c5fd" strokeOpacity="0.7" strokeWidth="1" />

    {/* Columns */}
    {[118, 134, 150, 182, 198, 214].map((x) => (
      <rect key={`col-${x}`} x={x} y="56" width="5" height="56" fill="#bfdbfe" opacity="0.88" />
    ))}

    {/* Center entrance doors */}
    <rect x="157" y="72" width="22" height="40" rx="1" fill="#0f2b5e" stroke="#7dd3fc" strokeWidth="1" />
    <rect x="159" y="75" width="8" height="22" fill="url(#winGlow)" opacity="0.75" />
    <rect x="169" y="75" width="8" height="22" fill="url(#winGlow)" opacity="0.75" />

    {/* Trees */}
    <g opacity="0.88">
      <circle cx="28" cy="100" r="14" fill="#065f46" />
      <circle cx="42" cy="105" r="11" fill="#047857" />
      <circle cx="300" cy="98" r="15" fill="#065f46" />
      <circle cx="285" cy="105" r="11" fill="#047857" />
      <circle cx="436" cy="100" r="14" fill="#065f46" />
    </g>

    {/* Right-side book stack + graduation cap */}
    <g transform="translate(324, 24)">
      {/* Bottom blue book */}
      <rect x="10" y="64" width="96" height="17" rx="3" fill="url(#bookBlue)" stroke="#bae6fd" strokeOpacity="0.65" strokeWidth="1" />
      <rect x="18" y="68" width="80" height="9" rx="1.5" fill="#f8fafc" opacity="0.92" />
      {/* Middle gold book */}
      <rect x="4" y="48" width="102" height="16" rx="3" fill="url(#bookGold)" stroke="#fef9c3" strokeOpacity="0.7" strokeWidth="1" />
      <rect x="14" y="52" width="82" height="8" rx="1.5" fill="#fefce8" opacity="0.92" />
      {/* Graduation cap base */}
      <path d="M26,34 L84,34 L81,46 Q55,54 29,46 Z" fill="#0f172a" stroke="#60a5fa" strokeOpacity="0.65" strokeWidth="1" />
      {/* Mortarboard top */}
      <polygon points="55,6 108,22 55,38 2,22" fill="#1e293b" stroke="#93c5fd" strokeOpacity="0.85" strokeWidth="1.2" />
      <polygon points="55,10 98,22 55,34 12,22" fill="#0f172a" opacity="0.7" />
      {/* Tassel */}
      <circle cx="55" cy="22" r="2.6" fill="#fde047" />
      <path d="M55,22 L95,29 L95,52" fill="none" stroke="#facc15" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="95" cy="56" rx="4" ry="7" fill="#facc15" />
    </g>
  </svg>
);

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess, onReopenWelcome }) => {
  const { core } = useM2Core();
  const { language } = useAppLanguage();
  const authEngine = core.authEngine;

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [showForgotHelp, setShowForgotHelp] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showForgotHelp) {
          setShowForgotHelp(false);
        } else if (errorMessage) {
          setErrorMessage(null);
        } else if (selectedRole) {
          setSelectedRole(null);
          setIdentifier('');
          setPassword('');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [errorMessage, selectedRole, showForgotHelp]);

  const handleRoleSelect = (option: LoginRoleOption) => {
    setErrorMessage(null);
    setSelectedRole(option.role);
    setIdentifier(option.defaultId);
    setPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!identifier.trim()) {
      setErrorMessage(
        language === 'ha' ? 'Shigar da M2 User ID (UID) naka.' : 'Enter your M2 User ID (UID).'
      );
      return;
    }
    if (!password) {
      setErrorMessage(language === 'ha' ? 'Shigar da kalmar sirri.' : 'Enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await authEngine.authenticate({
        identifier: identifier.trim(),
        password,
        rememberMe,
      });

      if (result.success && result.session) {
        if (onSuccess) onSuccess();
      } else {
        setErrorMessage(result.error || 'Invalid credentials.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Authentication error.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#020b24] text-slate-100 flex flex-col items-center justify-center px-3.5 py-4 relative overflow-x-hidden">
      {/* Deep Navy Ambient Glow Background */}
      <div className="fixed inset-0 pointer-events-none -z-10" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 90% 45% at 50% 8%, rgba(14, 165, 233, 0.34) 0%, rgba(15, 23, 42, 0.1) 55%, transparent 78%), radial-gradient(ellipse 80% 40% at 50% 96%, rgba(14, 165, 233, 0.22) 0%, transparent 70%), linear-gradient(180deg, #031338 0%, #020b24 46%, #02091c 100%)',
          }}
        />
      </div>

      {/* Centered Narrow Phone-First Auth Wrapper */}
      <div className="w-full max-w-[410px] flex flex-col relative z-10">
        {/* Top Brand Row */}
        <header className="flex items-center justify-between gap-2 px-1 pb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-400 via-blue-500 to-blue-700 border border-sky-200/80 flex items-center justify-center shadow-[0_0_20px_rgba(56,189,248,0.55)] shrink-0">
              <GraduationCap className="w-6 h-6 text-white" strokeWidth={2.2} />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xl font-black tracking-tight whitespace-nowrap">
                <span className="text-white">M2-</span>
                <span className="text-cyan-300">SCHOOLS</span>
              </div>
              <p className="text-[11px] text-slate-200/90 truncate">
                {language === 'ha' ? 'Tsarin Gudanar da Makaranta' : 'School Management System'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (onReopenWelcome ? onReopenWelcome() : window.location.reload())}
            data-testid="login-refresh-welcome"
            className="w-8 h-8 rounded-full bg-[#06183d]/90 hover:bg-[#0b2559] border-2 border-cyan-300/80 text-cyan-200 hover:text-white inline-flex items-center justify-center shadow-[0_0_14px_rgba(56,189,248,0.28)] transition-colors cursor-pointer shrink-0"
            title={language === 'ha' ? 'Sake buɗe shafin maraba' : 'Reopen welcome screen'}
            aria-label={language === 'ha' ? 'Sake buɗe shafin maraba' : 'Reopen welcome screen'}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </header>

        {/* Campus + Graduation Cap Banner Directly Above Card */}
        <div className="w-full h-[96px] sm:h-[108px] -mb-2.5 relative z-0 overflow-hidden">
          <SchoolBannerIllustration />
        </div>

        {/* Main Glowing Neon-Blue Login Card */}
        <main className="relative z-10 rounded-[26px] border-2 border-sky-400/85 bg-gradient-to-b from-[#042362]/88 via-[#031438]/95 to-[#020f2b]/98 backdrop-blur-xl px-4 sm:px-5 pt-5 pb-5 shadow-[0_0_38px_rgba(14,165,233,0.42),inset_0_1px_0_rgba(186,230,253,0.5)]">
          {/* Welcome Back Heading */}
          <div className="text-center mb-4">
            <h1 className="text-[28px] sm:text-3xl font-black tracking-tight leading-tight">
              <span className="text-white">
                {language === 'ha' ? 'Barka da ' : 'Welcome '}
              </span>
              <span className="text-cyan-300">
                {language === 'ha' ? 'Dawowa!' : 'Back!'}
              </span>
            </h1>
            <p className="text-xs sm:text-[13px] text-slate-200/90 mt-1">
              {language === 'ha'
                ? 'Shiga da lambar M2 User ID (UID) taka'
                : 'Sign in with your unique M2 User ID (UID)'}
            </p>
          </div>

          {errorMessage && (
            <div className="mb-3.5 px-3 py-2.5 rounded-xl bg-rose-950/80 border border-rose-400/55 text-rose-100 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {/* User ID (UID) Stacked Glass Field */}
            <div className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#07183c]/85 border border-sky-300/45 focus-within:border-cyan-300 focus-within:shadow-[0_0_16px_rgba(34,211,238,0.28)] transition-all">
              <IdCard className="w-5 h-5 text-slate-100 shrink-0" strokeWidth={1.8} />
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="login-username"
                  className="block text-[11px] font-bold text-white leading-tight"
                >
                  {language === 'ha' ? 'Lambar User ID (UID)' : 'User ID (UID)'}
                </label>
                <input
                  id="login-username"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={language === 'ha' ? 'Shigar da M2 User ID' : 'Enter your M2 User ID'}
                  required
                  className="w-full bg-transparent text-xs sm:text-[13px] text-white placeholder-slate-400 focus:outline-none pt-0.5 font-mono"
                />
              </div>
            </div>

            {/* Password Stacked Glass Field */}
            <div className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-[#07183c]/85 border border-sky-300/45 focus-within:border-cyan-300 focus-within:shadow-[0_0_16px_rgba(34,211,238,0.28)] transition-all">
              <Lock className="w-5 h-5 text-slate-100 shrink-0" strokeWidth={1.8} />
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="login-password"
                  className="block text-[11px] font-bold text-white leading-tight"
                >
                  {language === 'ha' ? 'Kalmar Sirri' : 'Password'}
                </label>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={language === 'ha' ? 'Shigar da kalmar sirri' : 'Enter your password'}
                  required
                  className="w-full bg-transparent text-xs sm:text-[13px] text-white placeholder-slate-400 focus:outline-none pt-0.5 font-mono"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="p-1.5 rounded-lg border-2 border-sky-300/60 bg-[#041432]/70 text-slate-100 hover:border-cyan-300 hover:text-cyan-300 transition-colors cursor-pointer shrink-0"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            {/* Remember me & Forgot Password */}
            <div className="flex items-center justify-between text-xs pt-0.5 px-0.5">
              <label className="inline-flex items-center gap-2 cursor-pointer text-white select-none font-medium">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded accent-sky-400 cursor-pointer"
                />
                <span>{language === 'ha' ? 'Ka tuna da ni' : 'Remember me'}</span>
              </label>

              <button
                type="button"
                onClick={() => setShowForgotHelp(true)}
                className="px-2.5 py-1 rounded-lg border-2 border-cyan-300/70 bg-[#061b44]/80 hover:bg-[#0a2a66] text-cyan-200 hover:text-white font-semibold transition-colors cursor-pointer"
              >
                {language === 'ha' ? 'An manta kalmar sirri?' : 'Forgot Password?'}
              </button>
            </div>

            {/* Primary Glowing Sign In Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-[46px] mt-1 rounded-full bg-gradient-to-r from-[#0ea5e9] via-[#2ab1ff] to-[#0284c7] hover:brightness-110 active:scale-[0.99] border-2 border-sky-100/90 text-white text-[15px] font-bold shadow-[0_0_26px_rgba(14,165,233,0.65),0_6px_16px_rgba(0,0,0,0.45)] inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/35 border-t-white rounded-full animate-spin" />
                  <span>{language === 'ha' ? 'Ana shiga...' : 'Signing In...'}</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                  <span>{language === 'ha' ? 'Shiga' : 'Sign In'}</span>
                </>
              )}
            </button>
          </form>

          {/* Login As Divider */}
          <div className="flex items-center gap-3 my-4 px-2">
            <div className="flex-1 h-px bg-sky-300/35" />
            <span className="text-xs font-bold text-white whitespace-nowrap">
              {language === 'ha' ? 'Shiga A Matsayin' : 'Login As'}
            </span>
            <div className="flex-1 h-px bg-sky-300/35" />
          </div>

          {/* Role Selector Pill Buttons (2x2 + full-width Super Admin) */}
          <div className="grid grid-cols-2 gap-2.5">
            {LOGIN_ROLE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = selectedRole === option.role && identifier === option.defaultId;
              return (
                <button
                  key={option.role}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleRoleSelect(option)}
                  data-testid={`portal-card-${option.role}`}
                  className={`${
                    option.fullWidth ? 'col-span-2 justify-center' : ''
                  } h-[44px] px-2.5 rounded-xl border-2 ${option.buttonClass} ${
                    isSelected ? option.selectedRingClass : 'hover:brightness-110'
                  } flex items-center gap-2 text-left transition-all cursor-pointer disabled:opacity-50`}
                >
                  <span
                    className={`w-7 h-7 rounded-full border ${option.iconCircleClass} flex items-center justify-center text-white shrink-0`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={2.1} />
                  </span>
                  <span className="text-xs font-bold text-white truncate">
                    {language === 'ha' ? option.labelHa : option.label}
                  </span>
                </button>
              );
            })}
          </div>
        </main>
      </div>

      {/* Forgot Password Help Modal */}
      {showForgotHelp && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowForgotHelp(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-sky-400/60 bg-[#05183f] p-5 space-y-3 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">
                {language === 'ha' ? 'Mayar da Kalmar Sirri' : 'Password Reset Help'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForgotHelp(false)}
                className="p-1 rounded-lg border-2 border-sky-300/60 text-slate-200 hover:text-white hover:border-cyan-300 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {language === 'ha'
                ? 'Domin mayar da kalmar sirri cikin tsaro, tuntuɓi Shugaban Makaranta (School Admin) ko Babban Admin (Super Admin) domin su sabunta asusunka.'
                : 'For account security, please contact your School Admin or Super Admin to reset your password safely from the Account Activation controls.'}
            </p>
            <button
              type="button"
              onClick={() => setShowForgotHelp(false)}
              className="w-full py-2 rounded-full border-2 border-sky-100/90 bg-sky-500 hover:bg-sky-400 text-[#041121] text-xs font-bold cursor-pointer"
            >
              {language === 'ha' ? 'Na gane' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
