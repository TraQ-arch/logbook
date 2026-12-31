// The fair tip and Value worked out from the tags, on invented tags and amounts (safe to publish).
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from '../src/engine/settings.js';
import { computeAll } from '../src/engine/compute.js';
import { liveFigures, shownCopy } from '../src/engine/live.js';
import { fairParts, feeRefAt, ordinaryService, valueByTags } from '../src/engine/tagfair.js';
import { feeWatch, newFeeRef } from '../src/engine/rules.js';
import { fullVisitCard, generalGlossary, recCard } from '../src/engine/glossary.js';
import { recommendations } from '../src/engine/labels.js';
import { topPace, otherHabit } from '../src/engine/insights.js';
import { sections } from '../src/ui/console.js';
import { openDb, currentSettings, saveSettings, setMeta, getMeta } from '../src/data/db.js';
import { validateFormula, useFormula, pendingFormula, laterFormula, FORMULA_FILE } from '../src/data/formula.js';
import { runAutomaticRules } from '../src/data/auto.js';
import { _setFetch } from '../src/data/sync.js';

const rules = [
  { system: 'Ome', level: 1, codes: ['z'] }, { system: 'Ome', level: 3, codes: ['a', 'm'] }, { system: 'Ome', level: 5, codes: ['g', 'h'] }, { system: 'Ome', level: 7, codes: ['t', 'u'] },
  { system: 'Ohim', level: 3, codes: ['a', 'm'] }, { system: 'Ohim', level: 5, codes: ['j', 'k'] }, { system: 'Ohim', level: 7, codes: ['t', 'u'] },
];
const T = (k, floor, o = {}) => ({ k: k * 1000, floor, ...o }), G = { good: true };
const fairTags = {
  start: 40000, openEach: 20000, openMax: 3, plus: 0.1, topMore: 4000, lowRating: { under: 5, floor: 'mid' },
  tags: { 'Ome:z': T(0, 'low'), 'Ome:a': T(10, 'mid'), 'Ohim:a': T(6, 'mid'), 'both:m': T(8, 'mid'), 'Ome:g': T(12, 'high', G), 'Ome:h': T(12, 'high', G), 'Ohim:j': T(15, 'high', G), 'Ohim:k': T(15, 'high', G),
    'Ome:t': T(50, 'top', { top: 1 }), 'Ohim:t': T(70, 'top', { top: 1 }), 'Ome:u': T(90, 'top', { top: 2 }), 'Ohim:u': T(100, 'top', { top: 2 }) },
  floors: { low: { base: 20000, other: 50000 }, mid: { base: 60000, other: 90000 }, high: { base: 80000, other: 110000 }, top: { base: 150000, other: 180000 } },
};
const data = { kinds: [{ name: 'K1', group: 'K1', floor: {} }, { name: 'K2', group: 'K2', floor: {} }, { name: 'K3', group: 'K2', floor: {} }], baseGroup: 'K1', bc: { K1: 500000, K2: 700000 }, allowance: { K2: 50000 }, eMedian: 7, feeRef: 200000, sharedCodes: ['m'] };
const S = mergeSettings(DEFAULT_SETTINGS, { ...data, formula: 'tags', fairTags }), old = mergeSettings(DEFAULT_SETTINGS, data);
const V = (o = {}) => ({ id: 'v', state: 'logged', date: '2026-05-01', kind: 'K1', duration: 90, employeeId: 'e1', locationId: 'l1', omeCodes: ['a'], ohimCodes: ['a'], omePlus: false, ohimPlus: false, fee: 200000, tip: 100000, rating: 7, ...o });
const emps = new Map([['e1', { id: 'e1', displayName: 'P', prefix: '', beau: 3.5, size: 3.5, tech: 3.5 }]]), ctx = { employees: emps, rules, settings: S };

