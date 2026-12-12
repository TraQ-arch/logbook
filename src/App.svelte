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
  import Explore from './ui/Explore.svelte';
  import EmployeeProfile from './ui/EmployeeProfile.svelte';
  import LocationProfile from './ui/LocationProfile.svelte';
  import EmployeeEdit from './ui/EmployeeEdit.svelte';
  import LocationEdit from './ui/LocationEdit.svelte';
  import ShareSheet from './ui/ShareSheet.svelte';
  import Feed from './ui/Feed.svelte';
  import Insights from './ui/Insights.svelte';
  import { load as loadStore } from './ui/store.svelte.js';
  import { recall, keepIn, forget, visibility, onSessionReset, restoreScroll, toTop } from './ui/session.js';
  import { tick } from 'svelte';
  import { hasPin, lockDue, markActive, clearActive } from './ui/pin.js';
  import { db, currentSettings, askPersistence } from './data/db.js';
  import { runAutomaticRules } from './data/auto.js';
  let { updateSW = null, needRefresh = { v: false } } = $props();

  let phase = $state('loading');     // loading | setpin | locked | app
  let tab = $state('home'), version = $state(0);
  // Pages over the tabs, as a stack (Android back pops it). Each: { name, id?, prefill?, key }
  let stack = $state([]), seq = 0, ignorePop = 0;
  const page = $derived(stack.length ? stack[stack.length - 1] : null);
  // Where the window is scrolled, per place (tab root or page), within the session
  const here = () => (stack.length ? 'scroll:page:' + stack[stack.length - 1].key : 'scroll:tab:' + tab);
  const saveScroll = () => keepIn(here(), window.scrollY);
  async function arrive(fresh) { await tick(); if (fresh) toTop(); else restoreScroll(recall(here(), 0)); }
  function push(p) { saveScroll(); stack = [...stack, { ...p, key: ++seq }]; history.pushState({ traq: stack.length }, ''); arrive(true); }
  function replace(p) { stack = [...stack.slice(0, -1), { ...p, key: ++seq }]; arrive(true); }
  function pop() { if (stack.length) history.back(); }      // the popstate handler removes the page
  async function openPage(p) { await loadStore(); push(p); }
  // Leave every page and show a tab (one history step back for the whole stack)
  function toTab(t, { top = false } = {}) {
    saveScroll();
    if (stack.length) for (const x of stack) forget('scroll:page:' + x.key);
    tab = t;
    if (top) forget('scroll:tab:' + t);
    arrive(top);
    if (stack.length) { const n = stack.length; stack = []; ignorePop++; history.go(-n); }
    version++;
  }
  // Bottom bar: another tab → it comes back as left in this session. The tab already shown: a first tap scrolls
  // to the top, a second tap clears its search, view and filters (Olivier, 12 Dec).
  function tapTab(t) {
    logFlash = null;
    if (t !== tab) { saveScroll(); tab = t; arrive(false); return; }
    if (window.scrollY > 4) { window.scrollTo({ top: 0, behavior: 'smooth' }); forget('scroll:tab:' + t); return; }
    forget(t); forget('scroll:tab:' + t); version++;
  }
  let logFlash = $state(null);     // { id, vis } of the visit just logged, shown on Logs
  function afterVisit(r) {
    if (!r) return pop();
    if (r.draft) return toTab('home');
    if (r.logged) { logFlash = { id: r.logged, vis: r.vis }; return toTab('logs', { top: true }); }
    const id = r.logged || r.view || r.open;
    if (id) {
      const below = stack[stack.length - 2];
      if (below?.name === 'view' && below.id === id) { stack = [...stack.slice(0, -2), { ...below, key: ++seq }]; ignorePop++; history.back(); return; }
      return replace({ name: 'view', id });
    }
    if (r.edit) return replace({ name: 'edit', id: r.edit });
  }
  // Profiles: display → edit (cancel goes back; save shows the profile, refreshed)
  const openProfile = p => openPage({ name: p.type === 'employee' ? 'emp' : 'loc', id: p.id });
  const editProfile = p => openPage({ name: p.type === 'employee' ? 'empEdit' : 'locEdit', id: p.id || null, prefill: p.prefill || null });
  async function savedProfile(type, id) {
    // A new place made for the open visit (Maps share): attach it to that draft, then continue the visit
    if (page?.forVisit) {
      const v = await db.visits.get(page.forVisit), l = await db.locations.get(id);
      if (v && !v.locationId) await db.visits.update(v.id, { locationId: id, kind: v.kind || l?.kind || null, updatedAt: new Date().toISOString() });
      await loadStore(); return replace({ name: 'edit', id: page.forVisit });
    }
    const below = stack[stack.length - 2];
    const name = type === 'employee' ? 'emp' : 'loc';
    if (below?.name === name && below.id === id) { stack = [...stack.slice(0, -2), { ...below, key: ++seq }]; ignorePop++; history.back(); return; }
    replace({ name, id });
  }
  // Share target: Maps opens TraQ with ?title=…&text=…; the sheet appears once TraQ is unlocked
  let shared = $state(null);
  { const q = new URLSearchParams(location.search); if (q.get('title') || q.get('text') || q.get('url')) { shared = { title: q.get('title') || '', text: q.get('text') || '', url: q.get('url') || '' }; history.replaceState(null, '', location.pathname); } }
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
    window.addEventListener('popstate', () => { if (ignorePop) { ignorePop--; return; } if (stack.length) { forget('scroll:page:' + stack[stack.length - 1].key); stack = stack.slice(0, -1); arrive(false); setTimeout(() => version++, 400); } });
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    document.addEventListener('visibilitychange', () => visibility(document.hidden));
    onSessionReset(() => { if (!stack.length) toTop(); version++; });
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
      <NewVisit visitId={page.id || null} prefill={page.prefill || {}} onClose={afterVisit} />
    {/key}
  {:else if page?.name === 'view'}
    {#key page.key}<VisitView visitId={page.id} onBack={pop} onEdit={id => openPage({ name: 'edit', id })} onOpenProfile={openProfile} />{/key}
  {:else if page?.name === 'incomplete'}
    {#key page.key}<Incomplete onBack={pop} onOpen={id => openPage({ name: 'edit', id })} onEditProfile={editProfile} />{/key}
  {:else if page?.name === 'emp'}
    {#key page.key}<EmployeeProfile id={page.id} onBack={pop} onEdit={id => editProfile({ type: 'employee', id })} onOpenVisit={id => openPage({ name: 'view', id })} onOpenProfile={openProfile} />{/key}
  {:else if page?.name === 'loc'}
    {#key page.key}<LocationProfile id={page.id} onBack={pop} onEdit={id => editProfile({ type: 'location', id })} onOpenVisit={id => openPage({ name: 'view', id })} onOpenProfile={openProfile} />{/key}
  {:else if page?.name === 'empEdit'}
    {#key page.key}<EmployeeEdit id={page.id} onCancel={pop} onSaved={id => savedProfile('employee', id)} />{/key}
  {:else if page?.name === 'feed'}
    {#key page.key}<Feed onBack={pop} onOpenProfile={openProfile} onLog={prefill => openPage({ name: 'new', prefill })} />{/key}
  {:else if page?.name === 'locEdit'}
    {#key page.key}<LocationEdit id={page.id} prefill={page.prefill} onCancel={pop} onSaved={id => savedProfile('location', id)} />{/key}
  {:else}
    {#if tab === 'home'}<Home onSettings={() => push({ name: 'settings' })} {version} onFinish={id => openPage({ name: 'edit', id })} onIncomplete={() => openPage({ name: 'incomplete' })}
      onFeed={() => openPage({ name: 'feed' })} onInsights={() => { tab = 'insights'; version++; }} onOpenProfile={openProfile} onLog={prefill => openPage({ name: 'new', prefill })} />
    {:else if tab === 'logs'}{#key version}{#await loadStore() then _}<Logs onOpen={id => openPage({ name: 'view', id })} onIncomplete={() => openPage({ name: 'incomplete' })} onNewAt={date => openPage({ name: 'new', prefill: { date } })} highlight={logFlash?.id} logged={logFlash?.vis} onShown={() => (logFlash = null)} />{/await}{/key}
    {:else if tab === 'explore'}{#key version}{#await loadStore() then _}<Explore onOpenProfile={openProfile} onLog={prefill => openPage({ name: 'new', prefill })}
        onIncomplete={() => openPage({ name: 'incomplete' })} onNew={type => editProfile({ type })} />{/await}{/key}
    {:else if tab === 'insights'}{#key version}{#await loadStore() then _}<Insights onOpenVisit={id => openPage({ name: 'view', id })} onSettings={() => push({ name: 'settings' })} />{/await}{/key}
    {/if}
    <BottomBar {tab} onTab={tapTab} onPlus={() => openPage({ name: 'new' })} />
  {/if}
  {#if shared}{#await loadStore() then _}<ShareSheet {shared} onCancel={() => (shared = null)}
      onNew={(prefill, forVisit) => { shared = null; openPage({ name: 'locEdit', id: null, prefill, forVisit }); }}
      onUpdate={(id, prefill) => { shared = null; openPage({ name: 'locEdit', id, prefill }); }} />{/await}{/if}
  {#if needRefresh.v}
    <div class="update"><span>A new version of TraQ is ready.</span><button class="pill" onclick={() => updateSW?.(true)}>Update</button></div>
  {/if}
{/if}

<style>
  .update { position: fixed; left: 12px; right: 12px; bottom: calc(92px + var(--safe-b)); z-index: 25; background: var(--paper); border-radius: 18px; padding: 10px 10px 10px 16px;
    display: flex; justify-content: space-between; align-items: center; box-shadow: 0 6px 18px rgba(60, 40, 30, 0.12); }
</style>
