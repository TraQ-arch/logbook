// Short lines about recent visits (Olivier, 26 Dec): LATELY on the cards, and the two lines over the trend graphs.
// Pure functions on enriched visits, oldest first. Each returns '' when there is nothing to say.
import { mean } from './stats.js';

const has = x => x !== null && x !== undefined && x !== '';
const d1 = x => (Math.round(x * 10) / 10).toFixed(1);
const k = x => Math.round(x / 1000) + 'k';
const per90 = (x, d) => (x * 90) / (d || 90);
const sd = xs => { const m = mean(xs); return Math.sqrt(mean(xs.map(x => (x - m) ** 2))); };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const shortDate = d => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
export const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const word = n => WORDS[n] ?? String(n);
export const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// ---------- Consistency: his (or the place's) recent ratings, tips and Value ----------
export function latelyRatings(visits, { person = true } = {}) {
  const vs = visits.filter(v => has(v.rating)), n = vs.length;
  if (n < 3) return '';
  const last = vs.slice(-2), before = vs.slice(0, -2);
  const vals = xs => xs.map(v => v.value).filter(has);
  const tips = vs.map(v => (has(v.tip) ? Math.round(per90(v.tip, v.duration) / 1000) : null));
  // The same tip almost every time, whatever the rating
  if (person && n >= 5 && sd(vs.map(v => v.rating)) > 0.6) {
    const c = new Map(); for (const t of tips) if (has(t)) c.set(t, (c.get(t) || 0) + 1);
    const [t, m] = [...c.entries()].sort((a, b) => b[1] - a[1])[0] || [];
    if (m / n >= 0.8) {
      const odd = vs.filter((_, i) => tips[i] !== t), best = Math.max(...vals(vs), -1);
      const extra = odd.length === 1 && has(odd[0].tip) && odd[0].tip < t * 1000 && odd[0].value === best ? ` The one ${k(odd[0].tip)} tip gave his best Value.` : '';
      return m === n ? `${t}k every time, whatever the rating.` : `${t}k on ${m} of ${n} visits, whatever the rating.${extra}`;
    }
  }
  const mb = mean(before.map(v => v.rating)), ml = mean(last.map(v => v.rating));
  const prev = before[before.length - 1], dt = person && has(prev?.tip) && last.every(v => has(v.tip)) ? mean(last.map(v => per90(v.tip, v.duration))) - per90(prev.tip, prev.duration) : null;
  const vb = vals(before), vl = vals(last), dv = vb.length && vl.length ? mean(vl) - mean(vb) : null;
  for (const s of [-1, 1]) {
    if (!(last.every(v => s * (v.rating - mb) > 0.3) && s * (ml - mb) >= 0.8)) continue;
    let tail = '';
    if (has(dt) && has(dv)) {
      const moved = Math.abs(dt) >= 25000 ? (dt < 0 ? `You cut the tip by ${k(-dt)}` : `You raised the tip by ${k(dt)}`) : 'Same tip';
      const val = Math.abs(dv) < 0.5 ? 'Value held' : dv > 0 ? 'Value rose' : 'Value fell';
      tail = ` ${moved} and ${val}.`;
    }
    return `Last two ratings ${s < 0 ? 'lower' : 'higher'} (${d1(last[0].rating)}, then ${d1(last[1].rating)}).${tail}`;
  }
  const S3 = vs.slice(-3);
  if (person && S3.every(v => has(v.S))) {
    const [a, b, c] = S3.map(v => v.S);
    for (const s of [1, -1]) if (s * (b - a) >= 0.3 && s * (c - b) >= 0.3) {
      const same = S3.slice(1).every(v => has(v.tip) && Math.abs(per90(v.tip, v.duration) - per90(S3[0].tip || 0, S3[0].duration)) < 25000);
      const v = S3[2].value;
      return `Service ${s > 0 ? 'up' : 'down'} on his last two visits${same && has(v) ? `; same tip, so Value ${s > 0 ? 'rose' : 'fell'} to ${d1(v)}` : ''}.`;
    }
  }
  if (n >= 8) {
    const a = sd(vs.slice(-4).map(v => v.rating)), b = sd(vs.slice(0, -4).map(v => v.rating));
    if (b > 0.8 && a <= 0.6 * b) return `Steadier lately: ± ${d1(a)} over the last four, ± ${d1(b)} before.`;
    if (a > 0.8 && a >= 1.6 * b) return `Less steady lately: ± ${d1(a)} over the last four, ± ${d1(b)} before.`;
  }
  if (has(dv) && Math.abs(dv) >= 0.5) return `Value ${dv > 0 ? 'up' : 'down'} on the last two visits: ${d1(mean(vl))}, against ${d1(mean(vb))} before.`;
  return 'The last two visits were like the others.';
}