describe('fair tip by tags', () => {
  it('start, each tag, a tag of both sides once', () => {
    const p = fairParts(V({ omeCodes: ['a', 'm'], ohimCodes: ['a', 'm'] }), S);
    expect([p.start, p.each, p.good, p.raw, p.fair]).toEqual([40000, 24000, 0, 64000, 64000]);
  });
  it('the first good tags open the session, up to the maximum', () => {
    const p = fairParts(V({ omeCodes: ['g', 'h'], ohimCodes: ['j', 'k'] }), S);
    expect([p.nGood, p.good, p.raw]).toEqual([3, 60000, 154000]);
  });
  it('of the top tags only the strongest in full; each +0.5 is a share of the whole', () => {
    const p = fairParts(V({ omeCodes: ['t', 'u'], ohimCodes: ['t'], omePlus: true, ohimPlus: true }), S);
    expect(p.top).toBe(98000); expect(p.raw).toBeCloseTo(138000 * 1.2);
  });
  it('floor by the strongest tag and the kind; lower with a low rating; scaled to the duration', () => {
    expect(fairParts(V({ omeCodes: ['z'], ohimCodes: [] }), S).floor).toBe(20000);
    expect(fairParts(V({ omeCodes: ['t'], kind: 'K3' }), S).fair).toBe(180000);
    expect(fairParts(V({ omeCodes: ['t'], rating: 4 }), S).floor).toBe(60000);
    const [x] = computeAll([V({ omeCodes: ['g'], ohimCodes: ['j'], duration: 60 })], ctx); expect(x.live).toBeCloseTo(107000 * 60 / 90);
  });
});

describe('Value by tags', () => {
  const base = { service: ordinaryService(S), E: S.eMedian, duration: 90, fee: 200000, date: '2026-05-01', fair: 300000, floor: 100000 };
  it('ordinary service, usual looks, fair tip, usual fee: exactly fair', () => { expect(valueByTags({ ...base, tip: 300000 }, S).H).toBeCloseTo(6); });
  it('a tip under fair adds little by little: 50k, 100k, 150k and never more', () => {
    expect([250000, 200000, 150000, 110000].map(tip => +(valueByTags({ ...base, tip }, S).H - 6).toFixed(6))).toEqual([0.5, 1, 1.5, 1.5]);
  });
  it('nothing more for the part under the floor; above fair, a point per 100k', () => {
    expect(valueByTags({ ...base, floor: 250000, tip: 100000 }, S).H).toBeCloseTo(6.5); expect(valueByTags({ ...base, tip: 420000 }, S).H).toBeCloseTo(4.8);
  });
  it('the fee against the reference in force on the visit’s own date', () => {
    const s2 = { ...S, feeRefs: [{ from: '2026-06-01', amount: 260000, tips: 1 }] };
    expect(valueByTags({ ...base, fee: 260000, tip: 300000 }, s2).H).toBeCloseTo(5.5); expect(valueByTags({ ...base, fee: 260000, tip: 300000, date: '2026-06-01' }, s2).H).toBeCloseTo(6);
  });
  it('the bonus of the top tags is part of the service', () => {
    const [a, b] = computeAll([V({ id: 'a' }), V({ id: 'b', date: '2026-05-02', omeCodes: ['a', 't'] })], ctx);
    expect(b.service - a.service).toBeCloseTo(0.45 * 0.5); expect(b.ome).toBe(a.ome);
  });
  it('the earlier formula is untouched when the settings do not ask for tags', () => {
    const [x] = computeAll([V()], { ...ctx, settings: old }); expect(x.B).not.toBeNull(); expect(x.made).toBeUndefined();
    expect(computeAll([V()], { ...ctx, settings: mergeSettings(S, { formula: 'line' }) })[0].value).toBe(x.value);
  });
});

describe('recommended tips', () => {
  const vs = [V({ id: '1', date: '2026-05-01', tip: 120000 }), V({ id: '2', date: '2026-05-08', tip: 140000 }), V({ id: '3', date: '2026-05-15', omeCodes: ['a', 'g'], ohimCodes: ['a', 'j'], tip: 150000 })], en = computeAll(vs, ctx);
  it('PAST: his usual tip, moved by today’s fair tip against his usual fair tip', () => {
    expect(en[2].pastUsual).toBe(130000); expect(en[2].pastMove).toBeCloseTo(en[2].live - 60000); expect(en[2].past).toBeCloseTo(130000 + en[2].live - 60000);
  });
  it('the profile’s tip is his usual fair tip; what was shown at save says by which formula', () => {
    const f = liveFigures(V({ id: 'n', date: '2026-05-20', omeCodes: [], ohimCodes: [], tip: null, state: 'draft' }), { ...ctx, enriched: en });
    expect(f.liveTip).toBe(60000); expect(shownCopy(f).formula).toBe('tags'); expect(shownCopy(liveFigures(V(), { ...ctx, settings: old, enriched: [] })).formula).toBeUndefined();
  });
});

