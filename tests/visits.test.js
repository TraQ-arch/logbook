// Logging rules on invented data (safe to publish).
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { openDb, saveSettings } from '../src/data/db.js';
import { blankVisit, saveVisit, logVisit, discardDrafts, createEmployee, createLocation } from '../src/data/visits.js';
import {
  missingEssentials, canLog, incompleteSection, nextVis, nextId, nearbyDrafts, dueDrafts, isPlanned, sameDayClash, gaps,
  pendingNextTime, staffAt, feeSuggestion, similarNames, placesWithin, parseCoordinates, codeGrid, toggleCode, sharedCandidates, visitTime, bracket,
} from '../src/engine/visit.js';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/engine/settings.js';
import { computeAll } from '../src/engine/compute.js';
import { liveFigures, shownCopy } from '../src/engine/live.js';
import { reessayerState } from '../src/engine/profile.js';

const S = mergeSettings(DEFAULT_SETTINGS, {
  kinds: [{ name: 'K1', group: 'K1', floor: { 1: 25000, 2: 75000, 3: 75000, 4: 100000, 5: 200000, 6: 200000, 7: 200000 } }],
  baseGroup: 'K1', bc: { K1: 500000 }, eMedian: 7,
});
const RULES = [
  { system: 'Ome', level: 1, codes: ['z'] }, { system: 'Ome', level: 3, codes: ['a3', 's3', 'd3'] }, { system: 'Ome', level: 7, codes: ['t1'] },
  { system: 'Ohim', level: 1, codes: ['z'] }, { system: 'Ohim', level: 3, codes: ['b3', 's3', 'd3'] }, { system: 'Ohim', level: 7, codes: ['t1'] },
];
const full = (o = {}) => ({ ...blankVisit({ date: '2026-12-10', start: '20:00', duration: 90, locationId: 'LOC-0001', employeeId: 'EMP-0001', kind: 'K1' }), fee: 300000, tip: 250000, rating: 7, omeCodes: ['a3'], ohimCodes: ['b3'], ...o });

describe('completeness', () => {
  it('five essentials, three lists', () => {
    const v = blankVisit({ date: '2026-12-10' });
    expect(missingEssentials(v)).toEqual(['duration', 'location', 'fee', 'tip']);
    expect(canLog(full())).toBe(true);
    expect(incompleteSection(v, '2026-12-10', S)).toBe('drafts');
    expect(incompleteSection({ ...full(), state: 'logged' }, '2026-12-10', S)).toBe(null);
    expect(incompleteSection({ ...full({ tip: null }), state: 'logged' }, '2026-12-10', S)).toBe('priority');   // logged anyway
    expect(incompleteSection({ ...full({ rating: null }), state: 'logged' }, '2026-12-10', S)).toBe('priority');
    expect(incompleteSection({ ...full({ employeeId: null }), state: 'logged' }, '2026-12-10', S)).toBe('priority');
    expect(incompleteSection({ ...full({ employeeId: null, employeeUnknown: true }), state: 'logged' }, '2026-12-10', S)).toBe(null);
    expect(incompleteSection({ ...full({ omeCodes: [], ohimCodes: [] }), state: 'logged' }, '2026-12-20', S)).toBe('optional');
    expect(incompleteSection({ ...full({ omeCodes: [], ohimCodes: [] }), state: 'logged' }, '2027-01-20', S)).toBe(null);   // dropped off after 30 days
  });
  it('numbers and ids', () => {
    expect(nextVis([{ vis: 'VIS-0130' }, { vis: null }, { vis: 'VIS-0009' }])).toBe('VIS-0131');
    expect(nextVis([{ vis: 'VIS-9999' }])).toBe('VIS-10000');
    expect(nextId([{ id: 'EMP-0058' }, { id: 'EMP-0003' }], 'EMP')).toBe('EMP-0059');
  });
});

