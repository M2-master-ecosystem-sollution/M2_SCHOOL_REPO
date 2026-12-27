/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pre-Login Welcome & Loading Screen
 * Uses the provided M2 Schools campus portrait with clean edge cropping,
 * layered midnight-navy scrims, luminous bottom blue waves, animated
 * cyan progress bar, and manual Enter Portal gate (login never opens automatically).
 */

import React, { useEffect, useState } from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { useAppLanguage } from '../../core/i18n';

interface WelcomeLoadingScreenProps {
  onEnterPortal: () => void;
}

const WELCOME_HERO_IMAGE =
  '/assets/aistudio/file_000000005ad09210abad97c3bc91d18c_ac4450f5.jpg';

const CroppedCampusPhoto: React.FC<{
  className?: string;
  onError: () => void;
}> = ({ className = '', onError }) => (
  <div className={`relative overflow-hidden bg-[#041d3c] ${className}`}>
    {/*
      Crops cleanly to x: [0..492] and y: [100..540] of the 515x1024 portrait asset
      so the baked-in top header, bottom text, and right screenshot border are excluded
      while keeping the student, books, and M2 Schools building crisp and unstretched.
    */}
    <img
      src={WELCOME_HERO_IMAGE}
      alt="M2 Schools student holding textbooks in front of the M2 Schools building"
      referrerPolicy="no-referrer"
      onError={onError}
      draggable={false}
      className="pointer-events-none select-none absolute left-0 max-w-none"
      style={{
        width: '104.67%',
        height: 'auto',
        top: '-22.6%',
      }}
    />
  </div>
);

const BottomGlowWaves: React.FC<{ idPrefix: string }> = ({ idPrefix }) => {
  const fill1 = `${idPrefix}WaveFill1`;
  const fill2 = `${idPrefix}WaveFill2`;
  const glow = `${idPrefix}WaveGlow`;
  const soft = `${idPrefix}WaveSoft`;
  const blur = `${idPrefix}WaveBlur`;

  return (
    <svg
      viewBox="0 0 1440 240"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-[145px] sm:h-[175px] lg:h-[205px]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={fill1} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0b5bb8" stopOpacity="0.52" />
          <stop offset="48%" stopColor="#06346e" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#0f73d4" stopOpacity="0.56" />
        </linearGradient>
        <linearGradient id={fill2} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.38" />
          <stop offset="50%" stopColor="#032654" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.38" />
        </linearGradient>
        <linearGradient id={glow} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38d6ff" stopOpacity="0.25" />
          <stop offset="28%" stopColor="#67e8f9" stopOpacity="0.95" />
          <stop offset="65%" stopColor="#2563eb" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={soft} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.78" />
          <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.72" />
        </linearGradient>
        <filter id={blur} x="-10%" y="-40%" width="120%" height="180%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>

      {/* Ambient back ribbon */}
      <path
        d="M0,122 C210,16 440,58 690,148 C960,242 1210,148 1440,54 L1440,240 L0,240 Z"
        fill={`url(#${fill1})`}
      />
      <path
        d="M0,152 C260,226 520,214 820,136 C1080,68 1275,78 1440,142 L1440,240 L0,240 Z"
        fill={`url(#${fill2})`}
      />

      {/* Glowing electric-blue light lines */}
      <path
        d="M0,140 C205,214 445,222 710,148 C980,72 1220,90 1440,158"
        fill="none"
        stroke={`url(#${glow})`}
        strokeWidth="6"
        filter={`url(#${blur})`}
        opacity="0.75"
      />
      <path
        d="M0,140 C205,214 445,222 710,148 C980,72 1220,90 1440,158"
        fill="none"
        stroke={`url(#${glow})`}
        strokeWidth="2.3"
      />
      <path
        d="M0,96 C190,162 410,206 675,180 C965,152 1210,72 1440,126"
        fill="none"
        stroke={`url(#${soft})`}
        strokeWidth="1.7"
        opacity="0.85"
      />
      <path
        d="M0,192 C280,148 560,128 860,178 C1110,220 1295,182 1440,144"
        fill="none"
        stroke={`url(#${soft})`}
        strokeWidth="1.4"
        opacity="0.62"
      />
    </svg>
  );
};

