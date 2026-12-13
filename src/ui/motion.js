// Navigation and motion (stage 5, Olivier 12–13 Dec): View Transitions API, no library.
// Only position, scale and opacity move (plus a clip that grows a page out of what was tapped).
// Android's "Remove animations" reaches the page as prefers-reduced-motion: then everything is a short fade.
import { tick } from 'svelte';
import { slide, fly, fade, scale } from 'svelte/transition';
import { cubicOut, cubicIn } from 'svelte/easing';

export const MOTION = { dur: 300, slide: 44, parent: 0.95, dim: 0.9 };
const DEC = 'cubic-bezier(0.2, 0, 0, 1)', ACC = 'cubic-bezier(0.4, 0, 1, 1)', STD = 'cubic-bezier(0.4, 0, 0.2, 1)';

export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const can = () => typeof document !== 'undefined' && !!document.startViewTransition;

// ---------- waiting for a screen to be drawn before the new picture is taken ----------
const pending = new Set();
/** A screen registers its loading here so a transition waits for it (max 600 ms). */
export function busy(p) { if (p && p.then) { pending.add(p); p.finally(() => pending.delete(p)); } return p; }
async function idle(max = 600) {
  const t0 = performance.now();
  while (pending.size && performance.now() - t0 < max) {
    await Promise.race([Promise.allSettled([...pending]), new Promise(r => setTimeout(r, max))]);
    await tick();
  }
}
export async function settle() { await tick(); await idle(); await tick(); await new Promise(r => setTimeout(r, 0)); await tick(); }

// ---------- what was tapped ----------
let lastTap = null;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', e => {
    const el = e.target?.closest?.('[data-vt], button, a, [role="button"]');
    lastTap = el ? { el, at: performance.now() } : null;
  }, { capture: true, passive: true });
}
/** The element tapped in the last second, as a box in the viewport (with its corner radius). */
export function tapped() {
  if (!lastTap || performance.now() - lastTap.at > 1200 || !lastTap.el.isConnected) return null;
  return boxOf(lastTap.el);
}
export function boxOf(el) {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return null;
  const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12;
  return { x: r.left, y: r.top, w: r.width, h: r.height, r: Math.min(rad, r.height / 2, r.width / 2), text: (el.textContent || '').trim().slice(0, 40) };
}
const onScreen = b => b && b.y >= 0 && b.y + b.h <= innerHeight - 70 && b.x >= -1 && b.x + b.w <= innerWidth + 1;
/** After going back: the same element is still where it was (same place, same text) → collapse into it. */
export function stillThere(b) {
  if (!b || !onScreen(b)) return null;
  const el = document.elementFromPoint(b.x + b.w / 2, b.y + b.h / 2)?.closest('[data-vt], button, a, [role="button"]');
  if (!el) return null;
  const n = boxOf(el);
  if (!n || (b.text && n.text !== b.text) || Math.abs(n.y - b.y) > 6 || Math.abs(n.h - b.h) > 6) return null;
  return n;
}
const inset = b => `inset(${b.y}px ${innerWidth - b.x - b.w}px ${innerHeight - b.y - b.h}px ${b.x}px round ${b.r}px)`;
const FULL = 'inset(0px 0px 0px 0px round 0px)';

// ---------- one transition at a time ----------
let current = null;
/**
 * Run `update` (which changes the screen) inside a view transition of the given kind.
 * kind: 'tab' (opts.dir ±1) | 'push' (opts.from box) | 'pop' (opts.to: function → box or null)
 *     | 'nvOpen' (opts.from) | 'nvClose' (opts.to) | 'land' (opts.to: function → box) | 'fade'
 */
export function go(kind, update, opts = {}) {
  if (!can()) return Promise.resolve(update()).then(settle);
  try { current?.skipTransition(); } catch {}
  const html = document.documentElement;
  const k = reduced() ? 'fade' : kind;
  html.dataset.vt = k;
  if (opts.bar) html.dataset.vtBar = opts.bar; else delete html.dataset.vtBar;
  const t = document.startViewTransition(async () => { await update(); await settle(); });
  current = t;
  t.ready.then(() => { clearAnims(); animate(k, opts); }).catch(() => {});
  t.finished.finally(() => { if (current === t) { current = null; clearAnims(); delete html.dataset.vt; delete html.dataset.vtBar; } });
  return t.updateCallbackDone.catch(() => {});
}

// Animations on the transition's pictures; cleared once it ends (a filled animation would otherwise
// stay attached to the next transition's pictures of the same name).
let live = [];
const clearAnims = () => { for (const a of live) { try { a.cancel(); } catch {} } live = []; };
function anim(pseudo, keyframes, o) {
  const a = document.documentElement.animate(keyframes, { duration: MOTION.dur, easing: DEC, fill: 'both', pseudoElement: pseudo, ...o });
  live.push(a); return a;
}
const OLD = '::view-transition-old(root)', NEW = '::view-transition-new(root)';
const D = () => MOTION.dur;

