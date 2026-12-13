<script>
  import BackLabel from './BackLabel.svelte';
  // Incomplete page (mock-up 3): Drafts (select → discard or log anyway), Priority, Optional, then incomplete profiles.
  import { data, load, empName, locName } from './store.svelte.js';
  import { incompleteSection, missingOf, isPlanned, optionalUntil, visShort, visitTime, sameDayClash } from '../engine/visit.js';
  import { incompleteEmployee, incompleteLocation } from '../engine/completeness.js';
  import { liveFigures, shownCopy } from '../engine/live.js';
  import { byTime } from '../engine/compute.js';
  import { discardDrafts, logVisit } from '../data/visits.js';
  import { todayISO } from '../engine/everyday.js';
  import { esc } from './colors.js';
  import Dialog from './Dialog.svelte';
  let { onBack, onOpen, onEditProfile = () => {} } = $props();

  let D = $state.raw(data());
  let selected = $state([]), dialog = $state(null);
  const S = data().settings;
  const today = todayISO(S.timezone);
  const now = Date.now();

  const lists = $derived.by(() => {
    const by = { drafts: [], priority: [], optional: [] };
    for (const v of D.visits) { const s = incompleteSection(v, today, S); if (s) by[s].push(v); }
    by.drafts.sort((a, b) => (isPlanned(b, now, S.timezone) - isPlanned(a, now, S.timezone)) || ((visitTime(b, S.timezone) ?? 0) - (visitTime(a, S.timezone) ?? 0)));
    by.priority.sort(byTime).reverse(); by.optional.sort(byTime).reverse();
    return by;
  });
  const emps = $derived(D.employees.filter(e => !e.retired && !e.archived).map(e => ({ e, miss: incompleteEmployee(e, D.contacts) })).filter(x => x.miss.length));
  const locs = $derived(D.locations.filter(l => !l.archived).map(l => ({ l, miss: incompleteLocation(l, D.contacts) })).filter(x => x.miss.length));
  const count = $derived(lists.drafts.length + lists.priority.length + lists.optional.length);

  const wd = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const dayOf = d => (!d ? '—' : d === today ? 'Today' : wd(d));
  const age = v => Math.floor((now - Date.parse(v.createdAt || v.updatedAt || now)) / 86400000);
  const words = { date: 'date', duration: 'duration', location: 'location', fee: 'fee', tip: 'tip', employee: 'employee', rating: 'rating', codes: 'Ome/Ohim' };
  const toggle = id => (selected = selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);
  let pressT = null;
  const press = id => { pressT = setTimeout(() => { pressT = null; toggle(id); navigator.vibrate?.(10); }, 450); };
  const release = id => { if (pressT) { clearTimeout(pressT); pressT = null; selected.length ? toggle(id) : onOpen(id, 'edit'); } };
  const cancelPress = () => { if (pressT) { clearTimeout(pressT); pressT = null; } };

  const label = v => {
    const l = D.locMap.get(v.locationId), e = D.empMap.get(v.employeeId);
    return `${dayOf(v.date)}${v.start ? ' ' + v.start : ''}${l ? ' · ' + esc(locName(l)) : ''}${e ? ' · ' + esc(empName(e)) : ''}`;
  };
  function askDiscard() {
    const vs = selected.map(id => D.visits.find(v => v.id === id)).filter(Boolean);
    dialog = { q: `Discard ${vs.length} draft${vs.length > 1 ? 's' : ''}?`, s: vs.map(label).join(', ') + ". This can't be undone.",
      buttons: [{ label: `discard ${vs.length}`, kind: 'rf', act: async () => { await discardDrafts(selected); selected = []; dialog = null; D = await load(); } }, { label: 'keep', kind: 'g', act: () => (dialog = null) }] };
  }
  function askLog() {
    const vs = selected.map(id => D.visits.find(v => v.id === id)).filter(Boolean).sort(byTime);
    dialog = { q: `Log ${vs.length} draft${vs.length > 1 ? 's' : ''} as ${vs.length > 1 ? 'they are' : 'it is'}?`,
      s: vs.map(v => {
        const miss = missingOf(v).filter(m => !['codes', 'rating', 'employee'].includes(m)).map(m => words[m]);
        const clash = sameDayClash(v, D.visits).map(o => 'VIS ' + visShort(o.vis));
        return label(v) + (miss.length ? ' (no ' + miss.join(', ') + ')' : '') + (clash.length ? ` · <b>same day as ${clash.join(', ')}</b>` : '');
      }).join('<br>') + '<br>They appear in the log with what is known; only the available figures are counted.',
      buttons: [{ label: 'log anyway', kind: 'p', act: async () => {
        dialog = null;
        for (const v of vs) { const cur = data(); await logVisit(v, shownCopy(liveFigures(v, { ...cur.ctx, enriched: cur.enriched }))); await load(); }
        selected = []; D = await load();
      } }, { label: 'keep as drafts', kind: 'g', act: () => (dialog = null) }] };
  }
