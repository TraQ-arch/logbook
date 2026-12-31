<script>
  import { openGloss, allowanceGloss } from './glossary.svelte.js';
  // Insights (artboard 25): weekly line, spend and pacing, tipping calibration, XB allowance, quality vs spend,
  // records and milestones. Everything is worked out from the logged visits (engine/insights.js).
  import { onMount } from 'svelte';
  import { db } from '../data/db.js';
  import { data, empName, locName } from './store.svelte.js';
  import { todayISO, payPeriod } from '../engine/everyday.js';
  import { cycleSeries, pulse, weeklyLine, tagCounts, vsFairSum, qualitySpend, allowanceProgress, records, TAGS, topPace, otherHabit, usualFees } from '../engine/insights.js';
  import { byTags, feeRefAt } from '../engine/tagfair.js';
  import { feeWatch, newFeeRef } from '../engine/rules.js';
  import { word } from '../engine/lately.js';
  import { getMeta, setMeta, saveSettings } from '../data/db.js';
  import { groupOf, isBaseGroup } from '../engine/settings.js';
  import { fmt1 } from './colors.js';
  let { onOpenVisit, onSettings, onChanged = () => {} } = $props();

  const D = data(), S = D.settings, today = todayISO(S.timezone);
  const P = pulse(D.enriched, S, today), W = weeklyLine(D.enriched, today, 12);
  const C = cycleSeries(D.enriched, S, today).slice(-8);
  const T = tagCounts(D.enriched, S);
  const cur = D.enriched.filter(v => v.date >= P.start && v.date <= P.end), F = vsFairSum(cur), Fall = vsFairSum(D.enriched);
  const Q = qualitySpend(D.enriched, 40);
  const R = records(D.enriched, D.locations);
  let A = $state([]);
  // By tags: the top tags' rhythm, the habit with the other kinds, the fees and the question when most places changed theirs
  const tagged = byTags(S), TP = tagged ? topPace(D.enriched, D.rawById, S, today, 12) : null, HB = tagged ? otherHabit(D.enriched, S, today) : null, FE = tagged ? usualFees(D.enriched, S, today) : null, ref = feeRefAt(S, today);
  let ask = $state.raw(null), askFrom = $state(''), raise = $state(false);
  onMount(async () => {
    if (!tagged) { A = allowanceProgress(await db.settings.toArray(), S); return; }
    const w = feeWatch(D.enriched, S, today), not = await getMeta('feeNotYet');
    if (w && !(not && not.amount === w.amount && (Date.parse(today) - Date.parse(not.at)) / 86400000 < S.feeWatch.askAgainDays)) { ask = w; askFrom = w.from; }
  });
  async function newRef() { await saveSettings(newFeeRef(S, { amount: ask.amount, from: askFrom, raiseTips: raise }), `Fee reference ${Math.round(ask.amount / 1000)}k from ${askFrom}`); ask = null; onChanged(); }
  async function notYet() { await setMeta('feeNotYet', { at: today, amount: ask.amount }); ask = null; }
  const topNames = TP ? TP.since.map(x => x.code) : [], light = TP ? TP.since.filter(x => x.top === 1).map(x => x.code).join(', ') : '', heavy = TP ? TP.since.filter(x => x.top === 2).map(x => x.code).join(' or ') : '';
  const Cap = t => t[0].toUpperCase() + t.slice(1);
  const pw = TP?.perWeek == null ? '' : (r => (Math.abs(TP.perWeek - r) < 0.25 ? (r < 1 ? 'Hardly any' : `About ${word(r)} visit${r === 1 ? '' : 's'} a week`) : `${Cap(TP.perWeek < 1 ? 'less than one visit' : `${word(Math.floor(TP.perWeek))} or ${word(Math.ceil(TP.perWeek))} visits`)} a week`))(Math.round(TP.perWeek));
  const bMax = TP ? Math.max(3, ...TP.bars.map(b => b.light + b.heavy)) : 3, bH = 20, bw = 326 / Math.max(1, TP?.bars.length || 1);
  const hb = HB ? HB.months.slice(-9) : [], hMax = Math.max(1, ...hb.map(m => Math.abs(m.x))), hw = 326 / Math.max(1, hb.length), hPos = Math.max(0, ...hb.map(m => m.x)), hNeg = Math.max(0, ...hb.map(m => -m.x));
  const monOf = m => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short' }), monLong = m => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long' });
  const dayY = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const over = x => `${th(Math.abs(x))}k ${x >= 0 ? 'over' : 'under'} fair`;
  const baseName = S.baseGroup || 'base', otherName = S.kinds.filter(x => !isBaseGroup(S, groupOf(S, x.name))).map(x => x.name).join(' + ') || 'other';
  const isBase = k => !k || isBaseGroup(S, groupOf(S, k));

  const th = x => Math.round(x / 1000).toLocaleString('en-US');
  const mny = x => (x == null ? '–' : x >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : Math.round(x / 1000) + 'k');
  const sk = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + th(Math.abs(x)) + 'k';
  const day = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const wkd = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const mon = c => new Date(c.start + 'T00:00:00').toLocaleDateString('en-GB', { month: 'short' });

  // This week
  const weekName = new Date(today + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long' });
  const avg = (vs, key) => { const a = vs.map(v => v[key]).filter(x => x != null); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; };
  const wv = D.enriched.filter(v => v.date >= W.start && v.date <= W.end);
  const wm = Math.max(1, W.usual || 0, W.spent) * 1.15, wTop = Math.max(1, ...W.weeks.map(w => w.total)), CW = 326, ww = CW / Math.max(1, W.weeks.length);
  const pct = (x, m) => Math.max(0, Math.min(100, (x / m) * 100));
  // This pay cycle
  const cm = Math.max(1, P.cap || 0, P.pace || 0, P.spent), prevC = [...C].reverse().find(c => !c.current && c.per90);
  const top = Math.max(1, ...C.map(c => c.total), P.cap || 0, P.pace || 0), cw = CW / Math.max(1, C.length), cy = v => 96 - (90 * v) / top;
  const gaps = cur.filter(v => v.vsFair != null).map(v => ({ id: v.id, n: empName(D.empMap.get(v.employeeId)) || 'Unknown', x: v.vsFair, d: v.date })).sort((a, b) => Math.abs(b.x) - Math.abs(a.x));
  const gShown = gaps.length > 7 ? gaps.slice(0, 6) : gaps, gRest = gaps.slice(gShown.length), gMax = Math.max(1, ...gaps.map(g => Math.abs(g.x)));
  const overs = gaps.filter(g => g.x > 0), two = overs.slice(0, 2).reduce((a, g) => a + g.x, 0);
  const tipLine = !F.n ? '' : Math.abs(F.total) < 1000 * F.n ? `In line with fair over ${F.n} visit${F.n > 1 ? 's' : ''}.`
    : `${th(Math.abs(F.total))}k ${F.total > 0 ? 'above' : 'under'} fair in ${F.n} visit${F.n > 1 ? 's' : ''}${F.total > 0 && gaps.length > 3 && two / F.total >= 0.5 ? `; ${Math.min(100, Math.round((two / F.total) * 100))}% of it on two visits` : ''}.`;
  // All time
  const TAGCOL = { 'BELOW FLOOR': 'var(--b-C9CFD9)', LEAN: 'var(--b-9CCBA6)', FAIR: 'var(--b-DDE8CF)', GENEROUS: 'var(--b-E8DCC0)', OVERPAID: 'var(--b-DDB59C)' };
  const tsum = o => TAGS.reduce((n, t) => n + o[t], 0);
  const split = 600000, hiR = S.labels.ratedHighly, QH = 210;
  const qLo = Math.min(300000, ...Q.map(q => q.per90)) - 40000, qHi = Math.max(1000000, ...Q.map(q => q.per90)) + 50000, rLo = Math.max(0, Math.min(3, ...Q.map(q => q.rating)) - 0.3);
  const qx = p => ((p - qLo) / (qHi - qLo)) * CW, qy = r => 7 + ((10 - r) / (10 - rLo)) * (QH - 14);
  const quad = (cheap, hi) => Q.filter(q => q.per90 < split === cheap && q.rating >= hiR === hi).length, qn = { b: quad(true, true), w: quad(false, true), c: quad(true, false), m: quad(false, false) };
  const step = (n, by) => Math.max(0, Math.min(100, ((n - (Math.ceil((n + 1) / by) - 1) * by) / by) * 100));
</script>

<div class="page ins">
  <div class="head"><h1>Insights</h1><button class="gear" aria-label="Settings" onclick={onSettings}>⚙</button></div>

  {#if !D.enriched.length}<div class="none">No visit yet.</div>{:else}
  <!-- This week (Monday to Sunday) -->
  <div class="h2"><h2>This week</h2><span>{day(W.start)} – {day(W.end)}</span></div>
  <div class="box">
    {#if W.usual}<div class="say"><b>{th(Math.abs(W.usual - W.spent))}k {W.spent <= W.usual ? 'less' : 'more'}</b> than usual {W.dayIdx === 6 ? 'for a week' : 'by ' + weekName}.</div>{:else}<div class="say">{th(W.spent)}k this week.</div>{/if}
    <div class="sm">{wv.length} visit{wv.length === 1 ? '' : 's'}{#if wv.length}{' · '}rating {fmt1(avg(wv, 'rating'))} · Value {fmt1(avg(wv, 'value'))}{/if}</div>
    {#if W.usual}<div class="bl"><b>{mny(W.spent)}</b><span style="right:{100 - pct(W.usual, wm)}%">usual {W.dayIdx === 6 ? '' : 'by ' + weekName + ' '}{mny(W.usual)}</span></div>
      <div class="br"><i style="width:{pct(W.spent, wm)}%"></i><u style="left:{pct(W.usual, wm)}%"></u></div>{/if}
    <div class="cap">LAST {W.weeks.length} WEEKS</div>
    <svg viewBox="0 0 {CW} 82" role="img" aria-label="Spending per week">
      {#each W.weeks as w, i}<rect x={i * ww + 2} y={64 - (60 * w.total) / wTop} width={ww - 4} height={Math.max(1, (60 * w.total) / wTop)} rx="4" fill={w.current ? 'var(--b-8A95A1)' : 'var(--b-DADAD9)'} />{/each}
      {#if W.weekAvg}<line x1="0" x2={CW} y1={64 - (60 * W.weekAvg) / wTop} y2={64 - (60 * W.weekAvg) / wTop} stroke="var(--f-8C98A8)" stroke-dasharray="3 3" /><text x={CW / 2} y="79" text-anchor="middle">dashed: average week {mny(W.weekAvg)}</text>{/if}
      <text x="0" y="79">{day(W.weeks[0].start)}</text><text x={CW} y="79" text-anchor="end">now</text>
    </svg>
  </div>

  {#if TP?.since.length}
  <div class="box">
    <div class="since"><span class="sm">days since the last</span><span class="sm">Ome</span><span class="sm">Ohim</span>
      {#each TP.since as x}<span>{x.code}</span><b>{x.ome ?? '–'}</b><b>{x.ohim ?? '–'}</b>{/each}</div>
  </div>
  {/if}

  <!-- This pay cycle -->
  <div class="h2"><h2>This pay cycle</h2><span>{day(P.start)} – {day(P.end)}</span></div>
  <div class="box">
    {#if P.cap}<div class="say">{P.spent > P.cap ? 'Over the cap by ' : 'On pace: '}<b>{P.spent > P.cap ? mny(P.spent - P.cap) : mny(Math.abs(P.cap - P.pace)) + (P.pace > P.cap ? ' over the cap' : ' under the cap')}</b>.</div>{:else}<div class="say">Heading for <b>{mny(P.pace)}</b>. <button class="lnk" onclick={onSettings}>set a cap</button></div>{/if}
    <div class="sm">{P.count} visit{P.count === 1 ? '' : 's'}{#if P.per90}{' · '}{th(P.per90)}k per 90{#if prevC}, {P.per90 > prevC.per90 ? 'up' : 'down'} from {th(prevC.per90)}k last cycle{/if}{/if}{#if P.otherShare != null}{' · '}{otherName} {Math.round(P.otherShare * 100)}%{/if}</div>
    <div class="bl"><b>{mny(P.spent)} spent</b>{#if pct(P.pace, cm) > 55 && pct(P.pace, cm) < 80}<span style="right:{100 - pct(P.pace, cm)}%">heading for {mny(P.pace)}</span>{/if}{#if P.cap}<span class="cp" style="right:0">cap {mny(P.cap)}</span>{/if}</div>
    <div class="br"><em style="width:{pct(P.pace, cm)}%"></em><i style="width:{pct(P.spent, cm)}%"></i><u class="thin" style="left:{P.elapsed * 100}%"></u></div>
    <div class="bn"><span style="left:{Math.max(18, Math.min(82, P.elapsed * 100))}%">today, day {P.day} of {P.len}</span></div>
    <div class="cap">LAST {C.length} CYCLES · M</div>
    <svg viewBox="0 0 {CW} 114" role="img" aria-label="Spending per pay cycle">
      {#each C as c, i}{@const h = 96 - cy(c.total)}
        {#if c.current && P.pace > c.total}<rect x={i * cw + 5} y={cy(P.pace)} width={cw - 10} height={96 - cy(P.pace)} rx="5" fill="none" stroke="var(--b-A3A9B0)" stroke-width="1.3" stroke-dasharray="3 3" />{/if}
        {#if c.total}<rect x={i * cw + 5} y={cy(c.total)} width={cw - 10} height={h} rx="5" fill={c.current ? 'var(--b-8A95A1)' : 'var(--b-DADAD9)'} /><text class="v" x={i * cw + cw / 2} y={h > 22 ? cy(c.total) + 15 : cy(c.total) - 4} text-anchor="middle" style:fill={c.current && h > 22 ? 'var(--f-FFFFFF)' : 'var(--f-56606B)'}>{(c.total / 1e6).toFixed(1)}</text>{/if}
        <text x={i * cw + cw / 2} y="111" text-anchor="middle">{mon(c)}</text>{/each}
      {#if P.cap}<rect x="0" y={cy(P.cap) - 0.5} width={CW} height="1.3" fill="var(--b-C49272)" />{/if}
    </svg>
    {#if gaps.length}
      <div class="cap">TIPS AGAINST FAIR</div>
      <div class="ln">{tipLine}</div>
      <div class="gp">{#each gShown as g (g.id)}<button onclick={() => onOpenVisit(g.id)}><span class="en">{g.n}</span><span class="gb"><i style="width:{Math.max(1.5, (Math.abs(g.x) / gMax) * 74)}%;background:{g.x > 60000 ? 'var(--b-C49272)' : g.x > 0 ? 'var(--b-D8CDB3)' : 'var(--b-93B79E)'}"></i><b>{sk(g.x)}</b></span></button>{/each}
        {#if gRest.length}<div class="sm">and {gRest.length} more: {sk(gRest.reduce((a, g) => a + g.x, 0))}</div>{/if}</div>
    {/if}
  </div>

  {#if TP?.since.length && TP.perWeek != null}
  <div class="box">
    <div class="say">{pw} with {topNames.join(', ').replace(/, ([^,]*)$/, ' or $1')}. {TP.week ? Cap(word(TP.week)) : 'None'} this week.</div>
    <div class="cap">LAST {TP.bars.length} WEEKS</div>
    <svg viewBox="0 0 326 {bMax * bH + 20}" role="img" aria-label="Visits with {topNames.join(', ')}, week by week">
      {#each TP.bars as b, i}{#each Array(b.light + b.heavy) as _, j}<rect x={i * bw} y={(bMax - j - 1) * bH + 2} width={Math.max(3, bw - 5)} height={bH - 3} rx="4" fill={j < b.heavy ? 'var(--b-B9A3B4)' : 'var(--b-D9CBD5)'} />{/each}{/each}
      <rect x="0" y={bMax * bH + 1} width="326" height="1" fill="var(--b-CFC8BE)" /><text x="0" y={bMax * bH + 16}>{day(TP.bars[0].start)}</text><text x="326" y={bMax * bH + 16} text-anchor="end">now</text>
    </svg>
    <div class="lg"><span><i style="background:var(--b-D9CBD5)"></i>visits with {light}</span><span><i style="background:var(--b-B9A3B4)"></i>with {heavy}</span></div>
    {#if TP.back.nHeavy >= 3 && TP.back.other != null}<div class="ln top">After {heavy} you wait about {Math.round(TP.back.heavy)} days before seeing him again ({TP.back.nHeavy} times so far). After other visits, about {Math.round(TP.back.other)}.</div>{/if}
  </div>
  {/if}

  <!-- All time -->
  <div class="h2"><h2>All time</h2><span>{R.first ? 'since ' + day(R.first) : ''}</span></div>
  <div class="box">
    <div class="say">{#if tsum(T.other)}{otherName}: <b>{T.other.OVERPAID} of {tsum(T.other)}</b> tips overpaid.{' '}{/if}{#if tsum(T.base)}{baseName}: {T.base.OVERPAID} of {tsum(T.base)}.{/if}</div>
    {#each A as a}<button class="sm al" onclick={() => openGloss(allowanceGloss(a.group, baseName))}>{a.group} allowance {mny(a.now)}{a.now < a.start ? `, from ${mny(a.start)}` : ''}; the goal is 0.</button>{/each}
    {#each [[baseName, T.base], [otherName, T.other]] as [nm, o]}
      {@const t = tsum(o)}
      {#if t}<div class="trow"><span>{nm}</span><div class="tb">{#each TAGS as g}{#if o[g]}<div class:ov={g === 'OVERPAID'} style="flex:{o[g]} 0 0;background:{TAGCOL[g]}">{o[g] / t > 0.05 ? o[g] : ''}</div>{/if}{/each}</div></div>{/if}
    {/each}
    <div class="lg">{#each TAGS as g}<span><i style="background:{TAGCOL[g]}"></i>{g.toLowerCase()}</span>{/each}</div>
  </div>

  {#if hb.length >= 2 && HB.now != null}
  <div class="box">
    <div class="cap nt">{otherName} HABIT</div>
    <div class="say">In {otherName} you usually tip <b>{over(HB.now)}</b>.{#if HB.before != null}{' '}Before {monLong(HB.from)}, {over(HB.before)}.{/if}</div>
    <svg style="margin-top:14px" viewBox="0 0 326 {(hPos + hNeg) / hMax * 72 + 36}" role="img" aria-label="Tip over fair, month by month">
      {#each hb as m, i}{@const z = hPos / hMax * 72 + 16}{@const h = Math.abs(m.x) / hMax * 72}<rect x={i * hw} y={m.x >= 0 ? z - h : z} width={hw - 7} height={Math.max(1, h)} rx="4" fill={i === hb.length - 1 ? 'var(--b-B08F95)' : 'var(--b-D3C0C3)'} /><text class="v" x={i * hw + (hw - 7) / 2} y={m.x >= 0 ? z - h - 4 : z - 4} text-anchor="middle">{Math.round(m.x / 1000)}</text><text x={i * hw + (hw - 7) / 2} y={(hPos + hNeg) / hMax * 72 + 32} text-anchor="middle">{monOf(m.m)}</text>{/each}
    </svg>
    <div class="sm">k over the fair tip, usual visit of the month, 90 minutes</div>
  </div>
  {/if}

  {#if FE}
  <div class="box">
    <div class="cap nt">FEES</div>
    <div class="fees"><span class="sm">usual fee, 90 minutes</span><span class="sm">{baseName}</span><span class="sm">{otherName}</span>
      <span>before</span><b>{mny(FE.base.before)}</b><b>{mny(FE.other.before)}</b><span>last 3 months</span><b>{mny(FE.base.now)}</b><b>{mny(FE.other.now)}</b></div>
    <div class="sm" style="margin-top:8px">Value compares each fee with {mny(ref.amount)}{ref.from ? `, since ${dayY(ref.from)}` : ''}.</div>
  </div>
  {#if ask}
  <div class="box ask">
    <div class="say">{ask.moved} of the {ask.places} {baseName} places you go to have changed their fee: usually {mny(ask.amount)} now. Make it the new reference?</div>
    <label class="af">from <input type="date" bind:value={askFrom} max={today} /></label>
    <label class="af"><input type="checkbox" bind:checked={raise} /> move the fair tips by the same share, from that date</label>
    <div class="sm">Earlier visits keep {mny(ask.was)} and their Value.</div>
    <div class="ab"><button class="pill" disabled={!askFrom} onclick={newRef}>yes</button><button class="pill ghost" onclick={notYet}>not yet</button></div>
  </div>
  {/if}
  {/if}

  {#if Q.length >= 5}
  <div class="box">
    <div class="say">{qn.b + qn.w} of your last {Q.length} visits were rated {hiR} or more.</div>
    <div class="sm">{qn.b} of them for less than {th(split)}k per 90.</div>
    <div class="qr"><span><b>{qn.b}</b> bargains</span><span><b>{qn.w}</b> worth it</span></div>
    <svg viewBox="0 0 {CW} {QH}" role="img" aria-label="Rating against cost per 90 minutes">
      <rect x="0" y="0" width={qx(split) - 1} height={qy(hiR) - 1} rx="10" fill="var(--b-DDE8DC)" /><rect x={qx(split) + 1} y="0" width={CW - qx(split) - 1} height={qy(hiR) - 1} rx="10" fill="var(--b-F0EBDD)" />
      <rect x="0" y={qy(hiR) + 1} width={qx(split) - 1} height={QH - qy(hiR) - 1} rx="10" fill="var(--b-ECE8E4)" /><rect x={qx(split) + 1} y={qy(hiR) + 1} width={CW - qx(split) - 1} height={QH - qy(hiR) - 1} rx="10" fill="var(--b-F0DDD6)" />
      {#each Q as q}<circle cx={qx(q.per90)} cy={qy(q.rating)} r="5" fill={isBase(q.kind) ? 'var(--b-9CA4AC)' : 'var(--b-C49DA3)'} fill-opacity=".85" stroke="var(--b-F3F1EF)" role="button" tabindex="-1" aria-label="Open visit" onclick={() => onOpenVisit(q.id)} onkeydown={() => {}} />{/each}
    </svg>
    <div class="qr b"><span><b>{qn.c}</b> cheap misses</span><small style="left:{(qx(split) / CW) * 100}%">{th(split)}k</small><span><b>{qn.m}</b> costly misses</span></div>
    <div class="lg"><span><i style="background:var(--b-9CA4AC);border-radius:50%"></i>{baseName}</span><span><i style="background:var(--b-C49DA3);border-radius:50%"></i>{otherName}</span></div>
  </div>
  {/if}

  <div class="box">
    <div class="g4">{#each [[R.visits, 'visits'], [R.people, 'people'], [R.places, 'places'], [R.wards, 'wards']] as [n, t]}<div><div class="b34">{n}</div><div class="sm">{t}</div></div>{/each}</div>
    <div class="br slim"><i style="width:{step(R.visits, 50)}%"></i></div>
    <div class="qr f"><span>{R.next.visits - R.visits} visits to {R.next.visits}</span><span>{R.next.wards - R.wards} ward{R.next.wards - R.wards === 1 ? '' : 's'} to {R.next.wards}</span></div>
    <div class="rec">
      {#if R.best}<button onclick={() => onOpenVisit(R.best.id)}>Best rating <b>{fmt1(R.best.rating)}</b> · <span class="en">{empName(D.empMap.get(R.best.employeeId)) || 'Unknown'}</span> · {day(R.best.date)}</button>{/if}
      {#each R.cheapGreat as c, i}<button onclick={() => onOpenVisit(c.id)}>{i ? 'Then' : 'Cheapest great visit'} <b>{mny(c.per90)}</b> per 90 · <span class="en">{empName(D.empMap.get(c.employeeId)) || 'Unknown'}</span> · {day(c.date)}</button>{/each}
    </div>
  </div>
  {/if}
</div>

<style>
  .ins .head { align-items: center; margin-bottom: 0; }
  .gear { font-size: 18px; width: 36px; height: 36px; color: var(--text2); }
  .none { color: var(--f-9AA1A8); font-size: 13px; margin-top: 20px; }
  .h2 { display: flex; justify-content: space-between; align-items: baseline; margin: 26px 0 10px; } .h2 h2 { margin: 0; font-size: 19px; font-weight: 400; letter-spacing: 0.03em; text-transform: uppercase; color: var(--f-8C98A8); } .h2 span { font-size: 13px; color: var(--f-767E88); }
  .box { background: var(--b-F3F1EF); border-radius: 18px; padding: 16px; } .box + .box { margin-top: 12px; }
  .say { font-size: 19px; line-height: 25px; color: var(--f-56606B); } .say b { font-weight: 500; }
  .sm { font-size: 14px; line-height: 19px; color: var(--f-767E88); margin-top: 3px; } .al { padding: 0; text-align: left; display: block; min-height: 24px; }
  .lnk { font-size: 14px; color: var(--f-7A838D); text-decoration: underline; padding: 4px 0; }
  .bl { position: relative; height: 18px; margin-top: 14px; font-size: 14px; color: var(--f-56606B); } .bl b { font-weight: 500; } .bl span { position: absolute; bottom: 0; font-size: 12px; white-space: nowrap; } .bl .cp { color: var(--f-AD7857); font-weight: 500; }
  .br { position: relative; height: 18px; border-radius: 9px; background: var(--b-E1DFDE); margin-top: 4px; } .br i, .br em { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 9px; background: var(--b-8A95A1); } .br em { background: var(--b-C7CBD0); } .br u { position: absolute; top: -5px; bottom: -6px; width: 2px; margin-left: -1px; background: var(--f-6E7986); } .br u.thin { top: 0; width: 1px; }
  .br.slim { height: 8px; margin-top: 14px; }
  .bn { position: relative; height: 16px; margin-top: 7px; font-size: 12px; color: var(--f-767E88); } .bn span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
  .cap { font-size: 12px; letter-spacing: 0.06em; color: var(--f-767E88); margin: 18px 0 10px; }
  svg { display: block; width: 100%; height: auto; } text { font-size: 12px; fill: var(--f-767E88); }
  .ln { font-size: 15px; line-height: 20px; color: var(--f-56606B); margin-top: -6px; }
  .gp { margin-top: 8px; } .gp button { display: grid; grid-template-columns: 104px minmax(0, 1fr); width: 100%; min-height: 26px; align-items: center; padding: 0; text-align: left; font-size: 14px; } .gb { display: flex; align-items: center; gap: 8px; } .gb i { height: 14px; border-radius: 3px 7px 7px 3px; } .gb b { font-weight: 400; font-size: 13px; color: var(--f-56606B); }
  .en { color: var(--f-7D8A5A); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .trow { color: var(--f-56606B); display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 10px; align-items: center; margin-top: 12px; font-size: 14px; } .trow > span { white-space: nowrap; }
  .tb { display: flex; gap: 2px; } .tb div { height: 28px; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 13px; color: var(--f-56606B); } .tb .ov { font-weight: 500; }
  .lg { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 10px; font-size: 12px; color: var(--f-767E88); } .lg span { display: inline-flex; align-items: center; gap: 4px; } .lg i { width: 10px; height: 10px; border-radius: 3px; }
  .qr { position: relative; display: flex; justify-content: space-between; align-items: baseline; font-size: 14px; margin: 14px 0 6px; color: var(--f-56606B); } .qr b { font-weight: 500; font-size: 16px; } .qr.b { margin: 6px 0 0; } .qr small { position: absolute; transform: translateX(-50%); font-size: 12px; color: var(--f-767E88); bottom: 1px; } .qr.f { font-size: 12px; color: var(--f-767E88); margin: 6px 0 0; }
  .g4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; } .b34 { font-size: 34px; font-weight: 300; line-height: 38px; }
  .since, .fees { display: grid; grid-template-columns: minmax(0, 1fr) 70px 70px; gap: 6px 10px; align-items: baseline; font-size: 15px; color: var(--f-56606B); } .since b, .fees b { font-size: 20px; font-weight: 300; } .since .sm, .fees .sm { margin: 0; }
  .ln.top { margin-top: 12px; border-top: 1px solid var(--l-E3DFDC); padding-top: 12px; } .cap.nt { margin-top: 0; } .v { fill: var(--f-56606B); }
  .ask { background: var(--b-E6E9ED); } .af { display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: 15px; color: var(--f-56606B); } .af input[type='date'] { height: 40px; border: 1px solid var(--l-D2CFCC); border-radius: 10px; padding: 0 10px; background: var(--b-F8F6F4); } .ab { display: flex; gap: 10px; margin-top: 10px; } .ask .pill:not(.ghost) { background: var(--b-8A95A1); }
  .rec { margin-top: 12px; border-top: 1px solid var(--l-E3DFDC); padding-top: 6px; font-size: 14px; color: var(--f-56606B); } .rec button { display: block; width: 100%; text-align: left; min-height: 30px; padding: 0; } .rec b { font-weight: 500; }
</style>
