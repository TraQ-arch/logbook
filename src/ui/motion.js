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
    const el = e.target?.closest?.('[data-vt]:not(html), button, a, [role="button"]');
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
  return { x: r.left, y: r.top, w: r.width, h: r.height, r: Math.min(rad, r.height / 2, r.width / 2), text: (el.textContent || '').trim().slice(0, 40), c: colorOf(el) };
}
// The colour a thing shows: its own background, else the first coloured box around it.
const clear = c => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);
export function colorOf(el) {
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor;
    if (!clear(c)) return c;
  }
  return getComputedStyle(document.body).backgroundColor;
}
// The colour of the screen shown now (the page under its header).
// Found by walking down the full-width boxes of the app, not by hit-testing (see stillThere).
function screenColor() {
  let e = document.getElementById('app');
  for (let d = 0; e && d < 5; d++) {
    const c = getComputedStyle(e).backgroundColor;
    if (!clear(c)) return c;
    e = [...e.children].find(x => x.getBoundingClientRect().width >= innerWidth * 0.9 && getComputedStyle(x).position !== 'fixed');
  }
  return getComputedStyle(document.body).backgroundColor;
}
const onScreen = b => b && b.y >= 0 && b.y + b.h <= innerHeight - 70 && b.x >= -1 && b.x + b.w <= innerWidth + 1;
/** After going back: the same element is still where it was (same place, same text) → collapse into it.
 *  Found by its box and text, not by hit-testing (during a view transition every hit lands on the page). */
export function stillThere(b) {
  if (!b || !onScreen(b)) return null;
  for (const el of document.querySelectorAll('[data-vt]:not(html), button, a, [role="button"]')) {
    const r = el.getBoundingClientRect();
    if (Math.abs(r.top - b.y) > 6 || Math.abs(r.left - b.x) > 6 || Math.abs(r.height - b.h) > 6 || Math.abs(r.width - b.w) > 6) continue;
    const n = boxOf(el);
    if (n && (!b.text || n.text === b.text)) return n;
  }
  return null;
}
const inset = b => `inset(${b.y}px ${innerWidth - b.x - b.w}px ${innerHeight - b.y - b.h}px ${b.x}px round ${b.r}px)`;
const FULL = 'inset(0px 0px 0px 0px round 0px)';

// ---------- the coloured shape that grows out of a capsule (Olivier's prototype, artboard 27) ----------
// A tiny element named "morph" exists during the transition; its picture group is drawn by hand: it starts as
// the tapped capsule (its place, corners and colour), grows to the full screen while turning into the page's
// colour, and hands over to the page as the page's content fades in. Back runs the same in reverse.
let morphEl = null;
function morphOn() {
  if (!morphEl) {
    morphEl = document.createElement('div');
    morphEl.setAttribute('aria-hidden', 'true');
    morphEl.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;pointer-events:none;opacity:0.01;view-transition-name:morph;';
  }
  if (!morphEl.isConnected) document.body.appendChild(morphEl);
}
function morphOff() { morphEl?.remove(); }
const FULLBOX = () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight, r: 0 });
const geo = (b, c, opacity) => ({ transform: `translate(${b.x}px, ${b.y}px)`, width: b.w + 'px', height: b.h + 'px', borderRadius: b.r + 'px', backgroundColor: c, opacity });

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
  // The colour of the page being left (for Back: the shape starts in it)
  opts.leaving = (k === 'pop' || k === 'nvClose') ? screenColor() : null;
  const useMorph = ['push', 'nvOpen', 'pop', 'nvClose'].includes(k);
  if (useMorph) morphOn();
  if (opts.bar) html.dataset.vtBar = opts.bar; else delete html.dataset.vtBar;
  const t = document.startViewTransition(async () => {
    await update(); await settle();
    if (typeof opts.to === 'function') { const f = opts.to; opts.to = f(); }
    if (k === 'push' || k === 'nvOpen') opts.arriving = screenColor();
  });
  current = t;
  t.ready.then(() => { clearAnims(); animate(k, opts); }).catch(() => {});
  t.finished.finally(() => { if (current === t) { current = null; clearAnims(); morphOff(); delete html.dataset.vt; delete html.dataset.vtBar; } });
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
const OLD = '::view-transition-old(root)', NEW = '::view-transition-new(root)', MORPH = '::view-transition-group(morph)';
const D = () => MOTION.dur;

function parentDown(pseudo) { anim(pseudo, [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: `scale(${MOTION.parent})`, filter: `brightness(${MOTION.dim})` }]); }
function parentUp(pseudo) { anim(pseudo, [{ transform: `scale(${MOTION.parent})`, filter: `brightness(${MOTION.dim})` }, { transform: 'scale(1)', filter: 'brightness(1)' }]); }
function grow(from, dur = D(), arriving = null) {
  if (!from) { anim(NEW, [{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'scale(1)' }], { duration: dur * 0.7 }); return; }
  // Olivier's prototype (artboard 27): the page opens as the tapped capsule, in its colour, and grows to the full
  // screen over the whole 300 ms (decelerating; 19 Dec: no longer done at 85%, it read too fast); its colour turns
  // into the page's; the page's content appears over the last part. Drawn as the page clipped to the shape,
  // under a coloured layer of the same shape that fades away.
  const pc = arriving || screenColor(), F = FULLBOX();
  anim(MORPH, [{ ...geo(from, null), offset: 0 }, { ...geo(F, null), offset: 1 }].map(stripUndef), { duration: dur, easing: DEC });
  anim(MORPH, [{ backgroundColor: from.c }, { backgroundColor: pc, offset: 0.65 }, { backgroundColor: pc }], { duration: dur, easing: 'linear' });
  anim(MORPH, [{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0, offset: 1 }], { duration: dur, easing: 'linear' });
  anim(NEW, [{ clipPath: inset(from) }, { clipPath: FULL }], { duration: dur, easing: DEC });
}
function shrink(to, leaving, dur = D() * 0.85) {
  if (!to) {
    anim(OLD, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.96)' }], { duration: D() * 0.6, easing: ACC });
    return;
  }
  // Reverse (19 Dec, after the phone test: the content stayed in the shrinking shape and vanished at the end in a
  // flash): the page's content fades out during the first third, so what closes into the capsule is plain colour,
  // and the coloured layer takes the capsule's colour and hands over to the real capsule at the very end.
  const F = FULLBOX(), pc = leaving || to.c;
  anim(OLD, [{ clipPath: FULL, offset: 0, easing: ACC }, { clipPath: inset(to), offset: 0.9 }, { clipPath: inset(to) }], { duration: dur, easing: 'linear' });
  anim(OLD, [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }], { duration: dur, easing: 'linear' });
  anim(MORPH, [{ ...geo(F, null), offset: 0, easing: ACC }, { ...geo(to, null), offset: 0.9 }, { ...geo(to, null) }].map(stripUndef), { duration: dur, easing: 'linear' });
  anim(MORPH, [{ backgroundColor: pc }, { backgroundColor: pc, offset: 0.35 }, { backgroundColor: to.c, offset: 0.9 }, { backgroundColor: to.c }], { duration: dur, easing: 'linear' });
  anim(MORPH, [{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: dur, easing: 'linear' });
}
const stripUndef = k => { for (const x in k) if (k[x] === undefined || k[x] === null) delete k[x]; return k; };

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
    grow(o.from, kind === 'nvOpen' ? d * 1.1 : d, o.arriving);
    return;
  }
  if (kind === 'pop' || kind === 'nvClose') {
    const to = typeof o.to === 'function' ? o.to() : o.to;
    parentUp(NEW);
    shrink(to, o.leaving);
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
