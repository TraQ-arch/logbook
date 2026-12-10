// One in-memory copy of the data for the screens, reloaded after every write. The data set is small
// (hundreds of visits), so recalculating everything on each load is instant and keeps one source of truth.
import { db, currentSettings } from '../data/db.js';
import { computeAll } from '../engine/compute.js';
import { derivedStatus, reessayerState } from '../engine/profile.js';

export const app = $state({ ready: false, version: 0 });
let cache = null;

export async function load() {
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
  cache = {
    visits, employees, locations, rules, events, contacts, features, settings, empMap, locMap, ctx, enriched,
    enrichedById: new Map(enriched.map(v => [v.id, v])),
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
