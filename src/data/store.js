// Writing the seed into the database, full backup (JSON), Excel copy, restore.
import { SCHEMA_VERSION, TABLES, currentSettings, getMeta, setMeta, touch } from './db.js';
import { DEFAULT_SETTINGS, mergeSettings } from '../engine/settings.js';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const DATA_TABLES = ['visits', 'employees', 'locations', 'contacts', 'features', 'rules', 'events', 'settings'];
const PRIVATE_META = ['pin', 'pinFails', 'lastBackupAt', 'dropbox', 'syncState'];   // device facts: never in a backup file, never taken from one

export async function writeSeed(d, seed, { importDate, files }) {
  await d.transaction('rw', d.tables, async () => {
    for (const t of DATA_TABLES) await d[t].clear();
    await d.visits.bulkPut(seed.visits);
    await d.employees.bulkPut(seed.employees);
    await d.locations.bulkPut(seed.locations);
    await d.contacts.bulkPut(seed.contacts);
    await d.features.bulkPut(seed.features);
    await d.rules.bulkAdd(seed.rules);
    if (seed.events.length) await d.events.bulkAdd(seed.events);
    const values = mergeSettings(DEFAULT_SETTINGS, seed.settingsPatch); values.version = 1;
    await d.settings.put({ version: 1, values, at: new Date().toISOString(), note: 'Seed import' });
    await setMeta('importedAt', importDate, d);
    await setMeta('importFiles', files, d);
    await setMeta('importReport', seed.report, d);
    await setMeta('proposals', seed.proposals, d);
    await touch(d);
  });
}

// ---------- Full backup (JSON): every table and setting, with the schema version
export async function makeBackup(d) {
  const tables = {};
  await d.transaction('r', d.tables, async () => {
    for (const t of DATA_TABLES) tables[t] = await d[t].toArray();
    tables.meta = (await d.meta.toArray()).filter(m => !PRIVATE_META.includes(m.key));
  });
  return { format: 'traq-backup', schema: SCHEMA_VERSION, app: APP_VERSION, createdAt: new Date().toISOString(), tables };
}

export function validateBackup(b) {
  if (!b || b.format !== 'traq-backup' || !b.tables) return 'This file is not a TraQ backup.';
  if (b.schema > SCHEMA_VERSION) return 'This backup comes from a newer version of TraQ. Update the app first.';
  for (const t of DATA_TABLES) if (!Array.isArray(b.tables[t])) return `The backup has no ${t} table.`;
  return null;
}

// Restore replaces everything except the PIN. Older schemas would be upgraded here (none yet: schema 1).
export async function restoreBackup(d, b) {
  const err = validateBackup(b); if (err) throw new Error(err);
  await d.transaction('rw', d.tables, async () => {
    for (const t of DATA_TABLES) { await d[t].clear(); if (b.tables[t]?.length) await d[t].bulkPut(b.tables[t]); }
    const keep = (await d.meta.toArray()).filter(m => PRIVATE_META.includes(m.key));
    await d.meta.clear();
    await d.meta.bulkPut([...(b.tables.meta || []).filter(m => !PRIVATE_META.includes(m.key)), ...keep]);
    await setMeta('restoredAt', new Date().toISOString(), d);
  });
  await touch(d);   // a restored phone is a change: its copy goes to Dropbox (a Dropbox restore marks itself sent)
}

// ---------- Excel copy: one sheet per table, IDs and relationships intact
const cell = v => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return { value: v, type: Number };
  if (typeof v === 'boolean') return { value: v, type: Boolean };
  if (Array.isArray(v)) return v.length && typeof v[0] !== 'object' ? { value: v.join(', '), type: String } : { value: JSON.stringify(v), type: String };
  if (typeof v === 'object') return { value: JSON.stringify(v), type: String };
  return { value: String(v), type: String };
};
function sheetOf(rows, columns) {
  const cols = columns || [...new Set(rows.flatMap(r => Object.keys(r)))];
  return [cols.map(c => ({ value: c, fontWeight: 'bold' })), ...rows.map(r => cols.map(c => cell(r[c])))];
}
export async function makeExcel(d, writeXlsxFile) {
  const s = await currentSettings(d);
  const emps = await d.employees.toArray();
  const data = {
    Visits: (await d.visits.toArray()).map(v => ({ ...v, shown: v.shown?.imported ? 'imported' : v.shown })),
    Employees: emps.map(({ features, ...e }) => e),
    Locations: await d.locations.toArray(),
    Contacts: await d.contacts.toArray(),
    Employee_Features: emps.flatMap(e => (e.features || []).map(f => ({ employee_id: e.id, feature: f }))),
    Feature_Vocabulary: await d.features.toArray(),
    Ome_Ohim_Rules: (await d.rules.toArray()).map(({ key, ...r }) => r),
    Reessayer_Events: (await d.events.toArray()).map(({ key, ...r }) => r),
    Settings: Object.entries(s).map(([setting, value]) => ({ setting, value: typeof value === 'object' ? JSON.stringify(value) : value })),
  };
  const names = Object.keys(data);
  return writeXlsxFile(names.map(n => sheetOf(data[n].length ? data[n] : [{}])), { sheets: names });
}

export const stamp = (now = new Date()) => {
  const p = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}_${p(now.getHours())}${p(now.getMinutes())}`;
};

// Hand files to the share sheet when Android accepts them; otherwise save them to the phone (Downloads).
// Some Android versions refuse .json or .xlsx in the share sheet: the JSON is then retried as plain text.
const download = files => files.forEach(f => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});
const canShare = list => { try { return !!navigator.canShare?.({ files: list }); } catch { return false; } };
export async function shareOrDownload(files, title) {
  const txt = f => (f.name.endsWith('.json') ? new File([f], f.name + '.txt', { type: 'text/plain' }) : f);
  try {
    for (const list of [files, files.map(txt)]) if (canShare(list)) { await navigator.share({ files: list, title }); return { how: 'shared', names: list.map(f => f.name) }; }
    const shareable = files.map(txt).filter(f => canShare([f]));
    if (shareable.length) {
      await navigator.share({ files: shareable, title });
      const rest = files.filter(f => !shareable.some(s => s.name === txt(f).name)); download(rest);
      return { how: 'mixed', names: shareable.map(f => f.name), downloaded: rest.map(f => f.name) };
    }
  } catch (e) {
    if (e?.name === 'AbortError') return { how: 'cancelled' };
  }
  download(files);
  return { how: 'downloaded', names: files.map(f => f.name) };
}

export async function backupDue(d, days) {
  const last = await getMeta('lastBackupAt', d);
  if (!last) return { due: true, last: null };
  return { due: (Date.now() - Date.parse(last)) / 86400000 >= days, last };
}
