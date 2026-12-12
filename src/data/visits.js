// Saving visits and profiles created while logging. Facts only: every figure is recalculated by the engine.
import { db as defaultDb, currentSettings, touch } from './db.js';
import { carryNextTime, nextId, nextVis, pendingNextTime, isComplete, shownEmpty } from '../engine/visit.js';
import { tidy } from '../engine/everyday.js';
import { visitSortKey } from '../engine/compute.js';

const now = () => new Date().toISOString();
const rid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36);

// A fresh visit record (not yet stored)
export function blankVisit({ date, start = null, duration = null, locationId = null, employeeId = null, kind = null } = {}) {
  return {
    id: 'D-' + rid(), vis: null, state: 'draft',
    date, start, duration, locationId, kind, employeeId, employeeUnknown: false,
    fee: null, feeSource: null, tip: null, rating: null,
    omeCodes: [], ohimCodes: [], omePlus: false, ohimPlus: false,
    highlights: '', caCh: null, ca: false, ch: false, reessayer: false, notes: '', forNextTime: '',
    shown: null, createdAt: now(), updatedAt: now(), loggedAt: null,
  };
}

// Save on every change (drafts and revisions alike). Strings are tidied (stray spaces).
// shown: what the screen shows now; used only to fill an empty history copy the first time a logged visit is complete.
export async function saveVisit(v, d = defaultDb, { shown = null } = {}) {
  const rec = { ...tidy($plain(v)), updatedAt: now() };
  // A logged visit is never turned back into a draft, and keeps its number and history copy
  const stored = await d.visits.get(rec.id);
  if (stored?.state === 'logged') {
    Object.assign(rec, { state: 'logged', vis: stored.vis, shown: stored.shown, loggedAt: stored.loggedAt });
    if (shown && shownEmpty(stored.shown) && isComplete(rec)) {
      const s = await currentSettings(d);
      rec.shown = { ...shown, settingsVersion: s.version, at: stored.shown?.at || stored.loggedAt, filledAt: now() };
    }
  }
  await d.visits.put(rec); await touch(d);
  return rec;
}

// Log: give the readable number, keep the history copy of what the screen showed, carry the
// pending "for next time" note of the previous visit with the same employee into that visit's notes.
export async function logVisit(v, shown, d = defaultDb) {
  return d.transaction('rw', d.visits, d.settings, d.meta, async () => {
    const all = await d.visits.toArray();
    const s = await currentSettings(d);
    const stored = all.find(x => x.id === v.id);
    const already = stored?.state === 'logged';      // a revision, or a second tap: same number, same history copy, no second carry
    const rec = { ...tidy($plain(v)), state: 'logged', vis: already ? stored.vis : v.vis || nextVis(all), loggedAt: already ? stored.loggedAt : v.loggedAt || now(), updatedAt: now(),
      shown: already ? stored.shown : v.shown || { ...shown, settingsVersion: s.version, at: now() } };
    if (rec.employeeId && !already) {
      const prev = pendingNextTime(rec.employeeId, all, rec.id);
      if (prev && visitSortKey(prev) < visitSortKey(rec)) await d.visits.update(prev.id, { ...carryNextTime(prev), updatedAt: now() });
    }
    await d.visits.put(rec); await touch(d);
    return rec;
  });
}

// Only drafts can be discarded
export async function discardDrafts(ids, d = defaultDb) {
  const rows = (await d.visits.bulkGet(ids)).filter(v => v && v.state === 'draft');
  await d.visits.bulkDelete(rows.map(v => v.id)); await touch(d);
  return rows.length;
}

export async function createLocation(fields, d = defaultDb) {
  const id = nextId(await d.locations.toArray(), 'LOC');
  const rec = {
    id, prefix: fields.prefix || 'cs', displayName: fields.displayName.trim(), fullName: '', aliases: '', kind: fields.kind,
    addressText: fields.addressText || '', addressRaw: '', house: '', ngach: '', ngo: '', streetType: '', street: '', places: [], ward: '', district: '', city: '', country: '', postalCode: '',
    ...(fields.address || {}),
    lat: fields.lat ?? null, lng: fields.lng ?? null, accuracy: fields.accuracy ?? null, positionSource: fields.positionSource || null,
    shortLinks: fields.shortLinks || [], mapsName: '', website: '', otherUrls: '', notes: '',
    prices: { 60: null, 75: null, 90: null, 120: null }, contactVia: null, archived: false, importNote: null, createdAt: now().slice(0, 10),
  };
  await d.locations.add(tidy($plain(rec))); await touch(d);
  return rec;
}

export async function createEmployee(fields, d = defaultDb) {
  const id = nextId(await d.employees.toArray(), 'EMP');
  const rec = {
    id, prefix: fields.prefix || 'e', displayName: fields.displayName.trim(), fullName: '',
    birthYear: fields.birthYear ?? null, que: fields.que || '',
    beau: fields.beau ?? null, beauNotes: '', size: fields.size ?? null, sizeNotes: '', tech: fields.tech ?? null, techNotes: '',
    notes: '', additionalNotes: '', knownSince: null, statusSeed: null, quenManual: false, retired: false, archived: false,
    contactVia: null, features: fields.features || [], createdAt: now().slice(0, 10),
  };
  await d.employees.add(tidy($plain(rec))); await touch(d);
  return rec;
}

// Svelte state proxies → plain objects before storing
function $plain(v) { return JSON.parse(JSON.stringify(v)); }
