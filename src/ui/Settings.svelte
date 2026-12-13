<script>
  import BackLabel from './BackLabel.svelte';
  import writeXlsxFile from 'write-excel-file';
  import Import from './Import.svelte';
  import Lock from './Lock.svelte';
  import { db, counts, currentSettings, getMeta, setMeta, SCHEMA_VERSION } from '../data/db.js';
  import { makeBackup, makeExcel, restoreBackup, validateBackup, shareOrDownload, stamp, APP_VERSION } from '../data/store.js';
  import { loadAll, engineSummary } from './data.js';
  import { formatK } from '../engine/everyday.js';
  import { sharedCandidates } from '../engine/visit.js';
  import { saveSettings } from '../data/db.js';
  let { onBack, onLock, onChanged } = $props();
  let zaloNum = $state('');   // stage-3 phone test: does a zalo.me link open the profile in Zalo?
  const zaloLink = $derived(zaloNum.replace(/[^\d]/g, '').replace(/^84/, '0'));

  let view = $state('main');           // main | import | pin
  let info = $state(null), msg = $state(''), busy = $state(false);
  let restoreObj = $state.raw(null), restoreText = $state(''), restoreErr = $state('');
  let summary = $state(null), settings = $state(null), persisted = $state(null), candidates = $state([]);
  async function toggleShared(c) {
    const cur = settings.sharedCodes || [];
    settings = await saveSettings({ sharedCodes: cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c] }, 'Codes in both systems');
    onChanged?.();
  }
  let bonusCodes = $state([]);
  async function toggleC(c) {
    const cur = settings.cCodes || [];
    settings = await saveSettings({ cCodes: cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c] }, 'Codes counted in C');
    onChanged?.();
  }

  // Monthly budget cap (per pay cycle): a soft pacing indicator on Home and Insights, never a block
  let capText = $state('');
  async function saveCap() {
    const n = Number(String(capText).replace(/[^0-9.]/g, ''));
    const cap = capText.trim() === '' || !n ? null : Math.round(n < 100000 ? n * 1000 : n);   // typed in k, like money elsewhere
    settings = await saveSettings({ budgetCap: cap }, 'Budget cap');
    capText = cap ? String(Math.round(cap / 1000)) : '';
    onChanged?.();
  }
  async function refresh() {
    info = { counts: await counts(), lastBackupAt: await getMeta('lastBackupAt'), importedAt: await getMeta('importedAt'), report: await getMeta('importReport') };
    settings = await currentSettings();
    capText = settings.budgetCap ? String(Math.round(settings.budgetCap / 1000)) : '';
    candidates = sharedCandidates(await db.rules.toArray()).filter(x => x.level !== settings.scoring.exclusiveLevel && x.level !== settings.scoring.bonusLevel);
    const rules = await db.rules.toArray();
    bonusCodes = [...new Set(rules.filter(r => r.level === settings.scoring.bonusLevel).flatMap(r => r.codes))];
    try { persisted = await navigator.storage?.persisted?.(); } catch { persisted = null; }
    summary = info.counts.visits ? engineSummary(await loadAll()) : null;
  }
  $effect(() => { refresh(); });

  const when = iso => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'never');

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
        msg = r.how === 'shared' ? `Sent to the share sheet: ${r.names.join(', ')}` : r.how === 'mixed' ? `Shared ${r.names.join(', ')}; saved to Downloads: ${r.downloaded.join(', ')}` : `Saved to Downloads: ${r.names.join(', ')}`;
      }
    } catch (e) { msg = 'Backup failed: ' + (e.message || e); }
    busy = false; refresh(); onChanged?.();
  }

  async function pickRestore(e) {
    restoreErr = ''; restoreObj = null;
    const f = e.target.files[0]; if (!f) return;
    try { const b = JSON.parse(await f.text()); restoreErr = validateBackup(b) || ''; if (!restoreErr) restoreObj = { b, name: f.name }; }
    catch { restoreErr = 'This file is not a TraQ backup.'; }
  }
  async function doRestore() {
    busy = true;
    try {
      if (info.counts.visits) {   // safety copy of what is about to be replaced
        await shareOrDownload([new File([JSON.stringify(await makeBackup(db))], `TraQ_before_restore_${stamp()}.json`, { type: 'application/json' })], 'TraQ safety copy');
      }
      await restoreBackup(db, restoreObj.b); msg = `Restored from ${restoreObj.name}.`; restoreObj = null; restoreText = ''; }
    catch (e) { restoreErr = e.message || String(e); }
    busy = false; refresh(); onChanged?.();
  }

  const constants = s => [
    ['Service S', `${s.service.ohim} Ohim + ${s.service.ome} Ome`],
    ['Quality Q', `${1 - s.qualityE} S + ${s.qualityE} E`],
    ['Fair tip', `${formatK(s.t0)} + ${formatK(s.slope)} × S (per 90)`],
    ['Allowance', Object.entries(s.allowance).map(([g, v]) => `${g} ${formatK(v)}`).join(' · ') || '–'],
    ['Usual price per 90', Object.entries(s.bc).map(([g, v]) => `${g} ${formatK(v)}`).join(' · ') || '–'],
    ['E median · credit', `${s.eMedian} · ${s.eCredit}`],
    ['Value K · fair point', `${formatK(s.k)} · ${s.fairPoint}`],
    ['Fee weight · reference', `${s.feeWeight} · ${formatK(s.feeRef)}`],
    ['Tags', `lean < ${s.tags.lean} · fair ≤ ${s.tags.fair} · generous ≤ ${s.tags.generous}`],
    ['Suggested rating', `${s.rating.a} + ${s.rating.ome} Ome + ${s.rating.ohim} Ohim (blend ${s.rating.blend})`],
    ['TIER window', `S ±${s.tier.sWindow} · E ±${s.tier.eWindow} · min ${s.tier.minVisits} · q ${s.tier.quantile}`],
    ['Kinds', s.kinds.map(k => k.group === k.name ? k.name : `${k.name}→${k.group}`).join(' · ') || '–'],
    ['quen threshold · Réessayer', `${s.quenThreshold} visits · ${s.reessayerVisits} visits`],
    ['Re-lock · backup reminder', `${s.relockHours} h · ${s.backupReminderDays} days`],
  ];
