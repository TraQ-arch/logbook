// The fair tip and Value worked out from the tags themselves (settings.formula = 'tags'; the earlier formula, a line
// on the service score, stays usable as 'line'). The table of amounts is the owner's and arrives with his settings:
// nothing here names a tag or a kind.
// settings.fairTags: { start, openEach, openMax, plus, topMore, lowRating: { under, floor },
//   tags: { 'Ome:x' | 'Ohim:x' | 'both:x': { k, good, top, floor } }, floors: { id: { base, other } } }
//   k: money for this tag · good: counts among the first good tags · top: 1 or 2, only the highest counts in full
import { clamp } from './stats.js';
import { groupOf, isBaseGroup } from './settings.js';

const has = x => x !== null && x !== undefined && x !== '';
export const byTags = s => s.formula === 'tags' && !!s.fairTags;

// The fee reference (and the level of the tip amounts) in force on a date: the first one, then each dated change
export function feeRefAt(s, date) {
  let r = { from: null, amount: s.feeRef, tips: 1 };
  for (const x of [...(s.feeRefs || [])].sort((a, b) => (a.from < b.from ? -1 : 1))) if (has(date) && x.from <= date) r = { tips: 1, ...x };
  return r;
}

export const tagEntry = (s, sys, code) => { const t = s.fairTags?.tags || {}; return t['both:' + code] ? ['both', t['both:' + code]] : [sys, t[`${sys}:${code}`] || null]; };

// Every distinct tag of a visit with its amount; a tag shared by both sides counts once
export function tagsOf(visit, s) {
  const seen = new Map();
  for (const [sys, list] of [['Ome', visit.omeCodes], ['Ohim', visit.ohimCodes]]) for (const code of list || []) {
    const [side, e] = tagEntry(s, sys, code), id = side + ':' + code;
    if (!seen.has(id)) seen.set(id, { id, side, code, k: e?.k ?? 0, good: !!e?.good, top: e?.top || 0, floor: e?.floor || null });
  }
  return [...seen.values()];
}

// The fair tip for 90 minutes and everything it is made of. v: a visit (codes, +0.5 ticks, kind, rating, date).
export function fairParts(v, s) {
  const f = s.fairTags, up = feeRefAt(s, v.date).tips, m = x => (up === 1 ? x : Math.round((x * up) / 1000) * 1000);
  const side = isBaseGroup(s, groupOf(s, v.kind)) ? 'base' : 'other';
  const tags = tagsOf(v, s).map(t => ({ ...t, k: m(t.k) }));
  const tops = tags.filter(t => t.top).sort((a, b) => b.k - a.k), plain = tags.filter(t => !t.top);
  const start = m(f.start), each = plain.reduce((n, t) => n + t.k, 0), nGood = Math.min(f.openMax, plain.filter(t => t.good).length), good = nGood * m(f.openEach);
  const top = tops.length ? tops[0].k + (tops.length - 1) * m(f.topMore) : 0;
  const nPlus = (v.omePlus ? 1 : 0) + (v.ohimPlus ? 1 : 0), sum = start + each + good + top, plus = sum * f.plus * nPlus;
  const fl = id => m(f.floors[id]?.[side] ?? 0);
  let floor = Math.max(0, ...tags.map(t => fl(t.floor)));
  if (has(v.rating) && f.lowRating && v.rating < f.lowRating.under) floor = Math.min(floor, fl(f.lowRating.floor));
  const raw = sum + plus;
  return { start, tags, each, nGood, good, openEach: m(f.openEach), tops, top, nPlus, plus, raw, floor, fair: Math.max(raw, floor) };
}

// The service Value sees: both sides with their bonus
export const fullService = (sc, s) => s.service.ohim * (sc.ohim + (sc.ohimBonus || 0)) + s.service.ome * (sc.ome + (sc.omeBonus || 0));
// The service that, with usual looks, gives exactly the fair point
export const ordinaryService = s => ((s.fairPoint - s.worth.base) / s.worth.quality - s.qualityE * s.eMedian) / (1 - s.qualityE);

// Value from the fair point: service + looks + tip + fee. fair, floor: for 90 minutes.
// A tip under fair adds little by little (1 point per tipPer), up to leanMax; nothing more under the floor.
export function valueByTags({ service, E, duration, fee, tip, date, fair, floor }, s) {
  if (!has(service) || !has(fee) || !has(tip) || !duration || !has(fair)) return null;
  const w = s.worth, p90 = x => (x * 90) / duration, Ef = has(E) ? E : s.eMedian, ref = feeRefAt(s, date).amount;
  const parts = {
    service: w.quality * (1 - s.qualityE) * (service - ordinaryService(s)),
    looks: w.quality * s.qualityE * (Ef - s.eMedian),
    tip: Math.min(w.leanMax, (fair - Math.max(p90(tip), floor || 0)) / w.tipPer),
    fee: (-s.feeWeight * (p90(fee) - ref)) / s.k,
  };
  return { H: clamp(s.fairPoint + parts.service + parts.looks + parts.tip + parts.fee), parts, ref };
}
