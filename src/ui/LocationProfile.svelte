<script>
  // Location profile, display mode (mock-up 14; Olivier's Location Mock-ups_03 with his 10 Dec notes).
  import { data, empName, averages } from './store.svelte.js';
  import { locationProfile } from '../engine/labels.js';
  import { todayISO } from '../engine/everyday.js';
  import { incompleteLocation } from '../engine/completeness.js';
  import { ICONS, contactsOf, contactHref, phoneText, ptone, k, signedK, mapsHref, longPress } from './profile.js';
  import { fmt1 } from './colors.js';
  import ScoreCard from './ScoreCard.svelte';
  import VisitRow from './VisitRow.svelte';
  let { id, onBack, onEdit, onOpenVisit, onOpenProfile, onLog = () => {} } = $props();
  import BackLabel from './BackLabel.svelte';
  import { openGloss, profileGloss, holdGloss } from './glossary.svelte.js';
  const gl = (key, extra) => openGloss(profileGloss(key, 'location', id, extra));
  const roleCard = (kind, title, x) => profileGloss('staff', 'location', id, { role: { kind, title, ...x } });

  const D = data(), S = D.settings, today = todayISO(S.timezone);
  const l = D.locMap.get(id);
  const P = l ? locationProfile(l, D.enriched, { settings: S, asOf: today, isRetired: x => !!D.empMap.get(x)?.retired }) : null;
  const A = averages(D).location;
  const st = P?.stats;
  const logPrefill = l ? { locationId: l.id } : {};
  const C = l ? contactsOf(D.contacts, 'location', l.id) : null;
  const via = l?.contactVia ? (l.contactVia.type === 'employee' ? { e: D.empMap.get(l.contactVia.id) } : { l: D.locMap.get(l.contactVia.id) }) : null;
  const visits = st ? [...st.visits].reverse() : [];
  const missing = l ? incompleteLocation(l, D.contacts) : [];
  const map = l ? mapsHref(l) : null;
  // Reference price: the 90-minute list price, else the last fee paid for 90 minutes (long press: the whole list)
  const last90 = st?.visits.filter(v => v.duration === 90 && v.fee != null).pop()?.fee ?? null;
  const ref = l?.prices?.[90] ?? last90;
  let prices = $state(false);
  // Address: small light labels (số, ngách, ngõ, phố) and the values; place markers are stored and searchable, not shown (Olivier, 12 Dec)
  const addr = l ? [l.house && ['số', l.house], l.ngach && ['ngách', l.ngach], l.ngo && ['ngõ', l.ngo], l.street && [l.streetType || '', l.street], l.ward && ['', l.ward], l.district && ['', l.district]].filter(Boolean) : [];
  const up = (x, a) => x != null && a != null && x > a;
  const W = P?.staff;
  const nm = x => empName(D.empMap.get(x.id));
  const sinceColour = st?.gapMean != null && st.since > st.gapMean ? 'var(--b-AF8989)' : 'var(--b-8AB291)';
</script>

