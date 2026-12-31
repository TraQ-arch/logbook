<script>
  // One picture of a card (artboards 41–45; engine/cards.js says what to draw). Drawn on a 354-unit width.
  import { TONE } from './tones.js';
  import { shortDate } from '../engine/lately.js';
  let { s } = $props();
  const W = 354, INK = 'var(--b-26281F)', MK = 'var(--f-26281F)', TX = 'var(--f-26281F)', MU = 'var(--f-6B6864)', RT = 'var(--b-5E8A6C)', VL = 'var(--b-A08F64)', BR = 'var(--b-9A5630)', TAN = 'var(--b-D6CCB8)', SAND = 'var(--b-CDBF9E)', PALE = 'var(--b-E8E1D6)', OVER = 'var(--b-D9A98C)', RULE = 'var(--b-CFC8BE)';
  // The parts of the fair tip and of the service; the zones of the tip's tag, lean the greenest
  const PART = { start: PALE, tag: SAND, good: 'var(--b-B7C9A8)', plus: 'var(--b-A5ACBA)', top: 'var(--b-B9A3B4)', ome: 'var(--b-C4CBD8)', ohim: 'var(--b-D9C5D4)' };
  const ZONE = { below: 'var(--b-D9C3B4)', lean: 'var(--b-9CCBA6)', fair: 'var(--b-DDE8CF)', generous: 'var(--b-E8DCC0)', over: 'var(--b-DDB59C)' };
  const has = x => x !== null && x !== undefined;
  const d1 = x => (has(x) ? (Math.round(x * 10) / 10).toFixed(1) : '–');
  const signed = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1);
  const spread = (n, a, b) => i => (n < 2 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1));
  const line = (pts, X, Y, key) => { const out = []; let cur = []; pts.forEach((p, i) => { if (has(p[key])) cur.push(`${X(i).toFixed(1)},${Y(p[key]).toFixed(1)}`); else if (cur.length) { out.push(cur); cur = []; } }); if (cur.length) out.push(cur); return out.map(c => c.join(' ')); };
  const barW = (n, w, max = 18) => Math.max(3, Math.min(max, w / n - 4));
</script>

