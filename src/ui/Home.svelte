<script>
  import { db, getMeta, setMeta, currentSettings } from '../data/db.js';
  import { backupDue } from '../data/store.js';
  import { payPeriod, todayISO, formatK } from '../engine/everyday.js';
  let { onSettings, version } = $props();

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
    state = {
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
  const dateLabel = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
</script>

<div class="page">
  <div class="head"><h1>Home</h1><span class="sec">{state ? dateLabel(state.today) : ''} <button class="gear" aria-label="Settings" onclick={onSettings}>⚙</button></span></div>
  {#if state}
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
    <div class="pulse sec"><span class="caps">Pay cycle {fmt(state.period.start)} – {fmt(state.period.end)}</span><span>{state.count} · {formatK(state.spent)}</span></div>
    <div class="card placeholder">Near you · stage 4</div>
    <div class="card placeholder">Smart recommendations · stage 4</div>
    <div class="card placeholder">Rhythm · budget · stage 4</div>
  {/if}
</div>

<style>
  .gear { font-size: 18px; margin-left: 10px; width: 36px; height: 36px; color: var(--text2); }
  .head { align-items: center; }
  .notice { display: flex; justify-content: space-between; align-items: center; background: var(--paper); border-radius: 14px; padding: 4px 4px 4px 14px; margin-bottom: 10px; }
  .notice button { width: 40px; height: 40px; color: var(--muted); }
  .pulse { display: flex; justify-content: space-between; margin: 18px 0 12px; font-size: 15px; }
</style>
