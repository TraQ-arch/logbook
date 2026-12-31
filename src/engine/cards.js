// The picture side of the glossary cards (Olivier, 26 Dec; artboards 41–45): what each card draws, worked out from the
// visits. engine/glossary.js keeps the words, the formula and the figures behind "all the numbers".
// Returns { sub, tone, lead?, lately, secs: [{ t, kind, … }] }; ui/Viz.svelte draws each kind.
import { mean, median } from './stats.js';
import { groupOf } from './settings.js';
import { byTags, ordinaryService, feeRefAt } from './tagfair.js';
import { per90, eOrMedian, respectFloor, allowanceFor } from './formulas.js';
import { profileStats, consistency, generosity, retention, diversity } from './labels.js';
import { latelyRatings, latelyValue, latelyTips, latelyRhythm, latelyPeople, ordinal, word, shortDate } from './lately.js';

const has = x => x !== null && x !== undefined && x !== '';
const d1 = x => (has(x) ? (Math.round(x * 10) / 10).toFixed(1) : '–');
const kk = x => (has(x) ? Math.round(x / 1000) : null);
const byTime = (a, b) => ((a.date || '') + (a.start || '')).localeCompare((b.date || '') + (b.start || ''));
const addDays = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const longDate = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const nm = e => (e ? [e.prefix, e.displayName].filter(Boolean).join(' ') : '');

// Colours of the labels, best to worst (Olivier, 26 Dec): green, olive, orange, red
export const LABEL_TONE = {
  'Valeur Sûre': 'good', 'High-stakes Gamble': 'ok', 'No Bargain, No Rip-off': 'meh', 'High-Volatility': 'bad',
  'Bargain Hunter': 'good', 'Strictly Business': 'good', 'Market Standard': 'good', 'Conscious Generosity': 'ok', 'Soft Touch': 'meh', 'Luxury Tax': 'meh', 'Habit Tax': 'bad',
  'Feels Like Home': 'good', 'Steady Orbit': 'good', 'Fresh Discovery': 'ok', 'Forgotten Gem': 'ok', 'Guilty Pleasure': 'meh', Drifted: 'meh', 'Passing Through': 'meh', Retired: 'off', Shelved: 'off',
  'Safe Haven': 'good', 'Solo Sanctuary': 'ok', 'Star-Dependent Hub': 'ok', 'Rotating Boutique': 'meh', 'First-Timer Spot': 'off',
};
// The tip's tag: a lean tip is the good one to repeat (Olivier, 31 Dec), fair a paler green
const TAG_TONE = { 'BELOW FLOOR': 'bad', LEAN: 'lean', FAIR: 'fair', GENEROUS: 'ok', OVERPAID: 'bad' };
const tipPoint = v => ({ d: v.date, tip: kk(per90(v.tip, v.duration)), live: kk(per90(v.live, v.duration)) });

// Parts of Value from 6, rounded so that they add up to the figure shown (largest remainders)
export function valueParts(v, f, s) {
  if (f.parts) return roundParts([f.parts.service, f.parts.looks, f.parts.tip, f.parts.fee], f.value, s.fairPoint);
  const dur = v.duration || 90, Ef = eOrMedian(f.E, s), F0 = s.fairPoint;
  const raw = [(f.B - F0) / 2, per90(f.live - v.tip, dur) / s.k / 2, (-s.feeWeight * (per90(v.fee, dur) - s.feeRef)) / s.k / 2, (s.eCredit * (Ef - s.eMedian)) / 2];
  return roundParts(raw, f.value, F0);
}
function roundParts(parts, value, F0) {
  const raw = [...parts], rest = value - F0 - raw.reduce((a, b) => a + b, 0);
  if (Math.abs(rest) > 0.05) raw.push(rest);                       // a part stopped at 0 or 10
  const target = Math.round(value * 10) - Math.round(F0 * 10);
  const fl = raw.map(x => Math.floor(x * 10 + 1e-9)); let left = target - fl.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x * 10 - fl[i], i]).sort((a, b) => b[0] - a[0]);
  for (let i = 0; left > 0 && i < order.length; i++, left--) fl[order[i][1]]++;
  return fl.map(x => x / 10);
}

