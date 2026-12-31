<script>
  // Visit view (stage 5, Part C, artboard 28): three stacked boxes in the visit family, in Olivier's profile language.
  // Box 1: naked back arrow and pen, id line, the date set like a name, time · duration · kind, the two pills.
  // Box 2: four tinted score tiles, then the Ome and Ohim codes in the rule table's level order, last line reserved
  // (Ome +0.5 · C · CA · CH; Ohim +0.5 · C). Box 3: fee + tip = total, tip vs fair, tag, recommended at save, notes.
  import BackLabel from './BackLabel.svelte';
  import { data, empName, locName } from './store.svelte.js';
  import { liveFigures } from '../engine/live.js';
  import { visShort, missingOf } from '../engine/visit.js';
  import { tone, fmt1, kNum } from './colors.js';
  import { openGloss, holdGloss } from './glossary.svelte.js';
  let { visitId, onBack, onEdit, onOpenProfile = () => {} } = $props();

  const D = data();
  const S = D.settings;
  const v = D.visits.find(x => x.id === visitId);
  const F = v ? liveFigures(v, { ...D.ctx, enriched: D.enriched }) : null;
  const loc = v?.locationId ? D.locMap.get(v.locationId) : null;
  const emp = v?.employeeId ? D.empMap.get(v.employeeId) : null;

  // Codes in the rule table's level order (both sides); shared codes (ticked in both) green at their level.
  const cSet = new Set(S.cCodes || []);
  const shared = new Set((S.sharedCodes || []).filter(c => v?.omeCodes.includes(c) && v?.ohimCodes.includes(c)));
  const order = sys => D.rules.filter(r => r.system === sys).sort((a, b) => a.level - b.level).flatMap(r => r.codes.map(c => ({ c, level: r.level })));
  const sideCodes = (sys, ticked) => {
    const t = new Set(ticked || []);
    const known = order(sys).filter(x => t.has(x.c));
    const extra = [...t].filter(c => !known.some(x => x.c === c)).map(c => ({ c, level: 99 }));
    return [...known, ...extra].filter(x => !cSet.has(x.c));
  };
  const col = (sys, x) => (shared.has(x.c) ? 'var(--b-B9C49C)' : x.level === S.scoring.bonusLevel ? 'var(--b-C1C1C1)' : x.level === S.scoring.exclusiveLevel ? 'var(--b-C2A8AB)' : sys === 'Ome' ? 'var(--b-A5ACBA)' : 'var(--b-BCA4B3)');
  const ome = v ? sideCodes('Ome', v.omeCodes) : [], ohim = v ? sideCodes('Ohim', v.ohimCodes) : [];
  const omeC = v ? (v.omeCodes || []).filter(c => cSet.has(c)) : [], ohimC = v ? (v.ohimCodes || []).filter(c => cSet.has(c)) : [];
  const omeLast = v ? [...(v.omePlus ? [['+0.5', 'var(--b-A5ACBA)']] : []), ...omeC.map(c => [c, 'var(--b-C1C1C1)']), ...(v.ca ? [['CA', 'var(--b-C1C1C1)']] : []), ...(v.ch ? [['CH', 'var(--b-C1C1C1)']] : [])] : [];
  const ohimLast = v ? [...(v.ohimPlus ? [['+0.5', 'var(--b-BCA4B3)']] : []), ...ohimC.map(c => [c, 'var(--b-C1C1C1)'])] : [];

  const day = v?.date ? new Date(v.date + 'T00:00:00') : null;
  const wd = day ? day.toLocaleDateString('en-GB', { weekday: 'short' }) : '';
  const dm = day ? day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '–';
  const sub = v ? [v.start, v.duration ? v.duration + 'p' : null].filter(Boolean).join(' · ') : '';
  const signed = x => { if (x == null) return '–'; const k = Math.round(x / 1000); return (k > 0 ? '+' : k < 0 ? '−' : '±') + Math.abs(k) + 'k'; };
  const missing = v ? missingOf(v) : [];

  // Recommended at save
  const sh = v?.shown || {};
  const REC = [['PREV', 'prev'], ['PAST', 'past'], ['TIER', 'tier'], ['LIVE', 'live']];
  const kk = x => (x == null ? null : Math.round(x / 1000));
  const atSave = !sh.imported && REC.some(([, k]) => sh[k] != null);
  // A small line when he changed the visit after logging it and its LIVE moved (Olivier, 26 Dec)
  // Saved before the formula by tags: the saved figures stay, with today's fair tip beside them
  const oldFormula = atSave && F?.formula === 'tags' && sh.formula !== 'tags';
  const edited = atSave && !oldFormula && F && kk(sh.live) !== kk(F.live) && Date.parse(v.updatedAt) - Date.parse(sh.at || v.loggedAt) > 5000;
  const shownOr = k => (atSave ? sh[k] : F?.[k]);
  // Tip tag: soft background, deep ink (same hues as Logs and Insights)
  const TAG = { 'BELOW FLOOR': ['var(--b-E3C8B4)', 'var(--f-7A4E35)'], LEAN: ['var(--b-A8D3B1)', 'var(--f-3F5E48)'], FAIR: ['var(--b-DDE8CF)', 'var(--f-4F6340)'], GENEROUS: ['var(--b-E8DCC0)', 'var(--f-7A6440)'], OVERPAID: ['var(--b-E3C8B4)', 'var(--f-7A4E35)'] };
  const ctx = { visitId };