describe('cards by tags', () => {
  const vs = [V({ id: '1' }), V({ id: '2', date: '2026-05-08', omeCodes: ['a', 'g', 't'], ohimCodes: ['a', 'j', 'u'], omePlus: true, tip: 260000, fee: 250000 })], en = computeAll(vs, ctx), card = (k, v = vs[1]) => fullVisitCard(k, v, liveFigures(v, { ...ctx, enriched: en }), { settings: S, enriched: en, empMap: emps });
  it('the parts of Value and of the fair tip add up to the figures shown', () => {
    const f = card('value').vis.secs.find(x => x.kind === 'fall'); expect(f.from + f.rows.reduce((a, r) => a + r.x, 0)).toBeCloseTo(f.to);
    const q = card('live').vis.secs[0]; expect(q.rows.reduce((a, r) => a + r.x, 0)).toBe(q.total);
  });
  it('no hole in any card', () => { for (const v of vs) for (const k of ['value', 'live', 'past', 'tag', 'rec']) expect(JSON.stringify(card(k, v)) || '').not.toMatch(/NaN|undefined|\{[a-z]+\}/); });
  it('the fair tip says what changed since last time', () => { expect(card('live').vis.lately).toMatch(/^Fair was 60k last time\. This time with u, t, /); });
  it('a lean tip is green and good to repeat', () => { const v = V({ id: '9', date: '2026-05-09', omeCodes: ['g', 'h'], ohimCodes: ['j', 'k'], tip: 100000 }), c = card('tag', v); expect([c.vis.title, c.vis.tone, c.vis.figure]).toEqual(['Lean', 'lean', '−54k']); expect(c.todo).toContain('repeat'); });
  it('glossary and console follow the formula', () => {
    expect(generalGlossary(S).map(x => x.title)).toContain('Fee reference'); expect(generalGlossary(old).map(x => x.title)).toContain('K2 allowance');
    const ids = s => sections(s).flatMap(x => x.rows.map(r => r.id)); expect(ids(S)).toContain('tamounts'); expect(ids(S)).not.toContain('bc'); expect(ids(old)).toContain('bc');
  });
});

describe('lists and rhythm', () => {
  const mk = (id, date, o) => V({ id, date, rating: 8, ...o }), good = { omeCodes: ['g', 'h'], ohimCodes: ['j'] };
  const vs = [mk('1', '2026-05-01', { ...good, employeeId: 'rich', tip: 300000 }), mk('2', '2026-05-05', { ...good, employeeId: 'rich', tip: 60000 }), mk('3', '2026-05-09', { ...good, employeeId: 'rich', tip: 60000 }),
    mk('4', '2026-05-02', { omeCodes: ['g', 'h', 'u'], ohimCodes: ['j'], employeeId: 'heavy' }), mk('5', '2026-05-20', { ...good, employeeId: 'heavy' })];
  const en = computeAll(vs, ctx), raw = new Map(vs.map(v => [v.id, v]));
  const R = recommendations({ employees: [{ id: 'rich' }, { id: 'heavy' }], enriched: en, rawById: raw, rules, settings: mergeSettings(S, { labels: { recs: { bestValue: { value: 3 } } } }), reessayer: () => null, asOf: '2026-05-22' });
  it('Sweet Spot: enough good tags, none of the heaviest', () => { expect(R.sweetSpot.map(x => x.id)).toEqual(['rich']); expect(recCard('sweetSpot', R.sweetSpot[0], { settings: S }).what).toContain('good tags'); });
  it('Best Value lately: only those above their own average', () => { expect(R.bestLately.map(x => x.id)).toEqual(['rich']); expect(R.bestLately[0].lately).toBeGreaterThan(R.bestLately[0].value); });
  it('days since the last top tag, and the wait after the heaviest', () => {
    const p = topPace(en, raw, S, '2026-05-22'); expect(p.since.find(x => x.code === 'u')).toMatchObject({ ome: 20, ohim: null }); expect(p.back).toMatchObject({ heavy: 18, nHeavy: 1, other: 4 }); expect(p.bars.reduce((n, b) => n + b.heavy, 0)).toBe(1);
  });
  it('the habit with the other kinds, last three months against before', () => {
    const o = d => mk('o' + d, d, { kind: 'K2' }), e2 = computeAll([o('2026-01-05'), o('2026-05-05')], ctx), h = otherHabit(e2, S, '2026-05-22');
    expect(h.months.map(m => m.m)).toEqual(['2026-01', '2026-05']); expect(h.now).toBe(10000);
  });
});

