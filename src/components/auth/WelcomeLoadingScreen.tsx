/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pre-Login Welcome & Loading Screen
 * Deep midnight-navy wave background, glowing M2 sky-blue squircle badge,
 * two-tone title, animated slim progress bar, and Enter Portal action.
 */

import React, { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { useAppLanguage } from '../../core/i18n';

interface WelcomeLoadingScreenProps {
  onEnterPortal: () => void;
}

export const WelcomeLoadingScreen: React.FC<WelcomeLoadingScreenProps> = ({
  onEnterPortal,
}) => {
  const { language } = useAppLanguage();
  const [progress, setProgress] = useState(14);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = 2200;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / duration);
      // Smooth ease-out curve from 14% to 100%
      const eased = 1 - Math.pow(1 - ratio, 3);
      setProgress(14 + eased * 86);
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
    }, 220);
  };

  const isHausa = language === 'ha';

  return (
    <div
      data-testid="welcome-loading-screen"
      className={`fixed inset-0 z-50 min-h-[100dvh] w-full overflow-hidden flex flex-col items-center justify-center select-none transition-opacity duration-300 ${
        leaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(ellipse 90% 60% at 50% 32%, #07385f 0%, #03203b 48%, #020c1b 100%)',
      }}
    >
      {/* Subtle top glow aura */}
      <div
        className="pointer-events-none absolute top-[18%] left-1/2 -translate-x-1/2 w-[32rem] h-[32rem] rounded-full opacity-35 blur-3xl"
        style={{
          background: 'radial-gradient(circle, #1d8fe8 0%, transparent 70%)',
        }}
        aria-hidden="true"
      />

      {/* Mid-screen silky translucent wave ribbons */}
      <svg
        viewBox="0 0 1440 360"
        preserveAspectRatio="none"
        className="pointer-events-none absolute top-[34%] left-0 w-full h-[38vh] opacity-60"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="m2MidWaveFill1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.16" />
            <stop offset="50%" stopColor="#0284c7" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="m2MidWaveStroke" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.18" />
            <stop offset="48%" stopColor="#38bdf8" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#a5f3fc" stopOpacity="0.32" />
          </linearGradient>
        </defs>
        <path
          d="M0,120 C240,220 420,250 720,145 C1020,40 1220,40 1440,130 L1440,360 L0,360 Z"
          fill="url(#m2MidWaveFill1)"
        />
        <path
          d="M0,140 C260,245 480,260 760,150 C1020,48 1220,58 1440,155"
          fill="none"
          stroke="url(#m2MidWaveStroke)"
          strokeWidth="2"
        />
        <path
          d="M0,95 C280,195 500,230 780,120 C1040,18 1240,32 1440,115"
          fill="none"
          stroke="url(#m2MidWaveStroke)"
          strokeWidth="1.25"
          opacity="0.65"
        />
        <path
          d="M0,190 C290,285 520,275 810,175 C1070,85 1250,90 1440,195"
          fill="none"
          stroke="url(#m2MidWaveStroke)"
          strokeWidth="1.1"
          opacity="0.45"
        />
      </svg>

      {/* Bottom ocean-teal layered waves */}
      <svg
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 left-0 w-full h-[30vh]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="m2BotWave1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#08597d" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#0a4a6b" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#0c6e91" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="m2BotWave2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#074463" stopOpacity="0.88" />
            <stop offset="50%" stopColor="#0b5375" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#086085" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="m2BotLine" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#7dd3fc" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <path
          d="M0,125 C210,35 430,45 690,120 C950,195 1190,155 1440,55 L1440,320 L0,320 Z"
          fill="url(#m2BotWave1)"
        />
        <path
          d="M0,125 C210,35 430,45 690,120 C950,195 1190,155 1440,55"
          fill="none"
          stroke="url(#m2BotLine)"
          strokeWidth="1.5"
        />
        <path
          d="M0,185 C260,110 520,175 790,135 C1060,95 1270,120 1440,175 L1440,320 L0,320 Z"
          fill="url(#m2BotWave2)"
        />
        <path
          d="M0,185 C260,110 520,175 790,135 C1060,95 1270,120 1440,175"
          fill="none"
          stroke="url(#m2BotLine)"
          strokeWidth="1.2"
          opacity="0.7"
        />
      </svg>

      {/* Main Centered Content */}
      <div className="relative z-10 w-full max-w-md px-6 flex flex-col items-center text-center">
        {/* Vibrant Sky-Blue M2 Squircle App Icon */}
        <div
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-[26px] sm:rounded-[30px] flex items-center justify-center mb-10 sm:mb-12"
          style={{
            background:
              'linear-gradient(145deg, #52ccff 0%, #279bf8 48%, #0e72db 100%)',
            boxShadow:
              '0 18px 42px rgba(14, 114, 219, 0.48), 0 0 0 1px rgba(255, 255, 255, 0.24) inset, 0 -8px 20px rgba(0, 62, 138, 0.28) inset',
          }}
        >
          <span className="text-[2.25rem] sm:text-[2.6rem] font-extrabold tracking-tight text-white leading-none pr-1">
            M2
          </span>
          <GraduationCap
            className="absolute top-3.5 right-3.5 w-6 h-6 sm:w-7 sm:h-7 text-white/95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.2)]"
            strokeWidth={2}
          />
        </div>

        {/* Two-Tone Hero Title */}
        <h1 className="text-[2.15rem] sm:text-[2.65rem] font-bold tracking-tight leading-[1.14] text-white mb-4">
          {isHausa ? (
            <>
              Barka da zuwa{' '}
              <span className="text-[#36b3ff]">M2</span>
              <span className="block text-[#36b3ff]">Schools</span>
            </>
          ) : (
            <>
              Welcome to{' '}
              <span className="text-[#36b3ff]">M2</span>
              <span className="block text-[#36b3ff]">Schools</span>
            </>
          )}
        </h1>

        {/* Concise Subtitle */}
        <p className="text-sm sm:text-[15px] text-slate-300/90 leading-relaxed max-w-[19rem] sm:max-w-[22rem] mb-16 sm:mb-20">
          {isHausa
            ? 'Manhajar makaranta guda daya don karatu, rajista, kudin makaranta, albashi, da gudanar da ayyukan makaranta.'
            : 'A unified school platform for academics, attendance, fees, staff payroll, and campus operations.'}
        </p>

        {/* Sleek Animated Loading Progress Bar */}
        <div
          className="w-60 sm:w-72 h-[3px] rounded-full bg-white/15 overflow-hidden mb-7"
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
                'linear-gradient(90deg, #1fa3f5 0%, #5fd3ff 55%, #36b3ff 100%)',
              boxShadow: '0 0 12px rgba(54, 179, 255, 0.75)',
            }}
          />
        </div>

        {/* Enter Portal Action Button */}
        <button
          type="button"
          onClick={handleEnter}
          data-testid="enter-portal-btn"
          className="px-10 py-3.5 rounded-2xl bg-[#0c213c]/90 hover:bg-[#123057] active:scale-[0.98] border border-sky-300/20 text-white font-semibold text-sm sm:text-base tracking-wide shadow-[0_14px_30px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all cursor-pointer"
        >
          {isHausa ? 'Shiga Portal' : 'Enter Portal'}
        </button>
      </div>
    </div>
  );
};
