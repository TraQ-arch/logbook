// Label sets for profiles and the four Home recommendation categories (brief §5f).
// Pure functions on enriched visits (computeAll output). Every threshold comes from settings.labels.
// Labels are never stored: they are worked out each time from the visits.
import { median, mean } from './stats.js';
import { groupOf } from './settings.js';
import { byTags, tagsOf } from './tagfair.js';
import { profileRecommendedTip, tierTip, suggestedRating } from './formulas.js';

const has = x => x !== null && x !== undefined && x !== '';
const DAY = 86400000;
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const pstdev = xs => { if (xs.length < 2) return null; const m = mean(xs); return Math.sqrt(mean(xs.map(x => (x - m) ** 2))); };
const sortByTime = vs => [...vs].sort((a, b) => ((a.date || '') + (a.start || '')).localeCompare((b.date || '') + (b.start || '')));

// ---------- the figures every label reads (one employee's or one location's logged visits)
export function profileStats(visits, asOf) {
  const vs = sortByTime(visits);
  const vals = vs.map(v => v.value).filter(has), rts = vs.map(v => v.rating).filter(has);
  const ratio = vs.filter(v => has(v.tip) && has(v.live) && v.live > 0).map(v => v.tip / v.live);
  const dates = [...new Set(vs.map(v => v.date).filter(has))].sort();
  const gaps = dates.slice(1).map((d, i) => daysBetween(dates[i], d));
  const paid = vs.filter(v => has(v.fee) || has(v.tip));
  const kinds = {};
  for (const v of vs) if (v.kind) kinds[v.kind] = (kinds[v.kind] || 0) + 1;
  const vf = vs.filter(v => has(v.vsFair) && v.duration).map(v => v.vsFair * 90 / v.duration);
  return {
    visits: vs, n: vs.length, nRated: rts.length, nValue: vals.length,
    ratingMean: rts.length ? mean(rts) : null, ratingSd: rts.length >= 2 ? pstdev(rts) : null,
    ratingMin: rts.length ? Math.min(...rts) : null, ratingMax: rts.length ? Math.max(...rts) : null,
    valueMean: vals.length ? mean(vals) : null,   // the average, everywhere (Olivier, 26 Dec; the range plot shows the outliers)
    valueMin: vals.length ? Math.min(...vals) : null, valueMax: vals.length ? Math.max(...vals) : null,
    valueSd: vals.length >= 2 ? pstdev(vals) : null, fairCount: vals.filter(x => x >= 6).length,
    G: ratio.length ? median(ratio) : null, nG: ratio.length,
    days: dates.length, first: dates[0] || null, last: dates[dates.length - 1] || null,
    since: dates.length && asOf ? daysBetween(dates[dates.length - 1], asOf) : null,
    gapMed: gaps.length ? median(gaps) : null, gapMean: gaps.length ? mean(gaps) : null,
    avgSpent: paid.length ? mean(paid.map(v => (v.fee || 0) + (v.tip || 0))) : null,
    avgFee: paid.length ? mean(paid.map(v => v.fee || 0)) : null, avgTip: paid.length ? mean(paid.map(v => v.tip || 0)) : null,
    tipVsFair: vf.length ? median(vf) : null,
    kinds, mainKind: Object.entries(kinds).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
  };
}
const ratedHighly = (st, L) => (st.ratingMean ?? 0) >= L.ratedHighly;

// ---------- generosity: median tip ÷ fair, from 2 visits with a tip; one visit → that visit's tip tag (grey)
export const GENEROSITY_TEXT = {
  'Bargain Hunter': 'Below fair, for sessions you rate highly.',
  'Strictly Business': 'Tips below fair for the service.',
  'Market Standard': 'Tips close to fair for the service.',
  'Conscious Generosity': 'A little over fair, for sessions you rate highly.',
  'Soft Touch': 'A little over fair, without the sessions to match.',
  'Luxury Tax': 'Well over fair, even for sessions you rate highly.',
  'Habit Tax': 'Well over fair: a habit more than a reward.',
};
export function generosity(st, L) {
  const g = L.generosity;
  if (st.nG < g.minVisits) {
    const one = st.visits.find(v => v.tag);
    return one && st.nG === 1 ? { label: null, single: one.tag } : null;
  }
  const hi = ratedHighly(st, L), G = st.G;
  const label = G < g.lean ? (hi ? 'Bargain Hunter' : 'Strictly Business') : G <= g.fair ? 'Market Standard'
    : G <= g.generous ? (hi ? 'Conscious Generosity' : 'Soft Touch') : hi ? 'Luxury Tax' : 'Habit Tax';
  return { label, text: GENEROSITY_TEXT[label], ratio: G };
}

