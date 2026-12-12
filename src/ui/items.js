// A person or place as the Quick Action Sheet reads it (same shape as Explore's items).
import { empName, locName } from './store.svelte.js';
import { profileStats } from '../engine/labels.js';

export const mainLocation = vs => { const c = new Map(); for (const v of vs) if (v.locationId) c.set(v.locationId, (c.get(v.locationId) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
export function itemOf(D, type, id, today) {
  if (type === 'employee') {
    const e = D.empMap.get(id); if (!e) return null;
    const vs = D.enriched.filter(v => v.employeeId === id), st = profileStats(vs, today);
    return { type, id, rec: e, st, loc: D.locMap.get(mainLocation(vs)) || null, name: empName(e), kind: st.mainKind, ree: D.reessayer(id), status: D.status(id) };
  }
  const l = D.locMap.get(id); if (!l) return null;
  const vs = D.enriched.filter(v => v.locationId === id), st = profileStats(vs, today);
  return { type, id, rec: l, st, name: locName(l), kind: l.kind || st.mainKind, pos: l };
}
