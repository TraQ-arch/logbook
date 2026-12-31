// The new formula's private amounts (Olivier, 31 Dec): a small file in TraQ's own Dropbox folder, found once by the app and
// used with one tap; the same file can be picked by hand in Settings › Restore. From then on the amounts are part of the
// settings, so every backup and copy carries them. The file names no person and holds no visit.
import { db, getMeta, setMeta, saveSettings, currentSettings } from './db.js';
import { download, status } from './sync.js';
import { todayISO } from '../engine/everyday.js';

export const FORMULA_FILE = '/TraQ_value.json';
const KEYS = ['formula', 'fairTags', 'worth', 'labels'];   // nothing else of the settings can be changed by such a file
export const isFormula = p => p?.format === 'traq-formula';
export function validateFormula(p) {
  if (!isFormula(p) || !p.id || !p.patch) return 'This file is not a TraQ formula.';
  const f = p.patch.fairTags, num = x => Number.isFinite(x) && x >= 0;
  if (p.patch.formula !== 'tags' || !f || ![f.start, f.openEach, f.openMax, f.plus, f.topMore].every(num) || !Object.keys(f.tags || {}).length) return 'This formula file is incomplete.';
  for (const e of Object.values(f.tags)) if (!num(e.k) || !f.floors?.[e.floor]) return 'This formula file is incomplete.';
  for (const e of Object.values(f.floors)) if (!num(e.base) || !num(e.other)) return 'This formula file is incomplete.';
  return null;
}
/** The formula waiting to be used, or null. Looks in Dropbox at each opening until a first one is used, then once a day; keeps what it found on the phone. */
export async function pendingFormula(d = db, { force = false } = {}) {
  const st = (await getMeta('formulaFile', d)) || {}, today = todayISO();
  const open = p => (p && !validateFormula(p) && p.id !== st.usedId ? p : null);
  if (open(st.found)) return st.laterOn === today && !force ? null : st.found;
  if (st.lookedOn === today && !force && (await currentSettings(d)).formula === 'tags') return null;
  const s = await status(d); if (!s.connected || s.needsSignIn) return null;
  let text; try { text = await download(FORMULA_FILE, d); } catch { return null; }     // no network: next time
  let p = null; try { p = text && JSON.parse(text); } catch {}
  await setMeta('formulaFile', { ...st, lookedOn: today, found: open(p) }, d);
  return open(p);
}
export async function useFormula(p, d = db) {
  const err = validateFormula(p); if (err) throw new Error(err);
  const patch = Object.fromEntries(KEYS.filter(k => p.patch[k]).map(k => [k, p.patch[k]]));
  const s = await saveSettings(patch, p.name || 'New formula', d);
  await setMeta('formulaFile', { ...((await getMeta('formulaFile', d)) || {}), usedId: p.id, usedAt: new Date().toISOString(), found: null }, d);
  return s;
}
export const laterFormula = async (d = db) => setMeta('formulaFile', { ...((await getMeta('formulaFile', d)) || {}), laterOn: todayISO() }, d);
