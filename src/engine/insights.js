// Overview figures for Home, Insights and the Logs calendar (stage 4). Pure functions on enriched visits
// (computeAll output, logged only, chronological). Money in VND; dates are local YYYY-MM-DD strings.
import { payPeriod } from './everyday.js';
import { groupOf, isBaseGroup } from './settings.js';
import { mean, median } from './stats.js';
import { distance } from './visit.js';

const has = x => x !== null && x !== undefined && x !== '';
const DAY = 86400000;
const total = v => (has(v.fee) || has(v.tip) ? (v.fee || 0) + (v.tip || 0) : null);
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
const sum = xs => xs.reduce((n, x) => n + (x || 0), 0);
const isBase = (s, kind) => !kind || isBaseGroup(s, groupOf(s, kind));

// ---------- pay cycles (15th–14th by default)
// Every pay period from the first visit to today, oldest first, empty periods included.
export function cycleSeries(enriched, s, today) {
  const dated = enriched.filter(v => has(v.date));
  if (!dated.length) return [];
  const out = [];
  let p = payPeriod(dated[0].date, s.periodStartDay);
  const last = payPeriod(today, s.periodStartDay).key;
  for (let guard = 0; guard < 600; guard++) {
    const vs = dated.filter(v => v.date >= p.start && v.date <= p.end);
    const per90 = vs.filter(v => v.duration && total(v) !== null).map(v => total(v) * 90 / v.duration);
    out.push({ ...p, count: vs.length, total: sum(vs.map(total)), other: sum(vs.filter(v => !isBase(s, v.kind)).map(total)), per90: per90.length ? mean(per90) : null, current: p.key === last });
    if (p.key === last) break;
    p = payPeriod(addDays(p.end, 1), s.periodStartDay);
  }
  return out;
}

// The pulse line: day of the cycle, money spent against the monthly cap, share of the non-base groups (XB with FT),
// the pace for the whole cycle at today's rate, and the average of the earlier periods (empty ones count as zero).
export function pulse(enriched, s, today) {
  const series = cycleSeries(enriched, s, today);
  const p = payPeriod(today, s.periodStartDay);
  const cur = series.find(c => c.current) || { ...p, count: 0, total: 0, other: 0, per90: null };
  const day = daysBetween(p.start, today) + 1, len = daysBetween(p.start, p.end) + 1;
  const earlier = series.filter(c => !c.current);
  const cap = has(s.budgetCap) && s.budgetCap > 0 ? s.budgetCap : null;
  const p90 = earlier.map(c => c.per90).filter(has);
  return {
    start: p.start, end: p.end, day, len, elapsed: day / len,
    spent: cur.total, count: cur.count, per90: cur.per90,
    cap, capShare: cap ? cur.total / cap : null,
    otherShare: cur.total ? cur.other / cur.total : null,
    pace: day ? cur.total / day * len : null,
    avgCycle: earlier.length ? mean(earlier.map(c => c.total)) : null,
    per90Change: has(cur.per90) && p90.length ? cur.per90 / mean(p90) - 1 : null,
  };
}

// ---------- weeks (Monday–Sunday)
export const weekStart = iso => { const d = new Date(iso + 'T00:00:00Z'); return addDays(iso, -((d.getUTCDay() + 6) % 7)); };
// This week so far against the usual spending of earlier weeks up to the same weekday (the last `weeks` weeks
// since the first visit). below = spent less than usual. Also the full weeks, for the Insights chart.
export function weeklyLine(enriched, today, weeks = 12) {
  const ws = weekStart(today), dayIdx = daysBetween(ws, today);   // 0 = Monday … 6 = Sunday
  const spent = (a, b) => sum(enriched.filter(v => v.date >= a && v.date <= b).map(total));
  const first = enriched.find(v => has(v.date))?.date;
  const prev = [];
  for (let i = 1; i <= weeks; i++) { const w = addDays(ws, -7 * i); if (!first || addDays(w, 6) < weekStart(first)) break; prev.push(w); }
  const soFar = spent(ws, today);
  const usual = prev.length ? mean(prev.map(w => spent(w, addDays(w, dayIdx)))) : null;
  const full = prev.map(w => ({ start: w, total: spent(w, addDays(w, 6)) })).reverse();
  return {
    start: ws, end: addDays(ws, 6), dayIdx, spent: soFar, count: enriched.filter(v => v.date >= ws && v.date <= today).length,
    usual, change: usual ? soFar / usual - 1 : null, below: usual ? soFar < usual : null,
    weeks: [...full, { start: ws, total: soFar, current: true }],
    weekAvg: full.length ? mean(full.map(w => w.total)) : null,
  };
}

// ---------- rhythm: the last n visits with a rating or a value
export const rhythm = (enriched, n = 10) => enriched.filter(v => has(v.rating) || has(v.value)).slice(-n)
  .map(v => ({ id: v.id, date: v.date, kind: v.kind, rating: v.rating, value: v.value }));

