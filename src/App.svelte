<script>
  import { onMount } from 'svelte';
  import Lock from './ui/Lock.svelte';
  import BottomBar from './ui/BottomBar.svelte';
  import Home from './ui/Home.svelte';
  import Settings from './ui/Settings.svelte';
  import NewVisit from './ui/NewVisit.svelte';
  import VisitView from './ui/VisitView.svelte';
  import Incomplete from './ui/Incomplete.svelte';
  import Logs from './ui/Logs.svelte';
  import { load as loadStore } from './ui/store.svelte.js';
  import { hasPin, lockDue, markActive, clearActive } from './ui/pin.js';
  import { db, currentSettings, askPersistence } from './data/db.js';
  import { runAutomaticRules } from './data/auto.js';
  let { updateSW = null, needRefresh = { v: false } } = $props();

  let phase = $state('loading');     // loading | setpin | locked | app
  let tab = $state('home'), version = $state(0);
  // Pages over the tabs, as a stack (Android back pops it). Each: { name, id?, prefill?, key }
  let stack = $state([]), seq = 0, ignorePop = 0;
  const page = $derived(stack.length ? stack[stack.length - 1] : null);
  function push(p) { stack = [...stack, { ...p, key: ++seq }]; history.pushState({ traq: stack.length }, ''); }
  function replace(p) { stack = [...stack.slice(0, -1), { ...p, key: ++seq }]; }
  function pop() { if (stack.length) history.back(); }      // the popstate handler removes the page
  async function openPage(p) { await loadStore(); push(p); }
  // Leave every page and show a tab (one history step back for the whole stack)
  function toTab(t) {
    tab = t;
    if (stack.length) { const n = stack.length; stack = []; ignorePop++; history.go(-n); }
    version++;
  }
  let logFlash = $state(null);     // { id, vis } of the visit just logged, shown on Logs
  function afterVisit(r) {
    if (!r) return pop();
    if (r.draft) return toTab('home');
    if (r.logged) { logFlash = { id: r.logged, vis: r.vis }; return toTab('logs'); }
    const id = r.logged || r.view || r.open;
    if (id) {
      const below = stack[stack.length - 2];
      if (below?.name === 'view' && below.id === id) { stack = [...stack.slice(0, -2), { ...below, key: ++seq }]; ignorePop++; history.back(); return; }
      return replace({ name: 'view', id });
    }
    if (r.edit) return replace({ name: 'edit', id: r.edit });
  }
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
    window.addEventListener('popstate', () => { if (ignorePop) { ignorePop--; return; } if (stack.length) { stack = stack.slice(0, -1); setTimeout(() => version++, 400); } });
  });

  const unlocked = () => { markActive(); phase = 'app'; askPersistence(); runAutomaticRules().then(n => { if (n.length) version++; }).catch(() => {}); };
  const lockNow = () => { clearActive(); stack = []; phase = 'locked'; };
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
  {#if page?.name === 'settings'}
    <Settings onBack={pop} onLock={lockNow} onChanged={() => version++} />
  {:else if page?.name === 'new' || page?.name === 'edit'}
    {#key page.key}
      <NewVisit visitId={page.id || null} prefill={page.prefill || {}} onClose={afterVisit}
        onLogged={(rec, o) => replace({ name: 'new', prefill: { date: o.date, next: true, loggedVis: rec.vis } })} />
    {/key}
  {:else if page?.name === 'view'}
    {#key page.key}<VisitView visitId={page.id} onBack={pop} onEdit={id => openPage({ name: 'edit', id })} />{/key}
  {:else if page?.name === 'incomplete'}
    {#key page.key}<Incomplete onBack={pop} onOpen={id => openPage({ name: 'edit', id })} />{/key}
  {:else}
    {#if tab === 'home'}<Home onSettings={() => push({ name: 'settings' })} {version} onFinish={id => openPage({ name: 'edit', id })} onIncomplete={() => openPage({ name: 'incomplete' })} />
    {:else if tab === 'logs'}{#key version}{#await loadStore() then _}<Logs onOpen={id => openPage({ name: 'view', id })} onIncomplete={() => openPage({ name: 'incomplete' })} highlight={logFlash?.id} logged={logFlash?.vis} onShown={() => (logFlash = null)} />{/await}{/key}
    {:else}
      <div class="page"><div class="head"><h1>{tab}</h1><span></span></div>
        <div class="card placeholder">{tab === 'insights' ? 'stage 4' : 'stage 3'}</div></div>
    {/if}
    <BottomBar {tab} onTab={t => { logFlash = null; tab = t; }} onPlus={() => openPage({ name: 'new' })} />
  {/if}
  {#if needRefresh.v}
    <div class="update"><span>A new version of TraQ is ready.</span><button class="pill" onclick={() => updateSW?.(true)}>Update</button></div>
  {/if}
{/if}

<style>
  .update { position: fixed; left: 12px; right: 12px; bottom: calc(92px + var(--safe-b)); z-index: 25; background: var(--paper); border-radius: 18px; padding: 10px 10px 10px 16px;
    display: flex; justify-content: space-between; align-items: center; box-shadow: 0 6px 18px rgba(60, 40, 30, 0.12); }
</style>
