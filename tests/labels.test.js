// Label sets and Home categories on invented visits (no seed data).
import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/engine/settings.js';
import {
  profileStats, generosity, consistency, retention, diversity, staffToWatch, recommendations, codesAtLevels, topCodes, groupOfStats,
} from '../src/engine/labels.js';

const s = mergeSettings(DEFAULT_SETTINGS, {
  baseGroup: 'A', kinds: [{ name: 'K1', group: 'A', floor: {} }, { name: 'K2', group: 'B', floor: {} }, { name: 'K3', group: 'B', floor: {} }],
});
const L = s.labels;
let n = 0;
const V = (date, o = {}) => ({ id: 'V' + ++n, date, start: '10:00', kind: 'K1', duration: 90, fee: 200000, tip: 300000, live: 300000, rating: 7.5, value: 6.0, S: 6, ome: 6, ohim: 6, E: 7, tag: 'FAIR', ...o });
const rules = [
  { system: 'Ome', level: 5, codes: ['a5', 'b5'] }, { system: 'Ome', level: 6, codes: ['a6'] }, { system: 'Ome', level: 2, codes: ['a2'] }, { system: 'Ome', level: 7, codes: ['a7'] },
  { system: 'Ohim', level: 5, codes: ['h5', 'b5'] }, { system: 'Ohim', level: 6, codes: ['h6'] }, { system: 'Ohim', level: 3, codes: ['h3'] },
];

describe('profile stats', () => {
  it('counts visit days, gaps and days since', () => {
    const st = profileStats([V('2026-01-01'), V('2026-01-11'), V('2026-01-11'), V('2026-01-31')], '2026-02-10');
    expect(st.days).toBe(3); expect(st.gapMed).toBe(15); expect(st.since).toBe(10); expect(st.n).toBe(4);
  });
});

describe('generosity', () => {
  const at = (ratio, rating, k = 2) => generosity(profileStats(Array.from({ length: k }, (_, i) => V(`2026-01-0${i + 1}`, { tip: 300000 * ratio, rating })), '2026-02-01'), L);
  it('bands the median tip ÷ fair and splits by rating', () => {
    expect(at(0.85, 8).label).toBe('Bargain Hunter'); expect(at(0.85, 6).label).toBe('Strictly Business');
    expect(at(1.0, 6).label).toBe('Market Standard'); expect(at(1.10, 6).label).toBe('Market Standard');
    expect(at(1.2, 7).label).toBe('Conscious Generosity'); expect(at(1.2, 6.9).label).toBe('Soft Touch');
    expect(at(1.3, 7).label).toBe('Luxury Tax'); expect(at(1.3, 5).label).toBe('Habit Tax');
  });
  it('one visit with a tip gives its tip tag only', () => {
    expect(at(1.0, 8, 1)).toEqual({ label: null, single: 'FAIR' });
  });
});

describe('consistency', () => {
  const c = rs => consistency(profileStats(rs.map((r, i) => V(`2026-01-0${i + 1}`, { rating: r })), '2026-02-01'), L);
  it('needs 3 rated visits', () => { expect(c([8, 8]).label).toBe('Uncharted'); });
  it('σ ≤ 1.0 is steady', () => {
    expect(c([8, 8.5, 9]).label).toBe('Valeur Sûre'); expect(c([5, 5.5, 6]).label).toBe('No Bargain, No Rip-off');
    expect(c([6, 9, 9.5]).label).toBe('High-stakes Gamble'); expect(c([3, 6, 7]).label).toBe('High-Volatility');
  });
});

describe('retention', () => {
  const r = (dates, asOf, o = {}, opt) => retention(profileStats(dates.map(d => V(d, o)), asOf), L, opt);
  it('first match, in the agreed order', () => {
    expect(r(['2026-01-01'], '2026-02-01', {}, { retired: true })).toBe('Retired');
    expect(r(['2026-01-01'], '2026-02-01', {}, { retired: true, location: true })).toBe('Shelved');
    expect(r(['2026-01-01'], '2026-03-02')).toBe('Fresh Discovery');                      // 60 days
    expect(r(['2026-01-01'], '2026-03-03')).toBe('Forgotten Gem');                        // 61 days, rated highly
    expect(r(['2026-01-01'], '2026-03-03', { rating: 6 })).toBe('Passing Through');
    expect(r(['2026-01-01', '2026-01-11'], '2026-02-15', { rating: 6 })).toBe('Drifted'); // 35 days > 2 × 10
    expect(r(['2026-01-01', '2026-01-11'], '2026-01-30', { rating: 6 })).toBe('Steady Orbit');
    expect(r(['2026-01-01', '2026-01-08', '2026-01-15', '2026-01-22'], '2026-01-25', { value: 5 })).toBe('Guilty Pleasure');
    expect(r(['2026-01-01', '2026-01-08', '2026-01-15', '2026-01-22'], '2026-01-25')).toBe('Feels Like Home');
    expect(r(['2026-01-01', '2026-01-21', '2026-02-10', '2026-03-02'], '2026-03-05')).toBe('Steady Orbit');
  });
});