// ---------- tipping calibration
export const TAGS = ['BELOW FLOOR', 'LEAN', 'FAIR', 'GENEROUS', 'OVERPAID'];
export function tagCounts(enriched, s) {
  const out = { base: Object.fromEntries(TAGS.map(t => [t, 0])), other: Object.fromEntries(TAGS.map(t => [t, 0])) };
  for (const v of enriched) if (v.tag && TAGS.includes(v.tag)) out[isBase(s, v.kind) ? 'base' : 'other'][v.tag]++;
  return out;
}
// Tips against fair over a set of visits (e.g. the current cycle)
export function vsFairSum(visits) {
  const vs = visits.filter(v => has(v.vsFair));
  return { n: vs.length, total: sum(vs.map(v => v.vsFair)), each: vs.length ? mean(vs.map(v => v.vsFair)) : null, overpaid: visits.filter(v => v.tag === 'OVERPAID').length, tagged: visits.filter(v => v.tag).length };
}

// ---------- quality vs spend: rating against cost per 90 for the last n visits with both
export const qualitySpend = (enriched, n = 40) => enriched.filter(v => has(v.rating) && v.duration && total(v) !== null).slice(-n)
  .map(v => ({ id: v.id, per90: total(v) * 90 / v.duration, rating: v.rating, kind: v.kind }));

// ---------- XB allowance progress: from its first value (settings history) towards 0, per non-base group
export function allowanceProgress(settingsHistory, s) {
  const first = [...settingsHistory].sort((a, b) => a.version - b.version).find(x => x.values?.allowance && Object.keys(x.values.allowance).length);
  return Object.entries(s.allowance || {}).map(([group, now]) => {
    const start = first?.values.allowance[group] ?? now;
    return { group, now, start, done: start > 0 ? 1 - now / start : 1 };
  });
}

// ---------- records and milestones
export function records(enriched, locations, { greatRating = 8 } = {}) {
  const locMap = new Map(locations.map(l => [l.id, l]));
  const wards = new Set(enriched.map(v => locMap.get(v.locationId)?.ward).filter(has));
  const rated = enriched.filter(v => has(v.rating));
  const best = rated.length ? rated.reduce((a, b) => (b.rating > a.rating ? b : a)) : null;
  const cheap = enriched.filter(v => has(v.rating) && v.rating >= greatRating && v.duration && total(v) !== null)
    .map(v => ({ v, per90: total(v) * 90 / v.duration })).sort((a, b) => a.per90 - b.per90 || (a.v.date < b.v.date ? -1 : 1)).slice(0, 2);
  const n = enriched.length, w = wards.size;
  return {
    visits: n, people: new Set(enriched.map(v => v.employeeId).filter(has)).size, places: new Set(enriched.map(v => v.locationId).filter(has)).size,
    wards: w, first: enriched.find(v => has(v.date))?.date ?? null,
    best: best ? { id: best.id, rating: best.rating, employeeId: best.employeeId, date: best.date } : null,
    cheapGreat: cheap.map(x => ({ id: x.v.id, per90: x.per90, total: total(x.v), rating: x.v.rating, employeeId: x.v.employeeId, locationId: x.v.locationId, date: x.v.date })),
    next: { visits: Math.floor(n / 50) * 50 + 50, wards: Math.floor(w / 5) * 5 + 5 },
  };
}

// ---------- calendar month: the days, each with its visits (oldest first), and the month's visits
export function calendarMonth(enriched, ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = `${ym}-01`, len = new Date(Date.UTC(y, m, 0)).getUTCDate(), last = `${ym}-${String(len).padStart(2, '0')}`;
  const lead = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7;     // blank cells before the 1st (Monday first)
  const inMonth = enriched.filter(v => v.date >= first && v.date <= last);
  const days = Array.from({ length: len }, (_, i) => { const d = addDays(first, i); return { date: d, day: i + 1, visits: inMonth.filter(v => v.date === d) }; });
  return { ym, first, last, lead, days, visits: inMonth };
}
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };

// ---------- Near You: the closest places with distance, kind and logged visits
export function nearYou(pos, locations, enriched, n = 6) {
  if (!pos) return [];
  const count = new Map(); for (const v of enriched) if (v.locationId) count.set(v.locationId, (count.get(v.locationId) || 0) + 1);
  return locations.filter(l => !l.archived).map(l => ({ l, d: distance(pos, l), visits: count.get(l.id) || 0 })).filter(x => x.d !== null).sort((a, b) => a.d - b.d).slice(0, n);
}

// The share of each kind group in the recommendations split: 'base' (Mù) or 'other' (XB with FT); profiles without a
// visit (group null) belong to both lists
export const recGroupMatch = (s, side) => r => !r.group || (side === 'base' ? isBaseGroup(s, r.group) : !isBaseGroup(s, r.group));
export { median };