// ---------- consistency: rating σ from 3 rated visits
export function consistency(st, L) {
  const c = L.consistency;
  if (st.nRated < c.minRated) return { label: 'Uncharted', sd: null };
  const hi = ratedHighly(st, L), steady = st.ratingSd <= c.sigma;
  return { label: steady ? (hi ? 'Valeur Sûre' : 'No Bargain, No Rip-off') : hi ? 'High-stakes Gamble' : 'High-Volatility', sd: st.ratingSd };
}

// ---------- retention rhythm (first match). retired: employee retired / location archived
export function retention(st, L, { retired = false, location = false } = {}) {
  const r = L.retention;
  if (retired) return location ? 'Shelved' : 'Retired';
  if (!st.days) return null;
  const hi = ratedHighly(st, L), since = st.since;
  if (st.days < 2) return since <= r.freshDays ? 'Fresh Discovery' : hi ? 'Forgotten Gem' : 'Passing Through';
  const ratio = st.gapMed ? since / st.gapMed : Infinity;
  if (ratio > r.driftRatio && since >= r.driftMinDays) return hi ? 'Forgotten Gem' : 'Drifted';
  if (st.days >= r.regularDays && (st.valueMean ?? Infinity) < r.guiltyValue && hi) return 'Guilty Pleasure';
  if (st.days >= r.regularDays && st.gapMed <= r.homeGap) return 'Feels Like Home';
  return 'Steady Orbit';
}

// ---------- diversity (locations): visits with a known employee
export function diversity(visits, L) {
  const d = L.diversity;
  const known = visits.filter(v => has(v.employeeId));
  const count = new Map();
  for (const v of known) count.set(v.employeeId, (count.get(v.employeeId) || 0) + 1);
  const n = known.length, unique = count.size, share = n ? Math.max(...count.values()) / n : 0;
  const out = { n, unique, share, total: visits.length };
  if (visits.length === 1 || n === 1) return { ...out, label: 'First-Timer Spot' };
  if (!n) return { ...out, label: null };
  if (unique === 1) return { ...out, label: 'Solo Sanctuary' };
  if (n < 3) return { ...out, label: null };
  if (share >= d.starShare) return { ...out, label: 'Star-Dependent Hub' };
  if (unique / n >= d.rotating) return { ...out, label: 'Rotating Boutique' };
  return { ...out, label: 'Safe Haven' };
}

// ---------- staff to watch (locations with 4+ visits and 2+ current staff)
// isRetired: id → boolean. Returns null when the location does not qualify.
export function staffToWatch(visits, isRetired, L) {
  const w = L.staff;
  const by = new Map();
  for (const v of visits) if (has(v.employeeId) && !isRetired(v.employeeId)) { if (!by.has(v.employeeId)) by.set(v.employeeId, []); by.get(v.employeeId).push(v); }
  if (visits.length < w.minVisits || by.size < w.minStaff) return null;
  const S = [...by.entries()].map(([id, x]) => {
    const vals = x.map(v => v.value).filter(has), rt = x.map(v => v.rating).filter(has), ss = x.map(v => v.S).filter(has);
    return { id, n: x.length, value: vals.length ? mean(vals) : null, rating: rt.length ? mean(rt) : null, last: x.map(v => v.date).sort().pop(),
      ome: x.some(v => has(v.ome)) ? mean(x.map(v => v.ome).filter(has)) : null, ohim: x.some(v => has(v.ohim)) ? mean(x.map(v => v.ohim).filter(has)) : null, S: ss.length ? median(ss) : null };
  });
  const one = s => (s.n < 2 ? 1 : 0);
  let anchor = [...S].sort((a, b) => b.n - a.n || (b.last || '').localeCompare(a.last || ''))[0];
  if (anchor.n < w.anchorMin) anchor = null;
  const two = S.filter(s => s.n >= w.mvpMin && has(s.value));
  const mvp = two.length >= 2 ? [...two].sort((a, b) => b.value - a.value)[0] : null;
  const wv = S.filter(s => has(s.rating) && s.rating >= L.ratedHighly && has(s.value) && s.value < w.wvpValue).sort((a, b) => one(a) - one(b) || a.value - b.value);
  const wn = S.filter(s => (has(s.rating) && s.rating < w.warnRating) || (has(s.value) && s.value < w.warnValue)).sort((a, b) => one(a) - one(b) || (a.rating ?? 0) - (b.rating ?? 0));
  const top = S.filter(s => has(s.rating)).sort((a, b) => one(a) - one(b) || b.rating - a.rating).slice(0, w.top);
  return { anchor: anchor && { ...anchor, share: anchor.n / visits.length }, mvp, wvp: wv[0] || null, warning: wn[0] || null, top, staff: S.length };
}

