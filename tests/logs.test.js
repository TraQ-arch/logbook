// Logs grouping and subtotals on invented data (safe to publish).
import { describe, it, expect } from 'vitest';
import { buildLogs, subtotal, cCount, topCodes, daysBetween, visitText } from '../src/engine/logs.js';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/engine/settings.js';
import { matches, payPeriod } from '../src/engine/everyday.js';

const S = mergeSettings(DEFAULT_SETTINGS, { kinds: [{ name: 'K1' }, { name: 'K2' }], cCodes: ['t1'] });
let n = 0;
const V = (date, o = {}) => ({ id: 'V' + ++n, vis: 'VIS-' + String(n).padStart(4, '0'), state: 'logged', date, start: '20:00', duration: 90, kind: 'K1', fee: 200000, tip: 300000, omeCodes: [], ohimCodes: [], ...o });

describe('pay cycles', () => {
  const visits = [
    V('2026-10-20'), V('2026-11-02', { duration: 60, fee: 150000, tip: 150000 }),        // cycle 15 Oct – 14 Nov
    V('2026-11-15', { kind: 'K2', fee: 400000, tip: 400000, ca: true }),                 // cycle 15 Nov – 14 Dec
    V('2026-11-29', { omeCodes: ['t1', 'a'], ohimCodes: ['t1'], ch: true }), V('2026-12-08'),
    { ...V('2026-12-09'), state: 'draft' },                                              // drafts are not in Logs
  ];
  const fig = new Map(visits.map((v, i) => [v.id, { value: [5, 6, 7, 4, 8, 1][i] }]));
  const L = buildLogs(visits, fig, S, '2026-12-10');

  it('groups by 15th–14th, newest first, drafts left out', () => {
    expect(L.count).toBe(5);
    expect(L.cycles.map(c => [c.start, c.end, c.rows.length])).toEqual([['2026-11-15', '2026-12-14', 3], ['2026-10-15', '2026-11-14', 2]]);
    expect(L.cycles[0].current).toBe(true);
    expect(L.cycles[0].rows.map(r => r.v.date)).toEqual(['2026-12-08', '2026-11-29', '2026-11-15']);
  });
  it('subtotal: count, hours, fee, tip, per 90, kinds, average Value, C', () => {
    const s = L.cycles[0].sub;
    expect([s.count, s.minutes, s.fee, s.tip, s.total]).toEqual([3, 270, 800000, 1000000, 1800000]);
    expect(s.per90).toBeCloseTo(600000);
    expect(s.kinds).toEqual([{ kind: 'K1', amount: 1000000 }, { kind: 'K2', amount: 800000 }]);
    expect(s.value).toBeCloseTo(6.333, 2);                       // median of 8, 4, 7
    expect(s.c).toBe(3);                           // CA + CH + t1 once (ticked in both systems)
    expect(L.cycles[1].sub.per90).toBeCloseTo((500000 + 450000) / 2);
  });
  it('comparisons: pro rata count, per 90 against earlier cycles, total against the previous cycle', () => {
    const c = L.cycles[0].cmp;
    expect(c.count).toBeCloseTo(3 - 2 * (26 / 30));
    expect(c.per90).toBeCloseTo(600000 / 475000 - 1);
    expect(c.vsLast).toBe(1800000 - 800000);
    expect(L.cycles[1].cmp).toBe(null);
  });
  it('gap pills from logsGapDays between two visits of a cycle', () => {
    expect(L.cycles[0].items.map(x => (x.gap ? 'gap' + x.gap : x.v.date))).toEqual(['2026-12-08', 'gap9', '2026-11-29', 'gap14', '2026-11-15']);
    expect(L.cycles[1].items.filter(x => x.gap).map(x => x.gap)).toEqual([13]);
  });
  it('a filter keeps only matches, without comparisons or gaps', () => {
    const F = buildLogs(visits, fig, S, '2026-12-10', v => v.kind === 'K2');
    expect(F.count).toBe(1);
    expect(F.cycles[0].cmp).toBeUndefined();
    expect(F.cycles[0].items.length).toBe(1);
  });
  it('previous cycle with no visits counts as zero', () => {
    const L2 = buildLogs([V('2026-09-20'), V('2026-11-20')], new Map(), S, '2026-12-10');
    expect(L2.cycles[0].cmp.vsLast).toBe(500000);
  });
  it('empty pay periods count as zero in the average', () => {
    const L3 = buildLogs([V('2026-08-20'), V('2026-08-21'), V('2026-10-20')], new Map(), S, '2026-11-10');
    expect(L3.cycles[0].cmp.count).toBeCloseTo(1 - (2 / 2) * (27 / 31));     // Aug 2 visits, Sep none → average 1, pro rata to 10 Nov
  });
  it('a cycle that starts on the 1st ends on the last day of the month', () => {
    expect(payPeriod('2026-02-10', 1)).toMatchObject({ start: '2026-02-01', end: '2026-02-28' });
    expect(payPeriod('2026-12-20', 15)).toMatchObject({ start: '2026-12-15', end: '2027-01-14' });
  });
});


describe('helpers', () => {
  it('C count, top codes, days', () => {
    expect(cCount({ ca: true, ch: false, omeCodes: ['x'], ohimCodes: [] }, [])).toBe(1);
    // the counted code counts on the Ome side only (Olivier, 13 Dec)
    expect(cCount({ ca: false, ch: true, omeCodes: ['t1'], ohimCodes: ['t1'] }, ['t1'])).toBe(2);
    expect(cCount({ ca: false, ch: false, omeCodes: [], ohimCodes: ['t1'] }, ['t1'])).toBe(0);
    expect(topCodes(['a', 'b', 'c', 'd'], c => ({ a: 2, b: 5, c: 5, d: 3 })[c], 3)).toEqual(['b', 'c', 'd']);
    expect(daysBetween('2026-11-29', '2026-12-08')).toBe(9);
  });
  it('search text follows the accent rule', () => {
    const t = visitText({ notes: 'Phòng trên', vis: 'VIS-0132' }, { prefix: 'e', displayName: 'Đông' }, { displayName: 'Bến Gỗ' });
    expect(matches(t, 'dong')).toBe(true);
    expect(matches(t, 'Đông')).toBe(true);
    expect(matches(t, 'Dông')).toBe(false);
    expect(matches(t, '132')).toBe(true);
    expect(matches(t, 'phong')).toBe(true);
  });
  it('subtotal of visits without money', () => {
    const s = subtotal([{ v: { duration: null, fee: null, tip: null }, f: null }], S);
    expect([s.total, s.per90, s.value, s.kinds.length]).toEqual([0, null, null, 0]);
  });
});

import { matchesWords } from '../src/engine/everyday.js';
import { describe as d2, it as i2, expect as e2 } from 'vitest';
d2('word-start search', () => {
  i2('matches the start of words, accents ignored unless typed', () => {
    e2(matchesWords('Bờ Hồ Thịnh', 'thi')).toBe(true); e2(matchesWords('Bờ Hồ Thịnh', 'inh')).toBe(false);
    e2(matchesWords('Bờ Hồ Thịnh', 'ho thi')).toBe(true); e2(matchesWords('Bờ Hồ Thịnh', 'Thí')).toBe(false); e2(matchesWords('Đăng', 'dang')).toBe(true);
  });
});
