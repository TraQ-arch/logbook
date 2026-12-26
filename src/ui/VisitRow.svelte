<script>
  // One visit in a profile's visit log (Olivier's Mock-ups_03, section 3.2): five capsules of about
  // 44 · 40 · 70 · 70 · rest, 3 apart; rating and value on the profile gradients (underlined above the profile's average);
  // place or person with the date; fee – duration and tip; Ome / Ohim with their bonus codes and the visit notes.
  import { ptone, dmy, k, bonusText } from './profile.js';
  import { fmt1 } from './colors.js';
  let { v, raw, family, name, rules, bonusLevel, avgRating = null, avgValue = null, onOpen } = $props();
  const light = (x) => x != null && x >= 3;
  const om = $derived(bonusText(raw, 'Ome', v.omeBonus, rules, bonusLevel));
  const oh = $derived(bonusText(raw, 'Ohim', v.ohimBonus, rules, bonusLevel));
</script>

<button class="vr" onclick={() => onOpen(v.id)}>
  <span class="c1" class:up={avgRating != null && v.rating != null && v.rating > avgRating} style="background:{ptone(family, 'rating', v.rating)};color:{light(v.rating) ? 'var(--f-F9F9FA)' : 'var(--f-9D9A96)'}">{fmt1(v.rating)}</span>
  <span class="c2" class:up={avgValue != null && v.value != null && v.value > avgValue} style="background:{ptone(family, 'value', v.value)};color:{light(v.value) ? 'var(--f-F9F9FA)' : 'var(--f-9D9A96)'}">{fmt1(v.value)}</span>
  <span class="c3"><span class="nm" class:emp={family === 'location'} class:loc={family === 'employee'}>{name || '—'}</span><span class="dt">{dmy(v.date)}</span></span>
  <span class="c4"><span><i>FEE</i> {k(v.fee)}k – {v.duration ?? '–'}p</span><span><i>TIP</i> {k(v.tip)}k</span></span>
  <span class="c5">
    <span class="sc"><b class="o">{fmt1(v.ome)}</b><small class="o">{om}</small><b class="h">{fmt1(v.ohim)}</b><small class="h">{oh}</small></span>
    {#if raw.notes}<span class="nt">{raw.notes}</span>{/if}
  </span>
</button>

<style>
  .vr { display: grid; grid-template-columns: 44px 40px 70px 70px 1fr; column-gap: 3px; width: 100%; min-height: 40px; margin-bottom: 8px; text-align: left; padding: 0; }
  .vr > span { border-radius: 3px; display: flex; flex-direction: column; justify-content: center; min-width: 0; }
  .c1 { border-radius: 20px 3px 3px 20px !important; align-items: center; font-size: 16px; font-weight: 300; }
  .c2 { align-items: center; font-size: 12px; font-weight: 300; }
  .up { text-decoration: underline; text-decoration-thickness: 0.75px; text-underline-offset: 3px; }
  .c3 { background: var(--b-F9F9FA); padding: 0 5px; font-weight: 300; color: var(--f-666766); }
  .nm { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nm.loc { color: var(--f-9C7479); } .nm.emp { color: var(--f-6E7D4C); }
  .dt { font-size: 9px; margin-top: 1px; }
  .c4 { background: var(--b-DBDFD8); padding: 0 5px; font-size: 9px; font-weight: 300; color: var(--f-666766); line-height: 1.45; white-space: nowrap; }
  .c4 i { font-style: normal; font-size: 7px; letter-spacing: 0.04em; }
  .c5 { background: var(--b-F9F9FA); padding: 2px 7px; border-radius: 3px 14px 14px 3px !important; }
  .sc { display: grid; grid-template-columns: auto 1fr auto 1fr; column-gap: 3px; align-items: baseline; }
  .sc b { font-weight: 400; font-size: 12px; } .sc small { font-size: 6px; line-height: 1.05; white-space: normal; }
  .o { color: var(--f-7D8AA4); } .h { color: var(--f-A27B99); }
  .nt { font-size: 6px; color: var(--f-868686); line-height: 1.25; margin-top: 2px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
</style>
