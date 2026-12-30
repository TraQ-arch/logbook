<script>
  import { swipeDown } from './swipe.js';
  import { sheetT, scrimT } from './motion.js';
  // Quick create: employee (mock-up 6). Prefix (e by default) and display name required; the rest optional.
  import { data, empName } from './store.svelte.js';
  import { createEmployee } from '../data/visits.js';
  import { matches } from '../engine/everyday.js';
  import { steadySlider } from './slider.js';
  let { name: initial = '', onDone, onCancel } = $props();

  const D = data();
  let prefix = $state('e'), name = $state(initial), que = $state(''), birth = $state('');
  let sc = $state({ beau: null, size: null, tech: null }), feats = $state([]), more = $state(false), busy = $state(false);

  // Same display name already used: show who (usual place, visit count). No tag is suggested.
  const usual = id => {
    const n = new Map(); for (const v of D.visits) if (v.state === 'logged' && v.employeeId === id) n.set(v.locationId, (n.get(v.locationId) || 0) + 1);
    const top = [...n.entries()].sort((a, b) => b[1] - a[1])[0];
    return top ? D.locMap.get(top[0])?.displayName : null;
  };
  const base = s => s.replace(/\s*\(.*\)\s*$/, '').trim();
  const clash = $derived(name.trim() ? D.employees.filter(e => e.prefix === prefix && matches(base(e.displayName), base(name.trim())) && base(e.displayName).length === base(name.trim()).length) : []);
  const featureCount = new Map(); for (const e of D.employees) for (const f of e.features || []) featureCount.set(f, (featureCount.get(f) || 0) + 1);
  const words = [...D.features.map(f => f.word)].sort((a, b) => (featureCount.get(b) || 0) - (featureCount.get(a) || 0));
  const shown = $derived(more ? words : words.slice(0, 11));
  const toggle = w => (feats = feats.includes(w) ? feats.filter(x => x !== w) : [...feats, w]);

  // Steady sliders, same drag rule as the rating slider (Olivier, 12 Dec)
  const sliders = Object.fromEntries(['beau', 'size', 'tech'].map(k => [k, steadySlider(x => (sc[k] = Math.round(x * 50) / 10))]));
  async function create() {
    if (!name.trim() || !prefix) return;
    busy = true;
    const by = Number(birth);
    const rec = await createEmployee({ prefix, displayName: name, que: que.trim(), birthYear: by > 1900 && by < 2100 ? by : null, ...sc, features: feats });
    onDone(rec);
  }
</script>

