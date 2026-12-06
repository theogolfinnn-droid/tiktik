import { useEffect, useState } from 'react';

const KEY = 'tiktik-theme';
const read = () => {
  try {
    return localStorage.getItem(KEY) || 'system';
  } catch {
    return 'system';
  }
};

export function applyTheme(t = read()) {
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1115' : '#f6f7f9');
}

export function useTheme() {
  const [theme, setThemeState] = useState(read);
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [theme]);
  const setTheme = (t) => {
    try {
      localStorage.setItem(KEY, t);
    } catch {}
    setThemeState(t);
  };
  return [theme, setTheme];
}
