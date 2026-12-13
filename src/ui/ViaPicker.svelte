<script>
  // "Contact via" in the edit forms: a search picker. Locations in rose, employees in green (Olivier, 12 Dec).
  import { data, empName, locName } from './store.svelte.js';
  import { matches } from '../engine/everyday.js';
  let { value = $bindable(null), selfId = null } = $props();
  const D = data();
  let q = $state('');
  const sel = $derived(value ? (value.type === 'employee' ? { e: D.empMap.get(value.id) } : { l: D.locMap.get(value.id) }) : null);
  const results = $derived.by(() => {
    if (!q.trim()) return [];
    const ls = D.locations.filter(l => l.id !== selfId && !l.archived && [l.displayName, l.fullName, l.aliases].some(t => matches(t, q))).map(l => ({ type: 'location', id: l.id, name: locName(l) }));
    const es = D.employees.filter(e => e.id !== selfId && !e.retired && [empName(e), e.displayName, e.fullName].some(t => matches(t, q))).map(e => ({ type: 'employee', id: e.id, name: empName(e) }));
    return [...es, ...ls].sort((a, b) => a.name.localeCompare(b.name, 'vi')).slice(0, 8);
  });
  function pick(r) { value = { type: r.type, id: r.id }; q = ''; }
</script>

<div class="via">
  {#if sel && (sel.e || sel.l)}
    <div class="selr"><span class="vp" class:e={sel.e} class:l={sel.l}>{sel.e ? empName(sel.e) : locName(sel.l)}</span>
      <button class="x" aria-label="Remove contact via" onclick={() => (value = null)}>×</button></div>
  {:else}
    <input class="in" placeholder="search a person or place…" bind:value={q} autocomplete="off" spellcheck="false" />
    {#if results.length}<div class="res">{#each results as r}<button class="r" class:e={r.type === 'employee'} class:l={r.type === 'location'} onclick={() => pick(r)}>{r.name}</button>{/each}</div>{/if}
  {/if}
</div>

<style>
  .via { margin-top: 4px; }
  .in { width: 100%; border: 0; border-bottom: 1px solid var(--l-DADAD4); padding: 6px 0; font-size: 16px; background: transparent; outline: none; border-radius: 0; }
  .in:focus { border-bottom: 2px solid var(--ink, var(--l-666766)); }
  .res { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .r { height: 32px; border-radius: 999px; padding: 0 13px; font-size: 14px; background: var(--b-F6F6F3); }
  .r.e { color: var(--f-5E7350); background: var(--b-EEF0E6); } .r.l { color: var(--f-8E5A63); background: var(--b-F3EBEC); }
  .selr { display: flex; align-items: center; gap: 8px; min-height: 40px; }
  .vp { height: 32px; border-radius: 999px; padding: 0 16px; color: var(--f-FFFFFF); font-size: 16px; font-weight: 300; display: inline-flex; align-items: center; }
  .vp.e { background: var(--b-B9C49C); } .vp.l { background: var(--b-C2A8AB); }
  .x { width: 36px; height: 36px; font-size: 22px; color: var(--f-8C8A93); }
</style>
