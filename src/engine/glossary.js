// Glossary cards (stage 5, Part C, artboard 30): one card per computed figure, made from the case's own data.
// A card: what it is (one line) · how it is made for this case (formula, parts, inputs with their effect)
// · where it sits among the owner's figures (lowest 10% · middle 80% with the median · top 10%) · what to do.
// Pure functions; every text is in TEXT, every constant comes from the settings. No figure is stored.
import { visitVisual, profileVisual } from './cards.js';
import { median, quantile, mean } from './stats.js';
import { byTags, feeRefAt, ordinaryService } from './tagfair.js';
import { per90, eOrMedian, respectFloor, allowanceFor } from './formulas.js';
import { groupOf } from './settings.js';
import { profileStats, generosity, consistency, retention, diversity } from './labels.js';

const has = x => x !== null && x !== undefined && x !== '' && !Number.isNaN(x);
const k = x => (has(x) ? String(Math.round(x / 1000)) : '–');
const kS = x => { if (!has(x)) return '–'; const n = Math.round(x / 1000); return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n) + 'k'; };
const d1 = x => (has(x) ? (Math.round(x * 10) / 10).toFixed(1) : '–');
const s1 = x => { if (!has(x)) return '–'; const r = Math.round(x * 10) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '±') + Math.abs(r).toFixed(1); };
const M1 = x => (has(x) ? (Math.round(x / 100000) / 10).toFixed(1) + 'M' : '–');
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, n) => (o[n] ?? '–'));