const BrandLockup: React.FC<{ align?: 'center' | 'left' }> = ({ align = 'center' }) => (
  <div
    className={`flex flex-col ${
      align === 'center' ? 'items-center text-center' : 'items-center lg:items-start text-center lg:text-left'
    }`}
  >
    <div className="flex items-center gap-3">
      <div
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0"
        style={{
          background: 'linear-gradient(145deg, #42c9ff 0%, #1d8cf8 55%, #0a63d8 100%)',
          boxShadow:
            '0 10px 26px rgba(13, 122, 240, 0.5), inset 0 1px 1px rgba(255, 255, 255, 0.35)',
        }}
      >
        <GraduationCap className="w-7 h-7 sm:w-8 sm:h-8 text-white" strokeWidth={2.1} />
      </div>
      <span className="text-[1.75rem] sm:text-[2rem] font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)] whitespace-nowrap">
        M2 Schools
      </span>
    </div>

    <div className="mt-2.5 flex items-center gap-2.5 w-full max-w-[300px] sm:max-w-[340px]">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-cyan-300/70 to-cyan-300/90" />
      <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.2em] uppercase text-white/95 drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)] whitespace-nowrap">
        School Management Platform
      </span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-cyan-300/70 to-cyan-300/90" />
    </div>
  </div>
);

