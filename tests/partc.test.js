// Stage 5, Part C on invented data (no seed data): glossary cards, calibration console helpers, the general glossary.
import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/engine/settings.js';
import { computeAll } from '../src/engine/compute.js';
import { visitCard, profileCard, recCard, allowanceCard, paceCard, generalGlossary, rangeOf, TEXT } from '../src/engine/glossary.js';
import { sections, setPath, get, toText, fromText, validField } from '../src/ui/console.js';

const floor = { 1: 25000, 2: 75000, 3: 75000, 4: 100000, 5: 200000, 6: 200000, 7: 200000 };
const s = mergeSettings(DEFAULT_SETTINGS, {
  baseGroup: 'A', kinds: [{ name: 'K1', group: 'A', floor }, { name: 'K2', group: 'B', floor }],
  bc: { A: 500000, B: 800000 }, allowance: { B: 60000 },
});
const rules = [
  { system: 'Ome', level: 2, codes: ['o2'] }, { system: 'Ome', level: 3, codes: ['o3', 'p3'] }, { system: 'Ome', level: 5, codes: ['o5'] },
  { system: 'Ohim', level: 2, codes: ['h2'] }, { system: 'Ohim', level: 3, codes: ['h3', 'q3'] }, { system: 'Ohim', level: 5, codes: ['h5'] },
];
const employees = new Map([['E1', { id: 'E1', prefix: 'e', displayName: 'Ana', beau: 3.5, size: 3, tech: 4 }]]);
let n = 0;
const V = (date, o = {}) => ({ id: 'V' + ++n, vis: 'VIS-' + String(n).padStart(4, '0'), state: 'logged', date, start: '20:00', duration: 90, kind: 'K1',
  locationId: 'L1', employeeId: 'E1', fee: 200000, tip: 300000, rating: 7, omeCodes: ['o3', 'p3', 'o5'], ohimCodes: ['h3', 'q3'], ...o });
const visits = [V('2026-01-02'), V('2026-01-10', { tip: 250000 }), V('2026-01-20', { tip: 420000 }), V('2026-02-01'), V('2026-02-09', { tip: 600000, rating: 8 }), V('2026-02-20', { tip: 280000 })];
const ctx = { employees, rules, settings: s };
const enriched = computeAll(visits, ctx);
const last = enriched[enriched.length - 1];
const at = id => enriched.find(x => x.id === id);

describe('visit glossary cards', () => {
  it('Value: the formula and parts add up to the figure, and the overpaid case points at the tip', () => {
    const v = visits[4], f = at(v.id);
    const c = visitCard('value', v, f, { settings: s, enriched, empMap: employees });
    expect(c.figure).toBe(f.value.toFixed(1));
    expect(c.formula.result).toBe(f.value.toFixed(1));
    expect(Number(c.cols[0][0].val)).toBeCloseTo(f.B, 1);
    expect(Number(c.cols[0][1].val)).toBeCloseTo(f.F, 1);
    expect(f.value).toBeLessThan(s.fairPoint);
    expect(c.todo).toMatch(/^Below fair: tip \d+k above fair/);
    expect(c.todo).toContain('e Ana');
    expect(c.range.med).toBeGreaterThan(c.range.min);
  });
  it('Value in three bands; a tip gap under 20k is ignored', () => {
    const v = { ...visits[0], tip: 311000, fee: 200000 };
    const base = { S: 6, E: 7, ome: 6, ohim: 6, live: 300000, floor: 75000 };
    const card = f => visitCard('value', v, { ...base, ...f }, { settings: s, enriched, empMap: employees }).todo;
    expect(card({ value: 6.0, B: 6.0, F: 6.0 })).toBe('Fair.');                                   // 11k over fair: ignored
    expect(card({ value: 7.6, B: 9.2, F: 6.0 })).toBe('Good value: service well above the price.');
    expect(card({ value: 4.6, B: 3.2, F: 6.0 })).toBe('Below fair: service thin for the price.');
    const v2 = { ...v, tip: 360000 };
    expect(visitCard('value', v2, { ...base, value: 5.8, B: 6.2, F: 5.4 }, { settings: s, enriched, empMap: employees }).todo).toBe('Fair; the tip ran 60k above fair.');
  });

  it('Value fee line: the fee alone, per 90, against the fee reference', () => {
    const base = { S: 6, E: 7, ome: 6, ohim: 6, live: 300000, floor: 75000, value: 5.6, B: 6.0, F: 5.2 };
    const todo = v => visitCard('value', { ...visits[0], tip: 300000, ...v }, base, { settings: s, enriched, empMap: employees }).todo;
    expect(todo({ fee: 325000 })).toBe('Fair; fee 325k against the 225k reference.');
    expect(todo({ fee: 400000, duration: 120 })).toBe('Fair; fee 300k per 90 against the 225k reference.');
  });

  it('fair tip: rate against floor, and the visit-view line', () => {
    const v = visits[4], f = at(v.id);
    const c = visitCard('live', v, f, { settings: s, enriched, empMap: employees });
    expect(c.figure).toBe(Math.round(f.live / 1000) + 'k');
    expect(c.todo).toMatch(/above it\.$/);
    expect(c.what).toContain('66k plus 37k');
  });
  it('tip tag: the ratio and the overpaid line', () => {
    const v = visits[4], f = at(v.id);
    const c = visitCard('tag', v, f, { settings: s, enriched, empMap: employees });
    expect(f.tag).toBe('OVERPAID');
    expect(Number(c.formula.result)).toBeCloseTo(v.tip / f.live, 2);
    expect(c.todo).toMatch(/above LIVE/);
  });
  it('suggested rating: service rating and the mix with his mean', () => {
    const v = visits[5], f = at(v.id);
    const c = visitCard('rec', v, f, { settings: s, enriched, empMap: employees });
    expect(c.what).toContain('70 / 30');
    expect(c.todo).toBe('');   // a logged visit: nothing to accept
  });
  it('PAST and TIER cards exist when the figures do', () => {
    const v = visits[5], f = at(v.id);
    if (f.past != null) expect(visitCard('past', v, f, { settings: s, enriched, empMap: employees }).figure).toBe(Math.round(f.past / 1000) + 'k');
    expect(visitCard('tier', v, f, { settings: s, enriched, empMap: employees }).title).toBe('TIER');
  });
});

