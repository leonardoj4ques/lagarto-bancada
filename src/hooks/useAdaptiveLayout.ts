import { useEffect, useMemo, useState } from 'react';
import type { UiDensityPreference } from '../utils/storage';

export type ViewportCategory = 'compact-mobile' | 'mobile' | 'tablet' | 'desktop';
export type ResolvedDensity = 'compact' | 'comfortable';

export interface AdaptiveLayoutInfo {
  width: number;
  height: number;
  viewport: ViewportCategory;
  orientation: 'portrait' | 'landscape';
  isShortLandscape: boolean;
  isCoarsePointer: boolean;
  isStandalone: boolean;
  resolvedDensity: ResolvedDensity;
  deviceSummary: string;
}

function readEnvironmentMetrics() {
  if (typeof window === 'undefined') {
    return {
      width: 390,
      height: 844,
      isCoarsePointer: true,
      isStandalone: false,
    };
  }
  const vv = window.visualViewport;
  const width = Math.round(vv?.width ?? window.innerWidth);
  const height = Math.round(vv?.height ?? window.innerHeight);
  const isCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  const isStandalone =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  return { width, height, isCoarsePointer, isStandalone };
}

export function classifyViewport(width: number): ViewportCategory {
  if (width < 360) return 'compact-mobile';
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

export function resolveEffectiveDensity(
  preference: UiDensityPreference,
  metrics: { width: number; height: number; orientation: 'portrait' | 'landscape' }
): ResolvedDensity {
  if (preference === 'compact' || preference === 'comfortable') {
    return preference;
  }
  if (metrics.width < 380) return 'compact';
  if (metrics.orientation === 'landscape' && metrics.height <= 540) return 'compact';
  return 'comfortable';
}

export function useAdaptiveLayout(densityPreference: UiDensityPreference): AdaptiveLayoutInfo {
  const [metrics, setMetrics] = useState(readEnvironmentMetrics);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;

    const sync = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        setMetrics(readEnvironmentMetrics());
      });
    };

    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.visualViewport?.addEventListener('resize', sync);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.visualViewport?.removeEventListener('resize', sync);
    };
  }, []);

  const info = useMemo<AdaptiveLayoutInfo>(() => {
    const viewport = classifyViewport(metrics.width);
    const orientation: 'portrait' | 'landscape' =
      metrics.width > metrics.height ? 'landscape' : 'portrait';
    const isShortLandscape = orientation === 'landscape' && metrics.height <= 540;
    const resolvedDensity = resolveEffectiveDensity(densityPreference, {
      width: metrics.width,
      height: metrics.height,
      orientation,
    });

    const viewportLabel =
      viewport === 'compact-mobile'
        ? 'Celular compacto'
        : viewport === 'mobile'
          ? 'Celular'
          : viewport === 'tablet'
            ? 'Tablet'
            : 'Desktop';
    const orientationLabel = orientation === 'landscape' ? 'Paisagem' : 'Retrato';
    const inputLabel = metrics.isCoarsePointer ? 'Toque' : 'Mouse';

    return {
      width: metrics.width,
      height: metrics.height,
      viewport,
      orientation,
      isShortLandscape,
      isCoarsePointer: metrics.isCoarsePointer,
      isStandalone: metrics.isStandalone,
      resolvedDensity,
      deviceSummary: `${viewportLabel} · ${orientationLabel} · ${metrics.width} × ${metrics.height} px · ${inputLabel}`,
    };
  }, [metrics, densityPreference]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.density = info.resolvedDensity;
    root.dataset.viewport = info.viewport;
    root.dataset.orientation = info.orientation;
    root.dataset.shortLandscape = info.isShortLandscape ? 'true' : 'false';
  }, [info.resolvedDensity, info.viewport, info.orientation, info.isShortLandscape]);

  return info;
}
