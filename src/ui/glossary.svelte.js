// The glossary card on top of the screen (stage 5, Part C): which figure, for which case.
// openGloss(key, { visitId }) for a visit's figures, or openGloss(card) with a card already made (engine/glossary.js).
export const gloss = $state({ open: null });
export function openGloss(key, ctx = {}) {
  gloss.open = typeof key === 'object' ? { card: key } : { key, ...ctx };
  try { navigator.vibrate?.(8); } catch {}
}
export const closeGloss = () => { gloss.open = null; };
/** use:holdGloss={() => card}: a long press opens the card where a tap already opens something else. */
/*  The click that follows the long press is swallowed, so the profile does not open as well. */
export function holdGloss(node, make) {
  let t = null, at = null, eat = false;
  const down = e => { eat = false; at = { x: e.clientX, y: e.clientY }; t = setTimeout(() => { t = null; const c = typeof make === 'function' ? make() : make; if (c) { eat = true; openGloss(c); } }, 500); };
  const move = e => { if (t && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 10) { clearTimeout(t); t = null; } };
  const up = () => { if (t) { clearTimeout(t); t = null; } };
  const click = e => { if (eat) { eat = false; e.preventDefault(); e.stopPropagation(); } };
  node.addEventListener('pointerdown', down); node.addEventListener('pointermove', move);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => node.addEventListener(n, up));
  node.addEventListener('click', click, true);
  node.addEventListener('contextmenu', e => e.preventDefault());
  return { update(m) { make = m; }, destroy() { clearTimeout(t); } };
}

// Profile cards: the person's or place's visits, and the same figures for everyone (where it sits)
import { data } from './store.svelte.js';
import { fullProfileCard, recCard, allowanceCard, paceCard } from '../engine/glossary.js';
import { profileStats } from '../engine/labels.js';
import { mean } from '../engine/stats.js';
import { todayISO } from '../engine/everyday.js';
let cache = { D: null, emp: null, loc: null };
function everyone(D, type) {
  if (cache.D !== D) cache = { D, emp: null, loc: null };
  const key = type === 'employee' ? 'emp' : 'loc';
  if (cache[key]) return cache[key];
  const s = D.settings, asOf = todayISO(s.timezone), field = type === 'employee' ? 'employeeId' : 'locationId';
  const by = new Map();
  for (const v of D.enriched) if (v[field]) { if (!by.has(v[field])) by.set(v[field], []); by.get(v[field]).push(v); }
  cache[key] = [...by].filter(([id]) => { const r = (type === 'employee' ? D.empMap : D.locMap).get(id); return r && !r.retired && !r.archived; }).map(([id, vs]) => {
    const st = profileStats(vs, asOf);
    const gaps = vs.filter(x => x.rating != null && x.ome != null && x.ohim != null).map(x => x.rating - (s.rating.a + s.rating.ome * x.ome + s.rating.ohim * x.ohim));
    return { id, G: st.nG >= s.labels.generosity.minVisits ? st.G : null, sd: st.nRated >= s.labels.consistency.minRated ? st.ratingSd : null, feel: gaps.length >= s.labels.feelGapMin ? mean(gaps) : null };
  });
  return cache[key];
}
/** The card for a profile figure: key = feel | generosity | consistency | retention | diversity | staff */
export function profileGloss(key, type, id, extra = {}) {
  const D = data(); if (!D) return null;
  const rec = type === 'employee' ? D.empMap.get(id) : D.locMap.get(id);
  const field = type === 'employee' ? 'employeeId' : 'locationId';
  const visits = D.enriched.filter(v => v[field] === id);
  return fullProfileCard(key, { type, rec, visits }, { settings: D.settings, allProfiles: everyone(D, type), asOf: todayISO(D.settings.timezone), retired: !!(rec?.retired || rec?.archived), empMap: D.empMap, ...extra });
}
export const recGloss = (cat, r) => { const D = data(); return D ? recCard(cat, r, { settings: D.settings }) : null; };
export const allowanceGloss = (group, base) => { const D = data(); return D ? allowanceCard(D.settings, { group, base }) : null; };
export const paceGloss = (P, endLabel) => { const D = data(); return D ? paceCard(P, D.settings, { endLabel }) : null; };
