<script>
  // The new formula found in Dropbox (or picked by hand): one tap to use it
  import { pendingFormula, useFormula, laterFormula } from '../data/formula.js';
  let { onDone = () => {}, pack = null } = $props();
  let p = $state.raw(null), err = $state(''), busy = $state(false);
  $effect(() => { if (pack) p = pack; else pendingFormula().then(x => (p = x)).catch(() => {}); });
  async function use() { busy = true; try { await useFormula(p); p = null; onDone(true); } catch (e) { err = e.message || String(e); } busy = false; }
</script>

{#if p}
  <div class="card paper stack fc">
    <p class="t">The new Value formula is ready.</p>
    <p class="s">Fair tips are worked out from the tags, and Value follows. Your visits, ratings, Ome and Ohim stay as they are. The old formula stays in Settings, Calibration console, History.</p>
    {#if err}<p class="s warn">{err}</p>{/if}
    <div class="row0"><button class="pill" disabled={busy} onclick={use}>use it</button><button class="pill ghost" onclick={async () => { if (!pack) await laterFormula(); p = null; onDone(false); }}>not now</button></div>
  </div>
{/if}

<style>
  .fc { background: var(--b-F3F1EF); box-shadow: none; } .fc .pill:not(.ghost) { background: var(--b-8A95A1); }
  .t { margin: 0; font-size: 19px; line-height: 25px; color: var(--f-56606B); } .s { margin: 0; font-size: 14px; line-height: 19px; color: var(--f-767E88); } .row0 { display: flex; gap: 10px; }
</style>
