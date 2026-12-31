// Every figure New Visit and the Visit view show for one visit, from its facts and the logged history.
import { baseFigures, readouts, visitSortKey } from './compute.js';
import { byTags, valueByTags } from './tagfair.js';
import { fairTip, profileRecommendedTip, tipTag, value } from './formulas.js';

const has = x => x !== null && x !== undefined && x !== '';

// enriched: computeAll() output (logged visits, chronological). v: the visit being entered or viewed.
export function liveFigures(v, { employees, rules, settings, enriched }) {
  const s = settings;
  const base = baseFigures({ ...v, duration: v.duration || null }, { employees, rules, settings });
  const key = has(v.date) ? visitSortKey(v) : '~';
  const earlier = enriched.filter(o => o.id !== v.id && visitSortKey(o) < key);
  const r = readouts(base, earlier, s);
  const mine = has(v.employeeId) ? earlier.filter(o => o.employeeId === v.employeeId) : [];
  const profileTip = profileRecommendedTip(mine, s);
  const dur = v.duration || null;
  // Before any code is ticked, LIVE shows the profile Recommended Tip (90 min, scaled to today's duration), faded
  const liveTip = has(base.live) ? base.live : has(profileTip) ? profileTip * (dur || 90) / 90 : null;
  const liveFaded = !has(base.live);
  // Live Value: with the tip entered, or previewed as if the LIVE tip were paid
  let val = base.value, valuePreview = false, parts = base.parts ?? null;
  if (!has(val) && !has(v.tip) && has(base.live) && has(v.fee) && dur) {
    if (byTags(s)) { const x = valueByTags({ service: base.service, E: base.E, duration: dur, fee: v.fee, tip: base.live, date: v.date, fair: base.made.fair, floor: base.made.floor }, s); val = x?.H ?? null; parts = x?.parts ?? null; }
    else val = value({ S: base.S, E: base.E, kind: v.kind, duration: dur, fee: v.fee, tip: base.live, lmax: base.lmax, rating: v.rating }, s)?.H ?? null;
    valuePreview = has(val);
  }
  return {
    ...base, ...r, formula: s.formula, parts, profileTip, liveTip, liveFaded, valueShown: val, valuePreview,
    vsFair: has(v.tip) && has(base.live) ? v.tip - base.live : null,
    tag: tipTag(v.tip, base.live, base.floor, s),
  };
}

// The history copy saved when a visit is logged: what the screen showed, and by which formula
export function shownCopy(f) {
  const r = x => (has(x) ? Math.round(x / 1000) * 1000 : null);
  return { prev: r(f.prev), past: r(f.past), tier: r(f.tier), live: r(f.live), rec: has(f.rec) ? Math.round(f.rec * 10) / 10 : null, ...(f.formula === 'tags' ? { formula: 'tags' } : {}) };
}

export { fairTip };
