// Logs: logged visits grouped by pay cycle (15th–14th), newest first, with a subtotal per cycle
// and gap pills between visits far apart. Pure functions; figures come from the enriched visits.
import { payPeriod } from './everyday.js';
import { visitSortKey } from './compute.js';
import { median, mean } from './stats.js';

const has = x => x !== null && x !== undefined && x !== '';
const DAY = 86400000;
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);

// C count of one visit: CA, CH, and each code named in settings.cCodes ticked on the Ome side (once per visit).
// The same code on the Ohim side never counts (Olivier, 13 Dec).
export function cCount(visit, cCodes = []) {
  const codes = new Set(visit.omeCodes || []);
  return (visit.ca ? 1 : 0) + (visit.ch ? 1 : 0) + cCodes.filter(c => codes.has(c)).length;
}

// Figures of a set of visits. rows: [{ v: stored visit, f: enriched figures or null }]
export function subtotal(rows, settings) {
  const total = r => (has(r.v.fee) || has(r.v.tip) ? (r.v.fee || 0) + (r.v.tip || 0) : null);
  const per90s = rows.filter(r => r.v.duration && total(r) !== null).map(r => (total(r) * 90) / r.v.duration);
  const byKind = new Map();
  for (const r of rows) if (total(r) !== null) { const k = r.v.kind || '?'; byKind.set(k, (byKind.get(k) || 0) + total(r)); }
  const order = (settings.kinds || []).map(k => k.name);
  const kinds = [...byKind.entries()].sort((a, b) => (order.indexOf(a[0]) + 1 || 99) - (order.indexOf(b[0]) + 1 || 99)).map(([kind, amount]) => ({ kind, amount }));
  return {
    count: rows.length,
    minutes: rows.reduce((n, r) => n + (r.v.duration || 0), 0),
    fee: rows.reduce((n, r) => n + (r.v.fee || 0), 0),
    tip: rows.reduce((n, r) => n + (r.v.tip || 0), 0),
    total: rows.reduce((n, r) => n + (total(r) || 0), 0),
    per90: per90s.length ? mean(per90s) : null,
    kinds,
    value: median(rows.map(r => r.f?.value).filter(has)),
    c: rows.reduce((n, r) => n + cCount(r.v, settings.cCodes || []), 0),
  };
}

// visits: stored visits (any state; only logged are used). enrichedById: Map id → figures.
// match: optional filter (search); comparisons are dropped while a filter is on.
export function buildLogs(visits, enrichedById, settings, today, match = null) {
  const startDay = settings.periodStartDay;
  const all = visits.filter(v => v.state === 'logged' && has(v.date)).sort((a, b) => (visitSortKey(a) < visitSortKey(b) ? 1 : -1));
  const rows = (match ? all.filter(match) : all).map(v => ({ v, f: enrichedById.get(v.id) || null }));

  // Cycles, newest first
  const cycles = [];
  for (const r of rows) {
    const p = payPeriod(r.v.date, startDay);
    let c = cycles[cycles.length - 1];
    if (!c || c.key !== p.key) { c = { ...p, rows: [] }; cycles.push(c); }
    c.rows.push(r);
  }
  const current = payPeriod(today, startDay).key;
  for (const c of cycles) { c.sub = subtotal(c.rows, settings); c.current = c.key === current; }

  // Comparisons: with the average of earlier cycles (all visits, not the filter), and with the previous cycle
  if (!match) {
    const full = cycles;   // without a filter, these are all cycles
    full.forEach((c, i) => {
      const earlier = full.slice(i + 1);
      if (!earlier.length) { c.cmp = null; return; }
      // every pay period from the first visit up to this one counts, empty ones as zero visits
      let periods = 0;
      for (let d = earlier[earlier.length - 1].start; d < c.start; d = payPeriod(addDays(payPeriod(d, startDay).end, 1), startDay).start) periods++;
      const avgCount = earlier.reduce((n, e) => n + e.sub.count, 0) / periods;
      const p90 = earlier.map(e => e.sub.per90).filter(has);
      let share = 1;   // the current cycle is compared pro rata, up to today
      if (c.current) share = Math.min(1, (daysBetween(c.start, today) + 1) / (daysBetween(c.start, c.end) + 1));
      const prev = full[i + 1];
      const prevIsAdjacent = payPeriod(addDays(c.start, -1), startDay).key === prev.key;
      c.cmp = {
        count: c.sub.count - avgCount * share,
        per90: has(c.sub.per90) && p90.length ? c.sub.per90 / mean(p90) - 1 : null,
        vsLast: c.sub.total - (prevIsAdjacent ? prev.sub.total : 0),
      };
    });
  }

  // Gap pills between two visits of a cycle that are far apart (newest first, so gap = later − earlier)
  const gapDays = settings.logsGapDays ?? 4;
  for (const c of cycles) {
    c.items = [];
    c.rows.forEach((r, i) => {
      if (i > 0 && !match) { const d = daysBetween(r.v.date, c.rows[i - 1].v.date); if (d >= gapDays) c.items.push({ gap: d }); }
      c.items.push(r);
    });
  }
  return { count: rows.length, cycles };
}

export function addDays(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10); }

// Codes shown on a detailed row: highest levels first, at most n per side
export function topCodes(codes, levelOf, n = 6) {
  return [...(codes || [])].map((c, i) => ({ c, l: levelOf(c) ?? 0, i })).sort((a, b) => b.l - a.l || a.i - b.i).slice(0, n).map(x => x.c);
}

// Search over a visit: employee and location names, notes, highlights, for-next-time, VIS number
export function visitText(v, emp, loc) {
  return [emp && `${emp.prefix || ''} ${emp.displayName} ${emp.fullName || ''}`, loc && `${loc.displayName} ${loc.fullName || ''} ${loc.aliases || ''}`,
    v.notes, v.highlights, v.forNextTime, v.vis, v.vis?.replace(/^VIS-0*/, '')].filter(Boolean).join(' · ');
}