export const WelcomeLoadingScreen: React.FC<WelcomeLoadingScreenProps> = ({
  onEnterPortal,
}) => {
  const { language } = useAppLanguage();
  const [progress, setProgress] = useState(18);
  const [leaving, setLeaving] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  // Smooth visual progress animation only — never auto-opens the login page.
  useEffect(() => {
    const start = performance.now();
    const duration = 2200;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - ratio, 3);
      setProgress(18 + eased * 82);
      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleEnter = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      onEnterPortal();
    }, 180);
  };

  const isHausa = language === 'ha';

  return (
    <div
      data-testid="welcome-loading-screen"
      className={`fixed inset-0 z-50 min-h-[100dvh] w-full overflow-hidden select-none transition-opacity duration-200 ${
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(ellipse 85% 65% at 50% 35%, #07305e 0%, #031a3a 52%, #010c1f 100%)',
      }}
    >
      {/* Mobile & Tablet (< lg): full-bleed portrait layout closely matching reference */}
      <div className="lg:hidden relative h-full min-h-[100dvh] w-full flex flex-col justify-between overflow-hidden">
        {/* Background campus photo locked to the clean crop aspect so zero baked-in text shows */}
        {!photoFailed ? (
          <div className="pointer-events-none absolute inset-x-0 top-[92px] sm:top-[98px] flex justify-center">
            <div className="relative w-full max-w-[500px] aspect-[492/435] overflow-hidden">
              <CroppedCampusPhoto
                onError={() => setPhotoFailed(true)}
                className="w-full h-full"
              />
              {/* Top fade blending header cleanly into photograph */}
              <div
                className="absolute inset-x-0 top-0 h-14"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(2,22,48,0.92) 0%, rgba(2,22,48,0.4) 55%, rgba(2,22,48,0) 100%)',
                }}
              />
              {/* Smooth bottom scrim blending photo into deep navy canvas */}
              <div
                className="absolute inset-x-0 bottom-0 h-[36%]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(1,14,36,0) 0%, rgba(1,14,36,0.58) 52%, rgba(1,14,36,0.95) 86%, #010e24 100%)',
                }}
              />
            </div>
          </div>
        ) : (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 28%, rgba(14,116,214,0.45), rgba(1,12,31,0.96) 72%)',
            }}
          />
        )}

        {/* Solid deep-navy backdrop fill behind lower content */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 top-[425px] sm:top-[470px]"
          style={{
            background:
              'linear-gradient(180deg, rgba(1,14,36,0) 0%, rgba(1,14,36,0.92) 14%, #010d22 36%, #021635 100%)',
          }}
        />

        {/* Atmospheric top band */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-28"
          style={{
            background:
              'linear-gradient(180deg, #031f42 0%, rgba(3,31,66,0.96) 68%, rgba(3,31,66,0) 100%)',
          }}
        />

        {/* Bottom glowing waves */}
        <BottomGlowWaves idPrefix="m2Mob" />

        {/* Header lockup */}
        <header className="relative z-10 pt-5 sm:pt-6 px-5">
          <BrandLockup align="center" />
        </header>

        {/* Bottom hero copy, animated progress bar, and manual Enter Portal CTA */}
        <main className="relative z-10 mt-auto pb-12 sm:pb-14 px-6 flex flex-col items-center text-center">
          <h1 className="text-[2.25rem] sm:text-[2.65rem] font-extrabold tracking-tight leading-[1.08] text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] mb-3.5 text-balance">
            {isHausa ? (
              <>
                Barka da zuwa
                <span className="block text-[#38d6ff] mt-0.5">M2 Schools</span>
              </>
            ) : (
              <>
                Welcome to
                <span className="block text-[#38d6ff] mt-0.5">M2 Schools</span>
              </>
            )}
          </h1>

          <p className="text-[14.5px] sm:text-[15.5px] text-slate-100/92 leading-relaxed max-w-[21rem] sm:max-w-[24rem] mb-7 drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)]">
            {isHausa
              ? 'Manhajar makaranta guda daya don karatu, rajista, kudin makaranta, albashi, da gudanar da ayyukan makaranta.'
              : 'A unified school platform for academics, attendance, fees, staff payroll, and campus operations.'}
          </p>

          {/* Animated glowing cyan progress bar */}
          <div
            className="w-64 sm:w-72 h-[9px] rounded-full bg-[#1e4a7a]/65 overflow-hidden p-[1px] mb-7 shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]"
            role="progressbar"
            aria-valuenow={Math.round(progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Loading portal"
          >
            <div
              className="h-full rounded-full transition-[width] duration-75 ease-out"
              style={{
                width: `${progress}%`,
                background:
                  'linear-gradient(90deg, #32dcff 0%, #6ef0ff 60%, #4ac3ff 100%)',
                boxShadow: '0 0 14px rgba(56, 214, 255, 0.85)',
              }}
            />
          </div>

          {/* Primary manual gate button */}
          <button
            type="button"
            onClick={handleEnter}
            data-testid="enter-portal-btn"
            className="inline-flex items-center justify-center gap-3 px-10 py-3.5 rounded-full border-2 border-[#4de2ff] bg-[#041d3c]/80 hover:bg-[#08305f]/90 active:scale-[0.98] text-white font-bold text-[17px] tracking-wide whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#010d22] cursor-pointer"
            style={{
              boxShadow:
                '0 0 24px rgba(56, 214, 255, 0.48), 0 8px 24px rgba(0, 0, 0, 0.5), inset 0 0 14px rgba(56, 214, 255, 0.16)',
            }}
          >
            <span>{isHausa ? 'Shiga Portal' : 'Enter Portal'}</span>
            <ArrowRight className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </main>
      </div>

      {/* Desktop (lg+): balanced full-viewport canvas seamlessly combining the photo and portal controls */}
      <div className="hidden lg:flex relative h-full min-h-[100dvh] w-full items-center justify-center overflow-hidden">
        {/* Soft ambient sky aura */}
        <div
          className="pointer-events-none absolute top-[-10%] right-[12%] w-[44rem] h-[44rem] rounded-full opacity-35 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #0ea5e9 0%, transparent 68%)',
          }}
          aria-hidden="true"
        />

        {/* Full-width bottom glowing wave ribbons */}
        <BottomGlowWaves idPrefix="m2Desk" />

        <div className="relative z-10 w-full max-w-[1220px] px-12 pb-16 grid grid-cols-12 gap-10 items-center">
          {/* Left column: Brand lockup, welcome headline, subtitle, progress bar, Enter Portal */}
          <div className="col-span-6 flex flex-col items-start text-left">
            <div className="mb-10">
              <BrandLockup align="left" />
            </div>

            <h1 className="text-[3.5rem] xl:text-[4rem] font-extrabold tracking-tight leading-[1.06] text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.5)] mb-5 text-balance">
              {isHausa ? (
                <>
                  Barka da zuwa
                  <span className="block text-[#38d6ff] mt-1">M2 Schools</span>
                </>
              ) : (
                <>
                  Welcome to
                  <span className="block text-[#38d6ff] mt-1">M2 Schools</span>
                </>
              )}
            </h1>

            <p className="text-[17px] text-slate-200/90 leading-relaxed max-w-[29rem] mb-9">
              {isHausa
                ? 'Manhajar makaranta guda daya don karatu, rajista, kudin makaranta, albashi, da gudanar da ayyukan makaranta.'
                : 'A unified school platform for academics, attendance, fees, staff payroll, and campus operations.'}
            </p>

            {/* Animated glowing cyan progress bar */}
            <div
              className="w-full max-w-[340px] h-[10px] rounded-full bg-[#1e4a7a]/65 overflow-hidden p-[1px] mb-8 shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]"
              role="progressbar"
              aria-valuenow={Math.round(progress)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Loading portal"
            >
              <div
                className="h-full rounded-full transition-[width] duration-75 ease-out"
                style={{
                  width: `${progress}%`,
                  background:
                    'linear-gradient(90deg, #32dcff 0%, #6ef0ff 60%, #4ac3ff 100%)',
                  boxShadow: '0 0 14px rgba(56, 214, 255, 0.85)',
                }}
              />
            </div>

            <button
              type="button"
              onClick={handleEnter}
              data-testid="enter-portal-btn-desktop"
              className="inline-flex items-center justify-center gap-3 px-11 py-4 rounded-full border-2 border-[#4de2ff] bg-[#041d3c]/85 hover:bg-[#08305f]/95 active:scale-[0.98] text-white font-bold text-[18px] tracking-wide whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#021226] cursor-pointer"
              style={{
                boxShadow:
                  '0 0 28px rgba(56, 214, 255, 0.48), 0 10px 28px rgba(0, 0, 0, 0.48), inset 0 0 14px rgba(56, 214, 255, 0.18)',
              }}
            >
              <span>{isHausa ? 'Shiga Portal' : 'Enter Portal'}</span>
              <ArrowRight className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>

          {/* Right column: Cleanly cropped campus portrait framed inside deep-blue glowing border */}
          <div className="col-span-6 flex items-center justify-end">
            {!photoFailed ? (
              <div
                className="relative w-full max-w-[520px] aspect-[492/435] rounded-[28px] overflow-hidden border border-cyan-300/35"
                style={{
                  boxShadow:
                    '0 28px 70px rgba(0, 0, 0, 0.65), 0 0 42px rgba(56, 214, 255, 0.2)',
                }}
              >
                <CroppedCampusPhoto
                  onError={() => setPhotoFailed(true)}
                  className="w-full h-full"
                />
                {/* Subtle bottom dark gradient to seat smoothly over the wave canvas */}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(1,16,38,0) 0%, rgba(1,16,38,0.68) 100%)',
                  }}
                />
              </div>
            ) : (
              <div
                className="w-full max-w-[520px] aspect-[492/458] rounded-[28px] border border-cyan-300/25 flex items-center justify-center"
                style={{
                  background:
                    'radial-gradient(circle at 50% 40%, rgba(14,116,214,0.45), rgba(1,12,31,0.95) 75%)',
                }}
              >
                <GraduationCap className="w-24 h-24 text-cyan-300/60" strokeWidth={1.5} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