function parentDown(pseudo) { anim(pseudo, [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: `scale(${MOTION.parent})`, filter: `brightness(${MOTION.dim})` }]); }
function parentUp(pseudo) { anim(pseudo, [{ transform: `scale(${MOTION.parent})`, filter: `brightness(${MOTION.dim})` }, { transform: 'scale(1)', filter: 'brightness(1)' }]); }
function grow(from, dur = D()) {
  if (!from) { anim(NEW, [{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'scale(1)' }], { duration: dur * 0.7 }); return; }
  anim(NEW, [{ clipPath: inset(from) }, { clipPath: FULL }], { duration: dur });
  anim(NEW, [{ opacity: 0.35 }, { opacity: 1 }], { duration: dur * 0.5, easing: 'linear' });
}
function shrink(to, dur = D() * 0.85) {
  if (!to) {
    anim(OLD, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.96)' }], { duration: D() * 0.6, easing: ACC });
    return;
  }
  anim(OLD, [{ clipPath: FULL }, { clipPath: inset(to) }], { duration: dur, easing: ACC });
  anim(OLD, [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: dur, easing: 'linear' });
}

function animate(kind, o) {
  const d = D();
  if (kind === 'fade') {
    anim(OLD, [{ opacity: 1 }, { opacity: 0 }], { duration: d * 0.5, easing: 'linear' });
    anim(NEW, [{ opacity: 0 }, { opacity: 1 }], { duration: d * 0.5, easing: 'linear' });
    return;
  }
  if (kind === 'tab') {
    const s = (o.dir || 1) * MOTION.slide;
    anim(OLD, [{ transform: 'translateX(0)' }, { transform: `translateX(${-s}px)` }]);
    anim(OLD, [{ opacity: 1 }, { opacity: 0 }], { duration: d * 0.35, easing: 'linear' });
    anim(NEW, [{ transform: `translateX(${s}px)` }, { transform: 'translateX(0)' }]);
    anim(NEW, [{ opacity: 0 }, { opacity: 1 }], { duration: d * 0.7, delay: d * 0.3, easing: 'linear' });
    return;
  }
  if (kind === 'push' || kind === 'nvOpen') {
    parentDown(OLD);
    grow(o.from, kind === 'nvOpen' ? d * 1.1 : d);
    return;
  }
  if (kind === 'pop' || kind === 'nvClose') {
    const to = typeof o.to === 'function' ? o.to() : o.to;
    parentUp(NEW);
    shrink(to);
    return;
  }
  if (kind === 'land') {
    const to = typeof o.to === 'function' ? o.to() : o.to;
    if (!to) {   // fallback: a plain dissolve with a gentle scale-down
      anim(OLD, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.94)' }], { duration: d, easing: ACC });
      return;
    }
    const dur = d * 1.25;
    anim(OLD, [{ clipPath: FULL }, { clipPath: inset(to) }], { duration: dur, easing: STD });
    anim(OLD, [{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: dur, easing: 'linear' });
  }
}

// ---------- Svelte transitions for sheets and folds ----------
/** Bottom sheet: rises, decelerating; leaves faster, accelerating. */
export function sheetT(node, _p, { direction } = {}) {
  if (reduced()) return fade(node, { duration: 150 });
  const intro = direction !== 'out';
  return fly(node, { y: node.offsetHeight || 400, opacity: 1, duration: intro ? D() : D() * 0.8, easing: intro ? cubicOut : cubicIn });
}
export function scrimT(node, _p, { direction } = {}) {
  return fade(node, { duration: direction === 'out' ? D() * 0.8 : D() * 0.7 });
}
/** New Visit drawers: fold away / unfold. */
export function foldT(node, _p, { direction } = {}) {
  if (reduced()) return fade(node, { duration: 120 });
  const intro = direction !== 'out';
  return slide(node, { duration: intro ? D() : D() * 0.75, easing: intro ? cubicOut : cubicIn });
}
/** Chips in a drawer: come in one after another. */
export function chipT(node, { i = 0 } = {}) {
  if (reduced()) return fade(node, { duration: 120 });
  return fly(node, { y: -6, duration: D() * 0.8, delay: Math.min(i, 12) * 22 + D() * 0.15, easing: cubicOut });
}
/** A selected pill: settles in. */
export function pillT(node) {
  if (reduced()) return fade(node, { duration: 120 });
  return scale(node, { start: 0.94, opacity: 0, duration: D(), delay: D() * 0.15, easing: cubicOut });
}
