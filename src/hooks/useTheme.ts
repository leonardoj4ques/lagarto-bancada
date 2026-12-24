import { useEffect, useState } from 'react';
import type { UiThemePreference } from '../utils/storage';

export type ResolvedTheme = 'light' | 'dark';

const LIGHT_THEME_COLOR = '#F4EFE6';
const DARK_THEME_COLOR = '#141210';

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveTheme(
  preference: UiThemePreference,
  systemTheme: ResolvedTheme
): ResolvedTheme {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return systemTheme;
}

/**
 * Resolves the active theme ('light' | 'dark'), reacts to OS theme changes when set to 'system',
 * updates <html data-theme="...">, and keeps the iOS/Android PWA status-bar theme-color in sync.
 */
export function useTheme(preference: UiThemePreference): ResolvedTheme {
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      setSystemTheme(mq.matches ? 'dark' : 'light');
    };
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const resolved = resolveTheme(preference, systemTheme);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = resolved;
    const meta = document.getElementById('lagarto-theme-color');
    if (meta) {
      meta.setAttribute('content', resolved === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
    }
  }, [resolved]);

  return resolved;
}
