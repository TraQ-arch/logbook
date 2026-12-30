<script>
  import { swipeDown } from './swipe.js';
  import { sheetT, scrimT } from './motion.js';
  // A place shared from Google Maps (mock-up 21). Nothing lands anywhere by itself: New location, New location for the
  // open visit, Update an existing location, or cancel. Maps sends only a name (title) and a short link (text).
  import { data, locName } from './store.svelte.js';
  import { parseCoordinates, nearbyDrafts } from '../engine/visit.js';
  import { matchesWords } from '../engine/everyday.js';
  let { shared, onNew, onUpdate, onCancel } = $props();

  const D = data(), S = D.settings;
  const link = ((shared.text || '') + ' ' + (shared.url || '')).match(/https?:\/\/\S+/)?.[0] || null;
  const t = (shared.title || '').trim();
  const coords = parseCoordinates(t) || parseCoordinates(shared.text || '');
  const name = !t || /^dropped pin$/i.test(t) || parseCoordinates(t) ? '' : t;
  const prefill = { displayName: name, shortLinks: link ? [link] : [], ...(coords ? { lat: coords.lat, lng: coords.lng, positionSource: 'pasted' } : {}) };
  // The open visit without a location (most recent draft close in time)
  const open = nearbyDrafts(D.visits, Date.now(), 12, S.timezone).find(v => !v.locationId) || null;
  // Closest names first for "Update an existing location"
  const score = l => { const words = name.split(/\s+/).filter(w => w.length > 1); return words.filter(w => matchesWords([l.displayName, l.fullName, l.aliases, l.mapsName].join(' '), w)).length; };
  const ranked = [...D.locations].sort((a, b) => score(b) - score(a) || a.displayName.localeCompare(b.displayName, 'vi'));
  let picking = $state(false), q = $state('');
  const list = $derived(q.trim() ? ranked.filter(l => matchesWords([l.displayName, l.fullName, l.aliases].join(' '), q)) : ranked.slice(0, 12));
  const dayLabel = v => (v.date ? new Date(v.date + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
</script>

<button class="dim" in:scrimT out:scrimT aria-label="Cancel" onclick={onCancel}></button>
<div class="sheet" use:swipeDown={onCancel} in:sheetT out:sheetT role="dialog" aria-label="Place received from Maps">
  <div class="grab"></div>
  <div class="lbl">PLACE RECEIVED FROM MAPS</div>
  <div class="nm">{name || (coords ? 'Dropped pin' : 'Place')}</div>
  <div class="sub">{link ? link.replace(/^https?:\/\//, '').slice(0, 26) + '…' : 'no link'} · {coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : 'no address sent · position from GPS or pasted coordinates'}</div>
  {#if !picking}
    <button class="big l" onclick={() => onNew(prefill, null)}><span class="pl">+</span>New location</button>
    {#if open}<button class="big l2" onclick={() => onNew(prefill, open.id)}><span class="pl">+</span>New location for the open visit<span class="w">{dayLabel(open)} {open.start || ''}</span></button>{/if}
    <button class="big g" onclick={() => (picking = true)}>Update an existing location{#if score(ranked[0])}<span class="w">closest: {locName(ranked[0])}</span>{/if}</button>
    <button class="cancel" onclick={onCancel}>cancel</button>
  {:else}
    <input class="in" placeholder="SEARCH LOCATIONS…" bind:value={q} autocomplete="off" />
    <div class="pick">{#each list as l}<button class="li" onclick={() => onUpdate(l.id, prefill)}>{locName(l)}{#if l.kind}<span class="kd">{l.kind}</span>{/if}</button>{/each}</div>
    <button class="cancel" onclick={() => (picking = false)}>back</button>
  {/if}
</div>

<style>
  .dim { position: fixed; inset: 0; background: rgba(40, 36, 32, 0.28); z-index: 40; }
  .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 41; border-radius: 24px 24px 0 0; background: color-mix(in srgb, var(--b-FAF9F7) 94%, transparent); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
    box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.14); padding: 10px 16px calc(24px + var(--safe-b)); max-height: 86vh; overflow-y: auto; }
  .grab { width: 40px; height: 4px; border-radius: 2px; background: var(--b-CFCAC6); margin: 0 auto 14px; }
  .lbl { font-size: 11px; letter-spacing: 0.1em; color: var(--f-666766); }
  .nm { font-size: 24px; color: var(--f-7E4C55); margin-top: 6px; } .sub { font-size: 11px; color: var(--f-8C8A93); margin: 4px 0 14px; }
  .big { width: 100%; min-height: 56px; border-radius: 18px; font-size: 17px; display: flex; align-items: center; gap: 12px; padding: 0 18px; margin-bottom: 10px; text-align: left; }
  .big.l { background: var(--b-E8DDDE); color: var(--f-7E4C55); } .big.l2 { background: var(--b-F1E9EA); color: var(--f-7E4C55); } .big.g { background: var(--b-FFFFFF); color: var(--f-3E3C3A); }
  .pl { font-size: 22px; font-weight: 300; } .w { margin-left: auto; font-size: 11px; color: var(--f-8C8A93); }
  .cancel { width: 100%; height: 44px; color: var(--f-8C8A93); font-size: 15px; }
  .in { width: 100%; height: 40px; border-radius: 999px; border: 1px solid var(--l-DFDAD6); background: var(--b-F7F5F3); padding: 0 14px; font-size: 14px; outline: none; }
  .pick { margin-top: 8px; max-height: 46vh; overflow-y: auto; }
  .li { width: 100%; text-align: left; height: 44px; border-bottom: 1px solid var(--l-ECE8E5); font-size: 16px; color: var(--f-7E4C55); display: flex; align-items: center; gap: 8px; }
  .kd { font-size: 10px; color: var(--f-8C8A93); }
</style>
