<script>
  import { swipeDown } from './swipe.js';
  // Glossary card (artboards 41–45): a sheet over the page. The figure in its circle · what to do (tinted) · LATELY ·
  // the pictures (engine/cards.js, drawn by Viz) · "all the numbers", folded: what it is, the formula and its parts for this
  // case (invisible table), where it sits · a line to Settings › Glossary.
  import Viz from './Viz.svelte';
  import { TONE } from './tones.js';
  import { gloss, closeGloss } from './glossary.svelte.js';
  import { data } from './store.svelte.js';
  import { liveFigures } from '../engine/live.js';
  import { fullVisitCard } from '../engine/glossary.js';
  import { sheetT, scrimT } from './motion.js';
  let { onSettingsGlossary = () => {} } = $props();

  const card = $derived.by(() => {
    const o = gloss.open; if (!o) return null;
    if (o.card) return o.card;
    const D = data(); if (!D) return null;
    if (o.visitId) {
      const v = D.visits.find(x => x.id === o.visitId); if (!v) return null;
      const F = o.F || liveFigures(v, { ...D.ctx, enriched: D.enriched });
      return fullVisitCard(o.key, v, F, { settings: D.settings, enriched: D.enriched, empMap: D.empMap });
    }
    return null;
  });
  const V = $derived(card?.vis || null);
  let all = $state(false);
  $effect(() => { gloss.open; all = false; });
  const lead = $derived(card ? (card.todo || card.vis?.lead || card.rule || card.what) : '');
  // Capitals, but "345k" and the kinds keep their own case
  const caps = (t, keep) => t.split(' ').map(w => (/^\d+k$/.test(w) || w === keep ? w : w.toUpperCase())).join(' ');
  const pos = (R, x) => Math.max(0, Math.min(100, ((x - R.min) / (R.max - R.min || 1)) * 100));
</script>