describe('open visits and guards', () => {
  const t = Date.parse('2026-12-10T13:00:00Z');   // 20:00 at UTC+7
  it('times, planned, nearby, due', () => {
    expect(visitTime({ date: '2026-12-10', start: '20:00' })).toBe(t);
    const a = { ...blankVisit({ date: '2026-12-10', start: '21:30' }), updatedAt: '2026-12-09T00:00:00Z' };
    const b = { ...blankVisit({ date: '2026-12-10', start: '18:00' }), updatedAt: '2026-12-09T00:00:00Z' };
    const c = { ...blankVisit({ date: '2026-12-01', start: '18:00' }), updatedAt: '2026-12-01T00:00:00Z' };
    expect(isPlanned(a, t)).toBe(true); expect(isPlanned(b, t)).toBe(false);
    expect(nearbyDrafts([a, b, c], t).map(x => x.id).sort()).toEqual([a.id, b.id].sort());
    expect(dueDrafts([a, b, c], t).map(x => x.id)).toEqual([b.id, c.id]);     // until logged
  });
  it('same day clash', () => {
    const o = { ...full(), id: 'X', state: 'logged', vis: 'VIS-0001' };
    expect(sameDayClash(full(), [o]).length).toBe(1);
    expect(sameDayClash(full({ employeeId: 'EMP-2', locationId: 'LOC-2' }), [o]).length).toBe(0);
    expect(sameDayClash(full({ date: '2026-12-11' }), [o]).length).toBe(0);
  });
  it('gaps, staff, fee suggestion', () => {
    const h = ['2026-11-01', '2026-11-11', '2026-11-25'].map((date, i) => ({ ...full({ date, fee: 200000 + i * 10000 }), id: 'v' + i, state: 'logged' }));
    expect(gaps(h, '2026-12-03')).toEqual({ sinceLast: 8, avgGap: 12 });
    expect(staffAt('LOC-0001', h)).toEqual([{ id: 'EMP-0001', count: 3 }]);
    const loc = { id: 'LOC-0001', prices: { 90: 350000 } };
    expect(feeSuggestion(loc, 90, h)).toEqual({ fee: 350000, source: 'list' });
    expect(feeSuggestion({ ...loc, prices: {} }, 90, h)).toEqual({ fee: 220000, source: 'previous' });
    expect(feeSuggestion({ ...loc, prices: {} }, 60, h)).toEqual({ fee: 150000, source: 'estimated' });
  });
  it('duplicates and coordinates', () => {
    expect(similarNames('quang', [{ displayName: 'Quang (gym)' }, { displayName: 'Quân' }, { displayName: 'Quang' }]).length).toBe(2);
    expect(placesWithin({ lat: 21.0300, lng: 105.8500 }, [{ lat: 21.0302, lng: 105.8501 }, { lat: 21.04, lng: 105.85 }]).length).toBe(1);
    expect(parseCoordinates('21.03455, 105.84912')).toEqual({ lat: 21.03455, lng: 105.84912 });
    const d = parseCoordinates('21°02\'04.4"N 105°50\'56.8"E');
    expect(d.lat).toBeCloseTo(21.0346, 3); expect(d.lng).toBeCloseTo(105.8491, 3);
    expect(parseCoordinates('Dropped pin')).toBeNull();
  });
});

describe('code grid', () => {
  it('rows and toggles', () => {
    expect(sharedCandidates(RULES).map(x => x.code)).toEqual(['z', 's3', 'd3', 't1']);
    const g = codeGrid(RULES, ['s3']);
    expect(g[1]).toEqual({ level: 3, ome: ['a3', 'd3'], shared: ['s3'], ohim: ['b3', 'd3'] });
    let v = { omeCodes: [], ohimCodes: [] };
    v = { ...v, ...toggleCode(v, 'shared', 's3', RULES) };
    expect(v).toEqual({ omeCodes: ['s3'], ohimCodes: ['s3'] });
    v = { ...v, ...toggleCode(v, 'Ome', 'z', RULES) };          // exclusive code clears its own system only
    expect(v).toEqual({ omeCodes: ['z'], ohimCodes: ['s3'] });
    v = { ...v, ...toggleCode(v, 'Ome', 'a3', RULES) };         // and is cleared by any other code
    expect(v.omeCodes).toEqual(['a3']);
    v = { ...v, ...toggleCode(v, 'shared', 's3', RULES) };      // shared off removes it from both
    expect(v).toEqual({ omeCodes: ['a3'], ohimCodes: [] });
    expect(bracket(7.9)).toBe(7); expect(bracket(10)).toBe(10); expect(bracket(null)).toBeNull();
  });
});

