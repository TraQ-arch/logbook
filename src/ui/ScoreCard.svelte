<script>
  // A score box of a profile: coloured on its gradient, big number, the 11 gradient squares and a range-and-dot plot.
  import { ptone, scale, rangePlot } from './profile.js';
  import { fmt1 } from './colors.js';
  let { label, pre = '', x, xs = [], family, kind, note = '', suffix = '', up = false } = $props();
  const plot = $derived(rangePlot(xs));
</script>

<div class="sc" style="background:{ptone(family, kind, x)}">
  <div class="scl"><span class="lb">{#if pre}<span class="pre">{pre}</span>{" "}{/if}{label}</span><span class="nt">{note}</span></div>
  <div class="big" class:up>{fmt1(x)}{#if suffix}<span class="sx">{suffix}</span>{/if}</div>
  <div class="sq">{#each scale(family, kind) as c}<span style="background:{c}"></span>{/each}</div>
  <div class="plot">{#if plot}<span class="bar" style="left:calc({plot.left}% - 3.5px);width:calc({plot.right - plot.left}% + 7px)"></span>{#each plot.dots as d}<span class="d" style="left:calc({d}% - 3.5px)"></span>{/each}{/if}</div>
</div>

<style>
  .sc { border-radius: 4px; padding: 10px 12px 0; color: var(--f-161813); position: relative; overflow: hidden; }
  .scl { display: flex; justify-content: space-between; align-items: baseline; height: 14px; }
  .lb { font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--f-3E3F38); }
  .pre { text-transform: none; letter-spacing: 0; font-size: 11px; }
  .nt { font-size: 10px; color: var(--f-5C5D56); }
  .big { font-family: 'Roboto Condensed', sans-serif; font-size: 40px; font-weight: 300; line-height: 1.15; height: 50px; white-space: nowrap; }
  .big.up { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 5px; }
  .sx { font-family: 'Roboto Condensed', sans-serif; font-size: 11px; font-weight: 400; margin-left: 4px; display: inline-block; text-decoration: none; }
  .sq { display: flex; gap: 2px; margin: 6px -12px 0; padding: 2.5px 0; }
  .sq span { flex: 1; height: 9px; }
  .plot { height: 18px; margin: 0 -12px; position: relative; }
  .d { width: 7px; height: 7px; border-radius: 50%; background: var(--b-26281F); position: absolute; top: 5.5px; }
  .bar { height: 7px; border-radius: 4px; background: var(--b-26281F); position: absolute; top: 5.5px; }
</style>
