<script>
  import { swipeDown } from './swipe.js';
  import { sheetT, scrimT } from './motion.js';
  // Quick create: location (mock-up 5). Name and kind required; prefix cs unless x or h; GPS or pasted position/address.
  import { data } from './store.svelte.js';
  import { createLocation } from '../data/visits.js';
  import { similarNames, placesWithin, parseCoordinates } from '../engine/visit.js';
  import { splitAddress, formatAddress } from '../engine/address.js';
  let { name: initial = '', onDone, onUse, onCancel } = $props();

  const D = data();
  const kinds = D.settings.kinds.map(k => k.name);
  let name = $state(initial), kind = $state(null), prefix = $state('cs');
  let pos = $state(null), gpsMsg = $state(''), pasted = $state(''), busy = $state(false), dismissed = $state(false);

  const near = $derived(pos ? placesWithin(pos, D.locations, 50) : []);
  const same = $derived(similarNames(name, D.locations));
  const suggestion = $derived(!dismissed && (near[0] ? { l: near[0].l, why: `${Math.round(near[0].d)} m away` } : same[0] ? { l: same[0], why: 'same name' } : null));
  const coords = $derived(parseCoordinates(pasted));
  const link = $derived(/https?:\/\/\S+/.exec(pasted)?.[0] || null);
  const addr = $derived(!coords && !link && pasted.trim().length > 6 ? splitAddress(pasted) : null);
  const fields = $derived(addr ? [['house', addr.house], ['ngách', addr.ngach], ['ngõ', addr.ngo], [addr.streetType || 'street', addr.street], ['ward', addr.ward], ['district', addr.district], ['', addr.city]].filter(x => x[1]) : []);

  function gps() {
    gpsMsg = 'Locating…';
    if (!navigator.geolocation) { gpsMsg = 'No location on this device.'; return; }
    navigator.geolocation.getCurrentPosition(
      p => { pos = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), accuracy: Math.round(p.coords.accuracy) }; gpsMsg = ''; },
      e => { gpsMsg = e.code === 1 ? 'Location permission refused.' : 'Position not found.'; },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }
  async function create() {
    if (!name.trim() || !kind) return;
    busy = true;
    const p = pos || (coords ? { ...coords, accuracy: null } : null);
    const address = addr ? { house: addr.house, ngach: addr.ngach, ngo: addr.ngo, streetType: addr.streetType, street: addr.street, places: addr.places, ward: addr.ward, district: addr.district, city: addr.city } : null;
    const rec = await createLocation({ displayName: name, kind, prefix, lat: p?.lat ?? null, lng: p?.lng ?? null, accuracy: p?.accuracy ?? null,
      positionSource: pos ? 'gps' : coords ? 'pasted' : null, addressText: addr ? formatAddress(addr) : '', address, shortLinks: link ? [link] : [] });
    onDone(rec);
  }
</script>