// ---------- codes per visit from given levels (Sweet Spot; Performance cell)
export function levelOf(rules) {
  const m = new Map();
  for (const r of rules) for (const c of r.codes) m.set(`${r.system}|${c}`, r.level);
  return (sys, c) => m.get(`${sys}|${c}`) ?? 0;
}
export function codesAtLevels(raw, rules, levels) {
  const lv = levelOf(rules), out = new Set();
  for (const [sys, list] of [['Ome', raw.omeCodes || []], ['Ohim', raw.ohimCodes || []]]) for (const c of list) if (levels.includes(lv(sys, c))) out.add(c);
  return out.size;
}
// Performance: the most frequent codes in one system across visits, highest levels first, bonus level excluded
export function topCodes(raws, rules, sys, n, bonusLevel) {
  const lv = levelOf(rules), cnt = new Map();
  for (const r of raws) for (const c of (sys === 'Ome' ? r.omeCodes : r.ohimCodes) || []) { const l = lv(sys, c); if (l && l !== bonusLevel) cnt.set(c, (cnt.get(c) || 0) + 1); }
  return [...cnt.entries()].sort((a, b) => lv(sys, b[0]) - lv(sys, a[0]) || b[1] - a[1]).slice(0, n).map(([c]) => c);
}

// ---------- kind group of an employee (Mù vs XB with FT, as long as FT shares XB's group)
export const groupOfStats = (st, s) => {
  const g = {};
  for (const [k, n] of Object.entries(st.kinds)) { const gr = groupOf(s, k); g[gr] = (g[gr] || 0) + n; }
  return Object.entries(g).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};

// ---------- Home recommendations (employees). Each list is ranked; the Home shows the top N per group.
// employees: records; enriched: all logged visits (computeAll); rawById: id → stored visit (codes);
// reessayer: id → { active }; asOf: today (ISO)
export function recommendations({ employees, enriched, rawById, rules, settings, reessayer, asOf }) {
  const L = settings.labels, R = L.recs;
  const byEmp = new Map();
  for (const v of enriched) if (has(v.employeeId)) { if (!byEmp.has(v.employeeId)) byEmp.set(v.employeeId, []); byEmp.get(v.employeeId).push(v); }
  const out = { bestValue: [], bestLately: [], overdue: [], sweetSpot: [], unvisited: [] };
  for (const e of employees) {
    if (e.retired) continue;
    const vs = byEmp.get(e.id) || [];
    if (!vs.length) { out.unvisited.push({ id: e.id, group: null, never: true, sortKey: [0, 0] }); continue; }
    const st = profileStats(vs, asOf), group = groupOfStats(st, settings), r = st.ratingMean ?? 0, hi = r >= L.ratedHighly;
    const ree = !!reessayer?.(e.id)?.active;
    const base = { id: e.id, group, rating: st.ratingMean, value: st.valueMean, n: st.n, since: st.since, reessayer: ree };
    // Best Value: over all his visits; and lately, only those doing better than their own average
    const vals = st.visits.map(v => v.value).filter(has), bv = R.bestValue, good = x => has(x) && x >= bv.value && r >= bv.rating;
    if (st.n >= bv.minVisits && good(st.valueMean)) out.bestValue.push({ ...base, sortKey: [st.valueMean] });
    if (vals.length > bv.lately) { const lv = mean(vals.slice(-bv.lately)); if (good(lv) && lv >= st.valueMean + 0.05) out.bestLately.push({ ...base, lately: lv, sortKey: [lv] }); }
    // Overdue
    const o = R.overdue;
    const gap = st.days >= 2 ? st.gapMed : ree ? o.singleGap : null;
    if (has(gap) && (st.days >= 2 ? (hi || ree) : ree) && st.since >= o.ratio * gap && st.since >= o.minDays && st.since <= o.maxDays)
      out.overdue.push({ ...base, gap, ratio: st.since / gap, sortKey: [ree ? 1 : 0, st.since / gap] });
    // Sweet Spot: rich sessions, without the heaviest top tags and with the lighter ones in fewer than half
    if (st.n >= R.sweet.minVisits && hi) {
      if (byTags(settings)) {
        const w = st.visits.slice(-R.sweet.last), tags = w.map(v => tagsOf(rawById.get(v.id) || {}, settings)), m = mean(tags.map(t => t.filter(x => x.good).length));
        const heavy = tags.some(t => t.some(x => x.top === 2)), light = tags.filter(t => t.some(x => x.top === 1)).length / w.length;
        const avg = key => { const a = w.map(v => v[key]).filter(has); return a.length ? mean(a) : null; };
        if (m >= R.sweet.codes && !heavy && light < R.sweet.topShare) out.sweetSpot.push({ ...base, codes: m, ome: avg('ome'), ohim: avg('ohim'), sortKey: [r] });
      } else {
        const m = mean(st.visits.map(v => codesAtLevels(rawById.get(v.id) || {}, rules, R.sweet.levels)));
        if (m >= R.sweet.codes) out.sweetSpot.push({ ...base, codes: m, sortKey: [m, r] });
      }
    }
    // Unvisited: then people seen once, rated highly, some time ago
    if (st.n === 1 && r >= L.ratedHighly && st.since >= R.unvisited.minDays) out.unvisited.push({ ...base, sortKey: [-1, r] });
  }
  const cmp = (a, b) => { for (let i = 0; i < a.sortKey.length; i++) if (a.sortKey[i] !== b.sortKey[i]) return b.sortKey[i] - a.sortKey[i]; return 0; };
  for (const k of Object.keys(out)) out[k].sort(cmp);
  return out;
}
export const REC_CATEGORIES = [['bestValue', 'Best Value'], ['overdue', 'Overdue'], ['sweetSpot', 'Sweet Spot'], ['unvisited', 'Unvisited']];