// ---------- Value: this visit against the ones just before it ----------
// before: his earlier visits; f: this visit's figures ({ value, S, tip, duration })
export function latelyValue(f, before) {
  const b = before.filter(v => has(v.value));
  if (!has(f.value)) return '';
  if (!before.length) return 'First visit with him.';
  if (!b.length) return '';
  const p = b[b.length - 1], dv = f.value - p.value, from = `from ${d1(p.value)} to ${d1(f.value)}`;
  const three = [...b.slice(-2), f];
  if (three.length === 3 && three.every(v => has(v.tip) && v.duration === f.duration) && three[0].tip < three[1].tip && three[1].tip < three[2].tip && Math.max(...three.map(v => v.S)) - Math.min(...three.map(v => v.S)) < 0.6)
    return `Same service since ${MONTHS[Number(three[0].date.slice(5, 7)) - 1]}; the tip went ${three.map(v => k(v.tip)).join(', ')}.`;
  if (p.duration !== f.duration && has(p.tip)) return `Last time ${k(p.tip)} for ${p.duration} min. ${Math.abs(dv) < 0.3 ? 'Value about the same' : `Value ${dv > 0 ? 'up' : 'down'}, ${from}`}.`;
  const dt = has(f.tip) && has(p.tip) ? f.tip - p.tip : 0, dS = (f.S ?? 0) - (p.S ?? 0);
  const tip = Math.abs(dt) < 15000 ? 'the same tip' : dt > 0 ? `a tip ${k(dt)} higher` : `a tip ${k(-dt)} lower`;
  const service = Math.abs(dS) < 0.3 ? 'Same service' : dS > 0 ? 'Better service' : 'Weaker service';
  if (Math.abs(dv) < 0.3) return Math.abs(dt) < 15000 && Math.abs(dS) < 0.3 ? 'Much like last time.' : `${service} for ${tip} than last time; Value held.`.replace('the same tip than', 'the same tip as');
  return `${service} for ${tip} than last time: Value ${dv > 0 ? 'up' : 'down'}, ${from}.`.replace('the same tip than', 'the same tip as');
}

// ---------- Generosity: the last tips against fair ----------
export function latelyTips(visits) {
  const r = visits.filter(v => has(v.tip) && v.live > 0).map(v => v.tip / v.live);
  if (r.length < 4) return '';
  const a = mean(r.slice(-2)), b = mean(r.slice(0, -2)), f = x => x.toFixed(2) + '×';
  if (Math.abs(a - b) < 0.08) return `The last two tips are like the others: ${f(a)} fair.`;
  return `The last two tips ran ${f(a)} fair, against ${f(b)} before: ${Math.abs(a - 1) < Math.abs(b - 1) ? 'closer to fair' : 'further from fair'}.`;
}

// ---------- Retention: the rhythm and when the next visit falls ----------
export function latelyRhythm(st, addDays) {
  if (!has(st.gapMed) || !st.last) return '';
  const g = Math.round(st.gapMed), late = st.since - g;
  if (late > 0) return `At the usual rhythm, the next visit fell ${late} day${late === 1 ? '' : 's'} ago.`;
  return `At the usual rhythm, the next visit falls around ${shortDate(addDays(st.last, g))}.`;
}

// ---------- Diversity: who was there on the last visits ----------
export function latelyPeople(visits, n = 5) {
  const kn = visits.filter(v => has(v.employeeId));
  if (kn.length < n + 1) return '';
  const last = kn.slice(-n), seen = new Set(kn.slice(0, -n).map(v => v.employeeId)), ids = new Set(last.map(v => v.employeeId));
  const fresh = [...ids].filter(x => !seen.has(x)).length;
  return `Last ${word(n)} visits: ${ids.size === 1 ? 'one person' : word(ids.size) + ' people'}, ${fresh ? word(fresh) + ' new' : 'nobody new'}.`;
}

// ---------- The two lines over the trend graphs ----------
const METRICS = [['rating', 'rating'], ['value', 'Value'], ['ome', 'Ome'], ['ohim', 'Ohim']];
const cap = s => s[0].toUpperCase() + s.slice(1);
export function trendLast(visits, his = 'his') {
  const [p, v] = visits.slice(-2);
  if (!v) return '';
  const ds = METRICS.filter(([key]) => has(p[key]) && has(v[key])).map(([key, w]) => [w, v[key] - p[key]]);
  const up = ds.filter(x => x[1] >= 0.3), down = ds.filter(x => x[1] <= -0.3);
  if (!ds.length) return '';
  if (ds.length === 4 && up.length === 4) return `Up on all four in ${his} last visit.`;
  if (ds.length === 4 && down.length === 4) return `Down on all four in ${his} last visit.`;
  const list = xs => xs.map(x => x[0]).join(xs.length > 2 ? ', ' : ' and ');
  if (!up.length && !down.length) return 'Last visit much like the one before.';
  return `Last visit: ${[up.length && `${list(up)} up`, down.length && `${list(down)} down`].filter(Boolean).join(', ')}.`;
}
export function trendRecent(visits) {
  const n = visits.length;
  if (n < 3) return '';
  const recent = n >= 5 ? visits.slice(-3) : visits.slice(-1), before = n >= 5 ? visits.slice(0, -3) : visits.slice(0, 1);
  const m = (vs, key) => { const a = vs.map(v => v[key]).filter(has); return a.length ? mean(a) : null; };
  const ds = METRICS.map(([key, w]) => [w, has(m(recent, key)) && has(m(before, key)) ? m(recent, key) - m(before, key) : 0]).filter(x => Math.abs(x[1]) >= 0.4).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
  const lead = n >= 5 ? 'Last three against before' : 'Since the first visit';
  return ds.length ? `${lead}: ${ds.map(([w, d]) => `${w} ${d > 0 ? 'up' : 'down'} ${d1(Math.abs(d))}`).join(', ')}.` : `${lead}: no real change.`;
}
export { cap };
