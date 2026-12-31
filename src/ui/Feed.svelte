<script>
  import { openGloss, holdGloss, recGloss, paceGloss } from './glossary.svelte.js';
  import BackLabel from './BackLabel.svelte';
  // Recommendations feed (artboard 23): the four categories in full, split base kind / the others.
  import { data } from './store.svelte.js';
  import { recommendations } from '../engine/labels.js';
  import { recGroupMatch } from '../engine/insights.js';
  import { todayISO } from '../engine/everyday.js';
  import { groupOf, isBaseGroup } from '../engine/settings.js';
  import { ptone } from './profile.js';
  import { fmt1 } from './colors.js';
  import { CATS, listOf, why, under } from './recs.js';
  import { itemOf } from './items.js';
  let { onBack, onOpenProfile, onLog } = $props();

  const D = data(), S = D.settings, today = todayISO(S.timezone);
  const R = recommendations({ employees: D.employees, enriched: D.enriched, rawById: D.rawById, rules: D.rules, settings: S, reessayer: D.reessayer, asOf: today });
  const baseName = S.baseGroup || 'base', otherName = S.kinds.filter(x => !isBaseGroup(S, groupOf(S, x.name))).map(x => x.name).join(' + ') || 'other';
  import { recall, keepIn } from './session.js';
  const mem = recall('feed', { side: 'base', only: 'all', lately: false });
  let side = $state(mem.side), only = $state(mem.only), lately = $state(!!mem.lately), sheet = $state(null);
  $effect(() => keepIn('feed', { side, only, lately }));
</script>

<div class="page fd">
  <div class="top"><button class="back" aria-label="Back" style:color="var(--f-666766)" onclick={onBack}><svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M23 11H2M11 1 1 11l10 10" fill="none" stroke="currentColor" stroke-width="1.2" /></svg><BackLabel /></button>
    <span class="sw"><button class:on={side === 'base'} onclick={() => (side = 'base')}>{baseName}</button><button class:on={side === 'other'} onclick={() => (side = 'other')}>{otherName}</button></span></div>
  <div class="hd">RECOMMENDATIONS</div>
  <div class="tabs"><button class="chip" class:on={only === 'all'} onclick={() => (only = 'all')}>all</button>{#each CATS as [k, t]}<button class="chip" class:on={only === k} onclick={() => (only = k)}>{t}</button>{/each}</div>
  {#each CATS.filter(([k]) => only === 'all' || only === k) as [key, title]}
    {@const list = listOf(R, key, lately).filter(recGroupMatch(S, side))}
    <div class="card sec">
      <div class="st"><span>{title.toUpperCase()}</span><span class="n">{list.length}</span></div>
      {#if key === 'bestValue'}<div class="vw"><button class:on={!lately} onclick={() => (lately = false)}>overall</button><button class:on={lately} onclick={() => (lately = true)}>lately</button>{#if lately}<small>better than their own average</small>{/if}</div>{/if}
      {#each list as r (r.id)}
        {@const it = itemOf(D, 'employee', r.id, today)}
        {#if it}<button class="rr" use:holdGloss={() => recGloss(key, { ...r, title: it.name })} onclick={() => onOpenProfile({ type: it.type, id: it.id })}>
          <span class="c" style="background:{ptone('employee', 'rating', r.rating)};color:{r.rating != null ? 'var(--f-FFFFFF)' : 'var(--f-9D9A96)'}">{fmt1(r.rating)}</span>
          <span class="rm"><span class="rn">{it.name}{#if r.reessayer}{' '}<span class="ree">RÉE</span>{/if}</span><span class="rs">{under(key, r) || it.loc?.displayName || '–'}</span></span>
          <span class="rw"><b>{why(key, r).big}</b><small>{why(key, r).sub}</small></span></button>{/if}
      {:else}<div class="none">Nobody today.</div>{/each}
    </div>
  {/each}
</div>

<style>
  .fd { padding-top: 36px; }
  .top { display: flex; justify-content: space-between; align-items: center; } .back { min-width: 44px; height: 44px; display: flex; align-items: center; flex: none; }
  .hd { font-size: 24px; font-weight: 300; letter-spacing: 0.03em; color: var(--f-3E3C3A); border-bottom: 1px solid var(--l-D5D1CE); padding: 4px 0 6px; }
  .sw { display: flex; border: 1px solid var(--l-D5D1CE); border-radius: 999px; overflow: hidden; }
  .sw button { height: 30px; padding: 0 12px; font-size: 12px; color: var(--f-5F5C59); } .sw button.on { background: var(--b-5F5C59); color: var(--f-FFFFFF); }
  .tabs { display: flex; gap: 6px; margin: 10px 0 0; overflow-x: auto; scrollbar-width: none; }
  .chip { flex: none; white-space: nowrap; height: 32px; border-radius: 999px; border: 1px solid var(--l-D5D1CE); background: var(--b-F7F5F3); font-size: 12px; color: var(--f-5F5C59); padding: 0 11px; }
  .chip.on { background: var(--b-5F5C59); border-color: var(--l-5F5C59); color: var(--f-FFFFFF); }
  .sec { margin-top: 12px; padding: 12px 14px 6px; }
  .st { display: flex; justify-content: space-between; font-size: 13px; letter-spacing: 0.1em; color: var(--f-3E3C3A); margin-bottom: 4px; } .n { font-size: 11px; color: var(--f-666766); letter-spacing: 0; }
  .rr { display: grid; grid-template-columns: 36px 1fr auto; gap: 10px; align-items: center; padding: 7px 0; border-top: 1px solid var(--l-E6E1DD); width: 100%; text-align: left; }
  .c { width: 36px; height: 36px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 300; }
  .rm { display: flex; flex-direction: column; min-width: 0; } .rn { font-size: 16px; color: var(--f-4E5C3C); } .rs { font-size: 11px; color: var(--f-9C7479); }
  .ree { font-size: 9px; letter-spacing: 0.06em; color: var(--f-7E9A3C); }
  .rw { display: flex; flex-direction: column; align-items: flex-end; } .rw b { font-size: 18px; font-weight: 300; color: var(--f-3E3C3A); } .rw small { font-size: 9px; color: var(--f-A29E9A); }
  .vw { display: flex; gap: 18px; font-size: 14px; align-items: center; } .vw button { min-height: 44px; padding: 0; color: var(--f-767E88); } .vw .on { color: var(--f-3E3C3A); font-weight: 500; } .vw small { margin-left: auto; font-size: 12px; color: var(--f-767E88); }
  .none { font-size: 12px; color: var(--f-9D9A96); padding: 8px 0; }
</style>
