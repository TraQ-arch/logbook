<script>
  import { openGloss, allowanceGloss } from './glossary.svelte.js';
  // Insights (artboard 25): weekly line, spend and pacing, tipping calibration, XB allowance, quality vs spend,
  // records and milestones. Everything is worked out from the logged visits (engine/insights.js).
  import { onMount } from 'svelte';
  import { db } from '../data/db.js';
  import { data, empName, locName } from './store.svelte.js';
  import { todayISO, payPeriod } from '../engine/everyday.js';
  import { cycleSeries, pulse, weeklyLine, tagCounts, vsFairSum, qualitySpend, allowanceProgress, records, TAGS } from '../engine/insights.js';
  import { groupOf, isBaseGroup } from '../engine/settings.js';
  import { fmt1 } from './colors.js';
  let { onOpenVisit, onSettings } = $props();

  const D = data(), S = D.settings, today = todayISO(S.timezone);
  const P = pulse(D.enriched, S, today), W = weeklyLine(D.enriched, today, 12);
  const C = cycleSeries(D.enriched, S, today).slice(-8);
  const T = tagCounts(D.enriched, S);
  const cur = D.enriched.filter(v => v.date >= P.start && v.date <= P.end), F = vsFairSum(cur), Fall = vsFairSum(D.enriched);
  const Q = qualitySpend(D.enriched, 40);
  const R = records(D.enriched, D.locations);
  let A = $state([]);
  onMount(async () => { A = allowanceProgress(await db.settings.toArray(), S); });
  const baseName = S.baseGroup || 'base', otherName = S.kinds.filter(x => !isBaseGroup(S, groupOf(S, x.name))).map(x => x.name).join(' + ') || 'other';
  const isBase = k => !k || isBaseGroup(S, groupOf(S, k));

  const th = x => Math.round(x / 1000).toLocaleString('en-US');
  const mny = x => (x == null ? '–' : x >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : Math.round(x / 1000) + 'k');
  const sk = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + th(Math.abs(x)) + 'k';
  const day = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const wkd = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const mon = c => new Date(c.start + 'T00:00:00').toLocaleDateString('en-GB', { month: 'short' });

  // Spend per cycle (millions on a fixed scale up to the largest of bars, average and cap)
  const top = Math.max(1, ...C.map(c => c.total), P.avgCycle || 0, P.cap || 0, P.pace || 0) * 1.12;
  const CW = 326, CH = 150, bw = 26, gap = (CW - C.length * bw) / Math.max(1, C.length);
  const cy = v => 12 + (1 - v / top) * (CH - 32);
  const bx = i => gap / 2 + i * (bw + gap);
  // Weeks
  const wTop = Math.max(1, ...W.weeks.map(w => w.total)) * 1.05, ww = CW / Math.max(1, W.weeks.length);
  // Tags
  const TAGCOL = { 'BELOW FLOOR': 'var(--b-D9B9A4)', LEAN: 'var(--b-D8D2C2)', FAIR: 'var(--b-B9D2B9)', GENEROUS: 'var(--b-D9CBA6)', OVERPAID: 'var(--b-D3A9A5)' };
  const tsum = o => TAGS.reduce((n, t) => n + o[t], 0);
  // Quality vs spend
  const qMax = Math.max(1100000, ...Q.map(q => q.per90)), qMin = Math.min(200000, ...Q.map(q => q.per90));
  const split = 600000, QH = 200;
  const qx = p => 24 + (p - qMin) / (qMax - qMin) * (CW - 30), qy = r => 8 + (10 - r) * (QH - 28) / 10;
</script>

