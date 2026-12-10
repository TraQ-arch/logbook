// Screen-side helpers: load everything, recompute, summarise.
import { db, currentSettings } from '../data/db.js';
import { computeAll } from '../engine/compute.js';
import { median } from '../engine/stats.js';

export async function loadAll() {
  const [visits, employees, locations, rules, events, settings] = await Promise.all([
    db.visits.toArray(), db.employees.toArray(), db.locations.toArray(), db.rules.toArray(), db.events.toArray(), currentSettings(),
  ]);
  const ctx = { employees: new Map(employees.map(e => [e.id, e])), rules, settings };
  return { visits, employees, locations, rules, events, settings, enriched: computeAll(visits, ctx) };
}

export function engineSummary({ enriched, settings }) {
  const vals = enriched.map(v => v.value).filter(x => x !== null);
  const tags = {};
  for (const v of enriched) if (v.tag) tags[v.tag] = (tags[v.tag] || 0) + 1;
  const scored = enriched.filter(v => v.S !== null).length;
  const withPast = enriched.filter(v => v.past !== null).length;
  return { logged: enriched.length, scored, withPast, medianValue: median(vals), tags, version: settings.version };
}