describe('fees over time', () => {
  const at = (l, d, fee, kind = 'K1') => V({ id: l + d, locationId: l, date: d, fee, kind });
  const before = ['a', 'b', 'c', 'd'].flatMap(l => [at(l, '2026-01-10', 200000), at(l, '2026-02-10', 200000)]);
  const run = vs => feeWatch(computeAll(vs, ctx), S, '2026-05-22');
  it('asks only when at least half of the places have moved', () => {
    expect(run([...before, ...['a', 'b', 'c', 'd'].map(l => at(l, '2026-04-10', 200000))])).toBeNull();
    expect(run([...before, at('a', '2026-04-10', 240000), ...['b', 'c', 'd'].map(l => at(l, '2026-04-11', 200000))])).toBeNull();
    expect(run([...before, at('a', '2026-04-10', 240000), at('b', '2026-05-02', 240000), ...['c', 'd'].map(l => at(l, '2026-04-11', 200000))])).toMatchObject({ amount: 240000, was: 200000, from: '2026-04-01', moved: 2, places: 4 });
  });
  it('the other kinds never move the reference', () => { expect(run([...before, ...['a', 'b', 'c', 'd'].map(l => at(l, '2026-04-10', 300000, 'K2'))])).toBeNull(); });
  it('a new reference starts on its date; the tip amounts follow only when asked', () => {
    const s1 = { ...S, ...newFeeRef(S, { amount: 240000, from: '2026-05-01' }) }, s2 = { ...S, ...newFeeRef(S, { amount: 240000, from: '2026-05-01', raiseTips: true }) };
    expect(feeRefAt(s1, '2026-04-30').amount).toBe(200000); expect(feeRefAt(s1, '2026-05-01')).toMatchObject({ amount: 240000, tips: 1 });
    expect(fairParts(V({ date: '2026-04-30' }), s2).start).toBe(40000); expect(fairParts(V(), s2).start).toBe(48000);
  });
});

describe('the formula file', () => {
  const pack = { format: 'traq-formula', id: 'x1', name: 'By tags', patch: { formula: 'tags', fairTags, pin: 'no', budgetCap: 1 } };
  it('is checked, changes only the formula, and becomes a new settings version', async () => {
    expect(validateFormula({ format: 'x' })).toBeTruthy(); expect(validateFormula({ ...pack, patch: { formula: 'tags', fairTags: { ...fairTags, floors: {} } } })).toBeTruthy(); expect(validateFormula(pack)).toBeNull();
    const d = openDb('formula1'); await saveSettings(data, 'seed', d); await useFormula(pack, d);
    const s = await currentSettings(d); expect([s.version, s.formula, s.budgetCap, s.pin]).toEqual([2, 'tags', null, undefined]);
    expect((await d.settings.get(1)).values.formula).toBe('line');
  });
  it('is found in Dropbox, kept until used, not offered again the same day after "not now", never twice', async () => {
    const d = openDb('formula2'); await saveSettings(data, 'seed', d); expect(await pendingFormula(d)).toBeNull();
    await setMeta('dropbox', { refresh: 'R', access: 'A', expiresAt: Date.now() + 1e7 }, d);
    const asked = []; _setFetch(async (u, o) => { asked.push(JSON.parse(o.headers['Dropbox-API-Arg']).path); return { ok: true, status: 200, text: async () => JSON.stringify(pack) }; });
    expect((await pendingFormula(d)).id).toBe('x1'); expect(asked).toEqual([FORMULA_FILE]);
    await laterFormula(d); expect(await pendingFormula(d)).toBeNull(); expect((await pendingFormula(d, { force: true })).id).toBe('x1');
    await useFormula(pack, d); expect(await pendingFormula(d, { force: true })).toBeNull();
  });
  it('the monthly allowance rule rests under the new formula', async () => {
    const d = openDb('formula3'); await saveSettings({ ...data, formula: 'tags', fairTags }, 'x', d); await setMeta('importedAt', '2026-01-01', d);
    await d.visits.bulkPut(Array.from({ length: 12 }, (_, i) => V({ id: 'k' + i, kind: 'K2', date: new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), tip: 10000 })));
    await runAutomaticRules(d, { force: true }); expect((await currentSettings(d)).allowance.K2).toBe(50000); expect(await getMeta('lastAllowanceCheck', d)).toBeUndefined();
  });
});