<div class="scrim" in:scrimT out:scrimT onclick={onCancel} role="presentation"></div>
<div class="sheet" use:swipeDown={onCancel} in:sheetT out:sheetT>
  <div class="grab"></div>
  <div class="hd"><span>NEW LOCATION</span><button aria-label="Close" onclick={onCancel}><svg width="14" height="14" aria-hidden="true"><path d="m1 1 12 12M13 1 1 13" stroke="var(--f-8E5A63)" stroke-width="1.4"/></svg></button></div>

  <div class="fl">Name *</div>
  <input class="in name" bind:value={name} autocomplete="off" />
  {#if suggestion}
    <div class="hint"><span>Did you mean <b>{suggestion.l.displayName}</b>, {suggestion.why}?</span>
      <span class="hb"><button class="opt sm" onclick={() => onUse(suggestion.l)}>use {suggestion.l.displayName}</button><button class="opt sm" onclick={() => (dismissed = true)}>no, new</button></span></div>
  {/if}

  <div class="two">
    <div><div class="fl">Kind *</div><div class="opts">{#each kinds as k}<button class="opt" class:on={kind === k} onclick={() => (kind = k)}>{k}</button>{/each}</div></div>
    <div><div class="fl">Prefix</div><div class="opts">{#each ['cs', 'x', 'h'] as p}<button class="opt" class:on={prefix === p} onclick={() => (prefix = p)}>{p}</button>{/each}</div></div>
  </div>

  <div class="fl" style="margin-top:18px">Position</div>
  <button class="gps" onclick={gps}><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="var(--f-8E5A63)"/><circle cx="7" cy="7" r="1.8" fill="var(--b-8E5A63)"/></svg>Record my current location</button>
  {#if pos}<div class="note">Recorded {pos.lat}, {pos.lng} · <b>±{pos.accuracy} m</b></div>{:else if gpsMsg}<div class="note">{gpsMsg}</div>{/if}

  <div class="fl" style="margin-top:18px">Maps link, address or coordinates <span class="opt-l">(optional)</span></div>
  <input class="in small-in" bind:value={pasted} autocomplete="off" />
  {#if coords && !pos}<div class="note">Coordinates {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}</div>{/if}
  {#if link}<div class="note">Maps link kept</div>{/if}
  {#if fields.length}
    <div class="fcs">{#each fields as [k, val]}<span class="fc">{k ? k + ' ' : ''}{val}</span>{/each}</div>
    <div class="note">{formatAddress(addr)}</div>
  {/if}

  <div class="act">
    <button class="go" disabled={!name.trim() || !kind || busy} onclick={create}>create and use</button>
    <button class="cancel" onclick={onCancel}>cancel</button>
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: rgba(40, 30, 32, 0.18); z-index: 50; }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 51; max-height: 92vh; overflow-y: auto; background: color-mix(in srgb, var(--b-FFFFFF) 94%, transparent);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); border-radius: 24px 24px 0 0; box-shadow: 0 -8px 30px rgba(0, 0, 0, 0.12); padding: 10px 20px calc(24px + var(--safe-b)); }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--b-DDD3D5); margin: 0 auto; }
  .hd { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; font-size: 20px; letter-spacing: 0.03em; color: var(--f-8E5A63); }
  .hd button { width: 44px; height: 44px; display: flex; align-items: center; justify-content: flex-end; }
  .fl { font-size: 10px; letter-spacing: 0.07em; color: var(--f-8E5A63); text-transform: uppercase; margin-top: 8px; }
  .opt-l { text-transform: none; letter-spacing: 0; color: var(--f-666766); }
  .in { width: 100%; height: 40px; border: 0; border-bottom: 1.5px solid var(--l-E6D9DB); background: transparent; font-size: 17px; font-weight: 300; outline: none; }
  .in:focus { border-bottom-color: var(--l-8E5A63); }
  .in.name { font-size: 20px; font-weight: 500; }
  .small-in { font-size: 14px; }
  .hint { margin-top: 8px; background: var(--b-F6EDEE); border-radius: 12px; padding: 8px 10px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; font-size: 13px; color: var(--f-6E3F48); }
  .hint b { font-weight: 500; } .hb { display: flex; gap: 6px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; }
  .opts { display: flex; gap: 6px; margin-top: 8px; }
  .opt { height: 34px; border-radius: 999px; border: 1px solid var(--l-D9C4C7); background: var(--b-FFFFFF); color: var(--f-8E5A63); font-size: 14px; padding: 0 13px; }
  .opt.sm { height: 30px; padding: 0 10px; font-size: 12px; }
  .opt.on { background: var(--b-8E5A63); border-color: var(--l-8E5A63); color: var(--f-FFFFFF); }
  .gps { margin-top: 8px; width: 100%; height: 42px; border-radius: 999px; border: 1px solid var(--l-D9C4C7); background: var(--b-FFFFFF); color: var(--f-8E5A63); font-size: 14px; display: flex; align-items: center; justify-content: center; gap: 8px; }
  .note { font-size: 12px; color: var(--f-666766); margin-top: 6px; } .note b { font-weight: 500; }
  .fcs { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
  .fc { font-size: 10px; color: var(--f-666766); background: var(--b-F6F0F0); border-radius: 6px; padding: 2px 6px; }
  .act { display: flex; gap: 8px; margin-top: 22px; }
  .go { flex: 1; height: 44px; border-radius: 999px; background: var(--b-8E5A63); color: var(--f-FFFFFF); font-size: 16px; font-weight: 300; }
  .go:disabled { opacity: 0.45; }
  .cancel { width: 110px; height: 44px; border-radius: 999px; background: var(--b-FFFFFF); border: 1px solid var(--l-D9C4C7); color: var(--f-8E5A63); font-size: 15px; font-weight: 300; }
</style>
