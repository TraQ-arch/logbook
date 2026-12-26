<script>
  // Employee profile, display mode (mock-up 12; Olivier's Employee Mock-ups_03 with his 10 Dec notes).
  // Box 1 identity and contact · Box 2 big numbers, traits, scores, generosity · Box 3 diagnostic cells and visit log.
  import { data, empName, locName, averages } from './store.svelte.js';
  import { employeeProfile } from '../engine/labels.js';
  import { todayISO } from '../engine/everyday.js';
  import { mean } from '../engine/stats.js';
  import { incompleteEmployee } from '../engine/completeness.js';
  import { ICONS, contactsOf, contactHref, phoneText, ptone, k, signedK } from './profile.js';
  import { fmt1 } from './colors.js';
  import ScoreCard from './ScoreCard.svelte';
  import VisitRow from './VisitRow.svelte';
  let { id, onBack, onEdit, onOpenVisit, onOpenProfile, onLog = () => {} } = $props();
  import BackLabel from './BackLabel.svelte';
  import { mainLocation } from './items.js';
  import { openGloss, profileGloss } from './glossary.svelte.js';
  const gl = key => openGloss(profileGloss(key, 'employee', id));

  const D = data(), S = D.settings, today = todayISO(S.timezone);
  const e = D.empMap.get(id);
  const P = e ? employeeProfile(e, D.enriched, { settings: S, asOf: today, reessayer: D.reessayer, rules: D.rules, rawById: D.rawById, allEnriched: D.enriched }) : null;
  const A = averages(D).employee;
  const st = P?.stats;
  // + on the profile: a new visit with him, at his usual place (as the Quick Action Sheet did)
  const usual = st ? D.locMap.get(mainLocation(st.visits)) : null;
  const logPrefill = e ? { employeeId: e.id, ...(usual && !usual.archived ? { locationId: usual.id } : {}) } : {};
  const status = e ? D.status(e.id) : null;
  const C = e ? contactsOf(D.contacts, 'employee', e.id) : null;
  const via = e?.contactVia ? (e.contactVia.type === 'location' ? { l: D.locMap.get(e.contactVia.id) } : { e: D.empMap.get(e.contactVia.id) }) : null;
  const visits = st ? [...st.visits].reverse() : [];
  const m = xs => { const a = xs.filter(x => x != null); return a.length ? mean(a) : null; };
  const omeMean = st ? m(st.visits.map(v => v.ome)) : null, ohimMean = st ? m(st.visits.map(v => v.ohim)) : null;
  const bonusMean = sys => { const b = st.visits.map(v => (sys === 'Ome' ? v.omeBonus : v.ohimBonus)).filter(x => x); return b.length ? `+${(b.reduce((p, q) => p + q, 0) / st.visits.length).toFixed(1)}` : ''; };
  const missing = e ? incompleteEmployee(e, D.contacts) : [];
  let more = $state(false);
  // Trend: last 10 visits, four lines (rating, value, Ome, Ohim), no axis
  const trend = (() => {
    const vs = st?.visits.slice(-10) || [];
    if (vs.length < 2) return null;
    const line = key => vs.map((v, i) => (v[key] == null ? null : `${(i * 290) / (vs.length - 1)},${(40 - v[key] * 3.6).toFixed(1)}`)).filter(Boolean).join(' ');
    return [['rating', 'var(--b-9CCBA6)'], ['value', 'var(--b-B8AE92)'], ['ome', 'var(--b-7E8AA5)'], ['ohim', 'var(--b-A37C9A)']].map(([key, c]) => ({ pts: line(key), c }));
  })();
  const last = P?.latest;
  const up = (x, a) => x != null && a != null && x > a;
  const fmtTrait = x => (x == null ? '–' : x.toFixed(1));
  const sinceColour = st?.gapMean != null && st.since > st.gapMean ? 'var(--b-AF8989)' : 'var(--b-8AB291)';
</script>