{#if card}
  <button class="dim" aria-label="Close" in:scrimT out:scrimT onclick={closeGloss}></button>
  <div class="sheet" use:swipeDown={{ close: closeGloss, body: true }} role="dialog" aria-label="Glossary: {card.title}" in:sheetT out:sheetT>
    <div class="gz"><div class="grab"></div></div>
    <div class="hd">
      <div><div class="ti">{V?.title || card.title}</div><div class="su">{V?.sub || 'Glossary'}</div></div>
      {#if V?.figure || card.figure}{@const fg = String(V?.figure || card.figure)}<div class="fig" class:sm={fg.length > 4} style:background={TONE[V?.tone || 'off'][0]}>{fg}</div>{/if}
    </div>
    {#if lead}<div class="todo">{lead}</div>{/if}
    {#if V?.lately}<div class="late"><span>LATELY</span><span>{V.lately}</span></div>{/if}
    {#each V?.secs || [] as s}<div class="part"><div class="lb nt">{caps(s.t, s.keep)}</div><div class="vz"><Viz {s} /></div>{#if s.rule && card.rule}<div class="f rule">{card.rule}</div>{/if}</div>{/each}
    {#if (card.what && card.what !== lead) || card.formula || card.inputs?.length || card.range}<button class="more" aria-expanded={all} onclick={() => (all = !all)}>{all ? 'fewer numbers' : 'all the numbers ›'}</button>{/if}
    {#if all}
    {#if card.what && card.what !== lead}<div class="part"><div class="lb">What it is</div><div class="f">{card.what}</div>{#if card.rule && !V?.secs?.some(s => s.rule)}<div class="f rule">{card.rule}</div>{/if}</div>{/if}

    {#if card.formula || card.cols?.length || card.inputs?.length}
    <div class="part">
      <div class="lb">How it is made · this case</div>
      {#if card.formula}<div class="fm"><span class="ft">{card.formula.text}</span><span class="fc">{card.formula.calc}{card.formula.calc ? ' = ' : ''}<b>{card.formula.result}</b></span></div>{/if}
      {#each card.cols || [] as row}
        <div class="cols" style:grid-template-columns="repeat({row.length}, minmax(0, 1fr))">
          {#each row as c}<div class="cell"><div class="ct"><b>{c.name}</b> {c.sub}</div>{#if c.f}<div class="cf">{c.f}</div>{/if}{#if c.calc}<div class="cw">{c.calc}</div>{/if}<div class="cv">{c.val}</div></div>{/each}
        </div>
      {/each}
      {#if card.inputs?.length}<div class="ins">{#each card.inputs as i}<div class="in"><span>{i.label}{i.effect ? ' ' + i.effect : ''}</span><b>{i.vals}</b></div>{/each}</div>{/if}
    </div>
    {/if}

    {#if card.range}
    {@const R = card.range}
    <div class="part">
      <div class="lb">Where it sits · your figures</div>
      <div class="bar">
        <div class="seg lo" style:width="{pos(R, R.p10)}%">lowest 10%</div>
        <div class="seg mid" style:width="{pos(R, R.p90) - pos(R, R.p10)}%">80%</div>
        <div class="seg hi" style:width="{100 - pos(R, R.p90)}%">top 10%</div>
        <span class="med" style:left="{pos(R, R.med)}%"></span>
        {#if R.fair != null}<span class="fair" style:left="{pos(R, R.fair)}%"></span>{/if}
        <span class="ring" style:left="{pos(R, R.at)}%"></span>
      </div>
      <div class="ax"><span style:left="0">{R.fmt(R.min)}</span><span class="m" style:left="{pos(R, R.med)}%">median {R.fmt(R.med)}</span><span class="r" style:left="100%">{R.fmt(R.max)}</span></div>
      <div class="at">this case {R.fmt(R.at)}{#if R.fair != null} · fair {R.fmt(R.fair)}{/if}</div>
    </div>
    {/if}

    {/if}
    <button class="link" onclick={() => { closeGloss(); onSettingsGlossary(); }}>formula and constants · Settings › Glossary ›</button>
  </div>
{/if}

<style>
  .dim { position: fixed; inset: 0; z-index: 50; background: rgba(40, 36, 32, 0.3); }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; max-height: 86vh; overflow-y: auto; z-index: 51; border-radius: 24px 24px 0 0;
    background: var(--sheet, color-mix(in srgb, var(--b-FAF9F7) 97%, transparent)); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
    box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.14); padding: 10px 18px calc(28px + var(--safe-b)); color: var(--text); }
  .gz { position: sticky; top: -10px; z-index: 2; margin: -10px -18px 0; padding: 10px 0 14px; background: var(--b-FAF9F7); border-radius: 24px 24px 0 0; touch-action: none; } .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--b-CFCAC6); margin: 0 auto; }
  .lb { font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--f-8C8A93); }
  .lb.nt { text-transform: none; }
  .hd { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .ti { font-size: 26px; font-weight: 300; letter-spacing: 0.04em; text-transform: uppercase; color: var(--f-3E3C3A); line-height: 1.15; } .su { font-size: 14px; color: var(--f-6B6864); margin-top: 2px; }
  .fig { flex: none; min-width: 68px; height: 68px; padding: 0 10px; border-radius: 34px; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 300; color: var(--f-26281F); white-space: nowrap; } .fig.sm { font-size: 22px; }
  .part { padding: 14px 0; border-top: 1px solid var(--l-E6E1DD); margin-top: 14px; }
  .part + .part { margin-top: 0; }
  .f { font-size: 14px; line-height: 1.45; color: var(--f-3E3C3A); margin-top: 4px; } .rule { color: var(--f-666766); }
  .fm { margin-top: 8px; background: var(--b-F1EDE2); border-radius: 14px; padding: 10px 12px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 10px; }
  .ft { font-size: 16px; font-weight: 300; color: var(--f-3E3C3A); } .fc { font-size: 13px; color: var(--f-666766); } .fc b { font-weight: 500; color: var(--f-161813); }
  .cols { display: grid; gap: 6px; margin-top: 6px; }
  .cell { background: var(--b-F6F3EC); border-radius: 12px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .ct { font-size: 11px; color: var(--f-666766); } .ct b { font-weight: 500; font-size: 13px; color: var(--f-3E3C3A); margin-right: 3px; }
  .cf { font-size: 12px; color: var(--f-3E3C3A); } .cw { font-size: 11px; color: var(--f-8C8A93); } .cv { font-size: 22px; font-weight: 300; color: var(--f-161813); margin-top: 2px; }
  .ins { margin-top: 8px; } .in { display: grid; grid-template-columns: 1fr auto; gap: 8px; font-size: 13px; color: var(--f-666766); padding: 2px 0; } .in b { font-weight: 400; color: var(--f-161813); }
  .bar { position: relative; display: flex; gap: 3px; height: 26px; margin-top: 10px; }
  .seg { display: flex; align-items: center; justify-content: center; font-size: 10px; color: var(--f-5F5C59); border-radius: 4px; overflow: hidden; white-space: nowrap; min-width: 0; }
  .lo { background: var(--b-E8E1D6); border-radius: 13px 4px 4px 13px; } .mid { background: var(--b-D8CDB9); } .hi { background: var(--b-BDB094); border-radius: 4px 13px 13px 4px; color: var(--f-FFFFFF); }
  .med { position: absolute; top: 4px; width: 2px; height: 18px; margin-left: -1px; background: var(--b-5F5C59); }
  .fair { position: absolute; top: 0; width: 1px; height: 26px; background: repeating-linear-gradient(var(--b-8C8A93) 0 3px, transparent 3px 6px); }
  .ring { position: absolute; top: -3px; width: 12px; height: 32px; margin-left: -6px; border-radius: 6px; border: 2px solid var(--l-161813); }
  .ax { position: relative; height: 16px; font-size: 10px; color: var(--f-8C8A93); margin-top: 3px; }
  .ax span { position: absolute; white-space: nowrap; } .ax .m { transform: translateX(-50%); color: var(--f-3E3C3A); } .ax .r { transform: translateX(-100%); }
  .at { font-size: 11px; color: var(--f-3E3C3A); margin-top: 2px; }
  .todo { margin-top: 14px; background: var(--b-F1EAD2); border-radius: 14px; padding: 12px 14px; font-size: 17px; line-height: 1.35; color: var(--f-26281F); }
  .late { margin-top: 8px; background: var(--b-E9E6E1); border-radius: 14px; padding: 10px 14px; display: flex; gap: 10px; align-items: baseline; font-size: 15px; line-height: 1.35; color: var(--f-26281F); } .late span:first-child { flex: none; font-size: 11px; letter-spacing: 0.08em; color: var(--f-6B6864); }
  .vz { margin-top: 12px; } .more { display: block; margin: 4px 0 0 auto; min-height: 40px; font-size: 13px; color: var(--f-6B6864); padding: 0; }
  .link { margin-top: 14px; font-size: 12px; color: var(--f-8C8A93); padding: 0; min-height: 32px; }
</style>
