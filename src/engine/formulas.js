// The formulas of brief §5c–5d. Pure functions; every constant comes from settings.
// Money in integer VND (computations in floats; rounding happens only for display or the history copy).
import { clamp, mean, median, quantile } from './stats.js';
import { groupOf, isBaseGroup, kindInfo } from './settings.js';
import { byTags } from './tagfair.js';

const has = x => x !== null && x !== undefined && x !== '';
export const per90 = (amount, duration) => amount * 90 / duration;

// S: service score
export const serviceScore = (ome, ohim, s) =>
  has(ome) && has(ohim) ? s.service.ohim * ohim + s.service.ome * ome : null;

// E: looks/skill index from Beau/Size/Tech (0–5). null when no score at all.
export function eIndex(emp, s) {
  if (!emp) return null;
  const b = emp.beau, z = emp.size, t = emp.tech, w = s.eIndex;
  if (has(b) && has(t)) return (has(z) ? w.size * z + w.beau * b + w.tech * t : w.twoScore * b + w.twoScore * t) / 5 * 10;
  const av = [b, z, t].filter(has);
  return av.length ? mean(av) / 5 * 10 : null;
}
export const eOrMedian = (e, s) => (has(e) ? e : s.eMedian);

// Respect Floor for a kind, highest level reached and duration. rating optional (floor exception).
export function respectFloor(kind, lmax, duration, rating, s) {
  if (!lmax) return 0;
  const table = kindInfo(s, kind)?.floor; if (!table) return 0;
  let level = lmax;
  const ex = s.floorException;
  if (lmax >= ex.fromLevel && has(rating) && rating < ex.maxRating) level = ex.dropTo;
  return (table[level] ?? 0) * duration / 90;
}

export const allowanceFor = (kind, s) => {
  const g = groupOf(s, kind);
  return isBaseGroup(s, g) ? 0 : (s.allowance[g] ?? 0);
};

// Fair tip (= LIVE): max(Respect Floor, (T0 + slope·S + allowance) · duration / 90)
export function fairTip({ S, lmax, kind, duration, rating }, s) {
  if (!has(S)) return null;
  const base = (s.t0 + s.slope * S + allowanceFor(kind, s)) * duration / 90;
  return Math.max(respectFloor(kind, lmax, duration, rating, s), base);
}

// Value: H = (B + F) / 2
export function value({ S, E, kind, duration, fee, tip, lmax, rating }, s) {
  if (!has(S) || !has(fee) || !has(tip) || !duration) return null;
  const Ef = eOrMedian(E, s);
  const bc = s.bc[groupOf(s, kind)];
  const Q = (1 - s.qualityE) * S + s.qualityE * Ef;
  const DC = per90(fee + tip, duration);
  const B = bc && DC > 0 ? clamp(Q * Math.pow(bc / DC, s.valueExponent)) : null;
  const fair = fairTip({ S, lmax, kind, duration, rating }, s);
  const F = clamp(s.fairPoint + per90(fair - tip, duration) / s.k + s.eCredit * (Ef - s.eMedian) - s.feeWeight * (per90(fee, duration) - s.feeRef) / s.k);
  return { B, F, H: B === null ? null : (B + F) / 2, fair, DC };
}

// Tip tag against LIVE and the floor
export function tipTag(tip, live, floor, s) {
  if (!has(tip) || !has(live) || live <= 0) return null;
  if (tip < floor) return 'BELOW FLOOR';
  const x = tip / live;
  return x < s.tags.lean ? 'LEAN' : x <= s.tags.fair ? 'FAIR' : x <= s.tags.generous ? 'GENEROUS' : 'OVERPAID';
}

// PREV: tip at this employee's previous visit
export const prevTip = history => (history.length ? history[history.length - 1].tip : null);

// PAST: his recent usual tip + slope × (today's S − his recent usual S), per 90, scaled, never below the floor.
// history: his earlier visits (enriched: S, tip, duration), oldest first.
export function pastTip(history, today, s) {
  const h = history.filter(v => has(v.S) && has(v.tip) && v.duration).slice(-s.pastWindow);
  if (!h.length || !has(today.S) || !today.duration) return null;
  if (byTags(s)) {   // his usual tip, moved by today's fair tip against his usual fair tip
    const t = median(h.map(v => per90(v.tip, v.duration))), f = median(h.map(v => per90(v.live, v.duration))), move = per90(today.live, today.duration) - f;
    return { tip: Math.max(today.floor || 0, (t + move) * today.duration / 90), deltaS: today.S - median(h.map(v => v.S)), usual: t, usualFair: f, move };
  }
  const mt = median(h.map(v => per90(v.tip, v.duration))), ms = median(h.map(v => v.S));
  const p = (mt + s.slope * (today.S - ms)) * today.duration / 90;
  return { tip: Math.max(respectFloor(today.kind, today.lmax, today.duration, today.rating, s), p), deltaS: today.S - ms, usual: mt, move: s.slope * (today.S - ms) };
}

// TIER: lower quartile of tips (per 90) on earlier visits in the same kind group with comparable S and E.
export function tierTip(earlier, today, s) {
  if (!has(today.S) || !today.duration) return null;
  const g = groupOf(s, today.kind), E0 = eOrMedian(today.E, s);
  const c = earlier.filter(v => has(v.S) && has(v.tip) && v.duration && groupOf(s, v.kind) === g &&
    Math.abs(v.S - today.S) <= s.tier.sWindow && Math.abs(eOrMedian(v.E, s) - E0) <= s.tier.eWindow);
  if (c.length < s.tier.minVisits) return null;
  return quantile(c.map(v => per90(v.tip, v.duration)), s.tier.quantile) * today.duration / 90;
}

// Profile Recommended Tip: fair tip at his usual service (median S and level of his last visits), for 90 minutes.
export function profileRecommendedTip(history, s) {
  const h = history.filter(v => has(v.S)).slice(-s.pastWindow);
  if (!h.length) return null;
  if (byTags(s)) return median(h.filter(v => has(v.live) && v.duration).map(v => per90(v.live, v.duration)));   // his usual fair tip
  const S = median(h.map(v => v.S)), lmax = Math.trunc(median(h.map(v => v.lmax || 0)));
  return fairTip({ S, lmax, kind: h[h.length - 1].kind, duration: 90 }, s);
}

// Suggested rating
export function suggestedRating(ome, ohim, priorRatings, s) {
  if (!has(ome) || !has(ohim)) return null;
  const r = s.rating, rs = clamp(r.a + r.ome * ome + r.ohim * ohim);
  const pr = priorRatings.filter(has);
  return pr.length >= r.minHistory ? clamp(r.blend * rs + (1 - r.blend) * mean(pr)) : rs;
}