// ---------- everything a profile shows that is worked out from its visits
export function employeeProfile(emp, enriched, { settings, asOf, reessayer, rules, rawById, allEnriched }) {
  const L = settings.labels;
  const vs = enriched.filter(v => v.employeeId === emp.id);
  const st = profileStats(vs, asOf);
  const recTip = profileRecommendedTip(st.visits, settings);
  // Peer (TIER) tip at his usual service and looks, 90 minutes
  const h = st.visits.filter(v => has(v.S)).slice(-settings.pastWindow);
  const tier = h.length ? tierTip(allEnriched, { S: median(h.map(v => v.S)), E: h[h.length - 1].E, kind: st.mainKind, duration: 90 }, settings) : null;
  // Feel gap: mean of rating − suggested rating (live, without history blend) once enough visits are rated
  const fg = st.visits.filter(v => has(v.rating) && has(v.ome) && has(v.ohim)).map(v => v.rating - suggestedRating(v.ome, v.ohim, [], settings));
  const raws = st.visits.map(v => rawById.get(v.id) || {});
  const latestHighlight = [...raws].reverse().find(r => has(r.highlights?.trim?.() ?? r.highlights))?.highlights ?? null;
  return {
    stats: st, recTip, tier, feelGap: fg.length >= L.feelGapMin ? mean(fg) : null,
    generosity: generosity(st, L), consistency: consistency(st, L), retention: retention(st, L, { retired: !!emp.retired }),
    reessayer: reessayer?.(emp.id) ?? null, group: groupOfStats(st, settings),
    performance: { ome: topCodes(raws, rules, 'Ome', 6, settings.scoring.bonusLevel), ohim: topCodes(raws, rules, 'Ohim', 6, settings.scoring.bonusLevel), highlight: latestHighlight },
    latest: st.visits[st.visits.length - 1] || null,
  };
}
export function locationProfile(loc, enriched, { settings, asOf, isRetired }) {
  const L = settings.labels;
  const vs = enriched.filter(v => v.locationId === loc.id);
  const st = profileStats(vs, asOf);
  return {
    stats: st, generosity: generosity(st, L), consistency: consistency(st, L), retention: retention(st, L, { retired: !!loc.archived, location: true }),
    diversity: diversity(st.visits, L), staff: staffToWatch(st.visits, isRetired, L),
  };
}
// Above average (underlined): compare with the mean of the same figure across profiles
export function averageOf(xs) { const a = xs.filter(has); return a.length ? mean(a) : null; }
