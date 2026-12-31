// Calibration console (stage 5, Part C, artboard 35): every rarely changed setting, from everyday to rare.
// Each row: a summary line, and the fields its edit sheet shows. A field: { path, label, kind, ... }.
// kind: num (plain number) · k (money typed in k) · pct (0–1 typed as %) · int · day (1–28)
// Codes and kinds come from the data, never from here.
import { byTags, ordinaryService } from '../engine/tagfair.js';
export const get = (o, path) => path.split('.').reduce((x, p) => (x == null ? x : x[p]), o);
export function setPath(o, path, val) {
  const ps = path.split('.'), out = Array.isArray(o) ? [...o] : { ...o };
  let cur = out;
  for (let i = 0; i < ps.length - 1; i++) { cur[ps[i]] = Array.isArray(cur[ps[i]]) ? [...cur[ps[i]]] : { ...(cur[ps[i]] || {}) }; cur = cur[ps[i]]; }
  cur[ps[ps.length - 1]] = val;
  return out;
}
const kf = x => (x == null ? '–' : Math.round(x / 1000).toLocaleString('en-US') + 'k');
const nf = x => (x == null ? '–' : String(+(+x).toFixed(2)));
const ord = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export function sections(s, { sharedCount = 0, cCount = 0, levels = 0 } = {}) {
  const groups = Object.keys(s.bc || {});
  const kinds = s.kinds || [];
  const L = s.labels, tagged = byTags(s), w = s.worth;
  return [
    { title: 'Everyday', rows: [
      { id: 'cap', name: 'Budget cap', line: [s.budgetCap ? `${kf(s.budgetCap)} a cycle` : 'none'], fields: [{ path: 'budgetCap', label: 'per pay cycle', kind: 'k', nullable: true }] },
      { id: 'cycle', name: 'Pay cycle', line: [`${ord(s.periodStartDay)} – ${ord(s.periodStartDay === 1 ? 28 : s.periodStartDay - 1)}`], fields: [{ path: 'periodStartDay', label: 'starts on day', kind: 'day' }] },
      { id: 'keep', name: 'Dropbox daily copies', line: [`kept ${s.syncKeepDays ?? 60} days`], fields: [{ path: 'syncKeepDays', label: 'kept (days)', kind: 'int' }] },
      { id: 'newvisit', name: 'New visit starts with', line: [`${s.defaultDuration}p · now, to 5 min`], fields: [{ path: 'defaultDuration', label: 'duration', kind: 'choice', choices: s.durations }, { path: 'continueHours', label: 'offer to continue a draft within (h)', kind: 'int' }] },
    ] },
    { title: 'Codes and structure', rows: [
      { id: 'shared', name: 'Codes in both systems', line: [(s.sharedCodes || []).join(' · ') || 'none'], special: 'shared' },
      { id: 'c', name: 'Codes counted in C', line: [`${(s.cCodes || []).join(' · ') || 'none'} on Ome · with CA, CH`], special: 'c' },
      { id: 'levels', name: 'Ome and Ohim levels', line: ['from the import pack'], special: 'levels' },
      { id: 'kinds', name: 'Kinds', line: [kinds.map(x => x.name).join(' · ') || '–'], special: 'kinds' },
    ] },
    { title: 'Thresholds', rows: [
      { id: 'quen', name: 'Quen', line: [`from ${s.quenThreshold} visits`], fields: [{ path: 'quenThreshold', label: 'visits', kind: 'int' }] },
      { id: 'reess', name: 'Réessayer lasts', line: [`${s.reessayerVisits} visits`], fields: [{ path: 'reessayerVisits', label: 'visits', kind: 'int' }] },
      { id: 'high', name: 'Rated highly', line: [`mean rating ${nf(L.ratedHighly)}`], fields: [{ path: 'labels.ratedHighly', label: 'mean rating from', kind: 'num', step: 0.1 }] },
      { id: 'tags', name: 'Tip tags', line: [`lean ${s.tags.lean.toFixed(2)} · generous ${s.tags.fair.toFixed(2)}`, `overpaid ${s.tags.generous.toFixed(2)} × LIVE`],
        fields: [{ path: 'tags.lean', label: 'lean under', kind: 'num', step: 0.01 }, { path: 'tags.fair', label: 'fair up to', kind: 'num', step: 0.01 }, { path: 'tags.generous', label: 'generous up to', kind: 'num', step: 0.01 }] },
      { id: 'labels', name: 'Labels', line: ['generosity · consistency', 'retention · diversity · staff'], fields: [
        { path: 'labels.generosity.minVisits', label: 'generosity from visits', kind: 'int' },
        { path: 'labels.generosity.lean', label: 'generosity: under fair', kind: 'num', step: 0.01 }, { path: 'labels.generosity.fair', label: 'generosity: fair to', kind: 'num', step: 0.01 }, { path: 'labels.generosity.generous', label: 'generosity: generous to', kind: 'num', step: 0.01 },
        { path: 'labels.consistency.minRated', label: 'consistency from rated visits', kind: 'int' }, { path: 'labels.consistency.sigma', label: 'steady up to ± (points)', kind: 'num', step: 0.1 },
        { path: 'labels.retention.freshDays', label: 'fresh up to (days)', kind: 'int' }, { path: 'labels.retention.driftRatio', label: 'drifted beyond × usual gap', kind: 'num', step: 0.1 },
        { path: 'labels.retention.driftMinDays', label: 'drifted from (days)', kind: 'int' }, { path: 'labels.retention.regularDays', label: 'regular from visit days', kind: 'int' },
        { path: 'labels.retention.guiltyValue', label: 'guilty pleasure: Value under', kind: 'num', step: 0.1 }, { path: 'labels.retention.homeGap', label: 'feels like home: gap up to (days)', kind: 'int' },
        { path: 'labels.diversity.starShare', label: 'star-dependent from share', kind: 'pct' }, { path: 'labels.diversity.rotating', label: 'rotating from people ÷ visits', kind: 'num', step: 0.05 },
        { path: 'labels.staff.minVisits', label: 'staff to watch from visits', kind: 'int' }, { path: 'labels.staff.wvpValue', label: 'WVP: Value under', kind: 'num', step: 0.1 },
        { path: 'labels.staff.warnRating', label: 'warning: rating under', kind: 'num', step: 0.1 }, { path: 'labels.staff.warnValue', label: 'warning: Value under', kind: 'num', step: 0.1 },
        { path: 'labels.feelGapMin', label: 'feel gap from visits', kind: 'int' }] },
      { id: 'recs', name: 'Recommendations', line: ['Best Value · Overdue', `Sweet Spot · Unvisited · top ${L.recs.top}`], fields: [
        { path: 'labels.recs.top', label: 'shown on Home', kind: 'int' },
        { path: 'labels.recs.bestValue.value', label: 'best value: average Value from', kind: 'num', step: 0.1 }, { path: 'labels.recs.bestValue.rating', label: 'best value: rating from', kind: 'num', step: 0.1 },
        { path: 'labels.recs.overdue.ratio', label: 'overdue: × usual gap', kind: 'num', step: 0.1 }, { path: 'labels.recs.overdue.minDays', label: 'overdue: from (days)', kind: 'int' }, { path: 'labels.recs.overdue.maxDays', label: 'overdue: up to (days)', kind: 'int' },
        { path: 'labels.recs.sweet.codes', label: tagged ? 'sweet spot: good tags per visit' : 'sweet spot: high codes per visit', kind: 'num', step: 0.5 }, { path: 'labels.recs.unvisited.minDays', label: 'unvisited: seen once, from (days)', kind: 'int' }] },
      { id: 'gaps', name: 'Gap pills in Logs', line: [`${s.logsGapDays} days`], fields: [{ path: 'logsGapDays', label: 'from (days)', kind: 'int' }] },
    ] },
    { title: 'Formula factors', rows: [
      { id: 'S', name: 'Service S', line: [`${nf(s.service.ohim)} Ohim + ${nf(s.service.ome)} Ome`], fields: [{ path: 'service.ohim', label: 'Ohim weight (Ome = 1 − Ohim)', kind: 'num', step: 0.05, pair: 'service.ome' }] },
      { id: 'Q', name: 'Quality Q', line: [`${nf(1 - s.qualityE)} S + ${nf(s.qualityE)} E`], fields: [{ path: 'qualityE', label: 'E weight', kind: 'num', step: 0.05 }] },
      ...(tagged ? [
      { id: 'tstart', name: 'Fair tip', line: [`${kf(s.fairTags.start)} to start, then each tag`, `${kf(s.fairTags.openEach)} for each of the first ${s.fairTags.openMax} good tags`], fields: [{ path: 'fairTags.start', label: 'to start', kind: 'k' }, { path: 'fairTags.openEach', label: 'for each of the first good tags', kind: 'k' }, { path: 'fairTags.openMax', label: 'how many good tags open', kind: 'int' }, { path: 'fairTags.plus', label: 'each +0.5 adds', kind: 'pct' }, { path: 'fairTags.topMore', label: 'each other top tag adds', kind: 'k' }] },
      { id: 'tamounts', name: 'Amount of each tag', line: [`${Object.keys(s.fairTags.tags).length} tags · ${kf(Math.min(...Object.values(s.fairTags.tags).map(t => t.k)))} to ${kf(Math.max(...Object.values(s.fairTags.tags).map(t => t.k)))}`], special: 'tagk' },
      { id: 'tfloor', name: 'Respect floor', line: ['by the strongest tag'], special: 'tagfloor' },
      { id: 'tvalue', name: 'Value, tip and looks', line: [`1 point per ${kf(w.tipPer)} over fair`, `up to +${nf(w.leanMax)} under fair`], fields: [{ path: 'worth.tipPer', label: 'tip: money per Value point', kind: 'k' }, { path: 'worth.leanMax', label: 'tip under fair: at most', kind: 'num', step: 0.5 }, { path: 'worth.quality', label: 'per point of quality', kind: 'num', step: 0.02 }, { path: 'worth.base', label: `base (ordinary service is ${ordinaryService(s).toFixed(1)})`, kind: 'num', step: 0.1 }] },
      { id: 'tfee', name: 'Value, fee', line: [`${kf(s.feeRef)}${(s.feeRefs || []).map(r => `, ${kf(r.amount)} from ${r.from}`).join('')}`, `1 point per ${kf(s.k / s.feeWeight)}`], special: 'feerefs', fields: [{ path: 'feeRef', label: 'reference, from the first visit', kind: 'k' }, { path: 'feeWeight', label: `points per ${kf(s.k)}`, kind: 'num', step: 0.05 }] },
      ] : [
      { id: 'fair', name: 'Fair tip', line: [`${kf(s.t0)} + ${kf(s.slope)} per S point`], fields: [{ path: 't0', label: 'T0', kind: 'k' }, { path: 'slope', label: 'per S point', kind: 'k' }] },
      { id: 'floor', name: 'Respect floor', line: [`table · ${kinds.map(x => x.name).join(' / ') || '–'}`], special: 'floor' },
      { id: 'ledger', name: 'Value, tip ledger', line: [`K ${kf(s.k)} · fair ${nf(s.fairPoint)}`, `fee ${nf(s.feeWeight)} × above ${kf(s.feeRef)}`], fields: [
        { path: 'k', label: 'K (money per Value point)', kind: 'k' }, { path: 'fairPoint', label: 'fair point', kind: 'num', step: 0.5 }, { path: 'feeWeight', label: 'fee weight', kind: 'num', step: 0.05 },
        { path: 'feeRef', label: 'fee reference', kind: 'k' }, { path: 'eCredit', label: 'looks credit per E point', kind: 'num', step: 0.05 }, { path: 'valueExponent', label: 'price exponent', kind: 'num', step: 0.05 }] },
      { id: 'bc', name: 'Value, usual price', line: [groups.map(g => `${g} ${kf(s.bc[g])}`).join(' · ') || '–'], fields: groups.map(g => ({ path: 'bc.' + g, label: `${g}, per 90`, kind: 'k' })) },
      ]),
      { id: 'tier', name: 'TIER window', line: [`S ±${nf(s.tier.sWindow)} · E ±${nf(s.tier.eWindow)} · ${s.tier.minVisits} visits`], fields: [
        { path: 'tier.sWindow', label: 'S ±', kind: 'num', step: 0.1 }, { path: 'tier.eWindow', label: 'E ±', kind: 'num', step: 0.1 }, { path: 'tier.minVisits', label: 'from visits', kind: 'int' }, { path: 'tier.quantile', label: 'quantile', kind: 'num', step: 0.05 }] },
      { id: 'rating', name: 'Suggested rating', line: [`${s.rating.a.toFixed(2)} + ${s.rating.ome.toFixed(2)} Ome + ${s.rating.ohim.toFixed(2)} Ohim`, `${Math.round(s.rating.blend * 100)} / ${Math.round((1 - s.rating.blend) * 100)} with his mean`], fields: [
        { path: 'rating.a', label: 'constant', kind: 'num', step: 0.01 }, { path: 'rating.ome', label: 'per Ome point', kind: 'num', step: 0.01 }, { path: 'rating.ohim', label: 'per Ohim point', kind: 'num', step: 0.01 },
        { path: 'rating.blend', label: 'share of the service rating', kind: 'pct' }, { path: 'rating.minHistory', label: 'mixed from earlier visits', kind: 'int' }] },
    ] },
    { title: 'Maintained by rule', readOnly: true, rows: [
      ...Object.entries(tagged ? {} : s.allowance || {}).map(([g, v]) => ({ id: 'al' + g, name: `${g} tip allowance`, line: [`${kf(v)} · every ${s.allowanceEveryDays} days`] })),
      { id: 'refit', name: 'Suggested rating refit', line: [`${s.refit.months} months or ${s.refit.ratedVisits} visits`] },
      ...(tagged ? [{ id: 'feew', name: 'Fee reference', line: ['TraQ asks when half the places change'] }] : [{ id: 'own', name: 'Own benchmarks for a kind', line: [`at ${s.ownGroupAt} visits`] }]),
    ] },
  ];
}

// Typed text → stored value, and back
export function toText(f, v) {
  if (v == null) return '';
  if (f.kind === 'k') return String(Math.round(v / 1000));
  if (f.kind === 'pct') return String(Math.round(v * 100));
  return String(+(+v).toFixed(3));
}
export function fromText(f, t) {
  const s = String(t ?? '').trim().replace(',', '.');
  if (s === '') return f.nullable ? null : undefined;
  const n = Number(s.replace(/[^0-9.\-]/g, ''));
  if (!Number.isFinite(n)) return undefined;
  if (f.kind === 'k') return Math.round(n * 1000);
  if (f.kind === 'pct') return n / 100;
  if (f.kind === 'int' || f.kind === 'day' || f.kind === 'choice') return Math.round(n);
  return n;
}
export function validField(f, v) {
  if (v === null) return !!f.nullable;
  if (v === undefined || !Number.isFinite(v)) return false;
  if (f.kind === 'day') return v >= 1 && v <= 28;
  if (f.kind === 'pct') return v >= 0 && v <= 1;
  if (f.kind === 'int') return v >= 0;
  if (f.kind === 'choice') return f.choices.includes(v);
  return true;
}
