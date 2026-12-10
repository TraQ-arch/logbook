<script>
  import readXlsxFile, { readSheetNames } from 'read-excel-file';
  import { readSheets } from '../data/sheets.js';
  import { buildSeed } from '../data/seedImport.js';
  import { writeSeed } from '../data/store.js';
  import { db, isEmpty } from '../data/db.js';
  import { todayISO } from '../engine/everyday.js';
  let { onDone } = $props();

  let wbFile = $state(null), packFile = $state(null);
  let seed = $state.raw(null), error = $state(''), busy = $state(false), replacing = $state(false), confirmText = $state(''), done = $state(false);

  async function prepare() {
    error = ''; seed = null;
    if (!wbFile || !packFile) return;
    busy = true;
    try {
      const pack = JSON.parse(await packFile.text());
      const sheets = await readSheets({ readXlsxFile, readSheetNames }, wbFile);
      seed = buildSeed(sheets, pack, todayISO());
      replacing = !(await isEmpty());
    } catch (e) { error = e.message || String(e); }
    busy = false;
  }
  async function go() {
    busy = true;
    try { await writeSeed(db, seed, { importDate: todayISO(), files: [wbFile.name, packFile.name] }); done = true; }
    catch (e) { error = e.message || String(e); }
    busy = false;
  }
</script>

<div class="stack">
  {#if done}
    <p><b>Imported.</b> {seed.report.counts.visits} visits, {seed.report.counts.employees} employees, {seed.report.counts.locations} locations.</p>
    <p>Next: make a first backup.</p>
    <button class="pill" onclick={onDone}>Done</button>
  {:else}
    <label class="file"><span>Seed workbook (.xlsx)</span>
      <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onchange={e => { wbFile = e.target.files[0]; prepare(); }} />
      <em>{wbFile?.name || 'choose…'}</em></label>
    <label class="file"><span>Import pack (.json)</span>
      <input type="file" accept=".json,.txt,application/json,text/plain,application/octet-stream" onchange={e => { packFile = e.target.files[0]; prepare(); }} />
      <em>{packFile?.name || 'choose…'}</em></label>
    {#if busy}<p class="muted">Reading…</p>{/if}
    {#if error}<p class="warn">{error}</p>{/if}
    {#if seed}
      <div class="card paper">
        <h2>Preview</h2>
        <div class="small">
          {#each Object.entries(seed.report.counts) as [k, v]}<div class="row"><span>{k}</span><span>{v}</span></div>{/each}
        </div>
        <h2 style="margin-top:14px">Rules applied</h2>
        <ul class="list small">{#each seed.report.applied as a}<li>{a}</li>{/each}</ul>
        {#if seed.report.flags.length}
          <h2 style="margin-top:14px" class="warn">To check</h2>
          <ul class="list small warn">{#each seed.report.flags as f}<li>{f}</li>{/each}</ul>
        {/if}
      </div>
      {#if replacing}
        <p class="warn">TraQ already holds data. Importing replaces all of it. Make a backup first. Type REPLACE to continue.</p>
        <input class="txt" bind:value={confirmText} autocapitalize="characters" />
      {/if}
      <button class="pill" disabled={busy || (replacing && confirmText !== 'REPLACE')} onclick={go}>Import</button>
    {/if}
  {/if}
</div>

<style>
  .file { display: flex; flex-direction: column; gap: 4px; background: var(--paper); border-radius: 14px; padding: 12px 14px; position: relative; }
  .file span { font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--text2); }
  .file em { font-style: normal; font-size: 16px; overflow-wrap: anywhere; }
  .file input { position: absolute; inset: 0; opacity: 0; }
  .txt { width: 100%; height: 44px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--paper); }
</style>