</script>

{#if view === 'pin'}
  <Lock mode="set" onDone={() => { view = 'main'; msg = 'PIN changed.'; }} onCancel={() => (view = 'main')} />
{/if}

<div class="page">
  <div class="head"><button class="back" onclick={() => (view === 'import' ? (view = 'main', refresh()) : onBack())}>←{#if view !== 'import'}<BackLabel />{/if}</button><h1>{view === 'import' ? 'Import seed' : 'Settings'}</h1><span></span></div>

  {#if view === 'import'}
    <Import onDone={() => { view = 'main'; refresh(); onChanged?.(); }} />
  {:else if info}
    {#if msg}<p class="sec">{msg}</p>{/if}
    <div class="card">
      <h2>Data</h2>
      <div class="small">
        <div class="row"><span>Visits</span><span>{info.counts.visits}</span></div>
        <div class="row"><span>Employees · Locations · Contacts</span><span>{info.counts.employees} · {info.counts.locations} · {info.counts.contacts}</span></div>
        <div class="row"><span>Last backup</span><span class:warn={!info.lastBackupAt}>{when(info.lastBackupAt)}</span></div>
        <div class="row"><span>Imported</span><span>{info.importedAt || '–'}</span></div>
        <div class="row"><span>Storage kept by Android</span><span>{persisted === true ? 'yes' : persisted === false ? 'not yet' : '–'}</span></div>
      </div>
      <div class="btns">
        <button class="pill" disabled={busy || !info.counts.visits} onclick={backup}>Back up now</button>
        <button class="pill ghost" onclick={() => (view = 'import')}>Import seed…</button>
        <label class="pill ghost file">Restore…<input type="file" accept=".json,.txt,application/json,text/plain,application/octet-stream" onchange={pickRestore} /></label>
      </div>
      <p class="tiny muted">Backup = a full JSON file (for restore) and an Excel copy.</p>
      {#if restoreErr}<p class="warn small">{restoreErr}</p>{/if}
      {#if restoreObj}
        <div class="stack">
          <p class="small">{restoreObj.name}: {restoreObj.b.tables.visits.length} visits, saved {when(restoreObj.b.createdAt)}. Restoring replaces everything on this phone (your PIN stays); a safety copy of the current data is saved first. Type RESTORE.</p>
          <input class="txt" bind:value={restoreText} autocapitalize="characters" />
          <button class="pill dark" disabled={busy || restoreText !== 'RESTORE'} onclick={doRestore}>Restore</button>
        </div>
      {/if}
    </div>

    {#if settings}
      <div class="card">
        <h2>Budget cap</h2>
        <p class="tiny muted">Per pay cycle ({settings.periodStartDay}th to the day before). Shown on Home and Insights; never blocks logging.</p>
        <div class="cap"><input class="zin" inputmode="numeric" placeholder="none" bind:value={capText} onblur={saveCap} onkeydown={e => e.key === 'Enter' && e.currentTarget.blur()} /><span class="small muted">k</span></div>
      </div>
    {/if}

    {#if summary}
      <div class="card">
        <h2>Engine check</h2>
        <div class="small">
          <div class="row"><span>Logged visits · with scores</span><span>{summary.logged} · {summary.scored}</span></div>
          <div class="row"><span>Median Value</span><span>{summary.medianValue?.toFixed(1) ?? '–'}</span></div>
          <div class="row"><span>Visits with a PAST tip</span><span>{summary.withPast}</span></div>
          <div class="row"><span>Tags</span><span>{Object.entries(summary.tags).map(([k, v]) => `${k} ${v}`).join(' · ')}</span></div>
        </div>
      </div>
    {/if}

    {#if info.report}
      <details class="card"><summary><h2 style="display:inline">Import report</h2></summary>
        <ul class="list small">{#each info.report.applied as a}<li>{a}</li>{/each}</ul>
        {#if info.report.flags.length}<ul class="list small warn">{#each info.report.flags as f}<li>{f}</li>{/each}</ul>{/if}
      </details>
    {/if}

    {#if candidates.length}
      <div class="card">
        <h2>Codes counted in both systems</h2>
        <p class="tiny muted">Ticked together on New Visit, shown in the middle of the grid.</p>
        <div class="btns">{#each candidates as x}<button class="pill" class:ghost={!(settings.sharedCodes || []).includes(x.code)} onclick={() => toggleShared(x.code)}>{x.code}</button>{/each}</div>
      </div>
    {/if}

    {#if bonusCodes.length}
      <div class="card">
        <h2>Codes counted in C</h2>
        <p class="tiny muted">Counted with CA and CH in each pay cycle of Logs.</p>
        <div class="btns">{#each bonusCodes as c}<button class="pill" class:ghost={!(settings.cCodes || []).includes(c)} onclick={() => toggleC(c)}>{c}</button>{/each}</div>
      </div>
    {/if}

    <details class="card"><summary><h2 style="display:inline">Zalo link test</h2></summary>
      <input class="zin" inputmode="tel" placeholder="phone number" bind:value={zaloNum} />
      {#if zaloLink.length >= 9}<div class="btns"><a class="pill ghost" href={'https://zalo.me/' + zaloLink} target="_blank" rel="noopener">zalo.me/{zaloLink}</a></div>{/if}
    </details>

    <div class="card">
      <h2>Security</h2>
      <div class="btns"><button class="pill ghost" onclick={() => (view = 'pin')}>Change PIN</button><button class="pill ghost" onclick={onLock}>Lock now</button></div>
    </div>

    {#if settings}
      <details class="card"><summary><h2 style="display:inline">Constants · version {settings.version}</h2></summary>
        <div class="small">{#each constants(settings) as [k, v]}<div class="row"><span>{k}</span><span class="r">{v}</span></div>{/each}</div>
        <p class="tiny muted">Editing comes with the calibration console.</p>
      </details>
    {/if}

    <p class="tiny muted">TraQ {APP_VERSION} · database {SCHEMA_VERSION}</p>
  {/if}
</div>

<style>
  .head { align-items: center; }
  .back { font-size: 24px; width: 44px; height: 44px; margin-left: -12px; color: var(--text2); }
  .btns { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
  .file { position: relative; overflow: hidden; }
  .file input { position: absolute; inset: 0; opacity: 0; }
  .txt { width: 100%; height: 44px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--paper); }
  .r { text-align: right; }
  summary { list-style: none; cursor: pointer; }
  .zin { width: 100%; height: 40px; border: 1px solid var(--line); border-radius: 12px; padding: 0 12px; margin: 10px 0; background: var(--paper); font-size: 16px; }
  .cap { display: flex; align-items: baseline; gap: 6px; } .cap .zin { max-width: 140px; }
</style>