describe('diversity', () => {
  const d = ids => diversity(ids.map((e, i) => V(`2026-01-0${i + 1}`, { employeeId: e })), L).label;
  it('labels the staff mix', () => {
    expect(d(['e1'])).toBe('First-Timer Spot'); expect(d(['e1', 'e1', 'e1'])).toBe('Solo Sanctuary');
    expect(d(['e1', 'e2'])).toBe(null); expect(d(['e1', 'e1', 'e1', 'e2'])).toBe('Star-Dependent Hub');
    expect(d(['e1', 'e2', 'e3', 'e1'])).toBe('Rotating Boutique'); expect(d(['e1', 'e1', 'e1', 'e2', 'e2', 'e3', 'e3'])).toBe('Safe Haven');
  });
});

describe('staff to watch', () => {
  const vs = [
    ...['01', '02', '03'].map(d => V(`2026-01-${d}`, { employeeId: 'a', rating: 8, value: 6.5 })),
    ...['04', '05'].map(d => V(`2026-01-${d}`, { employeeId: 'b', rating: 9, value: 4.5 })),
    V('2026-01-06', { employeeId: 'c', rating: 4, value: 5 }), V('2026-01-07', { employeeId: 'r', rating: 10, value: 9 }),
  ];
  const w = staffToWatch(vs, id => id === 'r', L);
  it('finds the anchor, MVP, WVP, warning and top performers; retired staff are left out', () => {
    expect(w.anchor.id).toBe('a'); expect(w.anchor.share).toBeCloseTo(3 / 7);
    expect(w.mvp.id).toBe('a'); expect(w.wvp.id).toBe('b'); expect(w.warning.id).toBe('c');
    expect(w.top.map(x => x.id)).toEqual(['b', 'a', 'c']);
  });
  it('needs 4 visits and 2 current staff', () => {
    expect(staffToWatch(vs.slice(0, 3), () => false, L)).toBe(null);
  });
});

describe('codes', () => {
  it('counts distinct L5–L6 codes across both systems once', () => {
    expect(codesAtLevels({ omeCodes: ['a5', 'b5', 'a2'], ohimCodes: ['b5', 'h6'] }, rules, [5, 6])).toBe(3);
  });
  it('top codes by level then frequency, bonus excluded', () => {
    expect(topCodes([{ omeCodes: ['a2', 'a7', 'a5'] }, { omeCodes: ['a2', 'a6'] }], rules, 'Ome', 6, 7)).toEqual(['a6', 'a5', 'a2']);
  });
  it('kind group follows the settings (K3 counted with K2)', () => {
    expect(groupOfStats(profileStats([V('2026-01-01', { kind: 'K2' }), V('2026-01-02', { kind: 'K3' }), V('2026-01-03')], '2026-02-01'), s)).toBe('B');
  });
});

describe('Home recommendations', () => {
  const emps = ['bv', 'od', 'ree', 'sw', 'one', 'none', 'old'].map(id => ({ id, retired: id === 'old' }));
  const vs = [
    ...['2026-03-01', '2026-03-10', '2026-03-20'].map(d => V(d, { employeeId: 'bv', value: 6.2, rating: 6.5 })),
    ...['2026-01-01', '2026-01-11', '2026-01-21'].map(d => V(d, { employeeId: 'od', value: 5.0, rating: 8 })),  // gap 10, 49 days since
    V('2026-02-01', { employeeId: 'ree', rating: 4, value: 4 }),                                             // one visit, 59 days
    ...['2026-03-25', '2026-03-28'].map(d => V(d, { employeeId: 'sw', rating: 8.5, value: 5 })),
    V('2026-02-20', { employeeId: 'one', rating: 8, value: 5 }),
    V('2026-03-01', { employeeId: 'old', rating: 9, value: 9 }),
  ];
  const raw = new Map(vs.map(v => [v.id, v.employeeId === 'sw' ? { omeCodes: ['a5', 'a6'], ohimCodes: ['h5'] } : { omeCodes: ['a2'], ohimCodes: [] }]));
  const R = recommendations({ employees: emps, enriched: vs, rawById: raw, rules, settings: s, reessayer: id => ({ active: id === 'ree' }), asOf: '2026-04-01' });
  it('Best Value: 2+ visits, median of the last 5 ≥ 5.5, rating ≥ 6.0', () => { expect(R.bestValue.map(x => x.id)).toEqual(['bv']); });
  it('Overdue: Réessayer first (single visit = 30-day rhythm), then by days since ÷ usual gap', () => {
    expect(R.overdue.map(x => x.id)).toEqual(['ree', 'od']); expect(R.overdue[1].ratio).toBeCloseTo(7);
  });
  it('Sweet Spot: rated highly with 3+ L5–L6 codes per visit', () => { expect(R.sweetSpot.map(x => x.id)).toEqual(['sw']); });
  it('Unvisited: profiles without a visit, then people seen once, rated highly', () => {
    expect(R.unvisited.map(x => x.id)).toEqual(['none', 'one']); expect(R.unvisited[0].group).toBe(null);
  });
  it('retired employees are left out', () => { expect(Object.values(R).flat().some(x => x.id === 'old')).toBe(false); });
  it('overdue stops after 120 days (the 49-day case drops out; a recent regular comes in)', () => {
    const R2 = recommendations({ employees: emps, enriched: vs, rawById: raw, rules, settings: s, reessayer: () => ({ active: false }), asOf: '2026-06-01' });
    expect(R2.overdue.map(x => x.id)).toEqual(['sw']);
  });
});
