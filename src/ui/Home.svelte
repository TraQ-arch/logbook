<script>
  import { db, getMeta, setMeta, currentSettings } from '../data/db.js';
  import { backupDue } from '../data/store.js';
  import { payPeriod, todayISO, formatK } from '../engine/everyday.js';
  import { load as loadStore, empName, locName } from './store.svelte.js';
  import { homeDrafts, incompleteSection, missingOf, visitTime } from '../engine/visit.js';
  import { discardDrafts } from '../data/visits.js';
  import { esc } from './colors.js';
  import Dialog from './Dialog.svelte';
  let { onSettings, version, onFinish, onIncomplete } = $props();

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
    state = {
      open: homeDrafts(D.visits, now, D.settings.timezone).map(v => ({ v, l: D.locMap.get(v.locationId), e: D.empMap.get(v.employeeId), mins: Math.round((now - visitTime(v, D.settings.timezone)) / 60000) })),
      incomplete: D.visits.filter(v => incompleteSection(v, today, D.settings)).length,
      today, period, empty: !visits.length,
      spent: inPeriod.reduce((n, v) => n + (v.fee || 0) + (v.tip || 0), 0), count: inPeriod.length,
      backup: await backupDue(db, s.backupReminderDays),
      notices: ((await getMeta('notices')) || []).filter(n => !n.seen),
      proposals: proposals.filter(p => !p.dismissed).map(p => ({ ...p, loc: locs.get(p.locationId) })),
    };
  }
  $effect(() => { version; load(); });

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
  const ago = m => (m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : Math.round(m / 1440) + ' days');
  const dateLabel = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
</script>

<div class="page">
  <div class="head"><h1>Home</h1><span class="sec">{state ? dateLabel(state.today) : ''} <button class="gear" aria-label="Settings" onclick={onSettings}>⚙</button></span></div>
  {#if state}
    {#each state.open.slice(0, 4) as o}
      <div class="open" role="group" aria-label="Open visit" onpointerdown={e => hold(e, o)} onpointermove={moved} onpointerup={letGo} onpointerleave={letGo} onpointercancel={letGo} oncontextmenu={e => e.preventDefault()}>
        <div class="ot">{#if o.mins < 0}<span class="ok">PLANNED VISIT</span><span class="om">in {ago(-o.mins)}</span>
          {:else}<span class="ok">OPEN VISIT</span><span class="om">started {o.v.start} · {ago(o.mins)} ago</span>{/if}</div>
        <div class="ow"><span class="owd">{o.v.date === state.today ? 'Today' : dateLabel(o.v.date)} {o.v.start}</span>{#if o.v.duration}<span class="od">{o.v.duration}p</span>{/if}</div>
        <div class="op">{#if o.l}<span class="lp">{locName(o.l)}</span>{/if}{#if o.e}<span class="ep">{empName(o.e)}</span>{/if}</div>
        <div class="of"><span class="om">{missingOf(o.v).length ? 'missing: ' + missingOf(o.v).filter(m => m !== 'date').map(m => (m === 'codes' ? 'codes' : m)).join(' · ') : ''}</span><button class="fin" onclick={() => onFinish(o.v.id)}>{o.mins < 0 ? 'open →' : 'finish →'}</button></div>
      </div>
    {/each}
    {#if state.empty}
      <div class="card paper stack">
        <h2>Start</h2>
        <p>Import the seed workbook and its import pack from this phone.</p>
        <button class="pill" onclick={onSettings}>Open Settings → Import</button>
      </div>
    {:else if state.backup.due}
      <div class="card paper stack">
        <h2 class="warn">Backup</h2>
        <p>{state.backup.last ? `Last backup ${Math.floor((Date.now() - Date.parse(state.backup.last)) / 86400000)} days ago.` : 'No backup yet.'}</p>
        <button class="pill" onclick={onSettings}>Back up</button>
      </div>
    {/if}
    {#each state.notices as n}
      <div class="notice sec small"><span>{n.text}</span><button onclick={async () => { await setMeta('notices', ((await getMeta('notices')) || []).map(x => (x.text === n.text && x.at === n.at ? { ...x, seen: true } : x))); load(); }}>✕</button></div>
    {/each}
    {#each state.proposals as p}
      <div class="card paper stack">
        <h2>Prefix</h2>
        <p><b>{p.loc?.displayName}</b> has 3 visits or more. Switch x → cs?</p>
        <div style="display:flex;gap:10px"><button class="pill" onclick={() => answer(p, true)}>Switch to cs</button><button class="pill ghost" onclick={() => answer(p, false)}>Not now</button></div>
      </div>
    {/each}
    <div class="pulse sec"><span class="caps">Pay cycle {fmt(state.period.start)} – {fmt(state.period.end)}</span>
      <span class="pr">{state.count} · {formatK(state.spent)}{#if state.incomplete}<button class="inc" onclick={onIncomplete}>{state.incomplete} incomplete</button>{/if}</span></div>
    <div class="card placeholder">Near you · stage 4</div>
    <div class="card placeholder">Smart recommendations · stage 4</div>
    <div class="card placeholder">Rhythm · budget · stage 4</div>
  {/if}
</div>
{#if dialog}<Dialog {...dialog} onClose={() => (dialog = null)} />{/if}

<style>
  .gear { font-size: 18px; margin-left: 10px; width: 36px; height: 36px; color: var(--text2); }
  .head { align-items: center; }
  .notice { display: flex; justify-content: space-between; align-items: center; background: var(--paper); border-radius: 14px; padding: 4px 4px 4px 14px; margin-bottom: 10px; }
  .notice button { width: 40px; height: 40px; color: var(--muted); }
  .open { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; margin-top: 14px; background: #FBFAF8; border-radius: 18px; padding: 14px 14px 12px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06); }
  .ot, .of { display: flex; justify-content: space-between; align-items: center; }
  .ok { font-size: 10px; letter-spacing: 0.08em; color: #5F5C59; } .om { font-size: 10px; color: #666766; } .of .om { font-size: 11px; }
  .ow { display: flex; align-items: center; gap: 8px; margin-top: 10px; } .owd { font-size: 26px; font-weight: 300; color: #3E3C3A; } .od { font-size: 12px; color: #666766; }
  .op { display: flex; gap: 6px; margin-top: 8px; }
  .lp, .ep { height: 28px; border-radius: 999px; color: #fff; font-size: 15px; font-weight: 300; display: inline-flex; align-items: center; padding: 0 14px; }
  .lp { background: #C2A8AB; } .ep { background: #B9C49C; }
  .of { margin-top: 12px; }
  .fin { height: 36px; border-radius: 999px; background: #5F5C59; color: #fff; font-size: 15px; font-weight: 300; padding: 0 20px; }
  .pr { display: inline-flex; align-items: center; gap: 8px; }
  .inc { display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 999px; background: #E5E0DD; font-size: 11px; color: #5F5C59; }
  .pulse { display: flex; justify-content: space-between; margin: 18px 0 12px; font-size: 15px; }
</style>