// ---------- the words (Olivier's yes asked 13 Dec; {…} filled from the data) ----------
export const TEXT = {
  // Value in three bands (Olivier, 19 Dec): good (7+), around fair (5.5 to 7), below fair; tip gaps under 20k ignored
  value: { title: 'Value', what: 'What you got for what you paid. 6 is exactly fair. Your rating is not part of it.',
    good: { quality: 'Good value: service well above the price.', tip: 'Good value: tip {d}k under fair.', fee: 'Good value: a low fee for {kind}.', none: 'Good value.' },
    fair: { none: 'Fair.', tipHigh: 'Fair; the tip ran {d}k above fair.', tipLow: 'Fair; the tip ran {d}k under fair.', fee: 'Fair; fee {fee}k{per} against the {ref}k reference.', quality: 'Fair; the service was thin for the price.' },
    below: { tip: 'Below fair: tip {d}k above fair. Next time with {who}, start from LIVE ({live}k).', fee: 'Below fair: fee {fee}k{per} against the {ref}k reference.', quality: 'Below fair: service thin for the price.', none: 'Below fair.' } },
  // Value and the fair tip from the tags (Olivier, 31 Dec)
  byTags: {
    value: 'What you got for what you paid. 6 is exactly fair. The service and the looks lift it, a tip or a fee above fair lowers it, a tip under fair lifts it a little. Your rating is not part of it.',
    session: [[9, 'An outstanding session'], [7, 'A very good session'], [5.5, 'A good session'], [3.3, 'An ordinary session'], [-1, 'A thin session']],
    price: { good: '{s} at a good price.', fair: '{s} at a fair price.', high: '{s}, a little expensive.', took: '{s}. The {what} took back {x} points.', next: ' Next time, start from LIVE ({live}k).' },
    live: 'What this session deserves as a tip: {start}k to start, an amount for each tag, {open}k for each of the first {n} good tags, and {plus}% more for each +0.5. Scaled to the duration, never below the respect floor.',
    past: 'What you usually tip {who}, moved by the difference between today’s fair tip and his usual fair tip.',
    todo: 'Today’s fair tip is {dk}k {more} than his usual one, so PAST moves by as much.', same: 'Today’s fair tip is his usual one: your habit with him.' },
  live: { title: 'Fair tip · LIVE', what: 'The tip this service earns at your own rate: {t0}k plus {slope}k per service point, scaled to the duration, never below the respect floor.',
    above: 'You paid {d}k above it.', below: 'You paid {d}k below it.', even: 'You paid it.', nv: 'Tap LIVE to use it.' },
  past: { title: 'PAST', what: 'What you usually tip {who}, moved by today’s service against his usual.',
    todo: 'Service {arrow} {ds} against his usual: {dk}k {more} than your habit.', same: 'Service as usual: your habit with him.' },
  tier: { title: 'TIER', what: 'What you paid on your fairer visits for similar service and looks in {group}: the lower quarter of {n} visits.',
    todo: 'Between your habit (PAST) and fair (LIVE).' },
  tag: { title: 'Tip tag', what: 'The tip against LIVE. Lean under {lean}, fair to {fair}, generous to {gen}, overpaid above.',
    OVERPAID: '{d}k above LIVE ({live}k).', GENEROUS: '{d}k above LIVE ({live}k): more than fair, not yet overpaid.', FAIR: 'A fair tip for this session.',
    LEAN: 'A good tip to repeat: under fair, above the floor.', leanWell: 'A good tip to repeat: under fair, well above the floor.', 'BELOW FLOOR': 'Under the respect floor ({floor}k).' },
  rec: { title: 'Suggested rating', what: 'The rating this service usually gets from you, from Ome and Ohim, mixed {a} / {b} with his mean rating.',
    whatNoMix: 'The rating this service usually gets from you, from Ome and Ohim.', nv: 'Tap REC to accept it.' },
  feel: { title: 'Feel gap', what: 'Your ratings minus the suggested ones, on average over his visits.',
    above: 'Something beyond the service counts with him.', below: 'The service rates better than you feel it.' },
  generosity: { title: 'Generosity', what: 'Your median tip with {whom} against fair, over {n} visits: {r}×.',
    'Bargain Hunter': 'Good value for sessions you rate highly. Nothing to change.', 'Strictly Business': 'Under fair: fine while the sessions stay plain.',
    'Market Standard': 'In line with fair. Nothing to change.', 'Conscious Generosity': 'About {x}k over fair per visit, for sessions you rate highly.',
    'Soft Touch': 'About {x}k over fair per visit; start from LIVE next time.', 'Luxury Tax': 'About {x}k over fair per visit; start from LIVE next time.',
    'Habit Tax': 'About {x}k over fair per visit; start from LIVE next time.' },
  consistency: { title: 'Consistency', what: 'Your ratings usually land within {sd} points of your average for {whom} ({mean}), over {n} rated visits. Steady up to ± {lim}.',
    whatNone: 'Too few rated visits to say ({n} of {min}).',
    'Valeur Sûre': 'Steady and rated highly: a safe choice.', 'No Bargain, No Rip-off': 'Steady, without standing out.',
    'High-stakes Gamble': 'Rated highly on average, but uneven: expect some weaker visits.', 'High-Volatility': 'Uneven and not rated highly.', Uncharted: 'A few more rated visits will tell.' },
  retention: { title: 'Retention', what: 'When you last came and how often: {since} days ago, usual gap {gap} days.',
    whatOne: 'When you last came: {since} days ago, one visit day.',
    rules: { 'Fresh Discovery': 'One visit day, {fresh} days ago or less.', 'Passing Through': 'One visit day, long ago.', 'Forgotten Gem': 'Rated highly, and gone a long while.',
      Drifted: 'Gone more than {ratio} times the usual gap.', 'Guilty Pleasure': 'Regular, rated highly, Value under {gv}.', 'Feels Like Home': 'Regular, usual gap {home} days or less.',
      'Steady Orbit': 'Regular, at his own pace.', Retired: 'Marked retired.', Shelved: 'Marked archived.' },
    todo: { 'Fresh Discovery': 'First visit {since} days ago; a second one will tell.', 'Passing Through': 'One visit, {since} days ago.',
      'Forgotten Gem': 'Rated highly, last visit {since} days ago: worth a return.', Drifted: 'Last visit {since} days ago; usual gap {gap} days.',
      'Guilty Pleasure': 'Often and rated highly, but Value stays under {gv}: check the fee.', 'Feels Like Home': 'Regular: about every {gap} days.',
      'Steady Orbit': 'Regular: about every {gap} days.', Retired: '', Shelved: '' } },
  diversity: { title: 'Diversity', what: 'People you have seen here: {u} over {n} visits.',
    rules: { 'First-Timer Spot': 'One visit.', 'Solo Sanctuary': 'Always the same person.', 'Star-Dependent Hub': 'One person has {star}% or more.',
      'Rotating Boutique': 'Many people for the visits.', 'Safe Haven': 'A few people, none dominant.' },
    todo: { 'First-Timer Spot': 'One visit so far.', 'Solo Sanctuary': 'You come here for one person.',
      'Star-Dependent Hub': 'Mostly one person ({share}%): the place depends on them.', 'Rotating Boutique': 'Little continuity: a new face most times.',
      'Safe Haven': 'Several people you know: a place to rely on.' } },
  staff: { title: 'Staff to watch', anchor: 'Most visits here ({n}).', mvp: 'Best Value here ({v}).', wvp: 'Rated highly, Value under {wv}.',
    warning: 'Rating under {wr} or Value under {wl}.', top: 'Best ratings here.' },
  recs: { title: 'Why listed', bestValue: 'Value {v} on average over {n} visits, rating {r}.', bestLately: 'Value {l} over his last two visits, against {v} on average.', overdue: '{since} days since, usual gap {gap}.', overdueRe: 'Réessayer on.',
    sweetSpot: '{c} high codes per visit, rating {r}.', sweetTags: '{c} good tags per visit lately, rating {r}, without the heaviest ones.', unvisited: 'No visit yet.', unvisitedOnce: 'Seen once, {since} days ago, rated {r}.' },
  allowance: { title: '{group} allowance', what: 'The extra tip allowed for {group} over {base} in the fair tip. Recomputed monthly from your last {days} days; it can only go down.',
    todo: '{now}k now; it reaches 0 when your {group} tips match {base} for the same service.' },
  pace: { title: 'Budget pace', what: 'Spent this pay cycle against the cap and against the days gone.',
    under: 'At this pace: {pace} by {end}, {d} under the cap.', over: 'At this pace: {pace} by {end}, {d} over the cap.', nocap: 'At this pace: {pace} by {end}.' },
  link: 'formula and constants · Settings › Glossary ›',
};

// Where one figure sits among many: lowest 10% · middle 80% (median tick) · top 10%; ring = this case; tick = fair.
export function rangeOf(xs, at, { fair = null, fmt = d1, lo = null, hi = null } = {}) {
  const a = xs.filter(has).sort((x, y) => x - y);
  if (a.length < 5 || !has(at)) return null;
  const min = lo ?? Math.min(a[0], at), max = hi ?? Math.max(a[a.length - 1], at);
  return { min, max, p10: quantile(a, 0.1), med: median(a), p90: quantile(a, 0.9), at, fair, n: a.length, fmt };
}

const nm = e => (e ? [e.prefix, e.displayName].filter(Boolean).join(' ') : 'him');

