<script>
  // Logs calendar (artboard 24): a calendar month, Monday first. A day's top third takes the rating colour, the rest
  // the value colour, with the employee and the total; two visits split the day into vertical halves. An empty day
  // starts a visit dated that day. The box at the top sums the calendar month.
  import { data } from './store.svelte.js';
  import { calendarMonth, shiftMonth } from '../engine/insights.js';
  import { subtotal } from '../engine/logs.js';
  import { groupOf, isBaseGroup } from '../engine/settings.js';
  import { tone } from './colors.js';
  let { today, onOpen, onNewAt } = $props();

  const D = data(), S = D.settings;
  import { recall, keepIn } from './session.js';
  let ym = $state(recall('logs:month', today.slice(0, 7)));
  $effect(() => keepIn('logs:month', ym));
  const M = $derived(calendarMonth(D.enriched, ym));
  const sub = $derived(subtotal(M.visits.map(f => ({ v: D.rawById.get(f.id) || f, f })), S));
  const firstYm = D.enriched.find(v => v.date)?.date.slice(0, 7) || ym;
  const title = $derived(new Date(ym + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }).toUpperCase());
  const th = x => Math.round(x / 1000).toLocaleString('en-US');
  const isBase = k => !k || isBaseGroup(S, groupOf(S, k));
  const base = $derived(sub.kinds.filter(x => isBase(x.kind)).reduce((n, x) => n + x.amount, 0));
  const nameOf = v => D.empMap.get(v.employeeId)?.displayName || (D.rawById.get(v.id)?.employeeUnknown ? '?' : '–');
  const total = v => (v.fee != null || v.tip != null ? (v.fee || 0) + (v.tip || 0) : null);
  const otherNames = S.kinds.filter(x => !isBase(x.name)).map(x => x.name).join(' + ');
</script>

<div class="cal">
  <div class="mh"><button aria-label="Previous month" disabled={ym <= firstYm} onclick={() => (ym = shiftMonth(ym, -1))}>‹</button><span>{title}</span>
    <button aria-label="Next month" disabled={ym >= today.slice(0, 7)} onclick={() => (ym = shiftMonth(ym, 1))}>›</button></div>
  <div class="box copy">
    <div class="bt"><span class="bv">{th(sub.total)}k</span><span class="sm">{sub.count} visit{sub.count === 1 ? '' : 's'} · {Math.round(sub.minutes / 6) / 10} h{#if sub.per90} · per 90 <b>{th(sub.per90)}k</b>{/if}</span></div>
    {#if sub.total}<div class="kb"><div style="width:{base / sub.total * 100}%"></div></div>
      <div class="kl"><span>{S.baseGroup} {th(base)}k</span><span>{sub.value != null ? 'median Value ' + sub.value.toFixed(1) : ''}{sub.c ? ' · C ' + sub.c : ''}</span><span>{otherNames} {th(sub.total - base)}k</span></div>{/if}
  </div>
  <div class="wd">{#each ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as d}<span>{d}</span>{/each}</div>
  <div class="grid">
    {#each Array(M.lead) as _}<span></span>{/each}
    {#each M.days as d (d.date)}
      {#if !d.visits.length}
        <button class="day empty" class:future={d.date > today} class:today={d.date === today} disabled={d.date > today} aria-label="New visit on {d.date}" onclick={() => onNewAt(d.date)}><span class="dn">{d.day}</span></button>
      {:else}
        <div class="day" class:today={d.date === today} class:split={d.visits.length > 1}>
          <span class="dn">{d.day}</span>{#if d.visits.some(v => !isBase(v.kind))}<i class="xb"></i>{/if}
          {#each d.visits.slice(0, 2) as v (v.id)}
            <button class="half" aria-label="Open visit" onclick={() => onOpen(v.id)}>
              <span class="r" style="background:{tone('rating', v.rating)}"></span>
              <span class="v" style="background:{tone('value', v.value)}"><span class="n">{nameOf(v)}</span><span class="t">{total(v) != null ? Math.round(total(v) / 1000) : '–'}</span></span>
            </button>
          {/each}
        </div>
      {/if}
    {/each}
  </div>
  <div class="lg"><span><i style="background:var(--b-BADEC1);height:5px"></i>top third: rating</span><span><i style="background:var(--b-CAC0A6)"></i>rest: value</span><span><i class="dot"></i>{otherNames}</span></div>
</div>

<style>
  .mh { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; }
  .mh button { width: 44px; height: 44px; font-size: 20px; color: var(--f-666766); } .mh button:disabled { opacity: 0.25; }
  .mh span { font-size: 20px; font-weight: 300; letter-spacing: 0.04em; }
  .box { background: var(--b-F8F6F4); border-radius: 20px; padding: 10px 14px; box-shadow: 0 6px 18px rgba(60, 40, 30, 0.08); }
  .bt { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; } .bv { font-size: 28px; font-weight: 300; }
  .sm { font-size: 11px; color: var(--f-666766); } .sm b { font-weight: 400; color: var(--f-3E3C3A); }
  .kb { height: 6px; border-radius: 3px; overflow: hidden; margin-top: 6px; background: var(--b-C2A8AB); } .kb div { height: 100%; background: var(--b-BDB6B2); }
  .kl { display: flex; justify-content: space-between; font-size: 10px; color: var(--f-666766); margin-top: 3px; }
  .wd { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; margin-top: 12px; } .wd span { text-align: center; font-size: 10px; letter-spacing: 0.06em; color: var(--f-8C8A93); }
  .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; margin-top: 4px; }
  .day { position: relative; height: 70px; border-radius: 10px; overflow: hidden; display: flex; gap: 0; }
  .day.split { gap: 1px; background: var(--b-F8F6F4); }
  .day.empty { background: var(--b-E5E0DD); } .day.future { background: transparent; border: 1px dashed var(--l-DDD8D4); }
  .day.today { box-shadow: inset 0 0 0 1.5px var(--b-5F5C59); }
  .dn { position: absolute; left: 5px; top: 3px; font-size: 10px; color: var(--f-3E3C3A); z-index: 1; pointer-events: none; } .empty .dn { color: var(--f-A29E9A); }
  .xb { position: absolute; right: 4px; top: 4px; width: 6px; height: 6px; border-radius: 50%; background: var(--b-C2A8AB); z-index: 1; }
  .half { flex: 1; min-width: 0; padding: 0; display: flex; flex-direction: column; align-items: stretch; text-align: left; }
  .r { height: 33%; } .v { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; padding: 0 3px 3px; overflow: hidden; }
  .n { font-size: 9px; color: var(--f-4E5C3C); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .t { font-size: 10px; color: var(--f-3E3C3A); }
  .split .n { font-size: 8.5px; } .split .t { font-size: 9px; } .split .v { padding: 0 2px 3px 3px; }
  .lg { display: flex; gap: 14px; align-items: center; margin-top: 10px; font-size: 10px; color: var(--f-666766); }
  .lg span { display: inline-flex; align-items: center; gap: 4px; } .lg i { width: 12px; height: 9px; display: inline-block; } .lg .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--b-C2A8AB); }
</style>
