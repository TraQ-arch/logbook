// Short memory of pages within one session of use (Olivier, 12 Dec): each tab keeps its scroll, search, view and
// filters while TraQ is in use; after more than 10 minutes off screen the next opening starts fresh.
// Back always returns to the exact spot; a page opened anew starts at the top.
export const SESSION_MS = 10 * 60000;
let memo = {}, hiddenAt = null;
const resets = new Set();

export const recall = (key, fallback) => (key in memo ? structuredClone(memo[key]) : fallback);
export const keepIn = (key, value) => { memo[key] = structuredClone(value); };
export const forget = prefix => { for (const k of Object.keys(memo)) if (k === prefix || k.startsWith(prefix + ':')) delete memo[k]; };
export function resetSession() { memo = {}; for (const f of resets) f(); }
export const onSessionReset = f => (resets.add(f), () => resets.delete(f));
// Called on visibilitychange: returns true when the session was reset
export function visibility(hidden, now = Date.now()) {
  if (hidden) { hiddenAt = now; return false; }
  const away = hiddenAt === null ? 0 : now - hiddenAt; hiddenAt = null;
  if (away > SESSION_MS) { resetSession(); return true; }
  return false;
}

// Scroll: put the window back at y once the page is tall enough (content may load a moment later),
// for up to 1.5 s, stopping as soon as the person touches or scrolls the page.
let run = 0;
export function restoreScroll(y) {
  if (!y) return toTop();
  const id = ++run, t0 = performance.now();
  let touched = false;
  const stop = () => (touched = true);
  window.addEventListener('touchstart', stop, { once: true, passive: true });
  window.addEventListener('wheel', stop, { once: true, passive: true });
  window.addEventListener('keydown', stop, { once: true });
  const step = () => {
    if (id !== run || touched) return;
    if (Math.abs(window.scrollY - y) > 2 && document.documentElement.scrollHeight >= y + window.innerHeight - 2) window.scrollTo(0, y);
    if (performance.now() - t0 < 1500) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
export const toTop = () => { run++; window.scrollTo(0, 0); };
