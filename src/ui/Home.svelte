<script>
  import { openGloss, holdGloss, recGloss, paceGloss } from './glossary.svelte.js';
  import { db, getMeta, setMeta, currentSettings } from '../data/db.js';
  import { backupDue } from '../data/store.js';
  import DropboxCard from './DropboxCard.svelte';
  import { status as syncStatus, isWaiting, startConnect } from '../data/sync.js';
  import { payPeriod, todayISO, formatK } from '../engine/everyday.js';
  import { load as loadStore, empName, locName } from './store.svelte.js';
  import { homeDrafts, incompleteSection, missingOf, visitTime } from '../engine/visit.js';
  import { discardDrafts } from '../data/visits.js';
  import { esc } from './colors.js';
  import Dialog from './Dialog.svelte';
  import { busy } from './motion.js';
  import { pulse, weeklyLine, rhythm, nearYou, recGroupMatch } from '../engine/insights.js';
  import { recommendations } from '../engine/labels.js';
  import { ptone, k } from './profile.js';
  import { CATS, listOf, why, under } from './recs.js';
  import FormulaCard from './FormulaCard.svelte';
  import { fmt1 } from './colors.js';
  import { itemOf } from './items.js';
  import { groupOf, isBaseGroup } from '../engine/settings.js';
  let { onSettings, version, onFinish, onIncomplete, onFeed = () => {}, onInsights = () => {}, onOpenProfile = () => {}, onLog = () => {} } = $props();

  // Stage 4: pulse line, weekly line, Near You, recommendations (Mù / XB + FT), rhythm
  import { recall, keepIn } from './session.js';
  const mem = recall('home', { recTab: 'bestValue', side: 'base', lately: false });
  let pos = $state(null), recTab = $state(mem.recTab), side = $state(mem.side), lately = $state(!!mem.lately), sheet = $state(null);
  $effect(() => keepIn('home', { recTab, side, lately }));
  if (typeof navigator !== 'undefined') navigator.geolocation?.getCurrentPosition(p => (pos = { lat: p.coords.latitude, lng: p.coords.longitude }), () => {}, { maximumAge: 120000, timeout: 10000 });

  let state = $state(null);
  const fmt = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  async function load() {
    const s = await currentSettings();
    const today = todayISO(s.timezone);
    const period = payPeriod(today, s.periodStartDay);
    const visits = await db.visits.where('state').equals('logged').toArray();
    const inPeriod = visits.filter(v => v.date >= period.start && v.date <= period.end);
    const proposals = (await getMeta('proposals')) || [];
    const locs = new Map((await db.locations.toArray()).map(l => [l.id, l]));
    const D = await loadStore();
    const now = Date.now();
    const S = D.settings;
    const others = S.kinds.filter(x => !isBaseGroup(S, groupOf(S, x.name))).map(x => x.name);
    state = {
      D, S, P: pulse(D.enriched, S, today), W: weeklyLine(D.enriched, today), R: rhythm(D.enriched, 10),
      recs: recommendations({ employees: D.employees, enriched: D.enriched, rawById: D.rawById, rules: D.rules, settings: S, reessayer: D.reessayer, asOf: today }),
      baseName: S.baseGroup || 'base', otherName: others.join(' + ') || 'other',
      open: homeDrafts(D.visits, now, D.settings.timezone).map(v => ({ v, l: D.locMap.get(v.locationId), e: D.empMap.get(v.employeeId), mins: Math.round((now - visitTime(v, D.settings.timezone)) / 60000) })),
      incomplete: D.visits.filter(v => incompleteSection(v, today, D.settings)).length,
      today, period, empty: !visits.length,
      spent: inPeriod.reduce((n, v) => n + (v.fee || 0) + (v.tip || 0), 0), count: inPeriod.length,
      backup: await backupDue(db, s.backupReminderDays),
      sync: await syncStatus(),
      notices: ((await getMeta('notices')) || []).filter(n => !n.seen),
      proposals: proposals.filter(p => !p.dismissed).map(p => ({ ...p, loc: locs.get(p.locationId), count: visits.filter(v => v.locationId === p.locationId).length })),
    };
  }
  $effect(() => { version; busy(load()); });

  async function answer(p, yes) {
    const all = (await getMeta('proposals')) || [];
    if (yes && p.type === 'prefix') { await db.locations.update(p.locationId, { prefix: p.to }); }
    await setMeta('proposals', all.map(x => (x.locationId === p.locationId && x.type === p.type ? { ...x, dismissed: true, answer: yes ? 'yes' : 'not now' } : x)));
    load();
  }
  // Hold an open-visit card to discard that draft (with a confirmation)
  let dialog = $state(null), pressT = null;
  let at = null;
  const hold = (e, o) => { if (e.target.closest('button')) return; at = { x: e.clientX, y: e.clientY }; pressT = setTimeout(() => { pressT = null; navigator.vibrate?.(10); askDiscard(o); }, 500); };
  const moved = e => { if (pressT && at && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 10) letGo(); };
  const letGo = () => { if (pressT) { clearTimeout(pressT); pressT = null; } };
  function askDiscard(o) {
    const who = [o.l && `<span class="loc">${esc(locName(o.l))}</span>`, o.e && `<span class="emp">${esc(empName(o.e))}</span>`].filter(Boolean).join(' · ');
    dialog = { q: 'Discard this draft?', s: `${o.v.date === state.today ? 'Today' : dateLabel(o.v.date)}${o.v.start ? ' ' + o.v.start : ''}${who ? ' · ' + who : ''}. This can't be undone.`,
      buttons: [{ label: 'discard', kind: 'rf', act: async () => { await discardDrafts([o.v.id]); dialog = null; load(); } }, { label: 'keep', kind: 'g', act: () => (dialog = null) }] };
  }
  const th = x => Math.round(x / 1000).toLocaleString('en-US');
  const mny = x => (x >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : Math.round(x / 1000) + 'k');
  const weekday = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long' });
  const avg = xs => { const a = xs.filter(x => x != null); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; };
  const ago = m => (m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : Math.round(m / 1440) + ' days');
  const dateLabel = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
