// One in-memory copy of the data for the screens, reloaded after every write. The data set is small
// (hundreds of visits), so recalculating everything on each load is instant and keeps one source of truth.
import { db, currentSettings, TABLES } from '../data/db.js';
import { computeAll } from '../engine/compute.js';
import { derivedStatus, reessayerState } from '../engine/profile.js';

export const app = $state({ ready: false, version: 0 });
let cache = null;

// The copy is reloaded only after something was written (Olivier, 26 Dec: every Back reloaded and redrew the
// screen, seen as a flash). Every write in the database marks the copy as out of date.
let stale = true, loading = null, readNo = 0;
const DATA = TABLES.filter(t => t !== 'meta');
if (db) for (const t of DATA) for (const w of ['creating', 'updating', 'deleting']) db.table(t).hook(w, () => { stale = true; });
export async function load() {
  if (loading && !stale) return loading;
  if (cache && !stale) return cache;
  stale = false;
  const p = loading = read().catch(e => { stale = true; throw e; }).finally(() => { if (loading === p) loading = null; });
  return p;
}
async function read() {
  const no = ++readNo;
  const [visits, employees, locations, rules, events, contacts, features, settings] = await Promise.all([
    db.visits.toArray(), db.employees.toArray(), db.locations.toArray(), db.rules.toArray(), db.events.toArray(),
    db.contacts.toArray(), db.features.toArray(), currentSettings(),
  ]);
  const empMap = new Map(employees.map(e => [e.id, e]));
  const locMap = new Map(locations.map(l => [l.id, l]));
  const ctx = { employees: empMap, rules, settings };
  const enriched = computeAll(visits, ctx);
  const loggedCount = new Map();
  for (const v of visits) if (v.state === 'logged' && v.employeeId) loggedCount.set(v.employeeId, (loggedCount.get(v.employeeId) || 0) + 1);
  if (no !== readNo) return loading || cache;       // a newer read is under way: an older one never replaces it
  cache = {
    visits, employees, locations, rules, events, contacts, features, settings, empMap, locMap, ctx, enriched,
    enrichedById: new Map(enriched.map(v => [v.id, v])), rawById: new Map(visits.map(v => [v.id, v])),
    status: id => { const e = empMap.get(id); return e ? derivedStatus(e, loggedCount.get(id) || 0, settings) : null; },
    reessayer: id => reessayerState(id, events, visits, settings, empMap.get(id)),
    loggedCount: id => loggedCount.get(id) || 0,
  };
  app.ready = true; app.version++;
  return cache;
}
export const data = () => cache;
export async function ensure() { return cache || load(); }

// Display names
export const empName = (e) => (e ? `${e.prefix ? e.prefix + ' ' : ''}${e.displayName}` : '');
export const locName = (l) => (l ? l.displayName : '');

// Averages across profiles (for "above average" underlining): mean of each employee's / location's figure
import { profileStats } from '../engine/labels.js';
import { mean } from '../engine/stats.js';
let avgCache = null;
export function averages(D) {
  if (avgCache?.D === D) return avgCache.a;
  const by = key => { const m = new Map(); for (const v of D.enriched) if (v[key]) { if (!m.has(v[key])) m.set(v[key], []); m.get(v[key]).push(v); } return [...m.values()].map(vs => profileStats(vs, null)); };
  const m = xs => { const a = xs.filter(x => x !== null && x !== undefined); return a.length ? mean(a) : null; };
  const E = by('employeeId'), L = by('locationId');
  const a = {
    employee: { rating: m(E.map(s => s.ratingMean)), value: m(E.map(s => s.valueMean)), ome: m(E.map(s => m(s.visits.map(v => v.ome)))), ohim: m(E.map(s => m(s.visits.map(v => v.ohim)))),
      beau: m(D.employees.map(e => e.beau)), size: m(D.employees.map(e => e.size)), tech: m(D.employees.map(e => e.tech)) },
    location: { rating: m(L.map(s => s.ratingMean)), value: m(L.map(s => s.valueMean)) },
  };
  avgCache = { D, a };
  return a;
}
