// Visit records: completeness, numbering, guards, history strips. Pure functions (no storage).
// A visit is a draft or logged; everything below is worked out from its facts.
import { byTime, visitSortKey } from './compute.js';
import { mean } from './stats.js';

const has = x => x !== null && x !== undefined && x !== '';
const DAY = 86400000;

// The five essentials of a logged visit (brief §5b)
export const ESSENTIALS = ['date', 'duration', 'location', 'fee', 'tip'];
const essentialPresent = (v, k) => (k === 'location' ? has(v.locationId) : has(v[k]));
export const missingEssentials = v => ESSENTIALS.filter(k => !essentialPresent(v, k));
export const canLog = v => missingEssentials(v).length === 0;

export const hasCodes = v => (v.omeCodes?.length || 0) + (v.ohimCodes?.length || 0) > 0;
const employeeKnown = v => has(v.employeeId) || !!v.employeeUnknown;

// What a visit still lacks, grouped as on the Incomplete page.
// drafts: everything missing among the essentials (+ employee, codes, rating)
// priority: a logged visit missing an essential ("log anyway"), the employee or the rating
// optional: a logged visit missing Ome/Ohim codes, shown for optionalDays after its date
export function missingOf(v) {
  const out = missingEssentials(v);
  if (!employeeKnown(v)) out.push('employee');
  if (!has(v.rating)) out.push('rating');
  if (!hasCodes(v)) out.push('codes');
  return out;
}
// Completed: nothing left for the Incomplete page (essentials, employee, rating, codes)
export const isComplete = v => missingOf(v).length === 0;
// The history copy "shown at save" holds nothing (a visit logged before its figures existed)
export const shownEmpty = sh => !sh || (!sh.imported && ['prev', 'past', 'tier', 'live', 'rec'].every(k => !has(sh[k])));
export function incompleteSection(v, today, s) {
  if (v.state === 'draft') return 'drafts';
  if (v.state !== 'logged') return null;
  if (missingEssentials(v).length || !employeeKnown(v) || !has(v.rating)) return 'priority';
  if (!hasCodes(v) && has(v.date) && (Date.parse(today) - Date.parse(v.date)) / DAY <= s.optionalDays) return 'optional';
  return null;
}
export const optionalUntil = (v, s) => (has(v.date) ? new Date(Date.parse(v.date) + s.optionalDays * DAY).toISOString().slice(0, 10) : null);

// Readable numbers: given when a visit is logged; never reused, never re-sorted. VIS-0131 follows VIS-0130.
const numOf = vis => { const m = /^VIS-(\d+)$/.exec(vis || ''); return m ? Number(m[1]) : 0; };
export function nextVis(visits) {
  const n = Math.max(0, ...visits.map(v => numOf(v.vis))) + 1;
  return 'VIS-' + String(n).padStart(4, '0');
}
export const visShort = vis => (vis ? vis.replace(/^VIS-/, '') : '—');

// Profiles created in the app: next free id with the table's prefix (EMP-0059, LOC-0035 …)
export function nextId(records, prefix) {
  const re = new RegExp('^' + prefix + '-(\\d+)$');
  const n = Math.max(0, ...records.map(r => Number(re.exec(r.id || '')?.[1] || 0))) + 1;
  return `${prefix}-${String(n).padStart(4, '0')}`;
}

// Offset of a timezone from UTC, in minutes, on a given date
export function tzOffset(tz, date = new Date()) {
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(date).find(p => p.type === 'timeZoneName')?.value || '';
    const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) : 0;
  } catch { return 0; }
}
// Time of a visit in ms (date + start, read in the app's timezone)
export function visitTime(v, tz = 'Asia/Ho_Chi_Minh') {
  if (!has(v.date)) return null;
  const [h, m] = (v.start || '00:00').split(':').map(Number);
  const base = Date.parse(v.date + 'T00:00:00Z');
  return base + (h * 60 + m - tzOffset(tz, new Date(base))) * 60000;
}

// Planned: a draft whose date and start are still ahead
export const isPlanned = (v, now, tz) => v.state === 'draft' && has(v.start) && visitTime(v, tz) > now;

// Open drafts worth offering when New Visit opens ("Continue the 20:00 visit?"): drafts whose time,
// or last change, is within `hours` of now. Newest first.
export function nearbyDrafts(visits, now, hours = 4, tz) {
  const win = hours * 3600000;
  return visits.filter(v => v.state === 'draft' && (
    (has(v.start) && Math.abs(visitTime(v, tz) - now) <= win) || (has(v.updatedAt) && now - Date.parse(v.updatedAt) <= win)
  )).sort((a, b) => (Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0)));
}