const histogram = (vals, at) => { const bins = Array(20).fill(0); for (const x of vals) bins[Math.min(19, Math.floor(x * 2))]++; return { bins, on: Math.min(19, Math.floor(at * 2)) }; };
export function rankLine(xs, at, his) {
  const n = xs.length, hi = xs.filter(x => x > at + 1e-9).length + 1, lo = xs.filter(x => x < at - 1e-9).length + 1;
  const of = `Value of ${word(n)}`, H = his[0].toUpperCase() + his.slice(1);
  if (n < 2) return '';
  if (hi === 1 && lo === 1) return `Same ${of}.`;
  if (hi === 1) return `${H} best ${of}.`; if (lo === 1) return `${H} lowest ${of}.`;
  if (hi === 2 && n > 3) return `${H} second-best ${of}.`; if (lo === 2 && n > 3) return `${H} second-lowest ${of}.`;
  const m = mean(xs); return Math.abs(at - m) < 0.1 ? `At ${his} average.` : `${at > m ? 'Above' : 'Below'} ${his} average (${d1(m)}).`;
}

// ---------- a visit's figures ----------
export function visitVisual(key, v, f, { settings: s, enriched, empMap }) {
  const emp = empMap?.get(v.employeeId), who = nm(emp), dur = v.duration || 90, g = groupOf(s, v.kind);
  const me = { ...f, id: v.id, date: v.date, start: v.start, tip: v.tip, fee: v.fee, duration: dur, rating: v.rating };
  const his = who ? [...enriched.filter(x => x.employeeId === v.employeeId && x.id !== v.id), me].sort(byTime) : [];
  const before = his.slice(0, his.indexOf(me));
  const sub = [who, v.date && longDate(v.date)].filter(Boolean).join(' · ');
  const tipsSec = his.filter(x => has(x.tip) && x.live > 0).length >= 2 ? { t: `His ${his.filter(x => has(x.tip) && x.live > 0).length} tips against fair${his.some(x => x.duration !== 90) ? ' · per 90' : ''}`, kind: 'tips', pts: his.filter(x => has(x.tip) && x.live > 0).map(x => ({ ...tipPoint(x), on: x === me })) } : null;
  const four = on => ({ t: 'Side by side', kind: 'bars', unit: 'k', rows: [['PREV', f.prev, 'his last tip'], ['PAST', f.past, 'your habit with him'], ['TIER', f.tier, 'your fairer visits'], ['LIVE', f.live, 'fair for this service'], ...(has(v.tip) ? [['you paid', v.tip, '']] : [])].filter(r => has(r[1])).map(([n, x, d]) => ({ n, d, x: kk(x), on: n === on, me: n === 'you paid' })) });
  if (byTags(s) && ['value', 'live', 'past'].includes(key)) return tagVisual(key, v, f, { s, sub, me, his, before, dur, emp, tipsSec, four });
  if (key === 'value') {
    if (!has(f.value) || !has(f.B)) return null;
    const p90 = v.fee + v.tip, Ef = eOrMedian(f.E, s), Q = (1 - s.qualityE) * f.S + s.qualityE * Ef, P = valueParts(v, f, s), p = dur !== 90 ? ' per 90' : '';
    const gap = kk(v.tip) - kk(f.live), fee = kk(per90(v.fee, dur)), ref = kk(s.feeRef), eD = Ef - s.eMedian;
    const rows = [
      { n: 'Quality', d: `${d1(Q)} for ${kk(p90)}k${dur !== 90 ? ` in ${dur} min` : ''}`, x: P[0] },
      { n: 'Tip', d: gap ? `${Math.abs(gap)}k ${gap > 0 ? 'above' : 'under'} fair` : 'exactly fair', x: P[1] },
      { n: 'Fee', d: fee === ref ? `${fee}k${p}, the reference` : `${fee}k${p} against ${ref}k`, x: P[2] },
      { n: 'Looks', d: !has(f.E) ? 'not scored' : `${d1(Ef)}, ${Math.abs(eD) < 0.4 ? 'near' : eD > 0 ? 'above' : 'below'} the median`, x: P[3] },
      ...(P.length > 4 ? [{ n: 'Limit', d: 'a part stops at 0 or 10', x: P[4] }] : []),
    ];
    const all = enriched.filter(x => x.id !== v.id && has(x.value)).map(x => x.value); all.push(f.value);
    const below = all.filter(x => x < f.value).length / all.length, hv = his.filter(x => has(x.value));
    return { sub, tone: f.value >= 7 ? 'good' : f.value >= 5.5 ? 'tan' : 'bad', lately: latelyValue(me, before),
      secs: [
        { t: `What you paid · ${kk(p90)}k`, kind: 'paid', fee: kk(v.fee), tip: kk(v.tip), live: kk(f.live) },
        { t: `From fair to ${d1(f.value)}`, kind: 'fall', from: s.fairPoint, rows, to: Math.round(f.value * 10) / 10 },
        ...(hv.length > 1 ? [{ t: `His ${hv.length} visits`, kind: 'visitBars', line: s.fairPoint, pts: hv.map(x => ({ d: x.date, x: x.value, on: x === me })), note: rankLine(hv.map(x => x.value), f.value, 'his') }] : []),
        ...(all.length >= 10 ? [{ t: `Among all your ${all.length} visits`, kind: 'hist', ...histogram(all, f.value), at: d1(f.value), note: below >= 0.5 ? `Better than ${Math.round(below * 100)}% of your visits.` : `Lower than ${Math.round((1 - below) * 100)}% of your visits.` }] : []),
      ] };
  }
  if (key === 'live') {
    const m = dur / 90, fl = has(f.floor) ? f.floor : respectFloor(v.kind, f.lmax, dur, v.rating, s), al = allowanceFor(v.kind, s) * m, base = s.t0 * m, serv = s.slope * f.S * m, raw = base + serv + al;
    const p = before.filter(x => x.live > 0).at(-1);
    const dl = p ? per90(f.live, dur) - per90(p.live, p.duration) : 0, dS = p ? f.S - p.S : 0;
    return { sub, tone: has(v.tip) && f.tag ? TAG_TONE[f.tag] : 'tan',
      lately: !p ? '' : Math.abs(dl) < 5000 ? 'The same fair tip as last time.' : `Fair was ${kk(per90(p.live, p.duration))}k last time; service ${dS >= 0 ? 'up' : 'down'} ${d1(Math.abs(dS))} since.`,
      secs: [
        { t: `How ${kk(f.live)}k is made`, kind: 'stack', rows: [{ n: 'base', x: kk(base) }, { n: `service ${d1(f.S)}`, x: kk(serv), main: true }, ...(al ? [{ n: `${g} allowance`, x: kk(al) }] : [])], total: kk(raw), marks: [{ n: 'floor', x: kk(fl) }, ...(has(v.tip) ? [{ n: `you paid ${kk(v.tip)}k`, x: kk(v.tip), me: true }] : [])],
          note: raw >= fl ? `${kk(s.slope)}k per service point${dur !== 90 ? `, for ${dur} min` : ''}. Never under the respect floor (${kk(fl)}k).` : `The respect floor (${kk(fl)}k) is higher, so it is used.` },
        four('LIVE'), ...(tipsSec ? [tipsSec] : []),
      ] };
  }
  if (key === 'past' || key === 'tier') {
    const K = key.toUpperCase();
    return { sub, tone: 'tan', lately: '', secs: [four(K), ...(key === 'past' && tipsSec ? [tipsSec] : [])] };
  }
  if (key === 'tag') {
    const all = enriched.filter(x => x.tag && groupOf(s, x.kind) === g), n = t => all.filter(x => x.tag === t).length;
    const d = kk(v.tip) - kk(f.live), fl = kk(f.floor) || 0, live = kk(f.live), tip = kk(v.tip);
    const stops = [[fl, 'below', ''], [live * s.tags.lean, 'lean', 'lean'], [live * s.tags.fair, 'fair', 'fair'], [live * s.tags.generous, 'generous', 'generous'], [Math.max(live * 1.43, tip * 1.06), 'over', 'overpaid']];
    return { sub, tone: TAG_TONE[f.tag], figure: d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}k` : '±0k', title: f.tag ? f.tag[0] + f.tag.slice(1).toLowerCase() : undefined, lately: latelyTips(his),
      secs: [
        { t: `Where ${tip}k falls`, kind: 'where', tip, live, floor: fl, stops },
        ...(tipsSec ? [tipsSec] : []),
        ...(all.length >= 5 ? [{ t: `Your ${all.length} ${g} visits`, keep: g, kind: 'tags', rows: ['BELOW FLOOR', 'LEAN', 'FAIR', 'GENEROUS', 'OVERPAID'].map(t => ({ n: t.toLowerCase(), x: n(t), on: t === f.tag })) }] : []),
      ] };
  }
  if (key === 'rec') {
    const r = s.rating, pairs = his.filter(x => has(x.rating) && has(x.rec));
    return { sub, lead: has(v.rating) ? `${d1(f.rec)} suggested, you gave ${d1(v.rating)}.` : '', tone: 'good', lately: '', secs: [
      { t: 'What the service is worth', kind: 'stack', dec: true, rows: [{ n: 'base', x: r.a }, { n: `Ome ${d1(f.ome)}`, x: r.ome * f.ome, c: 'ome' }, { n: `Ohim ${d1(f.ohim)}`, x: r.ohim * f.ohim, c: 'ohim' }], total: r.a + r.ome * f.ome + r.ohim * f.ohim, marks: [], note: '' },
      ...(pairs.length > 1 ? [{ t: 'Your ratings against the suggestion', kind: 'pairs', a: 'your rating', b: 'suggested', pts: pairs.map(x => ({ d: x.date, a: x.rating, b: x.rec, on: x === me })) }] : []),
    ] };
  }
  return null;
}

// ---------- Value, fair tip and PAST when both come from the tags (artboards 59, 60, 69) ----------
const joinTo = (list, max = 3) => { const a = list.slice(0, max), n = list.length - a.length; return (n ? a.concat(`${n} more`) : a).join(', ').replace(/, ([^,]*)$/, ' and $1'); };
const SIDE = { Ome: 'ome', Ohim: 'ohim', both: 'both' };
function tagVisual(key, v, f, { s, sub, me, his, before, dur, emp, tipsSec, four }) {
  const M = f.made, long = dur !== 90, p = long ? ' per 90' : '', live90 = kk(per90(f.live, dur));
  const prev = before.filter(x => x.live > 0).at(-1);
  if (key === 'value') {
    if (!has(f.value) || !f.parts) return null;
    const Ef = eOrMedian(f.E, s), P = valueParts(v, f, s), over = has(v.tip) ? kk(per90(v.tip, dur)) - live90 : 0, fee = kk(per90(v.fee, dur)), ref = kk(refOf(s, v));
    const rows = [
      { n: 'Service', d: `${d1(f.service)} · ordinary is ${d1(ordinaryService(s))}`, x: P[0] },
      { n: 'Looks', d: !has(f.E) ? 'not scored' : `${d1(Ef)} · usual is ${d1(s.eMedian)}`, x: P[1] },
      { n: 'Tip', d: over ? `${Math.abs(over)}k ${over > 0 ? 'above' : 'under'} fair${p}` : 'exactly fair', x: P[2] },
      { n: 'Fee', d: Math.abs(fee - ref) < 1 ? `${fee}k${p}, the usual` : `${fee}k${p} against ${ref}k`, x: P[3] },
      ...(P.length > 4 ? [{ n: 'Limit', d: 'Value stops at 0 and 10', x: P[4] }] : []),
    ];
    const w = s.service, bonus = w.ohim * (f.ohimBonus || 0) + w.ome * (f.omeBonus || 0), half = s.scoring.discretionary;
    const ticks = (f.omePlus ? 1 : 0) + (f.ohimPlus ? 1 : 0), inO = f.ohimPlus ? Math.min(half, f.ohim) : 0, inE = f.omePlus ? Math.min(half, f.ome) : 0;
    const tops = M.tops.map(t => (t.side === 'both' ? t.code : `${t.code} ${t.side}`));
    const looks = emp ? [['Beau', emp.beau], ['Size', emp.size], ['Tech', emp.tech]].filter(r => has(r[1])) : [], pc = x => Math.round(x * 100) + '%', e = s.eIndex;
    const note = looks.length === 3 ? (Math.abs(e.beau - e.tech) < 0.001 ? `Size counts ${pc(e.size)}, Beau and Tech ${pc(e.beau)} each.` : `Beau counts ${pc(e.beau)}, Size ${pc(e.size)}, Tech ${pc(e.tech)}.`)
      : looks.length === 2 ? `No ${['Beau', 'Size', 'Tech'].find(n => !looks.some(r => r[0] === n))} yet: ${looks[0][0]} and ${looks[1][0]} count half each.` : looks.length === 1 ? `Only ${looks[0][0]} so far.` : '';
    return { sub, tone: f.value >= 7 ? 'good' : f.value >= 5.5 ? 'tan' : 'bad', lately: latelyValue({ ...me, S: f.service }, before.map(x => ({ ...x, S: x.service ?? x.S }))),
      secs: [
        { t: `From fair to ${d1(f.value)}`, kind: 'fall', from: s.fairPoint, rows, to: Math.round(f.value * 10) / 10 },
        { t: `How service ${d1(f.service)} is made`, kind: 'stack', dec: true, bare: true, total: f.service, marks: [], rows: [
          { n: `Ohim ${d1(f.ohim)}, counts ${pc(w.ohim)}`, x: w.ohim * (f.ohim - inO), c: 'ohim' }, { n: `Ome ${d1(f.ome)}, counts ${pc(w.ome)}`, x: w.ome * (f.ome - inE), c: 'ome' },
          ...(ticks ? [{ n: `+${half}${ticks > 1 ? ', on both sides' : f.omePlus ? ', on Ome' : ', on Ohim'}`, x: w.ohim * inO + w.ome * inE, c: 'plus' }] : []),
          ...(bonus ? [{ n: joinTo(tops, 4), x: bonus, c: 'top' }] : [])].filter(r => r.x > 0.001) },
        ...(looks.length ? [{ t: `How looks ${d1(Ef)} are made · on 5`, kind: 'marks', rows: looks.map(([n, x]) => ({ n, x })), note }] : []),
        ...(tipsSec ? [tipsSec] : []),
      ] };
  }
  const four2 = on => { const x = four(on); return x.rows.length > 1 ? [x] : []; };
  if (key === 'live') {
    const rows = [{ n: 'start', x: kk(M.start), c: 'start' }, ...(M.each ? [{ n: 'each tag', x: kk(M.each), c: 'tag' }] : []),
      ...(M.good ? [{ n: `${M.nGood > 1 ? `first ${word(M.nGood)} good tags, ${kk(M.openEach)} each` : 'one good tag'}`, x: kk(M.good), c: 'good' }] : []),
      ...(M.top ? [{ n: joinTo(M.tops.map(t => (t.side === 'both' ? t.code : `${t.code} ${t.side}`)), 4), x: kk(M.top), c: 'top' }] : []),
      ...(M.plus ? [{ n: `+0.5${M.nPlus > 1 ? ', twice' : ''}`, x: 0, c: 'plus' }] : [])];
    const raw = kk(M.raw), last = rows[rows.length - 1]; if (M.plus) last.x = raw - rows.slice(0, -1).reduce((a, r) => a + r.x, 0);
    const paid = has(v.tip) ? kk(per90(v.tip, dur)) : null, low = M.floor > M.raw;
    const groups = new Map(); for (const t of [...M.tags].sort((a, b) => b.k - a.k)) if (t.k) { const id = (t.top ? 't' : '') + t.k; if (!groups.has(id)) groups.set(id, { k: t.k, tags: [] }); groups.get(id).tags.push({ n: t.code, c: SIDE[t.side] }); }
    const topSet = new Set(M.tops.slice(1).map(t => t.id)), more = topSet.size;
    return { sub, tone: has(v.tip) && f.tag ? TAG_TONE[f.tag] : 'tan', lately: latelyFair(f, dur, prev),
      secs: [
        { t: `How ${low ? raw : live90}k is made${long ? ' · 90 minutes' : ''}`, kind: 'stack', bare: true, rows, total: raw, marks: [...(low ? [{ n: `floor ${kk(M.floor)}k`, x: kk(M.floor) }] : []), ...(has(paid) ? [{ n: `you paid ${paid}k`, x: paid, me: true }] : [])],
          note: [low ? `The respect floor for these tags is higher, ${kk(M.floor)}k, so it is used.` : '', long ? `For ${dur} minutes: ${kk(f.live)}k.` : ''].filter(Boolean).join(' ') },
        ...(groups.size ? [{ t: 'His tags, the strongest first', kind: 'chips', rows: [...groups.values()].map(r => ({ tags: r.tags, v: r.tags.length > 1 ? `${r.tags.length} × ${kk(r.k)}k` : `${kk(r.k)}k` })),
          note: more ? `Of the top tags only the strongest counts in full; each other one adds ${kk((M.top - M.tops[0].k) / more)}k.` : '' }] : []),
        ...four2('LIVE'), ...(tipsSec ? [tipsSec] : []),
      ] };
  }
  return { sub, tone: 'tan', lately: '', secs: [...four2('PAST'), ...(tipsSec ? [tipsSec] : [])] };
}
const refOf = (s, v) => feeRefAt(s, v.date).amount;
// This fair tip against the one before: what came in, what went
function latelyFair(f, dur, p) {
  if (!p?.made) return '';
  const was = kk(per90(p.live, p.duration)), now = kk(per90(f.live, dur)); if (Math.abs(now - was) < 5) return 'The same fair tip as last time.';
  const names = (a, b) => a.made.tags.filter(t => t.k && !b.made.tags.some(x => x.id === t.id)).sort((x, y) => y.k - x.k).map(t => (t.side !== 'both' && [...a.made.tags, ...b.made.tags].some(x => x.code === t.code && x.id !== t.id) ? `${t.code} ${t.side}` : t.code));
  const plus = f.made.nPlus - p.made.nPlus, more = names(f, p), less = names(p, f);
  if (plus > 0) more.push(f.made.nPlus > 1 && plus === 1 ? 'a second +0.5' : '+0.5'); if (plus < 0) less.push(p.made.nPlus > 1 && plus === -1 ? 'one +0.5' : '+0.5');
  const say = [more.length && `with ${joinTo([...new Set(more)])}`, less.length && `without ${joinTo([...new Set(less)])}`].filter(Boolean);
  const [a, b] = now > was ? say : say.reverse();
  return `Fair was ${was}k last time.${a ? ` This time ${[a, b].filter(Boolean).join(', ')}.` : ''}`;
}

// ---------- a profile's figures ----------
const rankOf = (all, id, key, lowName, highName, unit) => {
  const xs = all.filter(p => has(p[key])).sort((a, b) => a[key] - b[key]), i = xs.findIndex(p => p.id === id);
  if (i < 0 || xs.length < 5) return null;
  const n = xs.length, fromTop = n - i;
  return { xs, title: i + 1 <= Math.ceil(n * 0.6) ? `${i ? ordinal(i + 1) + ' ' : ''}${lowName} of ${n} ${unit}` : `${fromTop > 1 ? ordinal(fromTop) + ' ' : ''}${highName} of ${n} ${unit}` };
};
export function profileVisual(key, P, { settings: s, allProfiles = [], asOf, retired = false, role = null, empMap }) {
  const L = s.labels, st = profileStats(P.visits, asOf), person = P.type === 'employee';
  const his = person ? 'his' : 'its', name = nm(P.rec), unit = person ? 'people' : 'places', vs = st.visits, H = person ? 'His' : 'The';
  if (key === 'consistency') {
    const c = consistency(st, L); if (!has(c.sd)) return { sub: name + ' · ' + c.label, title: 'Consistency', tone: 'off', lately: '', secs: [] };
    const R = vs.filter(v => has(v.rating)), rank = rankOf(allProfiles, P.rec.id, 'sd', 'steadiest', 'most uneven', unit);
    const cell = (n) => ({ n, tone: LABEL_TONE[n], on: n === c.label });
    return { title: 'Consistency', sub: `${name} · ${c.label}`, tone: LABEL_TONE[c.label], lately: latelyRatings(R, { person }),
      secs: [
        { t: `${H} ${R.length} rated visits`, kind: 'ratings', mean: st.ratingMean, lim: L.consistency.sigma, sd: c.sd, vMean: st.valueMean, vSd: st.valueSd,
          pts: R.map(v => ({ d: v.date, r: v.rating, v: v.value, ...(person && has(v.tip) && v.live > 0 ? tipPoint(v) : {}) })), tips: person },
        { t: `Why ${c.label}`, kind: 'grid', cols: ['steady', 'uneven'], rows: [['rated highly', `${d1(L.ratedHighly)} or more`], ['not rated', 'highly']], cells: [[cell('Valeur Sûre'), cell('High-stakes Gamble')], [cell('No Bargain, No Rip-off'), cell('High-Volatility')]], note: `steady up to ± ${d1(L.consistency.sigma)} · ${person ? 'he' : 'it'} is at ± ${d1(c.sd)}` },
        ...(rank ? [{ t: rank.title, kind: 'rank', xs: rank.xs.map(p => p.sd), at: c.sd, name, mark: L.consistency.sigma, markName: `± ${d1(L.consistency.sigma)}`, ends: ['steadiest', 'most uneven'], tone: LABEL_TONE[c.label] }] : []),
      ] };
  }
  if (key === 'generosity') {
    const G = generosity(st, L); if (!G?.label) return null;
    const T = vs.filter(v => has(v.tip) && v.live > 0), rank = rankOf(allProfiles, P.rec.id, 'G', 'leanest', 'most generous', unit), g = L.generosity;
    const cell = n => ({ n, tone: LABEL_TONE[n], on: n === G.label }), hi = (st.ratingMean ?? 0) >= L.ratedHighly, mk = hiRow => ({ ...cell('Market Standard'), on: G.label === 'Market Standard' && hiRow === hi });
    return { title: 'Generosity', sub: `${name} · ${G.label}`, tone: LABEL_TONE[G.label], lately: latelyTips(T),
      secs: [
        { t: `${person ? 'His' : 'The'} ${T.length} tips against fair${T.some(v => v.duration !== 90) ? ' · per 90' : ''}`, kind: 'tips', pts: T.map(tipPoint) },
        { t: `Why ${G.label}`, kind: 'grid', cols: ['lean', 'fair', 'over', 'well over'], rows: [['rated', 'highly'], ['not', 'highly']], cells: [[cell('Bargain Hunter'), mk(true), cell('Conscious Generosity'), cell('Luxury Tax')], [cell('Strictly Business'), mk(false), cell('Soft Touch'), cell('Habit Tax')]], note: `tip ÷ fair: ${g.lean.toFixed(2)} · ${g.fair.toFixed(2)} · ${g.generous.toFixed(2)} · ${person ? 'he' : 'it'} is at ${st.G.toFixed(2)}` },
        ...(rank ? [{ t: rank.title, kind: 'rank', xs: rank.xs.map(p => p.G), at: st.G, name, mark: 1, markName: 'fair', ends: ['lean', 'generous'], tone: LABEL_TONE[G.label] }] : []),
      ] };
  }
  if (key === 'retention') {
    const lb = retention(st, L, { retired, location: !person }); if (!lb) return null;
    const dates = [...new Set(vs.map(v => v.date))].sort(), gaps = dates.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(dates[i])) / 86400000));
    return { title: 'Retention', sub: `${name} · ${lb}`, tone: LABEL_TONE[lb], lately: retired ? '' : latelyRhythm(st, addDays),
      secs: [
        { t: `${dates.length} visit day${dates.length === 1 ? '' : 's'} since ${shortDate(dates[0])}`, kind: 'timeline', dates, today: asOf },
        ...(gaps.length ? [{ t: 'Days between visits', kind: 'gaps', gaps, now: retired ? null : st.since, usual: st.gapMed }] : []),
        { t: `Why ${lb}`, kind: 'pills', names: (retired ? [lb] : ['Fresh Discovery', 'Passing Through', 'Feels Like Home', 'Steady Orbit', 'Guilty Pleasure', 'Forgotten Gem', 'Drifted']).map(n => ({ n, tone: LABEL_TONE[n], on: n === lb })), rule: true },
      ] };
  }
  if (key === 'diversity') {
    const dv = diversity(vs, L), by = new Map();
    for (const v of vs) if (has(v.employeeId)) { if (!by.has(v.employeeId)) by.set(v.employeeId, []); by.get(v.employeeId).push(v); }
    const rows = [...by].map(([id, x]) => { const r = x.map(v => v.rating).filter(has); return { n: nm(empMap?.get(id)) || 'Unknown', x: x.length, r: r.length ? mean(r) : null }; }).sort((a, b) => b.x - a.x || (b.r ?? 0) - (a.r ?? 0));
    const more = rows.slice(8);
    return { title: 'Diversity', sub: `${name} · ${dv.label || '–'}`, tone: LABEL_TONE[dv.label] || 'off', figure: String(dv.unique), lately: latelyPeople(vs),
      secs: [
        { t: `${dv.unique} ${dv.unique === 1 ? 'person' : 'people'} in ${dv.n} visits`, kind: 'people', rows: rows.slice(0, 8), n: dv.n, more: more.length ? `and ${more.length} more, ${more.reduce((a, r) => a + r.x, 0)} visit${more.reduce((a, r) => a + r.x, 0) === 1 ? '' : 's'}` : '' },
        ...(dv.label ? [{ t: `Why ${dv.label}`, kind: 'pills', names: ['First-Timer Spot', 'Solo Sanctuary', 'Star-Dependent Hub', 'Rotating Boutique', 'Safe Haven'].map(n => ({ n, tone: LABEL_TONE[n], on: n === dv.label })), rule: true }] : []),
      ] };
  }
  if (key === 'staff' && role) {
    const by = new Map();
    for (const v of vs) if (has(v.employeeId) && !empMap?.get(v.employeeId)?.retired) { if (!by.has(v.employeeId)) by.set(v.employeeId, []); by.get(v.employeeId).push(v); }
    const m = (x, f) => { const a = x.map(v => v[f]).filter(has); return a.length ? mean(a) : null; };
    const sortBy = { anchor: r => r.n, mvp: r => r.v ?? -1, wvp: r => -(r.v ?? 99), warning: r => -(r.r ?? 99), top: r => r.r ?? -1 }[role.kind];
    let rows = [...by].map(([id, x]) => ({ id, name: nm(empMap?.get(id)), n: x.length, r: m(x, 'rating'), v: m(x, 'value') })).sort((a, b) => sortBy(b) - sortBy(a) || b.n - a.n);
    const i = rows.findIndex(r => r.id === role.id), shown = rows.slice(0, 6); if (i >= 6) shown[5] = rows[i];
    const mine = by.get(role.id) || [], last = mine.at(-1), who = nm(empMap?.get(role.id));
    return { title: role.title, sub: `${who} at ${name}`, tone: { anchor: 'tan', mvp: 'good', wvp: 'meh', warning: 'bad', top: 'good' }[role.kind], figure: role.kind === 'anchor' ? `${mine.length}` : d1(role.kind === 'top' || role.kind === 'warning' ? role.rating : role.value),
      lately: last ? `Last here ${shortDate(last.date)}: rating ${d1(last.rating)}, Value ${d1(last.value)}.` : '',
      secs: [
        { t: `${rows.length} current ${rows.length === 1 ? 'person' : 'people'} here`, kind: 'staff', rows: shown.map(r => ({ ...r, on: r.id === role.id })), more: rows.length - shown.length },
        ...(mine.filter(v => has(v.value)).length > 1 ? [{ t: 'His visits here · Value', kind: 'visitBars', line: s.fairPoint, pts: mine.filter(v => has(v.value)).map((v, j, a) => ({ d: v.date, x: v.value, on: j === a.length - 1 })), note: rankLine(mine.map(v => v.value).filter(has), last.value, 'his') }] : []),
      ] };
  }
  if (key === 'feel') {
    const R = vs.filter(x => has(x.rating) && has(x.ome) && has(x.ohim)); if (!R.length) return null;
    const rank = rankOf(allProfiles, P.rec.id, 'feel', 'lowest', 'highest', unit);
    const sv = v => Math.max(0, Math.min(10, s.rating.a + s.rating.ome * v.ome + s.rating.ohim * v.ohim)), g = mean(R.map(v => v.rating - sv(v)));
    return { title: 'Feel gap', sub: name, lead: Math.abs(g) < 0.05 ? 'You rate him as the service usually earns.' : `You rate him ${d1(Math.abs(g))} ${g > 0 ? 'above' : 'below'} what the service usually earns.`, tone: g > 0.3 ? 'good' : g < -0.3 ? 'meh' : 'tan', lately: '', secs: [
      { t: 'Your ratings against the service', kind: 'pairs', a: 'your rating', b: 'service', pts: R.map(v => ({ d: v.date, a: v.rating, b: sv(v) })) },
      ...(rank ? [{ t: rank.title, kind: 'rank', xs: rank.xs.map(p => p.feel), at: g, name, mark: 0, markName: '0', ends: ['felt lower', 'felt higher'], tone: g >= 0 ? 'good' : 'meh' }] : []),
    ] };
  }
  return null;
}
export { median };