// ---------- visit figures ----------
// f: liveFigures(v) or an enriched visit; v: the stored visit; ctx: { settings, enriched, empMap, live? }
export function visitCard(key, v, f, { settings: s, enriched, empMap }) {
  const who = nm(empMap?.get(v.employeeId));
  const dur = v.duration || 90, g = groupOf(s, v.kind);
  const all = enriched.filter(x => x.id !== v.id);
  if (byTags(s) && ['value', 'live', 'past'].includes(key)) return tagCard(key, v, f, s, { all, who, dur, g });
  if (key === 'value') {
    const Ef = eOrMedian(f.E, s), Q = (1 - s.qualityE) * f.S + s.qualityE * Ef;
    const usual = s.bc[g], paid = (v.fee || 0) + (v.tip || 0), p90 = per90(paid, dur);
    const tipT = has(f.live) && has(v.tip) ? per90(f.live - v.tip, dur) / s.k : null;
    const feeT = has(v.fee) ? -s.feeWeight * (per90(v.fee, dur) - s.feeRef) / s.k : null;
    const eT = s.eCredit * (Ef - s.eMedian);
    const emp = empMap?.get(v.employeeId);
    const looks = emp ? [emp.beau, emp.size, emp.tech].map(x => (has(x) ? d1(x) : '–')).join(' · ') : 'median';
    // Each part's pull on Value (half of B and of F each), the tip ignored under 20k
    const tipGap = has(v.tip) && has(f.live) ? v.tip - f.live : null;
    const tipMatters = tipGap != null && Math.abs(tipGap) >= 20000;
    const parts = [['quality', ((f.B ?? s.fairPoint) - s.fairPoint) / 2], ['tip', tipMatters ? (tipT ?? 0) / 2 : 0], ['fee', (feeT ?? 0) / 2]];
    const best = [...parts].sort((x, y) => y[1] - x[1])[0], worst = [...parts].sort((x, y) => x[1] - y[1])[0];
    const o = { d: tipGap != null ? k(Math.abs(tipGap)) : '–', who, live: k(f.live), fee: k(has(v.fee) ? per90(v.fee, dur) : null), ref: k(s.feeRef), per: dur !== 90 ? ' per 90' : '', kind: v.kind || g };
    const V = TEXT.value;
    let todo = '';
    if (has(f.value)) {
      if (f.value >= 7) todo = fill(best[1] > 0.15 ? V.good[best[0]] : V.good.none, o);
      else if (f.value >= 5.5) todo = worst[1] <= -0.25 ? fill(worst[0] === 'tip' ? V.fair.tipHigh : V.fair[worst[0]], o)
        : tipMatters && tipGap < 0 && (tipT ?? 0) > 0.5 ? fill(V.fair.tipLow, o) : V.fair.none;
      else todo = fill(worst[1] < 0 ? V.below[worst[0]] : V.below.none, o);
    }
    return {
      key, title: TEXT.value.title, figure: d1(f.value), what: TEXT.value.what,
      formula: { text: 'Value = ½ ( B + F )', calc: `½ (${d1(f.B)} + ${d1(f.F)})`, result: d1(f.value) },
      cols: [
        [{ name: 'B', sub: 'quality for the price', f: 'Q × √(usual ÷ paid)', calc: `${d1(Q)} × √(${k(usual)} ÷ ${k(p90)})`, val: d1(f.B) },
         { name: 'F', sub: 'tip ledger', f: `${s.fairPoint} − tip − fee ± looks`, calc: `${s.fairPoint} ${s1(tipT)} ${s1(feeT)} ${s1(eT)}`, val: d1(f.F) }],
        [{ name: 'Q', sub: 'quality', f: `${1 - s.qualityE} S + ${s.qualityE} E`, calc: '', val: d1(Q) },
         { name: 'S', sub: 'service', f: `Ohim ${d1(f.ohim)} · Ome ${d1(f.ome)}`, calc: '', val: d1(f.S) },
         { name: 'E', sub: 'looks', f: looks, calc: '', val: d1(Ef) }],
      ],
      inputs: [
        { label: `price paid · usual price, ${g}`, vals: `${k(p90)}k · ${k(usual)}k`, effect: dur !== 90 ? 'per 90' : '' },
        { label: 'tip · fair tip (LIVE)', vals: `${k(v.tip)}k · ${k(f.live)}k`, effect: `→ tip ${s1(tipT)}` },
        { label: `fee, against ${k(s.feeRef)}k`, vals: `${k(v.fee)}k`, effect: `→ fee ${s1(feeT)}` },
      ],
      range: rangeOf(all.map(x => x.value), f.value, { fair: s.fairPoint, lo: 0, hi: 10 }),
      todo,
    };
  }
  if (key === 'live') {
    const floor = has(f.floor) ? f.floor : respectFloor(v.kind, f.lmax, dur, v.rating, s);
    const al = allowanceFor(v.kind, s), raw = (s.t0 + s.slope * f.S + al) * dur / 90;
    const d = has(v.tip) && has(f.live) ? v.tip - f.live : null;
    return {
      key, title: TEXT.live.title, figure: k(f.live) + 'k', what: fill(TEXT.live.what, { t0: k(s.t0), slope: k(s.slope) }),
      formula: { text: 'fair tip = max ( floor, (T0 + slope × S + allowance) × min ÷ 90 )', calc: `max (${k(floor)}, (${k(s.t0)} + ${k(s.slope)} × ${d1(f.S)} + ${k(al)}) × ${dur} ÷ 90)`, result: k(f.live) + 'k' },
      cols: [[{ name: 'S', sub: 'service', f: `Ohim ${d1(f.ohim)} · Ome ${d1(f.ome)}`, calc: '', val: d1(f.S) },
        { name: 'floor', sub: `respect floor, ${v.kind || g}`, f: `level ${f.lmax ?? '–'}`, calc: '', val: k(floor) + 'k' },
        { name: 'allowance', sub: g, f: '', calc: '', val: k(al) + 'k' }]],
      inputs: [{ label: 'by the rate', vals: `${k(raw)}k`, effect: raw >= floor ? '→ used' : '→ floor used' }],
      range: rangeOf(all.filter(x => x.duration && has(x.live) && groupOf(s, x.kind) === g).map(x => per90(x.live, x.duration)), per90(f.live, dur), { fmt: x => k(x) + 'k' }),
      todo: v.state === 'logged' ? (d == null ? '' : Math.abs(d) < 1000 ? TEXT.live.even : fill(d > 0 ? TEXT.live.above : TEXT.live.below, { d: k(Math.abs(d)) })) : TEXT.live.nv,
    };
  }
  if (key === 'past') {
    const ds = f.pastDeltaS;
    const dk = has(ds) ? s.slope * ds * dur / 90 : null;
    return {
      key, title: TEXT.past.title, figure: k(f.past) + 'k', what: fill(TEXT.past.what, { who }),
      formula: { text: 'PAST = his usual tip + slope × (S today − his usual S)', calc: `… ${kS(dk)}`, result: k(f.past) + 'k' },
      cols: [[{ name: 'usual', sub: `median of his last ${s.pastWindow}`, f: '', calc: '', val: has(dk) ? k(f.past - dk) + 'k' : '–' },
        { name: 'ΔS', sub: 'today against his usual', f: '', calc: '', val: s1(ds) }]],
      inputs: [], range: null,
      todo: !has(ds) ? '' : Math.abs(ds) < 0.05 ? TEXT.past.same : fill(TEXT.past.todo, { arrow: ds > 0 ? '▲' : '▼', ds: d1(Math.abs(ds)), dk: k(Math.abs(dk)), more: ds > 0 ? 'more' : 'less' }),
    };
  }
  if (key === 'tier') {
    const E0 = eOrMedian(f.E, s);
    const c = all.filter(x => has(x.S) && has(x.tip) && x.duration && groupOf(s, x.kind) === g && Math.abs(x.S - f.S) <= s.tier.sWindow && Math.abs(eOrMedian(x.E, s) - E0) <= s.tier.eWindow);
    return {
      key, title: TEXT.tier.title, figure: k(f.tier) + 'k', what: fill(TEXT.tier.what, { group: g, n: c.length }),
      formula: { text: `TIER = lower quarter of tips, S ± ${s.tier.sWindow}, E ± ${s.tier.eWindow}`, calc: `${c.length} visits`, result: k(f.tier) + 'k' },
      cols: [[{ name: 'S', sub: 'service', f: '', calc: '', val: d1(f.S) }, { name: 'E', sub: 'looks', f: '', calc: '', val: d1(E0) }]],
      inputs: [], range: rangeOf(c.map(x => per90(x.tip, x.duration)), per90(f.tier, dur), { fmt: x => k(x) + 'k' }),
      todo: TEXT.tier.todo,
    };
  }
  if (key === 'tag') {
    const r = has(v.tip) && f.live ? v.tip / f.live : null;
    const t = f.tag === 'LEAN' && v.tip - f.floor >= 50000 * dur / 90 ? TEXT.tag.leanWell : TEXT.tag[f.tag];
    return {
      key, title: TEXT.tag.title, figure: f.tag || '–', what: fill(TEXT.tag.what, { lean: s.tags.lean.toFixed(2), fair: s.tags.fair.toFixed(2), gen: s.tags.generous.toFixed(2) }),
      formula: { text: 'tip ÷ LIVE', calc: `${k(v.tip)} ÷ ${k(f.live)}`, result: has(r) ? r.toFixed(2) : '–' },
      cols: [], inputs: [],
      range: rangeOf(all.filter(x => has(x.tip) && x.live > 0).map(x => x.tip / x.live), r, { fair: 1, fmt: x => x.toFixed(2) }),
      todo: t ? fill(t, { d: k(Math.abs(v.tip - f.live)), live: k(f.live), floor: k(f.floor) }) : '',
    };
  }
  if (key === 'rec') {
    const r = s.rating, rs = r.a + r.ome * f.ome + r.ohim * f.ohim;
    const mixed = (f.historyCount ?? 0) >= r.minHistory;
    return {
      key, title: TEXT.rec.title, figure: d1(f.rec),
      what: mixed ? fill(TEXT.rec.what, { a: Math.round(r.blend * 100), b: Math.round((1 - r.blend) * 100) }) : TEXT.rec.whatNoMix,
      formula: { text: `service rating = ${r.a.toFixed(2)} + ${r.ome.toFixed(2)} Ome + ${r.ohim.toFixed(2)} Ohim`, calc: `${r.a.toFixed(2)} + ${r.ome.toFixed(2)} × ${d1(f.ome)} + ${r.ohim.toFixed(2)} × ${d1(f.ohim)}`, result: d1(rs) },
      cols: mixed ? [[{ name: 'service', sub: `${Math.round(r.blend * 100)}%`, f: '', calc: '', val: d1(rs) }, { name: 'his mean', sub: `${Math.round((1 - r.blend) * 100)}%`, f: '', calc: '', val: has(f.rec) ? d1((f.rec - r.blend * rs) / (1 - r.blend)) : '–' }]] : [],
      inputs: [], range: rangeOf(all.map(x => x.rec), f.rec, { lo: 0, hi: 10 }),
      todo: v.state === 'logged' ? '' : TEXT.rec.nv,
    };
  }
  return null;
}