{#if l && P}
<div class="prof">
  <div class="box b1">
    <div class="top"><button aria-label="Back" style:color="var(--f-F4F1F1)" onclick={onBack}><svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M23 11H2M11 1 1 11l10 10" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><BackLabel /></button>
      {#if !l.archived}<button class="logc" aria-label="Log a visit" onclick={() => onLog(logPrefill)}><svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.3" fill="none" stroke="var(--f-F4F1F1)" stroke-width="1.4"/><path d="M14 8.5v11M8.5 14h11" stroke="var(--f-F4F1F1)" stroke-width="1.4"/></svg></button>{:else}<span></span>{/if}
      <button aria-label="Edit" onclick={() => onEdit(l.id)}><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17l1-4 9-9 3 3-9 9-4 1zM12 19h7" fill="none" stroke="var(--f-F4F1F1)" stroke-width="1.4"/></svg></button></div>
    <div class="idl"><span>LOC</span><span>{l.id.replace(/^LOC-/, '')}</span>{#if missing.length}<span class="miss">missing: {missing.join(' · ')}</span>{/if}</div>
    <!-- Header (Location Mock-ups_03, Section 1): names right-aligned on one invisible line, a column kept for the map icon -->
    <div class="hd">
      <span class="pre">{l.prefix || ''}</span><span></span>
      <span class="dn">{l.displayName}</span>
      {#if map}<a class="map" href={map} target="_blank" rel="noopener" aria-label="Open in Google Maps"><svg width="26" height="30" viewBox="0 0 26 30" aria-hidden="true"><path d="M13 23s7.5-6.6 7.5-12.7a7.5 7.5 0 1 0-15 0C5.5 16.4 13 23 13 23z" fill="none" stroke="var(--f-C2A8AB)" stroke-width="1.5"/><circle cx="13" cy="10.5" r="2.8" fill="none" stroke="var(--f-C2A8AB)" stroke-width="1.5"/><path d="M7.5 21.5C4.3 22.3 2.5 23.5 2.5 24.8c0 2.2 4.7 3.9 10.5 3.9s10.5-1.7 10.5-3.9c0-1.3-1.8-2.5-5-3.3" fill="none" stroke="var(--f-C2A8AB)" stroke-width="1.5"/></svg></a>{:else}<span></span>{/if}
    </div>
    <div class="ad">
      <span class="pl">FEE 90P</span><span class="fn">{l.fullName || ''}</span><span class="kd">{l.kind || ''}</span>
      <button class="price" use:longPress={() => (prices = !prices)} aria-label="Reference price, hold for the price list">{ref != null ? k(ref) + 'k' : '–'}</button>
      <span class="addr copy">{#each addr as [p, x], i}{#if p}<small>{p}</small>{' '}{/if}{x}{i < addr.length - 1 ? ', ' : ''}{/each}{#if !addr.length && l.addressText}{l.addressText}{/if}</span>
      <span class="city">{l.city || ''}</span>
    </div>
    {#if prices}<div class="plist">{#each S.durations as d}<span><i>{d}p</i> {l.prices?.[d] != null ? k(l.prices[d]) + 'k' : '–'}</span>{/each}</div>{/if}
    {#if l.notes}<div class="notes copy">{l.notes}</div>{/if}
    <!-- Mirrors the employee: the picture first, under the price column; contacts right-aligned (Location Mock-ups_03) -->
    <div class="contact">
      <div class="pic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 22 22"><path d="M11 3v16M3 11h16" stroke="var(--f-FFFFFF)" stroke-width="1.6"/></svg></div>
      <div class="cl">
        <div class="icons">
          <button class="ic addc" aria-label="Add contact" onclick={() => onEdit(l.id)}><svg width="14" height="14" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="var(--f-EFEAEA)" stroke-width="1.6"/></svg></button>
          {#each C.icons as c}<a class="ic" href={contactHref(c)} target="_blank" rel="noopener" aria-label={c.type === 'Zalo' ? 'Open Zalo profile' : c.type === 'Phone' ? 'Call' : 'Open Facebook profile'}><img src={ICONS.location[c.type]} alt="" /></a>{/each}
        </div>
        {#if C.phone}<div class="ph"><span class="pn copy">{phoneText(C.phone.value)}</span><span class="lb">Phone</span></div>
        {:else if via}<div class="ph"><span class="lb">Via</span><button class="via" class:empv={via.e} onclick={() => onOpenProfile(via.e ? { type: 'employee', id: via.e.id } : { type: 'location', id: via.l.id })}>{via.e ? empName(via.e) : via.l.displayName}</button></div>{/if}
        {#if l.website}<div class="web copy">{l.website}</div>{/if}
      </div>
    </div>
  </div>

  <div class="box b2">
    <div class="cards">
      <ScoreCard label="Rating" pre={l.prefix || ''} x={st.ratingMean} xs={st.visits.map(v => v.rating)} family="location" kind="rating" up={up(st.ratingMean, A.rating)} />
      <ScoreCard label="Value" pre={l.prefix || ''} x={st.valueMean} xs={st.visits.map(v => v.value)} family="location" kind="value" note={st.nValue ? `${st.fairCount} of ${st.nValue} at 6+` : ''} up={up(st.valueMean, A.value)} />
    </div>
    {#if P.generosity}
      <button class="gen tap" onclick={() => gl('generosity')}><div class="gl"><div class="lb">Generosity</div><div class="gn" class:grey={!P.generosity.label}>{P.generosity.label || P.generosity.single}</div></div>
        <div class="gt">{P.generosity.label ? P.generosity.text : 'One visit with a tip: its tag only.'}</div></button>
    {/if}
    {#if st.avgSpent != null}
      <div class="spent"><span>AVG SPENT <b class="b20">{k(st.avgSpent)}k</b></span><span>FEE <b>{k(st.avgFee)}k</b> · TIP <b>{k(st.avgTip)}k</b></span><span>TIP vs fair <b>{signedK(st.tipVsFair)}</b></span></div>
    {/if}
    {#if W}
      <div class="sth"><span>STAFF TO WATCH</span><i></i></div>
      <div class="two">
        {#if W.anchor}<div><div class="tl">THE ANCHOR</div><button class="who" use:holdGloss={() => roleCard('anchor', 'The Anchor', W.anchor)} onclick={() => onOpenProfile({ type: 'employee', id: W.anchor.id })}><span class="ci" style="background:{ptone('location', 'value', W.anchor.value)}">{fmt1(W.anchor.value)}</span><span><span class="en">{nm(W.anchor)}</span><br /><span class="sm">{W.anchor.n} of {st.n} visits · {Math.round(W.anchor.share * 100)}%</span></span></button></div>{/if}
        {#if W.mvp}<div><div class="tl">MVP</div><button class="who" use:holdGloss={() => roleCard('mvp', 'MVP', W.mvp)} onclick={() => onOpenProfile({ type: 'employee', id: W.mvp.id })}><span class="ci" style="background:{ptone('location', 'value', W.mvp.value)}">{fmt1(W.mvp.value)}</span><span><span class="en">{nm(W.mvp)}</span><br /><span class="sm">value · {W.mvp.n} visits</span></span></button></div>{/if}
        {#if W.wvp}<div><div class="tl">WVP</div><button class="who" use:holdGloss={() => roleCard('wvp', 'WVP', W.wvp)} onclick={() => onOpenProfile({ type: 'employee', id: W.wvp.id })}><span class="ci" style="background:{ptone('location', 'value', W.wvp.value)}">{fmt1(W.wvp.value)}</span><span><span class="en">{nm(W.wvp)}</span><br /><span class="sm">rated {fmt1(W.wvp.rating)} · value</span></span></button></div>{/if}
        {#if W.warning}<div><div class="tl warn">WARNING</div><button class="who" use:holdGloss={() => roleCard('warning', 'Warning', W.warning)} onclick={() => onOpenProfile({ type: 'employee', id: W.warning.id })}><span class="ci" style="background:{ptone('location', 'rating', W.warning.rating)}">{fmt1(W.warning.rating)}</span><span><span class="en">{nm(W.warning)}</span><br /><span class="sm">rating · value {fmt1(W.warning.value)}</span></span></button></div>{/if}
      </div>
      {#if W.top.length}
        <div class="tl" style="margin-top:14px">TOP PERFORMERS</div>
        <div class="top3">
          <button class="who first" use:holdGloss={() => roleCard('top', 'Top performers', W.top[0])} onclick={() => onOpenProfile({ type: 'employee', id: W.top[0].id })}><span class="rk">1</span><span class="ci big" style="background:{ptone('location', 'rating', W.top[0].rating)}">{fmt1(W.top[0].rating)}</span>
            <span class="lh"><span class="en">{nm(W.top[0])}</span><br /><span class="sm">value {fmt1(W.top[0].value)} · <span class="o">Ome {fmt1(W.top[0].ome)}</span> · <span class="h">Ohim {fmt1(W.top[0].ohim)}</span></span></span></button>
          <div class="rest">{#each W.top.slice(1) as t, i}<button class="who" use:holdGloss={() => roleCard('top', 'Top performers', t)} onclick={() => onOpenProfile({ type: 'employee', id: t.id })}><span class="rk">{i + 2}</span><span class="ci sm32" style="background:{ptone('location', 'rating', t.rating)}">{fmt1(t.rating)}</span><span class="en16">{nm(t)}</span></button>{/each}</div>
        </div>
      {/if}
    {/if}
  </div>

  <div class="box b3">
    {#if st.n}
    <div class="cells">
      <div><div class="pillh">CONSISTENCY</div>
        <div class="cell">
          <span class="circ" style="left:calc(50% - 20px);top:6px;background:{ptone('location', 'value', st.valueMax)}">{fmt1(st.valueMax)}</span>
          <span class="circ" style="left:calc(50% - 48px);top:40px;background:{ptone('location', 'rating', st.ratingMin)}">{fmt1(st.ratingMin)}</span>
          <span class="circ" style="left:calc(50% + 8px);top:40px;background:{ptone('location', 'rating', st.ratingMax)}">{fmt1(st.ratingMax)}</span>
          <span class="circ" style="left:calc(50% - 20px);top:74px;background:{ptone('location', 'value', st.valueMin)}">{fmt1(st.valueMin)}</span>
        </div>
        <button class="foot tap" onclick={() => gl('consistency')}>{#if P.consistency.sd != null}± {P.consistency.sd.toFixed(1)}<br />{/if}{P.consistency.label}</button></div>
      <div><div class="pillh">DIVERSITY</div>
        <div class="cell"><span class="cap1">unique staff</span>
          <span class="ring" style="left:4px;top:16px;background:var(--b-C2A8AB)">{P.diversity.unique}</span>
          <span class="ring" style="right:4px;top:56px;background:var(--b-55574F)">{st.n}</span><span class="cap2">total visits</span></div>
        <button class="foot tap" onclick={() => P.diversity.label && gl('diversity')}>{P.diversity.label || '–'}</button></div>
      <div><div class="pillh">RETENTION</div>
        <div class="cell"><span class="cap1">days since last</span>
          <span class="ring" style="left:4px;top:16px;background:{sinceColour}">{st.since}</span>
          {#if st.gapMean != null}<span class="ring" style="right:4px;top:56px;background:var(--b-55574F)">{Math.round(st.gapMean)}</span><span class="cap2">avg gap</span>{/if}</div>
        <button class="foot tap" onclick={() => P.retention && gl('retention')}>{P.retention}</button></div>
    </div>
    {/if}
    <div class="vlh">VISIT LOG</div>
    {#each visits as v (v.id)}
      <VisitRow {v} raw={D.rawById.get(v.id) || {}} family="location" name={v.employeeId ? empName(D.empMap.get(v.employeeId)) : 'Unknown'} rules={D.rules} bonusLevel={S.scoring.bonusLevel}
        avgRating={st.ratingMean} avgValue={st.valueMean} onOpen={onOpenVisit} />
    {:else}<div class="none">No visit yet.</div>{/each}
  </div>
</div>
{/if}

<style>
  .gen.tap { padding: 4px; border-radius: 16px; } .foot.tap { border-radius: 10px; }
  button.gen { width: 100%; text-align: left; } button.foot { width: 100%; }
  .prof { min-height: 100vh; background: var(--b-F2EDED); padding: 24px 0 calc(110px + var(--safe-b)); color: var(--f-161813); }
  .box { border-radius: 20px 20px 0 0; box-shadow: 0 -4px 14px rgba(0, 0, 0, 0.06); padding: 18px 16px 20px; position: relative; margin: 0 16px; }
  .b1 { background: var(--b-DDD7D8); padding-bottom: 30px; } .b2 { background: var(--b-E8DDDE); margin-top: -14px; } .b3 { background: var(--b-F4EDED); margin-top: -6px; border-radius: 20px; }
  .top { display: flex; justify-content: space-between; } .top button { width: 44px; height: 44px; display: flex; align-items: center; } .top button:first-child { width: auto; min-width: 44px; flex: 1; } .top > :last-child { flex: 1; display: flex; justify-content: flex-end; }
  .top .logc { justify-content: center; flex: none; }
  .lb { font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--f-666766); }
  .idl { display: grid; grid-template-columns: 76px auto 1fr; column-gap: 10px; border-bottom: 1px solid var(--l-EAE5E5); padding-bottom: 4px; font-size: 10px; color: var(--f-666766); letter-spacing: 0.05em; }
  .idl span:first-child { text-align: right; } .miss { text-align: right; color: var(--f-A0603A); letter-spacing: 0; }
  .hd { display: grid; grid-template-columns: 1fr 44px; column-gap: 10px; margin-top: 10px; align-items: center; }
  .pre { font-size: 18px; line-height: 16px; text-align: right; } .dn { font-size: 37px; line-height: 1.15; text-align: right; overflow-wrap: anywhere; }
  .map { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; }
  .ad { display: grid; grid-template-columns: 84px 1fr 44px; column-gap: 10px; row-gap: 3px; align-items: center; margin-top: 12px; }
  .pl { font-size: 8px; letter-spacing: 0.06em; color: var(--f-F4EDED); text-align: center; }
  .fn { font-size: 11px; font-weight: 300; color: var(--f-F4EDED); text-align: right; line-height: 16px; }
  .kd { font-size: 12px; color: var(--f-F4EDED); text-align: center; }
  .price { height: 30px; border-radius: 999px; border: 1.2px solid var(--l-C2A8AB); background: transparent; font-size: 16px; font-weight: 300; color: var(--f-8E5A63); }
  .addr { font-size: 11px; font-weight: 300; line-height: 1.35; color: var(--f-666766); text-align: right; } .addr small { font-size: 8.5px; font-weight: 300; }
  .city { font-size: 12px; color: var(--f-666766); text-align: center; }
  .plist { margin: 8px 0 0 0; justify-content: flex-end; display: flex; gap: 12px; font-size: 14px; color: var(--f-3E3C3A); } .plist i { font-style: normal; font-size: 9px; color: var(--f-8F8284); }
  .notes { margin: 12px 0 0 0; font-size: 11px; font-style: italic; font-weight: 300; color: var(--f-7D7375); line-height: 1.35; white-space: pre-line; }
  .contact { border-top: 1px solid var(--l-EAE5E5); margin-top: 14px; padding-top: 14px; display: flex; gap: 12px; align-items: flex-start; }
  .cl { flex: 1; min-width: 0; text-align: right; } .icons { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
  .ic { width: 46px; height: 46px; border-radius: 50%; display: flex; align-items: center; justify-content: center; } .ic img { width: 44px; height: 44px; } .ic.addc { flex: none; border: 1.5px solid var(--l-EFEAEA); }
  .ph { margin-top: 12px; display: flex; align-items: baseline; justify-content: flex-end; gap: 10px; } .ph .pn + .lb { width: 44px; text-align: center; } .pn { font-size: 22px; font-weight: 300; color: var(--f-666766); }
  .web { margin-top: 6px; font-size: 11px; color: var(--f-7D7375); overflow-wrap: anywhere; }
  .via { height: 30px; border-radius: 999px; padding: 0 14px; background: var(--b-C2A8AB); color: var(--f-FFFFFF); font-size: 15px; font-weight: 300; } .via.empv { background: var(--b-B9C49C); }
  .pic { width: 84px; height: 112px; border-radius: 14px; display: flex; align-items: center; justify-content: center; flex: none; background: var(--b-E8DDDE); }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .gen { display: grid; grid-template-columns: 132px 1fr; gap: 12px; margin-top: 16px; }
  .gl { background: var(--b-F6F1F1); border-radius: 14px; text-align: center; padding: 8px 6px; } .gn { font-size: 14px; margin-top: 7px; } .gn.grey { color: var(--f-9D9A96); }
  .gt { background: var(--b-DED2D3); padding: 8px 10px; font-size: 13px; line-height: 1.3; display: flex; align-items: center; }
  .spent { display: flex; justify-content: space-between; align-items: baseline; margin-top: 10px; font-size: 11px; color: var(--f-666766); }
  .spent b { font-size: 15px; font-weight: 400; color: var(--f-161813); } .spent .b20 { font-size: 20px; font-weight: 300; }
  .sth { display: flex; align-items: center; gap: 10px; margin-top: 20px; } .sth span { background: var(--b-F6F1F1); border-radius: 999px; padding: 6px 14px; font-size: 11px; letter-spacing: 0.07em; color: var(--f-555555); } .sth i { flex: 1; border-top: 1px solid var(--l-D9CBCC); }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 12px; }
  .tl { font-size: 10px; letter-spacing: 0.07em; color: var(--f-8F8284); } .tl.warn { color: var(--f-A0603A); }
  .who { display: flex; align-items: center; gap: 8px; margin-top: 6px; text-align: left; }
  .ci { width: 40px; height: 40px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 300; color: var(--f-FFFFFF); flex: none; }
  .ci.big { width: 52px; height: 52px; font-size: 20px; } .ci.sm32 { width: 32px; height: 32px; font-size: 13px; }
  .en { font-size: 18px; color: var(--f-6E7D4C); } .en16 { font-size: 16px; color: var(--f-6E7D4C); } .sm { font-size: 11px; color: var(--f-666766); } .o { color: var(--f-7E8AA5); } .h { color: var(--f-A37C9A); }
  .top3 { display: grid; grid-template-columns: 1.35fr 1fr; gap: 12px; margin-top: 6px; align-items: center; }
  .first { background: var(--b-F6F1F1); border-radius: 16px; padding: 8px; margin: 0; } .lh { line-height: 1.3; } .rk { font-size: 12px; color: var(--f-8F8284); width: 8px; }
  .rest { display: flex; flex-direction: column; gap: 6px; } .rest .who { margin: 0; }
  .cells { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .pillh { background: var(--b-EADFE0); border-radius: 999px; height: 24px; font-size: 11px; letter-spacing: 0.05em; color: var(--f-555555); display: flex; align-items: center; justify-content: center; }
  .cell { position: relative; height: 120px; }
  .circ { position: absolute; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; font-weight: 300; color: var(--f-FFFFFF); }
  .ring { position: absolute; width: 52px; height: 52px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 300; color: var(--f-FFFFFF); }
  .cap1 { position: absolute; left: 0; top: 2px; font-size: 9px; color: var(--f-666766); } .cap2 { position: absolute; right: 0; bottom: 0; font-size: 9px; color: var(--f-666766); }
  .foot { background: var(--b-EADFE0); text-align: center; font-size: 13px; color: var(--f-3E3F38); padding: 0 4px; margin-top: 8px; line-height: 1.2; min-height: 40px; display: flex; flex-direction: column; justify-content: center; }
  .vlh { font-size: 16px; color: var(--f-D6C9CB); letter-spacing: 0.04em; margin: 18px 0 8px; }
  .none { font-size: 13px; color: var(--f-9D9A96); }
</style>
