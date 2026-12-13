<script>
  // Logs (mock-ups 10 and 11): logged visits by pay cycle, newest first; a subtotal opens each cycle;
  // gap pills between visits far apart; incomplete strip; search. Tap a row to open the visit.
  import { onMount, tick } from 'svelte';
  import { data, empName, locName } from './store.svelte.js';
  import { incompleteSection, missingOf, visShort } from '../engine/visit.js';
  import { buildLogs, topCodes, visitText } from '../engine/logs.js';
  import { todayISO, matches } from '../engine/everyday.js';
  import { tone, ink, fmt1, kNum } from './colors.js';
  import LogsCalendar from './LogsCalendar.svelte';
  let { onOpen, onIncomplete, onNewAt = () => {}, highlight = null, logged = null, onShown = null } = $props();

  const D = data();
  const S = D.settings;
  const today = todayISO(S.timezone);
  import { recall, keepIn } from './session.js';
  // Logs open detailed (Olivier, 11 Dec); within a session the view, search and depth come back as left
  const mem = recall('logs', { view: 'detailed', q: '', shown: 6 });
  let view = $state(mem.view);
  let q = $state(mem.q), shown = $state(mem.shown);   // cycles rendered (more on scroll)
  $effect(() => keepIn('logs', { view, q, shown }));
  const setView = x => (view = x);

  const inc = { drafts: 0, priority: 0, optional: 0 };
  for (const v of D.visits) { const s = incompleteSection(v, today, S); if (s) inc[s]++; }
  const incWords = [['drafts', 'draft'], ['priority', 'priority'], ['optional', 'optional']].filter(([k]) => inc[k]).map(([k, w]) => `${inc[k]} ${w}${k === 'drafts' && inc[k] > 1 ? 's' : ''}`);

  const total = D.visits.filter(v => v.state === 'logged').length;
  const match = $derived(q.trim() ? v => matches(visitText(v, D.empMap.get(v.employeeId), D.locMap.get(v.locationId)), q) : null);
  const L = $derived(buildLogs(D.visits, D.enrichedById, S, today, match));

  // Codes
  const levelOf = sys => c => D.rules.find(r => r.system === sys && r.codes.includes(c))?.level;
  const sharedSet = new Set(S.sharedCodes || []);
  const codeCol = (sys, c, v) => {
    const l = levelOf(sys)(c);
    if (sharedSet.has(c) && v.omeCodes.includes(c) && v.ohimCodes.includes(c)) return 'var(--b-B9C49C)';
    if (l === S.scoring.bonusLevel) return 'var(--b-C1C1C1)';
    if (l === S.scoring.exclusiveLevel) return 'var(--b-C2A8AB)';
    return sys === 'Ome' ? 'var(--b-A5ACBA)' : 'var(--b-BCA4B3)';
  };
  const kindCols = ['var(--b-C2A8AB)', 'var(--b-9C7479)', 'var(--b-DDC5C8)', 'var(--b-B38E93)'];
  const kindCol = k => kindCols[Math.max(0, S.kinds.findIndex(x => x.name === k)) % kindCols.length];
  const tagCol = { 'BELOW FLOOR': 'var(--b-A0603A)', LEAN: 'var(--b-8C9AB0)', FAIR: 'var(--b-C5B983)', GENEROUS: 'var(--b-B08A5A)', OVERPAID: 'var(--b-A0603A)' };

  // Formatting
  const wk = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase();
  const dd = d => Number(d.slice(8));
  const range = c => `${new Date(c.start + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${new Date(c.end + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`.toUpperCase();
  const th = x => Math.round(x / 1000).toLocaleString('en-US');
  const hours = m => (Math.round(m / 6) / 10).toString();
  const signedK = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + th(Math.abs(x)) + 'k';
  const arrow = (x, fmt) => (x == null || Math.round(x * 100) === 0 ? null : { up: x > 0, t: fmt(Math.abs(x)) });
  const totalOf = v => (v.fee != null || v.tip != null ? (v.fee || 0) + (v.tip || 0) : null);
  const missWord = v => { const m = missingOf(v).filter(x => x !== 'date'); return m.length ? m[0] : null; };
  const incompleteOf = v => incompleteSection(v, today, S);

  // After logging: scroll to the new visit and mark it for a moment
  let flash = $state(highlight), banner = $state(logged);
  onMount(async () => {
    if (!highlight) return;
    onShown?.();
    const i = L.cycles.findIndex(c => c.rows.some(r => r.v.id === highlight));
    if (i >= shown) shown = i + 1;
    await tick();
    document.querySelector(`[data-id="${highlight}"]`)?.scrollIntoView({ block: 'center' });
    setTimeout(() => (flash = null), 2200); setTimeout(() => (banner = null), 3500);
  });
  function more(e) { const el = document.scrollingElement; if (el.scrollTop + el.clientHeight > el.scrollHeight - 600 && shown < L.cycles.length) shown += 4; }
