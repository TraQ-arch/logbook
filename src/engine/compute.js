// One pass that recalculates every figure from the stored facts. Used for caches, screens and tests.
import { visitScores } from './codes.js';
import { eIndex, fairTip, pastTip, prevTip, respectFloor, serviceScore, suggestedRating, tierTip, tipTag, value } from './formulas.js';
import { byTags, fairParts, fullService, valueByTags } from './tagfair.js';

const has = x => x !== null && x !== undefined && x !== '';

// Chronological order: date, then start time, then readable number / id. Never by id alone.
export const visitSortKey = v => `${v.date || ''} ${v.start || '99:99'} ${v.vis || v.id}`;
export const byTime = (a, b) => (visitSortKey(a) < visitSortKey(b) ? -1 : visitSortKey(a) > visitSortKey(b) ? 1 : 0);

// Facts of one visit + context → base figures (no history needed)
export function baseFigures(visit, { employees, rules, settings }) {
  const sc = visitScores(visit, rules, settings);
  const emp = has(visit.employeeId) ? employees.get(visit.employeeId) : null;
  const E = eIndex(emp, settings);
  const S = serviceScore(sc.ome, sc.ohim, settings);
  if (byTags(settings)) return tagFigures(visit, sc, S, E, settings);
  const ctx = { S, E, kind: visit.kind, duration: visit.duration, lmax: sc.lmax, rating: visit.rating, fee: visit.fee, tip: visit.tip };
  const live = has(S) && visit.duration ? fairTip(ctx, settings) : null;
  const floor = visit.duration && visit.kind ? respectFloor(visit.kind, sc.lmax, visit.duration, visit.rating, settings) : null;
  const val = value(ctx, settings);
  return {
    id: visit.id, vis: visit.vis, date: visit.date, start: visit.start, employeeId: visit.employeeId, locationId: visit.locationId,
    kind: visit.kind, duration: visit.duration, fee: visit.fee, tip: visit.tip, rating: visit.rating,
    ...sc, S, E, live, floor, value: val?.H ?? null, B: val?.B ?? null, F: val?.F ?? null, DC: val?.DC ?? null,
    vsFair: has(visit.tip) && has(live) ? visit.tip - live : null,
    tag: tipTag(visit.tip, live, floor, settings),
  };
}

// The same figures from the tags themselves (engine/tagfair.js). made: what the fair tip is made of; parts: what Value is made of
function tagFigures(visit, sc, S, E, settings) {
  const dur = visit.duration, made = fairParts(visit, settings), service = has(S) ? fullService(sc, settings) : null;
  const live = has(S) && dur ? made.fair * dur / 90 : null, floor = dur && visit.kind ? made.floor * dur / 90 : null;
  const val = has(S) ? valueByTags({ service, E, duration: dur, fee: visit.fee, tip: visit.tip, date: visit.date, fair: made.fair, floor: made.floor }, settings) : null;
  return {
    id: visit.id, vis: visit.vis, date: visit.date, start: visit.start, employeeId: visit.employeeId, locationId: visit.locationId,
    kind: visit.kind, duration: dur, fee: visit.fee, tip: visit.tip, rating: visit.rating, omePlus: !!visit.omePlus, ohimPlus: !!visit.ohimPlus,
    ...sc, S, service, E, live, floor, made, value: val?.H ?? null, parts: val?.parts ?? null, DC: null,
    vsFair: has(visit.tip) && has(live) ? visit.tip - live : null,
    tag: tipTag(visit.tip, live, floor, settings),
  };
}

// Readouts that depend on earlier visits (PREV, PAST, TIER, suggested rating).
// earlier: enriched logged visits before this one, oldest first.
export function readouts(today, earlier, settings) {
  const mine = has(today.employeeId) ? earlier.filter(v => v.employeeId === today.employeeId) : [];
  const past = pastTip(mine, today, settings);
  return {
    prev: prevTip(mine.filter(v => has(v.tip))),
    past: past?.tip ?? null, pastDeltaS: past?.deltaS ?? null, pastUsual: past?.usual ?? null, pastUsualFair: past?.usualFair ?? null, pastMove: past?.move ?? null,
    tier: tierTip(earlier, today, settings),
    rec: suggestedRating(today.ome, today.ohim, mine.map(v => v.rating), settings),
    historyCount: mine.length,
  };
}

// Recalculate all logged visits in order. Returns an array (chronological) of enriched visits.
export function computeAll(visits, ctx) {
  const logged = visits.filter(v => v.state === 'logged').sort(byTime);
  const out = [];
  for (const v of logged) {
    const b = baseFigures(v, ctx);
    Object.assign(b, readouts(b, out, ctx.settings));
    out.push(b);
  }
  return out;
}
