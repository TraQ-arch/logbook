// Saving profiles from the full edit forms: the record, its contacts, new feature words and Réessayer switches.
// Profile edits never touch visits (brief §3): historical visits stay attached by id.
import { db as defaultDb, touch } from './db.js';
import { nextId } from '../engine/visit.js';
import { todayISO, nowTime } from '../engine/everyday.js';

const now = () => new Date().toISOString();
import { tidy } from '../engine/everyday.js';
const plain = x => tidy(JSON.parse(JSON.stringify(x)));

// contacts: the full list for this owner after editing ({ id?, type, value, status, label, notes }); rows without a value are dropped
async function syncContacts(d, ownerType, ownerId, contacts) {
  const all = await d.contacts.toArray();
  const before = all.filter(c => c.ownerType === ownerType && c.ownerId === ownerId);
  const keep = contacts.filter(c => String(c.value || '').trim());
  const ids = new Set(keep.filter(c => c.id).map(c => c.id));
  for (const c of before) if (!ids.has(c.id)) await d.contacts.delete(c.id);
  const pool = [...all];
  for (const c of keep) {
    const rec = tidy({ id: c.id || nextId(pool, 'CON'), ownerType, ownerId, type: c.type, value: String(c.value).trim(), label: c.label || '', status: c.status || null, notes: c.notes || '' });
    if (!c.id) pool.push(rec);
    await d.contacts.put(rec);
  }
}

// emp: the edited record (a new one has no id). opts: { contacts, newWords, reessayer: true|false|undefined, at }
export async function saveEmployee(emp, { contacts = null, newWords = [], reessayer, at } = {}, d = defaultDb) {
  return d.transaction('rw', d.employees, d.contacts, d.features, d.events, d.meta, async () => {
    const rec = plain(emp);
    if (!rec.id) { rec.id = nextId(await d.employees.toArray(), 'EMP'); rec.createdAt = now().slice(0, 10); }
    rec.displayName = (rec.displayName || '').trim();
    rec.updatedAt = now();
    await d.employees.put(rec);
    for (const w of newWords.map(x => x.replace(/\s+/g, ' '))) if (w.trim() && !(await d.features.get(w.trim()))) await d.features.put({ word: w.trim(), category: '' });
    if (contacts) await syncContacts(d, 'employee', rec.id, contacts);
    // Réessayer switched from the profile: an event dated now (turning it on counts as ticked today)
    if (reessayer !== undefined) await d.events.add({ employeeId: rec.id, on: !!reessayer, at: at || `${todayISO()} ${nowTime()}`, source: 'profile' });
    await touch(d);
    return rec;
  });
}

export async function saveLocation(loc, { contacts = null } = {}, d = defaultDb) {
  return d.transaction('rw', d.locations, d.contacts, d.meta, async () => {
    const rec = plain(loc);
    if (!rec.id) { rec.id = nextId(await d.locations.toArray(), 'LOC'); rec.createdAt = now().slice(0, 10); }
    rec.displayName = (rec.displayName || '').trim();
    rec.prefix = rec.prefix || 'cs';
    rec.updatedAt = now();
    await d.locations.put(rec);
    if (contacts) await syncContacts(d, 'location', rec.id, contacts);
    await touch(d);
    return rec;
  });
}

// Blank records for "create without a visit" (Explore +)
export const blankEmployee = () => ({
  id: null, prefix: 'e', displayName: '', fullName: '', birthYear: null, que: '', beau: null, beauNotes: '', size: null, sizeNotes: '', tech: null, techNotes: '',
  notes: '', additionalNotes: '', knownSince: null, statusSeed: null, quenManual: false, retired: false, archived: false, contactVia: null, features: [], createdAt: null,
});
export const blankLocation = () => ({
  id: null, prefix: 'cs', displayName: '', fullName: '', aliases: '', kind: null, addressText: '', addressRaw: '', house: '', ngach: '', ngo: '', streetType: '', street: '', places: [],
  ward: '', district: '', city: '', country: '', postalCode: '', lat: null, lng: null, accuracy: null, positionSource: null, shortLinks: [], mapsName: '', website: '', otherUrls: '', notes: '',
  prices: { 60: null, 75: null, 90: null, 120: null }, contactVia: null, archived: false, importNote: null, createdAt: null,
});
