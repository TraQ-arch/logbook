// Engine tests on invented sample data (safe to publish). Kinds, codes and tables below are made up.
import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/engine/settings.js';
import { scoreSystem, levelMap, visitScores } from '../src/engine/codes.js';
import { eIndex, fairTip, respectFloor, value, tipTag, pastTip, tierTip, suggestedRating, profileRecommendedTip } from '../src/engine/formulas.js';
import { computeAll } from '../src/engine/compute.js';
import { derivedStatus, reessayerState } from '../src/engine/profile.js';
import { allowanceUpdate, ownGroupCheck, refitRating } from '../src/engine/rules.js';
import { parseMoney, formatK, payPeriod, matches } from '../src/engine/everyday.js';
import { median, quantile } from '../src/engine/stats.js';

// Invented rule table: system A and B, codes named a1..a7 / b1..b7 plus shared s3 and s6
const RULES = [
  { system: 'Ome', level: 1, codes: ['z'] }, { system: 'Ome', level: 2, codes: ['a2', 'a2b'] }, { system: 'Ome', level: 3, codes: ['a3', 'a3b', 's3'] },
  { system: 'Ome', level: 4, codes: ['a4', 'a4b', 'a4c'] }, { system: 'Ome', level: 5, codes: ['a5', 'a5b'] }, { system: 'Ome', level: 6, codes: ['s6', 's6b'] },
  { system: 'Ome', level: 7, codes: ['t1', 't2', 't3', 't4'] },
  { system: 'Ohim', level: 1, codes: ['z'] }, { system: 'Ohim', level: 2, codes: ['b2'] }, { system: 'Ohim', level: 3, codes: ['b3', 's3'] },
  { system: 'Ohim', level: 4, codes: ['b4', 'b4b'] }, { system: 'Ohim', level: 5, codes: ['b5'] }, { system: 'Ohim', level: 6, codes: ['s6'] }, { system: 'Ohim', level: 7, codes: ['t1'] },
];
const floor = (a, b, c, d) => ({ 1: a, 2: b, 3: b, 4: c, 5: d, 6: d, 7: d });
const S0 = mergeSettings(DEFAULT_SETTINGS, {
  kinds: [{ name: 'K1', group: 'K1', floor: floor(25000, 75000, 100000, 200000) }, { name: 'K2', group: 'K2', floor: floor(100000, 150000, 200000, 300000) }, { name: 'K3', group: 'K2', floor: floor(100000, 150000, 200000, 250000) }],
  baseGroup: 'K1', allowance: { K2: 60000 }, bc: { K1: 500000, K2: 800000 }, eMedian: 7.0,
});
const A = levelMap(RULES, 'Ome');

describe('code scores', () => {
  it('level rules', () => {
    expect(scoreSystem(['a2', 'a2b'], A, S0.scoring).score).toBe(1.0);
    expect(scoreSystem(['a2', 'a3', 'a3b'], A, S0.scoring).score).toBe(2.8);          // L3 base 2 + 0.8
    expect(scoreSystem(['a3', 'a4', 'a4b', 'a5', 's6'], A, S0.scoring).score).toBe(6.2); // 4 + 0.6 + 0.6 + 1.0
    expect(scoreSystem(['z', 'a4'], A, S0.scoring)).toMatchObject({ score: 0, conflict: true, maxLevel: 4 });
    expect(scoreSystem([], A, S0.scoring, true).score).toBeNull();
    expect(scoreSystem([], A, S0.scoring).score).toBeNull();
  });
  it('bonus is separate and capped; cap at 10; discretionary +0.5', () => {
    const r = scoreSystem(['a4', 'a4b', 'a4c', 'a5', 'a5b', 's6', 's6b', 't1', 't2', 't3', 't4'], A, S0.scoring);
    expect(r.score).toBe(8.4); expect(r.bonus).toBe(1.5); expect(r.maxLevel).toBe(7);
    expect(scoreSystem(['a4', 'a4b', 'a4c', 'a5', 'a5b', 's6', 's6b', 'a3'], A, S0.scoring, true).score).toBe(8.9);
    expect(scoreSystem(['a4', 'a5', 'a5b', 's6', 's6b', 'a4b', 'a4c', 'b9'], A, { ...S0.scoring, l6Each: 3 }).score).toBe(10);
  });
  it('shared codes count in both systems; level across both', () => {
    const r = visitScores({ omeCodes: ['s3'], ohimCodes: ['s3', 'b5'] }, RULES, S0);
    expect(r).toMatchObject({ ome: 2.0, ohim: 2.6, lmax: 5 });
  });
});

