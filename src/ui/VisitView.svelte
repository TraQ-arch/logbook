<script>
  import BackLabel from './BackLabel.svelte';
  // Visit view (mock-up 2): a frozen, condensed New Visit. ✎ opens revision mode.
  import { data, empName, locName } from './store.svelte.js';
  import { liveFigures } from '../engine/live.js';
  import { visShort, missingOf } from '../engine/visit.js';
  import { tone, fmt1, kNum } from './colors.js';
  let { visitId, onBack, onEdit, onOpenProfile = () => {} } = $props();

  const D = data();
  const S = D.settings;
  const v = D.visits.find(x => x.id === visitId);
  const F = v ? liveFigures(v, { ...D.ctx, enriched: D.enriched }) : null;
  const loc = v?.locationId ? D.locMap.get(v.locationId) : null;
  const emp = v?.employeeId ? D.empMap.get(v.employeeId) : null;
  const shared = new Set((S.sharedCodes || []).filter(c => v?.omeCodes.includes(c) && v?.ohimCodes.includes(c)));
  const levelOf = (sys, c) => D.rules.find(r => r.system === sys && r.codes.includes(c))?.level;
  const col = (sys, c) => (shared.has(c) ? '#B9C49C' : levelOf(sys, c) === S.scoring.bonusLevel ? '#C1C1C1' : levelOf(sys, c) === S.scoring.exclusiveLevel ? '#C2A8AB' : sys === 'Ome' ? '#A5ACBA' : '#BCA4B3');
  const sh = v?.shown || {};
  const when = v ? [v.date && new Date(v.date + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), v.start, v.duration ? v.duration + 'p' : null].filter(Boolean).join(' · ') : '';
  const signed = x => { if (x == null) return '–'; const k = Math.round(x / 1000); return (k > 0 ? '+' : k < 0 ? '−' : '±') + Math.abs(k) + 'k'; };
  const rows = F ? [['PREV', sh.prev, F.prev, kNum], ['PAST', sh.past, F.past, kNum], ['TIER', sh.tier, F.tier, kNum], ['LIVE (fair)', sh.live, F.live, kNum], ['Suggested rating', sh.rec, F.rec, fmt1]] : [];
  const missing = v ? missingOf(v) : [];
  const circle = (scale, x) => `background:${tone(scale, x)}`;
</script>

