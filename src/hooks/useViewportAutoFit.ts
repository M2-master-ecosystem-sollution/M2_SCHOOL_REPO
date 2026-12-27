/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Silent Background Responsive Auto-Fit Hook
 * Synchronizes viewport dimensions, dynamic viewport height (--m2-vh),
 * device class, and fluid spacing silently in the background without
 * rendering any visible debug overlays or telemetry banners.
 */

import { useEffect } from 'react';

export type ViewportDeviceClass = 'mobile' | 'tablet' | 'desktop' | 'wide';

function resolveDeviceClass(width: number): ViewportDeviceClass {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  if (width < 1440) return 'desktop';
  return 'wide';
}

export function useViewportAutoFit(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let rafId: number | null = null;

    const applyViewportMetrics = () => {
      const root = document.documentElement;
      const vw = Math.max(window.innerWidth || 0, root.clientWidth || 0);
      const vh = window.innerHeight || root.clientHeight || 0;
      const deviceClass = resolveDeviceClass(vw);
      const orientation = vw >= vh ? 'landscape' : 'portrait';

      // Set fluid CSS custom properties used quietly by layout containers
      root.style.setProperty('--m2-vh', `${(vh * 0.01).toFixed(4)}px`);
      root.style.setProperty('--m2-vw', `${vw}px`);
      root.style.setProperty(
        '--m2-container-pad',
        deviceClass === 'mobile'
          ? '0.75rem'
          : deviceClass === 'tablet'
          ? '1.25rem'
          : deviceClass === 'desktop'
          ? '1.5rem'
          : '2rem'
      );

      root.dataset.deviceClass = deviceClass;
      root.dataset.orientation = orientation;
    };

    const scheduleUpdate = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        applyViewportMetrics();
      });
    };

    applyViewportMetrics();

    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('orientationchange', scheduleUpdate, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);
      window.visualViewport?.removeEventListener('resize', scheduleUpdate);
    };
  }, []);
}
