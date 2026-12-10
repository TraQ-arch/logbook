// Automatic rules (brief §5c, scope sheet decision 4). Each returns a proposed settings patch and a one-line message,
// or null when nothing changes. The caller saves the patch as a new settings version.
import { groupOf, isBaseGroup } from './settings.js';
import { leastSquares, median, quantile } from './stats.js';
import { per90 } from './formulas.js';

const has = x => x !== null && x !== undefined && x !== '';
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
const k = x => Math.round(x / 1000) + 'k';

// Tip allowance of a non-base kind group: recomputed monthly over a rolling window; can only go down; held when too few visits.
// enriched: computeAll() output. today: 'YYYY-MM-DD'.
export function allowanceUpdate(enriched, s, today) {
  const r = s.allowanceRule, patch = {}, msgs = [];
  for (const [g, current] of Object.entries(s.allowance)) {
    if (isBaseGroup(s, g) || !current) continue;
    const win = enriched.filter(v => groupOf(s, v.kind) === g && has(v.S) && has(v.tip) && v.duration && daysBetween(v.date, today) <= r.windowDays && daysBetween(v.date, today) >= 0);
    if (win.length < r.minVisits) continue;
    const level = quantile(win.map(v => per90(v.tip, v.duration) - s.slope * v.S), r.levelQuantile) - s.t0;
    const next = Math.max(0, Math.min(current, r.share * level));
    if (next < current) { patch[g] = Math.round(next); msgs.push(`${g} allowance ${k(current)} → ${k(next)}`); }
  }
  return msgs.length ? { patch: { allowance: { ...s.allowance, ...patch } }, message: msgs.join(' · ') } : null;
}

// A kind that shares a group gets its own benchmarks after N logged visits.
export function ownGroupCheck(enriched, s) {
  for (const kind of s.kinds) {
    if (kind.group === kind.name) continue;
    const mine = enriched.filter(v => v.kind === kind.name);
    if (mine.length < s.ownGroupAt) continue;
    const bc = median(mine.filter(v => has(v.DC)).map(v => v.DC));
    const kinds = s.kinds.map(x => (x.name === kind.name ? { ...x, group: x.name } : x));
    const allowance = { ...s.allowance };
    if (!isBaseGroup(s, kind.group)) allowance[kind.name] = s.allowance[kind.group] ?? 0;
    return { patch: { kinds, bc: { ...s.bc, [kind.name]: bc ?? s.bc[kind.group] }, allowance }, message: `${kind.name} now has its own benchmarks` };
  }
  return null;
}

// Suggested-rating refit: rating ~ a + ome·Ome + ohim·Ohim over rated visits, skipping visits where the
// suggestion shown at save was accepted unchanged. Due every N months or M new rated visits.
// lastRefit: { date } of the last refit, or of the import when none has run yet.
export function refitDue(enriched, shownById, s, lastRefit, today) {
  if (!lastRefit?.date) return false;
  const accepted = v => has(shownById.get(v.id)?.rec) && Math.abs(shownById.get(v.id).rec - v.rating) < 0.05;
  const rated = enriched.filter(v => has(v.rating) && v.date >= lastRefit.date && !accepted(v) && !shownById.get(v.id)?.imported).length;
  return rated >= s.refit.ratedVisits || daysBetween(lastRefit.date, today) >= s.refit.months * 30.44;
}
export function refitRating(enriched, shownById, s) {
  const rows = enriched.filter(v => has(v.rating) && has(v.ome) && has(v.ohim) && !(has(shownById.get(v.id)?.rec) && Math.abs(shownById.get(v.id).rec - v.rating) < 0.05));
  const c = rows.length >= s.refit.minVisits ? leastSquares(rows.map(v => [1, v.ome, v.ohim]), rows.map(v => v.rating)) : null;
  if (!c) return null;
  const rating = { ...s.rating, a: +c[0].toFixed(2), ome: +c[1].toFixed(2), ohim: +c[2].toFixed(2) };
  return { patch: { rating }, message: 'Suggested rating recalibrated', n: rows.length };
}