<div class="scrim" in:scrimT out:scrimT onclick={onCancel} role="presentation"></div>
<div class="sheet" use:swipeDown={onCancel} in:sheetT out:sheetT>
  <div class="grab"></div>
  <div class="hd"><span>NEW EMPLOYEE</span><button aria-label="Close" onclick={onCancel}><svg width="14" height="14" aria-hidden="true"><path d="m1 1 12 12M13 1 1 13" stroke="var(--f-5E7350)" stroke-width="1.4"/></svg></button></div>

  <div class="fl">Prefix *</div>
  <div class="opts">{#each ['e', 'nv', 'b', 'x', 'a'] as p}<button class="opt" class:on={prefix === p} onclick={() => (prefix = p)}>{p}</button>{/each}</div>
  <div class="fl" style="margin-top:14px">Display name *</div>
  <input class="in name" bind:value={name} autocomplete="off" />
  {#if clash.length}
    <div class="hint">“{prefix} {base(name.trim())}” is already used:
      {#each clash as e, i}{i ? ', and ' : ' '}<b>{empName(e)}</b>{#if usual(e.id)}{' '}· {usual(e.id)}{/if} · {D.loggedCount(e.id)} visit{D.loggedCount(e.id) === 1 ? '' : 's'}{/each}. Add a tag.</div>
  {/if}

  <div class="two">
    <div><div class="fl">Quê <span class="opt-l">(optional)</span></div><input class="in" bind:value={que} placeholder="—" /></div>
    <div><div class="fl">Birth year <span class="opt-l">(optional)</span></div><input class="in" bind:value={birth} inputmode="numeric" placeholder="—" /></div>
  </div>

  <div class="fl" style="margin-top:16px">Beau · Size · Tech <span class="opt-l">(optional)</span></div>
  {#each [['beau', 'Beau'], ['size', 'Size'], ['tech', 'Tech']] as [k, label]}
    <div class="sl"><span>{label}</span>
      <div class="tr" role="slider" tabindex="0" aria-label={label} aria-valuemin="0" aria-valuemax="5" aria-valuenow={sc[k] ?? 0}
        {...sliders[k]}>
        {#if sc[k] !== null}<div class="fill" style="width:{sc[k] * 20}%"></div><div class="th" style="left:{sc[k] * 20}%"></div>{/if}
      </div>
      <button class="val" onclick={() => (sc[k] = null)} aria-label="Clear {label}">{sc[k] === null ? '–' : sc[k].toFixed(1)}</button>
    </div>
  {/each}

  <div class="fl" style="margin-top:16px">Features <span class="opt-l">(optional)</span></div>
  <div class="fts">
    {#each shown as w}<button class="ft" class:on={feats.includes(w)} onclick={() => toggle(w)}>{w}</button>{/each}
    {#if !more && words.length > 11}<button class="ft" onclick={() => (more = true)}>+ more</button>{/if}
  </div>

  <div class="act">
    <button class="go" disabled={!name.trim() || busy} onclick={create}>create and use</button>
    <button class="cancel" onclick={onCancel}>cancel</button>
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: rgba(30, 36, 24, 0.16); z-index: 50; }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 51; max-height: 92vh; overflow-y: auto; background: color-mix(in srgb, var(--b-FFFFFF) 94%, transparent);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); border-radius: 24px 24px 0 0; box-shadow: 0 -8px 30px rgba(0, 0, 0, 0.12); padding: 10px 20px calc(24px + var(--safe-b)); }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--b-D9DECD); margin: 0 auto; }
  .hd { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; font-size: 20px; letter-spacing: 0.03em; color: var(--f-5E7350); }
  .hd button { width: 44px; height: 44px; display: flex; align-items: center; justify-content: flex-end; }
  .fl { font-size: 10px; letter-spacing: 0.07em; color: var(--f-5E7350); text-transform: uppercase; margin-top: 6px; }
  .opt-l { text-transform: none; letter-spacing: 0; color: var(--f-666766); }
  .opts { display: flex; gap: 6px; margin-top: 8px; }
  .opt { height: 34px; border-radius: 999px; border: 1px solid var(--l-C9D2B6); background: var(--b-FFFFFF); color: var(--f-5E7350); font-size: 14px; padding: 0 13px; }
  .opt.on { background: var(--b-5E7350); border-color: var(--l-5E7350); color: var(--f-FFFFFF); }
  .in { width: 100%; height: 40px; border: 0; border-bottom: 1.5px solid var(--l-DDE3D0); background: transparent; font-size: 17px; font-weight: 300; outline: none; }
  .in:focus { border-bottom-color: var(--l-5E7350); }
  .in.name { font-size: 20px; font-weight: 500; }
  .hint { margin-top: 8px; background: var(--b-EEF1E5); border-radius: 12px; padding: 8px 10px; font-size: 13px; color: var(--f-46553A); line-height: 1.35; }
  .hint b { font-weight: 500; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 14px; }
  .sl { display: grid; grid-template-columns: 44px 1fr 34px; align-items: center; gap: 10px; margin-top: 4px; font-size: 13px; color: var(--f-5E7350); height: 36px; }
  .tr { height: 28px; position: relative; touch-action: pan-y; }
  .tr::before { content: ''; position: absolute; left: 0; right: 0; top: 12px; height: 4px; border-radius: 2px; background: var(--b-E4E8DA); }
  .fill { position: absolute; left: 0; top: 12px; height: 4px; background: var(--b-B9C49C); border-radius: 2px; }
  .th { position: absolute; top: 4px; width: 20px; height: 20px; margin-left: -10px; border-radius: 50%; background: var(--b-FFFFFF); box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25); }
  .val { text-align: right; color: var(--f-5E7350); font-size: 13px; }
  .fts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .ft { height: 28px; border-radius: 999px; border: 1px solid var(--l-C9D2B6); background: var(--b-FFFFFF); color: var(--f-5E7350); font-size: 13px; padding: 0 11px; }
  .ft.on { background: var(--b-5E7350); color: var(--f-FFFFFF); }
  .act { display: flex; gap: 8px; margin-top: 22px; }
  .go { flex: 1; height: 44px; border-radius: 999px; background: var(--b-5E7350); color: var(--f-FFFFFF); font-size: 16px; font-weight: 300; }
  .go:disabled { opacity: 0.45; }
  .cancel { width: 110px; height: 44px; border-radius: 999px; background: var(--b-FFFFFF); border: 1px solid var(--l-C9D2B6); color: var(--f-5E7350); font-size: 15px; font-weight: 300; }
</style>
