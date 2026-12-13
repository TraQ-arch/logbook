// Appearance (stage 5, Part C): light | dark and low | high contrast, as colour sets (src/theme.css).
// A preference of this phone: kept in localStorage so it applies before the first screen is drawn; light + low by default.
const KEY = 'traq.appearance';
export function getAppearance() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '{}'); return { theme: a.theme === 'dark' ? 'dark' : 'light', contrast: a.contrast === 'high' ? 'high' : 'low' }; }
  catch { return { theme: 'light', contrast: 'low' }; }
}
export function applyAppearance(a = getAppearance()) {
  if (typeof document === 'undefined') return a;
  const h = document.documentElement;
  if (a.theme === 'dark') h.dataset.theme = 'dark'; else delete h.dataset.theme;
  if (a.contrast === 'high') h.dataset.contrast = 'high'; else delete h.dataset.contrast;
  // The phone's status bar follows the page colour
  requestAnimationFrame(() => document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.body).backgroundColor));
  return a;
}
export function setAppearance(patch) {
  const a = { ...getAppearance(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(a)); } catch {}
  return applyAppearance(a);
}
