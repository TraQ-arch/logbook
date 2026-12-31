<script>
  import { swipeDown } from './swipe.js';
  // Settings (stage 5, Part C, artboard 31). Top, without a box: Appearance light | dark, Contrast low | high.
  // SCORING: Glossary ›, Calibration console ›. DATA: back up now, Sync (Dropbox, 19 Dec), backup reminder (hidden while synced),
  // restore… (backup or seed), engine check · import report. SECURITY: change PIN, lock after, lock now.
  // Then "Erase this phone's data…" alone, with its warnings.
  import BackLabel from './BackLabel.svelte';
  import writeXlsxFile from 'write-excel-file';
  import Import from './Import.svelte';
  import Lock from './Lock.svelte';
  import Calibration from './Calibration.svelte';
  import FormulaCard from './FormulaCard.svelte';
  import { isFormula, validateFormula } from '../data/formula.js';
  import { db, counts, currentSettings, getMeta, setMeta, saveSettings, SCHEMA_VERSION } from '../data/db.js';
  import { makeBackup, makeExcel, restoreBackup, validateBackup, shareOrDownload, stamp, APP_VERSION } from '../data/store.js';
  import { loadAll, engineSummary } from './data.js';
  import { generalGlossary } from '../engine/glossary.js';
  import { getAppearance, setAppearance } from './appearance.js';
  import { status as syncStatus, onSyncChange, startConnect, syncNow, disconnect, listDaily, remoteCopy, restoreRemote, takeNotice, CURRENT } from '../data/sync.js';
  import { sheetT, scrimT } from './motion.js';
  let { onBack, onLock, onChanged, onErase = () => {}, start = 'main' } = $props();

  let view = $state(start);           // main | glossary | console | restore | import | engine | erase | pin
  const TITLES = { main: 'Settings', glossary: 'Glossary', console: 'Calibration', restore: 'Restore', import: 'Import seed', engine: 'Engine check', erase: 'Erase' };
  let info = $state(null), msg = $state(''), busy = $state(false);
  let restoreObj = $state.raw(null), restoreText = $state(''), restoreErr = $state(''), formula = $state.raw(null);
  let summary = $state(null), settings = $state.raw(null), persisted = $state(null);
  let look = $state(getAppearance());
  // Sync (Dropbox)
  let sync = $state(null), sheet = $state(false), syncMsg = $state(takeNotice()?.error || ''), daily = $state(null), pick = $state.raw(null), pickText = $state(''), confirmOff = $state(false);
  const refreshSync = async () => { sync = await syncStatus(); };
  $effect(() => { refreshSync(); return onSyncChange(refreshSync); });
  const agoT = iso => { if (!iso) return 'never'; const m = Math.floor((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };
  const syncLine = s => (!s?.connected ? 'off' : s.needsSignIn ? 'signed out' : s.busy ? 'sending…' : !s.lastOkAt ? 'on · first copy soon' : s.lastError && s.dirty ? 'waiting · last ' + agoT(s.lastOkAt) : 'on · ' + agoT(s.lastOkAt));
  async function sendNow() { const r = await syncNow(); syncMsg = r.error ? r.error : r.ok ? 'Copy sent.' : ''; refreshSync(); }
  async function loadDaily() { daily = null; try { daily = await listDaily(); } catch (e) { syncMsg = e.message; daily = []; } }
  async function choose(path, label) { pick = { path, label, busy: true }; pickText = ''; try { pick = { ...(await remoteCopy(path)), label }; } catch (e) { pick = null; syncMsg = e.message; } }
  async function restoreDbx() { busy = true; try { await restoreRemote(pick); msg = `Restored from Dropbox (${pick.label}).`; pick = null; view = 'main'; } catch (e) { syncMsg = e.message; } busy = false; refresh(); onChanged?.(); }
  const setLook = p => { look = setAppearance(p); };

  async function refresh() {
    info = { counts: await counts(), lastBackupAt: await getMeta('lastBackupAt'), importedAt: await getMeta('importedAt'), report: await getMeta('importReport') };
    settings = await currentSettings();
    try { persisted = await navigator.storage?.persisted?.(); } catch { persisted = null; }
    summary = info.counts.visits ? engineSummary(await loadAll()) : null;
  }
  $effect(() => { refresh(); });

  const when = iso => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'never');
  const ago = iso => { if (!iso) return 'never'; const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000); return d <= 0 ? 'today' : d === 1 ? '1 d ago' : `${d} d ago`; };
  const today = iso => !!iso && new Date(iso).toDateString() === new Date().toDateString();

  async function backup() {
    busy = true; msg = '';
    try {
      const s = stamp();
      const json = new File([JSON.stringify(await makeBackup(db))], `TraQ_backup_${s}.json`, { type: 'application/json' });
      const xlsx = new File([await makeExcel(db, writeXlsxFile)], `TraQ_export_${s}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const r = await shareOrDownload([json, xlsx], 'TraQ backup');
      if (r.how === 'cancelled') msg = 'Backup cancelled.';
      else {
        await setMeta('lastBackupAt', new Date().toISOString());
        msg = r.how === 'shared' ? 'Backup saved.' : r.how === 'mixed' ? `Backup saved; ${r.downloaded.join(', ')} in Downloads.` : 'Backup saved to Downloads.';
      }
    } catch (e) { msg = 'Backup failed: ' + (e.message || e); }
    busy = false; refresh(); onChanged?.();
  }
  async function pickRestore(e) {
    restoreErr = ''; restoreObj = null; formula = null;
    const f = e.target.files[0]; if (!f) return;
    try { const b = JSON.parse(await f.text()); if (isFormula(b)) { restoreErr = validateFormula(b) || ''; if (!restoreErr) formula = b; return; } restoreErr = validateBackup(b) || ''; if (!restoreErr) restoreObj = { b, name: f.name }; }
    catch { restoreErr = 'This file is not a TraQ backup.'; }
  }
  async function doRestore() {
    busy = true;
    try {
      if (info.counts.visits) {   // safety copy of what is about to be replaced
        await shareOrDownload([new File([JSON.stringify(await makeBackup(db))], `TraQ_before_restore_${stamp()}.json`, { type: 'application/json' })], 'TraQ safety copy');
      }
      await restoreBackup(db, restoreObj.b); msg = `Restored from ${restoreObj.name}.`; restoreObj = null; restoreText = ''; view = 'main'; }
    catch (e) { restoreErr = e.message || String(e); }
    busy = false; refresh(); onChanged?.();
  }
  // Small settings kept outside the console: backup reminder, lock after
  async function step(key, list, note) {
    const i = list.indexOf(settings[key]);
    settings = await saveSettings({ [key]: list[(i + 1) % list.length] }, note); onChanged?.();
  }
  let eraseText = $state('');
  const back = () => (view === 'main' ? onBack() : view === 'import' ? (view = 'restore') : (view = 'main', refresh()));
</script>

{#if view === 'pin'}
  <Lock mode="set" onDone={() => { view = 'main'; msg = 'PIN changed.'; }} onCancel={() => (view = 'main')} />
{/if}

{#if sheet && sync}
  <button class="dim" aria-label="Close" in:scrimT out:scrimT onclick={() => (sheet = false, confirmOff = false)}></button>
  <div class="sheet" use:swipeDown={() => (sheet = false, confirmOff = false)} role="dialog" aria-label="Sync" in:sheetT out:sheetT>
    <div class="grab"></div>
    <div class="stt">Sync</div>
    <div class="sg">
      <span>Dropbox</span><span>{sync.account || 'connected'}</span>
      <span>Last copy</span><span>{sync.busy ? 'sending…' : agoT(sync.lastOkAt)}</span>
      <span>In it</span><span>{sync.visits ?? '–'} visits</span>
      <button class="sgl" onclick={() => { sheet = false; view = 'restore'; loadDaily(); }}>Daily copies</button><button class="sgl r" onclick={() => { sheet = false; view = 'restore'; loadDaily(); }}>{sync.dailyCount ?? '–'} of {settings?.syncKeepDays ?? 60} ›</button>
    </div>
    {#if sync.lastError && sync.dirty}<p class="warn small">Last try: {sync.lastError}</p>{/if}
    {#if syncMsg}<p class="small muted">{syncMsg}</p>{/if}
    {#if confirmOff}
      <p class="small">Disconnect Dropbox? The copies stay in Dropbox › Apps › TraQ; new changes stay on this phone only.</p>
      <div class="sb"><button class="pill ghost" onclick={() => (confirmOff = false)}>cancel</button><button class="pill dark" onclick={async () => { await disconnect(); sheet = false; confirmOff = false; refreshSync(); }}>disconnect</button></div>
    {:else}
      <div class="sb"><button class="pill" disabled={sync.busy} onclick={sendNow}>send a copy now</button><button class="pill ghost" onclick={() => (confirmOff = true)}>disconnect</button></div>
    {/if}
  </div>
{/if}

<div class="page">
  <div class="head"><button class="back" aria-label="Back" style:color="var(--f-666766)" onclick={back}>
    <svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M23 11H2M11 1 1 11l10 10" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>{#if view === 'main'}<BackLabel />{:else}<span class="bk">Settings</span>{/if}</button>
    <h1>{TITLES[view] || 'Settings'}</h1></div>

  {#if view === 'import'}
    <Import onDone={() => { view = 'main'; refresh(); onChanged?.(); }} />
  {:else if view === 'console'}
    <Calibration onChanged={() => { refresh(); onChanged?.(); }} />
  {:else if view === 'glossary' && settings}
    {#each generalGlossary(settings) as g}
      <div class="card gl"><h2>{g.title}</h2>{#if g.what}<p class="f">{g.what}</p>{/if}{#each g.lines as l}<div class="fl">{l}</div>{/each}</div>
    {/each}
    <button class="lk" onclick={() => (view = 'console')}>change a constant · Calibration console ›</button>
  {:else if view === 'restore' && info}
    {#if sync?.connected}
      <div class="card">
        <h2>From Dropbox</h2>
        <button class="dr" onclick={() => choose(CURRENT, 'latest copy')}><span>latest copy</span><span class="ln">{agoT(sync.lastOkAt)}</span></button>
        {#if daily === null}<p class="small muted">Loading the daily copies…</p>{:else}{#each daily as x}<button class="dr" onclick={() => choose(x.path, x.date)}><span>{new Date(x.date + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span><span class="ln">{Math.round(x.size / 1024)} KB</span></button>{/each}{/if}
        {#if syncMsg}<p class="warn small">{syncMsg}</p>{/if}
        {#if pick && !pick.busy}
          <div class="stack">
            <p class="small">{pick.label}: {pick.visits} visits, {pick.employees} people, {pick.locations} places, saved {when(pick.createdAt)}. {info.counts.visits ? 'Restoring replaces everything on this phone (your PIN stays). Type RESTORE.' : ''}</p>
            {#if info.counts.visits}<input class="txt" bind:value={pickText} autocapitalize="characters" />{/if}
            <button class="pill dark" disabled={busy || (info.counts.visits && pickText !== 'RESTORE')} onclick={restoreDbx}>restore</button>
          </div>
        {/if}
      </div>
    {/if}
    <div class="card">
      <h2>From a backup</h2>
      <label class="pill ghost file">choose a backup…<input type="file" accept=".json,.txt,application/json,text/plain,application/octet-stream" onchange={pickRestore} /></label>
      {#if restoreErr}<p class="warn small">{restoreErr}</p>{/if}
      {#if formula}<FormulaCard pack={formula} onDone={used => { formula = null; if (used) { msg = 'The new formula is in use.'; view = 'main'; } refresh(); onChanged?.(); }} />{/if}
      {#if restoreObj}
        <div class="stack">
          <p class="small">{restoreObj.name}: {restoreObj.b.tables.visits.length} visits, saved {when(restoreObj.b.createdAt)}. Restoring replaces everything on this phone (your PIN stays); a safety copy of the current data is saved first. Type RESTORE.</p>
          <input class="txt" bind:value={restoreText} autocapitalize="characters" />
          <button class="pill dark" disabled={busy || restoreText !== 'RESTORE'} onclick={doRestore}>restore</button>
        </div>
      {/if}
    </div>
    <div class="card">
      <h2>From the seed</h2>
      <button class="pill ghost" onclick={() => (view = 'import')}>import seed…</button>
    </div>
  {:else if view === 'engine' && info}
    {#if summary}
      <div class="card"><h2>Engine check</h2>
        <div class="small">
          <div class="row"><span>Logged visits · with scores</span><span>{summary.logged} · {summary.scored}</span></div>
          <div class="row"><span>Median Value</span><span>{summary.medianValue?.toFixed(1) ?? '–'}</span></div>
          <div class="row"><span>Visits with a PAST tip</span><span>{summary.withPast}</span></div>
          <div class="row"><span>Tags</span><span class="r">{Object.entries(summary.tags).map(([k, v]) => `${k} ${v}`).join(' · ')}</span></div>
          <div class="row"><span>Storage kept by Android</span><span>{persisted === true ? 'yes' : persisted === false ? 'not yet' : '–'}</span></div>
          <div class="row"><span>Imported</span><span>{info.importedAt || '–'}</span></div>
        </div></div>
    {/if}
    {#if info.report}
      <div class="card"><h2>Import report</h2>
        <ul class="list small">{#each info.report.applied as a}<li>{a}</li>{/each}</ul>
        {#if info.report.flags.length}<ul class="list small warn">{#each info.report.flags as f}<li>{f}</li>{/each}</ul>{/if}
      </div>
    {/if}
  {:else if view === 'erase' && info}
    <div class="card">
      <h2 class="warn">Erase this phone's data</h2>
      <p class="small">Goes: {info.counts.visits} visits, {info.counts.employees} employees, {info.counts.locations} locations, {info.counts.contacts} contacts, the settings and the PIN.</p>
      <p class="small">Last backup: {when(info.lastBackupAt)}.</p>
      {#if !today(info.lastBackupAt) && info.counts.visits}<button class="pill" disabled={busy} onclick={backup}>back up first</button>{/if}
      <p class="small">Type ERASE.</p>
      <input class="txt" bind:value={eraseText} autocapitalize="characters" />
      <button class="pill dark" style="margin-top:10px" disabled={eraseText !== 'ERASE'} onclick={onErase}>erase</button>
    </div>
  {:else if info && settings}
    {#if msg}<p class="sec small">{msg}</p>{/if}
    <div class="top">
      <div class="sw"><span>Appearance</span><span class="seg"><button class:on={look.theme === 'light'} onclick={() => setLook({ theme: 'light' })}>light</button><button class:on={look.theme === 'dark'} onclick={() => setLook({ theme: 'dark' })}>dark</button></span></div>
      <div class="sw"><span>Contrast</span><span class="seg"><button class:on={look.contrast === 'low'} onclick={() => setLook({ contrast: 'low' })}>low</button><button class:on={look.contrast === 'high'} onclick={() => setLook({ contrast: 'high' })}>high</button></span></div>
    </div>

    <div class="st">SCORING</div>
    <div class="card list">
      <button class="rw" onclick={() => (view = 'glossary')}><span class="nm">Glossary</span><span class="ln">formulas · labels · lists</span><span class="cv">›</span></button>
      <button class="rw" onclick={() => (view = 'console')}><span class="nm">Calibration console</span><span class="ln">settings v{settings.version}</span><span class="cv">›</span></button>
    </div>

    <div class="st">DATA</div>
    <div class="card list">
      <div class="rw na"><span class="nm">Backup<br /><small>last {ago(info.lastBackupAt)} · {info.counts.visits} visits</small></span><span></span><button class="pill sm" disabled={busy || !info.counts.visits} onclick={backup}>back up now</button></div>
      <button class="rw" onclick={() => (sync?.connected && !sync.needsSignIn ? (sheet = true, syncMsg = '') : startConnect())}><span class="nm">Sync<br /><small>{sync?.connected ? 'Dropbox › Apps › TraQ' : 'Dropbox'}</small></span><span class="ln">{syncLine(sync)}{#if !sync?.connected} · connect Dropbox{:else if sync.needsSignIn} · connect again{/if}</span><span class="cv">›</span></button>
      {#if !sync?.connected}<button class="rw" onclick={() => step('backupReminderDays', [3, 7, 14, 30], 'Backup reminder')}><span class="nm">Backup reminder</span><span class="ln">after {settings.backupReminderDays} days</span><span class="cv">›</span></button>{/if}
      <button class="rw" onclick={() => { view = 'restore'; if (sync?.connected) loadDaily(); }}><span class="nm">Restore…</span><span class="ln">{sync?.connected ? 'Dropbox, backup or seed' : 'backup or seed'}</span><span class="cv">›</span></button>
      <button class="rw" onclick={() => (view = 'engine')}><span class="nm">Engine check · import report</span><span class="ln">{summary ? 'median Value ' + (summary.medianValue?.toFixed(1) ?? '–') : '–'}</span><span class="cv">›</span></button>
    </div>

    <div class="st">SECURITY</div>
    <div class="card list">
      <button class="rw" onclick={() => (view = 'pin')}><span class="nm">change PIN</span><span class="ln"></span><span class="cv">›</span></button>
      <button class="rw" onclick={() => step('relockHours', [1, 3, 6, 12], 'Lock after')}><span class="nm">Lock after</span><span class="ln">{settings.relockHours} h unused</span><span class="cv">›</span></button>
      <button class="rw" onclick={onLock}><span class="nm">lock now</span><span class="ln"></span><span class="cv"></span></button>
    </div>

    <div class="card list er"><button class="rw" onclick={() => { eraseText = ''; view = 'erase'; }}><span class="nm warn">Erase this phone's data…</span><span class="ln"></span><span class="cv">›</span></button></div>
    <p class="tiny muted">TraQ {APP_VERSION} · database {SCHEMA_VERSION}</p>
  {/if}
</div>

<style>
  .head { align-items: center; display: grid; grid-template-columns: 1fr auto 1fr; }
  .head h1 { grid-column: 2; }
  .back { min-width: 44px; height: 44px; display: flex; align-items: center; justify-self: start; padding: 0; }
  .bk { font-size: 14px; margin-left: 8px; }
  .top { display: flex; flex-direction: column; gap: 10px; margin-bottom: 8px; }
  .sw { display: flex; justify-content: space-between; align-items: center; font-size: 15px; }
  .seg { display: inline-flex; border-radius: 999px; background: var(--card); padding: 3px; }
  .seg button { min-height: 36px; padding: 0 16px; border-radius: 999px; font-size: 14px; color: var(--text2); }
  .seg button.on { background: var(--act); color: var(--f-FFFFFF); }
  .st { font-size: 10px; letter-spacing: 0.1em; color: var(--muted); margin: 18px 4px 6px; }
  .list { padding: 4px 16px; }
  .rw { display: grid; grid-template-columns: 1fr auto 14px; gap: 10px; align-items: center; width: 100%; min-height: 52px; padding: 8px 0; text-align: left; border-bottom: 1px solid var(--line); }
  .rw:last-child { border-bottom: 0; } .rw.na { grid-template-columns: 1fr auto auto; }
  .nm { font-size: 15px; } .nm small { font-size: 11px; color: var(--muted); }
  .ln { font-size: 12px; color: var(--text2); text-align: right; } .cv { color: var(--muted); }
  .off { opacity: 0.5; }
  .er { margin-top: 22px; }
  .pill.sm { min-height: 36px; padding: 0 14px; font-size: 14px; }
  .file { position: relative; overflow: hidden; } .file input { position: absolute; inset: 0; opacity: 0; }
  .txt { width: 100%; height: 44px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--paper); }
  .r { text-align: right; }
  .gl .f { font-size: 14px; line-height: 1.45; margin: 0 0 6px; } .fl { font-size: 13px; color: var(--text2); padding: 2px 0; }
  .lk { font-size: 12px; color: var(--muted); min-height: 36px; padding: 0; }
  .dim { position: fixed; inset: 0; z-index: 40; background: rgba(40, 36, 32, 0.28); }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 41; border-radius: 24px 24px 0 0; background: var(--sheet, color-mix(in srgb, var(--b-FAF9F7) 97%, transparent));
    -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.14); padding: 10px 18px calc(24px + var(--safe-b)); }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--line); margin: 0 auto 12px; }
  .stt { font-size: 20px; font-weight: 300; }
  .sg { display: grid; grid-template-columns: 1fr auto; row-gap: 8px; font-size: 14px; margin: 12px 0; } .sg > span:nth-child(odd), .sgl { color: var(--text2); }
  .sgl { padding: 0; font-size: 14px; text-align: left; min-height: 24px; } .sgl.r { text-align: right; color: var(--text); }
  .sb { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
  .dr { display: flex; justify-content: space-between; width: 100%; min-height: 44px; padding: 0; border-bottom: 1px solid var(--line); font-size: 15px; text-align: left; }
</style>
