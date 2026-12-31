<script>
  import { swipeDown } from './swipe.js';
  // Calibration console (artboard 35): rows from everyday to rare; each opens an edit sheet that previews the effect
  // (median Value, fair tip, overpaid count, before → after) before saving a new settings version.
  // History (every version with its note; use one again) and defaults (what differs; reset) at the top.
  import { db, currentSettings, saveSettings } from '../data/db.js';
  import { DEFAULT_SETTINGS, isBaseGroup } from '../engine/settings.js';
  import { computeAll } from '../engine/compute.js';
  import { median } from '../engine/stats.js';
  import { tagEntry } from '../engine/tagfair.js';
  import { sharedCandidates } from '../engine/visit.js';
  import { sections, get, setPath, toText, fromText, validField } from './console.js';
  import { sheetT, scrimT } from './motion.js';
  let { onChanged = () => {} } = $props();

  let S = $state.raw(null), base = $state.raw(null), rules = $state.raw([]), history = $state([]);
  let edit = $state(null);           // { row, texts, special }
  let panel = $state(null);          // 'history' | 'defaults' | null
  async function load() {
    S = await currentSettings();
    const [visits, employees, r] = await Promise.all([db.visits.toArray(), db.employees.toArray(), db.rules.toArray()]);
    rules = r;
    base = { visits, ctx: { employees: new Map(employees.map(e => [e.id, e])), rules: r } };
    history = (await db.settings.orderBy('version').reverse().toArray()).map(x => ({ version: x.version, at: x.at, note: x.note }));
  }
  $effect(() => { load(); });

  function summary(settings) {
    if (!base) return null;
    const en = computeAll(base.visits, { ...base.ctx, settings });
    const vals = en.map(v => v.value).filter(x => x != null), live = en.filter(v => v.live != null && v.duration).map(v => v.live * 90 / v.duration);
    return { value: vals.length ? median(vals) : null, live: live.length ? median(live) : null, overpaid: en.filter(v => v.tag === 'OVERPAID').length, n: en.length };
  }
  const SECS = $derived(S ? sections(S) : []);

  // Every tag of the rule table, with its key in the table of amounts (a tag shared by both sides appears once), strongest first
  const kt = v => String(+(v / 1000).toFixed(1));
  const tagList = $derived.by(() => {
    if (!S?.fairTags) return [];
    const m = new Map();
    for (const r of rules) for (const c of r.codes) { const [side, e] = tagEntry(S, r.system, c), id = side + ':' + c; if (!m.has(id)) m.set(id, { id, side, code: c, k: e?.k ?? -1, level: r.level }); }
    return [...m.values()].sort((a, b) => b.k - a.k || b.level - a.level);
  });
  const floorTags = id => tagList.filter(t => S.fairTags.tags[t.id]?.floor === id).map(t => (t.side === 'both' || tagList.filter(x => x.code === t.code).length === 1 ? t.code : `${t.code} ${t.side}`)).join(' · ');
  // ---------- edit sheet ----------
  function open(row) {
    if (row.special === 'shared' || row.special === 'c') edit = { row, picks: [...(row.special === 'shared' ? S.sharedCodes || [] : S.cCodes || [])] };
    else if (row.special === 'floor') edit = { row, floor: Object.fromEntries((S.kinds || []).map(k => [k.name, Object.fromEntries(Object.entries(k.floor || {}).map(([l, v]) => [l, String(Math.round(v / 1000))]))])) };
    else if (row.special === 'tagk') edit = { row, tagk: Object.fromEntries(tagList.map(t => [t.id, S.fairTags.tags[t.id] ? kt(S.fairTags.tags[t.id].k) : ''])) };
    else if (row.special === 'tagfloor') edit = { row, tfl: Object.fromEntries(Object.entries(S.fairTags.floors).map(([id, f]) => [id, { base: kt(f.base), other: kt(f.other) }])) };
    else if (row.special && !row.fields) edit = { row };
    else if (row.fields) edit = { row, texts: row.fields.map(f => toText(f, get(S, f.path))) };
  }
  const patched = $derived.by(() => {
    if (!edit || !S) return null;
    let p = S, ok = true;
    if (edit.texts) edit.row.fields.forEach((f, i) => {
      const v = fromText(f, edit.texts[i]);
      if (!validField(f, v)) { ok = false; return; }
      p = setPath(p, f.path, v);
      if (f.pair) p = setPath(p, f.pair, Math.round((1 - v) * 1000) / 1000);
    });
    if (edit.picks) p = { ...p, [edit.row.special === 'shared' ? 'sharedCodes' : 'cCodes']: edit.picks };
    if (edit.floor) p = { ...p, kinds: (S.kinds || []).map(k => ({ ...k, floor: Object.fromEntries(Object.entries(edit.floor[k.name] || {}).map(([l, t]) => [l, Math.round(Number(String(t).replace(',', '.')) * 1000) || 0])) })) };
    const num = t => { const n = Math.round(Number(String(t).replace(',', '.')) * 1000); if (!Number.isFinite(n) || n < 0) ok = false; return n; };
    if (edit.tagk) p = { ...p, fairTags: { ...S.fairTags, tags: { ...S.fairTags.tags, ...Object.fromEntries(Object.entries(edit.tagk).filter(([, t]) => String(t).trim() !== '').map(([id, t]) => [id, { ...(S.fairTags.tags[id] || { floor: Object.keys(S.fairTags.floors)[0] }), k: num(t) }])) } } };
    if (edit.tfl) p = { ...p, fairTags: { ...S.fairTags, floors: Object.fromEntries(Object.entries(edit.tfl).map(([id, f]) => [id, { base: num(f.base), other: num(f.other) }])) } };
    if (edit.dropRef) p = { ...p, feeRefs: (S.feeRefs || []).slice(0, -1) };
    return ok ? p : null;
  });
  const changed = $derived(patched && JSON.stringify(patched) !== JSON.stringify(S));
  const before = $derived(edit && S ? summary(S) : null);
  const after = $derived(changed ? summary(patched) : null);
  const f1 = x => (x == null ? '–' : x.toFixed(1)), fk = x => (x == null ? '–' : Math.round(x / 1000) + 'k');
  const effect = $derived.by(() => {
    if (!before || !after) return null;
    const out = [];
    if (f1(before.value) !== f1(after.value)) out.push(`median Value ${f1(before.value)} → ${f1(after.value)}`);
    if (fk(before.live) !== fk(after.live)) out.push(`median fair tip ${fk(before.live)} → ${fk(after.live)}`);
    if (before.overpaid !== after.overpaid) out.push(`overpaid ${before.overpaid} → ${after.overpaid} of ${after.n}`);
    return out.length ? out : ['no change to Value or tips'];
  });
  async function save() {
    if (!changed) { edit = null; return; }
    const patch = {};
    for (const key of Object.keys(patched)) if (JSON.stringify(patched[key]) !== JSON.stringify(S[key])) patch[key] = patched[key];
    if (edit.picks || edit.floor || edit.tagk || edit.tfl) for (const key of Object.keys(patch)) patch[key] = patched[key];
    await saveSettings($state.snapshot(patch), edit.row.name); edit = null; await load(); onChanged();
  }
  const togglePick = c => { edit.picks = edit.picks.includes(c) ? edit.picks.filter(x => x !== c) : [...edit.picks, c]; };
  const candidates = $derived(S ? sharedCandidates(rules).filter(x => x.level !== S.scoring.exclusiveLevel && x.level !== S.scoring.bonusLevel).map(x => x.code) : []);
  const bonusCodes = $derived(S ? [...new Set(rules.filter(r => r.level === S.scoring.bonusLevel && r.system === 'Ome').flatMap(r => r.codes))] : []);
  const levelRows = $derived([...new Set(rules.map(r => r.level))].sort((a, b) => a - b).map(l => ({ l, ome: rules.filter(r => r.level === l && r.system === 'Ome').flatMap(r => r.codes), ohim: rules.filter(r => r.level === l && r.system === 'Ohim').flatMap(r => r.codes), rule: rules.find(r => r.level === l)?.scoring || '' })));

  // ---------- history and defaults ----------
  async function useVersion(v) {
    const x = await db.settings.get(v);
    if (!x) return;
    const keep = ['kinds', 'bc', 'allowance', 'eMedian', 'baseGroup', 'feeRefs'];   // maintained by rule or from the data: never rolled back
    const patch = { ...x.values }; for (const k of keep) delete patch[k]; delete patch.version;
    patch.formula = x.values.formula || 'line';   // versions before 31 Dec 2026 name none: the earlier formula
    await saveSettings(patch, `as version ${v}`); panel = null; await load(); onChanged();
  }
  const DATA_KEYS = ['formula', 'fairTags', 'feeRefs', 'kinds', 'bc', 'allowance', 'eMedian', 'baseGroup', 'sharedCodes', 'cCodes', 'budgetCap', 'version', 'darkMode'];
  function diffs(a, b, pre = '') {
    const out = [];
    for (const key of Object.keys(b)) {
      if (!pre && DATA_KEYS.includes(key)) continue;
      const p = pre ? pre + '.' + key : key;
      if (b[key] && typeof b[key] === 'object' && !Array.isArray(b[key])) out.push(...diffs(a?.[key] || {}, b[key], p));
      else if (JSON.stringify(a?.[key]) !== JSON.stringify(b[key])) out.push({ path: p, now: a?.[key], def: b[key] });
    }
    return out;
  }
  const fromDefaults = $derived(S ? diffs(S, DEFAULT_SETTINGS) : []);
  async function resetOne(d) { await saveSettings(setPath({}, d.path, d.def), `default: ${d.path}`); await load(); onChanged(); }
  const when = iso => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
