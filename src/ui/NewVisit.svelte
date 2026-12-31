<script>
  import { fullVisitCard } from '../engine/glossary.js';
  import { openGloss, holdGloss } from './glossary.svelte.js';
  // New Visit (mock-up 1, UI_UX_GUIDELINES §3b–3c): new visits, drafts and revisions of logged visits.
  // Every change is saved at once; figures are recalculated on every tap by the shared engine.
  import { onMount, onDestroy } from 'svelte';
  import { db } from '../data/db.js';
  import { data, load, empName, locName } from './store.svelte.js';
  import { blankVisit, saveVisit, logVisit, discardDrafts } from '../data/visits.js';
  import { liveFigures, shownCopy } from '../engine/live.js';
  import {
    missingEssentials, canLog, codeGrid, toggleCode, continueOffers, isPlanned, sameDayClash, employeeHistory, gaps, pendingNextTime,
    staffAt, recentIds, feeSuggestion, visShort, locationDrawer, stripCells, STRIP_LABELS, lastCodes,
  } from '../engine/visit.js';
  import { foldT, chipT, pillT } from './motion.js';
  import { matches, parseMoney, todayISO, nowTime } from '../engine/everyday.js';
  import { visitSortKey } from '../engine/compute.js';
  import { tone, ink, fmt1, kNum, esc } from './colors.js';
  import Dialog from './Dialog.svelte';
  import { steadySlider } from './slider.js';
  import QuickLocation from './QuickLocation.svelte';
  import QuickEmployee from './QuickEmployee.svelte';
  let { visitId = null, prefill = {}, onClose } = $props();

  let D = $state.raw(data());
  const S = data().settings;
  let v = $state(null);                 // the visit being entered
  let mode = $state('new');             // new | draft | logged
  let stored = $state(false), savedAt = $state(null), touched = false;
  let substantive = !!visitId;          // a new visit is kept only once something other than the rating is entered
  let dialog = $state(null), sheet = $state(null);
  let locQ = $state(''), empQ = $state(''), locOpen = $state(false), empOpen = $state(false);
  let pos = $state(null), feeText = $state(''), tipText = $state(''), headH = $state(130);
  let offers = $state([]);

  const today = todayISO(S.timezone);
  const roundTime = () => { const [h, m] = nowTime(S.timezone).split(':').map(Number); const t = h * 60 + Math.floor(m / 5) * 5; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

  onMount(async () => {
    if (visitId) {
      const rec = await db.visits.get(visitId);
      if (!rec) { onClose(); return; }
      v = rec; mode = rec.state === 'logged' ? 'logged' : 'draft'; stored = true; savedAt = rec.updatedAt;
    } else {
      v = blankVisit({ date: prefill.date || today, start: prefill.date && prefill.date !== today ? null : roundTime(), duration: S.defaultDuration });
      if (prefill.locationId) pickLocation(D.locMap.get(prefill.locationId), false);
      if (prefill.employeeId) v.employeeId = prefill.employeeId;
      offers = continueOffers(D.visits, Date.now(), S.continueHours, S.timezone).slice(0, 3);
    }
    feeText = kText(v.fee); tipText = kText(v.tip);
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => (pos = { lat: p.coords.latitude, lng: p.coords.longitude }), () => {}, { maximumAge: 60000, timeout: 10000 });
  });
  onMount(() => document.addEventListener('visibilitychange', flush));
  onDestroy(() => { document.removeEventListener('visibilitychange', flush); flush(); });

  // ---------- saving on every change
  let timer = null;
  function change(patch) { Object.assign(v, patch); touched = true; if (Object.keys(patch).some(k => k !== 'rating')) substantive = true; clearTimeout(timer); timer = setTimeout(persist, 350); }
  async function persist() {
    timer = null;
    if (!v || committing || (mode === 'new' && (!touched || !substantive))) return;
    const rec = await saveVisit(v, undefined, { shown: mode === 'logged' && F ? shownCopy(F) : null });
    if (mode === 'new') mode = 'draft';
    stored = true; savedAt = rec.updatedAt;
  }
  async function flush() { if (timer) { clearTimeout(timer); timer = null; await persist(); } }

  // ---------- figures
  const F = $derived(v ? liveFigures(v, { ...D.ctx, enriched: D.enriched }) : null);
  const TAGC = { 'BELOW FLOOR': 'var(--f-A0603A)', LEAN: 'var(--f-3F7D55)', FAIR: 'var(--f-7E9468)', GENEROUS: 'var(--f-B08A5A)', OVERPAID: 'var(--f-A0603A)' };
  // Glossary cards for the live figures (a long press where a tap copies the tip or accepts REC)
  const card = key => (v && F && (key !== 'value' || F.valueShown != null) ? fullVisitCard(key, { ...$state.snapshot(v), state: 'draft' }, key === 'value' && F.valuePreview ? { ...F, value: F.valueShown, F: null, B: null } : F, { settings: S, enriched: D.enriched, empMap: D.empMap }) : null);
  const missing = $derived(v ? missingEssentials(v) : []);
  const grid = $derived(codeGrid(D.rules, S.sharedCodes || []));
  const kinds = S.kinds.map(k => k.name);
  const loc = $derived(v?.locationId ? D.locMap.get(v.locationId) : null);
  const emp = $derived(v?.employeeId ? D.empMap.get(v.employeeId) : null);
  const history = $derived(v?.employeeId ? employeeHistory(v.employeeId, D.visits, v) : []);
  const gap = $derived(gaps(history, v?.date || today));
  // shown only where logging this visit will carry it over (a later visit, not yet logged)
  const pendingNote = $derived.by(() => {
    if (!v?.employeeId || mode === 'logged') return null;
    const p = pendingNextTime(v.employeeId, D.visits, v.id);
    return p && visitSortKey(p) < visitSortKey(v) ? p : null;
  });
  const histE = $derived(history.map(h => D.enrichedById.get(h.id)).filter(Boolean));
  // Strips: min, max, latest, 2nd, 3rd; Ome and Rating read left to right, Ohim and Value mirrored (Olivier, 12 Dec)
  const strip = key => stripCells(histE, key);
  const prevCodes = $derived(lastCodes(history));
  const status = $derived(emp ? D.status(emp.id) : null);
  const ree = $derived(emp ? D.reessayer(emp.id) : null);

  // ---------- location and employee
  const isToday = $derived(v?.date === today);
  const locResults = $derived(locQ.trim() ? D.locations.filter(l => !l.archived && [l.displayName, l.fullName, l.aliases, l.mapsName].some(t => matches(t, locQ))).slice(0, 6) : []);
  const empResults = $derived(empQ.trim() ? D.employees.filter(e => !e.archived && [empName(e), e.displayName, e.fullName].some(t => matches(t, empQ))).sort((a, b) => D.loggedCount(b.id) - D.loggedCount(a.id)).slice(0, 6) : []);
  const drawer = $derived(locationDrawer(pos, D.locations, D.visits));
  const staffList = $derived(v?.locationId ? staffAt(v.locationId, D.visits).map(x => ({ e: D.empMap.get(x.id), n: x.count })).filter(x => x.e && !x.e.retired)
    : recentIds(D.visits, 'employeeId', 8).map(id => ({ e: D.empMap.get(id), n: D.loggedCount(id) })).filter(x => x.e));
  const km = d => (d === null ? '' : d < 1000 ? `${Math.round(d / 10) * 10}m` : (d / 1000).toFixed(1));

  function pickLocation(l, mark = true) {
    if (!l) return;
    const patch = { locationId: l.id, kind: l.kind || v.kind };
    if (v.fee == null || (v.feeSource && v.feeSource !== 'manual')) {
      const s = feeSuggestion(l, v.duration, D.visits);
      if (s) { patch.fee = s.fee; patch.feeSource = s.source; feeText = kText(s.fee); }
    }
    if (mark) change(patch); else Object.assign(v, patch);
    locQ = ''; locOpen = false;
  }
  function pickEmployee(e) { change({ employeeId: e?.id ?? null, employeeUnknown: !e }); empQ = ''; empOpen = false; }
  function setDuration(d) {
    const patch = { duration: d };
    if (loc && v.feeSource && v.feeSource !== 'manual') { const s = feeSuggestion(loc, d, D.visits); if (s) { patch.fee = s.fee; patch.feeSource = s.source; feeText = kText(s.fee); } }
    change(patch);
  }

  // ---------- money (typed as 350 = 350k; shown as 350k)
  function signedK(x) { if (x == null) return '–'; const k = Math.round(x / 1000); return (k > 0 ? '+' : k < 0 ? '−' : '±') + Math.abs(k) + 'k'; }
  function kText(x) { return x != null ? Math.round(x / 1000) + 'k' : ''; }
  function feeInput() { const f = parseMoney(feeText); change({ fee: f, feeSource: f == null ? null : 'manual' }); }
  function tipInput() { change({ tip: parseMoney(tipText) }); }
  function copyTip(x) { if (x == null) return; const t = Math.round(x / 1000) * 1000; tipText = kText(t); change({ tip: t }); }
  const total = $derived(v && (v.fee != null || v.tip != null) ? (v.fee || 0) + (v.tip || 0) : null);
  // Typing a TOTAL keeps the fee and sets tip = total − fee (Olivier, 12 Dec). Changing the fee keeps the tip.
  let totFocus = $state(false), totText = $state('');
  function totalInput(t) {
    totText = t;
    const x = parseMoney(t);
    if (x == null) return;
    const tip = Math.max(0, x - (v.fee || 0));
    tipText = kText(tip); change({ tip });
  }

  // ---------- codes
  const sel = (sys, c) => (sys === 'shared' ? v.omeCodes.includes(c) || v.ohimCodes.includes(c) : (sys === 'Ome' ? v.omeCodes : v.ohimCodes).includes(c));
  function tick(sys, c) { change(toggleCode(v, sys, c, D.rules, S.scoring.exclusiveLevel)); }
  const pillColor = (sys, c, level) => {
    const on = sel(sys, c);
    if (level === S.scoring.exclusiveLevel) return on ? 'var(--b-C2A8AB)' : 'var(--b-E9DEE0)';
    if (level === S.scoring.bonusLevel) return on ? 'var(--b-C1C1C1)' : 'var(--b-E7EAEA)';
    if (sys === 'shared') return on ? 'var(--b-B9C49C)' : 'var(--b-E9ECDF)';
    return sys === 'Ome' ? (on ? 'var(--b-A5ACBA)' : 'var(--b-DDE0EB)') : on ? 'var(--b-BCA4B3)' : 'var(--b-E6DEEA)';
  };

  // ---------- rating (steady slider: a tap or a clearly sideways drag; ui/slider.js)
  const rSlider = steadySlider(x => change({ rating: Math.round(x * 100) / 10 }));

  // ---------- leaving, logging
  async function back() {
    await flush();
    if (mode === 'draft' && touched && !visitId) {
      dialog = { q: 'Keep this as a draft?', s: `Saved as ${dayLabel(v.date)}${v.start ? ' · ' + v.start : ''}. You'll find it under Incomplete › Drafts.`,
        buttons: [{ label: 'save as draft', kind: 'p', act: () => { dialog = null; done({ draft: v.id }); } }, { label: 'discard', kind: 'r', act: async () => { await discardDrafts([v.id]); dialog = null; done(); } }] };
      return;
    }
    done();
  }
  // Bottom button while an essential is missing: keep it as a draft and go Home (a bare new form just closes)
  async function saveDraft() { await flush(); if (mode === 'new') return done(); done({ draft: v.id }); }
  async function done(result = null) { await flush(); await load(); onClose(result); }

  let committing = false;
  async function tryLog(next = false) {
    if (committing) return;
    await flush();
    const miss = missingEssentials(v);
    if (miss.length) {
      dialog = { q: 'Log it incomplete?', s: `Missing: ${miss.join(' · ')}. It will appear in the log with what is known, and stay on the Incomplete page.`,
        buttons: [{ label: 'log anyway', kind: 'p', act: () => { dialog = null; checkClash(next); } }, { label: 'keep as draft', kind: 'g', act: () => (dialog = null) }] };
      return;
    }
    checkClash(next);
  }
  function checkClash(next) {
    const c = sameDayClash(v, D.visits);
    if (c.length && mode !== 'logged') {
      const o = c[0], who = o.employeeId === v.employeeId && v.employeeId ? `<span class="emp">${esc(empName(emp))}</span>` : `<span class="loc">${esc(locName(loc))}</span>`;
      const ol = D.locMap.get(o.locationId);
      dialog = { q: `Another visit on ${shortDay(v.date)} with ${who}`, s: `VIS ${visShort(o.vis)} · <span class="loc">${esc(locName(ol))}</span>${o.start ? ' · ' + o.start : ''}${o.duration ? ' · ' + o.duration + 'p' : ''}. Log this one as well?`,
        buttons: [{ label: 'log anyway', kind: 'p', act: () => { dialog = null; commit(next); } }, { label: `open VIS ${visShort(o.vis)}`, kind: 'g', act: () => { dialog = null; done({ open: o.id }); } }] };
      return;
    }
    commit(next);
  }
  async function commit(next) {
    if (committing) return;
    committing = true; clearTimeout(timer); timer = null;
    const rec = await logVisit(v, shownCopy(F));
    Object.assign(v, rec); mode = 'logged';
    D = await load();
    onClose({ logged: rec.id, vis: rec.vis });
  }
  async function continueDraft(d) {
    offers = []; clearTimeout(timer); timer = null;
    if (mode === 'draft' && !visitId) await discardDrafts([v.id]);     // the blank one just started is not kept
    onClose({ edit: d.id });
  }

  const dayLabel = d => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
  const shortDay = d => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
  const dmy = d => (d ? d.split('-').reverse().join('-') : '—');
  const hm = iso => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: S.timezone }) : '');
  const missingWords = d => missingEssentials(d).join(' and ');
