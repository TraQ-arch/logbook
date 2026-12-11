<script>
  // Location profile, edit mode (mock-up 15): white form, rose labels; cancel / save in the header.
  // Also used to create a location from Explore, from a place shared by Google Maps, and from the Incomplete page.
  import { data, load, empName, locName } from './store.svelte.js';
  import { saveLocation, blankLocation } from '../data/profiles.js';
  import { contactsOf, mapsHref } from './profile.js';
  import { splitAddress, formatAddress } from '../engine/address.js';
  import { parseCoordinates, similarNames, placesWithin } from '../engine/visit.js';
  import { parseMoney } from '../engine/everyday.js';
  import Dialog from './Dialog.svelte';
  import ContactsEditor from './ContactsEditor.svelte';
  let { id = null, prefill = null, onCancel, onSaved } = $props();

  const D = data(), S = D.settings;
  const orig = id ? D.locMap.get(id) : { ...blankLocation(), ...(prefill || {}) };
  let f = $state(JSON.parse(JSON.stringify(orig)));
  f.prices = f.prices || {};
  // Updating an existing place from a Maps share: the fields that would change are shown before saving
  const fromMaps = [];
  if (id && prefill) {
    const link = prefill.shortLinks?.[0];
    if (link && !(f.shortLinks || []).includes(link)) { f.shortLinks = [link, ...(f.shortLinks || [])]; fromMaps.push('short link added'); }
    if (Number.isFinite(prefill.lat) && (prefill.lat !== f.lat || prefill.lng !== f.lng)) fromMaps.push(`position ${Number.isFinite(f.lat) ? f.lat.toFixed(5) + ', ' + f.lng.toFixed(5) : 'none'} → ${prefill.lat.toFixed(5)}, ${prefill.lng.toFixed(5)}`);
    if (prefill.displayName && prefill.displayName !== f.mapsName) { fromMaps.push(`Maps name: ${prefill.displayName}`); f.mapsName = prefill.displayName; }
  }
  let contacts = $state(id ? contactsOf(D.contacts, 'location', id).all.map(c => ({ ...c })) : []);
  let pasted = $state(''), posText = $state(id && Number.isFinite(prefill?.lat) ? `${prefill.lat}, ${prefill.lng}` : Number.isFinite(f.lat) ? `${f.lat}, ${f.lng}` : ''), dialog = $state(null), busy = $state(false);
  let priceText = $state(Object.fromEntries(S.durations.map(d => [d, f.prices[d] != null ? String(Math.round(f.prices[d] / 1000)) : ''])));
  const original = JSON.stringify({ f, contacts, priceText, posText });
  const dirty = () => JSON.stringify({ f, contacts, priceText, posText }) !== original;

  // Paste an address → split into the fields (editable)
  function split() {
    const a = splitAddress(pasted);
    if (!a) return;
    for (const k of ['house', 'ngach', 'ngo', 'streetType', 'street', 'ward', 'district', 'city']) f[k] = a[k] || '';
    f.places = a.places || [];
    f.addressRaw = pasted.trim(); pasted = '';
  }
  const preview = $derived(formatAddress(f));
  // Position: pasted coordinates (decimal or degrees-minutes-seconds) or a Maps short link (kept to open the listing)
  const coords = $derived(parseCoordinates(posText));
  const isLink = $derived(/^https?:\/\//i.test(posText.trim()));
  const similar = $derived(f.displayName.trim().length > 1 ? similarNames(f.displayName, D.locations.filter(l => l.id !== f.id)) : []);
  const near = $derived(!f.id && coords ? placesWithin(coords, D.locations, 50) : []);
  const valid = $derived(!!f.displayName.trim() && !!f.kind);

  async function save() {
    if (!valid || busy) return;
    busy = true;
    const rec = { ...f };
    if (coords) { if (rec.lat !== coords.lat || rec.lng !== coords.lng) { rec.lat = coords.lat; rec.lng = coords.lng; rec.positionSource = 'pasted'; rec.accuracy = null; } }
    else if (!posText.trim()) { rec.lat = null; rec.lng = null; rec.accuracy = null; rec.positionSource = null; }
    if (isLink && !rec.shortLinks.includes(posText.trim())) rec.shortLinks = [posText.trim(), ...rec.shortLinks];
    rec.prices = Object.fromEntries(S.durations.map(d => [d, parseMoney(priceText[d])]));
    rec.addressText = formatAddress(rec) || rec.addressText;
    const saved = await saveLocation(rec, { contacts });
    await load();
    onSaved(saved.id);
  }
  function cancel() {
    if (!dirty()) return onCancel();
    dialog = { q: 'Leave without saving?', s: 'Your changes to this place will be lost.', buttons: [{ label: 'discard changes', kind: 'r', act: () => { dialog = null; onCancel(); } }, { label: 'keep editing', kind: 'g', act: () => (dialog = null) }] };
  }
  const check = $derived(coords ? `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}` : mapsHref(f));
</script>

<div class="ed loc">
  <div class="hdr"><button onclick={cancel}>cancel</button><span class="idt">{f.id ? f.id.replace('-', ' ') : 'NEW LOCATION'}</span><button class="sv" disabled={!valid || busy} onclick={save}>save</button></div>

  {#if fromMaps.length}<div class="maps">From Maps · {fromMaps.join(' · ')}</div>{/if}
  <div class="sec">IDENTITY</div>
  <div class="two">
    <div><div class="fl">PREFIX</div><div class="opts">{#each ['cs', 'h', 'x'] as p}<button class="opt" class:on={f.prefix === p} onclick={() => (f.prefix = p)}>{p}</button>{/each}</div></div>
    <div><div class="fl">KIND</div><div class="opts">{#each S.kinds as k}<button class="opt" class:on={f.kind === k.name} onclick={() => (f.kind = k.name)}>{k.name}</button>{/each}</div></div>
  </div>
  <label class="fld"><span class="fl">DISPLAY NAME</span><input class="in name" bind:value={f.displayName} autocomplete="off" /></label>
  {#if similar.length}<div class="hint">Similar: {similar.map(l => locName(l)).join(', ')}.</div>{/if}
  <label class="fld"><span class="fl">FULL NAME</span><input class="in" bind:value={f.fullName} autocomplete="off" /></label>
  <label class="fld"><span class="fl">ALIASES</span><input class="in" bind:value={f.aliases} placeholder="other names, comma separated" autocomplete="off" /></label>

  <div class="sec">ADDRESS</div>
  <label class="fld"><span class="fl">PASTE AN ADDRESS TO SPLIT IT</span><input class="in" bind:value={pasted} placeholder="số 52, ngõ 133, phố …" onchange={split} autocomplete="off" /></label>
  <div class="three">
    <label class="fld"><span class="fl">SỐ</span><input class="in" bind:value={f.house} /></label>
    <label class="fld"><span class="fl">NGÁCH</span><input class="in" bind:value={f.ngach} /></label>
    <label class="fld"><span class="fl">NGÕ</span><input class="in" bind:value={f.ngo} /></label>
  </div>
  <div class="st">
    <div><div class="fl" style="margin-top:12px">TYPE</div><div class="opts">{#each ['phố', 'đường'] as t}<button class="opt" class:on={f.streetType === t} onclick={() => (f.streetType = f.streetType === t ? '' : t)}>{t}</button>{/each}</div></div>
    <label class="fld"><span class="fl">STREET</span><input class="in" bind:value={f.street} /></label>
  </div>
  <div class="three">
    <label class="fld"><span class="fl">WARD</span><input class="in" bind:value={f.ward} /></label>
    <label class="fld"><span class="fl">DISTRICT</span><input class="in" bind:value={f.district} placeholder="–" /></label>
    <label class="fld"><span class="fl">CITY</span><input class="in" bind:value={f.city} /></label>
  </div>
  {#if preview}<div class="prev copy">{preview}</div>{/if}

  <div class="sec">POSITION</div>
  <label class="fld"><span class="fl">COORDINATES OR MAPS LINK</span><input class="in" bind:value={posText} placeholder="21.03455, 105.84912" autocomplete="off" /></label>
  <div class="pl">
    <span>{#if f.positionSource === 'gps' && f.accuracy && coords && coords.lat === f.lat}GPS ±{Math.round(f.accuracy)} m{:else if isLink}short link kept{:else if posText.trim() && !coords}not read as coordinates{:else if f.shortLinks?.length}short link kept · {f.shortLinks[0].replace(/^https?:\/\//, '').slice(0, 24)}…{/if}</span>
    {#if check}<a href={check} target="_blank" rel="noopener">Open in Maps to check</a>{/if}
  </div>
  {#if near.length}<div class="hint">Within 50 m: {near.map(x => `${locName(x.l)} (${Math.round(x.d)} m)`).join(', ')}.</div>{/if}

  <div class="sec">PRICES</div>
  <div class="four">{#each S.durations as d}<label class="fld"><span class="fl">{d}P</span><input class="in" bind:value={priceText[d]} inputmode="numeric" placeholder="–" /></label>{/each}</div>
  <div class="small">in k · empty: New Visit uses the last fee paid</div>

  <div class="sec">CONTACTS</div>
  <ContactsEditor bind:contacts family="location" />
  <label class="fld"><span class="fl">CONTACT VIA</span>
    <select class="in" value={f.contactVia ? f.contactVia.type + '|' + f.contactVia.id : ''} onchange={e => { const [type, cid] = e.target.value.split('|'); f.contactVia = cid ? { type, id: cid } : null; }}>
      <option value="">–</option>
      <optgroup label="Employees">{#each D.employees.filter(e => !e.retired).sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi')) as e}<option value={'employee|' + e.id}>{empName(e)}</option>{/each}</optgroup>
      <optgroup label="Locations">{#each D.locations.filter(l => l.id !== f.id).sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi')) as l}<option value={'location|' + l.id}>{locName(l)}</option>{/each}</optgroup>
    </select></label>
  <label class="fld"><span class="fl">WEBSITE</span><input class="in" bind:value={f.website} inputmode="url" autocomplete="off" /></label>

  <div class="sec">NOTES</div>
  <label class="fld"><textarea class="in" rows="3" bind:value={f.notes} placeholder="Notes"></textarea></label>
  <button class="sw" onclick={() => (f.archived = !f.archived)}><i class:on={f.archived}></i>Archived <small>(closed, moved)</small></button>
</div>
{#if dialog}<Dialog {...dialog} onClose={() => (dialog = null)} />{/if}

<style>
  .ed { --ink: #8E5A63; --pill: #9C7479; min-height: 100vh; background: #fff; padding: 0 16px calc(60px + var(--safe-b)); color: #161813; }
  .hdr { position: sticky; top: 0; z-index: 5; background: #fff; display: flex; justify-content: space-between; align-items: center; padding: 34px 0 10px; border-bottom: 1px solid #E5E5E0; }
  .hdr button { height: 40px; font-size: 16px; color: #666766; } .hdr .sv { color: var(--ink); font-weight: 500; } .hdr .sv:disabled { opacity: 0.35; }
  .idt { font-size: 12px; letter-spacing: 0.12em; color: var(--ink); }
  .sec { font-size: 13px; letter-spacing: 0.1em; color: var(--ink); margin: 26px 0 8px; }
  .fl { font-size: 10px; letter-spacing: 0.08em; color: var(--ink); display: block; }
  .fld { display: block; margin-top: 12px; min-width: 0; }
  .in { width: 100%; border: 0; border-bottom: 1px solid #DADAD4; padding: 6px 0; font-size: 17px; background: transparent; outline: none; border-radius: 0; }
  .in:focus { border-bottom: 2px solid var(--ink); }
  .in.name { font-size: 28px; } textarea.in { resize: vertical; font-size: 15px; } select.in { appearance: none; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; } .three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; } .four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .st { display: grid; grid-template-columns: auto 1fr; gap: 14px; }
  .opts { display: flex; gap: 6px; margin-top: 6px; flex-wrap: wrap; } .opts.col { flex-direction: column; align-items: flex-start; }
  .opt { min-width: 44px; height: 34px; border-radius: 999px; border: 1px solid #DADAD4; color: #666766; font-size: 15px; padding: 0 12px; }
  .opt.on { background: var(--pill); border-color: var(--pill); color: #fff; }
  .maps { margin-top: 14px; background: #F4EDED; border-radius: 10px; padding: 8px 10px; font-size: 12px; color: #8E5A63; }
  .hint { font-size: 12px; color: #A0603A; margin-top: 6px; line-height: 1.35; }
  .prev { margin-top: 12px; background: #F7F5F4; border-radius: 10px; padding: 8px 10px; font-size: 12px; color: #666766; }
  .pl { display: flex; justify-content: space-between; gap: 10px; margin-top: 8px; font-size: 12px; color: #666766; } .pl a { color: var(--ink); white-space: nowrap; }
  .small { font-size: 11px; color: #8C8A93; margin-top: 6px; }
  .sw { display: flex; align-items: center; gap: 10px; height: 44px; font-size: 16px; width: 100%; text-align: left; margin-top: 10px; }
  .sw i { width: 36px; height: 20px; border-radius: 999px; background: #E3E3DE; position: relative; flex: none; }
  .sw i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left 0.15s; }
  .sw i.on { background: var(--pill); } .sw i.on::after { left: 18px; } .sw small { font-size: 12px; color: #8C8A93; }
</style>