{#if e && P}
<div class="prof">
  <!-- Box 1 -->
  <div class="box b1">
    <div class="top"><button aria-label="Back" style:color="var(--f-F3F4EE)" onclick={onBack}><svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M23 11H2M11 1 1 11l10 10" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><BackLabel /></button>
      {#if !e.retired}<button class="logc" aria-label="Log a visit" onclick={() => onLog(logPrefill)}><svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.3" fill="none" stroke="var(--f-F3F4EE)" stroke-width="1.4"/><path d="M14 8.5v11M8.5 14h11" stroke="var(--f-F3F4EE)" stroke-width="1.4"/></svg></button>{:else}<span></span>{/if}
      <button aria-label="Edit" onclick={() => onEdit(e.id)}><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17l1-4 9-9 3 3-9 9-4 1zM12 19h7" fill="none" stroke="var(--f-F3F4EE)" stroke-width="1.4"/></svg></button></div>
    <div class="idl"><span>EMP</span><span>{e.id.replace(/^EMP-/, '')}</span>{#if missing.length}<span class="miss">missing: {missing.join(' · ')}</span>{/if}</div>
    <div class="g3 name"><span class="pre">{e.prefix || ''}</span><span class="dn">{e.displayName}</span><span></span>
      <span class="kd">{st.mainKind || ''}</span><span class="stl"><span class="sts">{(status || '').toUpperCase()}</span>{#if e.knownSince?.year}{' '}<span class="since">· since {e.knownSince.year}</span>{/if}</span>
      <span class="ree">{#if P.reessayer?.active}Réessayer <small>{P.reessayer.remaining}</small>{/if}</span></div>
    <div class="g3 bio"><span class="by">{e.birthYear || ''}</span><span class="que">{e.que || ''}</span><span class="fn">{e.fullName || ''}</span></div>
    {#if e.notes}<div class="notes copy">{e.notes}</div>{/if}
    {#if e.additionalNotes}<div class="add" class:open={more}>{e.additionalNotes}</div>{#if !more && e.additionalNotes.length > 180}<button class="more" onclick={() => (more = true)}>more</button>{/if}{/if}
    <div class="contact">
      <div class="cl">
        <div class="icons">
          {#each C.icons as c}<a class="ic" href={contactHref(c)} target="_blank" rel="noopener" aria-label={c.type === 'Zalo' ? 'Open Zalo profile' : c.type === 'Phone' ? 'Call' : 'Open Facebook profile'}><img src={ICONS.employee[c.type]} alt="" /></a>{/each}
          <button class="ic addc" aria-label="Add contact" onclick={() => onEdit(e.id)}><svg width="14" height="14" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="var(--f-EEF0EA)" stroke-width="1.6"/></svg></button>
        </div>
        {#if C.phone}<div class="ph"><span class="lb">Phone</span><span class="pn copy">{phoneText(C.phone.value)}</span></div>
        {:else if via}<div class="ph"><span class="lb">Via</span><button class="via" class:locv={via.l} onclick={() => onOpenProfile(via.l ? { type: 'location', id: via.l.id } : { type: 'employee', id: via.e.id })}>{via.l ? locName(via.l) : empName(via.e)}</button></div>{/if}
      </div>
      <div class="pic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 22 22"><path d="M11 3v16M3 11h16" stroke="var(--f-FFFFFF)" stroke-width="1.6"/></svg></div>
    </div>
  </div>

  <!-- Box 2 -->
  <div class="box b2">
    <div class="g4">
      <div><div class="lb">Total visits</div><div class="bn">{st.n}</div></div>
      <div><div class="lb">Latest rating</div><div class="bn">{fmt1(last?.rating)}</div></div>
      <div><div class="lb">Latest tip</div><div class="bn">{k(last?.tip)}{#if last?.tip != null}<small>k</small>{/if}</div></div>
      <div><div class="lb">Rec. tip</div><div class="bn">{k(P.recTip)}{#if P.recTip != null}<small>k</small>{/if}</div></div>
    </div>
    <div class="g4 sub"><span class="fg">{#if P.feelGap != null}<button class="glb" onclick={() => gl('feel')}>feel gap <b>{Math.abs(P.feelGap) < 0.05 ? '±' : P.feelGap > 0 ? '+' : '−'}{Math.abs(P.feelGap).toFixed(1)}</b></button>{/if}</span><span></span><span>{#if P.tier != null}TIER <span class="tv">{k(P.tier)}</span>k{/if}</span></div>
    {#if e.features?.length}<div class="feat">{e.features.join(', ')}</div>{/if}
    <div class="traits">
      {#each [['Beau', e.beau, e.beauNotes, A.beau], ['Size', e.size, e.sizeNotes, A.size], ['Tech', e.tech, e.techNotes, A.tech]] as [l, x, n, a]}
        <div class="trait"><div class="lb">{l}</div><div class="tv2" class:up={up(x, a)} class:none={x == null}>{fmtTrait(x)}</div>{#if n}<div class="tn">{n}</div>{/if}</div>
      {/each}
    </div>
    <div class="cards">
      <ScoreCard label="Rating" x={st.ratingMean} xs={st.visits.map(v => v.rating)} family="employee" kind="rating" up={up(st.ratingMean, A.rating)} />
      <ScoreCard label="Value" x={st.valueMed} xs={st.visits.map(v => v.value)} family="employee" kind="value" suffix="median" note={st.nValue ? `${st.fairCount} of ${st.nValue} at 6+` : ''} up={up(st.valueMed, A.value)} />
      <ScoreCard label="Ome" x={omeMean} xs={st.visits.map(v => v.ome)} family="employee" kind="ome" note={bonusMean('Ome')} up={up(omeMean, A.ome)} />
      <ScoreCard label="Ohim" x={ohimMean} xs={st.visits.map(v => v.ohim)} family="employee" kind="ohim" note={bonusMean('Ohim')} up={up(ohimMean, A.ohim)} />
    </div>
    {#if trend}
      <div class="trend"><span class="lb">Trend</span><svg width="290" height="40" viewBox="0 0 290 40" role="img" aria-label="Trend of Rating, Value, Ome and Ohim">{#each trend as t}<polyline points={t.pts} fill="none" stroke={t.c} stroke-width="1.6" />{/each}</svg></div>
    {/if}
    {#if P.generosity}
      <button class="gen" onclick={() => gl('generosity')}><div class="gl"><div class="lb">Generosity</div><div class="gn" class:grey={!P.generosity.label}>{P.generosity.label || P.generosity.single}</div></div>
        <div class="gt">{P.generosity.label ? P.generosity.text : 'One visit with a tip: its tag only.'}</div></button>
    {/if}
    {#if st.avgSpent != null}
      <div class="spent"><span>AVG SPENT <b class="b20">{k(st.avgSpent)}k</b></span><span>FEE <b>{k(st.avgFee)}k</b> · TIP <b>{k(st.avgTip)}k</b></span><span>TIP vs fair <b>{signedK(st.tipVsFair)}</b></span></div>
    {/if}
  </div>

  <!-- Box 3 -->
  <div class="box b3">
    {#if st.n}
    <div class="cells">
      <div><div class="pillh">CONSISTENCY</div>
        <div class="cell">
          <span class="circ" style="left:calc(50% - 20px);top:6px;background:{ptone('employee', 'value', st.valueMax)}">{fmt1(st.valueMax)}</span>
          <span class="circ" style="left:calc(50% - 48px);top:40px;background:{ptone('employee', 'rating', st.ratingMin)}">{fmt1(st.ratingMin)}</span>
          <span class="circ" style="left:calc(50% + 8px);top:40px;background:{ptone('employee', 'rating', st.ratingMax)}">{fmt1(st.ratingMax)}</span>
          <span class="circ" style="left:calc(50% - 20px);top:74px;background:{ptone('employee', 'value', st.valueMin)}">{fmt1(st.valueMin)}</span>
        </div>
        <button class="foot" onclick={() => gl('consistency')}>{#if P.consistency.sd != null}± {P.consistency.sd.toFixed(1)}<br />{/if}{P.consistency.label}</button></div>
      <div><div class="pillh">RETENTION</div>
        <div class="cell"><span class="cap1">days since last</span>
          <span class="ring" style="left:4px;top:16px;background:{sinceColour}">{st.since}</span>
          {#if st.gapMean != null}<span class="ring" style="right:4px;top:56px;background:var(--b-55574F)">{Math.round(st.gapMean)}</span><span class="cap2">avg gap</span>{/if}
        </div>
        <button class="foot" onclick={() => P.retention && gl('retention')}>{P.retention}</button></div>
      <div><div class="pillh">PERFORMANCE</div>
        <div class="cell perf"><div class="o">{P.performance.ome.join(', ') || '–'}</div><div class="dash"></div><div class="h">{P.performance.ohim.join(', ') || '–'}</div></div>
        <div class="foot hl" class:empty={!P.performance.highlight}>{P.performance.highlight || 'latest highlight'}</div></div>
    </div>
    {/if}
    <div class="vlh">VISIT LOG</div>
    {#each visits as v (v.id)}
      <VisitRow {v} raw={D.rawById.get(v.id) || {}} family="employee" name={locName(D.locMap.get(v.locationId))} rules={D.rules} bonusLevel={S.scoring.bonusLevel}
        avgRating={st.ratingMean} avgValue={st.valueMed} onOpen={onOpenVisit} />
    {:else}<div class="none">No visit yet.</div>{/each}
  </div>
</div>
{/if}

<style>
  .glb { padding: 0; font: inherit; color: inherit; } button.gen { width: 100%; text-align: left; } button.foot { width: 100%; }
  .prof { min-height: 100vh; background: var(--b-F5F5EC); padding: 24px 0 calc(110px + var(--safe-b)); color: var(--f-161813); }
  .box { border-radius: 20px 20px 0 0; box-shadow: 0 -4px 14px rgba(0, 0, 0, 0.06); padding: 18px 16px 20px; position: relative; margin: 0 16px; }
  .b1 { background: var(--b-DBDFD8); padding-bottom: 30px; } .b2 { background: var(--b-E9EADD); margin-top: -14px; } .b3 { background: var(--b-F5F5EB); margin-top: -6px; border-radius: 20px; }
  .top { display: flex; justify-content: space-between; } .top button { width: 44px; height: 44px; display: flex; align-items: center; } .top button:first-child { width: auto; min-width: 44px; flex: 1; } .top > :last-child { flex: 1; display: flex; justify-content: flex-end; }
  .top .logc { justify-content: center; flex: none; }
  .lb { font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--f-666766); }
  .idl { display: grid; grid-template-columns: 44px auto 1fr; column-gap: 10px; border-bottom: 1px solid var(--l-EDEFE9); padding-bottom: 4px; font-size: 10px; color: var(--f-666766); letter-spacing: 0.05em; }
  .idl span:first-child { text-align: right; } .miss { text-align: right; color: var(--f-A0603A); letter-spacing: 0; }
  .g3 { display: grid; grid-template-columns: 44px 1fr auto; column-gap: 10px; align-items: baseline; }
  .name { margin-top: 12px; } .pre { font-size: 22px; font-weight: 400; text-align: right; } .dn { font-size: 37px; font-weight: 400; line-height: 1.1; overflow-wrap: anywhere; }
  .kd { font-size: 14px; color: var(--f-F3F4EE); text-align: right; margin-top: 4px; } .stl { font-size: 14px; margin-top: 4px; } .sts { color: var(--f-F3F4EE); letter-spacing: 0.04em; }
  .since { font-size: 10px; color: var(--f-666766); } .ree { font-size: 14px; color: var(--f-AAD154); } .ree small { font-size: 10px; }
  .bio { margin-top: 16px; font-weight: 300; } .by { font-size: 17px; text-align: right; } .que { font-size: 20px; } .fn { font-size: 14px; }
  .notes { margin: 6px 0 0 54px; font-size: 14px; color: var(--f-666766); line-height: 1.35; white-space: pre-line; }
  .add { margin: 8px 0 0 54px; font-size: 11px; font-style: italic; font-weight: 300; color: var(--f-7A7C74); line-height: 1.35; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
  .add.open { display: block; } .more { margin-left: 54px; font-size: 11px; color: var(--f-666766); height: 28px; }
  .contact { border-top: 1px solid var(--l-EDEFE9); margin-top: 14px; padding-top: 14px; display: flex; gap: 12px; align-items: flex-start; }
  .cl { flex: 1; min-width: 0; } .icons { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .ic { width: 46px; height: 46px; border-radius: 50%; display: flex; align-items: center; justify-content: center; } .ic img { width: 44px; height: 44px; }
  .ic.addc { flex: none; border: 1.5px solid var(--l-EEF0EA); }
  .ph { margin-top: 12px; display: flex; align-items: baseline; gap: 10px; } .pn { font-size: 22px; font-weight: 300; color: var(--f-666766); }
  .via { height: 30px; border-radius: 999px; padding: 0 14px; background: var(--b-B9C49C); color: var(--f-FFFFFF); font-size: 15px; font-weight: 300; } .via.locv { background: var(--b-C2A8AB); }
  .pic { width: 96px; height: 112px; border-radius: 14px; display: flex; align-items: center; justify-content: center; flex: none; background: var(--b-E9EADD); }
  .g4 { display: grid; grid-template-columns: repeat(4, 1fr); column-gap: 8px; }
  .bn { font-family: 'Roboto Condensed', sans-serif; font-size: 34px; font-weight: 300; line-height: 1.15; } .bn small { font-size: 15px; }
  .sub { border-top: 1px solid var(--l-DADBCD); margin-top: 6px; padding-top: 4px; font-size: 11px; color: var(--f-666766); } .sub .fg { grid-column: 1 / 3; } .sub b { font-weight: 500; }
  .tv { font-size: 15px; font-weight: 300; color: var(--f-161813); }
  .feat { text-align: center; font-size: 14px; margin: 16px 0 10px; }
  .traits { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 10px; }
  .trait { background: var(--b-FBFBF7); border-radius: 10px; padding: 10px; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05); }
  .tv2 { font-family: 'Roboto Condensed', sans-serif; font-size: 30px; font-weight: 300; } .tv2.up { text-decoration: underline; text-underline-offset: 4px; } .tv2.none { color: var(--f-B5B3AD); }
  .tn { font-size: 11px; color: var(--f-555555); line-height: 1.25; }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; }
  .trend { margin-top: 14px; display: flex; align-items: center; gap: 10px; } .trend .lb { width: 44px; } .trend svg { flex: 1; }
  .gen { display: grid; grid-template-columns: 132px 1fr; gap: 12px; margin-top: 16px; }
  .gl { background: var(--b-F6F6EF); border-radius: 14px; text-align: center; padding: 8px 6px; } .gn { font-size: 16px; margin-top: 6px; } .gn.grey { color: var(--f-9D9A96); }
  .gt { background: var(--b-DCDDD0); padding: 8px 10px; font-size: 13px; line-height: 1.3; display: flex; align-items: center; }
  .spent { display: flex; justify-content: space-between; align-items: baseline; margin-top: 10px; font-size: 11px; color: var(--f-666766); }
  .spent b { font-size: 15px; font-weight: 400; color: var(--f-161813); } .spent .b20 { font-size: 20px; font-weight: 300; }
  .cells { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .pillh { background: var(--b-E9EADD); border-radius: 999px; height: 24px; font-size: 11px; letter-spacing: 0.05em; color: var(--f-555555); display: flex; align-items: center; justify-content: center; }
  .cell { position: relative; height: 120px; }
  .circ { position: absolute; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; font-weight: 300; color: var(--f-FFFFFF); }
  .ring { position: absolute; width: 52px; height: 52px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 300; color: var(--f-FFFFFF); }
  .cap1 { position: absolute; left: 0; top: 2px; font-size: 9px; color: var(--f-666766); } .cap2 { position: absolute; right: 0; bottom: 0; font-size: 9px; color: var(--f-666766); }
  .perf { padding: 8px 2px 0; font-size: 15px; line-height: 1.2; } .perf .o { color: var(--f-7D8AA4); } .perf .h { color: var(--f-A27B99); } .dash { border-top: 1px dashed var(--l-D9DBCE); margin: 6px 0; }
  .foot { background: var(--b-E9EADD); text-align: center; font-size: 13px; color: var(--f-3E3F38); padding: 0 4px; margin-top: 8px; line-height: 1.2; min-height: 40px; display: flex; flex-direction: column; justify-content: center; }
  .foot.hl { font-size: 10px; color: var(--f-666766); } .foot.empty { color: var(--f-9D9A96); }
  .vlh { font-size: 16px; color: var(--f-C9CBBE); letter-spacing: 0.04em; margin: 18px 0 8px; }
  .none { font-size: 13px; color: var(--f-9D9A96); }
</style>
