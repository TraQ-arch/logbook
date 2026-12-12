// Stage 4 overview figures on invented data (safe to publish).
import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/engine/settings.js';
import { cycleSeries, pulse, weeklyLine, weekStart, rhythm, tagCounts, vsFairSum, qualitySpend, allowanceProgress, records, calendarMonth, shiftMonth, nearYou, recGroupMatch } from '../src/engine/insights.js';

const S = mergeSettings(DEFAULT_SETTINGS, { kinds: [{ name: 'K1', group: 'K1' }, { name: 'K2', group: 'K2' }, { name: 'K3', group: 'K2' }], baseGroup: 'K1', budgetCap: 2000000, allowance: { K2: 45000 } });
const V = (date, fee, tip, o = {}) => ({ id: date + (o.k || ''), date, duration: 90, kind: 'K1', fee, tip, rating: 7, value: 5, ...o });

describe('pay cycles and pulse', () => {
  const E = [V('2026-10-20', 200000, 300000), V('2026-11-16', 200000, 200000), V('2026-11-20', 300000, 300000, { kind: 'K2', duration: 60 })];
  it('lists every period from the first visit, empty ones included', () => {
    const c = cycleSeries(E, S, '2026-12-01');
    expect(c.map(x => [x.key, x.count, x.total])).toEqual([['2026-10', 1, 500000], ['2026-11', 2, 1000000]]);
    expect(cycleSeries([V('2026-09-20', 1, 1), V('2026-11-20', 1, 1)], S, '2026-11-25').map(x => x.count)).toEqual([1, 0, 1]);
  });
  it('day, cap share, non-base share, pace, average of earlier periods', () => {
    const p = pulse(E, S, '2026-12-01');
    expect([p.day, p.len, p.spent, p.cap, p.capShare]).toEqual([17, 30, 1000000, 2000000, 0.5]);
    expect(p.otherShare).toBeCloseTo(0.6); expect(p.pace).toBeCloseTo(1000000 / 17 * 30); expect(p.avgCycle).toBe(500000);
    expect(p.per90).toBeCloseTo((400000 + 900000) / 2);
    expect(pulse(E, { ...S, budgetCap: null }, '2026-12-01').cap).toBe(null);
  });
});

describe('weekly line (Monday–Sunday)', () => {
  it('week start', () => { expect(weekStart('2026-12-12')).toBe('2026-12-07'); expect(weekStart('2026-12-07')).toBe('2026-12-07'); expect(weekStart('2026-12-13')).toBe('2026-12-07'); });
  it('this week so far against earlier weeks up to the same weekday', () => {
    const E = [V('2026-11-23', 100000, 100000), V('2026-11-28', 500000, 0), V('2026-11-30', 100000, 300000), V('2026-12-07', 100000, 0)];
    const w = weeklyLine(E, '2026-12-09', 12);                  // Wednesday
    expect(w.dayIdx).toBe(2); expect(w.spent).toBe(100000);
    expect(w.usual).toBe(300000);                                // (200k + 400k) / 2 weeks, up to Wednesday
    expect(w.below).toBe(true); expect(w.change).toBeCloseTo(-2 / 3);
    expect(w.weeks.map(x => x.total)).toEqual([700000, 400000, 100000]); expect(w.weekAvg).toBe(550000);
  });
});

describe('calibration, quality, allowance, records', () => {
  const E = [V('2026-11-01', 200000, 300000, { tag: 'FAIR', vsFair: 10000, rating: 9, employeeId: 'E1', locationId: 'L1' }),
    V('2026-11-02', 300000, 600000, { kind: 'K3', tag: 'OVERPAID', vsFair: 200000, rating: 6, employeeId: 'E2', locationId: 'L2' }),
    V('2026-11-03', 200000, 100000, { tag: 'LEAN', vsFair: -60000, rating: 8.5, duration: 60, employeeId: 'E1', locationId: 'L2' })];
  it('tags by base / other group, sum against fair', () => {
    const t = tagCounts(E, S);
    expect(t.base.FAIR + t.base.LEAN).toBe(2); expect(t.other.OVERPAID).toBe(1);
    expect(vsFairSum(E)).toEqual({ n: 3, total: 150000, each: 50000, overpaid: 1, tagged: 3 });
  });
  it('quality vs spend per 90; rhythm', () => {
    expect(qualitySpend(E).map(x => x.per90)).toEqual([500000, 900000, 450000]);
    expect(rhythm(E, 2).map(x => x.rating)).toEqual([6, 8.5]);
  });
  it('allowance from its first value towards 0', () => {
    expect(allowanceProgress([{ version: 1, values: { allowance: { K2: 60000 } } }, { version: 2, values: { allowance: { K2: 45000 } } }], S)).toEqual([{ group: 'K2', now: 45000, start: 60000, done: 0.25 }]);
  });
  it('records: counts, best rating, cheapest great visits, next milestones', () => {
    const r = records(E, [{ id: 'L1', ward: 'W1' }, { id: 'L2', ward: 'W2' }]);
    expect([r.visits, r.people, r.places, r.wards, r.first]).toEqual([3, 2, 2, 2, '2026-11-01']);
    expect(r.best.rating).toBe(9);
    expect(r.cheapGreat.map(x => x.per90)).toEqual([450000, 500000]);
    expect(r.next).toEqual({ visits: 50, wards: 5 });
  });
});

describe('calendar, near you, recommendation split', () => {
  it('a month starting on Sunday has 6 blank cells; two visits on one day', () => {
    const c = calendarMonth([V('2026-11-14', 1, 1, { k: 'a' }), V('2026-11-14', 1, 1, { k: 'b' }), V('2026-12-01', 1, 1)], '2026-11');
    expect(c.lead).toBe(6); expect(c.days.length).toBe(30); expect(c.days[13].visits.length).toBe(2); expect(c.visits.length).toBe(2);
    expect(shiftMonth('2026-12', 1)).toBe('2027-01'); expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
  it('near you sorts by distance and counts visits', () => {
    const locs = [{ id: 'A', lat: 21.01, lng: 105 }, { id: 'B', lat: 21.001, lng: 105 }, { id: 'C', lat: 21.002, lng: 105, archived: true }];
    const n = nearYou({ lat: 21, lng: 105 }, locs, [{ locationId: 'A' }, { locationId: 'A' }]);
    expect(n.map(x => [x.l.id, x.visits])).toEqual([['B', 0], ['A', 2]]);
    expect(nearYou(null, locs, [])).toEqual([]);
  });
  it('Mù list vs XB + FT list; profiles without a visit in both', () => {
    const rs = [{ group: 'K1' }, { group: 'K2' }, { group: null }];
    expect(rs.filter(recGroupMatch(S, 'base')).length).toBe(2); expect(rs.filter(recGroupMatch(S, 'other')).length).toBe(2);
  });
});
