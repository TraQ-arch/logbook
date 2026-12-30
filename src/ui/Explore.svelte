<script>
  import { swipeDown } from './swipe.js';
  import { recall, keepIn } from './session.js';
  // Search, scope, sort and filters last for the session (10 minutes off screen resets them; ui/session.js)
  const keep = $state(recall('explore', { q: '', scope: 'all', who: 'everyone', sort: 'recent', kinds: [], tags: [], above: [], labels: [], moreLabels: false, scores: 'mean' }));
  if (!keep.scores) keep.scores = 'mean';
  // SCORES (artboard 29): the rating and value pills, and the rating and value sorts, read the mean of the visits
  // (the average, as on profiles), the latest visit or the best visit.
  const lastOf = (vs, k) => { for (let j = vs.length - 1; j >= 0; j--) if (has(vs[j][k])) return vs[j][k]; return null; };
  const sc = (i, k) => (keep.scores === 'latest' ? lastOf(i.st.visits, k) : keep.scores === 'highest' ? (k === 'rating' ? i.st.ratingMax : i.st.valueMax) : k === 'rating' ? i.st.ratingMean : i.st.valueMean);
  $effect(() => keepIn('explore', $state.snapshot(keep)));
  // Explore (mock-ups 16–20): one directory of people and places, newest first; search with scopes, sort and filter,
  // incomplete strip, + New. Tapping a capsule opens the Quick Action Sheet.
  import { data, empName, locName, averages } from './store.svelte.js';
  import { profileStats, generosity, consistency, retention, diversity } from '../engine/labels.js';
  import { incompleteEmployee, incompleteLocation } from '../engine/completeness.js';
  import { todayISO, matchesWords as matches } from '../engine/everyday.js';
  import { distance } from '../engine/visit.js';
  import { ptone } from './profile.js';
  import { fmt1 } from './colors.js';
  import { sheetT, scrimT } from './motion.js';
  let { onOpenProfile, onLog, onIncomplete, onNew } = $props();

  const D = data(), S = D.settings, L = S.labels, today = todayISO(S.timezone);
  const A = averages(D);
  const has = x => x !== null && x !== undefined && x !== '';

  // One item per person and place, with what the list, the sort and the filters read
  const byKey = key => { const m = new Map(); for (const v of D.enriched) if (v[key]) { if (!m.has(v[key])) m.set(v[key], []); m.get(v[key]).push(v); } return m; };
  const E = byKey('employeeId'), Lo = byKey('locationId');
  const mainLoc = vs => { const c = new Map(); for (const v of vs) if (v.locationId) c.set(v.locationId, (c.get(v.locationId) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
  const m = xs => { const a = xs.filter(has); return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; };
  const items = [
    ...D.employees.map(e => {
      const vs = E.get(e.id) || [], st = profileStats(vs, today), loc = D.locMap.get(mainLoc(vs));
      const labels = [generosity(st, L)?.label, vs.length ? consistency(st, L).label : null, retention(st, L, { retired: !!e.retired })].filter(Boolean);
      return { type: 'employee', id: e.id, rec: e, st, loc, name: empName(e), retired: !!e.retired, kind: st.mainKind, labels,
        ome: m(st.visits.map(v => v.ome)), ohim: m(st.visits.map(v => v.ohim)), status: D.status(e.id), ree: D.reessayer(e.id),
        incomplete: incompleteEmployee(e, D.contacts).length > 0, pos: loc };
    }),
    ...D.locations.map(l => {
      const vs = Lo.get(l.id) || [], st = profileStats(vs, today);
      const labels = [generosity(st, L)?.label, vs.length ? consistency(st, L).label : null, retention(st, L, { retired: !!l.archived, location: true }), vs.length ? diversity(vs, L).label : null].filter(Boolean);
      return { type: 'location', id: l.id, rec: l, st, name: locName(l), retired: !!l.archived, kind: l.kind || st.mainKind, labels,
        ome: m(st.visits.map(v => v.ome)), ohim: m(st.visits.map(v => v.ohim)), incomplete: incompleteLocation(l, D.contacts).length > 0, pos: l };
    }),
  ];
  const incE = items.filter(i => i.type === 'employee' && i.incomplete && !i.retired).length, incL = items.filter(i => i.type === 'location' && i.incomplete && !i.retired).length;
  const people = D.employees.filter(e => !e.retired).length, places = D.locations.filter(l => !l.archived).length;
  const allLabels = [...new Set(items.flatMap(i => i.labels))].filter(x => !['Retired', 'Shelved', 'Uncharted'].includes(x));
  const kinds = S.kinds.map(k => k.name);

  // Search scopes
  const textOf = (i, scope) => {
    const r = i.rec, vs = i.st.visits.map(v => D.rawById.get(v.id) || {});
    const names = i.type === 'employee' ? [r.displayName, r.fullName, i.name] : [r.displayName, r.fullName, r.aliases, r.mapsName];
    const places = i.type === 'employee' ? [i.loc?.displayName, i.loc?.fullName] : [r.displayName, r.addressText, r.street, r.ward, r.district, r.city];
    const notes = [r.notes, r.additionalNotes, r.beauNotes, r.techNotes, r.sizeNotes, ...(r.features || []), ...vs.flatMap(v => [v.notes, v.highlights])];
    return (scope === 'names' ? names : scope === 'locations' ? places : scope === 'notes' ? notes : [...names, ...places, ...notes]).filter(has).join(' ');
  };

  // GPS for the distance sort, asked only when that sort is chosen
  let here = $state(null);
  $effect(() => { if (keep.sort === 'distance' && !here) navigator.geolocation?.getCurrentPosition(p => (here = { lat: p.coords.latitude, lng: p.coords.longitude }), () => {}, { maximumAge: 60000, timeout: 10000 }); });

  const filterOf = (k, sel) => i => {
    if (keep.who === 'employees' && i.type !== 'employee') return false;
    if (keep.who === 'locations' && i.type !== 'location') return false;
    if (i.retired && !k.tags.includes('retired')) return false;
    if (k.kinds.length && !k.kinds.includes(i.kind)) return false;
    if (k.tags.includes('reessayer') && !i.ree?.active) return false;
    if (k.tags.includes('quen') && i.status !== 'quen') return false;
    if (k.tags.includes('unvisited') && i.st.n) return false;
    for (const a of k.above) {
      if (['beau', 'size', 'tech'].includes(a)) { if (i.type !== 'employee' || !(i.rec[a] > A.employee[a])) return false; }
      else { const x = a === 'rating' ? i.st.ratingMean : i.st.valueMean, avg = A[i.type][a]; if (!(has(x) && x > avg)) return false; }
    }
    if (k.labels.length && !k.labels.some(l => i.labels.includes(l))) return false;
    if (sel && !matches(textOf(i, k.scope), sel)) return false;
    return true;
  };
  const sorters = {
    recent: i => (i.st.last ? Date.parse(i.st.last) : -1e15 + Date.parse(i.rec.createdAt || '2000-01-01')),
    value: i => sc(i, 'value') ?? -1, rating: i => sc(i, 'rating') ?? -1, Ome: i => i.ome ?? -1, Ohim: i => i.ohim ?? -1,
    'Ome + Ohim': i => (has(i.ome) && has(i.ohim) ? i.ome + i.ohim : -1), 'avg spent': i => i.st.avgSpent ?? -1, visits: i => i.st.n,
    Beau: i => (i.type === 'employee' ? i.rec.beau ?? -1 : -2), Size: i => (i.type === 'employee' ? i.rec.size ?? -1 : -2), Tech: i => (i.type === 'employee' ? i.rec.tech ?? -1 : -2),
    distance: i => { const d = here ? distance(here, i.pos) : null; return d === null ? -1e12 : -d; },
  };
  const list = $derived.by(() => {
    const q = keep.q.trim();
    const out = items.filter(filterOf(keep, q));
    // While searching, name matches come first, then place matches, then notes (Claude's choice)
    const tier = q ? i => (matches(textOf(i, 'names'), q) ? 0 : matches(textOf(i, 'locations'), q) ? 1 : 2) : () => 0;
    const t = new Map(out.map(i => [i, tier(i)]));
    if (keep.sort === 'A–Z') return out.sort((a, b) => t.get(a) - t.get(b) || a.rec.displayName.localeCompare(b.rec.displayName, 'vi'));
    const f = sorters[keep.sort] || sorters.recent;
    return out.sort((a, b) => t.get(a) - t.get(b) || f(b) - f(a));
  });
  let shown = $state(40);
  let sheet = $state(null);         // 'filters' | 'new' | { item }
  // The filter sheet edits a copy; "show N" applies it
  let draft = $state(null);
  const openFilters = () => { draft = JSON.parse(JSON.stringify(keep)); sheet = 'filters'; };
  const draftCount = $derived(draft ? items.filter(filterOf(draft, keep.q.trim())).length : 0);
  const tog = (arr, x) => (arr.includes(x) ? arr.filter(y => y !== x) : [...arr, x]);
  const activeFilters = $derived(keep.kinds.length + keep.tags.length + keep.above.length + keep.labels.length);
  // The right half of a capsule follows the sort or filter (Olivier's idea, artboard 26; Claude's details)
  const sx = x => 2 + Math.max(0, Math.min(10, x)) / 10 * 116;
  const quart = xs => { const a = xs.filter(has); if (!a.length) return null; const b = [...a].sort((p, q) => p - q), qt = f => { const h = (b.length - 1) * f, lo = Math.floor(h); return lo + 1 < b.length ? b[lo] + (h - lo) * (b[lo + 1] - b[lo]) : b[lo]; };
    return { min: b[0], q1: qt(0.25), med: qt(0.5), q3: qt(0.75), max: b[b.length - 1], last: a[a.length - 1] }; };
  const k1 = x => Math.round(x / 1000);
  const ymOf = d => d.slice(0, 7), nextYm = ym => { const [y, mo] = ym.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
  function right(i) {
    const mode = keep.labels.length ? 'label' : keep.tags.includes('reessayer') ? 'ree' : keep.sort;
    const st = i.st;
    if (mode === 'label') return { k: 'label', big: i.labels.find(l => keep.labels.includes(l)) || '' };
    if (mode === 'ree') return { k: 'ree', sub: i.ree?.active ? `${i.ree.remaining} visit${i.ree.remaining === 1 ? '' : 's'} left` : '–' };
    if (mode === 'value') return { k: 'range', scale: 'value', q: quart(st.visits.map(v => v.value)), sub: st.n ? consistency(st, L).label : '' };
    if (mode === 'rating') return { k: 'range', scale: 'rating', q: quart(st.visits.map(v => v.rating)), sub: st.nRated ? 'latest ' + fmt1(st.visits.map(v => v.rating).filter(has).pop()) : '' };
    if (mode === 'Ome') return { k: 'oo', em: 'ome' };
    if (mode === 'Ohim') return { k: 'oo', em: 'ohim' };
    if (mode === 'Ome + Ohim') return { k: 'oo', em: 'sum' };
    if (['Beau', 'Size', 'Tech'].includes(mode)) return { k: 'traits' };
    if (mode === 'distance') { const d = here ? distance(here, i.pos) : null; return { k: 'plain', big: d == null ? '–' : d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km', sub: i.type === 'employee' ? (i.loc ? locName(i.loc) : '') : i.rec.ward || i.rec.district || '' }; }
    if (mode === 'avg spent') return st.avgSpent == null ? { k: 'plain', big: '–', sub: '' } : { k: 'spent', big: k1(st.avgSpent) + 'k', fee: st.avgFee, share: st.avgSpent ? st.avgFee / st.avgSpent : 0, sub: `fee ${k1(st.avgFee)} · tip ${k1(st.avgTip)}` };
    if (mode === 'visits') {
      if (!st.first) return { k: 'visits', spark: [], sub: '' };
      const months = []; for (let m = ymOf(st.first); m <= ymOf(today); m = nextYm(m)) months.push(st.visits.filter(v => ymOf(v.date) === m).length);
      const spark = months.slice(-12);
      return { k: 'visits', spark, sparkMax: Math.max(1, ...spark), sub: 'since ' + st.first.slice(0, 4) };
    }
    // recent (default) and A–Z: days since the last visit; for recent, against the usual gap
    if (!st.n) return { k: 'plain', big: '', sub: 'no visit' };
    const gap = st.gapMed, since = st.since ?? 0;
    if (mode === 'recent' && gap) return { k: 'recent', big: sinceText(i), frac: Math.min(1, since / (3 * gap)), late: since >= L.recs.overdue.ratio * gap, sub: `usual ${Math.round(gap)}d · ${(since / gap).toFixed(1)} ×` };
    return { k: 'plain', big: sinceText(i), sub: 'last visit' };
  }
  const sinceText = i => (i.st.since == null ? '' : i.st.since < 1 ? 'today' : i.st.since + 'd');
  const onScroll = () => { if (innerHeight + scrollY > document.body.scrollHeight - 400) shown += 40; };
</script>

<svelte:window onscroll={onScroll} />
<div class="page ex">
  <div class="head"><h1>Explore</h1><span class="r"><span class="cnt">{people} people · {places} places</span>
    <button class="plus" aria-label="New employee or location" onclick={() => (sheet = 'new')}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 2v14M2 9h14" stroke="var(--f-5F5C59)" stroke-width="1.5"/></svg></button></span></div>
  {#if incE || incL}<button class="strip" onclick={onIncomplete}><span>INCOMPLETE · {#if incE}<span class="e">{incE} employee{incE > 1 ? 's' : ''}</span>{/if}{#if incE && incL}{' · '}{/if}{#if incL}<span class="l">{incL} location{incL > 1 ? 's' : ''}</span>{/if}</span><span>→</span></button>{/if}
  <label class="search"><span class="sr">Search people and places</span>
    <input type="search" placeholder="SEARCH PEOPLE AND PLACES…" bind:value={keep.q} autocomplete="off" spellcheck="false" />
    {#if keep.q}<button class="clr" aria-label="Clear search" onclick={() => (keep.q = '')}>✕</button>
    {:else}<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--f-A29E9A)" /><path d="m9.5 9.5 3.5 3.5" stroke="var(--f-A29E9A)" /></svg>{/if}
  </label>
  <div class="fl"><span class="sl">SEARCH FIELDS</span></div>
  <div class="row1">{#each [['all', 'all'], ['names', 'names'], ['locations', 'locations'], ['notes', 'highlights & notes']] as [k, t]}<button class="vw" class:on={keep.scope === k} onclick={() => (keep.scope = k)}>{t}</button>{/each}</div>
  <div class="fl div"><span class="sl">FILTER</span></div>
  <div class="row2"><div class="who">{#each [['everyone', ''], ['employees', 'e'], ['locations', 'l']] as [k, c]}<button class="chip {c}" class:on={keep.who === k} onclick={() => (keep.who = k)}>{k}</button>{/each}</div></div>
  <div class="row3"><span class="scl"><span class="sl">SCORES</span><span class="seg">{#each ['mean', 'latest', 'highest'] as m}<button class:on={keep.scores === m} onclick={() => (keep.scores = m)}>{m}</button>{/each}</span></span>
    <button class="chip srt" onclick={openFilters}><svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true"><path d="M1 2h12M3 6h8M5 10h4" stroke="var(--f-5F5C59)" stroke-width="1.3" stroke-linecap="round"/></svg>{keep.sort}{#if activeFilters} · {activeFilters}{/if}</button></div>
  {#if keep.q.trim()}<div class="res">{list.length} result{list.length === 1 ? '' : 's'}</div>{/if}

  {#each list.slice(0, shown) as i (i.type + i.id)}
    {@const R = right(i)}{@const pr = sc(i, 'rating')}{@const pv = sc(i, 'value')}
    <button class="cap" class:emp={i.type === 'employee'} class:loc={i.type === 'location'} class:ret={i.retired} onclick={() => onOpenProfile({ type: i.type, id: i.id })}>
      <span class="lh">
        <span class="pills"><span class="c" style="background:{ptone(i.type, 'rating', pr)};color:{pr != null ? 'var(--f-FFFFFF)' : 'var(--f-9D9A96)'}">{fmt1(pr)}</span><span class="c" style="background:{ptone(i.type, 'value', pv)};color:{pv != null && pv >= 5 ? 'var(--f-FFFFFF)' : 'var(--f-666766)'}">{fmt1(pv)}</span></span>
        <span class="mid">
          <span class="nm">{i.name}{#if i.ree?.active && R.k !== 'ree'}{' '}<span class="ree">RÉE {i.ree.remaining}</span>{/if}{#if i.retired}{' '}<span class="kd">{i.type === 'employee' ? 'retired' : 'closed'}</span>{/if}</span>
          <span class="sub">{#if i.kind}<span class="kd">{i.kind}</span>{' · '}{/if}{i.st.n ? i.st.n + ' visit' + (i.st.n > 1 ? 's' : '') : 'no visit'}{#if i.type === 'employee' && i.loc}{' · '}<span class="lc">{locName(i.loc)}</span>{/if}</span>
        </span>
      </span>
      <span class="rh">
        {#if R.k === 'recent'}
          <span class="big" class:late={R.late}>{R.big}</span>
          {#if R.frac != null}<span class="bar"><i style="width:{R.frac * 100}%" class:late={R.late}></i><b style="left:33.3%"></b></span>{/if}
          <span class="sm">{R.sub}</span>
        {:else if R.k === 'range'}
          {#if R.q}<svg width="120" height="20" viewBox="0 0 120 20" aria-hidden="true"><line x1="2" x2="118" y1="10" y2="10" stroke="var(--f-D3CEC9)" /><line x1={sx(R.q.min)} x2={sx(R.q.max)} y1="10" y2="10" stroke="var(--f-A9A39E)" />
            <rect x={sx(R.q.q1)} y="5" width={Math.max(2, sx(R.q.q3) - sx(R.q.q1))} height="10" rx="3" fill={ptone(i.type, R.scale, R.q.med)} stroke="var(--f-9C978F)" stroke-width=".8" /><line x1={sx(R.q.med)} x2={sx(R.q.med)} y1="4" y2="16" stroke="var(--f-3E3C3A)" stroke-width="1.3" />
            <circle cx={sx(R.q.last)} cy="10" r="3.2" fill="var(--b-3E3C3A)" /></svg>{:else}<span class="big">–</span>{/if}
          <span class="sm">{R.sub}</span>
        {:else if R.k === 'oo'}
          <span class="oo"><span class="o" class:em={R.em !== 'ohim'}>{fmt1(i.ome)}</span>{#if R.em === 'sum'}<span class="s">{fmt1(i.ome != null && i.ohim != null ? i.ome + i.ohim : null)}</span>{/if}<span class="h" class:em={R.em !== 'ome'}>{fmt1(i.ohim)}</span></span>
          <span class="sm">{R.em === 'sum' ? 'OME + OHIM' : 'OME · OHIM'}</span>
        {:else if R.k === 'traits'}
          {#if i.type === 'employee'}<span class="tr">{#each [['beau', 'BEAU'], ['size', 'SIZE'], ['tech', 'TECH']] as [t, lb]}<span class="tp" class:on={keep.sort.toLowerCase() === t}><b>{i.rec[t] != null ? Number(i.rec[t]).toFixed(1) : '–'}</b><small>{lb}</small></span>{/each}</span>
          {:else}<span class="sm">–</span>{/if}
        {:else if R.k === 'spent'}
          <span class="big">{R.big}</span>
          {#if R.fee != null}<span class="bar two"><i style="width:{R.share * 100}%"></i></span>{/if}
          <span class="sm">{R.sub}</span>
        {:else if R.k === 'visits'}
          <span class="vz">{#if R.spark.length > 1}<svg width={R.spark.length * 8} height="16" viewBox="0 0 {R.spark.length * 8} 16" aria-hidden="true">{#each R.spark as n, j}<rect x={j * 8} y={15 - n / R.sparkMax * 14} width="6" height={Math.max(1, n / R.sparkMax * 14)} rx="1" fill="var(--b-A9A39E)" />{/each}</svg>{/if}
            <span class="vc"><span class="big">{i.st.n}</span><span class="sm">{R.sub}</span></span></span>
        {:else if R.k === 'label'}
          <span class="tag">{R.big}</span>
        {:else if R.k === 'ree'}
          <span class="dots">{#each Array(S.reessayerVisits) as _, j}<i class:on={j < (i.ree?.remaining ?? 0)}></i>{/each}</span>
          <span class="sm">{R.sub}</span>
        {:else}
          <span class="big">{R.big}</span><span class="sm">{R.sub}</span>
        {/if}
      </span>
    </button>
  {:else}<div class="none">No match.</div>{/each}
</div>

{#if sheet}
  <button class="dim" aria-label="Close" in:scrimT|global out:scrimT|global onclick={() => (sheet = null)}></button>
  {#if sheet === 'filters' && draft}
    <div class="sheet" use:swipeDown={() => (sheet = null)} in:sheetT|global out:sheetT|global>
      <div class="grab"></div>
      <div class="sh"><span>SORT AND FILTER</span><button class="reset" onclick={() => (draft = { ...draft, sort: 'recent', kinds: [], tags: [], above: [], labels: [] })}>reset</button></div>
      <div class="lbl">SORT BY</div>
      <div class="chips">{#each ['recent', 'value', 'rating', 'Ome', 'Ohim', 'Ome + Ohim', 'Beau', 'Size', 'Tech', 'distance', 'A–Z', 'avg spent', 'visits'] as x}<button class="chip" class:on={draft.sort === x} onclick={() => (draft.sort = x)}>{x}</button>{/each}</div>
      <div class="lbl">KIND AND TAGS</div>
      <div class="chips">{#each kinds as x}<button class="chip" class:on={draft.kinds.includes(x)} onclick={() => (draft.kinds = tog(draft.kinds, x))}>{x}</button>{/each}
        {#each [['reessayer', 'Réessayer'], ['quen', 'quen'], ['unvisited', 'unvisited'], ['retired', 'show retired']] as [k, t]}<button class="chip" class:on={draft.tags.includes(k)} onclick={() => (draft.tags = tog(draft.tags, k))}>{t}</button>{/each}</div>
      <div class="lbl">ABOVE AVERAGE</div>
      <div class="chips">{#each [['beau', 'Beau'], ['size', 'Size'], ['tech', 'Tech'], ['rating', 'Rating'], ['value', 'Value']] as [k, t]}<button class="chip" class:on={draft.above.includes(k)} onclick={() => (draft.above = tog(draft.above, k))}>{t}</button>{/each}</div>
      <div class="lbl">LABEL</div>
      <div class="chips">{#each draft.moreLabels ? allLabels : allLabels.slice(0, 5) as x}<button class="chip" class:on={draft.labels.includes(x)} onclick={() => (draft.labels = tog(draft.labels, x))}>{x}</button>{/each}
        {#if !draft.moreLabels && allLabels.length > 5}<button class="chip" onclick={() => (draft.moreLabels = true)}>+ more</button>{/if}</div>
      <button class="show" onclick={() => { Object.assign(keep, draft); sheet = null; shown = 40; }}>show {draftCount}</button>
    </div>
  {:else if sheet === 'new'}
    <div class="sheet" use:swipeDown={() => (sheet = null)} in:sheetT|global out:sheetT|global>
      <div class="grab"></div>
      <div class="sh"><span>NEW</span></div>
      <button class="big e" onclick={() => { sheet = null; onNew('employee'); }}><span class="pl">+</span>Employee</button>
      <button class="big l" onclick={() => { sheet = null; onNew('location'); }}><span class="pl">+</span>Location</button>
    </div>
  {/if}
{/if}

<style>
  .ex { padding-top: 0; }
  .ex .head { margin-bottom: 12px; }
  .r { display: flex; align-items: center; gap: 6px; } .cnt { font-size: 11px; color: var(--f-666766); }
  .plus { width: 44px; height: 44px; display: flex; align-items: center; justify-content: flex-end; }
  .strip { margin-top: 10px; width: 100%; display: flex; justify-content: space-between; align-items: center; background: var(--b-E5E0DD); border-radius: 14px; padding: 9px 14px; font-size: 12px; letter-spacing: 0.06em; color: var(--f-5F5C59); }
  .strip .e { color: var(--f-6E7D4C); } .strip .l { color: var(--f-9C7479); }
  .search { margin-top: 10px; height: 38px; border-radius: 999px; background: var(--b-F7F5F3); border: 1px solid var(--l-DFDAD6); display: flex; align-items: center; padding: 0 6px 0 14px; }
  .search input { flex: 1; border: 0; background: transparent; font-size: 14px; outline: none; min-width: 0; }
  .search input::placeholder { font-size: 12px; color: var(--f-A29E9A); letter-spacing: 0.04em; }
  .search input::-webkit-search-cancel-button { display: none; }
  .search svg { margin-right: 8px; } .clr { width: 32px; height: 32px; color: var(--f-A29E9A); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .fl { margin-top: 12px; line-height: 12px; } .fl.div { border-top: 1px solid var(--l-D5D1CE); padding-top: 12px; }
  .row1 { display: flex; gap: 6px; margin-top: 6px; overflow-x: auto; }
  .vw { height: 32px; border-radius: 999px; padding: 0 13px; font-size: 13px; border: 1px solid var(--l-D5D1CE); color: var(--f-666766); white-space: nowrap; }
  .vw.on { background: var(--b-5F5C59); border-color: var(--l-5F5C59); color: var(--f-FFFFFF); }
  .row2 { display: flex; justify-content: space-between; align-items: center; margin: 6px 0 10px; gap: 6px; } .who { display: flex; gap: 6px; }
  .row3 { display: flex; justify-content: space-between; align-items: center; margin: 0 0 12px; gap: 6px; }
  .scl { display: flex; align-items: center; gap: 8px; } .sl { font-size: 10px; letter-spacing: 0.08em; color: var(--muted); }
  .seg { display: flex; border: 1px solid var(--line); border-radius: 999px; overflow: hidden; height: 30px; }
  .seg button { font-size: 12px; color: var(--text2); padding: 0 11px; } .seg button.on { background: var(--act); color: var(--f-FFFFFF); }
  .chip { height: 34px; border-radius: 999px; border: 1px solid var(--l-D5D1CE); background: var(--b-F7F5F3); font-size: 13px; color: var(--f-5F5C59); padding: 0 12px; white-space: nowrap; }
  .chip.on { background: var(--b-5F5C59); border-color: var(--l-5F5C59); color: var(--f-FFFFFF); }
  .chip.e.on { background: var(--b-7E8F62); border-color: var(--l-7E8F62); } .chip.l.on { background: var(--b-A97F86); border-color: var(--l-A97F86); }
  .srt { display: flex; align-items: center; gap: 6px; }
  .res { font-size: 11px; color: var(--f-8C8A93); margin: 0 0 8px; }
  .cap { display: grid; grid-template-columns: minmax(0, 1fr) 124px; gap: 8px; align-items: center; border-radius: 28px; padding: 7px 14px 7px 8px; margin-bottom: 7px; min-height: 56px; width: 100%; text-align: left; }
  .lh { display: flex; align-items: center; gap: 8px; min-width: 0; } .pills { display: flex; gap: 3px; flex: none; }
  .rh { display: flex; flex-direction: column; align-items: flex-end; justify-content: center; min-width: 0; text-align: right; }
  .rh .big { font-size: 20px; font-weight: 300; color: var(--f-3E3C3A); line-height: 1.05; } .rh .big.late { color: var(--f-A0603A); }
  .rh .sm { font-size: 9px; color: var(--f-8C8A93); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 124px; }
  .bar { position: relative; width: 110px; height: 5px; border-radius: 3px; background: var(--b-DCD6D0); margin: 3px 0 2px; }
  .bar i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--b-BDB6B2); border-radius: 3px; } .bar i.late { background: var(--b-C9A08E); }
  .bar b { position: absolute; top: -3px; bottom: -3px; width: 1.5px; background: var(--b-3E3C3A); }
  .bar.two { background: var(--b-D7CC9F); overflow: hidden; } .bar.two i { background: var(--b-BDB6B2); border-radius: 0; }
  .oo { display: flex; align-items: baseline; gap: 8px; } .oo span { font-size: 14px; font-weight: 300; } .oo .em { font-size: 22px; } .oo .o { color: var(--f-7E8AA5); } .oo .h { color: var(--f-A37C9A); } .oo .s { font-size: 22px; color: var(--f-3E3C3A); }
  .tr { display: flex; gap: 3px; } .tp { width: 38px; height: 38px; border-radius: 50%; background: var(--b-F5F5EC); color: var(--f-5E7350); display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .tp b { font-size: 13px; font-weight: 300; line-height: 1; } .tp small { font-size: 6.5px; letter-spacing: 0.05em; } .tp.on { background: var(--b-7E8F62); color: var(--f-FFFFFF); }
  .vz { display: flex; align-items: center; gap: 6px; } .vc { display: flex; flex-direction: column; align-items: flex-end; }
  .tag { border: 1px solid var(--l-9AA77E); color: var(--f-5E7350); border-radius: 999px; padding: 4px 10px; font-size: 12px; white-space: nowrap; max-width: 124px; overflow: hidden; text-overflow: ellipsis; } .loc .tag { border-color: var(--l-C2A8AB); color: var(--f-8E5A63); }
  .dots { display: flex; gap: 5px; } .dots i { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid var(--l-AAD154); box-sizing: border-box; } .dots i.on { background: var(--b-AAD154); }
  .cap.emp { background: var(--b-E9EADD); } .cap.loc { background: var(--b-E8DDDE); } .cap.ret { opacity: 0.6; }
  .c { width: 36px; height: 36px; flex: none; border-radius: 50%; font-size: 13px !important; display: flex; align-items: center; justify-content: center; font-size: 16px; font-weight: 300; }
  .mid { display: flex; flex-direction: column; min-width: 0; }
  .nm { font-size: 16px; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .emp .nm { color: var(--f-4E5C3C); } .loc .nm { color: var(--f-7E4C55); }
  .ree { font-size: 10px; color: var(--f-7E9A3C); letter-spacing: 0.04em; }
  .sub { font-size: 11px; color: var(--f-666766); line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .lc { color: var(--f-9C7479); }
  .kd { font-size: 10px; color: var(--f-8C8A93); letter-spacing: 0.04em; }
  .rt { display: flex; align-items: center; gap: 8px; }
  .c2 { width: 26px; height: 26px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 300; }
  .d { font-size: 11px; color: var(--f-8C8A93); width: 28px; text-align: right; }
  .none { color: var(--f-9D9A96); font-size: 13px; margin-top: 20px; }
  .dim { position: fixed; inset: 0; background: rgba(40, 36, 32, 0.28); z-index: 30; }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 31; border-radius: 24px 24px 0 0; background: color-mix(in srgb, var(--b-FAF9F7) 92%, transparent); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
    box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.14); padding: 10px 16px calc(24px + var(--safe-b)); max-height: 86vh; overflow-y: auto; }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--b-CFCAC6); margin: 0 auto 14px; }
  .sh { display: flex; justify-content: space-between; align-items: baseline; font-size: 13px; letter-spacing: 0.1em; color: var(--f-3E3C3A); margin-bottom: 8px; }
  .reset { font-size: 13px; color: var(--f-8C8A93); letter-spacing: 0; height: 32px; }
  .lbl { font-size: 10px; letter-spacing: 0.08em; color: var(--f-666766); margin: 12px 0 6px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .show { margin-top: 18px; width: 100%; height: 50px; border-radius: 999px; background: var(--b-5F5C59); color: var(--f-FFFFFF); font-size: 18px; font-weight: 300; }
  .big { width: 100%; min-height: 56px; border-radius: 18px; font-size: 17px; display: flex; align-items: center; gap: 12px; padding: 0 18px; margin-bottom: 10px; }
  .big.e { background: var(--b-E9EADD); color: var(--f-4E5C3C); } .big.l { background: var(--b-E8DDDE); color: var(--f-7E4C55); } .pl { font-size: 22px; font-weight: 300; }
  .hint { font-size: 11px; color: var(--f-8C8A93); text-align: center; }
</style>
