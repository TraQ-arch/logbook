<script>
  // Logs, interim list until the Logs mock-up is approved: newest first, tap to open the visit.
  import { data, empName, locName } from './store.svelte.js';
  import { incompleteSection } from '../engine/visit.js';
  import { byTime } from '../engine/compute.js';
  import { todayISO } from '../engine/everyday.js';
  import { kNum } from './colors.js';
  let { onOpen, onIncomplete } = $props();
  const D = data();
  const today = todayISO(D.settings.timezone);
  const logged = D.visits.filter(v => v.state === 'logged').sort(byTime).reverse();
  const inc = D.visits.filter(v => incompleteSection(v, today, D.settings)).length;
  const wd = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  let n = $state(40);
</script>

<div class="page">
  <div class="head"><h1>Logs</h1><span class="sec small">{logged.length} visits</span></div>
  {#if inc}<button class="strip" onclick={onIncomplete}><span>INCOMPLETE</span><span>{inc}</span></button>{/if}
  {#each logged.slice(0, n) as v}
    {@const l = D.locMap.get(v.locationId)}{@const e = D.empMap.get(v.employeeId)}
    <button class="r" onclick={() => onOpen(v.id)}>
      <span class="d">{wd(v.date)}</span>
      <span class="w">{#if l}<span class="loc">{locName(l)}</span>{/if}{#if e} · <span class="emp">{empName(e)}</span>{/if}</span>
      <span class="t">{v.fee == null && v.tip == null ? '–' : kNum((v.fee || 0) + (v.tip || 0)) + 'k'}</span>
    </button>
  {/each}
  {#if n < logged.length}<button class="more" onclick={() => (n += 60)}>more</button>{/if}
</div>

<style>
  .strip { width: 100%; display: flex; justify-content: space-between; background: var(--card); border-radius: 14px; padding: 12px 14px; margin-bottom: 12px; font-size: 13px; letter-spacing: 0.08em; color: #5F5C59; }
  .r { width: 100%; display: grid; grid-template-columns: 92px 1fr auto; gap: 8px; padding: 11px 2px; border-bottom: 1px solid var(--line); text-align: left; font-size: 15px; align-items: baseline; }
  .d { font-size: 12px; color: var(--text2); } .t { color: var(--text2); font-weight: 300; }
  .loc { color: #9C7479; } .emp { color: #6E7D4C; }
  .more { width: 100%; height: 44px; color: var(--text2); }
</style>