{#if v && F}
<div class="vv">
  <div class="top">
    <button class="back" aria-label="Back" onclick={onBack}><svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M23 11H2M11 1 1 11l10 10" fill="none" stroke="#C4B98E" stroke-width="1.2"/></svg><BackLabel /></button>
    <button class="edit" aria-label="Edit visit" onclick={() => onEdit(v.id)}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 15l1-4 8-8 3 3-8 8-4 1z" fill="none" stroke="#fff" stroke-width="1.5"/></svg></button>
  </div>
  <div class="h2"><span class="state">{v.state === 'logged' ? 'LOGGED' : 'DRAFT'}</span><span class="vis">VIS&nbsp;&nbsp;{visShort(v.vis)}</span></div>

  <div class="pad">
    <div class="when">{when}</div>
    <div class="who">
      {#if loc}<button class="pill lp" onclick={() => onOpenProfile({ type: 'location', id: loc.id })}>{locName(loc)}</button>{/if}
      {#if v.kind}<span class="kind">{v.kind}</span>{/if}
      {#if emp}<button class="pill ep" onclick={() => onOpenProfile({ type: 'employee', id: emp.id })}>{empName(emp)}</button>{:else if v.employeeUnknown}<span class="pill ep unk">Unknown</span>{/if}
    </div>
    {#if missing.length}<div class="miss">missing: {missing.join(' · ')}</div>{/if}
  </div>

  <div class="circles">
    <div><div class="bigc" style={circle('rating', v.rating)}>{fmt1(v.rating)}</div><div class="lb">Rating</div>{#if F.rec != null}<div class="pale">rec {fmt1(F.rec)}</div>{/if}</div>
    <div><div class="bigc" style={circle('value', F.value)}>{fmt1(F.value)}</div><div class="lb">Value</div></div>
    <div><div class="bigc" style={circle('ome', F.ome)}>{fmt1(F.ome)}</div><div class="lb">Ome {#if F.omeBonus}<span class="bon">+{F.omeBonus.toFixed(1)}</span>{/if}</div></div>
    <div><div class="bigc" style={circle('ohim', F.ohim)}>{fmt1(F.ohim)}</div><div class="lb">Ohim {#if F.ohimBonus}<span class="bon">+{F.ohimBonus.toFixed(1)}</span>{/if}</div></div>
  </div>

  {#if v.omeCodes.length || v.ohimCodes.length || v.highlights}
  <div class="codes">
    <div class="ch"><span class="lb" style="color:#6D7894">Ome</span><span class="lb" style="color:#8E6886">Ohim</span></div>
    <div class="cr">
      <div class="side">{#each v.omeCodes as c}<span class="t" style="background:{col('Ome', c)}">{c}</span>{/each}{#if v.omePlus}<span class="t" style="background:#A5ACBA">+0.5</span>{/if}</div>
      <div class="side r">{#each v.ohimCodes as c}<span class="t" style="background:{col('Ohim', c)}">{c}</span>{/each}{#if v.ohimPlus}<span class="t" style="background:#BCA4B3">+0.5</span>{/if}</div>
    </div>
    {#if v.highlights}<div class="hl">Highlights: {v.highlights}</div>{/if}
  </div>
  {/if}

  <div class="pad money">
    <div class="g lbs"><span class="lb">Fee</span><span></span><span class="lb">Tip</span><span></span><span class="lb">Total</span></div>
    <div class="g vals"><span>{v.fee == null ? '–' : kNum(v.fee) + 'k'}</span><span>+</span><span>{v.tip == null ? '–' : kNum(v.tip) + 'k'}</span><span>=</span>
      <span class="tot">{v.fee == null && v.tip == null ? '–' : kNum((v.fee || 0) + (v.tip || 0))}<small>k</small></span></div>
    <div class="g und"><span></span><span></span><span>vs fair <b>{signed(F.vsFair)}</b></span><span></span><span class="tag">{F.tag || ''}</span></div>
  </div>

  <div class="pad tbl">
    <div class="row hd"><span>RECOMMENDATIONS</span><span>AT SAVE</span><span>TODAY</span></div>
    {#each rows as [label, a, b, f]}<div class="row"><span>{label}</span><span>{sh.imported ? '' : a == null ? '–' : f(a) + (f === kNum ? 'k' : '')}</span><span>{b == null ? '–' : f(b) + (f === kNum ? 'k' : '')}</span></div>{/each}
    <div class="pale small">{sh.imported ? 'imported visit · nothing shown at save' : `settings v${sh.settingsVersion ?? '?'} at save · v${S.version} today`}</div>
  </div>

  {#if v.reessayer || v.ca || v.ch}
    <div class="pad flags">{#if v.reessayer}<span class="t big1" style="background:#B9C49C">Réessayer</span>{/if}{#if v.ca}<span class="t big1" style="background:#C1C1C1">CA</span>{/if}{#if v.ch}<span class="t big1" style="background:#C1C1C1">CH</span>{/if}</div>
  {/if}
  {#if v.notes || v.forNextTime}
    <div class="pad notes">
      {#if v.notes}<div class="lb">Notes</div><div>{v.notes}</div>{/if}
      {#if v.forNextTime}<div class="lb" style="margin-top:10px;color:#7D8A5A">For next time</div><div>{v.forNextTime}</div>{/if}
    </div>
  {/if}
  <div class="pad"><button class="editb" onclick={() => onEdit(v.id)}>edit visit</button></div>
</div>
{/if}

<style>
  .vv { min-height: 100vh; background: #F8F8EA; color: #161813; padding-bottom: calc(110px + var(--safe-b)); }
  .lb { font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: #666766; margin-top: 5px; }
  .pale { font-size: 9px; color: #B4B1B9; } .pale.small { font-size: 10px; margin-top: 6px; }
  .top { padding: 44px 16px 0; display: flex; align-items: center; justify-content: space-between; }
  .back { width: 44px; height: 44px; display: flex; align-items: center; }
  .edit { width: 52px; height: 52px; border-radius: 50%; background: #E7E0C2; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.06); }
  .h2 { margin: 8px 16px 0; padding-bottom: 6px; border-bottom: 1px solid #E5E0C8; display: flex; justify-content: space-between; align-items: baseline; }
  .state { font-size: 13px; color: #A79552; letter-spacing: 0.03em; } .vis { font-size: 11px; color: #666766; }
  .pad { padding: 16px 16px 0; }
  .when { font-size: 24px; font-weight: 300; color: #666766; }
  .who { display: flex; gap: 8px; margin-top: 12px; align-items: center; }
  .pill { height: 32px; border-radius: 999px; color: #fff; font-size: 17px; font-weight: 300; display: inline-flex; align-items: center; padding: 0 18px; }
  .lp { background: #C2A8AB; } .ep { background: #B9C49C; margin-left: auto; } .unk { background: #C9CEBB; }
  .kind { font-size: 11px; color: #9C7F83; }
  .miss { margin-top: 8px; font-size: 11px; color: #A0603A; }
  .circles { display: grid; grid-template-columns: repeat(4, 1fr); padding: 20px 16px 0; justify-items: center; text-align: center; }
  .bigc { width: 62px; height: 62px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 300; color: #fff; }
  .bon { color: #9A98A0; letter-spacing: 0; }
  .codes { margin: 18px 16px 0; padding: 12px; background: linear-gradient(90deg, #EDF3F5 50%, #F5EFF6 50%); border-radius: 14px; }
  .ch { display: flex; justify-content: space-between; } .ch .lb { margin: 0; }
  .cr { display: flex; justify-content: space-between; gap: 12px; margin-top: 6px; }
  .side { display: flex; flex-wrap: wrap; gap: 4px; flex: 1; align-content: flex-start; } .side.r { justify-content: flex-end; }
  .t { display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; height: 22px; padding: 0 9px; font-size: 12px; font-weight: 300; color: #fff; }
  .t.big1 { height: 28px; font-size: 14px; padding: 0 14px; }
  .hl { font-size: 12px; color: #666766; margin-top: 10px; font-style: italic; }
  .money { padding-top: 20px; }
  .g { display: grid; grid-template-columns: 1fr 14px 1fr 14px 80px; align-items: center; text-align: center; }
  .vals { margin-top: 4px; color: #666766; } .vals span:not(.tot) { font-size: 20px; font-weight: 300; } .vals span:nth-child(2), .vals span:nth-child(4) { font-size: 15px; }
  .tot { height: 40px; border-radius: 999px; background: #D7CC9F; color: #fff; font-size: 22px; display: flex; align-items: center; justify-content: center; } .tot small { font-size: 10px; }
  .und { margin-top: 8px; font-size: 12px; color: #666766; } .und b { font-weight: 500; }
  .tag { font-weight: 700; color: #D7CC9F; letter-spacing: 0.04em; font-size: 11px; }
  .tbl { padding-top: 22px; }
  .row { display: grid; grid-template-columns: 1fr 70px 70px; padding: 6px 0; border-bottom: 1px solid #ECE8D3; font-size: 13px; color: #666766; }
  .row span:not(:first-child) { text-align: right; }
  .row.hd { font-size: 9px; letter-spacing: 0.06em; border-bottom-color: #DCD6B8; }
  .flags { display: flex; gap: 6px; padding-top: 22px; }
  .notes { font-size: 13px; color: #666766; line-height: 1.45; padding-top: 12px; }
  .editb { width: 100%; height: 44px; border-radius: 999px; background: #fff; border: 1px solid #D7CC9F; color: #8C7A3C; font-size: 16px; font-weight: 300; margin-top: 10px; }
</style>
