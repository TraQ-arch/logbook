<script>
  // Trend on the employee profile (Olivier, 26 Dec): two bare graphs, no names. First the colour strips, one cell per visit
  // (rating, Value, Ome, Ohim, always in this order), then the same four as thin lines, cut to the range they use.
  // Over each, one pale line that says what moved.
  import { strip, fmt1 } from './colors.js';
  import { trendLast, trendRecent, shortDate } from '../engine/lately.js';
  let { visits = [] } = $props();
  const KEYS = ['rating', 'value', 'ome', 'ohim'], LINE = { rating: 'var(--b-8CC199)', value: 'var(--b-B0A47F)', ome: 'var(--b-7E8AA5)', ohim: 'var(--b-A37C9A)' };
  const has = x => x !== null && x !== undefined;
  const V = $derived(visits.filter(v => KEYS.some(k => has(v[k])))), n = $derived(V.length);
  // More than 10 visits: the last 7 keep their scores, the older ones become slivers
  const full = $derived(n > 10 ? 7 : n), old = $derived(n - full);
  const cols = $derived(`${old ? `repeat(${old}, minmax(2px, ${Math.min(6, 90 / old).toFixed(1)}px)) 4px ` : ''}repeat(${full}, minmax(0, 1fr))`);
  // Lines
  const W = 326, X0 = 14;
  const xs = $derived(V.flatMap(v => KEYS.map(k => v[k]).filter(has)));
  const lo = $derived(Math.max(0, Math.min(...xs) - 0.25)), hi = $derived(Math.min(10, Math.max(...xs) + 0.25));
  const H = $derived(Math.max(44, Math.min(130, (hi - lo) * 20)));
  const X = i => X0 + ((W - X0 - 5) * i) / Math.max(1, n - 1), Y = x => 3 + (1 - (x - lo) / (hi - lo || 1)) * (H - 6);
  const axes = $derived((() => { const step = hi - lo > 3.2 ? 2 : 1, out = []; for (let g = Math.ceil(lo); g <= hi; g++) if (g % step === 0) out.push(g); return out; })());
  const recent = $derived(n >= 5 ? 3 : 0);
  const paths = key => { const out = []; let c = []; V.forEach((v, i) => { if (has(v[key])) c.push(`${X(i).toFixed(1)},${Y(v[key]).toFixed(1)}`); else { if (c.length) out.push(c); c = []; } }); if (c.length) out.push(c); return out.map(p => p.join(' ')); };
</script>

{#if n >= 2}
  <div class="tr">
    <div class="ln">{trendLast(V)}</div>
    <div class="st" style:grid-template-columns={cols} role="img" aria-label="Rating, Value, Ome and Ohim, visit by visit">
      {#each KEYS as key}
        {#each V as v, i}{#if old && i === old}<span></span>{/if}<span class="c" class:o={i < old} class:w={has(v[key]) && v[key] >= 7} style:background={strip(key, v[key])}>{i >= old ? fmt1(v[key]) : ''}</span>{/each}
      {/each}
    </div>
    <div class="dt"><span>{shortDate(V[0].date)}</span>{#if old}<span>last {full}</span>{/if}<span>{shortDate(V[n - 1].date)}</span></div>
    {#if n >= 3}
      <div class="ln two">{trendRecent(V)}</div>
      <svg viewBox="0 0 {W} {H}" role="img" aria-label="The same scores as lines">
        {#if recent}<rect x={X(n - recent) - 5} y="0" width={W - X(n - recent) + 5} height={H} rx="8" fill="var(--b-F6F6EF)" />{/if}
        {#each axes as g}<line x1={X0} x2={W} y1={Y(g)} y2={Y(g)} stroke="var(--b-D5D6C8)" stroke-width="0.7" /><text x="9" y={Y(g) + 3} text-anchor="end">{g}</text>{/each}
        {#each KEYS as key}{#each paths(key) as p}<polyline points={p} fill="none" stroke={LINE[key]} stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" />{/each}{/each}
      </svg>
      <div class="dt"><span>{shortDate(V[0].date)}</span>{#if recent}<span style="position:absolute;left:{((X(n - recent) + W) / 2 / W) * 100}%;transform:translateX(-50%)">last 3</span>{:else}<span>{shortDate(V[n - 1].date)}</span>{/if}</div>
    {/if}
  </div>
{/if}

<style>
  .tr { margin-top: 18px; }
  .ln { font-size: 11px; color: var(--f-8C8A84); margin-bottom: 6px; } .ln.two { margin-top: 14px; }
  .st { display: grid; gap: 3px 2px; }
  .c { height: 24px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 300; color: var(--f-26281F); overflow: hidden; } .c.w { color: var(--f-FFFFFF); font-weight: 400; } .c.o { border-radius: 2px; }
  .dt { position: relative; display: flex; justify-content: space-between; font-size: 10px; color: var(--f-A2A09A); margin-top: 4px; min-height: 12px; }
  svg { display: block; width: 100%; height: auto; } text { font-size: 9px; fill: var(--f-A2A09A); }
</style>
