<script>
  // Quick Action Sheet (mock-up 19): tapping a person or place → Log a visit (pre-filled), Open profile, Zalo profile, call.
  import { data, locName } from './store.svelte.js';
  import { feeSuggestion } from '../engine/visit.js';
  import { profileRecommendedTip } from '../engine/formulas.js';
  import { ICONS, contactsOf, contactHref, ptone, k } from './profile.js';
  import { fmt1 } from './colors.js';
  let { item, onClose, onOpen, onLog } = $props();

  const D = data(), S = D.settings;
  const i = item, emp = i.type === 'employee';
  const C = contactsOf(D.contacts, i.type, i.id);
  const zalo = C.icons.find(c => c.type === 'Zalo'), phone = C.phone;
  const loc = emp ? i.loc : i.rec;
  const fee = loc ? feeSuggestion(loc, S.defaultDuration, D.visits) : null;
  const recTip = emp ? profileRecommendedTip(i.st.visits, S) : null;
  const ago = i.st.since == null ? null : i.st.since === 0 ? 'today' : i.st.since === 1 ? 'yesterday' : `${i.st.since} days ago`;
  const prefill = emp ? { employeeId: i.id, ...(loc && !loc.archived ? { locationId: loc.id } : {}) } : { locationId: i.id };
</script>

<div class="sheet" role="dialog" aria-label="Quick actions">
  <div class="grab"></div>
  <div class="qh">
    <span class="c" style="background:{ptone(i.type, 'rating', i.st.ratingMean)};color:{i.st.ratingMean != null ? '#fff' : '#9D9A96'}">{fmt1(i.st.ratingMean)}</span>
    <span class="hm"><span class="nm" class:e={emp} class:l={!emp}>{i.name}{#if i.ree?.active}{' '}<span class="ree">RÉESSAYER {i.ree.remaining}</span>{/if}</span>
      <span class="sub">{#if emp && loc}<span class="lc">{locName(loc)}</span>{' '}{/if}{#if i.kind}<span class="kd">{i.kind}</span>{/if}
        {' · '}{i.st.n ? `${i.st.n} visit${i.st.n > 1 ? 's' : ''}` : 'no visit'}{#if ago}{' · last ' + ago}{/if}{#if recTip != null}{' · rec. tip ' + k(recTip) + 'k'}{/if}</span></span>
  </div>
  {#if !i.retired}
    <button class="act log" class:le={emp} class:ll={!emp} onclick={() => onLog(prefill)}><span class="pl">+</span><span class="t">Log a visit</span>
      <span class="w">{#if emp && loc}with {locName(loc)}{/if}{#if fee}{emp && loc ? ' · ' : ''}{k(fee.fee)}k{/if}</span></button>
  {/if}
  <button class="act" onclick={onOpen}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5" r="3" fill="none" stroke="#3E3C3A" stroke-width="1.2"/><path d="M2 15c0-3.3 2.7-5 6-5s6 1.7 6 5" fill="none" stroke="#3E3C3A" stroke-width="1.2"/></svg><span class="t">Open profile</span></button>
  {#if zalo || phone}
    <div class="two">
      {#if zalo}<a class="act half" class:le={emp} class:ll={!emp} href={contactHref(zalo)} target="_blank" rel="noopener"><img src={ICONS[i.type].Zalo} alt="" /><span class="t">Zalo profile</span></a>{/if}
      {#if phone}<a class="act half" class:le={emp} class:ll={!emp} href={contactHref(phone)}><img src={ICONS[i.type].Phone} alt="" /><span class="t">call</span></a>{/if}
    </div>
  {/if}
</div>

<style>
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 31; border-radius: 24px 24px 0 0; background: rgba(250, 249, 247, 0.92); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
    box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.14); padding: 10px 16px calc(24px + var(--safe-b)); }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: #CFCAC6; margin: 0 auto 14px; }
  .qh { display: flex; gap: 12px; align-items: center; margin-bottom: 14px; }
  .c { width: 52px; height: 52px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 300; flex: none; }
  .hm { display: flex; flex-direction: column; min-width: 0; }
  .nm { font-size: 24px; line-height: 1.1; } .nm.e { color: #4E5C3C; } .nm.l { color: #7E4C55; }
  .ree { font-size: 11px; color: #7E9A3C; letter-spacing: 0.06em; }
  .sub { font-size: 11px; color: #666766; margin-top: 2px; } .lc { color: #9C7479; } .kd { font-size: 10px; color: #8C8A93; }
  .act { width: 100%; min-height: 56px; border-radius: 18px; background: #fff; display: flex; align-items: center; gap: 12px; padding: 0 18px; margin-bottom: 10px; color: #3E3C3A; text-decoration: none; }
  .act .t { font-size: 17px; } .act img { width: 28px; height: 28px; }
  .log.le { background: #E9EADD; } .log.ll { background: #E8DDDE; } .pl { font-size: 22px; font-weight: 300; }
  .w { margin-left: auto; font-size: 11px; color: #8C8A93; }
  .two { display: flex; gap: 10px; } .half { flex: 1; } .half.le { background: #E9EADD; } .half.ll { background: #E8DDDE; }
</style>