// ---------- the same three figures when they come from the tags (engine/tagfair.js) ----------
function tagCard(key, v, f, s, { all, who, dur, g }) {
  const T = TEXT.byTags, M = f.made, ft = s.fairTags, up = feeRefAt(s, v.date);
  if (key === 'value') {
    const P = f.parts, Ef = eOrMedian(f.E, s), w = s.worth, a = w.quality * (1 - s.qualityE), b = w.quality * s.qualityE;
    let todo = '';
    if (P && has(f.value)) {
      const ses = T.session.find(([x]) => f.service >= x)[1], cost = P.tip + P.fee, fill2 = (t, o = {}) => fill(t, { s: ses, live: k(f.live), ...o });
      const what = P.tip <= -0.2 && P.fee <= -0.2 ? 'tip and the fee' : P.tip < P.fee ? 'tip' : 'fee';
      todo = cost >= 0.3 ? fill2(T.price.good) : cost > -0.4 ? fill2(T.price.fair) : cost > -1 ? fill2(T.price.high) : fill2(T.price.took, { what, x: d1(-cost) });
      if (f.value < 5.5 && P.tip <= -0.5) todo += fill2(T.price.next);
    }
    return {
      key, title: TEXT.value.title, figure: d1(f.value), what: T.value,
      formula: { text: `Value = ${s.fairPoint} + service + looks + tip + fee`, calc: P ? `${s.fairPoint} ${s1(P.service)} ${s1(P.looks)} ${s1(P.tip)} ${s1(P.fee)}` : '', result: d1(f.value) },
      cols: [
        [{ name: 'service', sub: `with ${topNames(s)}`, f: `${a.toFixed(2)} × (${d1(f.service)} − ${d1(ordinaryService(s))})`, calc: '', val: s1(P?.service) },
         { name: 'looks', sub: 'Beau · Size · Tech', f: `${b.toFixed(2)} × (${d1(Ef)} − ${d1(s.eMedian)})`, calc: '', val: s1(P?.looks) }],
        [{ name: 'tip', sub: 'against fair', f: `1 point per ${k(w.tipPer)}k, up to +${w.leanMax}`, calc: '', val: s1(P?.tip) },
         { name: 'fee', sub: `against ${k(up.amount)}k`, f: `1 point per ${k(s.k / s.feeWeight)}k`, calc: '', val: s1(P?.fee) }],
      ],
      inputs: [
        { label: 'tip · fair tip (LIVE)', vals: `${k(has(v.tip) ? v.tip : f.live)}k · ${k(f.live)}k`, effect: '' },
        { label: `fee${dur !== 90 ? ', per 90' : ''}`, vals: `${k(has(v.fee) ? per90(v.fee, dur) : null)}k`, effect: '' },
      ],
      range: rangeOf(all.map(x => x.value), f.value, { fair: s.fairPoint, lo: 0, hi: 10 }), todo,
    };
  }
  if (key === 'live') {
    const d = has(v.tip) && has(f.live) ? v.tip - f.live : null, tag = f.tag && f.tag !== 'BELOW FLOOR' ? ` ${f.tag[0]}${f.tag.slice(1).toLowerCase()}.` : f.tag ? ' Below the floor.' : '';
    return {
      key, title: TEXT.live.title, figure: k(f.live) + 'k', what: liveWhat(s, up.tips),
      formula: { text: 'fair tip = max ( floor, start + tags + good tags + top + the +0.5 ) × min ÷ 90', calc: `max (${k(M.floor)}, ${k(M.start)} + ${k(M.each)} + ${k(M.good)} + ${k(M.top)} + ${k(M.plus)}) × ${dur} ÷ 90`, result: k(f.live) + 'k' },
      cols: [[{ name: 'tags', sub: `${M.tags.length} in all`, f: '', calc: '', val: k(M.each) + 'k' }, { name: 'good tags', sub: `first ${ft.openMax}`, f: `${M.nGood} × ${k(M.openEach)}k`, calc: '', val: k(M.good) + 'k' },
        { name: 'floor', sub: 'respect floor', f: v.kind || g, calc: '', val: k(M.floor) + 'k' }]],
      inputs: [{ label: 'by the tags, 90 minutes', vals: `${k(M.raw)}k`, effect: M.raw >= M.floor ? '→ used' : '→ floor used' }],
      range: rangeOf(all.filter(x => x.duration && has(x.live) && groupOf(s, x.kind) === g).map(x => per90(x.live, x.duration)), per90(f.live, dur), { fmt: x => k(x) + 'k' }),
      todo: v.state !== 'logged' ? TEXT.live.nv : d == null ? '' : (Math.abs(d) < 1000 ? TEXT.live.even : fill(d > 0 ? TEXT.live.above : TEXT.live.below, { d: k(Math.abs(d)) })) + tag,
    };
  }
  const mv = has(f.pastMove) ? f.pastMove * dur / 90 : null;
  return {
    key, title: TEXT.past.title, figure: k(f.past) + 'k', what: fill(T.past, { who }),
    formula: { text: 'PAST = his usual tip + (fair tip today − his usual fair tip)', calc: has(mv) ? `(${k(f.pastUsual)} + ${k(per90(f.live, dur))} − ${k(f.pastUsualFair)})${dur !== 90 ? ` × ${dur} ÷ 90` : ''}` : '', result: k(f.past) + 'k' },
    cols: [[{ name: 'usual tip', sub: `median of his last ${s.pastWindow}`, f: '', calc: '', val: k(f.pastUsual) + 'k' }, { name: 'usual fair', sub: `median of his last ${s.pastWindow}`, f: '', calc: '', val: k(f.pastUsualFair) + 'k' }]],
    inputs: [], range: null,
    todo: !has(mv) ? '' : Math.abs(mv) < 3000 ? T.same : fill(T.todo, { dk: k(Math.abs(mv)), more: mv > 0 ? 'more' : 'less' }),
  };
}
const topNames = s => [...new Set(Object.entries(s.fairTags?.tags || {}).filter(([, e]) => e.top).sort((a, b) => a[1].top - b[1].top || a[1].k - b[1].k).map(([id]) => id.split(':')[1]))].join(' · ') || 'the top tags';
const liveWhat = (s, up = 1) => { const f = s.fairTags; return fill(TEXT.byTags.live, { start: k(f.start * up), open: k(f.openEach * up), n: ['no', 'one', 'two', 'three', 'four', 'five', 'six'][f.openMax] ?? f.openMax, plus: Math.round(f.plus * 100) }); };