</script>

<svelte:window onscroll={more} />

<div class="page logs">
  <div class="head"><h1>Logs</h1><span class="sec small">{q.trim() ? `${L.count} of ${total}` : total} visits</span></div>
  {#if banner}<div class="banner">VIS {visShort(banner)} logged</div>{/if}
  <div class="views">
    <button class="vw" class:on={view === 'condensed'} onclick={() => setView('condensed')}>condensed</button>
    <button class="vw" class:on={view === 'detailed'} onclick={() => setView('detailed')}>detailed</button>
    <button class="vw" class:on={view === 'calendar'} onclick={() => setView('calendar')}>calendar</button>
  </div>
  {#if view === 'calendar'}
    {#if incWords.length}<button class="strip" onclick={onIncomplete}><span>INCOMPLETE · {incWords.join(' · ')}</span><span>→</span></button>{/if}
    <LogsCalendar {today} {onOpen} {onNewAt} />
  {:else}
  <label class="search"><span class="sr">Search visits</span>
    <input type="search" placeholder="SEARCH VISITS…" bind:value={q} autocomplete="off" spellcheck="false" />
    {#if q}<button class="clr" aria-label="Clear search" onclick={() => (q = '')}>✕</button>
    {:else}<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--f-C9C4C0)" /><path d="m9.5 9.5 3.5 3.5" stroke="var(--f-C9C4C0)" /></svg>{/if}
  </label>
  {#if incWords.length}<button class="strip" onclick={onIncomplete}><span>INCOMPLETE · {incWords.join(' · ')}</span><span>→</span></button>{/if}

  {#each L.cycles.slice(0, q.trim() ? L.cycles.length : shown) as c (c.key)}
    {@const s = c.sub}{@const cnt = arrow(c.cmp?.count, x => String(Math.round(x)))}{@const p = arrow(c.cmp?.per90, x => Math.round(x * 100) + '%')}
    <div class="sub copy">
      <div class="st"><span class="rg">{range(c)}{#if c.current}{' '}<span class="cur">· current</span>{/if}</span><span class="tot">{th(s.total)}<span class="k">k</span></span></div>
      <div class="grid">
        <div><span class="lb">visits</span><b>{s.count}</b>{#if cnt}{' '}<span class={cnt.up ? 'up' : 'dn'}>{cnt.up ? '▲' : '▼'}{cnt.t}</span>{/if}</div>
        <div><span class="lb">hours</span><b>{hours(s.minutes)}</b></div>
        <div><span class="lb">fee · tip</span><b class="ft">{th(s.fee)} + {th(s.tip)}</b></div>
        <div class="r"><span class="lb">per 90</span><b>{s.per90 == null ? '–' : th(s.per90)}{#if s.per90 != null}<span class="k">k</span>{/if}</b>{#if p}{' '}<span class={p.up ? 'warn' : 'dn'}>{p.up ? '▲' : '▼'}{p.t}</span>{/if}</div>
      </div>
      {#if s.total}
        <div class="bar">{#each s.kinds as k}<div style="width:{(k.amount / s.total) * 100}%;background:{kindCol(k.kind)}"></div>{/each}</div>
      {/if}
      <div class="sl"><span>{s.kinds.map(k => `${k.kind} ${th(k.amount)}`).join(' · ')}</span>
        <span>{`Value ${fmt1(s.value)} · C ${s.c}`}{#if c.cmp}{` · vs last cycle ${signedK(c.cmp.vsLast)}`}{/if}</span></div>
    </div>

    {#each c.items as it}
      {#if it.gap}<div class="gap">{it.gap}d gap</div>
      {:else}
        {@const v = it.v}{@const f = it.f}{@const e = D.empMap.get(v.employeeId)}{@const l = D.locMap.get(v.locationId)}{@const miss = incompleteOf(v) ? missWord(v) : null}
        <button class="row" class:det={view === 'detailed'} class:flash={flash === v.id} data-id={v.id} onclick={() => onOpen(v.id)}>
          <div class="gut"><b>{dd(v.date)}</b><span>{wk(v.date)}</span></div>
          <div class="main">
            <div class="line">
              <span class="c" style="background:{tone('rating', v.rating)};color:{v.rating == null ? 'var(--f-9A98A0)' : ink('rating', v.rating)}">{fmt1(v.rating)}</span>
              <span class="c" style="background:{tone('value', f?.value)};color:{f?.value == null ? 'var(--f-9A98A0)' : ink('value', f.value)}">{fmt1(f?.value)}</span>
              {#if view === 'condensed'}
                <span class="who"><span class="emp">{e ? empName(e) : v.employeeUnknown ? 'Unknown' : '–'}</span></span>
                <span class="pp">
                  {#if f?.ome != null}<span class="t" style="background:{tone('ome', f.ome)};color:{ink('ome', f.ome)}">{fmt1(f.ome)}{#if f.omeBonus}<sup>•</sup>{/if}</span>{/if}
                  {#if f?.ohim != null}<span class="t" style="background:{tone('ohim', f.ohim)};color:{ink('ohim', f.ohim)}">{fmt1(f.ohim)}{#if f.ohimBonus}<sup>•</sup>{/if}</span>{/if}
                  {#if miss}<span class="t miss">{miss}</span>{/if}
                </span>
                <span class="amt">{totalOf(v) == null ? '–' : kNum(totalOf(v))}{#if totalOf(v) != null}<span class="k">k</span>{/if}</span>
              {:else}
                <span class="who two"><span class="emp">{e ? empName(e) : v.employeeUnknown ? 'Unknown' : '–'}</span><br /><span class="loc">{l ? locName(l) : '–'}</span>{#if v.kind}{' '}<span class="kd">{v.kind}</span>{/if}</span>
                <span class="money">
                  <span class="amt">{totalOf(v) == null ? '–' : kNum(totalOf(v))}{#if totalOf(v) != null}<span class="k">k</span>{/if}</span>
                  <span class="ftv">{v.fee == null ? '–' : kNum(v.fee)} + {v.tip == null ? '–' : kNum(v.tip)}</span>
                  {#if f?.tag}<span class="tag" style="color:{tagCol[f.tag] || 'var(--f-666766)'}">{f.tag}</span>{/if}
                </span>
              {/if}
            </div>
            {#if view === 'detailed'}
              <div class="codes">
                <span class="side">{#each topCodes(v.omeCodes, levelOf('Ome')) as c}<span class="t" style="background:{codeCol('Ome', c, v)}">{c}</span>{/each}</span>
                {#if f?.ome != null}<span class="sc ome">{fmt1(f.ome)}{#if f.omeBonus}<i>{` +${f.omeBonus.toFixed(1)}`}</i>{/if}</span>{/if}
                {#if f?.ohim != null}<span class="sc ohim">{fmt1(f.ohim)}{#if f.ohimBonus}<i>{` +${f.ohimBonus.toFixed(1)}`}</i>{/if}</span>{/if}
                {#if miss}<span class="t miss">{miss}</span>{/if}
                <span class="side r">{#each topCodes(v.ohimCodes, levelOf('Ohim')) as c}<span class="t" style="background:{codeCol('Ohim', c, v)}">{c}</span>{/each}</span>
              </div>
              {#if v.highlights}<div class="hl">{v.highlights}</div>{/if}
              {#if v.notes}<div class="nt">{v.notes}</div>{/if}
            {/if}
          </div>
        </button>
      {/if}
    {/each}
  {:else}
    <div class="none sec">{q.trim() ? 'No match.' : 'No visit yet.'}</div>
  {/each}
  {/if}
</div>

<style>
  .views { display: flex; gap: 6px; }
  .vw { height: 30px; border-radius: 999px; padding: 0 14px; font-size: 13px; border: 1px solid var(--line); color: var(--text2); }
  .vw.on { background: var(--act); border-color: var(--act); color: var(--f-FFFFFF); }
  .vw:disabled { opacity: 0.45; }
  .search { margin-top: 10px; height: 40px; border-radius: 999px; background: var(--b-F7F5F3); border: 1px solid var(--l-DFDAD6); display: flex; align-items: center; padding: 0 8px 0 14px; gap: 6px; }
  .search input { flex: 1; min-width: 0; border: 0; background: transparent; outline: none; font-size: 14px; letter-spacing: 0.03em; color: var(--text); }
  .search input::placeholder { color: var(--f-A29E9A); font-size: 12px; letter-spacing: 0.04em; }
  .search input::-webkit-search-cancel-button { display: none; }
  .search svg { margin-right: 6px; }
  .clr { width: 32px; height: 32px; color: var(--muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .strip { width: 100%; margin-top: 10px; display: flex; justify-content: space-between; align-items: center; background: var(--card); border-radius: 14px; padding: 10px 14px; font-size: 12px; letter-spacing: 0.06em; color: var(--f-5F5C59); }
  .banner { margin: -8px 0 10px; font-size: 12px; letter-spacing: 0.06em; color: var(--text2); }

  .sub { background: var(--card); border-radius: 14px; padding: 10px 12px; margin: 14px 0 6px; }
  .st { display: flex; justify-content: space-between; align-items: baseline; }
  .rg { font-size: 13px; letter-spacing: 0.06em; color: var(--f-3E3C3A); } .cur { font-size: 10px; letter-spacing: 0; color: var(--f-8C8A93); }
  .tot { font-size: 20px; font-weight: 300; color: var(--f-3E3C3A); }
  .k { font-size: 9px; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; margin-top: 6px; font-size: 10px; color: var(--text2); }
  .grid .r { text-align: right; }
  .lb { display: block; font-size: 8px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text2); }
  .grid b { font-size: 15px; font-weight: 300; color: var(--f-3E3C3A); } .grid b.ft { font-size: 13px; }
  .up { color: var(--f-A0603A); } .dn { color: var(--f-7E8AA5); } .warn { color: var(--f-A0603A); }
  .bar { display: flex; height: 6px; border-radius: 3px; overflow: hidden; margin-top: 8px; }
  .sl { display: flex; justify-content: space-between; gap: 8px; font-size: 10px; color: var(--text2); margin-top: 4px; }

  .row { width: 100%; display: flex; gap: 8px; padding: 7px 0; border-bottom: 1px solid var(--l-DFDAD6); text-align: left; align-items: center; transition: background 0.6s; }
  .row.det { align-items: flex-start; padding: 9px 0; }
  .row.flash { background: var(--b-E5E0DD); }
  .gut { width: 34px; flex: none; text-align: center; line-height: 1.05; }
  .det .gut { padding-top: 2px; }
  .gut b { display: block; font-size: 17px; font-weight: 300; color: var(--f-3E3C3A); }
  .gut span { font-size: 8px; letter-spacing: 0.06em; color: var(--f-8C8A93); }
  .main { flex: 1; min-width: 0; }
  .line { display: flex; align-items: center; gap: 6px; }
  .c { width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 300; flex: none; }
  .who { flex: 1; min-width: 0; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .who.two { line-height: 1.15; }
  .emp { color: var(--f-6E7D4C); } .loc { color: var(--f-9C7479); font-size: 12px; } .kd { font-size: 10px; color: var(--f-8C8A93); }
  .pp { display: flex; gap: 3px; flex: none; }
  .t { display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; height: 18px; padding: 0 6px; font-size: 10px; font-weight: 300; color: var(--f-FFFFFF); }
  .t sup { font-size: 8px; margin-left: 1px; }
  .t.miss { background: var(--b-F0DCC9); color: var(--f-7A4E25); }
  .amt { width: 46px; text-align: right; font-size: 15px; font-weight: 300; color: var(--f-3E3C3A); flex: none; }
  .money { display: flex; flex-direction: column; align-items: flex-end; line-height: 1.15; flex: none; }
  .money .amt { width: auto; }
  .ftv { font-size: 10px; color: var(--text2); }
  .tag { font-size: 9px; font-weight: 700; letter-spacing: 0.04em; }
  .codes { display: flex; align-items: center; gap: 5px; margin-top: 6px; }
  .codes .t { height: 16px; padding: 0 4px; font-size: 9px; }
  .side { display: flex; flex-wrap: wrap; gap: 2px; flex: 1; min-width: 0; } .side.r { justify-content: flex-end; }
  .sc { font-size: 12px; flex: none; } .sc i { font-style: normal; font-size: 10px; color: var(--f-9A98A0); }
  .sc.ome { color: var(--f-7E8AA5); } .sc.ohim { color: var(--f-A37C9A); }
  .hl { font-size: 12px; color: var(--text2); font-style: italic; margin-top: 3px; }
  .nt { font-size: 12px; color: var(--text2); margin-top: 2px; }
  .gap { align-self: center; margin: 4px 0 4px 46px; height: 18px; border-radius: 999px; background: var(--b-E5E0DD); font-size: 10px; color: var(--f-7A7672); padding: 0 9px; display: inline-flex; align-items: center; }
  .none { padding: 40px 0; text-align: center; }
</style>