// Planned visits, soonest first (always shown on Home and offered on New Visit; Olivier, 11 Dec)
export const plannedDrafts = (visits, now, tz) => visits.filter(v => isPlanned(v, now, tz)).sort((a, b) => visitTime(a, tz) - visitTime(b, tz));
// Home: open visits = drafts whose time has come (most recent first), then planned ones (soonest first)
export const homeDrafts = (visits, now, tz) => [...dueDrafts(visits, now, tz), ...plannedDrafts(visits, now, tz)];
// New Visit "continue…" offers: planned visits first, then other drafts close in time; no duplicates
export function continueOffers(visits, now, hours, tz) {
  const p = plannedDrafts(visits, now, tz), ids = new Set(p.map(v => v.id));
  return [...p, ...nearbyDrafts(visits, now, hours, tz).filter(v => !ids.has(v.id))];
}

// Home card: drafts whose planned time has come, until they are logged (or discarded); most recent first
export function dueDrafts(visits, now, tz) {
  return visits.filter(v => v.state === 'draft' && has(v.start) && visitTime(v, tz) <= now)
    .sort((a, b) => visitTime(b, tz) - visitTime(a, tz));
}

// Same day with the same employee or the same location, among logged visits (excluding itself)
export function sameDayClash(v, visits) {
  if (!has(v.date)) return [];
  return visits.filter(o => o.id !== v.id && o.state === 'logged' && o.date === v.date &&
    ((has(v.employeeId) && o.employeeId === v.employeeId) || (has(v.locationId) && o.locationId === v.locationId)));
}

// Earlier logged visits with this employee, before this visit's time (oldest first)
export function employeeHistory(employeeId, visits, before = null) {
  if (!has(employeeId)) return [];
  return visits.filter(o => o.state === 'logged' && o.employeeId === employeeId && o.id !== before?.id &&
    (!before || !has(before.date) || visitSortKey(o) < visitSortKey(before))).sort(byTime);
}

// Days since the last visit and average gap between visits (whole days)
export function gaps(history, today) {
  const dates = [...new Set(history.map(v => v.date).filter(has))].sort();
  if (!dates.length) return { sinceLast: null, avgGap: null };
  const d = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
  const g = dates.slice(1).map((x, i) => d(dates[i], x));
  return { sinceLast: d(dates[dates.length - 1], today), avgGap: g.length ? Math.round(mean(g)) : null };
}

// "For next time": the latest logged visit with this employee whose note has not yet been carried over
export function pendingNextTime(employeeId, visits, selfId = null) {
  const h = visits.filter(o => o.state === 'logged' && o.employeeId === employeeId && o.id !== selfId && has(o.forNextTime?.trim())).sort(byTime);
  return h.length ? h[h.length - 1] : null;
}
// When the next visit with him is logged, the note moves into the original visit's notes
export function carryNextTime(original) {
  const text = original.forNextTime.trim();
  return { notes: original.notes ? `${original.notes} | for next time: ${text}` : `for next time: ${text}`, forNextTime: '' };
}

// Staff seen at a location, with their visit counts there (most visits first)
export function staffAt(locationId, visits) {
  const n = new Map();
  for (const v of visits) if (v.state === 'logged' && v.locationId === locationId && has(v.employeeId)) n.set(v.employeeId, (n.get(v.employeeId) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count }));
}

// Recent places / people (for past dates): most recently visited first
export function recentIds(visits, key, limit = 8) {
  const seen = [];
  for (const v of [...visits].filter(o => o.state === 'logged').sort(byTime).reverse()) if (has(v[key]) && !seen.includes(v[key])) { seen.push(v[key]); if (seen.length >= limit) break; }
  return seen;
}