describe('saving and logging', () => {
  it('draft → logged with number, history copy, for-next-time carried over, réessayer, discard', async () => {
    const d = openDb('v1');
    await saveSettings({ ...S }, 'test', d);
    await d.rules.bulkAdd(RULES);
    const e = await createEmployee({ displayName: 'Alpha', beau: 4, tech: 3 }, d);
    const l = await createLocation({ displayName: 'One', kind: 'K1', lat: 21, lng: 105, accuracy: 15 }, d);
    expect([e.id, l.id, l.prefix, e.prefix]).toEqual(['EMP-0001', 'LOC-0001', 'cs', 'e']);

    await d.visits.put({ ...full({ date: '2026-11-01' }), id: 'VIS-0130', vis: 'VIS-0130', state: 'logged', shown: { imported: true } });
    const v1 = await saveVisit(full({ date: '2026-12-01', forNextTime: 'ask for 120', reessayer: true }), d);
    expect((await d.visits.get(v1.id)).state).toBe('draft');
    const l1 = await logVisit(v1, { prev: 250000, live: 260000 }, d);
    expect(l1.vis).toBe('VIS-0131'); expect(l1.shown.prev).toBe(250000); expect(l1.shown.settingsVersion).toBe(1);

    const all = await d.visits.toArray();
    expect(pendingNextTime('EMP-0001', all)?.id).toBe(v1.id);
    expect(reessayerState('EMP-0001', [], all, S).remaining).toBe(3);

    const v2 = await logVisit(await saveVisit(full({ date: '2026-12-08' }), d), {}, d);
    expect(v2.vis).toBe('VIS-0132');
    const orig = await d.visits.get(v1.id);
    expect(orig.forNextTime).toBe(''); expect(orig.notes).toBe('for next time: ask for 120');
    expect(reessayerState('EMP-0001', [], await d.visits.toArray(), S).remaining).toBe(2);

    // a second tap on log, or a late autosave of the old draft copy, changes nothing
    const twice = await logVisit(v2.state ? { ...v2, vis: null, state: 'draft' } : v2, { prev: 9 }, d);
    expect(twice.vis).toBe('VIS-0132'); expect(twice.shown.prev).not.toBe(9);
    const late = await saveVisit({ ...v2, state: 'draft', vis: null }, d);
    expect(late.state).toBe('logged'); expect(late.vis).toBe('VIS-0132');
    expect((await d.visits.get(v1.id)).notes).toBe('for next time: ask for 120');   // carried once only
    // revising a logged visit keeps its number and its history copy
    const again = await logVisit({ ...v2, tip: 300000 }, { prev: 1 }, d);
    expect(again.vis).toBe('VIS-0132'); expect(again.shown.prev).not.toBe(1);

    // log anyway: a draft without a tip is logged; figures use what is there
    const v3 = await logVisit(await saveVisit(full({ date: '2026-12-09', tip: null, employeeId: 'EMP-9' }), d), {}, d);
    expect(v3.vis).toBe('VIS-0133');
    const ctx = { employees: new Map([[e.id, e]]), rules: RULES, settings: S };
    const enr = computeAll(await d.visits.toArray(), ctx);
    expect(enr.find(x => x.id === v3.id).value).toBeNull();
    expect(enr.length).toBe(4);

    const dr = await saveVisit(blankVisit({ date: '2026-12-10' }), d);
    expect(await discardDrafts([dr.id, v3.id], d)).toBe(1);          // logged visits are never discarded
    expect(await d.visits.get(v3.id)).toBeTruthy();
  });

  it('live figures before and after codes', () => {
    const e = { id: 'EMP-0001', beau: 4, tech: 3 };
    const hist = ['2026-11-01', '2026-11-11'].map((date, i) => ({ ...full({ date }), id: 'h' + i, vis: 'VIS-000' + i, state: 'logged' }));
    const ctx = { employees: new Map([[e.id, e]]), rules: RULES, settings: S };
    const enriched = computeAll(hist, ctx);
    const blank = liveFigures(full({ omeCodes: [], ohimCodes: [], tip: null }), { ...ctx, enriched });
    expect(blank.live).toBeNull(); expect(blank.liveFaded).toBe(true); expect(blank.liveTip).toBeGreaterThan(0);
    expect(blank.prev).toBe(250000); expect(blank.valueShown).toBeNull();
    const ticked = liveFigures(full({ tip: null }), { ...ctx, enriched });
    expect(ticked.liveFaded).toBe(false); expect(ticked.valuePreview).toBe(true); expect(ticked.valueShown).toBeGreaterThan(0);
    expect(ticked.past).not.toBeNull();
    const paid = liveFigures(full(), { ...ctx, enriched });
    expect(paid.valuePreview).toBe(false); expect(paid.tag).toBeTruthy();
    expect(shownCopy(paid).live % 1000).toBe(0);
    // no duration: nothing breaks
    const nod = liveFigures(full({ duration: null }), { ...ctx, enriched });
    expect(nod.live).toBeNull(); expect(nod.past).toBeNull();
  });
});