</script>

{#if v && F}
<div class="nv">
  <!-- Sticky header: back, state, log; NEW / VIS; the five lights -->
  <div class="nvhead" bind:clientHeight={headH}>
    <div class="hr">
      <button class="back" aria-label="Back" onclick={back}><svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M23 11H2M11 1 1 11l10 10" fill="none" stroke="var(--f-BDB3C4)" stroke-width="1.2"/></svg></button>
      <div class="hs">
        <span class="st">{mode === 'logged' ? 'LOGGED' : mode === 'draft' ? 'DRAFT' : ''}{savedAt && mode !== 'new' ? ` · saved ${hm(savedAt)}` : ''}</span>
        {#if mode === 'logged'}<button class="logb ok" onclick={() => done({ view: v.id })}>done</button>
        {:else}<button class="logb" class:ok={canLog(v)} onclick={() => tryLog(false)}>log</button>{/if}
      </div>
    </div>
    <div class="h2"><span class="mode">{mode === 'logged' ? 'REVISION' : 'NEW'}</span><span class="vis">VIS&nbsp;&nbsp;{visShort(v.vis)}</span></div>
    <div class="lights">
      {#each ['date', 'duration', 'location', 'fee', 'tip'] as k}<span><i class:off={missing.includes(k)}></i>{k.toUpperCase()}</span>{/each}
    </div>
  </div>

  {#if offers.length}
    <div class="cont">
      {#each offers as o}
        {@const cl = D.locMap.get(o.locationId)}{@const ce = D.empMap.get(o.employeeId)}
        <div class="co">
          <div class="q">Continue the {o.date !== today ? shortDay(o.date) + ' ' : ''}{o.start || ''} visit{#if cl}{' at '}<span class="locc">{locName(cl)}</span>{/if}?</div>
          <div class="s">{isPlanned(o, Date.now(), S.timezone) ? 'Planned' : 'Draft'}{#if ce}{' with '}<span class="empc">{empName(ce)}</span>{/if}{#if missingEssentials(o).length}{` · ${missingWords(o)} missing`}{/if}</div>
          <button class="b p" onclick={() => continueDraft(o)}>continue it</button>
        </div>
      {/each}
      <div class="bs"><button class="b g" onclick={() => (offers = [])}>start a new visit</button></div>
    </div>
  {/if}

  <!-- When -->
  <div class="when">
    <label><div class="lb">Date</div><div class="bigt">{dmy(v.date)}</div><input type="date" value={v.date} onchange={e => e.target.value && change({ date: e.target.value })} /></label>
    <label><div class="lb">Start</div><div class="bigt">{v.start || '—'}</div><input type="time" value={v.start || ''} onchange={e => change({ start: e.target.value || null })} /></label>
    <div><div class="lb">Duration</div>
      <div class="durs">{#each S.durations as d}<button class="du" class:on={v.duration === d} onclick={() => setDuration(v.duration === d ? null : d)}><i></i><span>{d}p</span></button>{/each}</div>
    </div>
  </div>

  <!-- Location: once picked, the search and drawer fold away; × clears the selection (Olivier, 12 Dec) -->
  <div class="sec locs">
    <div class="tt"><span class="t">LOCATION</span><span class="tag">{loc ? (D.visits.some(o => o.state === 'logged' && o.locationId === loc.id && o.id !== v.id) ? loc.prefix : 'NEW') : ''}</span></div>
    {#if !loc}
      <div class="fold" in:foldT out:foldT>
        <div class="srch">
          <div class="sb"><input placeholder="SEARCH LOCATION…" bind:value={locQ} autocomplete="off" /><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--f-D8C6C9)"/><path d="m9.5 9.5 3.5 3.5" stroke="var(--f-D8C6C9)"/></svg></div>
          <button class="rnd" aria-label="New location" onclick={() => (sheet = { type: 'loc', name: locQ })}><svg width="14" height="14" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="var(--f-D8C6C9)" stroke-width="1.6"/></svg></button>
        </div>
        {#if locResults.length}<div class="res">{#each locResults as l, i}<button class="chip lc" in:chipT|global={{ i }} onclick={() => pickLocation(l)}>{l.displayName}<span class="k">{l.kind}</span></button>{/each}</div>{/if}
      </div>
    {/if}
    <div class="sub"><span class="lb lcol">Selected</span></div>
    <div class="selrow">
      {#if loc}<div class="pill lp" in:pillT>{locName(loc)}</div>{:else}<div class="pill empty lpe">—</div>{/if}
      <div class="dots">{#each kinds as k}<button class="kd" onclick={() => change({ kind: v.kind === k ? null : k })}><i class:on={v.kind === k}></i><span class:sel={v.kind === k}>{k}</span></button>{/each}</div>
      {#if loc}<button class="rnd clr" aria-label="Clear location" onclick={() => { change({ locationId: null }); locOpen = false; }}><svg width="12" height="12" aria-hidden="true"><path d="m1 1 10 10M11 1 1 11" stroke="var(--f-D8C6C9)" stroke-width="1.6"/></svg></button>
      {:else}<button class="rnd dd lcd" aria-label="Places nearby" onclick={() => (locOpen = !locOpen)}><svg width="14" height="8" aria-hidden="true"><path d={locOpen ? 'm1 7 6-6 6 6' : 'm1 1 6 6 6-6'} fill="none" stroke="var(--f-FFFFFF)" stroke-width="1.6"/></svg></button>{/if}
    </div>
    {#if locOpen && !loc}
      <div class="fold" in:foldT out:foldT>
        <div class="near2">{#each drawer.closest as x, i}<button class="chip lc wide" in:chipT|global={{ i }} onclick={() => pickLocation(x.l)}><span>{x.l.displayName}</span><span class="k">{km(x.d)}</span></button>{/each}</div>
        <div class="minis">{#each drawer.next as x, i}<button class="mini lm" in:chipT|global={{ i: i + 2 }} onclick={() => pickLocation(x.l)}>{x.l.displayName} <span class="k">{km(x.d)}</span></button>{/each}</div>
        {#if drawer.top.length}<div class="top3">{#each drawer.top as x, i}<button class="mini lm" in:chipT|global={{ i: i + 8 }} onclick={() => pickLocation(x.l)}>{x.l.displayName} <span class="k">{x.count}</span></button>{/each}</div>{/if}
      </div>
    {/if}
  </div>

  <!-- Employee -->
  <div class="sec emps">
    <div class="tt"><span class="t">EMPLOYEE</span><span class="tag">{status ? status.toUpperCase() : ''}{ree?.active ? ` · RÉESSAYER ${ree.remaining}` : ''}</span></div>
    {#if !emp && !v.employeeUnknown}
      <div class="fold" in:foldT out:foldT>
        <div class="srch">
          <div class="sb"><input placeholder="SEARCH EMPLOYEE…" bind:value={empQ} autocomplete="off" /><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--f-CDD3BA)"/><path d="m9.5 9.5 3.5 3.5" stroke="var(--f-CDD3BA)"/></svg></div>
          <button class="rnd" aria-label="New employee" onclick={() => (sheet = { type: 'emp', name: empQ })}><svg width="14" height="14" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="var(--f-CDD3BA)" stroke-width="1.6"/></svg></button>
        </div>
        {#if empQ.trim()}<div class="res">{#each empResults as e, i}<button class="chip ec" in:chipT|global={{ i }} onclick={() => pickEmployee(e)}>{empName(e)}<span class="k">{D.loggedCount(e.id)}</span></button>{/each}<button class="chip ec unk" onclick={() => pickEmployee(null)}>Unknown</button></div>{/if}
      </div>
    {/if}
    <div class="sub"><span class="lb ecol">Selected</span></div>
    <div class="selrow">
      {#if emp}<div class="pill ep" in:pillT>{empName(emp)}</div>
      {:else if v.employeeUnknown}<div class="pill ep unkp">Unknown</div>
      {:else}<div class="pill empty epe">—</div>{/if}
      <div class="gaps">
        <div><div class="gn">{gap.sinceLast ?? '–'}<small>{gap.sinceLast != null ? 'd' : ''}</small></div><div class="gl">SINCE LAST</div></div>
        <div><div class="gn">{gap.avgGap ?? '–'}<small>{gap.avgGap != null ? 'd' : ''}</small></div><div class="gl">AVG GAP</div></div>
      </div>
      {#if emp || v.employeeUnknown}<button class="rnd clr" aria-label="Clear employee" onclick={() => { change({ employeeId: null, employeeUnknown: false }); empOpen = false; }}><svg width="12" height="12" aria-hidden="true"><path d="m1 1 10 10M11 1 1 11" stroke="var(--f-CDD3BA)" stroke-width="1.6"/></svg></button>
      {:else}<button class="rnd dd ecd" aria-label={v.locationId ? 'Staff at this place' : 'Recent'} onclick={() => (empOpen = !empOpen)}><svg width="14" height="8" aria-hidden="true"><path d={empOpen ? 'm1 7 6-6 6 6' : 'm1 1 6 6 6-6'} fill="none" stroke="var(--f-FFFFFF)" stroke-width="1.6"/></svg></button>{/if}
    </div>
    {#if empOpen && !emp && !v.employeeUnknown}<div class="fold" in:foldT out:foldT><div class="res">{#each staffList as x, i}<button class="chip ec" in:chipT|global={{ i }} onclick={() => pickEmployee(x.e)}>{empName(x.e)} <span class="k">{x.n}</span></button>{/each}</div></div>{/if}
    {#if pendingNote}<div class="fnt"><span>FOR NEXT TIME · {shortDay(pendingNote.date)}</span><br />{pendingNote.forNextTime}</div>{/if}
  </div>

  <!-- Fees (sticky under the header) -->
  <div class="fees" style="top:{headH}px">
    <div class="ft">
      <span class="t">FEES</span>
      <span class="lv"><span class="lvl"><span>LIVE VALUE</span>{#if F.valuePreview}<span class="st">at LIVE tip</span>{/if}</span>
        <button class="big lvn" class:tap={F.valueShown != null && !F.valuePreview} class:faded={F.valuePreview} onclick={() => F.valueShown != null && !F.valuePreview && openGloss(card('value'))}>{fmt1(F.valueShown)}</button></span>
    </div>
    <div class="recs">
      <button class="rc prev" onclick={() => copyTip(F.prev)}>PREV <b>{F.prev == null ? (history.length ? '–' : 'NEW') : kNum(F.prev)}</b>{#if F.prev != null}<small>k</small>{/if}</button>
      <button class="rc" use:holdGloss={() => F.past != null && card('past')} onclick={() => copyTip(F.past)}>PAST <b>{kNum(F.past)}</b>{#if F.past != null}<small>k</small> <em>{#if F.formula === 'tags'}{#if Math.abs(F.pastMove) >= 1000}{F.pastMove > 0 ? '▲' : '▼'}{kNum(Math.abs(F.pastMove))}{/if}{:else}{F.pastDeltaS >= 0 ? '▲' : '▼'}{Math.abs(F.pastDeltaS).toFixed(1)}{/if}</em>{/if}</button>
      <button class="rc" use:holdGloss={() => F.tier != null && card('tier')} onclick={() => copyTip(F.tier)}>TIER <b>{kNum(F.tier)}</b>{#if F.tier != null}<small>k</small>{/if}</button>
      <button class="rc live" class:faded={F.liveFaded} use:holdGloss={() => !F.liveFaded && F.live != null && card('live')} onclick={() => copyTip(F.liveTip)}>LIVE <b>{kNum(F.liveTip)}</b>{#if F.liveTip != null}<small>k</small>{/if}</button>
    </div>
    <div class="cols labels"><span class="lb">Fee {#if v.feeSource}<em class="src">{v.feeSource}</em>{/if}</span><span></span><span class="lb">Tip</span><span></span><span class="lb">Total</span></div>
    <div class="cols money">
      <input class="mb" inputmode="numeric" placeholder="–" bind:value={feeText} oninput={feeInput} onfocus={() => (feeText = feeText.replace(/k$/, ''))} onblur={() => (feeText = kText(v.fee))} />
      <span>+</span>
      <input class="mb" inputmode="numeric" placeholder="–" bind:value={tipText} oninput={tipInput} onfocus={() => (tipText = tipText.replace(/k$/, ''))} onblur={() => (tipText = kText(v.tip))} />
      <span>=</span>
      <input class="tot" inputmode="numeric" placeholder="–" aria-label="Total" value={totFocus ? totText : total == null ? '' : kNum(total) + 'k'}
        onfocus={() => { totFocus = true; totText = total == null ? '' : String(Math.round(total / 1000)); }} oninput={e => totalInput(e.target.value)} onblur={() => (totFocus = false)} />
    </div>
    <div class="cols under">
      <span></span><span></span>
      <span>vs fair <b>{signedK(F.vsFair)}</b></span><span></span>
      <button class="tagt" class:tap={!!F.tag} style:color={TAGC[F.tag]} onclick={() => F.tag && openGloss(card('tag'))}>{F.tag || ''}</button>
    </div>
  </div>

  <!-- Ome / Ohim -->
  <div class="oo-h"><span class="ome-t">OME</span><button class="copyc" disabled={!prevCodes} onclick={() => prevCodes && change({ omeCodes: [...prevCodes.omeCodes], ohimCodes: [...prevCodes.ohimCodes] })}>copy last codes</button><span class="ohim-t">OHIM</span></div>
  <div class="oo">
    {#each grid as row}
      {@const cells = [...row.ome.map(c => ['Ome', c]), ...row.shared.map(c => ['shared', c]), ...row.ohim.map(c => ['Ohim', c])]}
      <div class="gr" style="grid-template-columns:repeat({cells.length},1fr)">
        {#each cells as [sys, c]}<button class="cp" class:on={sel(sys, c)} style="background:{pillColor(sys, c, row.level)}" onclick={() => tick(sys, c)}>{c}</button>{/each}
      </div>
      {#if row.level === S.scoring.exclusiveLevel}<div class="rdiv"></div>{/if}
    {/each}
    <div class="plusrow">
      <button class="cp pl" style="background:{v.omePlus ? 'var(--b-A5ACBA)' : 'var(--b-DDE0EB)'}" onclick={() => change({ omePlus: !v.omePlus })}>+0.5</button>
      <input class="hl" placeholder="PERFORMANCE HIGHLIGHTS…" value={v.highlights} oninput={e => change({ highlights: e.target.value })} />
      <button class="cp pl" style="background:{v.ohimPlus ? 'var(--b-BCA4B3)' : 'var(--b-E6DEEA)'}" onclick={() => change({ ohimPlus: !v.ohimPlus })}>+0.5</button>
    </div>
    <div class="scores">
      <span><span class="big" style="color:var(--f-7E8AA5)">{fmt1(F.ome)}</span>{#if F.omeBonus} <span class="bon">+{F.omeBonus.toFixed(1)}</span>{/if}</span>
      <span class="cach"><button class="cc" class:on={v.ca} onclick={() => change({ ca: !v.ca })}>CA</button><button class="cc" class:on={v.ch} onclick={() => change({ ch: !v.ch })}>CH</button></span>
      <span>{#if F.ohimBonus}<span class="bon">+{F.ohimBonus.toFixed(1)}</span> {/if}<span class="big" style="color:var(--f-A37C9A)">{fmt1(F.ohim)}</span></span>
    </div>
  </div>

  <!-- Recent scores with this employee: min, max, latest, 2nd, 3rd (Ohim and Value mirrored) -->
  <div class="strips">
    {#each [['ome', 'ohim'], ['rating', 'value']] as [a, b], i}
      {#if i === 0}<div class="srow lbls"><div class="cs">{#each STRIP_LABELS as t}<span>{t}</span>{/each}</div><div class="cs">{#each [...STRIP_LABELS].reverse() as t}<span>{t}</span>{/each}</div></div>{/if}
      {@const ca = strip(a)}{@const cb = [...strip(b)].reverse()}
      <div class="srow">
        <div class="cs">{#each ca as x}<div class="c" style="background:{tone(a, x)};color:{ink(a, x)}">{x != null ? fmt1(x) : ''}</div>{/each}</div>
        <div class="cs">{#each cb as x}<div class="c" style="background:{tone(b, x)};color:{ink(b, x)}">{x != null ? fmt1(x) : ''}</div>{/each}</div>
      </div>
      {#if i === 0}<div class="slab">RECENT SCORES</div>{/if}
      {#if i === 1}<div class="srow lbls"><div class="cs">{#each STRIP_LABELS as t}<span>{t}</span>{/each}</div><div class="cs">{#each [...STRIP_LABELS].reverse() as t}<span>{t}</span>{/each}</div></div>{/if}
    {/each}
  </div>

  <!-- Rating -->
  <div class="rating">
    <div class="rt"><span class="t">RATING</span>
      <button class="rec" use:holdGloss={() => F.rec != null && card('rec')} onclick={() => F.rec != null && change({ rating: Math.round(F.rec * 10) / 10 })}>REC <b>{fmt1(F.rec)}</b> {#if F.rec != null}<span class="st">{F.historyCount >= S.rating.minHistory ? 'live + history' : 'live'}</span>{/if}</button>
      <button class="big rv" class:set={v.rating != null} onclick={() => change({ rating: null })}>{fmt1(v.rating)}</button>
    </div>
    <div class="track" role="slider" tabindex="0" aria-label="Rating" aria-valuemin="0" aria-valuemax="10" aria-valuenow={v.rating ?? 0}
      {...rSlider}>
      <div class="bar"></div>{#if v.rating != null}<div class="thumb" style="left:{v.rating * 10}%"></div>{/if}
    </div>
    {#if v.rating == null}<div class="st center">not rated</div>{/if}
  </div>

  <!-- Other -->
  <div class="other">
    <div class="orow"><span class="t">OTHER</span>
      <button class="op ree" class:on={v.reessayer} onclick={() => change({ reessayer: !v.reessayer })}>Réessayer</button>
    </div>
    <textarea class="note" rows="1" placeholder="VISIT NOTES…" value={v.notes} oninput={e => change({ notes: e.target.value })}></textarea>
    {#if emp}<textarea class="note fn" rows="1" placeholder={`FOR NEXT TIME WITH ${empName(emp).toUpperCase()}…`} value={v.forNextTime} oninput={e => change({ forNextTime: e.target.value })}></textarea>{/if}
  </div>
  <div class="dotline"></div>
  <div class="bottom">
    {#if mode === 'logged'}<button class="next" onclick={() => done({ view: v.id })}>done</button>
    {:else if canLog(v)}<button class="next" onclick={() => tryLog()}>log</button>
    {:else}<button class="next draft" onclick={saveDraft}>save draft</button>{/if}
  </div>
</div>
{/if}

{#if sheet?.type === 'loc'}
  <QuickLocation name={sheet.name} onCancel={() => (sheet = null)}
    onUse={l => { sheet = null; pickLocation(l); }}
    onDone={async l => { sheet = null; D = await load(); pickLocation(D.locMap.get(l.id)); }} />
{:else if sheet?.type === 'emp'}
  <QuickEmployee name={sheet.name} onCancel={() => (sheet = null)}
    onDone={async e => { sheet = null; D = await load(); pickEmployee(D.empMap.get(e.id)); }} />
{/if}
{#if dialog}<Dialog {...dialog} onClose={() => (dialog = null)} />{/if}

<style>
  .nv { min-height: 100vh; background: var(--b-F3F3F6); color: var(--f-161813); padding-bottom: calc(24px + var(--safe-b)); }
  .lb { font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--f-666766); }
  .st { color: var(--f-B4B1B9); font-size: 10px; letter-spacing: 0.04em; }
  .t { font-size: 20px; letter-spacing: 0.02em; }
  .big { font-size: 40px; font-weight: 300; line-height: 1; }

  .nvhead { position: sticky; top: 0; z-index: 6; background: var(--b-F3F3F6); padding: 36px 16px 8px; }
  .hr { display: flex; align-items: center; justify-content: space-between; }
  .back { min-width: 44px; height: 44px; display: flex; align-items: center; flex: none; }
  .hs { display: flex; align-items: center; gap: 10px; }
  .logb { width: 52px; height: 52px; border-radius: 50%; background: var(--b-DDD7DF); color: var(--f-FFFFFF); font-size: 16px; font-weight: 300; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.08); }
  .logb.ok { background: var(--b-C9B8D0); }
  .h2 { margin-top: 6px; padding-bottom: 5px; border-bottom: 1px solid var(--l-DCDAE0); display: flex; justify-content: space-between; align-items: baseline; }
  .mode { font-size: 13px; color: var(--f-B39CC4); letter-spacing: 0.03em; } .vis { font-size: 11px; color: var(--f-666766); }
  .lights { margin-top: 7px; display: flex; justify-content: space-between; font-size: 9px; letter-spacing: 0.05em; color: var(--f-666766); }
  .lights span { display: flex; align-items: center; gap: 4px; }
  .lights i { width: 7px; height: 7px; border-radius: 50%; background: var(--b-B9C49C); }
  .lights i.off { background: none; border: 1px solid var(--l-B9A57A); }

  .cont { margin: 6px 16px 4px; background: color-mix(in srgb, var(--b-FFFFFF) 95%, transparent); border-radius: 20px; padding: 14px 16px; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.08); }
  .cont .q { font-size: 16px; color: var(--f-3E3C3A); } .cont .s { font-size: 12px; color: var(--f-666766); margin-top: 4px; }
  .locc { color: var(--f-9C7479); } .empc { color: var(--f-6E7D4C); }
  .bs { display: flex; gap: 8px; margin-top: 10px; }
  .co + .co { border-top: 1px solid var(--l-EDE9E6); margin-top: 10px; padding-top: 10px; } .co .b { margin-top: 8px; }
  .next.draft { background: var(--b-FFFFFF); color: var(--f-8A6E9A); border: 1px solid var(--l-C9B8D0); box-shadow: none; }
  .b { height: 38px; border-radius: 999px; font-size: 14px; font-weight: 300; padding: 0 16px; }
  .b.p { background: var(--b-5F5C59); color: var(--f-FFFFFF); } .b.g { background: var(--b-FFFFFF); border: 1px solid var(--l-D5D1CE); color: var(--f-666766); }

  .when { padding: 16px; display: grid; grid-template-columns: 118px 72px 1fr; gap: 8px; }
  .when label { position: relative; display: block; }
  .when input[type=date], .when input[type=time] { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; }
  .bigt { font-size: 21px; font-weight: 300; color: var(--f-666766); margin-top: 10px; }
  .durs { display: flex; justify-content: space-between; margin-top: 6px; }
  .du { display: flex; flex-direction: column; align-items: center; min-width: 32px; padding-top: 4px; }
  .du i, .kd i { width: 16px; height: 16px; border-radius: 50%; border: 1px solid var(--l-D9D6DC); }
  .du.on i { background: var(--b-DDD7DF); border-color: var(--l-DDD7DF); box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15); }
  .du span, .kd span { font-size: 9px; color: var(--f-8C8A93); margin-top: 3px; }
  .du.on span { color: var(--f-9B7FB0); }

  .sec { padding: 14px 16px 16px; }
  .locs { background: var(--b-F6F0F0); border-top: 1px dashed var(--l-E3D7D9); }
  .emps { background: var(--b-F6F7EF); border-top: 1px dashed var(--l-DDE1CF); }
  .tt { display: flex; justify-content: space-between; align-items: baseline; }
  .locs .t, .locs .tag { color: var(--f-B08F93); } .emps .t, .emps .tag { color: var(--f-8E9C6A); }
  .tag { font-size: 12px; text-transform: uppercase; }
  .srch { display: flex; gap: 8px; margin-top: 8px; }
  .sb { flex: 1; height: 36px; border-radius: 999px; background: var(--b-FFFFFF); display: flex; align-items: center; padding: 0 14px; gap: 6px; }
  .locs .sb { border: 1px solid var(--l-EADFE1); } .emps .sb { border: 1px solid var(--l-E3E7D6); }
  .sb input { flex: 1; border: 0; outline: none; background: none; font-size: 14px; min-width: 0; }
  .locs .sb input::placeholder { color: var(--f-B8A3A6); font-size: 12px; letter-spacing: 0.04em; }
  .emps .sb input::placeholder { color: var(--f-A9B190); font-size: 12px; letter-spacing: 0.04em; }
  .rnd { width: 36px; height: 36px; border-radius: 50%; background: var(--b-FFFFFF); display: flex; align-items: center; justify-content: center; flex: none; }
  .locs .rnd { border: 1px solid var(--l-EADFE1); } .emps .rnd { border: 1px solid var(--l-E3E7D6); }
  .rnd.lcd { background: var(--b-EDE4E5); } .rnd.ecd { background: var(--b-E9ECDF); }
  .sub { display: flex; justify-content: space-between; margin-top: 10px; }
  .lcol { color: var(--f-9C7F83); } .ecol { color: var(--f-7D8A5A); }
  .selrow { display: flex; align-items: center; gap: 8px; margin-top: 6px; }
  .pill { width: 170px; height: 36px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; color: var(--f-FFFFFF); font-size: 20px; font-weight: 300; flex: none; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; padding: 0 10px; }
  .lp { background: var(--b-C2A8AB); } .ep { background: var(--b-B9C49C); } .unkp { background: var(--b-C9CEBB); }
  .pill.empty { background: transparent; color: var(--f-C9C2C3); border: 1px dashed; } .lpe { border-color: var(--l-E3D7D9); } .epe { border-color: var(--l-DDE1CF); color: var(--f-C5CAB5); }
  .dots { flex: 1; display: flex; justify-content: space-around; }
  .kd { display: flex; flex-direction: column; align-items: center; min-width: 30px; }
  .kd i { border-color: var(--l-E3D7D9); } .kd i.on { background: var(--b-C2A8AB); border-color: var(--l-C2A8AB); box-shadow: 0 2px 4px rgba(0, 0, 0, 0.18); }
  .kd span.sel { color: var(--f-9C7F83); }
  .res, .minis { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .chip { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border-radius: 999px; height: 36px; padding: 0 14px; font-size: 15px; font-weight: 300; color: var(--f-666766); }
  .chip .k, .mini .k { font-size: 11px; }
  .lc { background: var(--b-E9DEE0); } .ec { background: var(--b-E9ECDF); } .unk { color: var(--f-9A9F8B); }
  .near2 { display: flex; gap: 8px; margin-top: 10px; } .chip.wide { flex: 1; justify-content: space-between; }
  .mini { display: inline-flex; align-items: center; gap: 5px; border-radius: 999px; height: 30px; padding: 0 12px; font-size: 14px; font-weight: 300; color: var(--f-666766); }
  .lm { background: var(--b-F0E7E8); }
  .gaps { flex: 1; display: flex; justify-content: space-around; color: var(--f-8E9C6A); text-align: center; }
  .gn { font-size: 20px; font-weight: 300; } .gn small { font-size: 10px; } .gl { font-size: 8px; letter-spacing: 0.04em; }
  .fnt { margin-top: 10px; background: var(--b-FFFFFF); border-radius: 12px; padding: 8px 12px; font-size: 12px; color: var(--f-666766); border: 1px solid var(--l-E3E7D6); }
  .fnt span { font-size: 9px; letter-spacing: 0.06em; color: var(--f-7D8A5A); }

  .fees { position: sticky; z-index: 5; background: var(--b-F8F8EA); padding: 10px 16px; border-top: 1px dashed var(--l-E5E1C6); box-shadow: 0 6px 10px -8px rgba(0, 0, 0, 0.18); }
  .ft { display: flex; align-items: center; justify-content: space-between; } .fees .t { color: var(--f-B9A86A); }
  .lv { display: flex; align-items: center; gap: 8px; }
  .lvl { text-align: right; line-height: 1.2; } .lvl span { display: block; font-size: 8px; letter-spacing: 0.05em; color: var(--f-666766); } .lvl .st { font-size: 9px; color: var(--f-B4B1B9); }
  .lvn { color: var(--f-B9A86A); min-width: 62px; text-align: right; padding: 0; } .lvn.tap { padding: 4px 10px; margin: -4px 0; border-radius: 14px; } .lvn.faded { color: var(--f-CEC5AF); opacity: 0.55; }
  .recs { display: flex; align-items: baseline; justify-content: space-between; margin-top: 4px; font-size: 10px; color: var(--f-666766); }
  .rc { display: inline-flex; align-items: baseline; gap: 3px; padding: 4px 0; min-height: 32px; }
  .rc b { font-size: 17px; font-weight: 300; color: var(--f-A9A496); } .rc small { font-size: 9px; } .rc em { font-style: normal; font-size: 9px; color: var(--f-7E8AA5); }
  .rc.prev { padding-right: 10px; border-right: 1px solid var(--l-E5E1C6); }
  .rc.live { color: var(--f-9C8A45); } .rc.live b { font-weight: 400; color: var(--f-B9A86A); } .rc.live.faded b { color: var(--f-D7CC9F); font-weight: 300; }
  .cols { display: grid; grid-template-columns: 1fr 14px 1fr 14px 76px; align-items: center; text-align: center; }
  .labels { margin-top: 8px; }
  .src { font-style: normal; text-transform: none; letter-spacing: 0; background: var(--b-EEEAD2); border-radius: 6px; padding: 1px 5px; color: var(--f-7F7650); }
  .money { margin-top: 4px; color: var(--f-666766); }
  .mb { height: 36px; width: 100%; border-radius: 999px; border: 1.5px solid var(--l-DCCFA0); background: var(--b-FAF8EB); text-align: center; font-size: 17px; font-weight: 300; outline: none; color: var(--f-666766); }
  .mb::placeholder { color: var(--f-C2BFAE); } .mb:focus { border-color: var(--l-B9A86A); }
  .tot { height: 48px; width: 100%; min-width: 0; border-radius: 999px; background: var(--b-D7CC9F); border: 0; outline: none; text-align: center; font-size: 28px; font-weight: 300; color: var(--f-FFFFFF); }
  .tot::placeholder { color: var(--f-FFFFFF); } .tot:focus { box-shadow: 0 0 0 2px var(--b-C5B983) inset; }
  .tot small { font-size: 11px; }
  .under { margin-top: 4px; font-size: 10px; color: var(--f-666766); min-height: 14px; } .under b { font-size: 14px; font-weight: 300; }
  .tagt { padding: 0; min-height: 26px; white-space: nowrap; font-weight: 700; color: var(--f-C5B983); letter-spacing: 0.04em; font-size: 10px; }

  .oo-h { display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; background: linear-gradient(90deg, var(--b-EDF3F5) 50%, var(--b-F5EFF6) 50%); padding: 12px 16px 0; }
  .oo-h span { font-size: 20px; }
  .ome-t { color: var(--f-7E8AA5); } .ohim-t { text-align: right; color: var(--f-A37C9A); }
  .copyc { height: 28px; border-radius: 999px; padding: 0 12px; background: var(--b-FFFFFF); border: 1px solid var(--l-DCD6E2); color: var(--f-8A6E9A); font-size: 11px; letter-spacing: 0.04em; }
  .copyc:disabled { color: var(--f-C4C2C8); border-color: var(--l-E6E4E8); background: color-mix(in srgb, var(--b-FFFFFF) 50%, transparent); }
  .rdiv { height: 0; border-top: 1px solid color-mix(in srgb, var(--b-8C8296) 22%, transparent); margin: 0 30%; }
  .cach { display: flex; gap: 6px; align-self: center; }
  .cc { height: 30px; min-width: 46px; border-radius: 999px; background: var(--b-E7EAEA); color: var(--f-FFFFFF); font-size: 14px; font-weight: 300; padding: 0 10px; }
  .cc.on { background: var(--b-A9A9A9); }
  .oo { background: linear-gradient(90deg, var(--b-EDF3F5) 50%, var(--b-F5EFF6) 50%); padding: 8px 16px 12px; display: flex; flex-direction: column; gap: 8px; }
  .gr { display: grid; gap: 6px; }
  .cp { height: 34px; border-radius: 999px; color: var(--f-FFFFFF); font-size: 15px; font-weight: 300; padding: 0 4px; }
  .plusrow { display: flex; gap: 6px; align-items: center; } .pl { width: 56px; flex: none; }
  .hl { flex: 1; height: 34px; border-radius: 999px; background: var(--b-FFFFFF); border: 1px solid var(--l-E1DCE5); padding: 0 12px; font-size: 13px; outline: none; min-width: 0; }
  .hl::placeholder { font-size: 11px; color: var(--f-A29AAB); letter-spacing: 0.04em; }
  .scores { display: flex; justify-content: space-between; align-items: baseline; padding-top: 2px; }
  .bon { font-size: 13px; color: var(--f-666766); }

  .strips { padding: 12px 16px; border-top: 1px dashed var(--l-DCDAE0); }
  .srow { display: flex; justify-content: space-between; } .cs { display: flex; gap: 4px; }
  .c { width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 300; color: var(--f-FFFFFF); }
  .srow.lbls .cs span { width: 30px; text-align: center; font-size: 7px; letter-spacing: 0.03em; color: var(--f-A9A7AD); text-transform: uppercase; }
  .srow.lbls { margin: 2px 0; }
  .rnd.clr { background: var(--b-FFFFFF); }
  .top3 { display: flex; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px dotted var(--l-E3D6D8); }
  .fold { overflow: hidden; }
  .slab { text-align: center; font-size: 9px; letter-spacing: 0.06em; color: var(--f-666766); margin: 6px 0; }

  .rating { background: var(--b-F8F8EA); padding: 14px 16px 16px; border-top: 1px dashed var(--l-E5E1C6); }
  .rt { display: flex; align-items: center; justify-content: space-between; } .rating .t { color: var(--f-B9A86A); }
  .rec { font-size: 10px; color: var(--f-666766); white-space: nowrap; } .rec b { font-size: 22px; font-weight: 300; color: var(--f-A9A496); } .rec .st { font-size: 9px; }
  .rv { color: var(--f-C7C3B4); border-left: 1px dashed var(--l-E0DCC6); width: 72px; text-align: right; } .rv.set { color: var(--f-8FB79A); }
  .track { position: relative; margin-top: 10px; height: 30px; touch-action: pan-y; }
  .bar { position: absolute; left: 0; right: 0; top: 8px; height: 14px; border-radius: 999px; background: linear-gradient(90deg, var(--b-E3B9C1), var(--b-E9E4DA) 35%, var(--b-D2E5D0) 65%, var(--b-AEDAB9)); opacity: 0.55; }
  .thumb { position: absolute; top: 3px; width: 24px; height: 24px; margin-left: -12px; border-radius: 50%; background: var(--b-FFFFFF); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25); }
  .center { text-align: center; margin-top: 2px; }

  .other { padding: 14px 16px 0; border-top: 1px dashed var(--l-DCDAE0); }
  .orow { display: flex; align-items: center; gap: 8px; } .other .t { color: var(--f-BDB3C4); flex: 1; }
  .op { height: 36px; border-radius: 999px; background: var(--b-EAE8E9); color: var(--f-FFFFFF); font-size: 15px; font-weight: 300; width: 52px; }
  .op.ree { width: 112px; background: var(--b-E9ECDF); } .op.on { background: var(--b-C1C1C1); } .op.ree.on { background: var(--b-B9C49C); }
  .note { display: block; width: 100%; margin-top: 10px; min-height: 44px; border-radius: 22px; background: var(--b-FFFFFF); border: 1px solid var(--l-E1DCE5); padding: 12px 16px; font-size: 14px; outline: none; resize: none; field-sizing: content; }
  .note::placeholder { font-size: 12px; color: var(--f-A29AAB); letter-spacing: 0.04em; }
  .note.fn { border-color: var(--l-E3E7D6); margin-top: 8px; } .note.fn::placeholder { color: var(--f-8E9C6A); }
  .dotline { border-top: 2px dotted var(--l-DCDAE0); margin: 18px 16px 0; }
  .bottom { padding: 16px 16px 40px; display: flex; }
  .next { flex: 1; height: 44px; border-radius: 999px; background: var(--b-C9B8D0); color: var(--f-FFFFFF); font-size: 20px; font-weight: 300; box-shadow: 0 6px 14px rgba(0, 0, 0, 0.08); }
</style>
