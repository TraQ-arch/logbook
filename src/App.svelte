<script>
  import { onMount } from 'svelte';
  import Lock from './ui/Lock.svelte';
  import BottomBar from './ui/BottomBar.svelte';
  import Home from './ui/Home.svelte';
  import Settings from './ui/Settings.svelte';
  import { hasPin, lockDue, markActive, clearActive } from './ui/pin.js';
  import { db, currentSettings, askPersistence } from './data/db.js';
  import { runAutomaticRules } from './data/auto.js';
  let { updateSW = null, needRefresh = { v: false } } = $props();

  let phase = $state('loading');     // loading | setpin | locked | app
  let tab = $state('home'), page = $state(null), sheet = $state(false), version = $state(0);
  let relockHours = 3, lastMark = 0;

  onMount(async () => {
    relockHours = (await currentSettings()).relockHours;
    phase = !(await hasPin()) ? 'setpin' : lockDue(relockHours) ? 'locked' : 'app';
    if (phase === 'app') { markActive(); runAutomaticRules().then(n => { if (n.length) version++; }).catch(() => {}); }
    const app = document.getElementById('app');
    const onVis = () => {
      if (document.hidden) { app.classList.add('veiled'); if (phase === 'app') markActive(); }
      else { if (phase === 'app' && lockDue(relockHours)) phase = 'locked'; app.classList.remove('veiled'); }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', () => app.classList.add('veiled'));
    window.addEventListener('pageshow', () => { if (!document.hidden) app.classList.remove('veiled'); });
    const poke = () => { if (phase === 'app' && Date.now() - lastMark > 30000) { lastMark = Date.now(); markActive(); } };
    window.addEventListener('pointerdown', poke, { passive: true });
  });

  const unlocked = () => { markActive(); phase = 'app'; askPersistence(); runAutomaticRules().then(n => { if (n.length) version++; }).catch(() => {}); };
  const lockNow = () => { clearActive(); page = null; phase = 'locked'; };
  async function erase() {
    await db.delete(); clearActive();
    location.reload();
  }
</script>

{#if phase === 'setpin'}
  <Lock mode="set" onDone={unlocked} />
{:else if phase === 'locked'}
  <Lock mode="enter" onDone={unlocked} onErase={erase} />
{:else if phase === 'app'}
  {#if page === 'settings'}
    <Settings onBack={() => { page = null; version++; }} onLock={lockNow} onChanged={() => version++} />
  {:else}
    {#if tab === 'home'}<Home onSettings={() => (page = 'settings')} {version} />
    {:else}
      <div class="page"><div class="head"><h1>{tab}</h1><span></span></div>
        <div class="card placeholder">{tab === 'insights' ? 'stage 4' : tab === 'logs' ? 'stage 2' : 'stage 3'}</div></div>
    {/if}
    <BottomBar {tab} onTab={t => (tab = t)} onPlus={() => (sheet = true)} />
  {/if}
  {#if sheet}
    <div class="scrim" onclick={() => (sheet = false)} role="presentation"></div>
    <div class="sheet"><div class="grab"></div><p class="caps sec">New visit</p><p>Coming in stage 2.</p><button class="pill ghost" onclick={() => (sheet = false)}>Close</button></div>
  {/if}
  {#if needRefresh.v}
    <div class="update"><span>A new version of TraQ is ready.</span><button class="pill" onclick={() => updateSW?.(true)}>Update</button></div>
  {/if}
{/if}

<style>
  .scrim { position: fixed; inset: 0; background: rgba(30, 20, 15, 0.18); z-index: 30; }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 31; padding: 14px 20px calc(30px + var(--safe-b)); border-radius: 24px 24px 0 0;
    background: rgba(248, 246, 244, 0.8); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--line); margin: 0 auto 14px; }
  .update { position: fixed; left: 12px; right: 12px; bottom: calc(92px + var(--safe-b)); z-index: 25; background: var(--paper); border-radius: 18px; padding: 10px 10px 10px 16px;
    display: flex; justify-content: space-between; align-items: center; box-shadow: 0 6px 18px rgba(60, 40, 30, 0.12); }
</style>
