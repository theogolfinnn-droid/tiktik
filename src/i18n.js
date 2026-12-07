import EL from './i18n-el.js';

const KEY = 'tiktik-lang';

export const lang = (() => {
  try {
    return localStorage.getItem(KEY) || 'el';
  } catch {
    return 'el';
  }
})();

const dict = lang === 'el' ? EL : {};

globalThis.__t = (s) => (dict[s] != null ? dict[s] : s);
globalThis.__tt = (key, values) => {
  const tpl = dict[key] != null ? dict[key] : key;
  return tpl.replace(/\{(\d+)\}/g, (_, i) => (values[i] == null ? '' : values[i]));
};

if (typeof document !== 'undefined') document.documentElement.lang = lang;

export function setLang(l) {
  try {
    localStorage.setItem(KEY, l);
  } catch {}
  window.location.reload();
}
