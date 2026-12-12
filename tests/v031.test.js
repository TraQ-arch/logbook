// v0.3.1 rules on invented data (safe to publish).
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { openDb } from '../src/data/db.js';
import { blankVisit, saveVisit, logVisit, createEmployee, createLocation } from '../src/data/visits.js';
import { saveEmployee, saveLocation } from '../src/data/profiles.js';
import { stripCells, locationDrawer, lastCodes, shownEmpty, isComplete } from '../src/engine/visit.js';
import { tidy, tidyText } from '../src/engine/everyday.js';

const full = (o = {}) => ({ ...blankVisit({ date: '2026-12-10', start: '20:00', duration: 90, locationId: 'LOC-0001', employeeId: 'EMP-0001', kind: 'K1' }), fee: 300000, tip: 250000, rating: 7, omeCodes: ['a3'], ohimCodes: ['b3'], ...o });

describe('stray spaces', () => {
  it('trims ends, single spaces, keeps line breaks', () => {
    expect(tidyText('  Anh  Ba \n  second  line ')).toBe('Anh Ba\nsecond line');
    expect(tidy({ a: ' x ', b: [' y'], c: 3, d: null })).toEqual({ a: 'x', b: ['y'], c: 3, d: null });
  });
  it('saving trims every string of a visit and a profile', async () => {
    const d = openDb('t-trim');
    const v = await saveVisit({ ...full(), notes: 'slowly! ' }, d);
    expect(v.notes).toBe('slowly!');
    const e = await saveEmployee({ id: null, prefix: 'e', displayName: 'Ba ', que: 'Town ', features: [' tall'] }, {}, d);
    expect([e.displayName, e.que, e.features[0]]).toEqual(['Ba', 'Town', 'tall']);
    const l = await saveLocation({ id: null, displayName: ' Place', fullName: 'Full  Name ', kind: 'K1' }, { contacts: [{ type: 'Phone', value: ' 0900 ', status: 'current' }] }, d);
    expect(l.fullName).toBe('Full Name');
    expect((await d.contacts.toArray())[0].value).toBe('0900');
  });
});

describe('quick add', () => {
  it('stores a copy of a proxied features list (any iterable array-like)', async () => {
    const d = openDb('t-quick');
    const feats = new Proxy(['tall', 'calm'], {});
    const e = await createEmployee({ prefix: 'a', displayName: 'Bon ', features: feats }, d);
    const back = await d.employees.get(e.id);
    expect(back.features).toEqual(['tall', 'calm']); expect(back.prefix).toBe('a'); expect(back.displayName).toBe('Bon');
    const l = await createLocation({ displayName: 'Spot ', kind: 'K1', shortLinks: new Proxy(['https://x'], {}) }, d);
    expect((await d.locations.get(l.id)).shortLinks).toEqual(['https://x']);
  });
});

describe('history copy filled once complete', () => {
  it('an empty "shown at save" is filled the first time the logged visit is complete, then never changed', async () => {
    const d = openDb('t-shown');
    const v = { ...full(), employeeId: null, omeCodes: [], ohimCodes: [] };
    const logged = await logVisit(v, { prev: null, past: null, tier: null, live: null, rec: null }, d);
    expect(shownEmpty(logged.shown)).toBe(true);
    const fig = { prev: null, past: null, tier: 167000, live: 179000, rec: 6.7 };
    let r = await saveVisit({ ...logged, notes: 'x' }, d, { shown: fig });            // still incomplete: not filled
    expect(shownEmpty(r.shown)).toBe(true);
    r = await saveVisit({ ...logged, employeeId: 'EMP-0001', omeCodes: ['a3'], ohimCodes: ['b3'] }, d, { shown: fig });
    expect(r.shown.live).toBe(179000); expect(r.shown.at).toBe(logged.shown.at); expect(r.shown.filledAt).toBeTruthy();
    r = await saveVisit({ ...r, tip: 1 }, d, { shown: { ...fig, live: 1 } });
    expect(r.shown.live).toBe(179000);
    expect(shownEmpty({ imported: true })).toBe(false);
    expect(isComplete(full())).toBe(true);
  });
});

describe('New Visit helpers', () => {
  it('strip: min, max, latest, 2nd, 3rd', () => {
    const h = [5, 9, 6, null, 7, 4].map(x => ({ ome: x }));
    expect(stripCells(h, 'ome')).toEqual([4, 9, 4, 7, 6]);
    expect(stripCells([{ ome: 3 }], 'ome')).toEqual([3, 3, 3, null, null]);
    expect(stripCells([], 'ome')).toEqual([null, null, null, null, null]);
  });
  it('drawer: 2 closest, next 6, 3 most visited', () => {
    const locs = Array.from({ length: 10 }, (_, i) => ({ id: 'L' + i, lat: 21 + i * 0.001, lng: 105 }));
    const visits = [...Array(4).fill('L9'), ...Array(3).fill('L5'), 'L1', 'L1'].map((id, i) => ({ id: 'v' + i, state: 'logged', locationId: id, date: '2026-12-0' + (1 + (i % 9)) }));
    const dr = locationDrawer({ lat: 21, lng: 105 }, locs, visits);
    expect(dr.closest.map(x => x.l.id)).toEqual(['L0', 'L1']);
    expect(dr.next.map(x => x.l.id)).toEqual(['L2', 'L3', 'L4', 'L5', 'L6', 'L7']);
    expect(dr.top.map(x => [x.l.id, x.count])).toEqual([['L9', 4], ['L5', 3], ['L1', 2]]);
    const noPos = locationDrawer(null, locs, visits);
    expect(noPos.closest[0].d).toBe(null);
  });
  it('copy last codes: the latest earlier visit with codes', () => {
    expect(lastCodes([{ omeCodes: ['a'], ohimCodes: ['b'] }, { omeCodes: [], ohimCodes: [] }])).toEqual({ omeCodes: ['a'], ohimCodes: ['b'] });
    expect(lastCodes([])).toBe(null);
  });
});
