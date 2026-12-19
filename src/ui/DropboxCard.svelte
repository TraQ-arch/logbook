<script>
  // Empty phone (Olivier, 19 Dec): sign in to Dropbox, find TraQ's current copy, restore it with one tap
  // (nothing on the phone to overwrite). Without Dropbox, the seed import stays available.
  import { status, startConnect, remoteCopy, restoreRemote, takeNotice } from '../data/sync.js';
  let { onSettings } = $props();
  let st = $state(null), copy = $state.raw(null), phase = $state('idle'), msg = $state(takeNotice()?.error || '');
  const when = iso => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
  async function look() {
    st = await status();
    if (!st.connected || st.needsSignIn) { phase = 'off'; return; }
    phase = 'looking';
    try { copy = await remoteCopy(); phase = copy ? 'found' : 'none'; }
    catch (e) { msg = e.message || String(e); phase = 'error'; }
  }
  $effect(() => { look(); });
  async function restore() {
    phase = 'restoring';
    try { await restoreRemote(copy); location.reload(); }
    catch (e) { msg = e.message || String(e); phase = 'error'; }
  }
</script>

<div class="card paper stack dbx">
  {#if phase === 'found' && copy}
    <p class="t">Copy found in Dropbox</p>
    <p class="s">{when(copy.createdAt)} · {copy.visits} visits · {copy.employees} people · {copy.locations} places</p>
    <div class="row"><button class="pill" onclick={restore}>restore</button><button class="pill ghost" onclick={() => (phase = 'declined')}>not now</button></div>
  {:else if phase === 'restoring'}
    <p class="t">Restoring…</p>
  {:else if phase === 'looking' || phase === 'idle'}
    <p class="t">No data on this phone.</p><p class="s">Looking in Dropbox…</p>
  {:else}
    <p class="t">No data on this phone.</p>
    {#if phase === 'off'}<p class="s">{st?.needsSignIn ? 'Sign in to Dropbox again' : 'Sign in to Dropbox'} to look for TraQ's copy.</p>
      <button class="pill" onclick={startConnect}>connect Dropbox</button>
    {:else if phase === 'none'}<p class="s">No copy in Dropbox yet.</p>
    {:else if phase === 'error'}<p class="s warn">{msg}</p><button class="pill" onclick={look}>try again</button>
    {/if}
    {#if msg && phase === 'off'}<p class="s warn">{msg}</p>{/if}
    <button class="lk" onclick={onSettings}>import in Settings →</button>
  {/if}
</div>

<style>
  .t { margin: 0; } .s { margin: 0; font-size: 13px; color: var(--text2); }
  .row { display: flex; gap: 10px; }
  .lk { font-size: 13px; color: var(--muted); padding: 0; min-height: 32px; text-align: left; }
</style>