// Distance in metres (haversine)
export function distance(a, b) {
  if (![a?.lat, a?.lng, b?.lat, b?.lng].every(Number.isFinite)) return null;
  const R = 6371000, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const nearest = (pos, locations, limit = 7) => locations.filter(l => !l.archived)
  .map(l => ({ l, d: distance(pos, l) })).filter(x => x.d !== null).sort((a, b) => a.d - b.d).slice(0, limit);

// Fee suggestion for a location and duration, with its source tag
export function feeSuggestion(location, duration, visits) {
  if (!location || !duration) return null;
  const listed = location.prices?.[duration];
  if (has(listed)) return { fee: listed, source: 'list' };
  const here = visits.filter(v => v.state === 'logged' && v.locationId === location.id && has(v.fee) && has(v.duration)).sort(byTime);
  const same = here.filter(v => v.duration === duration);
  if (same.length) return { fee: same[same.length - 1].fee, source: 'previous' };
  if (here.length) { const v = here[here.length - 1]; return { fee: Math.round(v.fee * duration / v.duration / 10000) * 10000, source: 'estimated' }; }
  return null;
}

// Possible duplicates when creating a profile: same or similar display name; for places also anything within `metres`
const fold = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
export function similarNames(name, records) {
  const q = fold(name); if (q.length < 2) return [];
  return records.filter(r => { const n = fold(r.displayName); return n === q || n.startsWith(q + ' ') || n.startsWith(q + '(') || (q.length >= 4 && n.includes(q)); });
}
export const placesWithin = (pos, locations, metres = 50) => locations.map(l => ({ l, d: distance(pos, l) })).filter(x => x.d !== null && x.d <= metres).sort((a, b) => a.d - b.d);

// Coordinates pasted from Maps: "21.03455, 105.84912" or degrees-minutes-seconds
export function parseCoordinates(text) {
  const t = (text || '').trim();
  const dec = /(-?\d{1,3}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/.exec(t);
  if (dec) { const lat = +dec[1], lng = +dec[2]; if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng }; }
  const dms = /(\d+)°\s*(\d+)'\s*([\d.]+)"?\s*([NS])\W+(\d+)°\s*(\d+)'\s*([\d.]+)"?\s*([EW])/i.exec(t);
  if (dms) {
    const f = (d, m, s, h) => (+d + m / 60 + s / 3600) * (/[SW]/i.test(h) ? -1 : 1);
    return { lat: f(dms[1], dms[2], dms[3], dms[4]), lng: f(dms[5], dms[6], dms[7], dms[8]) };
  }
  return null;
}

// Codes counted in both systems are ticked together. Grid rows by level: system-A-only codes, shared codes, system-B-only codes.
export function codeGrid(rules, shared = []) {
  const levels = [...new Set(rules.map(r => r.level))].sort((a, b) => a - b);
  const of = (sys, l) => rules.filter(r => r.system === sys && r.level === l).flatMap(r => r.codes);
  return levels.map(level => {
    const a = of('Ome', level), b = of('Ohim', level);
    const both = a.filter(c => shared.includes(c) && b.includes(c));
    return { level, ome: a.filter(c => !both.includes(c)), shared: both, ohim: b.filter(c => !both.includes(c)) };
  });
}
// Candidates for the "both systems" setting: same code at the same level in both systems
export const sharedCandidates = rules => codeGrid(rules, rules.flatMap(r => r.codes)).flatMap(r => r.shared.map(code => ({ code, level: r.level })));

// Toggle a code. sys: 'Ome' | 'Ohim' | 'shared'. exclusiveLevel: the level whose code excludes all others.
export function toggleCode(v, sys, code, rules, exclusiveLevel = 1) {
  const lvl = (s, c) => rules.find(r => r.system === s && r.codes.includes(c))?.level;
  const lists = { Ome: [...(v.omeCodes || [])], Ohim: [...(v.ohimCodes || [])] };
  const targets = sys === 'shared' ? ['Ome', 'Ohim'] : [sys];
  const on = sys === 'shared' ? targets.some(s => lists[s].includes(code)) : lists[sys].includes(code);
  for (const s of targets) {
    if (on) lists[s] = lists[s].filter(c => c !== code);
    else if (lvl(s, code) === exclusiveLevel) lists[s] = [code];
    else lists[s] = [...lists[s].filter(c => lvl(s, c) !== exclusiveLevel), code];
  }
  return { omeCodes: lists.Ome, ohimCodes: lists.Ohim };
}

// Gradient bracket (0–10 → 0..10) for the 11-bracket colour engine
export const bracket = x => (has(x) && Number.isFinite(x) ? Math.max(0, Math.min(10, Math.floor(x))) : null);

// New Visit location drawer, the same structure whatever the date (Olivier, 12 Dec): the 2 closest, the next 6
// closest (recent places, without distance, when no position is known), and the 3 most visited with their counts.
export function locationDrawer(pos, locations, visits) {
  const live = locations.filter(l => !l.archived);
  const byId = new Map(live.map(l => [l.id, l]));
  const near = pos ? nearest(pos, live, 8) : recentIds(visits, 'locationId', 8).map(id => ({ l: byId.get(id), d: null })).filter(x => x.l);
  const n = new Map(); for (const v of visits) if (v.state === 'logged' && byId.has(v.locationId)) n.set(v.locationId, (n.get(v.locationId) || 0) + 1);
  const top = [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, count]) => ({ l: byId.get(id), count }));
  return { closest: near.slice(0, 2), next: near.slice(2, 8), top };
}

// Recent-score strip for one measure: lowest, highest, latest, 2nd and 3rd latest of the employee's earlier visits
// (enriched, oldest first). Missing places are null.
export const STRIP_LABELS = ['min', 'max', 'latest', '2nd', '3rd'];
export function stripCells(history, key) {
  const xs = history.map(h => h?.[key]).filter(has);
  if (!xs.length) return [null, null, null, null, null];
  const r = xs.slice(-3).reverse();
  return [Math.min(...xs), Math.max(...xs), r[0] ?? null, r[1] ?? null, r[2] ?? null];
}

// The codes of the employee's latest earlier visit that has codes ("copy last codes")
export function lastCodes(history) {
  for (let i = history.length - 1; i >= 0; i--) if ((history[i].omeCodes?.length || 0) + (history[i].ohimCodes?.length || 0)) return { omeCodes: [...history[i].omeCodes], ohimCodes: [...history[i].ohimCodes] };
  return null;
}