// ---------- profile figures ----------
// P: { type: 'employee' | 'location', rec: employee or location, visits: its enriched logged visits }
export function profileCard(key, P, { settings: s, allProfiles = [], asOf, label = null, role = null, retired = false }) {
  const L = s.labels, st = profileStats(P.visits, asOf);
  const whom = P.type === 'employee' ? 'him' : 'this place';
  if (key === 'feel') {
    const gaps = P.visits.filter(x => has(x.rating) && has(x.ome) && has(x.ohim)).map(x => x.rating - (s.rating.a + s.rating.ome * x.ome + s.rating.ohim * x.ohim));
    const g = gaps.length ? mean(gaps) : null;
    return { key, title: TEXT.feel.title, figure: s1(g), what: TEXT.feel.what,
      formula: { text: 'mean ( rating − service rating )', calc: `${gaps.length} rated visits`, result: s1(g) }, cols: [], inputs: [],
      range: rangeOf(allProfiles.map(p => p.feel), g, { fair: 0, fmt: s1 }),
      todo: g == null ? '' : g > 1 ? TEXT.feel.above : g < -1 ? TEXT.feel.below : '' };
  }
  if (key === 'generosity') {
    const G = generosity(st, L);
    const lb = label || G?.label;
    return { key, title: lb || TEXT.generosity.title, figure: has(st.G) ? st.G.toFixed(2) + '×' : '–',
      what: fill(TEXT.generosity.what, { whom, n: st.nG, r: has(st.G) ? st.G.toFixed(2) : '–' }) + (G?.text ? ' ' + G.text : ''),
      formula: { text: 'median ( tip ÷ fair tip )', calc: `${st.nG} visits with a tip`, result: has(st.G) ? st.G.toFixed(2) : '–' },
      cols: [], inputs: [{ label: 'rated highly', vals: `mean ${d1(st.ratingMean)}`, effect: (st.ratingMean ?? 0) >= L.ratedHighly ? `≥ ${L.ratedHighly}` : `< ${L.ratedHighly}` }],
      range: rangeOf(allProfiles.map(p => p.G), st.G, { fair: 1, fmt: x => x.toFixed(2) + '×' }),
      todo: fill(TEXT.generosity[lb] || '', { x: k(median(P.visits.filter(x => has(x.tip) && has(x.live)).map(x => x.tip - x.live)) ?? 0) }) };
  }
  if (key === 'consistency') {
    const c = consistency(st, L);
    return { key, title: c.label, figure: has(c.sd) ? '± ' + d1(c.sd) : '–',
      what: has(c.sd) ? fill(TEXT.consistency.what, { sd: d1(c.sd), whom, mean: d1(st.ratingMean), n: st.nRated, lim: d1(L.consistency.sigma) }) : fill(TEXT.consistency.whatNone, { n: st.nRated, min: L.consistency.minRated }),
      formula: null, cols: [], inputs: [{ label: 'rated highly', vals: `mean ${d1(st.ratingMean)}`, effect: (st.ratingMean ?? 0) >= L.ratedHighly ? `≥ ${L.ratedHighly}` : `< ${L.ratedHighly}` }],
      range: rangeOf(allProfiles.map(p => p.sd), c.sd, { fair: L.consistency.sigma, fmt: x => '± ' + d1(x) }), todo: TEXT.consistency[c.label] || '' };
  }
  if (key === 'retention') {
    const lb = retention(st, L, { retired, location: P.type === 'location' });
    const r = L.retention;
    return { key, title: lb, figure: has(st.since) ? st.since + 'd' : '–',
      what: st.days >= 2 ? fill(TEXT.retention.what, { since: st.since, gap: has(st.gapMed) ? Math.round(st.gapMed) : '–' }) : fill(TEXT.retention.whatOne, { since: st.since }),
      formula: null, cols: [], inputs: [],
      rule: fill(TEXT.retention.rules[lb] || '', { fresh: r.freshDays, ratio: r.driftRatio, gv: d1(r.guiltyValue), home: r.homeGap }),
      range: null, todo: fill(TEXT.retention.todo[lb] || '', { since: st.since, gap: has(st.gapMed) ? Math.round(st.gapMed) : '–', gv: d1(r.guiltyValue) }) };
  }
  if (key === 'diversity') {
    const dv = diversity(P.visits, L);
    return { key, title: dv.label || TEXT.diversity.title, figure: `${dv.unique} · ${dv.n}`, what: fill(TEXT.diversity.what, { u: dv.unique, n: dv.n }),
      formula: null, cols: [], inputs: dv.n ? [{ label: 'largest share', vals: Math.round(dv.share * 100) + '%', effect: '' }] : [],
      rule: fill(TEXT.diversity.rules[dv.label] || '', { star: Math.round(L.diversity.starShare * 100) }), range: null,
      todo: fill(TEXT.diversity.todo[dv.label] || '', { share: Math.round((dv.share || 0) * 100) }) };
  }
  if (key === 'staff' && role) {
    const w = L.staff, t = TEXT.staff;
    const line = role.kind === 'anchor' ? fill(t.anchor, { n: role.n }) : role.kind === 'mvp' ? fill(t.mvp, { v: d1(role.value) })
      : role.kind === 'wvp' ? fill(t.wvp, { wv: d1(w.wvpValue) }) : role.kind === 'warning' ? fill(t.warning, { wr: d1(w.warnRating), wl: d1(w.warnValue) }) : t.top;
    return { key, title: role.title || t.title, figure: '', what: line, formula: null, cols: [],
      inputs: [{ label: 'visits here', vals: String(role.n ?? '–'), effect: '' }, { label: 'rating · Value', vals: `${d1(role.rating)} · ${d1(role.value)}`, effect: '' }], range: null, todo: '' };
  }
  return null;
}

