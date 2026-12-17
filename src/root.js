export const ROOT = (() => {
  try {
    return new URL(document.querySelector('meta[name="tiktik-root"]')?.content || './', window.location.href).href;
  } catch {
    return './';
  }
})();
export const NESTED = typeof document !== 'undefined' && !!document.querySelector('meta[name="tiktik-root"]');
