// The phone database (IndexedDB through Dexie). Versioned schema; each later version adds an upgrade step,
// run once on first launch after an automatic safety copy (see backup.js).
import Dexie from 'dexie';
import { DEFAULT_SETTINGS, mergeSettings } from '../engine/settings.js';

export const SCHEMA_VERSION = 1;
export const TABLES = ['visits', 'employees', 'locations', 'contacts', 'features', 'rules', 'events', 'settings', 'meta'];

export function openDb(name = 'traq') {
  const db = new Dexie(name);
  db.version(SCHEMA_VERSION).stores({
    visits: 'id, vis, date, locationId, employeeId, state',
    employees: 'id, displayName',
    locations: 'id, displayName',
    contacts: 'id, ownerId',
    features: 'word',
    rules: '++key, system',
    events: '++key, employeeId',
    settings: 'version',          // every settings version is kept: { version, values, at, note }
    meta: 'key',                  // pin, lastBackupAt, importedAt, proposals, lastChangeAt …
  });
  return db;
}

export const db = typeof indexedDB !== 'undefined' ? openDb() : null;

// Settings: the latest version, merged over the defaults (new defaults appear automatically)
export async function currentSettings(d = db) {
  const last = await d.settings.orderBy('version').last();
  return { ...mergeSettings(DEFAULT_SETTINGS, last?.values || {}), version: last?.version ?? 0 };
}
export async function saveSettings(patch, note, d = db) {
  const cur = await currentSettings(d);
  const values = mergeSettings(cur, patch);
  const version = (cur.version || 0) + 1;
  values.version = version;
  await d.settings.put({ version, values, at: new Date().toISOString(), note: note || '' });
  await touch(d);
  return values;
}

export const getMeta = async (key, d = db) => (await d.meta.get(key))?.value;
export const setMeta = (key, value, d = db) => d.meta.put({ key, value });
// Every change marks the time; listeners (the Dropbox sync) hear about it
const touchers = new Set();
export const onTouch = fn => { touchers.add(fn); return () => touchers.delete(fn); };
export const touch = async (d = db) => { await setMeta('lastChangeAt', new Date().toISOString(), d); touchers.forEach(f => { try { f(); } catch {} }); };

export async function counts(d = db) {
  const out = {};
  for (const t of TABLES) out[t] = await d[t].count();
  out.logged = await d.visits.where('state').equals('logged').count();
  return out;
}

export async function isEmpty(d = db) {
  return (await d.visits.count()) + (await d.employees.count()) + (await d.locations.count()) === 0;
}

// Ask Android not to clear our storage to free space
export async function askPersistence() {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch { return false; }
}