// ---------- recommendation lists, allowance, pace ----------
export function recCard(cat, r, { settings: s }) {
  const t = TEXT.recs;
  const line = cat === 'bestValue' ? (has(r.lately) ? fill(t.bestLately, { l: d1(r.lately), v: d1(r.value) }) : fill(t.bestValue, { v: d1(r.value), n: r.n, r: d1(r.rating) }))
    : cat === 'overdue' ? (r.reessayer ? t.overdueRe + ' ' : '') + fill(t.overdue, { since: r.since ?? '–', gap: has(r.gap) ? Math.round(r.gap) : '–' })
    : cat === 'sweetSpot' ? fill(byTags(s) ? t.sweetTags : t.sweetSpot, { c: d1(r.codes), r: d1(r.rating) })
    : r.n ? fill(t.unvisitedOnce, { since: r.since ?? '–', r: d1(r.rating) }) : t.unvisited;
  return { key: 'recs', title: r.title || t.title, figure: '', what: line, formula: null, cols: [], inputs: [], range: null, todo: '' };
}
export function allowanceCard(s, { group, base, now = null }) {
  const a = now ?? s.allowance?.[group] ?? 0;
  return { key: 'allowance', title: fill(TEXT.allowance.title, { group }), figure: k(a) + 'k',
    what: fill(TEXT.allowance.what, { group, base, days: s.allowanceRule.windowDays }), formula: null, cols: [], inputs: [], range: null,
    todo: fill(TEXT.allowance.todo, { now: k(a), group, base }) };
}
export function paceCard(P, s, { endLabel }) {
  const pace = P.pace ?? null, cap = P.cap ?? s.budgetCap ?? null;
  const todo = !has(pace) ? '' : !cap ? fill(TEXT.pace.nocap, { pace: M1(pace), end: endLabel })
    : fill(pace > cap ? TEXT.pace.over : TEXT.pace.under, { pace: M1(pace), end: endLabel, d: M1(Math.abs(cap - pace)) });
  return { key: 'pace', title: TEXT.pace.title, figure: has(P.spent) ? M1(P.spent) : '–', what: TEXT.pace.what, formula: null, cols: [],
    inputs: [{ label: 'spent · cap', vals: `${M1(P.spent)} · ${cap ? M1(cap) : '–'}`, effect: '' }, { label: 'days gone', vals: `${P.day ?? '–'} of ${P.len ?? '–'}`, effect: '' }],
    range: null, todo };
}