describe('formulas', () => {
  it('E index', () => {
    expect(eIndex({ beau: 4, size: 3, tech: 5 }, S0)).toBeCloseTo((0.4 * 3 + 0.3 * 4 + 0.3 * 5) / 5 * 10);
    expect(eIndex({ beau: 4, tech: 3 }, S0)).toBeCloseTo(7.0);
    expect(eIndex({ tech: 3 }, S0)).toBeCloseTo(6.0);
    expect(eIndex({}, S0)).toBeNull();
  });
  it('Respect Floor and its exception', () => {
    expect(respectFloor('K1', 4, 60, null, S0)).toBeCloseTo(100000 * 60 / 90);
    expect(respectFloor('K2', 6, 90, 4.9, S0)).toBe(200000);     // L5+ with rating < 5 drops to L4
    expect(respectFloor('K2', 6, 90, 5.0, S0)).toBe(300000);
    expect(respectFloor('K1', 0, 90, null, S0)).toBe(0);
  });
  it('fair tip: base, allowance for the non-base group, floor', () => {
    expect(fairTip({ S: 5, lmax: 4, kind: 'K1', duration: 90 }, S0)).toBe(66000 + 185000);
    expect(fairTip({ S: 5, lmax: 4, kind: 'K3', duration: 120 }, S0)).toBeCloseTo((66000 + 185000 + 60000) * 120 / 90);
    expect(fairTip({ S: 0.5, lmax: 7, kind: 'K2', duration: 90 }, S0)).toBe(300000);
  });
  it('Value at exactly fair: F = 6 when fee is at the reference and E at the median', () => {
    const v = value({ S: 6, E: 7.0, kind: 'K1', duration: 90, fee: 225000, tip: 66000 + 6 * 37000, lmax: 4 }, S0);
    expect(v.F).toBeCloseTo(6);
    expect(v.B).toBeCloseTo((0.65 * 6 + 0.35 * 7) * Math.sqrt(500000 / (225000 + 288000)));
    expect(v.H).toBeCloseTo((v.B + v.F) / 2);
    // 100k more tip ≈ 1.67 points less
    expect(v.F - value({ S: 6, E: 7.0, kind: 'K1', duration: 90, fee: 225000, tip: 388000, lmax: 4 }, S0).F).toBeCloseTo(100 / 60);
    expect(value({ S: null, kind: 'K1', duration: 90, fee: 1, tip: 1 }, S0)).toBeNull();
  });
  it('tags', () => {
    expect(tipTag(90000, 100000, 100000, S0)).toBe('BELOW FLOOR');
    expect(tipTag(89000, 100000, 0, S0)).toBe('LEAN');
    expect(tipTag(110000, 100000, 0, S0)).toBe('FAIR');
    expect(tipTag(125000, 100000, 0, S0)).toBe('GENEROUS');
    expect(tipTag(126000, 100000, 0, S0)).toBe('OVERPAID');
  });
  it('PAST: his usual tip moved by the slope per service point', () => {
    const h = [300, 300, 400].map((t, i) => ({ S: 5 + i, tip: t * 1000, duration: 90 }));
    const p = pastTip(h, { S: 7, kind: 'K1', lmax: 4, duration: 90 }, S0);
    expect(p.tip).toBe(300000 + 37000 * 1); expect(p.deltaS).toBe(1);
    expect(pastTip([], { S: 7 }, S0)).toBeNull();
  });
  it('TIER: lower quartile of comparable earlier visits, at least 3', () => {
    const e = [200, 250, 300, 400].map(t => ({ S: 5, E: 7, kind: 'K1', tip: t * 1000, duration: 90 }));
    expect(tierTip(e, { S: 5.5, E: 7.5, kind: 'K1', duration: 90 }, S0)).toBe(237500);
    expect(tierTip(e.slice(0, 2), { S: 5, E: 7, kind: 'K1', duration: 90 }, S0)).toBeNull();
    expect(tierTip(e, { S: 5, E: 7, kind: 'K2', duration: 90 }, S0)).toBeNull();
  });
  it('suggested rating', () => {
    expect(suggestedRating(5, 5, [], S0)).toBeCloseTo(2.14 + 3 + 1.05);
    expect(suggestedRating(5, 5, [8, 9], S0)).toBeCloseTo(0.7 * 6.19 + 0.3 * 8.5);
  });
  it('profile recommended tip at usual service for 90 min', () => {
    const h = [4, 6, 5].map(S => ({ S, lmax: 4, kind: 'K1' }));
    expect(profileRecommendedTip(h, S0)).toBe(66000 + 37000 * 5);
  });
});

