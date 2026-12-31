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
  import GlossaryCard from './ui/GlossaryCard.svelte';
  import { finishConnect, startSync, syncSoon } from './data/sync.js';
  import { closeGloss, gloss } from './ui/glossary.svelte.js';
  import { load as loadStore } from './ui/store.svelte.js';
  import { recall, keepIn, forget, visibility, onSessionReset, restoreScroll, toTop } from './ui/session.js';
  import { tick } from 'svelte';
  import { swipeDown } from './ui/swipe.js';
  import { go, settle, busy, tapped, boxOf, stillThere, sheetT, scrimT } from './ui/motion.js';
  import { nav } from './ui/nav.svelte.js';
  import { data, empName, locName } from './ui/store.svelte.js';
  import { visShort } from './engine/visit.js';
  import { hasPin, lockDue, markActive, clearActive } from './ui/pin.js';
  import { db, currentSettings, askPersistence } from './data/db.js';
  import { runAutomaticRules } from './data/auto.js';
  let { updateSW = null, needRefresh = { v: false } } = $props();

  let phase = $state('loading');     // loading | setpin | locked | app
  let tab = $state('home'), version = $state(0);
  // Pages over the tabs, as a stack (Android back pops it). Each: { name, id?, prefill?, key, from }
  // `from` = where the page was opened from (the tapped capsule or row), for Back to collapse into it.
  let stack = $state([]), seq = 0, ignorePop = 0;
  const page = $derived(stack.length ? stack[stack.length - 1] : null);
  const TABS = ['home', 'explore', 'logs', 'insights'];
  const FORMS = ['new', 'edit', 'empEdit', 'locEdit'];
  const barOn = p => !p || !FORMS.includes(p.name);          // the bottom bar stays on nested pages, not on forms
  const barMove = (a, b) => (barOn(a) && !barOn(b) ? 'hide' : !barOn(a) && barOn(b) ? 'show' : null);
  // One load of the data per screen change; transitions wait for it before taking the new picture
  const storeP = $derived.by(() => { version; tab; return busy(loadStore()); });
  // Where the window is scrolled, per place (tab root or page), within the session
  const here = () => (stack.length ? 'scroll:page:' + stack[stack.length - 1].key : 'scroll:tab:' + tab);
  const saveScroll = () => keepIn(here(), window.scrollY);
  const backTo = () => { const y = recall(here(), 0); window.scrollTo(0, y); restoreScroll(y); };
  const plusBox = () => boxOf(document.querySelector('.bar .plus'));

  function push(p, { from = tapped() } = {}) {
    saveScroll();
    const nv = FORMS.slice(0, 2).includes(p.name);
    const before = page, entry = { ...p, key: ++seq, from };
    return go(nv ? 'nvOpen' : 'push', async () => {
      stack = [...stack, entry]; history.pushState({ traq: stack.length }, '');
      await tick(); toTop();
    }, { from, bar: barMove(before, entry) });
  }
  function replace(p) {
    const before = page, entry = { ...p, key: ++seq, from: page?.from || null };
    return go('fade', async () => { stack = [...stack.slice(0, -1), entry]; await tick(); toTop(); }, { bar: barMove(before, entry) });
  }
  function pop() { if (stack.length) history.back(); }      // the popstate handler removes the page
  // Keep the first n pages (n = 0: the tab itself). One page back collapses into what opened it, if still on screen;
  // a longer jump (trail, tab root, a page already in the trail) fades the top page away.
  function popTo(n, { fromHistory = false } = {}) {
    if (n >= stack.length) return;
    saveScroll();
    const removed = stack.slice(n), top = removed[removed.length - 1];
    const after = n ? stack[n - 1] : null;
    const isForm = FORMS.slice(0, 2).includes(top.name);
    const origin = removed.length === 1 ? top.from : null;
    if (!fromHistory) { ignorePop++; history.go(-removed.length); }
    return go(isForm ? 'nvClose' : 'pop', async () => {
      // Fresh data first (read again only if something was written), then the screen, drawn once: nothing may
      // redraw it after the motion (26 Dec: a second drawing 400 ms later was the flash).
      await loadStore();
      for (const x of removed) forget('scroll:page:' + x.key);
      stack = stack.slice(0, n);
      await settle(); backTo();
    }, { to: () => (isForm ? (barOn(after) ? plusBox() : null) : stillThere(origin)), bar: barMove(top, after) });
  }
  // A page already in the trail is never opened twice: jump back to it instead
  async function openPage(p, opts = {}) {
    const from = opts.from === undefined ? tapped() : opts.from;
    const i = p.id ? stack.findIndex(x => x.name === p.name && x.id === p.id) : -1;
    if (i >= 0) return popTo(i + 1);
    await loadStore(); return push(p, { from });
  }
  // Leave every page and show a tab (one history step back for the whole stack)
  function toTab(t, { top = false, kind = 'tab', to = null } = {}) {
    saveScroll();
    const dir = TABS.indexOf(t) >= TABS.indexOf(tab) ? 1 : -1;
    const before = page, n = stack.length;
    if (n) { ignorePop++; history.go(-n); }
    return go(kind, async () => {
      await loadStore();
      for (const x of stack) forget('scroll:page:' + x.key);
      stack = []; tab = t;
      if (top) forget('scroll:tab:' + t);
      version++;
      await tick(); if (top) toTop();
      await settle(); if (!top) backTo();
    }, { dir, to, bar: barMove(before, null) });
  }
  // Bottom bar: another tab → it comes back as left in this session. The tab already shown: a first tap scrolls
  // to the top, a second tap clears its search, view and filters (Olivier, 12 Dec). On a nested page, the lit tab
  // takes you back to its root.
  function tapTab(t) {
    logFlash = null;
    if (stack.length) return t === tab ? popTo(0) : toTab(t);
    if (t !== tab) {
      saveScroll();
      const dir = TABS.indexOf(t) > TABS.indexOf(tab) ? 1 : -1;
      return go('tab', async () => { tab = t; await settle(); backTo(); }, { dir });
    }
    if (window.scrollY > 4) { window.scrollTo({ top: 0, behavior: 'smooth' }); forget('scroll:tab:' + t); return; }
    forget(t); forget('scroll:tab:' + t); version++;
  }
  let logFlash = $state(null);     // { id, vis } of the visit just logged, shown on Logs
  function afterVisit(r) {
    syncSoon(2000);   // leaving New Visit (logged, draft or back): its copy goes to Dropbox shortly
    if (!r) return pop();
    // Save as draft: the form settles into its card on Home. Log: it becomes the new row in Logs.
    if (r.draft) return toTab('home', { top: true, kind: 'land', to: () => boxOf(document.querySelector(`[data-open="${r.draft}"]`) || document.querySelector('[data-open]')) });
    if (r.logged) { logFlash = { id: r.logged, vis: r.vis }; return toTab('logs', { top: true, kind: 'land', to: () => boxOf(document.querySelector(`[data-id="${r.logged}"]`)) }); }
    const id = r.logged || r.view || r.open;
    if (id) {
      const below = stack[stack.length - 2];
      if (below?.name === 'view' && below.id === id) return popTo(stack.length - 1);
      return replace({ name: 'view', id });
    }
    if (r.edit) return replace({ name: 'edit', id: r.edit });
  }
  // Profiles: display → edit (cancel goes back; save shows the profile, refreshed)
  const openProfile = p => openPage({ name: p.type === 'employee' ? 'emp' : 'loc', id: p.id });
  const editProfile = p => openPage({ name: p.type === 'employee' ? 'empEdit' : 'locEdit', id: p.id || null, prefill: p.prefill || null });
  const logFrom = prefill => openPage({ name: 'new', prefill });
  async function savedProfile(type, id) {
    // A new place made for the open visit (Maps share): attach it to that draft, then continue the visit
    if (page?.forVisit) {
      const v = await db.visits.get(page.forVisit), l = await db.locations.get(id);
      if (v && !v.locationId) await db.visits.update(v.id, { locationId: id, kind: v.kind || l?.kind || null, updatedAt: new Date().toISOString() });
      await loadStore(); return replace({ name: 'edit', id: page.forVisit });
    }
    const below = stack[stack.length - 2];
    const name = type === 'employee' ? 'emp' : 'loc';
    if (below?.name === name && below.id === id) { await loadStore(); return popTo(stack.length - 1); }
    replace({ name, id });
  }

  // ---------- the back arrow names its destination; a long press on Back shows the trail ----------
  const INK = { emp: 'var(--f-5E7350)', loc: 'var(--f-8E5A63)', view: 'var(--f-8A6A3A)' };
  const TABNAME = { home: 'Home', explore: 'Explore', logs: 'Logs', insights: 'Insights' };
  const OTHER = { feed: 'Recommendations', incomplete: 'Incomplete', settings: 'Settings', new: 'New visit', edit: 'Visit', empEdit: 'Edit', locEdit: 'Edit' };
  function labelOf(x) {
    if (!x) return { label: TABNAME[tab], ink: 'var(--f-666766)' };
    const D = data();
    if (x.name === 'emp') return { label: empName(D?.empMap.get(x.id)) || 'Employee', ink: INK.emp };
    if (x.name === 'loc') return { label: locName(D?.locMap.get(x.id)) || 'Location', ink: INK.loc };
    if (x.name === 'view') return { label: 'VIS ' + visShort(D?.rawById.get(x.id)?.vis), ink: INK.view };
    return { label: OTHER[x.name] || '', ink: 'var(--f-666766)' };
  }
  $effect(() => { nav.back = labelOf(stack.length > 1 ? stack[stack.length - 2] : null); version; });
  let trail = $state(false), lp = null, eatClick = false;
  // A glossary card takes one history step, so Android Back closes it; closing it otherwise gives the step back
  let glossStep = false;
  $effect(() => {
    if (gloss.open && !glossStep) { glossStep = true; history.pushState({ traq: stack.length, gloss: 1 }, ''); }
    else if (!gloss.open && glossStep) { glossStep = false; ignorePop++; history.back(); }
  });
  const isBack = t => t?.closest?.('button[aria-label="Back"], button.back');
  const trailItems = $derived(trail ? [labelOf(null), ...stack.slice(0, -1).map(labelOf)].map((x, i) => ({ ...x, n: i })).reverse() : []);

  // Share target: Maps opens TraQ with ?title=…&text=…; the sheet appears once TraQ is unlocked
  let shared = $state(null);
  { const q = new URLSearchParams(location.search); if (q.get('title') || q.get('text') || q.get('url')) { shared = { title: q.get('title') || '', text: q.get('text') || '', url: q.get('url') || '' }; history.replaceState(null, '', location.pathname); } }
  let relockHours = 3, lastMark = 0;

  onMount(async () => {
    await finishConnect().catch(() => null);   // back from Dropbox's sign-in page: swap the code for keys
    startSync();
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
    window.addEventListener('popstate', e => {
      if (ignorePop) { ignorePop--; return; }
      if (glossStep) { glossStep = false; closeGloss(); return; }    // Android Back closes an open glossary card first
      if (stack.length) popTo(Math.max(0, Math.min(stack.length - 1, e.state?.traq ?? stack.length - 1)), { fromHistory: true });
    });
    // Long press on Back → the trail (Olivier, 12 Dec); the click that follows is swallowed
    window.addEventListener('pointerdown', e => {
      if (!stack.length || !isBack(e.target)) return;
      clearTimeout(lp); lp = setTimeout(() => { lp = null; eatClick = true; navigator.vibrate?.(10); trail = true; }, 450);
    }, true);
    const cancel = () => { clearTimeout(lp); lp = null; };
    window.addEventListener('pointerup', cancel, true); window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('click', e => { if (eatClick) { eatClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
    window.addEventListener('contextmenu', e => { if (isBack(e.target)) e.preventDefault(); }, true);
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    document.addEventListener('visibilitychange', () => visibility(document.hidden));
    onSessionReset(() => { if (!stack.length) toTop(); version++; });
  });

  const unlocked = () => { markActive(); phase = 'app'; askPersistence(); runAutomaticRules().then(n => { if (n.length) version++; }).catch(() => {}); };
  const lockNow = () => { clearActive(); stack = []; trail = false; phase = 'locked'; };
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
    {#key page.key}<Settings onBack={pop} onLock={lockNow} onErase={erase} start={page.view || 'main'} onChanged={() => version++} />{/key}
  {:else if page?.name === 'new' || page?.name === 'edit'}
    {#key page.key}
      <NewVisit visitId={page.id || null} prefill={page.prefill || {}} onClose={afterVisit} />
    {/key}
  {:else if page?.name === 'view'}
    {#key page.key}<VisitView visitId={page.id} onBack={pop} onEdit={id => openPage({ name: 'edit', id })} onOpenProfile={openProfile} />{/key}
  {:else if page?.name === 'incomplete'}
    {#key page.key}<Incomplete onBack={pop} onOpen={id => openPage({ name: 'edit', id })} onEditProfile={editProfile} />{/key}
  {:else if page?.name === 'emp'}
    {#key page.key}<EmployeeProfile id={page.id} onBack={pop} onEdit={id => editProfile({ type: 'employee', id })} onOpenVisit={id => openPage({ name: 'view', id })} onOpenProfile={openProfile} onLog={logFrom} />{/key}
  {:else if page?.name === 'loc'}
    {#key page.key}<LocationProfile id={page.id} onBack={pop} onEdit={id => editProfile({ type: 'location', id })} onOpenVisit={id => openPage({ name: 'view', id })} onOpenProfile={openProfile} onLog={logFrom} />{/key}
  {:else if page?.name === 'empEdit'}
    {#key page.key}<EmployeeEdit id={page.id} onCancel={pop} onSaved={id => savedProfile('employee', id)} />{/key}
  {:else if page?.name === 'feed'}
    {#key page.key}<Feed onBack={pop} onOpenProfile={openProfile} onLog={logFrom} />{/key}
  {:else if page?.name === 'locEdit'}
    {#key page.key}<LocationEdit id={page.id} prefill={page.prefill} onCancel={pop} onSaved={id => savedProfile('location', id)} />{/key}
  {:else}
    {#if tab === 'home'}<Home onSettings={() => push({ name: 'settings' })} {version} onFinish={id => openPage({ name: 'edit', id })} onIncomplete={() => openPage({ name: 'incomplete' })}
      onFeed={() => openPage({ name: 'feed' })} onInsights={() => tapTab('insights')} onOpenProfile={openProfile} onLog={logFrom} />
    {:else if tab === 'logs'}{#key version}{#await storeP then _}<Logs onOpen={id => openPage({ name: 'view', id })} onIncomplete={() => openPage({ name: 'incomplete' })} onNewAt={date => openPage({ name: 'new', prefill: { date } })} highlight={logFlash?.id} logged={logFlash?.vis} onShown={() => (logFlash = null)} />{/await}{/key}
    {:else if tab === 'explore'}{#key version}{#await storeP then _}<Explore onOpenProfile={openProfile} onLog={logFrom}
        onIncomplete={() => openPage({ name: 'incomplete' })} onNew={type => editProfile({ type })} />{/await}{/key}
    {:else if tab === 'insights'}{#key version}{#await storeP then _}<Insights onOpenVisit={id => openPage({ name: 'view', id })} onSettings={() => push({ name: 'settings' })} onChanged={() => version++} />{/await}{/key}
    {/if}
  {/if}
  {#if barOn(page)}<BottomBar {tab} onTab={tapTab} onPlus={() => openPage({ name: 'new' }, { from: plusBox() })} />{/if}
  <GlossaryCard onSettingsGlossary={() => setTimeout(() => openPage({ name: 'settings', view: 'glossary' }, { from: null }), 150)} />
  {#if trail}
    <button class="tdim" aria-label="Close" in:scrimT out:scrimT onclick={() => (trail = false)}></button>
    <div class="tsheet" use:swipeDown={() => (trail = false)} role="dialog" aria-label="Back to" in:sheetT out:sheetT>
      <div class="grab"></div>
      <div class="tl">BACK TO</div>
      {#each trailItems as x (x.n)}
        <button class="ti" style:color={x.ink} onclick={() => { trail = false; popTo(x.n); }}>{x.label}</button>
      {/each}
    </div>
  {/if}
  {#if shared}{#await loadStore() then _}<ShareSheet {shared} onCancel={() => (shared = null)}
      onNew={(prefill, forVisit) => { shared = null; openPage({ name: 'locEdit', id: null, prefill, forVisit }); }}
      onUpdate={(id, prefill) => { shared = null; openPage({ name: 'locEdit', id, prefill }); }} />{/await}{/if}
  {#if needRefresh.v}
    <div class="update"><span>A new version of TraQ is ready.</span><button class="pill" onclick={() => updateSW?.(true)}>Update</button></div>
  {/if}
{/if}

<style>
  .tdim { position: fixed; inset: 0; z-index: 40; background: rgba(40, 36, 32, 0.28); }
  .tsheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 41; border-radius: 24px 24px 0 0; background: color-mix(in srgb, var(--b-FAF9F7) 94%, transparent);
    -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.14); padding: 10px 16px calc(24px + var(--safe-b)); }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--b-CFCAC6); margin: 0 auto 12px; }
  .tl { font-size: 10px; letter-spacing: 0.08em; color: var(--f-8C8A93); margin: 0 4px 8px; }
  .ti { display: flex; align-items: center; width: 100%; min-height: 50px; padding: 0 18px; margin-bottom: 6px; border-radius: 16px; background: var(--b-EFEBE8); font-size: 17px; text-align: left; }
  .update { position: fixed; left: 12px; right: 12px; bottom: calc(92px + var(--safe-b)); z-index: 25; background: var(--paper); border-radius: 18px; padding: 10px 10px 10px 16px;
    display: flex; justify-content: space-between; align-items: center; box-shadow: 0 6px 18px rgba(60, 40, 30, 0.12); }
</style>