</script>

{#if v && F}
<div class="vv">
  <!-- Box 1: the visit itself -->
  <div class="box b1">
    <div class="top">
      <button class="back" aria-label="Back" style:color="var(--f-F1ECD8)" onclick={onBack}><svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M23 11H2M11 1 1 11l10 10" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><BackLabel /></button>
      <button class="pen" aria-label="Edit visit" onclick={() => onEdit(v.id)}><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17l1-4 9-9 3 3-9 9-4 1zM12 19h7" fill="none" stroke="var(--f-F1ECD8)" stroke-width="1.4"/></svg></button>
    </div>
    <div class="idl"><span class="r">VIS</span><span>{v.vis ? visShort(v.vis) : '–'}</span><span class="st">{v.state === 'logged' ? 'LOGGED' : 'DRAFT'}</span></div>
    <div class="dt"><span class="wd">{wd}</span><span class="dm">{dm}</span><span></span><span class="sub">{sub}{#if v.kind}{sub ? ' · ' : ''}<span class="kd">{v.kind}</span>{/if}</span></div>
    <div class="who">
      {#if loc}<button class="pill lp" onclick={() => onOpenProfile({ type: 'location', id: loc.id })}>{locName(loc)}</button>{/if}
      {#if emp}<button class="pill ep" onclick={() => onOpenProfile({ type: 'employee', id: emp.id })}>{empName(emp)}</button>{:else if v.employeeUnknown}<span class="pill ep unk">Unknown</span>{/if}
    </div>
    {#if missing.length}<div class="miss">missing: {missing.join(' · ')}</div>{/if}
  </div>

  <!-- Box 2: scores, then codes -->
  <div class="box b2">
    <div class="tiles">
      <button class="tile" class:tap={F.rec != null} style:background={tone('rating', v.rating)} onclick={() => F.rec != null && openGloss('rec', ctx)}>
        <span class="lb" style="color:var(--f-4F6B55)">Rating</span><span class="n">{fmt1(v.rating)}</span>{#if F.rec != null}<span class="ft" style="color:var(--f-5F7A63)">rec {fmt1(F.rec)}</span>{/if}</button>
      <button class="tile" class:tap={F.value != null} style:background={tone('value', F.value)} onclick={() => F.value != null && openGloss('value', ctx)}>
        <span class="lb" style="color:var(--f-6E6252)">Value</span><span class="n">{fmt1(F.value)}</span></button>
      <div class="tile" style:background={tone('ome', F.ome)}><span class="lb" style="color:var(--f-4E5A72)">Ome</span><span class="n">{fmt1(F.ome)}</span>{#if F.omeBonus}<span class="ft" style="color:var(--f-4E5A72)">+{F.omeBonus.toFixed(1)}</span>{/if}</div>
      <div class="tile" style:background={tone('ohim', F.ohim)}><span class="lb" style="color:var(--f-6E4D66)">Ohim</span><span class="n">{fmt1(F.ohim)}</span>{#if F.ohimBonus}<span class="ft" style="color:var(--f-6E4D66)">+{F.ohimBonus.toFixed(1)}</span>{/if}</div>
    </div>
    {#if v.omeCodes.length || v.ohimCodes.length || v.omePlus || v.ohimPlus || v.ca || v.ch}
    <div class="cds">
      <div class="cb o"><div class="tl">{#each ome as x}<span class="t" style:background={col('Ome', x)}>{x.c}</span>{/each}</div>
        <div class="last">{#each omeLast as [c, b]}<span class="t" style:background={b}>{c}</span>{/each}</div></div>
      <div class="cb h"><div class="tl r">{#each ohim as x}<span class="t" style:background={col('Ohim', x)}>{x.c}</span>{/each}</div>
        <div class="last r">{#each ohimLast as [c, b]}<span class="t" style:background={b}>{c}</span>{/each}</div></div>
    </div>
    {/if}
    {#if v.highlights}<div class="hl">{v.highlights}</div>{/if}
    {#if v.reessayer}<div class="re"><span class="t" style="background:var(--b-B9C49C)">Réessayer</span></div>{/if}
  </div>

  <!-- Box 3: money, recommended at save, notes -->
  <div class="box b3">
    <div class="money">
      <div><div class="lb">Fee</div><div class="mv">{v.fee == null ? '–' : kNum(v.fee)}{#if v.fee != null}<span class="k">k</span>{/if}</div></div><div class="op">+</div>
      <div><div class="lb">Tip</div><div class="mv">{v.tip == null ? '–' : kNum(v.tip)}{#if v.tip != null}<span class="k">k</span>{/if}</div></div><div class="op">=</div>
      <div><div class="lb">Total</div><div class="mv">{v.fee == null && v.tip == null ? '–' : kNum((v.fee || 0) + (v.tip || 0))}{#if v.fee != null || v.tip != null}<span class="k">k</span>{/if}</div></div>
    </div>
    <div class="fair">
      <button class="vf" class:tap={F.vsFair != null} onclick={() => F.vsFair != null && openGloss('live', ctx)}>tip vs fair <b>{signed(F.vsFair)}</b></button>
      {#if F.tag}<button class="tag tap" style:background={TAG[F.tag]?.[0]} style:color={TAG[F.tag]?.[1]} onclick={() => openGloss('tag', ctx)}>{F.tag}</button>{/if}
    </div>
    <div class="lb rs">{atSave ? 'Recommended at save' : 'Recommended'}</div>
    <div class="recs">
      {#each REC as [L, k]}
        <button class="rc" class:tap={k !== 'prev' && F[k] != null} onclick={() => k !== 'prev' && F[k] != null && openGloss(k, ctx)}><span class="rl">{L}</span><span class="rv" class:u={k === 'live'}>{shownOr(k) == null ? '–' : kNum(shownOr(k))}{#if shownOr(k) != null}<span class="k2">k</span>{/if}</span></button>
      {/each}
    </div>
    {#if oldFormula}<div class="pale">saved with the old formula{#if F.live != null}{' · '}fair now {kNum(F.live)}k{/if}</div>{/if}
    {#if edited}<div class="pale">after your edit: LIVE {F.live == null ? '–' : kNum(F.live) + 'k'}</div>{/if}
    {#if v.notes || v.forNextTime}
      <div class="nt">
        {#if v.notes}<div class="lb">Notes</div><div class="tx copy">{v.notes}</div>{/if}
        {#if v.forNextTime}<div class="lb" style="margin-top:12px;color:var(--f-7D8A5A)">For next time</div><div class="tx copy">{v.forNextTime}</div>{/if}
      </div>
    {/if}
  </div>
</div>
{/if}

<style>
  .vv { min-height: 100vh; background: var(--visit, var(--b-F8F8EA)); color: var(--f-161813); padding: 24px 0 calc(110px + var(--safe-b)); }
  .box { margin: 0 16px; border-radius: 20px 20px 0 0; box-shadow: 0 -4px 14px rgba(0, 0, 0, 0.06); padding: 18px 16px 20px; position: relative; }
  .b1 { background: var(--b-D6CFB3); padding-top: 20px; padding-bottom: 30px; }
  .b2 { background: var(--b-ECE8D4); margin-top: -14px; }
  .b3 { background: var(--b-F5F2E4); margin-top: -6px; border-radius: 20px; padding-bottom: 22px; }
  .lb { font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--f-666766); }
  .top { display: flex; justify-content: space-between; align-items: center; }
  .back { min-width: 44px; height: 44px; display: flex; align-items: center; flex: none; padding: 0; }
  .pen { width: 44px; height: 44px; display: flex; align-items: center; justify-content: flex-end; padding: 0; }
  .idl { display: grid; grid-template-columns: 44px auto 1fr; column-gap: 10px; border-bottom: 1px solid var(--l-E4DEC8); padding-bottom: 4px; font-size: 10px; color: var(--f-666766); letter-spacing: 0.05em; }
  .idl .r { text-align: right; } .idl .st { text-align: right; }
  .dt { display: grid; grid-template-columns: 44px 1fr; column-gap: 10px; align-items: baseline; margin-top: 14px; color: var(--f-3E3C3A); }
  .wd { font-size: 22px; text-align: right; } .dm { font-size: 37px; line-height: 1; }
  .sub { font-size: 15px; font-weight: 300; color: var(--f-666766); margin-top: 6px; } .kd { font-size: 11px; letter-spacing: 0.06em; color: var(--f-8C8A93); }
  .who { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
  .pill { height: 40px; border-radius: 20px; color: var(--f-FFFFFF); font-size: 17px; font-weight: 300; padding: 0 18px; display: inline-flex; align-items: center; }
  .lp { background: var(--b-C2A8AB); } .ep { background: var(--b-B9C49C); } .unk { background: var(--b-C9CEBB); }
  .miss { margin-top: 10px; font-size: 11px; color: var(--f-A0603A); }
  .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .tile { border-radius: 14px; padding: 8px 10px 10px; display: flex; flex-direction: column; align-items: flex-start; text-align: left; min-height: 78px; }
  .tile .n { font-size: 34px; font-weight: 300; line-height: 1.05; color: var(--f-161813); } .ft { font-size: 10px; }
  .cds { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
  .cb { border-radius: 14px; padding: 8px 10px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; }
  .cb.o { background: var(--b-E3E9EC); } .cb.h { background: var(--b-EEE6EF); }
  .tl { display: flex; flex-wrap: wrap; gap: 4px; } .r { justify-content: flex-end; }
  .last { display: flex; gap: 4px; flex-wrap: wrap; min-height: 22px; padding-top: 6px; }
  .o .last { border-top: 1px dashed var(--l-C9D3D8); } .h .last { border-top: 1px dashed var(--l-DCCBDA); }
  .t { display: inline-flex; align-items: center; justify-content: center; height: 22px; min-width: 22px; padding: 0 6px; border-radius: 11px; font-size: 10px; color: var(--f-FFFFFF); }
  .hl { font-size: 12px; color: var(--f-666766); margin-top: 10px; font-style: italic; }
  .re { margin-top: 10px; }
  .money { display: grid; grid-template-columns: 1fr 14px 1fr 14px 1fr; align-items: end; }
  .mv { font-size: 30px; font-weight: 300; } .k { font-size: 16px; } .op { color: var(--f-A29E9A); padding-bottom: 6px; }
  .fair { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; border-bottom: 1px solid var(--l-E5E0C8); padding-bottom: 10px; }
  .vf { font-size: 14px; color: var(--f-3E3C3A); padding: 0; min-height: 32px; } .vf.tap { padding: 0 10px; } .tile.tap { border-radius: 14px; } .vf b { font-weight: 500; color: var(--f-3E3C3A); }
  .tag { min-height: 32px; font-size: 12px; letter-spacing: 0.08em; padding: 0 14px; display: inline-flex; align-items: center; }
  .rs { margin-top: 12px; }
  .recs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin-top: 6px; }
  .rc { display: flex; flex-direction: column; align-items: flex-start; padding: 6px 0; text-align: left; } .rc.tap { padding: 6px 8px; }
  .rl { font-size: 10px; color: var(--f-8C8A93); } .rv { font-size: 18px; font-weight: 300; } .rv.u { text-decoration: underline; } .k2 { font-size: 11px; }
  .pale { font-size: 12px; color: var(--f-6B6864); margin-top: 8px; }
  .nt { margin-top: 16px; border-top: 1px solid var(--l-E5E0C8); padding-top: 10px; }
  .tx { font-size: 14px; margin-top: 3px; line-height: 1.35; white-space: pre-wrap; }
</style>