</script>

<div class="ip">
  <div class="top">
    <div class="tr"><button class="back" aria-label="Back" style:color="var(--f-918E8B)" onclick={onBack}><svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M23 11H2M11 1 1 11l10 10" fill="none" stroke="currentColor" stroke-width="1.2"/></svg><BackLabel /></button><span class="n0">{count}</span></div>
    <div class="h1">INCOMPLETE</div>
  </div>

  <section>
    <div class="sec"><span class="ttl">DRAFTS<span class="n">{lists.drafts.length}</span></span>{#if selected.length}<span class="nsel">{selected.length} selected</span>{/if}</div>
    {#each lists.drafts as v, i}
      {@const l = D.locMap.get(v.locationId)}{@const e = D.empMap.get(v.employeeId)}{@const planned = isPlanned(v, now, S.timezone)}
      <div class="card" class:first={i === 0} class:sel={selected.includes(v.id)}>
        <button class="box" class:on={selected.includes(v.id)} aria-label="Select" onclick={() => toggle(v.id)}></button>
        <button class="body" onpointerdown={() => press(v.id)} onpointerup={() => release(v.id)} onpointerleave={cancelPress} oncontextmenu={e => e.preventDefault()}>
          <div class="when"><b>{dayOf(v.date)}</b><br />{v.start || ''}</div>
          <div class="what">
            {#if l}<span class="loc">{locName(l)}</span>{:else}<span class="none">{v.fee == null && !e ? 'tip check' : 'missing: location'}</span>{/if}{#if e}{' '}· <span class="emp">{empName(e)}</span>{/if}
            <div class="tags">
              {#if planned}<span class="tag pl">planned</span>{/if}
              {#each missingOf(v).filter(m => !['rating', 'codes', 'employee', 'date'].includes(m)) as m}<span class="tag">{words[m]}</span>{/each}
              {#if age(v) >= S.draftReminderDays}<span class="tag old">{age(v)} days</span>{/if}
            </div>
          </div>
        </button>
        {#if i === 0 && !selected.length}<button class="fin" onclick={() => onOpen(v.id, 'edit')}>finish</button>{/if}
      </div>
    {/each}
  </section>

  {#each [['priority', 'PRIORITY'], ['optional', 'OPTIONAL']] as [k, title]}
    {#if lists[k].length}
    <section>
      <div class="sec"><span class="ttl">{title}<span class="n">{lists[k].length}</span></span></div>
      {#each lists[k] as v}
        {@const l = D.locMap.get(v.locationId)}{@const e = D.empMap.get(v.employeeId)}
        <button class="card row" onclick={() => onOpen(v.id, 'edit')}>
          <div class="when">{v.date ? wd(v.date) : '—'}<br />VIS {visShort(v.vis)}</div>
          <div class="what">
            {#if l}<span class="loc">{locName(l)}</span>{:else}<span class="none">missing: location</span>{/if} · {#if e}<span class="emp">{empName(e)}</span>{:else if v.employeeUnknown}<span class="none">Unknown</span>{:else}<span class="none">missing: employee</span>{/if}
            <div class="tags">
              {#each missingOf(v).filter(m => k === 'optional' || m !== 'codes') as m}<span class="tag">{words[m]}</span>{/each}
              {#if k === 'optional'}<span class="until">until {new Date(optionalUntil(v, S) + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>{/if}
            </div>
          </div>
        </button>
      {/each}
    </section>
    {/if}
  {/each}

  <section class="fam emps">
    <div class="sec"><span class="ttl">EMPLOYEES<span class="n">{emps.length}</span></span></div>
    {#each emps as x}<button class="card row" onclick={() => onEditProfile({ type: 'employee', id: x.e.id })}><div class="what"><span class="emp">{empName(x.e)}</span><div class="tags">{#each x.miss as m}<span class="tag">{m}</span>{/each}</div></div></button>{/each}
  </section>
  <section class="fam locs">
    <div class="sec"><span class="ttl">LOCATIONS<span class="n">{locs.length}</span></span></div>
    {#each locs as x}<button class="card row" onclick={() => onEditProfile({ type: 'location', id: x.l.id })}><div class="what"><span class="loc">{locName(x.l)}</span><div class="tags">{#each x.miss as m}<span class="tag">{m}</span>{/each}</div></div></button>{/each}
    <div style="height:90px"></div>
  </section>
</div>

{#if selected.length}
  <div class="selbar">
    <span>{selected.length} draft{selected.length > 1 ? 's' : ''}</span>
    <span class="sb">
      <button class="sbb g" onclick={() => (selected = [])}>cancel</button>
      <button class="sbb p" onclick={askLog}>log anyway</button>
      <button class="sbb r" onclick={askDiscard}>discard</button>
    </span>
  </div>
{/if}
{#if dialog}<Dialog {...dialog} onClose={() => (dialog = null)} />{/if}

<style>
  .ip { min-height: 100vh; background: var(--b-EDE9E6); color: var(--f-161813); }
  .top { padding: 44px 16px 0; }
  .tr { display: flex; align-items: center; justify-content: space-between; }
  .back { min-width: 44px; height: 44px; display: flex; align-items: center; flex: none; }
  .n0 { font-size: 11px; color: var(--f-666766); }
  .h1 { border-bottom: 1px solid var(--l-D5D1CE); padding-bottom: 6px; margin-top: 4px; font-size: 24px; font-weight: 300; letter-spacing: 0.03em; color: var(--f-3E3C3A); }
  section { padding: 18px 16px 6px; }
  .sec { display: flex; justify-content: space-between; align-items: baseline; margin: 0 0 10px; }
  .ttl { font-size: 20px; letter-spacing: 0.02em; color: var(--f-9A948F); } .n { font-size: 13px; margin-left: 6px; }
  .nsel { font-size: 11px; color: var(--f-5F5C59); }
  .card { width: 100%; text-align: left; background: var(--b-F7F5F3); border-radius: 14px; padding: 10px 12px; display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
  .card.first { background: var(--b-FBFAF8); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06); }
  .card.sel { box-shadow: 0 0 0 1.5px var(--b-8C8885) inset; }
  .body { flex: 1; display: flex; align-items: center; gap: 10px; text-align: left; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .when { width: 64px; font-size: 12px; color: var(--f-666766); line-height: 1.25; flex: none; } .when b { font-weight: 500; }
  .what { flex: 1; font-size: 15px; }
  .tags { margin-top: 3px; display: flex; gap: 4px; flex-wrap: wrap; align-items: center; }
  .tag { display: inline-flex; align-items: center; height: 18px; padding: 0 7px; border-radius: 999px; background: var(--b-E5E0DD); font-size: 10px; color: var(--f-5F5C59); }
  .tag.pl { background: var(--b-E7DCEB); color: var(--f-6E4F7C); } .tag.old { background: var(--b-F0DCC9); color: var(--f-7A4E25); }
  .until { font-size: 10px; color: var(--f-B4B1B9); }
  .loc { color: var(--f-9C7479); } .emp { color: var(--f-6E7D4C); } .none { color: var(--f-8C8A93); }
  .box { width: 22px; height: 22px; border-radius: 6px; flex: none; border: 1.5px solid var(--l-D5CFD8); }
  .box.on { background: var(--b-5F5C59); border-color: var(--l-5F5C59); }
  .fin { height: 32px; border-radius: 999px; background: var(--b-5F5C59); color: var(--f-FFFFFF); font-size: 13px; padding: 0 14px; flex: none; }
  .fam { border-top: 1px dashed; }
  .emps { background: var(--b-F6F7EF); border-color: var(--l-DDE1CF); } .emps .ttl { color: var(--f-8E9C6A); } .emps .card { background: var(--b-FDFDF9); }
  .locs { background: var(--b-F6F0F0); border-color: var(--l-E3D7D9); } .locs .ttl { color: var(--f-B08F93); } .locs .card { background: var(--b-FDFBFB); }
  .selbar { position: fixed; left: 16px; right: 16px; bottom: calc(92px + var(--safe-b)); height: 52px; border-radius: 999px; background: color-mix(in srgb, var(--b-FFFFFF) 80%, transparent);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); box-shadow: 0 6px 20px rgba(0, 0, 0, 0.08); display: flex; align-items: center; justify-content: space-between; padding: 0 8px 0 18px; z-index: 20; }
  .selbar > span:first-child { font-size: 13px; color: var(--f-3E3C3A); }
  .sb { display: flex; gap: 6px; }
  .sbb { height: 36px; border-radius: 999px; font-size: 13px; padding: 0 12px; }
  .sbb.g { border: 1px solid var(--l-C9C4C0); color: var(--f-666766); } .sbb.p { background: var(--b-5F5C59); color: var(--f-FFFFFF); } .sbb.r { background: var(--b-9C7479); color: var(--f-FFFFFF); }
</style>
