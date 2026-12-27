/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Module Navigation Header
 * 3-Zone layout across all modules: Back + Home (Left) | Module Name (Center) | Next (Right)
 */

import React from 'react';
import { ChevronLeft, ChevronRight, Home } from 'lucide-react';
import { RoleSkinTheme } from '../../core/theme-skins';

interface ModuleNavigationHeaderProps {
  moduleName: string;
  previousModuleName?: string | null;
  nextModuleName?: string | null;
  canGoBack: boolean;
  canGoNext: boolean;
  isHome?: boolean;
  onBack: () => void;
  onHome: () => void;
  onNext: () => void;
  currentStep?: number;
  totalSteps?: number;
  roleSkin: RoleSkinTheme;
}

export const ModuleNavigationHeader: React.FC<ModuleNavigationHeaderProps> = ({
  moduleName,
  previousModuleName,
  nextModuleName,
  canGoBack,
  canGoNext,
  isHome = false,
  onBack,
  onHome,
  onNext,
  currentStep = 0,
  totalSteps = 0,
  roleSkin,
}) => {
  return (
    <nav
      aria-label="Module Navigation"
      className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 sm:gap-4 px-2 sm:px-4 py-2 sm:py-2.5 rounded-xl ${roleSkin.headerClass} border-2 ${roleSkin.sidebarBorder} shadow-[0_14px_38px_-6px_rgba(0,0,0,0.75),0_6px_16px_rgba(0,0,0,0.6)]`}
    >
      {/* Left: Back & Home Buttons */}
      <div className="justify-self-start flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={onBack}
          disabled={!canGoBack}
          title={previousModuleName ? `Back to ${previousModuleName} (Alt+Left)` : 'No previous module'}
          aria-label={previousModuleName ? `Back to ${previousModuleName}` : 'Back'}
          className={`inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg border-2 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
            canGoBack
              ? `bg-slate-900/85 hover:bg-slate-800/95 ${roleSkin.sidebarBorder} text-slate-200 hover:text-white cursor-pointer shadow-[0_6px_18px_rgba(0,0,0,0.65)]`
              : 'bg-slate-950/50 border-slate-800/70 text-slate-500 opacity-50 cursor-not-allowed'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="hidden min-[360px]:inline">Back</span>
        </button>

        <button
          type="button"
          onClick={onHome}
          title="Return to Dashboard Home"
          aria-label="Home"
          aria-current={isHome ? 'page' : undefined}
          className={`inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg border-2 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-all cursor-pointer ${
            isHome
              ? `${roleSkin.activeModuleClass} text-white font-semibold`
              : `bg-slate-900/85 hover:bg-slate-800/95 ${roleSkin.sidebarBorder} text-slate-200 hover:text-white shadow-[0_6px_18px_rgba(0,0,0,0.65)]`
          }`}
        >
          <Home className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden min-[360px]:inline">Home</span>
        </button>
      </div>

      {/* Middle: Module Name Centered */}
      <div className="justify-self-center text-center min-w-0 w-full px-1">
        <h1 className="text-xs sm:text-base font-bold text-white tracking-tight truncate">
          {moduleName}
        </h1>
      </div>

      {/* Right: Next Button */}
      <div className="justify-self-end flex items-center">
        <button
          type="button"
          onClick={onNext}
          disabled={!canGoNext}
          title={nextModuleName ? `Next: ${nextModuleName} (Alt+Right)` : 'No next module'}
          aria-label={nextModuleName ? `Next to ${nextModuleName}` : 'Next'}
          className={`inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg border-2 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
            canGoNext
              ? `bg-slate-900/85 hover:bg-slate-800/95 ${roleSkin.sidebarBorder} text-slate-200 hover:text-white cursor-pointer shadow-[0_6px_18px_rgba(0,0,0,0.65)]`
              : 'bg-slate-950/50 border-slate-800/70 text-slate-500 opacity-50 cursor-not-allowed'
          }`}
        >
          <span className="hidden min-[360px]:inline">Next</span>
          <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        </button>
      </div>
    </nav>
  );
};