<div class="page ins">
  <div class="head"><h1>Insights</h1><button class="gear" aria-label="Settings" onclick={onSettings}>⚙</button></div>

  {#if !D.enriched.length}<div class="none">No visit yet.</div>{:else}
  <!-- Weekly line -->
  {#if W.usual}
    <div class="wl">{#if W.below}<span class="badge">BELOW USUAL</span>{/if}<span>{wkd(W.start)} – {wkd(W.end)} · {th(W.spent)}k · <b>{Math.abs(Math.round(W.change * 100))}% {W.change < 0 ? 'less' : 'more'}</b> than usual</span></div>
  {/if}
  <svg class="wk" viewBox="0 0 {CW} 62" role="img" aria-label="Spending per week, last 12 weeks">
    {#each W.weeks as w, i}<rect x={i * ww + 3} y={60 - w.total / wTop * 54} width={ww - 6} height={Math.max(1, w.total / wTop * 54)} rx="3" fill={w.current ? 'var(--b-7D7874)' : 'var(--b-D5CFCA)'} />{/each}
    {#if W.weekAvg}<line x1="0" x2={CW} y1={60 - W.weekAvg / wTop * 54} y2={60 - W.weekAvg / wTop * 54} stroke="var(--f-3E3C3A)" stroke-dasharray="3 3" />{/if}
  </svg>
  <div class="ax"><span>{day(W.weeks[0].start)}</span><span>{W.weekAvg ? 'weekly average ' + th(W.weekAvg) + 'k' : ''}</span><span>this week</span></div>

  <!-- Spend and pacing -->
  <div class="card">
    <div class="st"><span>SPEND AND PACING</span><span class="ss">{day(P.start)} – {day(P.end)} · day {P.day}/{P.len}</span></div>
    <div class="big"><span class="b34">{mny(P.spent)}</span><span class="sm">on pace for <b>{mny(P.pace)}</b>{#if P.cap}{' · cap ' + mny(P.cap)}{:else}{' · '}<button class="lnk" onclick={onSettings}>set a cap</button>{/if}</span></div>
    <svg viewBox="0 0 {CW} {CH}" role="img" aria-label="Spending per pay cycle">
      {#if P.avgCycle}<line x1="0" x2={CW} y1={cy(P.avgCycle)} y2={cy(P.avgCycle)} stroke="var(--f-3E3C3A)" stroke-dasharray="4 3" /><text x={CW} y={cy(P.avgCycle) + 11} text-anchor="end" font-size="9" fill="var(--b-3E3C3A)">avg {mny(P.avgCycle)}</text>{/if}
      {#if P.cap}<line x1="0" x2={CW} y1={cy(P.cap)} y2={cy(P.cap)} stroke="var(--f-A0603A)" /><text x={CW} y={cy(P.cap) - 3} text-anchor="end" font-size="9" fill="var(--b-A0603A)">cap {mny(P.cap)}</text>{/if}
      {#each C as c, i}
        <rect x={bx(i)} y={cy(c.total)} width={bw} height={Math.max(0, cy(0) - cy(c.total))} rx="4" fill={c.current ? 'var(--b-7D7874)' : 'var(--b-C9C3BE)'} />
        {#if c.current && P.pace > c.total}<rect x={bx(i)} y={cy(P.pace)} width={bw} height={cy(c.total) - cy(P.pace)} rx="2" fill="none" stroke="var(--f-7D7874)" stroke-dasharray="2 2" />{/if}
        {#if c.total}<text x={bx(i) + bw / 2} y={cy(c.total) - 4} text-anchor="middle" font-size="9" fill="var(--b-666766)">{(c.total / 1e6).toFixed(1)}</text>{/if}
        <text x={bx(i) + bw / 2} y={CH - 4} text-anchor="middle" font-size="10" fill="var(--b-8C8A93)">{mon(c)}</text>
      {/each}
    </svg>
    <div class="g3"><div>per 90<br /><b>{mny(P.per90)}</b>{#if P.per90Change != null && Math.abs(P.per90Change) >= 0.01} <span class={P.per90Change > 0 ? 'up' : 'dn'}>{P.per90Change > 0 ? '▲' : '▼'}</span>{/if}</div>
      <div>visits<br /><b>{P.count}</b></div><div>{otherName} share<br /><b>{P.otherShare == null ? '–' : Math.round(P.otherShare * 100) + '%'}</b></div></div>
  </div>

  <!-- Tipping calibration -->
  <div class="card">
    <div class="st"><span>TIPPING CALIBRATION</span><span class="ss">tip tags, all visits</span></div>
    {#each [[baseName, T.base], [otherName, T.other]] as [nm, o]}
      {@const t = tsum(o)}
      {#if t}<div class="trow"><span class="tn">{nm}</span><div class="tb">{#each TAGS as g}{#if o[g]}<div style="width:{o[g] / t * 100}%;background:{TAGCOL[g]}">{o[g] >= 4 ? o[g] : ''}</div>{/if}{/each}</div><span class="tt">{t}</span></div>{/if}
    {/each}
    <div class="lg">{#each TAGS as g}<span><i style="background:{TAGCOL[g]}"></i>{g.toLowerCase()}</span>{/each}</div>
    <div class="two">
      <div class="paper"><div class="pl">THIS CYCLE vs FAIR</div><div class="pv">{F.n ? sk(F.total) : '–'}</div><div class="sm">{F.n} visits{F.n ? ' · ' + sk(F.each) + ' each' : ''}</div></div>
      <div class="paper"><div class="pl">OVERPAID</div><div class="pv">{F.overpaid} <small>of {F.tagged}</small></div><div class="sm">all time {Fall.overpaid} of {Fall.tagged}</div></div>
    </div>
  </div>

  <!-- XB allowance -->
  {#each A as a}
    <div class="card">
      <div class="st"><span>{a.group} ALLOWANCE</span><span class="ss">checked every {S.allowanceEveryDays} days · {S.allowanceRule.windowDays} days</span></div>
      <div class="big"><button class="b34" style="padding:0" onclick={() => openGloss(allowanceGloss(a.group, baseName))}>{mny(a.now)}</button><span class="sm">started at {mny(a.start)} · goal 0</span></div>
      <div class="ab"><div style="width:{Math.max(0, Math.min(1, a.done)) * 100}%"></div></div>
      <div class="ax"><span>0 · same tip for the same service</span><span>{mny(a.start)}</span></div>
      <div class="note">{a.now < a.start ? `Down from ${mny(a.start)}. ` : ''}It moves only when your {a.group} tips move.</div>
    </div>
  {/each}

  <!-- Quality vs spend -->
  {#if Q.length >= 5}
  <div class="card">
    <div class="st"><span>QUALITY vs SPEND</span><span class="ss">last {Q.length} visits</span></div>
    <svg viewBox="0 0 {CW} {QH}" role="img" aria-label="Rating against cost per 90 minutes">
      <line x1={qx(split)} x2={qx(split)} y1="4" y2={QH - 20} stroke="var(--f-CFC9C4)" stroke-dasharray="3 3" />
      <line x1="24" x2={CW} y1={qy(S.labels.ratedHighly)} y2={qy(S.labels.ratedHighly)} stroke="var(--f-CFC9C4)" stroke-dasharray="3 3" />
      <text x="28" y="16" font-size="9" fill="var(--b-5E9A6B)" letter-spacing=".06em">BARGAINS</text><text x={CW - 2} y="16" text-anchor="end" font-size="9" fill="var(--b-8C8A93)" letter-spacing=".06em">WORTH IT</text>
      <text x="28" y={QH - 26} font-size="9" fill="var(--b-8C8A93)" letter-spacing=".06em">CHEAP MISSES</text><text x={CW - 2} y={QH - 26} text-anchor="end" font-size="9" fill="var(--b-A0603A)" letter-spacing=".06em">COSTLY MISSES</text>
      <text x="24" y={QH - 6} font-size="9" fill="var(--b-8C8A93)">{mny(qMin)}</text><text x={qx(split)} y={QH - 6} text-anchor="middle" font-size="9" fill="var(--b-8C8A93)">{mny(split)} per 90</text><text x={CW} y={QH - 6} text-anchor="end" font-size="9" fill="var(--b-8C8A93)">{mny(qMax)}</text>
      <text x="0" y={qy(10) + 4} font-size="9" fill="var(--b-8C8A93)">10</text><text x="0" y={qy(S.labels.ratedHighly) + 3} font-size="9" fill="var(--b-8C8A93)">{S.labels.ratedHighly}</text><text x="0" y={qy(0) + 3} font-size="9" fill="var(--b-8C8A93)">0</text>
      {#each Q as q}<circle cx={qx(q.per90)} cy={qy(q.rating)} r="5" fill={isBase(q.kind) ? 'var(--b-9C978F)' : 'var(--b-C2A8AB)'} fill-opacity=".85" role="button" tabindex="-1" aria-label="Open visit" onclick={() => onOpenVisit(q.id)} onkeydown={() => {}} />{/each}
    </svg>
    <div class="lg"><span><i style="background:var(--b-9C978F);border-radius:50%"></i>{baseName}</span><span><i style="background:var(--b-C2A8AB);border-radius:50%"></i>{otherName}</span></div>
  </div>
  {/if}

  <!-- Records and milestones -->
  <div class="card">
    <div class="st"><span>RECORDS AND MILESTONES</span></div>
    <div class="g4">{#each [[R.visits, 'visits since ' + (R.first ? day(R.first) : '–')], [R.people, 'people'], [R.places, 'places'], [R.wards, 'wards']] as [n, t]}<div><div class="b30">{n}</div><div class="sm">{t}</div></div>{/each}</div>
    <div class="rec">
      {#if R.best}<button onclick={() => onOpenVisit(R.best.id)}>Best rating · <b>{fmt1(R.best.rating)}</b> · <span class="en">{empName(D.empMap.get(R.best.employeeId)) || 'Unknown'}</span> · {day(R.best.date)}</button>{/if}
      {#each R.cheapGreat as c, i}<button onclick={() => onOpenVisit(c.id)}>{i ? 'Then' : 'Cheapest great visit'} · <b>{mny(c.per90)}</b> per 90 ({fmt1(c.rating)}) · <span class="en">{empName(D.empMap.get(c.employeeId)) || 'Unknown'}</span> at <span class="ln">{locName(D.locMap.get(c.locationId))}</span> · {day(c.date)}</button>{/each}
      <div class="nx">Next milestone · {R.next.visits} visits · {R.next.wards} wards</div>
    </div>
  </div>
  {/if}
</div>

<style>
  .ins .head { align-items: center; }
  .gear { font-size: 18px; width: 36px; height: 36px; color: var(--text2); }
  .none { color: var(--f-9D9A96); font-size: 13px; }
  .wl { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--f-3E3C3A); } .wl b { font-weight: 500; }
  .badge { flex: none; height: 20px; border-radius: 999px; background: var(--b-C8DCC6); color: var(--f-3E5A3F); font-size: 10px; letter-spacing: 0.06em; padding: 0 8px; display: inline-flex; align-items: center; }
  svg { display: block; width: 100%; height: auto; } .wk { margin-top: 8px; }
  .ax { display: flex; justify-content: space-between; font-size: 9px; color: var(--f-A29E9A); margin-top: 3px; }
  .card { margin-top: 14px; padding: 14px 16px; }
  .st { display: flex; justify-content: space-between; align-items: baseline; font-size: 13px; letter-spacing: 0.1em; color: var(--f-3E3C3A); } .ss { font-size: 10px; color: var(--f-8C8A93); letter-spacing: 0; }
  .big { display: flex; justify-content: space-between; align-items: baseline; margin: 8px 0; gap: 8px; } .b34 { font-size: 34px; font-weight: 300; }
  .sm { font-size: 11px; color: var(--f-666766); } .sm b { font-weight: 400; color: var(--f-3E3C3A); }
  .lnk { font-size: 11px; color: var(--f-5F5C59); text-decoration: underline; }
  .g3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 6px; font-size: 11px; color: var(--f-666766); } .g3 b { font-size: 18px; font-weight: 300; color: var(--f-161813); }
  .up { color: var(--f-A0603A); } .dn { color: var(--f-5E9A6B); }
  .trow { display: grid; grid-template-columns: 52px 1fr 30px; gap: 8px; align-items: center; margin-top: 8px; } .tn { font-size: 11px; color: var(--f-666766); } .tt { font-size: 10px; color: var(--f-8C8A93); text-align: right; }
  .tb { display: flex; height: 20px; border-radius: 6px; overflow: hidden; } .tb div { display: flex; align-items: center; justify-content: center; font-size: 9px; color: var(--f-3E3C3A); }
  .lg { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; font-size: 9px; color: var(--f-666766); } .lg span { display: inline-flex; align-items: center; gap: 3px; } .lg i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; } .lg .r { margin-left: auto; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px; }
  .paper { background: var(--b-F8F6F4); border-radius: 16px; padding: 10px 12px; box-shadow: 0 4px 12px rgba(60, 40, 30, 0.06); }
  .pl { font-size: 10px; color: var(--f-8C8A93); letter-spacing: 0.06em; } .pv { font-size: 24px; font-weight: 300; } .pv small { font-size: 13px; color: var(--f-666766); }
  .ab { position: relative; height: 10px; border-radius: 5px; background: var(--b-DDD8D4); } .ab div { position: absolute; right: 0; top: 0; bottom: 0; background: var(--b-C2A8AB); border-radius: 5px; }
  .note { font-size: 12px; color: var(--f-3E3C3A); margin-top: 8px; }
  .g4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; } .b30 { font-size: 30px; font-weight: 300; line-height: 1.1; }
  .rec { margin-top: 12px; border-top: 1px solid var(--l-DCD6D2); padding-top: 6px; font-size: 12px; color: var(--f-3E3C3A); }
  .rec button { display: block; width: 100%; text-align: left; min-height: 30px; line-height: 1.35; } .rec b { font-weight: 500; }
  .en { color: var(--f-4E5C3C); } .ln { color: var(--f-7E4C55); } .nx { color: var(--f-8C8A93); margin-top: 4px; }
</style>