{#if s.kind === 'ratings'}
  {@const P = s.pts}{@const n = P.length}{@const X = spread(n, 34, 338)}
  {@const lo = Math.max(0, Math.floor(Math.min(s.mean - s.lim, ...P.map(p => p.r), ...P.filter(p => has(p.v)).map(p => p.v))))}
  {@const H = Math.max(80, Math.min(160, (10 - lo) * 19))}{@const Y = x => 6 + (1 - (x - lo) / (10 - lo)) * (H - 12)}
  {@const tips = s.tips && P.some(p => has(p.tip))}{@const mx = tips ? Math.max(...P.map(p => Math.max(p.tip || 0, p.live || 0))) : 1}{@const ty = H + 58}{@const bw = barW(n, 304)}
  <svg viewBox="0 0 {W} {tips ? ty + 36 : H + 22}" role="img" aria-label="Rating and Value, visit by visit">
    <rect x="26" y={Y(Math.min(10, s.mean + s.lim))} width="320" height={Y(s.mean - s.lim) - Y(Math.min(10, s.mean + s.lim))} rx="10" fill="var(--b-DDE8DC)" />
    {#each [10, 6, 2].filter(g => g >= lo) as g}<text x="14" y={Y(g) + 4} text-anchor="end" fill={MU}>{g}</text>{/each}
    {#each line(P, X, Y, 'v') as l}<polyline points={l} fill="none" stroke={VL} stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />{/each}
    {#each line(P, X, Y, 'r') as l}<polyline points={l} fill="none" stroke={RT} stroke-width="1" opacity="0.5" />{/each}
    {#each P as p, i}<circle cx={X(i)} cy={Y(p.r)} r={n > 18 ? 3.5 : 5} fill={Math.abs(p.r - s.mean) > s.lim ? BR : RT} stroke="var(--b-FAF9F7)" stroke-width="1.6" />{/each}
    {#if tips}
      <text x="0" y={ty - 4} fill={MU}>tip</text>
      {#each P as p, i}{#if has(p.tip)}<rect x={X(i) - bw / 2} y={ty - (44 * p.tip) / mx} width={bw} height={(44 * p.tip) / mx} rx="2.5" fill={p.tip > p.live * 1.1 ? OVER : TAN} /><rect x={X(i) - bw / 2 - 1.5} y={ty - (44 * p.live) / mx - 1} width={bw + 3} height="2" fill={MK} />{/if}{/each}
      {#each P as p, i}{#if has(p.tip) && (i === 0 || i === n - 1 || (n <= 8 && p.tip !== P[i - 1].tip))}<text x={X(i)} y={ty + 14} text-anchor="middle" fill={MU}>{p.tip}</text>{/if}{/each}
    {/if}
    <text x="26" y={(tips ? ty + 31 : H + 17)} fill={MU}>{shortDate(P[0].d)}</text><text x="346" y={(tips ? ty + 31 : H + 17)} text-anchor="end" fill={MU}>{shortDate(P[n - 1].d)}</text>
  </svg>
  <div class="lg"><span><i class="dot" style:background={RT}></i>Rating {d1(s.mean)} <b>± {d1(s.sd)}</b></span>{#if has(s.vMean)}<span><i class="ln" style:background={VL}></i>Value {d1(s.vMean)}{#if has(s.vSd)} <b>± {d1(s.vSd)}</b>{/if}</span>{/if}{#if tips}<span><i class="tk"></i>fair tip</span>{/if}</div>

{:else if s.kind === 'grid'}
  <div class="grid" style:grid-template-columns="{s.cols.length > 2 ? 44 : 78}px repeat({s.cols.length}, minmax(0, 1fr))">
    <span></span>{#each s.cols as c}<span class="gc">{c}</span>{/each}
    {#each s.rows as r, i}<span class="gr">{r[0]}<br />{r[1]}</span>{#each s.cells[i] as c}<span class="cell" class:small={s.cols.length > 2} class:on={c.on} style:background={TONE[c.tone][c.on ? 1 : 0]} style:color={c.on ? 'var(--f-FFFFFF)' : TONE[c.tone][2]}><span>{#each c.n.split(', ') as part, j}{#if j}<br />{/if}<span style="white-space:{c.n.includes(', ') ? 'nowrap' : 'normal'}">{part}{j < c.n.split(', ').length - 1 ? ',' : ''}</span>{/each}</span></span>{/each}{/each}
  </div>
  {#if s.note}<div class="gn">{s.note}</div>{/if}

{:else if s.kind === 'rank'}
  {@const lo = Math.min(0, ...(s.mark === 0 ? s.xs : []))}{@const hi = Math.max(...s.xs, s.mark) * 1.03}{@const a0 = s.mark === 1 ? Math.min(...s.xs, 0.8) : lo}{@const X = x => 8 + ((x - a0) / (hi - a0 || 1)) * 338}{@const at = Math.max(30, Math.min(324, X(s.at)))}
  <svg viewBox="0 0 {W} 62" role="img" aria-label="Where this one stands among the others">
    <rect x="0" y="31" width={W} height="2" rx="1" fill="var(--b-DDD7CF)" />
    <rect x={X(s.mark) - 0.5} y="20" width="1" height="24" fill={MK} />
    {#each s.xs as x}<circle cx={X(x)} cy="32" r="5" fill="var(--b-BDB6AC)" opacity="0.8" />{/each}
    <circle cx={X(s.at)} cy="32" r="8.5" fill={TONE[s.tone][1]} stroke="var(--b-FAF9F7)" stroke-width="2" />
    <text class="b" x={at} y="14" text-anchor="middle" fill={TX}>{s.name}</text>
    <text x="0" y="59" fill={MU}>{s.ends[0]}</text><text x={W} y="59" text-anchor="end" fill={MU}>{s.ends[1]}</text>
    {#if X(s.mark) > 80 && X(s.mark) < 260}<text x={X(s.mark)} y="59" text-anchor="middle" fill={MU}>{s.markName}</text>{/if}
  </svg>

{:else if s.kind === 'paid'}
  {@const over = s.tip - s.live}{@const full = s.fee + Math.max(s.tip, s.live) || 1}{@const q = x => (x * W) / full}{@const base = Math.min(s.tip, s.live)}{@const fx = q(s.fee + s.live)}
  <svg viewBox="0 0 {W} 60" role="img" aria-label="Fee and tip against fair">
    <clipPath id="paidclip"><rect x="0" y="22" width={W} height="34" rx="10" /></clipPath>
    <g clip-path="url(#paidclip)"><rect x="0" y="22" width={q(s.fee) - 1} height="34" fill={PALE} /><rect x={q(s.fee) + 1} y="22" width={Math.max(0, q(base) - 2)} height="34" fill={SAND} />{#if over > 0}<rect x={q(s.fee + base) + 1} y="22" width={Math.max(2, q(over))} height="34" fill={BR} />{/if}</g>
    {#if over < 0}<rect x={q(s.fee + base) + 1} y="23" width={Math.max(3, q(-over) - 2)} height="32" rx="8" fill="none" stroke={RT} stroke-width="1.5" stroke-dasharray="3 3" />{/if}
    {#if q(s.fee) > 44}<text class="m" x={q(s.fee) / 2} y="44" text-anchor="middle" fill={TX}>fee {s.fee}</text>{/if}
    {#if q(base) > 66}<text class="m" x={q(s.fee) + q(base) / 2} y="44" text-anchor="middle" fill={TX}>{over > 0 ? 'fair tip' : 'tip'} {base}</text>{/if}
    {#if over > 0 && q(over) > 40}<text class="m" x={q(s.fee + base) + q(over) / 2} y="44" text-anchor="middle" fill="var(--f-FFFFFF)">+{over}</text>{/if}
    {#if over > 0}<rect x={fx - 0.5} y="17" width="1" height="42" fill={MK} />{/if}
    <text class="b s" x={over > 0 && fx < W - 70 ? Math.max(30, fx) : W} y="12" text-anchor={over > 0 && fx < W - 70 ? 'middle' : 'end'} fill={TX}>fair {s.fee + s.live}k{over < 0 ? ` · ${-over}k more` : over > 0 && q(over) <= 40 ? ` · +${over}k` : ''}</text>
  </svg>

{:else if s.kind === 'fall'}
  {@const steps = s.rows.reduce((a, r) => [...a, Math.round((a[a.length - 1] + r.x) * 10) / 10], [s.from])}
  {@const lo = Math.min(...steps, s.from - 1.5)}{@const hi = Math.max(...steps, s.from + 1.5)}{@const X = x => 140 + ((x - lo) / (hi - lo)) * 164}{@const yv = 24 + s.rows.length * 40}
  <svg viewBox="0 0 {W} {yv + 30}" role="img" aria-label="From fair to this Value, part by part">
    <line x1={X(s.from)} x2={X(s.from)} y1="16" y2={yv + 24} stroke={MU} stroke-dasharray="3 3" /><text x={X(s.from)} y="11" text-anchor="middle" fill={MU}>{s.from} = fair</text>
    {#each s.rows as r, i}{@const y = 24 + i * 40}{@const a = Math.min(X(steps[i]), X(steps[i + 1]))}{@const w = Math.abs(X(steps[i]) - X(steps[i + 1]))}
      <text class="m" x="0" y={y + 12} fill={TX}>{r.n}</text><text x="0" y={y + 27} fill={MU}>{r.d}</text>
      <rect x={r.x ? a : a - 1} y={y + 4} width={Math.max(2.5, w)} height="20" rx={Math.min(4, Math.max(2.5, w) / 2)} fill={r.x > 0 ? RT : r.x < 0 ? BR : 'var(--b-8C8A84)'} />
      <rect x={X(steps[i + 1]) - 0.5} y={y + 24} width="1" height="20" fill="var(--b-A9A49C)" />
      <text class="l" x={W} y={y + 19} text-anchor="end" fill={TX}>{signed(r.x)}</text>
    {/each}
    <text class="b" x="0" y={yv + 18} fill={TX}>Value</text><circle cx={X(s.to)} cy={yv + 14} r="7" fill={INK} /><text class="xl" x={W} y={yv + 20} text-anchor="end" fill={TX}>{s.to.toFixed(1)}</text>
  </svg>

{:else if s.kind === 'visitBars'}
  {@const n = s.pts.length}{@const w = Math.min(46, W / n)}{@const Y = x => 96 - x * 9.2}
  <svg viewBox="0 0 {W} 114" role="img" aria-label="Value, visit by visit">
    {#each s.pts as p, i}<rect x={i * w + 1.5} y={Y(p.x)} width={Math.max(2, w - 4)} height={96 - Y(p.x)} rx={Math.min(5, w / 5)} fill={p.on ? INK : TAN} />{#if w >= 22 || p.on}<text class:b={p.on} x={i * w + w / 2 - 0.5} y={w >= 22 ? 89 : Y(p.x) - 4} text-anchor="middle" fill={p.on && w >= 22 ? 'var(--f-FFFFFF)' : TX}>{d1(p.x)}</text>{/if}{/each}
    <line x1="0" x2={W} y1={Y(s.line)} y2={Y(s.line)} stroke={MU} stroke-dasharray="3 3" />{#if n * w < W - 40}<text x={W} y={Y(s.line) - 4} text-anchor="end" fill={MU}>fair</text>{/if}
    <rect x="0" y="96" width={W} height="1" fill={RULE} /><text x="1" y="111" fill={MU}>{shortDate(s.pts[0].d)}</text>{#if n > 1 && n * w > 90}<text x={n * w - 2} y="111" text-anchor="end" fill={MU}>{shortDate(s.pts[n - 1].d)}</text>{/if}
  </svg>

{:else if s.kind === 'hist'}
  {@const w = W / s.bins.length}{@const M = Math.max(...s.bins)}{@const near = Math.max(...[-1, 0, 1].map(j => s.bins[s.on + j] || 0))}
  <svg viewBox="0 0 {W} 98" role="img" aria-label="All your visits by Value">
    {#each s.bins as c, i}{#if c}<rect x={i * w + 1} y={80 - (62 * c) / M} width={w - 2} height={(62 * c) / M} rx="3" fill={i === s.on ? INK : TAN} />{/if}{/each}
    <text class="b" x={s.on * w + w / 2} y={76 - (62 * near) / M} text-anchor="middle" fill={TX}>{s.at}</text>
    <rect x="0" y="80" width={W} height="1" fill={RULE} /><text x="0" y="95" fill={MU}>0</text><text x={W * 0.6} y="95" text-anchor="middle" fill={MU}>6</text><text x={W} y="95" text-anchor="end" fill={MU}>10</text>
  </svg>

{:else if s.kind === 'tips'}
  {@const P = s.pts}{@const n = P.length}{@const mx = Math.max(...P.map(p => Math.max(p.tip, p.live)))}{@const w = Math.min(46, W / n)}{@const bw = Math.max(2.5, w - 6)}{@const Y = x => 104 - (88 * x) / mx}
  <svg viewBox="0 0 {W} 122" role="img" aria-label="Tips against the fair tip, visit by visit">
    {#each P as p, i}{@const x = i * w + 3}
      <rect {x} y={Y(p.tip)} width={bw} height={104 - Y(p.tip)} rx={Math.min(4, bw / 3)} fill={p.on ? SAND : TAN} />{#if p.tip > p.live}<rect {x} y={Y(p.tip)} width={bw} height={Y(p.live) - Y(p.tip)} rx={Math.min(4, bw / 3)} fill={p.tip > p.live * 1.1 ? BR : OVER} />{/if}
      <rect x={x - 1.5} y={Y(p.live) - 1} width={bw + 3} height="2" fill={MK} />
      {#if w >= 26 || p.on || (n <= 24 && (i === 0 || i === n - 1))}<text class:b={p.on} x={x + bw / 2} y={Math.min(Y(p.tip), Y(p.live)) - 5} text-anchor="middle" fill={TX}>{p.tip}</text>{/if}
    {/each}
    <rect x="0" y="104" width={W} height="1" fill={RULE} /><text x="1" y="119" fill={MU}>{shortDate(P[0].d)}</text>{#if n * w > 90}<text x={n * w - 2} y="119" text-anchor="end" fill={MU}>{shortDate(P[n - 1].d)}</text>{/if}
  </svg>
  <div class="lg"><span><i class="sq" style:background={TAN}></i>tip</span><span><i class="sq" style:background={BR}></i>over fair</span><span><i class="tk"></i>fair tip</span></div>

{:else if s.kind === 'bars'}
  {@const mx = Math.max(...s.rows.map(r => r.x))}
  <div class="bars">{#each s.rows as r}<span class="bn" class:on={r.on || r.me}>{r.n}</span><span class="bt"><i style="width:{Math.max(2, (r.x / mx) * 100)}%;background:{r.me ? BR : r.on ? INK : TAN}"></i></span><b class:on={r.on || r.me}>{r.x}{s.unit}</b><span class="bd">{r.d}</span>{/each}</div>

{:else if s.kind === 'stack'}
  {@const tot = Math.max(s.total, ...s.marks.map(m => m.x))}{@const q = x => (x * W) / tot}{@const cs = [PALE, SAND, TAN]}{@const col = r => (s.bare ? PART : { ome: 'var(--b-A5ACBA)', ohim: 'var(--b-BCA4B3)' })[r.c]}{@const f = x => (s.dec ? d1(x) : x)}
  {@const top = s.marks.filter(m => m.me)}{@const low = s.marks.filter(m => !m.me)}
  <svg viewBox="0 0 {W} {22 + 34 + (low.length ? 18 : 4)}" role="img" aria-label="What the figure is made of">
    {#each s.rows as r, i}{@const x0 = q(s.rows.slice(0, i).reduce((a, b) => a + b.x, 0))}<rect x={x0 + (i ? 1 : 0)} y="20" width={Math.max(0, q(r.x) - 2)} height="34" rx="6" fill={col(r) || cs[i % 3]} />
      {#if q(r.x) > 74 && !s.bare}<text class="m" x={x0 + q(r.x) / 2} y="42" text-anchor="middle" fill={TX}>{r.n} · {f(r.x)}</text>{:else if q(r.x) > 22}<text class="m" x={x0 + q(r.x) / 2} y="42" text-anchor="middle" fill={TX}>{f(r.x)}</text>{/if}{/each}
    {#each top as m}<rect x={Math.min(W - 1.5, q(m.x) - 0.75)} y="14" width="1.5" height="44" fill={BR} /><text class="b s" x={Math.max(38, Math.min(W, q(m.x)))} y="10" text-anchor={q(m.x) > W - 40 ? 'end' : 'middle'} fill={TX}>{m.n}</text>{/each}
    {#each low as m}<rect x={q(m.x) - 0.75} y="54" width="1.5" height="7" fill={MK} /><text x={Math.max(14, q(m.x))} y="71" text-anchor="middle" fill={MU}>{m.n}</text>{/each}
  </svg>
  <div class="lg">{#each s.rows as r, i}<span><i class="sq" style:background={col(r) || cs[i % 3]}></i>{r.n}</span>{/each}</div>

{:else if s.kind === 'marks'}
  <div class="bars mk">{#each s.rows as r}<span class="bn">{r.n}</span><span class="bt" style="background:var(--b-ECE8E3);border-radius:4px"><i style="width:{r.x * 20}%;background:var(--b-A9BD9C)"></i></span><b>{d1(r.x)}</b><span class="bd"></span>{/each}</div>

{:else if s.kind === 'chips'}
  <div class="chips">{#each s.rows as r}<span class="cs">{#each r.tags as t}<span class="ct" style:background={{ ome: 'var(--b-C4CBD8)', ohim: 'var(--b-D9C5D4)', both: 'var(--b-CBD6B4)' }[t.c]}>{t.n}</span>{/each}</span><span class="cv">{r.v}</span>{/each}</div>

{:else if s.kind === 'where'}
  {@const Z = s.stops.reduce((a, [x, n, l]) => { const from = a.length ? a[a.length - 1].to : 0; if (x > from) a.push({ from, to: x, n, l }); return a; }, [])}{@const hi = Z[Z.length - 1].to}{@const lo = Math.min(s.tip, s.floor || s.live * 0.9) * 0.75}{@const X = x => (Math.max(0, x - lo) / (hi - lo)) * W}
  {@const F = Math.max(26, X(s.floor))}{@const L = Math.min(W - 26, X(s.live))}
  <svg viewBox="0 0 {W} 80" role="img" aria-label="You paid {s.tip}k; the floor is {s.floor}k, fair is {s.live}k">
    {#each Z as z}{@const w = X(z.to) - X(z.from) - 2}{#if w > 0}<rect x={X(z.from)} y="24" width={w} height="34" rx="6" fill={ZONE[z.n]} />{#if w > z.l.length * 5.6 + 4}<text x={X(z.from) + w / 2} y="45" text-anchor="middle" fill={TX}>{z.l}</text>{/if}{/if}{/each}
    <rect x={Math.min(W - 2, X(s.tip) - 1)} y="17" width="2" height="48" fill={INK} /><text class="b" x={Math.max(50, Math.min(W - 50, X(s.tip)))} y="12" text-anchor="middle" fill={TX}>you paid {s.tip}k</text>
    {#if s.floor && L - F > 74}<text x={F} y="77" text-anchor="middle" fill={MU}>floor {s.floor}k</text>{/if}<text x={L} y="77" text-anchor="middle" fill={MU}>fair {s.live}k</text>
  </svg>

{:else if s.kind === 'tags'}
  {@const t = s.rows.reduce((a, r) => a + r.x, 0)}{@const cs = [ZONE.below, ZONE.lean, ZONE.fair, ZONE.generous, ZONE.over]}
  <div class="tags">{#each s.rows as r, i}{#if r.x}<span style="flex:{r.x} 0 0;background:{cs[i]}" class:on={r.on}>{r.x / t > 0.06 ? r.x : ''}</span>{/if}{/each}</div>
  <div class="lg">{#each s.rows as r, i}<span><i class="sq" style:background={cs[i]}></i>{r.n}</span>{/each}</div>

{:else if s.kind === 'pairs'}
  {@const P = s.pts}{@const n = P.length}{@const w = Math.min(46, W / n)}{@const v = P.flatMap(p => [p.a, p.b])}{@const lo = Math.min(5.5, ...v) - 0.4}{@const hi = Math.max(6.5, ...v) + 0.4}{@const h = Math.min(130, (hi - lo) * 22)}{@const Y = x => (hi - x) / (hi - lo) * h}{@const r = Math.min(6, w / 3)}
  <svg viewBox="0 0 {W} {h + 18}" role="img" aria-label="{s.a} and {s.b}, visit by visit">
    <line x1="0" x2={W} y1={Y(6)} y2={Y(6)} stroke={MU} stroke-dasharray="3 3" opacity="0.6" /><text x={W} y={Y(6) - 4} text-anchor="end" fill={MU}>{n * w < W - 14 ? 6 : ''}</text>
    {#each P as p, i}{@const x = i * w + w / 2}<rect x={x - r / 2} y={Math.min(Y(p.a), Y(p.b))} width={r} height={Math.abs(Y(p.a) - Y(p.b))} fill={p.a >= p.b ? 'var(--b-CFE0D0)' : 'var(--b-E9CFC4)'} /><circle cx={x} cy={Y(p.b)} {r} fill="var(--b-BDB6AC)" /><circle cx={x} cy={Y(p.a)} {r} fill={RT} stroke={p.on ? INK : 'var(--b-FAF9F7)'} stroke-width="1.5" />{/each}
    <text x="1" y={h + 15} fill={MU}>{shortDate(P[0].d)}</text>{#if n * w > 90}<text x={n * w - 2} y={h + 15} text-anchor="end" fill={MU}>{shortDate(P[n - 1].d)}</text>{/if}
  </svg>
  <div class="lg"><span><i class="dot" style:background={RT}></i>{s.a}</span><span><i class="dot" style:background="var(--b-BDB6AC)"></i>{s.b}</span></div>

{:else if s.kind === 'timeline'}
  {@const t0 = Date.parse(s.dates[0])}{@const t1 = Math.max(Date.parse(s.today), t0 + 86400000)}{@const X = d => 6 + ((Date.parse(d) - t0) / (t1 - t0)) * 342}
  {@const months = (() => { const out = []; let [y, m] = s.dates[0].split('-').map(Number); for (;;) { m++; if (m > 12) { m = 1; y++; } const d = `${y}-${String(m).padStart(2, '0')}-01`; if (d > s.today) break; out.push(d); } const st = Math.ceil(out.length / 6); return out.filter((_, i) => i % st === 0); })()}
  <svg viewBox="0 0 {W} 46" role="img" aria-label="Visit days over time">
    <rect x="0" y="15" width={W} height="2" rx="1" fill="var(--b-DDD7CF)" />
    {#each months as d}<rect x={X(d)} y="11" width="1" height="10" fill="var(--b-BDB6AC)" /><text x={Math.min(W - 10, X(d))} y="39" text-anchor="middle" fill={MU}>{shortDate(d).slice(2)}</text>{/each}
    {#each s.dates as d}<circle cx={X(d)} cy="16" r="6" fill={RT} stroke="var(--b-FAF9F7)" stroke-width="1.5" />{/each}
    <rect x={W - 6.5} y="4" width="1.5" height="24" fill={MK} />
  </svg>

{:else if s.kind === 'gaps'}
  {@const xs = has(s.now) ? [...s.gaps, s.now] : s.gaps}{@const n = xs.length}{@const mx = Math.max(...xs, s.usual)}{@const w = Math.min(46, W / n)}{@const Y = x => 92 - (74 * x) / mx}
  <svg viewBox="0 0 {W} 110" role="img" aria-label="Days between visits, the last one still running">
    {#each xs as x, i}{@const now = has(s.now) && i === n - 1}<rect x={i * w + 2} y={Math.min(90, Y(x))} width={Math.max(2.5, w - 5)} height={Math.max(2, 92 - Y(x))} rx={Math.min(4, w / 5)} fill={now ? 'none' : TAN} stroke={now ? MK : 'none'} stroke-width="1.3" stroke-dasharray="3 2" />{#if w >= 20 || now}<text class:b={now} x={i * w + w / 2 - 0.5} y={92 - Y(x) > 24 ? 87 : Math.min(90, Y(x)) - 4} text-anchor="middle" fill={TX}>{x}</text>{/if}{/each}
    <line x1="0" x2={W} y1={Y(s.usual)} y2={Y(s.usual)} stroke={BR} stroke-dasharray="4 3" /><rect x="0" y="92" width={W} height="1" fill={RULE} />
    <text x="1" y="107" fill={MU}>dashed line: usual, {Math.round(s.usual)} days</text>{#if has(s.now)}<text x={Math.max(250, n * w)} y="107" text-anchor="end" fill={TX}>{n * w > 240 ? 'now' : ''}</text>{/if}
  </svg>

{:else if s.kind === 'pills'}
  <div class="pills">{#each s.names as c}<span class="pl" class:on={c.on} style:background={TONE[c.tone][c.on ? 1 : 0]} style:color={c.on ? 'var(--f-FFFFFF)' : TONE[c.tone][2]}>{c.n}</span>{/each}</div>

{:else if s.kind === 'people'}
  {@const mx = Math.max(...s.rows.map(r => r.x))}
  <div class="ppl">{#each s.rows as r}<span class="pn">{r.n}</span><span class="bt"><i style="width:{Math.max(4, (r.x / mx) * 100)}%;background:{RT};opacity:{has(r.r) ? 0.35 + 0.65 * Math.max(0, Math.min(1, (r.r - 3) / 6)) : 0.25}"></i></span><b>{r.x}</b><span class="pr">{d1(r.r)}</span>{/each}</div>
  <div class="note2">{s.more ? s.more + ' · ' : ''}deeper green: better rated</div>

{:else if s.kind === 'staff'}
  <div class="stf"><span></span><span class="h">rating</span><span class="h">Value</span><span class="h r">visits</span>
    {#each s.rows as r}<span class="pn" class:on={r.on}>{r.name}</span>{#each [[r.r, RT], [r.v, VL]] as [x, c]}<span class="sb"><span class="bt"><i style="width:{(x || 0) * 10}%;background:{c};opacity:{r.on ? 1 : 0.45}"></i></span><small class:on={r.on}>{d1(x)}</small></span>{/each}<b class:on={r.on}>{r.n}</b>{/each}</div>
  {#if s.more > 0}<div class="note2">and {s.more} more</div>{/if}
{/if}
{#if s.note && s.kind !== 'grid'}<div class="note">{s.note}</div>{/if}

<style>
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  text { font-size: 12px; } .m { font-size: 14px; } .b { font-size: 14px; font-weight: 500; } .b.s { font-size: 12px; } .l { font-size: 16px; } .xl { font-size: 20px; font-weight: 500; }
  .lg { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px; font-size: 13px; color: var(--f-3E3C3A); } .lg span { display: inline-flex; align-items: center; gap: 5px; white-space: pre; } .lg b { font-weight: 500; }
  .dot { width: 10px; height: 10px; border-radius: 50%; } .ln { width: 16px; height: 3px; border-radius: 2px; } .tk { width: 14px; height: 2px; background: var(--f-26281F); } .sq { width: 11px; height: 11px; border-radius: 3px; }
  .grid { display: grid; gap: 6px; align-items: center; } .gc { text-align: center; font-size: 12px; color: var(--f-6B6864); } .gr { font-size: 12px; line-height: 15px; color: var(--f-3E3C3A); }
  .cell { min-height: 46px; border-radius: 12px; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 14px; line-height: 16px; padding: 4px 6px; } .cell.small { font-size: 12px; line-height: 14px; padding: 4px 2px; } .cell.on { font-weight: 500; }
  .gn { text-align: center; font-size: 12px; color: var(--f-6B6864); margin-top: 8px; }
  .bars { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 7px 10px; align-items: center; font-size: 14px; color: var(--f-3E3C3A); } .bars b { font-weight: 400; text-align: right; } .bars .on { font-weight: 500; color: var(--f-161813); } .bd { display: none; }
  .bt { display: block; height: 14px; } .bt i { display: block; height: 100%; border-radius: 4px; }
  .chips { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 10px; align-items: center; font-size: 14px; color: var(--f-26281F); } .cs { display: flex; flex-wrap: wrap; gap: 4px; } .ct { display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; } .cv { text-align: right; }
  .tags { display: flex; gap: 2px; } .tags span { height: 28px; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 13px; color: var(--f-26281F); } .tags .on { font-weight: 700; box-shadow: inset 0 0 0 1.5px var(--b-26281F); }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; } .pl { border-radius: 999px; padding: 7px 12px; font-size: 13px; } .pl.on { font-weight: 500; }
  .ppl { display: grid; grid-template-columns: minmax(60px, auto) minmax(0, 1fr) auto 30px; gap: 7px 10px; align-items: center; font-size: 14px; } .pn { color: var(--f-4E5C3C); white-space: nowrap; } .ppl b { font-weight: 500; } .pr { text-align: right; color: var(--f-6B6864); font-size: 13px; }
  .stf { display: grid; grid-template-columns: minmax(60px, auto) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 7px 12px; align-items: center; font-size: 14px; } .stf .h { font-size: 12px; color: var(--f-6B6864); } .stf .r, .stf b { text-align: right; } .stf b { font-weight: 400; } .stf .on { font-weight: 500; color: var(--f-161813); }
  .sb { display: grid; grid-template-columns: minmax(0, 1fr) 24px; gap: 6px; align-items: center; } .sb small { font-size: 13px; color: var(--f-6B6864); text-align: right; }
  .note { font-size: 14px; line-height: 18px; color: var(--f-3E3C3A); margin-top: 6px; } .note2 { font-size: 12px; color: var(--f-6B6864); margin-top: 8px; }
</style>
