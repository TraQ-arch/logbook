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
  import { fmt1 } from './colors.js';
  import { itemOf } from './items.js';
  import { groupOf, isBaseGroup } from '../engine/settings.js';
  let { onSettings, version, onFinish, onIncomplete, onFeed = () => {}, onInsights = () => {}, onOpenProfile = () => {}, onLog = () => {} } = $props();

  // Stage 4: pulse line, weekly line, Near You, recommendations (Mù / XB + FT), rhythm
  import { recall, keepIn } from './session.js';
  const mem = recall('home', { recTab: 'bestValue', side: 'base' });
  let pos = $state(null), recTab = $state(mem.recTab), side = $state(mem.side), sheet = $state(null);
  $effect(() => keepIn('home', { recTab, side }));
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
  const CATS = [['bestValue', 'Best Value'], ['overdue', 'Overdue'], ['sweetSpot', 'Sweet Spot'], ['unvisited', 'Unvisited']];
  const th = x => Math.round(x / 1000).toLocaleString('en-US');
  const mny = x => (x >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : Math.round(x / 1000) + 'k');
  const weekday = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long' });
  const avg = xs => { const a = xs.filter(x => x != null); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; };
  function why(cat, r) {
    if (cat === 'bestValue') return { big: fmt1(r.valueLast), sub: 'value, last visits' };
    if (cat === 'overdue') return { big: r.since + ' d', sub: `usual ${Math.round(r.gap)} d` };
    if (cat === 'sweetSpot') return { big: fmt1(r.codes), sub: 'codes per visit' };
    return r.never ? { big: 'new', sub: 'no visit yet' } : { big: r.since + ' d', sub: 'one visit' };
  }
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
      <div class="card paper stack">
        <h2 class="warn">Backup</h2>
        <p>{state.backup.last ? `Last backup ${Math.floor((Date.now() - Date.parse(state.backup.last)) / 86400000)} days ago.` : 'No backup yet.'}</p>
        <button class="pill" onclick={onSettings}>back up now</button>
      </div>
    {/if}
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
      <!-- Pulse line: day of the pay cycle, spent against the cap, XB share, incomplete count -->
      <div class="pl1"><span>DAY <b>{P.day}</b>/{P.len}</span>
        <span><b>{mny(P.spent)}</b>{#if P.cap}{' of ' + mny(P.cap) + ' cap · ' + Math.round(P.capShare * 100) + '%'}{:else}{' · ' + P.count + ' visits'}{/if}</span>
        {#if P.otherShare != null}<span>{state.otherName} {Math.round(P.otherShare * 100)}%</span>{/if}
        {#if state.incomplete}<button class="inc" onclick={onIncomplete}>{state.incomplete} incomplete</button>{/if}</div>
      <button class="plw" onclick={() => openGloss(paceGloss(P, new Date(P.end + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })))}>
      <div class="pbar"><div class="pf" class:over={P.capShare > P.elapsed} style="width:{Math.min(100, (P.cap ? P.capShare : P.elapsed) * 100)}%"></div>{#if P.cap}<div class="pt" style="left:{P.elapsed * 100}%"></div>{/if}</div>
      <div class="pl2"><span>{P.cap ? 'spent' : 'cycle ' + fmt(P.start) + ' – ' + fmt(P.end)}</span><span>{P.cap ? `today ▲ ${Math.round(P.elapsed * 100)}% of the cycle` : 'no cap set'}</span></div></button>
      <!-- Weekly line (Monday–Sunday) -->
      {#if W.usual}
        <button class="wl" onclick={onInsights}>{#if W.below}<span class="badge">BELOW USUAL</span>{/if}
          <span>This week {th(W.spent)}k · <b>{Math.abs(Math.round(W.change * 100))}% {W.change < 0 ? 'less' : 'more'}</b> than usual {W.dayIdx === 6 ? 'for a week' : 'by ' + weekday(state.today)}</span></button>
      {/if}
    {/if}
    {#if !state.empty}
      {@const near = nearYou(pos, state.D.locations, state.D.enriched, 6)}
      {#if near.length}
        <div class="sh"><span class="lb">Near you</span></div>
        <div class="near">{#each near as x}<button class="nc" onclick={() => onOpenProfile({ type: 'location', id: x.l.id })}><span class="nn">{x.l.displayName}</span>
          <span class="ns"><b>{x.d < 1000 ? Math.round(x.d / 10) * 10 + ' m' : (x.d / 1000).toFixed(1) + ' km'}</b>{#if x.l.kind} · <span class="kd">{x.l.kind}</span>{/if} · {x.visits} visit{x.visits === 1 ? '' : 's'}</span></button>{/each}</div>
      {/if}

      {@const list = state.recs[recTab].filter(recGroupMatch(state.S, side))}
      <div class="card recs">
        <div class="rh"><span class="lb">Recommendations</span>
          <span class="sw"><button class:on={side === 'base'} onclick={() => (side = 'base')}>{state.baseName}</button><button class:on={side === 'other'} onclick={() => (side = 'other')}>{state.otherName}</button></span></div>
        <div class="tabs">{#each CATS as [key, t]}{@const n = state.recs[key].filter(recGroupMatch(state.S, side)).length}<button class="chip" class:on={recTab === key} onclick={() => (recTab = key)}>{t}{#if key === 'overdue' && n}{' '}<span class="ov">{n}</span>{/if}</button>{/each}</div>
        {#each list.slice(0, state.S.labels.recs.top) as r (r.id)}
          {@const it = itemOf(state.D, 'employee', r.id, state.today)}
          {#if it}<button class="rr" use:holdGloss={() => recGloss(recTab, { ...r, title: it.name })} onclick={() => onOpenProfile({ type: it.type, id: it.id })}>
            <span class="c" style="background:{ptone('employee', 'rating', r.rating)};color:{r.rating != null ? 'var(--f-FFFFFF)' : 'var(--f-9D9A96)'}">{fmt1(r.rating)}</span>
            <span class="rm"><span class="rn">{it.name}{#if r.reessayer}{' '}<span class="ree">RÉE</span>{/if}</span><span class="rs">{#if it.loc}<span class="lc">{it.loc.displayName}</span>{' · '}{/if}{r.n ? r.n + ' visit' + (r.n > 1 ? 's' : '') : 'no visit yet'}</span></span>
            <span class="rw"><b>{why(recTab, r).big}</b><small>{why(recTab, r).sub}</small></span></button>{/if}
        {:else}<div class="none">Nobody today.</div>{/each}
        <button class="all" onclick={onFeed}>see all →</button>
      </div>

      {#if state.R.length >= 2}
        {@const R = state.R}{@const X = i => 8 + i * (310 / Math.max(1, R.length - 1))}{@const Y = x => 10 + (10 - x) * 10}
        <button class="card rhy" onclick={onInsights}>
          <div class="rh"><span class="lb">Rhythm · last {R.length} visits</span><span class="leg"><i class="dr"></i>rating <i class="dv"></i>value</span></div>
          <svg width="100%" viewBox="0 0 326 124" role="img" aria-label="Rating and Value of the last visits">
            {#each [2, 4, 6, 8, 10] as g}<line x1="0" x2="326" y1={Y(g)} y2={Y(g)} stroke="var(--f-DCD6D2)" stroke-dasharray={g === 6 ? '' : '2 3'} />{/each}
            <polyline points={R.filter(r => r.rating != null).map(r => `${X(R.indexOf(r))},${Y(r.rating)}`).join(' ')} fill="none" stroke="var(--f-9CCBA6)" stroke-width="1.5" />
            <polyline points={R.filter(r => r.value != null).map(r => `${X(R.indexOf(r))},${Y(r.value)}`).join(' ')} fill="none" stroke="var(--f-B5A684)" stroke-width="1.2" stroke-dasharray="3 2" />
            {#each R as r, i}
              {#if r.rating != null}<circle cx={X(i)} cy={Y(r.rating)} r="4" fill="var(--b-9CCBA6)" />{/if}
              {#if r.value != null}<circle cx={X(i)} cy={Y(r.value)} r="4" fill="var(--b-FFFFFF)" stroke="var(--f-B5A684)" stroke-width="1.5" />{/if}
              <rect x={X(i) - 6} y="120" width="12" height="3" rx="1.5" fill={isBaseGroup(state.S, groupOf(state.S, r.kind)) ? 'var(--b-BDB6B2)' : 'var(--b-C2A8AB)'} />
            {/each}
          </svg>
          <div class="rf"><span>{fmt(R[0].date)}</span><span>insights →</span><span>{fmt(R[R.length - 1].date)}</span></div>
          <div class="rt">Rating {fmt1(avg(R.map(r => r.rating)))} · Value {fmt1(avg(R.map(r => r.value)))} · <i class="kb"></i>{state.baseName} <i class="ko"></i>{state.otherName}</div>
        </button>
      {/if}
    {/if}
  {/if}
</div>
{#if dialog}<Dialog {...dialog} onClose={() => (dialog = null)} />{/if}

<style>
  .wl { display: block; width: 100%; text-align: left; font-size: 12px; color: var(--warn); padding: 4px 2px 10px; min-height: 32px; }
  .plw { display: block; width: 100%; padding: 0; text-align: left; }
  .gear { font-size: 18px; margin-left: 10px; width: 36px; height: 36px; color: var(--text2); }
  .head { align-items: center; }
  .notice { display: flex; justify-content: space-between; align-items: center; background: var(--paper); border-radius: 14px; padding: 4px 4px 4px 14px; margin-bottom: 10px; }
  .notice button { width: 40px; height: 40px; color: var(--muted); }
  .open { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; margin-top: 14px; background: var(--b-FBFAF8); border-radius: 18px; padding: 14px 14px 12px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06); }
  .ot, .of { display: flex; justify-content: space-between; align-items: center; }
  .ok { font-size: 10px; letter-spacing: 0.08em; color: var(--f-5F5C59); } .om { font-size: 10px; color: var(--f-666766); } .of .om { font-size: 11px; }
  .ow { display: flex; align-items: center; gap: 8px; margin-top: 10px; } .owd { font-size: 26px; font-weight: 300; color: var(--f-3E3C3A); } .od { font-size: 12px; color: var(--f-666766); }
  .op { display: flex; gap: 6px; margin-top: 8px; }
  .lp, .ep { height: 28px; border-radius: 999px; color: var(--f-FFFFFF); font-size: 15px; font-weight: 300; display: inline-flex; align-items: center; padding: 0 14px; }
  .lp { background: var(--b-C2A8AB); } .ep { background: var(--b-B9C49C); }
  .of { margin-top: 12px; }
  .fin { height: 36px; border-radius: 999px; background: var(--b-5F5C59); color: var(--f-FFFFFF); font-size: 15px; font-weight: 300; padding: 0 20px; }
  .pr { display: inline-flex; align-items: center; gap: 8px; }
  .inc { display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 999px; background: var(--b-E5E0DD); font-size: 11px; color: var(--f-5F5C59); }
  .pl1 { display: flex; justify-content: space-between; align-items: center; margin-top: 16px; font-size: 11px; letter-spacing: 0.05em; color: var(--f-666766); gap: 6px; }
  .pl1 b { font-weight: 500; color: var(--f-3E3C3A); }
  .pbar { position: relative; height: 8px; margin-top: 6px; border-radius: 4px; background: var(--b-DDD8D4); }
  .pf { position: absolute; left: 0; top: 0; bottom: 0; background: var(--b-7D7874); border-radius: 4px; } .pf.over { background: var(--b-A0603A); }
  .pt { position: absolute; top: -2px; bottom: -2px; width: 2px; background: var(--b-3E3C3A); }
  .pl2 { display: flex; justify-content: space-between; font-size: 9px; color: var(--f-A29E9A); margin-top: 3px; }
  .wl { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 13px; color: var(--f-3E3C3A); text-align: left; width: 100%; min-height: 32px; }
  .wl b { font-weight: 500; }
  .badge { flex: none; height: 20px; border-radius: 999px; background: var(--b-C8DCC6); color: var(--f-3E5A3F); font-size: 10px; letter-spacing: 0.06em; padding: 0 8px; display: inline-flex; align-items: center; }
  .sh { margin-top: 18px; } .lb { font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--f-666766); }
  .near { display: flex; gap: 8px; margin: 8px calc(-1 * var(--m)) 0; padding: 0 var(--m) 4px; overflow-x: auto; scrollbar-width: none; }
  .nc { flex: none; background: var(--b-E8DDDE); border-radius: 16px; padding: 9px 12px; min-width: 118px; text-align: left; display: flex; flex-direction: column; }
  .nn { font-size: 15px; color: var(--f-7E4C55); white-space: nowrap; } .ns { font-size: 11px; color: var(--f-666766); margin-top: 2px; white-space: nowrap; } .ns b { font-weight: 400; color: var(--f-3E3C3A); }
  .kd { font-size: 10px; color: var(--f-8C8A93); letter-spacing: 0.04em; }
  .recs { margin-top: 18px; padding: 12px 14px 4px; }
  .rh { display: flex; justify-content: space-between; align-items: center; }
  .sw { display: flex; border: 1px solid var(--l-D5D1CE); border-radius: 999px; overflow: hidden; }
  .sw button { height: 28px; padding: 0 12px; font-size: 12px; color: var(--f-5F5C59); } .sw button.on { background: var(--b-5F5C59); color: var(--f-FFFFFF); }
  .tabs { display: flex; gap: 6px; margin: 10px 0 6px; overflow-x: auto; scrollbar-width: none; }
  .chip { flex: none; white-space: nowrap; height: 32px; border-radius: 999px; border: 1px solid var(--l-D5D1CE); background: var(--b-F7F5F3); font-size: 12px; color: var(--f-5F5C59); padding: 0 11px; }
  .chip.on { background: var(--b-5F5C59); border-color: var(--l-5F5C59); color: var(--f-FFFFFF); } .ov { color: var(--f-A0603A); } .chip.on .ov { color: var(--f-F2D3C0); }
  .rr { display: grid; grid-template-columns: 40px 1fr auto; gap: 10px; align-items: center; padding: 7px 0; border-top: 1px solid var(--l-E6E1DD); width: 100%; text-align: left; }
  .c { width: 40px; height: 40px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 300; }
  .rm { display: flex; flex-direction: column; min-width: 0; } .rn { font-size: 17px; color: var(--f-4E5C3C); } .rs { font-size: 11px; color: var(--f-666766); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lc { color: var(--f-9C7479); } .ree { font-size: 9px; letter-spacing: 0.06em; color: var(--f-7E9A3C); }
  .rw { display: flex; flex-direction: column; align-items: flex-end; } .rw b { font-size: 18px; font-weight: 300; color: var(--f-3E3C3A); } .rw small { font-size: 9px; color: var(--f-A29E9A); }
  .none { font-size: 12px; color: var(--f-9D9A96); padding: 10px 0; }
  .all { width: 100%; height: 40px; font-size: 12px; letter-spacing: 0.06em; color: var(--f-5F5C59); text-align: right; }
  .rhy { display: block; width: 100%; text-align: left; margin-top: 14px; }
  .leg { font-size: 10px; color: var(--f-666766); display: inline-flex; align-items: center; gap: 4px; }
  .dr, .dv { width: 8px; height: 8px; border-radius: 50%; display: inline-block; background: var(--b-9CCBA6); } .dv { background: var(--b-FFFFFF); border: 1.5px solid var(--l-B5A684); box-sizing: border-box; margin-left: 6px; }
  .rf { display: flex; justify-content: space-between; font-size: 9px; color: var(--f-A29E9A); }
  .rt { font-size: 12px; color: var(--f-3E3C3A); margin-top: 8px; display: flex; align-items: center; gap: 4px; }
  .kb, .ko { width: 10px; height: 3px; display: inline-block; background: var(--b-BDB6B2); margin-left: 4px; } .ko { background: var(--b-C2A8AB); }
</style>
