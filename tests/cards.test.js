// The cards' pictures and the LATELY lines, on invented visits.
import { describe, it, expect } from 'vitest';
import { valueParts, rankLine, profileVisual, visitVisual, LABEL_TONE } from '../src/engine/cards.js';
import { latelyRatings, latelyValue, latelyTips, latelyRhythm, latelyPeople, trendLast, trendRecent, ordinal } from '../src/engine/lately.js';
import { profileStats } from '../src/engine/labels.js';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/engine/settings.js';

const s = mergeSettings(DEFAULT_SETTINGS, { kinds: [{ name: 'K1', group: 'A' }], baseGroup: 'A', bc: { A: 500000 }, allowance: {} });
const v = (date, rating, tip, o = {}) => ({ id: date, date, start: '20:00', duration: 90, kind: 'K1', employeeId: 'E1', rating, tip, fee: 225000, live: 300000, vsFair: tip - 300000, S: 6, E: 7, ome: 6, ohim: 6, value: 6 + (300000 - tip) / 120000, B: 6, tag: 'FAIR', rec: 6.5, floor: 75000, ...o });

describe('Value, part by part', () => {
  it('the rounded parts always add up to the figure shown', () => {
    for (const [q, tip, fee, E] of [[8.1, 700000, 350000, 7.1], [6.2, 260000, 240000, 6.3], [7.2, 375000, 225000, 8.6], [5.5, 290000, 225000, null]]) {
      const live = 345000, raw = [(q - 6) / 2, (live - tip) / s.k / 2, (-s.feeWeight * (fee - s.feeRef)) / s.k / 2, (s.eCredit * ((E ?? s.eMedian) - s.eMedian)) / 2];
      const value = 6 + raw.reduce((a, b) => a + b, 0), P = valueParts({ duration: 90, tip, fee }, { B: q, live, E, value }, s);
      expect(P).toHaveLength(4);
      expect(Math.round((6 + P.reduce((a, b) => a + b, 0)) * 10)).toBe(Math.round(value * 10));
      P.forEach((p, i) => expect(Math.abs(p - raw[i])).toBeLessThan(0.11));
    }
  });
  it('a part stopped at 0 or 10 shows as a limit', () => {
    expect(valueParts({ duration: 90, tip: 2000000, fee: 225000 }, { B: 4, live: 300000, E: null, value: 2 }, s)).toHaveLength(5);
  });
  it('where the visit ranks', () => {
    expect(rankLine([6, 7, 5, 3.8], 3.8, 'his')).toBe('His lowest Value of four.');
    expect(rankLine([6, 7, 5, 6.5, 4], 6.5, 'his')).toBe('His second-best Value of five.');
    expect(rankLine([6, 7, 5, 5.5, 4.5, 8], 6, 'his')).toBe('At his average.');
    expect(rankLine([6], 6, 'his')).toBe('');
  });
});