// ---------- Settings › Glossary: general entries, no personal figures ----------
export function generalGlossary(s) {
  const T = TEXT, w = s.worth, tagged = byTags(s), both = tagged && [
    { title: 'Value', what: T.byTags.value, lines: [`Value = ${s.fairPoint} + service + looks + tip + fee, between 0 and 10`, `service: ${(w.quality * (1 - s.qualityE)).toFixed(2)} point for each point above ${d1(ordinaryService(s))}`, `service = ${s.service.ohim} Ohim + ${s.service.ome} Ome, with what ${topNames(s)} add`,
      `looks: ${(w.quality * s.qualityE).toFixed(2)} point for each point above ${d1(s.eMedian)}`, `tip above fair: 1 point less per ${k(w.tipPer)}k`, `tip under fair: +0.5 at ${k(w.tipPer / 2)}k under, +1 at ${k(w.tipPer)}k, +${w.leanMax} at ${k(w.tipPer * w.leanMax)}k or more; nothing more under the respect floor`, `fee: 1 point per ${k(s.k / s.feeWeight)}k away from the reference`] },
    { title: 'Fair tip · LIVE', what: liveWhat(s), lines: [`of ${topNames(s)}, only the strongest counts in full; each other one adds ${k(s.fairTags.topMore)}k`, `with a rating under ${s.fairTags.lowRating?.under ?? '–'}, the respect floor is lower`, 'the amount of each tag and the floors: Settings › Calibration console'] },
    { title: 'Fee reference', what: 'The usual fee Value compares with. Each visit is judged by the reference in force on its own date.', lines: [`${k(s.feeRef)}k from the first visit`, ...(s.feeRefs || []).map(r => `${k(r.amount)}k from ${r.from}`)] },
    { title: 'PAST', what: fill(T.byTags.past, { who: 'the person' }), lines: [`his median tip and fair tip over his last ${s.pastWindow} visits, per 90`] },
  ];
  return [
    ...(both || [{ title: 'Value', what: T.value.what, lines: ['Value = ½ ( B + F )', `B = Q × (usual price ÷ price paid)^${s.valueExponent}, per 90`, `F = ${s.fairPoint} + (fair tip − tip) ÷ ${k(s.k)}k + ${s.eCredit} (E − ${d1(s.eMedian)}) − ${s.feeWeight} (fee − ${k(s.feeRef)}k) ÷ ${k(s.k)}k`, `Q = ${1 - s.qualityE} S + ${s.qualityE} E`, `S = ${s.service.ohim} Ohim + ${s.service.ome} Ome`] },
    { title: 'Fair tip · LIVE', what: fill(T.live.what, { t0: k(s.t0), slope: k(s.slope) }), lines: ['max ( respect floor, (T0 + slope × S + allowance) × min ÷ 90 )', `T0 ${k(s.t0)}k · slope ${k(s.slope)}k`] },
    { title: 'PAST', what: fill(T.past.what, { who: 'the person' }), lines: [`his median tip and S over his last ${s.pastWindow} visits, per 90`] }]),
    { title: 'TIER', what: fill(T.tier.what, { group: 'the same kind', n: s.tier.minVisits + '+' }), lines: [`S ± ${s.tier.sWindow} · E ± ${s.tier.eWindow} · at least ${s.tier.minVisits} visits · quantile ${s.tier.quantile}`] },
    { title: 'Tip tag', what: fill(T.tag.what, { lean: s.tags.lean.toFixed(2), fair: s.tags.fair.toFixed(2), gen: s.tags.generous.toFixed(2) }), lines: ['BELOW FLOOR under the respect floor'] },
    { title: 'Suggested rating', what: fill(T.rec.what, { a: Math.round(s.rating.blend * 100), b: Math.round((1 - s.rating.blend) * 100) }), lines: [`${s.rating.a.toFixed(2)} + ${s.rating.ome.toFixed(2)} Ome + ${s.rating.ohim.toFixed(2)} Ohim`, `mixed from ${s.rating.minHistory} earlier visits`] },
    { title: 'Feel gap', what: T.feel.what, lines: [] },
    { title: 'Generosity', what: fill(T.generosity.what, { whom: 'a person or place', n: s.labels.generosity.minVisits + '+', r: 'x' }), lines: [`under ${s.labels.generosity.lean} · to ${s.labels.generosity.fair} · to ${s.labels.generosity.generous} · above`, `rated highly = mean rating ≥ ${s.labels.ratedHighly}`] },
    { title: 'Consistency', what: `How far your ratings usually land from their average, in points (±). Steady up to ± ${d1(s.labels.consistency.sigma)}; from ${s.labels.consistency.minRated} rated visits.`, lines: [] },
    { title: 'Retention', what: T.retention.what.replace('{since}', 'n').replace('{gap}', 'g'), lines: Object.entries(T.retention.rules).map(([n, r]) => `${n}: ${fill(r, { fresh: s.labels.retention.freshDays, ratio: s.labels.retention.driftRatio, gv: d1(s.labels.retention.guiltyValue), home: s.labels.retention.homeGap })}`) },
    { title: 'Diversity', what: T.diversity.what.replace('{u}', 'p').replace('{n}', 'n'), lines: Object.entries(T.diversity.rules).map(([n, r]) => `${n}: ${fill(r, { star: Math.round(s.labels.diversity.starShare * 100) })}`) },
    { title: 'Staff to watch', what: '', lines: [`Anchor: ${fill(T.staff.anchor, { n: s.labels.staff.anchorMin + '+' })}`, 'MVP: best average Value', `WVP: ${fill(T.staff.wvp, { wv: d1(s.labels.staff.wvpValue) })}`, `Warning: ${fill(T.staff.warning, { wr: d1(s.labels.staff.warnRating), wl: d1(s.labels.staff.warnValue) })}`, `Top performers: ${T.staff.top}`] },
    ...Object.keys(tagged ? {} : s.allowance || {}).map(group => ({ title: fill(T.allowance.title, { group }), what: fill(T.allowance.what, { group, base: s.baseGroup || 'base', days: s.allowanceRule.windowDays }), lines: [`now ${k(s.allowance[group])}k · checked every ${s.allowanceEveryDays} days · at least ${s.allowanceRule.minVisits} visits`] })),
    { title: 'Budget pace', what: T.pace.what, lines: ['pace = spent ÷ days gone × days in the cycle'] },
  ];
}

// ---------- a card with its pictures (engine/cards.js) ----------
export const fullVisitCard = (key, v, f, ctx) => { const c = visitCard(key, v, f, ctx); return c && { ...c, vis: visitVisual(key, v, f, ctx) }; };
export const fullProfileCard = (key, P, ctx) => { const c = profileCard(key, P, ctx); return c && { ...c, vis: profileVisual(key, P, ctx) }; };