</script>

<div class="page">
  <div class="head"><h1>Home</h1><span class="sec">{state ? dateLabel(state.today) : ''} <button class="gear" aria-label="Settings" onclick={onSettings}>⚙</button></span></div>
  {#if state}
    {#each state.open.slice(0, 4) as o}
      <div class="open" data-open={o.v.id} role="group" aria-label="Open visit" onpointerdown={e => hold(e, o)} onpointermove={moved} onpointerup={letGo} onpointerleave={letGo} onpointercancel={letGo} oncontextmenu={e => e.preventDefault()}>
        <div class="ot">{#if o.mins < 0}<span class="ok">PLANNED VISIT</span><span class="om">in {ago(-o.mins)}</span>
          {:else}<span class="ok">OPEN VISIT</span><span class="om">started {o.v.start} · {ago(o.mins)} ago</span>{/if}</div>
        <div class="ow"><span class="owd">{o.v.date === state.today ? 'Today' : dateLabel(o.v.date)} {o.v.start}</span>{#if o.v.duration}<span class="od">{o.v.duration}p</span>{/if}</div>
        <div class="op">{#if o.l}<span class="lp">{locName(o.l)}</span>{/if}{#if o.e}<span class="ep">{empName(o.e)}</span>{/if}</div>
        <div class="of"><span class="om">{missingOf(o.v).length ? 'missing: ' + missingOf(o.v).filter(m => m !== 'date').map(m => (m === 'codes' ? 'codes' : m)).join(' · ') : ''}</span><button class="fin" onclick={() => onFinish(o.v.id)}>{o.mins < 0 ? 'open →' : 'finish →'}</button></div>
      </div>
    {/each}
    {#if state.empty}
      <DropboxCard {onSettings} />
    {:else if state.sync.connected && state.sync.needsSignIn}
      <button class="wl" onclick={startConnect}>Dropbox signed out · connect again</button>
    {:else if state.sync.connected && isWaiting(state.sync)}
      <button class="wl" onclick={onSettings}>not in Dropbox since {state.sync.lastOkAt ? Math.max(1, Math.floor((Date.now() - Date.parse(state.sync.lastOkAt)) / 86400000)) + ' d' : 'the start'} · Settings › Sync</button>
    {:else if state.backup.due && !state.sync.connected}
      <div class="card paper stack soft">
        <h2 class="warn">Backup</h2>
        <p>{state.backup.last ? `Last backup ${Math.floor((Date.now() - Date.parse(state.backup.last)) / 86400000)} days ago.` : 'No backup yet.'}</p>
        <button class="pill" onclick={onSettings}>back up now</button>
      </div>
    {/if}
    {#if !state.empty}<FormulaCard onDone={load} />{/if}
    {#each state.notices as n}
      <div class="notice sec small"><span>{n.text}</span><button onclick={async () => { await setMeta('notices', ((await getMeta('notices')) || []).map(x => (x.text === n.text && x.at === n.at ? { ...x, seen: true } : x))); load(); }}>✕</button></div>
    {/each}
    {#each state.proposals as p}
      <div class="card paper stack">
        <h2>Prefix</h2>
        <p><b>{p.loc?.displayName}</b> · {p.count ?? 3} visits. Switch x → cs?</p>
        <div style="display:flex;gap:10px"><button class="pill" onclick={() => answer(p, true)}>switch</button><button class="pill ghost" onclick={() => answer(p, false)}>not now</button></div>
      </div>
    {/each}
    {#if !state.empty}
      {@const P = state.P}{@const W = state.W}
      {#if state.incomplete}<button class="strip" onclick={onIncomplete}><span>INCOMPLETE · {state.incomplete}</span><span>→</span></button>{/if}
      <!-- Spending (artboard 50): this week and the pay cycle, side by side -->
      <div class="h2"><h2>Spending</h2><button onclick={onInsights}>insights →</button></div>
      <div class="tiles">
        <button class="tile" onclick={onInsights}><span class="tt">This week</span><span class="tn">{mny(W.spent)}</span>
          <span class="tx">{#if W.usual}<b>{th(Math.abs(W.usual - W.spent))}k {W.spent <= W.usual ? 'less' : 'more'}</b> than usual {W.dayIdx === 6 ? 'for a week' : 'by ' + weekday(state.today)}{:else}first weeks{/if}</span>
          {#if W.usual}{@const m = Math.max(W.usual, W.spent) * 1.15}<span class="tb"><i style="width:{(W.spent / m) * 100}%"></i><u style="left:{(W.usual / m) * 100}%"></u></span><span class="tf">mark: usual by today</span>{/if}</button>
        <button class="tile tap" onclick={() => openGloss(paceGloss(P, new Date(P.end + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })))}><span class="tt">Pay cycle · day {P.day} of {P.len}</span><span class="tn">{mny(P.spent)}</span>
          <span class="tx">{#if P.cap && P.spent > P.cap}<b class="ovr">{mny(P.spent - P.cap)} over</b> the cap{:else}Heading for {mny(P.pace)}{#if P.cap}, <b class:ovr={P.pace > P.cap}>{mny(Math.abs(P.cap - P.pace))} {P.pace > P.cap ? 'over' : 'under'}</b> the cap{/if}{/if}</span>
          {#if P.cap || P.pace}{@const m = Math.max(P.cap || 0, P.pace || 0, P.spent, 1)}<span class="tb"><em style="width:{Math.min(100, (P.pace / m) * 100)}%"></em><i class:over={P.cap && P.pace > P.cap} style="width:{(P.spent / m) * 100}%"></i><u style="left:{P.elapsed * 100}%"></u></span><span class="tf">mark: today · light: pace</span>{/if}</button>
      </div>
    {/if}
    {#if !state.empty}
      {@const near = nearYou(pos, state.D.locations, state.D.enriched, 6)}
      {#if near.length}
        <div class="h2"><h2>Near you</h2></div>
        <div class="near">{#each near as x}<button class="nc" onclick={() => onOpenProfile({ type: 'location', id: x.l.id })}><span class="nn">{x.l.displayName}</span>
          <span class="ns"><b>{x.d < 1000 ? Math.round(x.d / 10) * 10 + ' m' : (x.d / 1000).toFixed(1) + ' km'}</b>{#if x.l.kind}{' · '}<span class="kd">{x.l.kind}</span>{/if}{' · '}{x.visits} visit{x.visits === 1 ? '' : 's'}</span></button>{/each}</div>
      {/if}

      {@const list = listOf(state.recs, recTab, lately).filter(recGroupMatch(state.S, side))}
      <div class="h2"><h2>Recommendations</h2>
          <span class="sw"><button class:on={side === 'base'} onclick={() => (side = 'base')}>{state.baseName}</button><button class:on={side === 'other'} onclick={() => (side = 'other')}>{state.otherName}</button></span></div>
      <div class="box recs">
        <div class="tabs">{#each CATS as [key, t]}{@const n = state.recs[key].filter(recGroupMatch(state.S, side)).length}<button class="chip" class:on={recTab === key} onclick={() => (recTab = key)}>{t}{#if key === 'overdue' && n}{' '}<span class="ov">{n}</span>{/if}</button>{/each}</div>
        {#if recTab === 'bestValue'}<div class="vw"><button class:on={!lately} onclick={() => (lately = false)}>overall</button><button class:on={lately} onclick={() => (lately = true)}>lately</button></div>{/if}
        {#each list.slice(0, state.S.labels.recs.top) as r (r.id)}
          {@const it = itemOf(state.D, 'employee', r.id, state.today)}
          {#if it}<button class="rr" use:holdGloss={() => recGloss(recTab, { ...r, title: it.name })} onclick={() => onOpenProfile({ type: it.type, id: it.id })}>
            <span class="c" style="background:{ptone('employee', 'rating', r.rating)};color:{r.rating != null ? 'var(--f-FFFFFF)' : 'var(--f-9AA1A8)'}">{fmt1(r.rating)}</span>
            <span class="rm"><span class="rn">{it.name}{#if r.reessayer}{' '}<span class="ree">RÉE</span>{/if}</span><span class="rs">{#if under(recTab, r)}{under(recTab, r)}{:else if it.loc}<span class="lc">{it.loc.displayName}</span>{' · '}{/if}{#if !under(recTab, r)}{r.n ? r.n + ' visit' + (r.n > 1 ? 's' : '') : 'no visit yet'}{/if}</span></span>
            <span class="rw"><b>{why(recTab, r).big}</b><small>{why(recTab, r).sub}</small></span></button>{/if}
        {:else}<div class="none">Nobody today.</div>{/each}
        {#if recTab === 'bestValue' && lately && list.length}<div class="none">better than their own average</div>{/if}
        <button class="all" onclick={onFeed}>see all{list.length > state.S.labels.recs.top ? ' ' + list.length : ''} →</button>
      </div>

      {#if state.R.length >= 2}
        {@const R = state.R}{@const w = 326 / R.length}{@const lo = Math.min(5, ...R.flatMap(r => [r.rating, r.value]).filter(x => x != null)) - 0.5}{@const Y = x => 8 + ((10 - x) / (10 - lo)) * 104}
        <div class="h2"><h2>Last {R.length} visits</h2></div>
        <button class="box rhy" onclick={onInsights}>
          <span class="say">Rating <b>{fmt1(avg(R.map(r => r.rating)))}</b>, Value <b>{fmt1(avg(R.map(r => r.value)))}</b> on average.</span>
          <span class="leg"><i class="dr"></i>rating <i class="dv"></i>Value <i class="ko"></i>{state.otherName} <span>dashed: 6, fair</span></span>
          <svg width="100%" viewBox="0 0 326 146" role="img" aria-label="Rating and Value of the last visits">
            <line x1="0" x2="326" y1={Y(6)} y2={Y(6)} stroke="var(--b-9CA4AC)" stroke-dasharray="3 3" />
            {#each R as r, i}{@const x = i * w + w / 2}
              {#if r.rating != null && r.value != null}<rect x={x - 4} y={Math.min(Y(r.rating), Y(r.value))} width="8" height={Math.max(1, Math.abs(Y(r.rating) - Y(r.value)))} fill={r.rating >= r.value ? 'var(--b-CFE0D0)' : 'var(--b-E5D9BE)'} />{/if}
              {#if r.value != null}<circle cx={x} cy={Y(r.value)} r="7" fill="var(--b-C3B692)" />{/if}
              {#if r.rating != null}<circle cx={x} cy={Y(r.rating)} r="7.5" fill="var(--b-93B79E)" stroke="var(--b-F3F1EF)" stroke-width="1.5" />{/if}
              <rect x={x - 6} y="124" width="12" height="4" rx="2" fill={isBaseGroup(state.S, groupOf(state.S, r.kind)) ? 'var(--b-BDB6B2)' : 'var(--b-C2A8AB)'} />{/each}
            <text x="0" y="144">{fmt(R[0].date)}</text><text x="326" y="144" text-anchor="end">{fmt(R[R.length - 1].date)}</text>
          </svg>
        </button>
      {/if}
    {/if}
  {/if}
</div>
{#if dialog}<Dialog {...dialog} onClose={() => (dialog = null)} />{/if}

<style>
  .soft { background: var(--b-F3F1EF); box-shadow: none; } .soft .pill { background: var(--b-8A95A1); }
  .h2 { display: flex; justify-content: space-between; align-items: center; margin: 24px 0 10px; } .h2 h2 { margin: 0; font-size: 19px; font-weight: 400; letter-spacing: 0.03em; text-transform: uppercase; color: var(--f-8C98A8); } .h2 > button { font-size: 13px; color: var(--f-767E88); min-height: 32px; padding: 0; }
  .strip { margin-top: 12px; width: 100%; display: flex; justify-content: space-between; align-items: center; background: var(--b-E6E3E1); border-radius: 14px; padding: 9px 14px; font-size: 12px; letter-spacing: 0.06em; color: var(--f-7A838D); }
  .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .tile.tap { border-radius: 18px; }
  .tile { display: flex; flex-direction: column; text-align: left; background: var(--b-F3F1EF); border-radius: 18px; padding: 14px 12px 12px; } .tt { font-size: 13px; color: var(--f-767E88); } .tn { font-size: 32px; line-height: 38px; font-weight: 300; color: var(--f-56606B); } .tx { font-size: 15px; line-height: 19px; min-height: 38px; color: var(--f-56606B); } .tx b { font-weight: 500; } .tx .ovr { color: var(--f-AD7857); }
  .tb { position: relative; display: block; height: 10px; border-radius: 5px; background: var(--b-E1DFDE); margin-top: 14px; } .tb i, .tb em { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 5px; background: var(--b-8A95A1); } .tb em { background: var(--b-C7CBD0); } .tb i.over { background: var(--b-C49272); } .tb u { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; background: var(--f-6E7986); }
  .tf { font-size: 12px; color: var(--f-767E88); margin-top: 9px; }
  .box { background: var(--b-F3F1EF); border-radius: 18px; } .rhy { display: block; width: 100%; text-align: left; padding: 16px; } .say { display: block; font-size: 19px; line-height: 25px; color: var(--f-56606B); } .say b { font-weight: 500; }
  .leg { display: flex; align-items: center; gap: 5px; margin: 4px 0 12px; font-size: 13px; color: var(--f-767E88); } .leg i { width: 9px; height: 9px; border-radius: 50%; margin-left: 8px; } .leg i:first-child { margin-left: 0; } .leg .dr { background: var(--b-93B79E); } .leg .dv { background: var(--b-C3B692); } .leg .ko { width: 12px; height: 4px; border-radius: 2px; background: var(--b-C2A8AB); } .leg span { margin-left: 8px; }
  svg { display: block; } text { font-size: 12px; fill: var(--f-767E88); }
  .wl { display: block; width: 100%; text-align: left; font-size: 12px; color: var(--warn); padding: 4px 2px 10px; min-height: 32px; }
  .gear { font-size: 18px; margin-left: 10px; width: 36px; height: 36px; color: var(--text2); }
  .head { align-items: center; }
  .notice { display: flex; justify-content: space-between; align-items: center; background: var(--paper); border-radius: 14px; padding: 4px 4px 4px 14px; margin-bottom: 10px; }
  .notice button { width: 40px; height: 40px; color: var(--muted); }
  .open { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; margin-top: 14px; background: var(--b-F3F1EF); border-radius: 18px; padding: 14px 14px 12px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06); }
  .ot, .of { display: flex; justify-content: space-between; align-items: center; }
  .ok { font-size: 10px; letter-spacing: 0.08em; color: var(--f-7A838D); } .om { font-size: 10px; color: var(--f-767E88); } .of .om { font-size: 11px; }
  .ow { display: flex; align-items: center; gap: 8px; margin-top: 10px; } .owd { font-size: 26px; font-weight: 300; color: var(--f-56606B); } .od { font-size: 12px; color: var(--f-767E88); }
  .op { display: flex; gap: 6px; margin-top: 8px; }
  .lp, .ep { height: 28px; border-radius: 999px; color: var(--f-FFFFFF); font-size: 15px; font-weight: 300; display: inline-flex; align-items: center; padding: 0 14px; }
  .lp { background: var(--b-C2A8AB); } .ep { background: var(--b-B9C49C); }
  .of { margin-top: 12px; }
  .fin { height: 36px; border-radius: 999px; background: var(--b-8A95A1); color: var(--f-FFFFFF); font-size: 15px; font-weight: 300; padding: 0 20px; }
  .wl { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 13px; color: var(--f-56606B); text-align: left; width: 100%; min-height: 32px; }
  .wl b { font-weight: 500; }
  .near { display: flex; gap: 8px; margin: 8px calc(-1 * var(--m)) 0; padding: 0 var(--m) 4px; overflow-x: auto; scrollbar-width: none; }
  .nc { flex: none; background: var(--b-E8DDDE); border-radius: 16px; padding: 9px 12px; min-width: 118px; text-align: left; display: flex; flex-direction: column; }
  .nn { font-size: 15px; color: var(--f-9C7479); white-space: nowrap; } .ns { font-size: 11px; color: var(--f-767E88); margin-top: 2px; white-space: nowrap; } .ns b { font-weight: 400; color: var(--f-56606B); }
  .kd { font-size: 10px; color: var(--f-9AA1A8); letter-spacing: 0.04em; }
  .recs { padding: 10px 14px 4px; }
  .sw { display: flex; border: 1px solid var(--l-D2CFCC); border-radius: 999px; overflow: hidden; }
  .sw button { height: 28px; padding: 0 12px; font-size: 12px; color: var(--f-7A838D); } .sw button.on { background: var(--b-8A95A1); color: var(--f-FFFFFF); }
  .tabs { display: flex; gap: 6px; margin: 10px 0 6px; overflow-x: auto; scrollbar-width: none; }
  .chip { flex: none; white-space: nowrap; height: 32px; border-radius: 999px; border: 1px solid var(--l-D2CFCC); background: var(--b-F3F1EF); font-size: 12px; color: var(--f-7A838D); padding: 0 11px; }
  .chip.on { background: var(--b-8A95A1); border-color: var(--l-8A95A1); color: var(--f-FFFFFF); } .ov { color: var(--f-AD7857); } .chip.on .ov { color: var(--f-F2D3C0); }
  .rr { display: grid; grid-template-columns: 40px 1fr auto; gap: 10px; align-items: center; padding: 7px 0; border-top: 1px solid var(--l-E3DFDC); width: 100%; text-align: left; }
  .c { width: 40px; height: 40px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 300; }
  .rm { display: flex; flex-direction: column; min-width: 0; } .rn { font-size: 17px; color: var(--f-7D8A5A); } .rs { font-size: 11px; color: var(--f-767E88); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lc { color: var(--f-9C7479); } .ree { font-size: 9px; letter-spacing: 0.06em; color: var(--f-7E9A3C); }
  .rw { display: flex; flex-direction: column; align-items: flex-end; } .rw b { font-size: 18px; font-weight: 300; color: var(--f-56606B); } .rw small { font-size: 9px; color: var(--f-9AA1A8); }
  .vw { display: flex; gap: 18px; font-size: 14px; } .vw button { min-height: 44px; padding: 0; color: var(--f-767E88); } .vw .on { color: var(--f-3F4954); font-weight: 500; }
  .none { font-size: 12px; color: var(--f-9AA1A8); padding: 10px 0; }
  .all { width: 100%; height: 40px; font-size: 12px; letter-spacing: 0.06em; color: var(--f-7A838D); text-align: right; }
  .dr, .dv { width: 8px; height: 8px; border-radius: 50%; display: inline-block; background: var(--b-9CCBA6); } .dv { background: var(--b-FFFFFF); border: 1.5px solid var(--l-B5A684); box-sizing: border-box; margin-left: 6px; }
  .kb, .ko { width: 10px; height: 3px; display: inline-block; background: var(--b-BDB6B2); margin-left: 4px; } .ko { background: var(--b-C2A8AB); }
</style>