describe('recalculation pass, status, flags, rules', () => {
  const employees = new Map([['E1', { id: 'E1', beau: 4, tech: 4 }]]);
  const mk = (i, date, tip, codes) => ({ id: 'V' + i, vis: 'V' + i, state: 'logged', date, duration: 90, kind: 'K1', employeeId: 'E1', fee: 225000, tip, rating: 7, omeCodes: codes, ohimCodes: codes.map(c => c.replace('a', 'b')) });
  const visits = [mk(3, '2026-01-03', 300000, ['a4']), mk(1, '2026-01-01', 250000, ['a3']), mk(2, '2026-01-02', 280000, ['a4']), { ...mk(4, '2026-01-04', null, []), state: 'draft' }];
  const all = computeAll(visits, { employees, rules: RULES, settings: S0 });
  it('orders by date, skips drafts, fills PREV/PAST', () => {
    expect(all.map(v => v.id)).toEqual(['V1', 'V2', 'V3']);
    expect(all[0].prev).toBeNull(); expect(all[2].prev).toBe(280000);
    expect(all[1].past).toBeCloseTo(250000 + 37000 * (4 - 2));
  });
  it('status', () => {
    expect(derivedStatus({ retired: true, quenManual: true }, 9, S0)).toBe('retired');
    expect(derivedStatus({}, 4, S0)).toBe('quen');
    expect(derivedStatus({}, 3, S0)).toBe('new');
  });
  it('Réessayer lasts three logged visits and restarts when ticked again', () => {
    const ev = [{ employeeId: 'E1', on: true, at: '2026-01-01 00:00' }];
    const v = d => ({ employeeId: 'E1', state: 'logged', date: d, id: d });
    expect(reessayerState('E1', ev, [v('2026-01-02'), v('2026-01-03')], S0)).toEqual({ active: true, remaining: 1 });
    expect(reessayerState('E1', ev, [v('2026-01-02'), v('2026-01-03'), v('2026-01-04')], S0).active).toBe(false);
    const again = [v('2026-01-02'), { ...v('2026-01-03'), reessayer: true }, v('2026-01-04')];
    expect(reessayerState('E1', ev, again, S0)).toEqual({ active: true, remaining: 2 });
  });
  it('allowance only goes down and is held with too few visits', () => {
    const vis = n => Array.from({ length: n }, (_, i) => ({ kind: 'K2', S: 5, tip: 66000 + 185000 + 20000, duration: 90, date: '2026-03-0' + (i + 1) }));
    expect(allowanceUpdate(vis(5), S0, '2026-03-10')).toBeNull();
    const r = allowanceUpdate(vis(6), S0, '2026-03-10');
    expect(r.patch.allowance.K2).toBe(10000);
    const up = allowanceUpdate(vis(6).map(v => ({ ...v, tip: v.tip + 500000 })), S0, '2026-03-10');
    expect(up).toBeNull();
  });
  it('own group at N visits', () => {
    const vis = Array.from({ length: 10 }, () => ({ kind: 'K3', DC: 700000 }));
    const r = ownGroupCheck(vis, S0);
    expect(r.patch.kinds.find(k => k.name === 'K3').group).toBe('K3');
    expect(r.patch.bc.K3).toBe(700000); expect(r.patch.allowance.K3).toBe(60000);
    expect(ownGroupCheck(vis.slice(1), S0)).toBeNull();
  });
  it('refit skips accepted suggestions', () => {
    const vis = Array.from({ length: 12 }, (_, i) => ({ id: 'v' + i, ome: i % 5, ohim: i % 3, rating: 1 + 0.5 * (i % 5) + 0.2 * (i % 3) }));
    const r = refitRating(vis, new Map(), S0);
    expect(r.patch.rating.a).toBeCloseTo(1); expect(r.patch.rating.ome).toBeCloseTo(0.5); expect(r.patch.rating.ohim).toBeCloseTo(0.2);
    expect(refitRating(vis, new Map(vis.map(v => [v.id, { rec: v.rating }])), S0)).toBeNull();
  });
});

describe('everyday', () => {
  it('money', () => {
    expect(parseMoney('225')).toBe(225000); expect(parseMoney('1250')).toBe(1250000); expect(parseMoney('225000')).toBe(225000);
    expect(parseMoney('')).toBeNull(); expect(formatK(225000)).toBe('225k'); expect(formatK(75000, { sign: true })).toBe('+75k');
  });
  it('pay period 15th–14th', () => {
    expect(payPeriod('2026-12-14')).toMatchObject({ start: '2026-11-15', end: '2026-12-14' });
    expect(payPeriod('2026-12-15')).toMatchObject({ start: '2026-12-15', end: '2027-01-14' });
    expect(payPeriod('2026-01-03').start).toBe('2025-12-15');
  });
  it('search: accent-insensitive unless the query has accents', () => {
    expect(matches('Đặng Văn', 'dang')).toBe(true);
    expect(matches('Đặng Văn', 'đặng')).toBe(true);
    expect(matches('Dang Van', 'đặng')).toBe(false);
  });
  it('stats', () => {
    expect(median([3, 1, 2, 4])).toBe(2.5); expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
  });
});