describe('LATELY', () => {
  it('the same tip whatever the rating, and the odd one out', () => {
    const vs = [9, 9.8, 6, 9, 6.4, 7.8, 6.1, 7].map((r, i) => v(`2026-0${i + 1}-01`, r, i === 6 ? 400000 : 600000));
    expect(latelyRatings(vs)).toBe('600k on 7 of 8 visits, whatever the rating. The one 400k tip gave his best Value.');
  });
  it('lower ratings with a tip cut', () => {
    const vs = [v('2026-01-01', 9.2, 475000, { value: 6.8 }), v('2026-02-01', 9, 475000, { value: 6.7 }), v('2026-03-01', 8, 375000, { value: 6.8 }), v('2026-04-01', 6.5, 375000, { value: 6.5 })];
    expect(latelyRatings(vs)).toBe('Last two ratings lower (8.0, then 6.5). You cut the tip by 100k and Value held.');
    expect(latelyRatings(vs, { person: false })).toBe('Last two ratings lower (8.0, then 6.5).');
    expect(latelyRatings(vs.slice(0, 2))).toBe('');
  });
  it('Value against the visits before', () => {
    const f = { date: '2026-05-01', value: 3.8, S: 8.7, tip: 700000, duration: 90 };
    expect(latelyValue(f, [])).toBe('First visit with him.');
    expect(latelyValue(f, [v('2026-03-02', 9, 400000, { S: 8.7, value: 7 }), v('2026-04-01', 9, 500000, { S: 8.7, value: 6 })])).toBe('Same service since March; the tip went 400k, 500k, 700k.');
    expect(latelyValue(f, [v('2026-04-01', 9, 340000, { duration: 60, value: 4.4 })])).toBe('Last time 340k for 60 min. Value down, from 4.4 to 3.8.');
    expect(latelyValue({ ...f, value: 6.7, tip: 350000 }, [v('2026-04-01', 9, 350000, { S: 6, value: 6 })])).toBe('Better service for the same tip as last time: Value up, from 6.0 to 6.7.');
  });
  it('tips, rhythm and people', () => {
    expect(latelyTips([1.5, 1.5, 1.5, 1.1, 1].map((x, i) => v(`2026-01-0${i + 1}`, 7, 300000 * x)))).toBe('The last two tips ran 1.05× fair, against 1.50× before: closer to fair.');
    const add = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
    expect(latelyRhythm({ gapMed: 13, last: '2026-03-01', since: 3 }, add)).toBe('At the usual rhythm, the next visit falls around 14 Mar.');
    expect(latelyRhythm({ gapMed: 13, last: '2026-03-01', since: 14 }, add)).toBe('At the usual rhythm, the next visit fell 1 day ago.');
    expect(latelyPeople(['a', 'a', 'b', 'a', 'b', 'c', 'a'].map(employeeId => ({ employeeId })))).toBe('Last five visits: three people, two new.');
  });
  it('the two lines over the trend graphs', () => {
    const a = v('2026-01-01', 7, 0, { value: 6, ome: 7, ohim: 5 }), b = v('2026-02-01', 5.5, 0, { value: 5.5, ome: 5, ohim: 4 });
    expect(trendLast([a, b])).toBe('Down on all four in his last visit.');
    expect(trendLast([a, { ...a, rating: 8 }])).toBe('Last visit: rating up.');
    expect(trendLast([a])).toBe('');
    expect(trendRecent([a, a, a, b])).toBe('Since the first visit: Ome down 2.0, rating down 1.5, Ohim down 1.0.');
    expect(trendRecent([a, a, a, a, a, a])).toBe('Last three against before: no real change.');
  });
  it('ordinals', () => { expect([1, 2, 3, 4, 11, 12, 21, 22].map(ordinal).join(' ')).toBe('1st 2nd 3rd 4th 11th 12th 21st 22nd'); });
});

describe('pictures', () => {
  const emp = { id: 'E1', prefix: 'e', displayName: 'Ana' }, empMap = new Map([['E1', emp]]);
  const vs = [v('2026-01-01', 8, 300000), v('2026-01-20', 7.5, 350000), v('2026-02-10', 8.2, 320000), v('2026-03-01', 5, 300000)];
  const ctx = { settings: s, allProfiles: [], asOf: '2026-03-10', empMap };
  it('every profile card draws from one visit up, without holes', () => {
    for (const n of [1, 2, 3, 4]) for (const key of ['consistency', 'generosity', 'retention', 'diversity', 'feel'])
      for (const type of ['employee', 'location']) expect(JSON.stringify(profileVisual(key, { type, rec: emp, visits: vs.slice(0, n) }, ctx) || {})).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('the four consistency labels run from green to red in the order Olivier chose', () => {
    expect(['Valeur Sûre', 'High-stakes Gamble', 'No Bargain, No Rip-off', 'High-Volatility'].map(x => LABEL_TONE[x])).toEqual(['good', 'ok', 'meh', 'bad']);
    const g = profileVisual('consistency', { type: 'employee', rec: emp, visits: vs }, ctx).secs.find(x => x.kind === 'grid');
    expect(g.cells.flat().filter(c => c.on)).toHaveLength(1);
  });
  it('a visit card marks this visit among his', () => {
    const c = visitVisual('value', vs[3], vs[3], { settings: s, enriched: vs, empMap });
    expect(c.secs.map(x => x.kind)).toEqual(['paid', 'fall', 'visitBars']);
    expect(c.secs[2].pts.filter(p => p.on)).toHaveLength(1);
  });
  it('the profile figure is the average', () => { expect(profileStats(vs, '2026-03-10').valueMean).toBeCloseTo(vs.reduce((a, x) => a + x.value, 0) / 4); });
});