import { incompleteEmployee, incompleteLocation } from '../src/engine/completeness.js';
describe('incomplete profiles', () => {
  it('criteria', () => {
    expect(incompleteEmployee({ id: 'E1', prefix: '', beau: 3, tech: null, size: null }, [])).toEqual(['prefix', 'Tech', 'contact']);
    expect(incompleteEmployee({ id: 'E1', prefix: 'e', beau: 3, tech: 3, contactVia: { id: 'L1' } }, [])).toEqual([]);
    expect(incompleteLocation({ id: 'L1', kind: 'K1', addressText: 'x', lat: 21, lng: 105 }, [{ ownerType: 'location', ownerId: 'L1', status: 'current' }])).toEqual([]);
    expect(incompleteLocation({ id: 'L1', kind: null, lat: null }, [])).toEqual(['kind', 'address', 'position', 'contact']);
  });
});

import { plannedDrafts, homeDrafts, continueOffers } from '../src/engine/visit.js';
describe('planned visits (11 Dec)', () => {
  const t = Date.parse('2026-12-11T05:00:00Z');   // 12:00 in Hanoi
  const d = (id, date, start, extra = {}) => ({ id, state: 'draft', date, start, ...extra });
  const far = d('far', '2026-12-14', '20:00'), soon = d('soon', '2026-12-11', '20:00'), due = d('due', '2026-12-11', '10:00'), old = d('old', '2026-12-01', '10:00');
  const logged = { id: 'lg', state: 'logged', date: '2026-12-12', start: '10:00' };
  it('planned drafts are listed soonest first, whatever their distance', () => {
    expect(plannedDrafts([far, soon, due, logged], t).map(v => v.id)).toEqual(['soon', 'far']);
  });
  it('Home shows due drafts, then planned ones', () => {
    expect(homeDrafts([far, soon, due, old], t).map(v => v.id)).toEqual(['due', 'old', 'soon', 'far']);
  });
  it('New Visit offers planned visits first, then nearby drafts, once each', () => {
    expect(continueOffers([far, soon, due, old], t, 4).map(v => v.id)).toEqual(['soon', 'far', 'due']);
  });
});

import { saveEmployee, saveLocation, blankEmployee, blankLocation } from '../src/data/profiles.js';
describe('profile edit forms', () => {
  it('creates and edits an employee, its contacts, new words and a Réessayer switch, without touching visits', async () => {
    const d = openDb('t-prof-' + Math.random());
    await d.contacts.put({ id: 'CON-0007', ownerType: 'employee', ownerId: 'X', type: 'Phone', value: '1', status: null });
    await d.visits.put({ id: 'V1', state: 'logged', employeeId: 'EMP-0001', date: '2026-01-01' });
    const e = await saveEmployee({ ...blankEmployee(), displayName: ' Alpha ', features: ['new word'] },
      { contacts: [{ type: 'Zalo', value: 'https://zaloapp.com/qr/p/abc', status: 'current' }, { type: 'Phone', value: '  ' }], newWords: ['new word'], reessayer: true, at: '2026-02-01 10:00' }, d);
    expect(e.id).toBe('EMP-0001'); expect(e.displayName).toBe('Alpha');
    expect((await d.contacts.where('ownerId').equals('EMP-0001').toArray()).map(c => [c.id, c.type])).toEqual([['CON-0008', 'Zalo']]);
    expect(await d.features.get('new word')).toBeTruthy();
    expect(await d.events.toArray()).toMatchObject([{ employeeId: 'EMP-0001', on: true, at: '2026-02-01 10:00' }]);
    await saveEmployee({ ...e, displayName: 'Beta' }, { contacts: [] }, d);
    expect(await d.contacts.where('ownerId').equals('EMP-0001').count()).toBe(0);
    expect((await d.visits.get('V1')).employeeId).toBe('EMP-0001');
  });
  it('creates a location with cs by default', async () => {
    const d = openDb('t-prof-' + Math.random());
    const l = await saveLocation({ ...blankLocation(), prefix: '', displayName: 'Place', kind: 'K1' }, {}, d);
    expect(l).toMatchObject({ id: 'LOC-0001', prefix: 'cs' });
  });
});