</script>

{#if S}
  <div class="ch"><span class="ver">settings v{S.version}</span><span><button class="lk" onclick={() => (panel = 'history')}>history ›</button> · <button class="lk" onclick={() => (panel = 'defaults')}>defaults ›</button></span></div>
  {#each SECS as sec, i}
    <div class="st">{i + 1} · {sec.title.toUpperCase()}</div>
    <div class="card list">
      {#each sec.rows as row}
        {#if sec.readOnly}
          <div class="rw ro"><span class="nm">{row.name}</span><span class="ln">{#each row.line as l}<span>{l}</span>{/each}</span></div>
        {:else}
          <button class="rw" onclick={() => open(row)}><span class="nm">{row.name}</span><span class="ln">{#each row.line as l}<span>{l}</span>{/each}</span><span class="cv">›</span></button>
        {/if}
      {/each}
    </div>
  {/each}

  {#if edit || panel}
    <button class="dim" aria-label="Close" in:scrimT out:scrimT onclick={() => { edit = null; panel = null; }}></button>
    <div class="sheet" use:swipeDown={() => { edit = null; panel = null; }} role="dialog" in:sheetT out:sheetT>
      <div class="grab"></div>
      {#if edit}
        <div class="sh"><span class="tt">{edit.row.name}</span><span class="ver">v{S.version} → v{S.version + 1}</span></div>
        {#if edit.texts}
          {#each edit.row.fields as f, i}
            <label class="fld"><span class="fl">{f.label}</span>
              {#if f.kind === 'choice'}<span class="chs">{#each f.choices as c}<button class="chip" class:on={+edit.texts[i] === c} onclick={() => (edit.texts[i] = String(c))}>{c}</button>{/each}</span>
              {:else}<span class="iw"><input class="in" class:bad={!validField(f, fromText(f, edit.texts[i]))} inputmode="decimal" bind:value={edit.texts[i]} />{#if f.kind === 'k'}<i>k</i>{:else if f.kind === 'pct'}<i>%</i>{/if}</span>{/if}
            </label>
          {/each}
        {:else if edit.picks}
          <div class="chs wrap">{#each edit.row.special === 'shared' ? candidates : bonusCodes as c}<button class="chip" class:on={edit.picks.includes(c)} onclick={() => togglePick(c)}>{c}</button>{/each}</div>
          {#if edit.row.special === 'c'}<div class="note">on the Ome side, with CA and CH</div>{/if}
        {:else if edit.floor}
          <div class="fg" style:grid-template-columns="48px repeat({S.kinds.length}, 1fr)">
            <span></span>{#each S.kinds as k}<span class="fh">{k.name}</span>{/each}
            {#each Object.keys(S.kinds[0]?.floor || {}) as l}
              <span class="fh">L{l}</span>{#each S.kinds as k}<input class="in sm" inputmode="numeric" bind:value={edit.floor[k.name][l]} />{/each}
            {/each}
          </div>
          <div class="note">in k, at 90 minutes</div>
        {:else if edit.tagk}
          <div class="tk">{#each tagList as t}<label><span class="tc" style:background={{ Ome: 'var(--b-C4CBD8)', Ohim: 'var(--b-D9C5D4)', both: 'var(--b-CBD6B4)' }[t.side]}>{t.code}</span><span class="iw"><input class="in sm" inputmode="decimal" bind:value={edit.tagk[t.id]} /><i>k</i></span></label>{/each}</div>
          <div class="note">blue: Ome · mauve: Ohim · green: both, counted once · for 90 minutes. Of {Object.entries(S.fairTags.tags).filter(([, e]) => e.top).map(([id]) => id.split(':')[1]).filter((c, i, a) => a.indexOf(c) === i).join(', ')}, only the strongest counts in full.</div>
        {:else if edit.tfl}
          <div class="fg f3"><span></span><span class="fh">{S.baseGroup}</span><span class="fh">{(S.kinds || []).filter(x => !isBaseGroup(S, x.group)).map(x => x.name).join(' + ') || 'others'}</span>
            {#each Object.keys(edit.tfl) as id}<span class="ft3">{floorTags(id)}</span><input class="in sm" inputmode="decimal" bind:value={edit.tfl[id].base} /><input class="in sm" inputmode="decimal" bind:value={edit.tfl[id].other} />{/each}</div>
          <div class="note">in k, at 90 minutes · with a rating under {S.fairTags.lowRating?.under}, never above the floor of {floorTags(S.fairTags.lowRating?.floor)}</div>
        {:else if edit.row.special === 'levels'}
          {#each levelRows as r}<div class="lv"><span class="fh">L{r.l}</span><span class="o">{r.ome.join(' · ')}</span><span class="h">{r.ohim.join(' · ')}</span></div>{/each}
          <div class="note">{levelRows.length} levels · change them in the import pack</div>
        {:else if edit.row.special === 'kinds'}
          {#each S.kinds as k}<div class="lv"><span class="fh">{k.name}</span><span>{k.group === k.name ? 'own benchmarks' : 'counted with ' + k.group}</span></div>{/each}
        {/if}
        {#if edit.row.special === 'feerefs' && S.feeRefs?.length}
          {#each S.feeRefs as r, i}<div class="fld"><span class="fl">from {when(r.from)}{r.tips !== 1 ? `, tip amounts × ${r.tips}` : ''}</span><span class="fl" style="text-align:right">{Math.round(r.amount / 1000)}k{#if i === S.feeRefs.length - 1}{' · '}<button class="lk" onclick={() => (edit.dropRef = !edit.dropRef)}>{edit.dropRef ? 'keep it' : 'remove'}</button>{/if}</span></div>{/each}{/if}
        {#if effect && (edit.tagk || edit.tfl || edit.texts || edit.picks || edit.floor)}<div class="eff">{#each effect as e}<div>{e}</div>{/each}</div>{/if}
        {#if edit.texts || edit.picks || edit.floor || edit.tagk || edit.tfl}
          <div class="act"><button class="pill ghost" onclick={() => (edit = null)}>cancel</button><button class="pill" disabled={!changed} onclick={save}>save as v{S.version + 1}</button></div>
        {/if}
      {:else if panel === 'history'}
        <div class="sh"><span class="tt">History</span></div>
        {#each history as h}<div class="hr"><span class="hv">v{h.version}</span><span class="hn">{h.note || '–'}<br /><small>{when(h.at)}</small></span>{#if h.version !== S.version}<button class="lk" onclick={() => useVersion(h.version)}>use again</button>{:else}<span class="cur">now</span>{/if}</div>{/each}
      {:else if panel === 'defaults'}
        <div class="sh"><span class="tt">Defaults</span></div>
        {#each fromDefaults as d}<div class="hr"><span class="hn">{d.path}<br /><small>now {JSON.stringify(d.now)} · default {JSON.stringify(d.def)}</small></span><button class="lk" onclick={() => resetOne(d)}>reset</button></div>
        {:else}<div class="note">Everything at its default.</div>{/each}
      {/if}
    </div>
  {/if}
{/if}

<style>
  .ch { display: flex; justify-content: space-between; align-items: baseline; font-size: 12px; color: var(--text2); margin-bottom: 6px; }
  .ver { font-size: 11px; color: var(--muted); }
  .lk { font-size: 12px; color: var(--text2); padding: 0; min-height: 32px; }
  .st { font-size: 10px; letter-spacing: 0.1em; color: var(--muted); margin: 16px 4px 6px; }
  .list { padding: 4px 16px; }
  .rw { display: grid; grid-template-columns: 1fr auto 14px; gap: 10px; align-items: center; width: 100%; min-height: 48px; padding: 8px 0; text-align: left; border-bottom: 1px solid var(--line); }
  .rw:last-child { border-bottom: 0; } .rw.ro { grid-template-columns: 1fr auto; }
  .nm { font-size: 15px; } .ln { display: flex; flex-direction: column; align-items: flex-end; font-size: 12px; color: var(--text2); text-align: right; } .cv { color: var(--muted); }
  .dim { position: fixed; inset: 0; z-index: 40; background: rgba(40, 36, 32, 0.28); }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; max-height: 84vh; overflow-y: auto; z-index: 41; border-radius: 24px 24px 0 0; background: var(--sheet, color-mix(in srgb, var(--b-FAF9F7) 97%, transparent));
    -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.14); padding: 10px 18px calc(24px + var(--safe-b)); }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--line); margin: 0 auto 12px; }
  .sh { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; } .tt { font-size: 20px; font-weight: 300; }
  .fld { display: grid; grid-template-columns: 1fr 120px; gap: 10px; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--line); }
  .fl { font-size: 13px; color: var(--text2); }
  .iw { display: flex; align-items: center; gap: 4px; } .iw i { font-style: normal; font-size: 12px; color: var(--muted); }
  .in { width: 100%; height: 40px; border: 1px solid var(--line); border-radius: 10px; padding: 0 10px; background: var(--field, var(--b-FFFFFF)); font-size: 16px; text-align: right; }
  .in.bad { border-color: var(--warn); } .in.sm { height: 34px; font-size: 14px; }
  .chs { display: flex; gap: 6px; justify-content: flex-end; } .chs.wrap { flex-wrap: wrap; justify-content: flex-start; }
  .chip { min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line); font-size: 14px; color: var(--text2); }
  .chip.on { background: var(--act); color: var(--f-FFFFFF); border-color: var(--act); }
  .fg { display: grid; gap: 6px; align-items: center; } .fh { font-size: 11px; color: var(--muted); text-align: center; }
  .f3 { grid-template-columns: minmax(0, 1fr) 72px 72px; } .ft3 { font-size: 13px; color: var(--text2); } .tk { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; } .tk label { display: grid; grid-template-columns: minmax(0, 1fr) 88px; gap: 8px; align-items: center; } .tc { justify-self: start; display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; color: var(--f-26281F); }
  .lv { display: grid; grid-template-columns: 48px 1fr 1fr; gap: 8px; font-size: 13px; padding: 5px 0; border-bottom: 1px solid var(--line); } .lv .o { color: var(--f-6D7894); } .lv .h { color: var(--f-8E6886); text-align: right; }
  .note { font-size: 11px; color: var(--muted); margin-top: 8px; }
  .eff { margin-top: 12px; background: var(--card); border-radius: 12px; padding: 8px 12px; font-size: 13px; color: var(--text); }
  .act { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
  .hr { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
  .hr small { color: var(--muted); } .hv { color: var(--muted); } .cur { font-size: 12px; color: var(--muted); }
</style>