describe('profile, list and pacing cards', () => {
  it('generosity names the label and the ratio', () => {
    const c = profileCard('generosity', { type: 'employee', rec: employees.get('E1'), visits: enriched }, { settings: s, allProfiles: [], asOf: '2026-03-01' });
    expect(c.what).toMatch(/over \d+ visits: \d\.\d\d×/);
    expect(c.title).not.toBe('');
  });
  it('every profile label gets its own line', () => {
    const P = { type: 'employee', rec: employees.get('E1'), visits: enriched };
    for (const key of ['generosity', 'consistency', 'retention']) {
      const c = profileCard(key, P, { settings: s, allProfiles: [], asOf: '2026-03-01' });
      expect(c.todo.length, key).toBeGreaterThan(0);
      expect(c.todo).not.toMatch(/\{|undefined|NaN/);
    }
    const cons = profileCard('consistency', P, { settings: s, allProfiles: [], asOf: '2026-03-01' });
    expect(cons.figure.startsWith('± ')).toBe(true); expect(cons.what).not.toContain('σ');
  });

  it('retention gives the rule that matched', () => {
    const c = profileCard('retention', { type: 'employee', rec: employees.get('E1'), visits: enriched }, { settings: s, allProfiles: [], asOf: '2026-03-01' });
    expect(c.rule.length).toBeGreaterThan(0);
  });
  it('recommendations, allowance and pace', () => {
    expect(recCard('overdue', { since: 40, gap: 12, reessayer: true }, { settings: s }).what).toBe('Réessayer on. 40 days since, usual gap 12.');
    expect(allowanceCard(s, { group: 'B', base: 'A' }).todo).toContain('60k now');
    const p = paceCard({ spent: 9000000, pace: 18000000, cap: 19000000, day: 15, len: 30 }, s, { endLabel: '14 Mar' });
    expect(p.todo).toBe('At this pace: 18.0M by 14 Mar, 1.0M under the cap.');
  });
  it('the range needs five figures and keeps this case inside it', () => {
    expect(rangeOf([1, 2, 3], 2)).toBeNull();
    const r = rangeOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 12);
    expect(r.max).toBe(12); expect(r.p10).toBeLessThan(r.med); expect(r.p90).toBeGreaterThan(r.med);
  });
  it('the general glossary carries no kind name of its own and reads the settings', () => {
    const g = generalGlossary(s);
    expect(g.find(x => x.title === 'B allowance')).toBeTruthy();
    expect(JSON.stringify(g)).toContain('66k');
    expect(JSON.stringify(TEXT)).not.toMatch(/\bXB\b|Mù/);
  });
});

describe('calibration console', () => {
  it('sections run from everyday to rules, and paths read the settings', () => {
    const sec = sections(s);
    expect(sec.map(x => x.title)).toEqual(['Everyday', 'Codes and structure', 'Thresholds', 'Formula factors', 'Maintained by rule']);
    for (const row of sec.flatMap(x => x.rows)) for (const f of row.fields || []) expect(get(s, f.path)).not.toBeUndefined();
  });
  it('typed values: k, %, days; invalid values refused', () => {
    expect(fromText({ kind: 'k' }, '66')).toBe(66000);
    expect(toText({ kind: 'k' }, 66000)).toBe('66');
    expect(fromText({ kind: 'pct' }, '70')).toBeCloseTo(0.7);
    expect(validField({ kind: 'day' }, 29)).toBe(false);
    expect(validField({ kind: 'k', nullable: true }, fromText({ kind: 'k', nullable: true }, ''))).toBe(true);
  });
  it('setPath copies, never changes the original', () => {
    const p = setPath(s, 'tier.sWindow', 1.5);
    expect(p.tier.sWindow).toBe(1.5); expect(s.tier.sWindow).toBe(1.0); expect(p.tier.eWindow).toBe(1.2);
  });
});

import { rangePlot } from '../src/ui/profile.js';
describe('range plot', () => {
  it('one capsule from the lowest to the highest score, dots only for outliers', () => {
    const r = rangePlot([6, 6.5, 7, 7, 7.5, 8, 2]);
    expect(r.dots).toEqual([20]);                 // 2.0 is far outside: an outlier
    expect(r.left).toBe(60); expect(r.right).toBe(80);
    expect(rangePlot([5, 6, 7])).toEqual({ left: 50, right: 70, dots: [] });
    expect(rangePlot([8.9, 8.9, 8.9, 8.9, 8.9, 8.4, 9.3]).dots).toEqual([]);   // very steady: 0.5 lower is no outlier
  });
});
