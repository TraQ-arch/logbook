<script>
  // Employee profile, edit mode (mock-up 13): white form, green labels; cancel / save in the header.
  // Also used to create an employee from Explore (+ → Employee) and reached from the Incomplete page.
  import { data, load, empName, locName } from './store.svelte.js';
  import { saveEmployee, blankEmployee } from '../data/profiles.js';
  import { contactsOf } from './profile.js';
  import { matches } from '../engine/everyday.js';
  import Dialog from './Dialog.svelte';
  import ContactsEditor from './ContactsEditor.svelte';
  import ViaPicker from './ViaPicker.svelte';
  let { id = null, onCancel, onSaved } = $props();

  const D = data();
  const orig = id ? D.empMap.get(id) : blankEmployee();
  let f = $state(JSON.parse(JSON.stringify(orig)));
  f.knownSince = f.knownSince || { year: null, month: null };
  let contacts = $state(id ? contactsOf(D.contacts, 'employee', id).all.map(c => ({ ...c })) : []);
  const ree0 = id ? D.reessayer(id) : { active: false, remaining: 0 };
  let ree = $state(ree0.active);
  let more = $state(false), newWord = $state(''), newWords = $state([]), dialog = $state(null), busy = $state(false);
  const original = JSON.stringify({ f, contacts, ree });
  const dirty = () => JSON.stringify({ f, contacts, ree }) !== original;

  const count = new Map(); for (const e of D.employees) for (const w of e.features || []) count.set(w, (count.get(w) || 0) + 1);
  const vocab = $derived([...new Set([...D.features.map(x => x.word), ...newWords])].sort((a, b) => (f.features.includes(b) - f.features.includes(a)) || (count.get(b) || 0) - (count.get(a) || 0)));
  const shownWords = $derived(more ? vocab : vocab.slice(0, Math.max(9, f.features.length)));
  const toggle = w => (f.features = f.features.includes(w) ? f.features.filter(x => x !== w) : [...f.features, w]);
  function addWord() { const w = newWord.trim(); if (!w) return; if (!vocab.includes(w)) newWords = [...newWords, w]; if (!f.features.includes(w)) f.features = [...f.features, w]; newWord = ''; }
  const base = s => (s || '').replace(/\s*\(.*\)\s*$/, '').trim();
  const clash = $derived(f.displayName.trim() ? D.employees.filter(e => e.id !== f.id && e.prefix === f.prefix && matches(base(e.displayName), base(f.displayName)) && base(e.displayName).length === base(f.displayName).length) : []);
  const num = (x, lo, hi) => { const n = Number(String(x).trim()); return String(x).trim() && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
  const valid = $derived(!!f.displayName.trim() && !!f.prefix);
  // Beau / Size / Tech: tap-to-type numbers 0–5, one decimal (no slider; Olivier, 12 Dec). "3,7" reads as 3.7.
  const fmtT = x => (x == null ? '' : Number(x).toFixed(1));
  let traitText = $state({ beau: fmtT(f.beau), size: fmtT(f.size), tech: fmtT(f.tech) });
  function setTrait(k, t) {
    traitText[k] = t;
    const n = Number(t.replace(',', '.').trim());
    f[k] = t.trim() === '' || !Number.isFinite(n) ? null : Math.round(Math.max(0, Math.min(5, n)) * 10) / 10;
  }

  async function save() {
    if (!valid || busy) return;
    busy = true;
    const rec = { ...f, birthYear: num(f.birthYear, 1900, 2100), knownSince: num(f.knownSince.year, 1990, 2100) ? { year: num(f.knownSince.year, 1990, 2100), month: num(f.knownSince.month, 1, 12) } : null };
    for (const k of ['beau', 'size', 'tech']) rec[k] = rec[k] === null || rec[k] === '' ? null : Math.round(Number(rec[k]) * 10) / 10;
    const saved = await saveEmployee(rec, { contacts, newWords: newWords.filter(w => f.features.includes(w)), reessayer: ree !== ree0.active ? ree : undefined });
    await load();
    onSaved(saved.id);
  }
  function cancel() {
    if (!dirty()) return onCancel();
    dialog = { q: 'Leave without saving?', s: 'Your changes to this profile will be lost.', buttons: [{ label: 'discard changes', kind: 'r', act: () => { dialog = null; onCancel(); } }, { label: 'keep editing', kind: 'g', act: () => (dialog = null) }] };
  }
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
</script>

<div class="ed emp">
  <div class="hdr"><button onclick={cancel}>cancel</button><span class="idt">{f.id ? f.id.replace('-', ' ') : 'NEW EMPLOYEE'}</span><button class="sv" disabled={!valid || busy} onclick={save}>save</button></div>

  <div class="sec">IDENTITY</div>
  <div class="fl">PREFIX</div>
  <div class="opts">{#each ['e', 'nv', 'b', 'x', 'a'] as p}<button class="opt" class:on={f.prefix === p} onclick={() => (f.prefix = p)}>{p}</button>{/each}</div>
  <label class="fld"><span class="fl">DISPLAY NAME</span><input class="in name" bind:value={f.displayName} autocomplete="off" /></label>
  {#if clash.length}<div class="hint">“{f.prefix} {base(f.displayName)}” is already used: {#each clash as e, i}{i ? ', ' : ''}<b>{empName(e)}</b> · {D.loggedCount(e.id)} visit{D.loggedCount(e.id) === 1 ? '' : 's'}{/each}. Add a tag.</div>{/if}
  <label class="fld"><span class="fl">FULL NAME</span><input class="in" bind:value={f.fullName} autocomplete="off" /></label>
  <div class="two">
    <label class="fld"><span class="fl">BIRTH YEAR</span><input class="in" bind:value={f.birthYear} inputmode="numeric" placeholder="–" /></label>
    <label class="fld"><span class="fl">QUÊ</span><input class="in" bind:value={f.que} placeholder="–" /></label>
  </div>
  <div class="two">
    <label class="fld"><span class="fl">KNOWN SINCE · YEAR</span><input class="in" bind:value={f.knownSince.year} inputmode="numeric" placeholder="–" /></label>
    <label class="fld"><span class="fl">MONTH (OPTIONAL)</span><select class="in" bind:value={f.knownSince.month}><option value={null}>–</option>{#each months as m, i}<option value={i + 1}>{m}</option>{/each}</select></label>
  </div>

  <div class="sec">TRAITS</div>
  {#each [['beau', 'BEAU', 'beauNotes'], ['size', 'SIZE', 'sizeNotes'], ['tech', 'TECH', 'techNotes']] as [k, label, n]}
    <div class="trait">
      <span class="fl">{label}</span>
      <input class="in tnum" inputmode="decimal" placeholder="–" aria-label={label} value={traitText[k]} oninput={e => setTrait(k, e.target.value)} onblur={() => (traitText[k] = f[k] == null ? '' : Number(f[k]).toFixed(1))} />
      <span class="tr5">0–5</span>
    </div>
    <label class="fld note"><span class="fl">{label} NOTE</span><input class="in" bind:value={f[n]} /></label>
  {/each}
  <div class="fl" style="margin-top:12px">FEATURES</div>
  <div class="chips">{#each shownWords as w}<button class="chip" class:on={f.features.includes(w)} onclick={() => toggle(w)}>{w}</button>{/each}
    {#if !more && vocab.length > shownWords.length}<button class="chip" onclick={() => (more = true)}>+ more</button>{/if}</div>
  <div class="addw"><input class="in" placeholder="+ add a new word" bind:value={newWord} onkeydown={e => e.key === 'Enter' && addWord()} />{#if newWord.trim()}<button class="chip on" onclick={addWord}>add</button>{/if}</div>

  <div class="sec">NOTES</div>
  <label class="fld"><span class="fl">INDIVIDUAL NOTES</span><textarea class="in" rows="2" bind:value={f.notes}></textarea></label>
  <label class="fld"><span class="fl">ADDITIONAL NOTES</span><textarea class="in" rows="3" bind:value={f.additionalNotes}></textarea></label>

  <div class="sec">STATUS</div>
  <button class="sw" onclick={() => (f.quenManual = !f.quenManual)}><i class:on={f.quenManual}></i>Quen <small>· also automatic from {D.settings.quenThreshold} visits</small></button>
  <button class="sw" onclick={() => (ree = !ree)}><i class:on={ree}></i>Réessayer <small>{ree ? (ree0.active ? `· ${ree0.remaining} visit${ree0.remaining === 1 ? '' : 's'} left` : `· starts today, ${D.settings.reessayerVisits} visits`) : ''}</small></button>
  <button class="sw" onclick={() => (f.retired = !f.retired)}><i class:on={f.retired}></i>Retired</button>

  <div class="sec">CONTACTS</div>
  <ContactsEditor bind:contacts family="employee" />
  <div class="fld"><span class="fl">CONTACT VIA</span><ViaPicker bind:value={f.contactVia} selfId={f.id} /></div>
  <button class="savebar" disabled={!valid || busy} onclick={save}>save</button>
</div>
{#if dialog}<Dialog {...dialog} onClose={() => (dialog = null)} />{/if}

<style>
  .ed { --ink: var(--f-5E7350); --pill: var(--b-6E7D4C); min-height: 100vh; background: var(--b-FFFFFF); padding: 0 16px calc(60px + var(--safe-b)); color: var(--f-161813); }
  .hdr { position: sticky; top: 0; z-index: 5; background: var(--b-FFFFFF); display: flex; justify-content: space-between; align-items: center; padding: 34px 0 10px; border-bottom: 1px solid var(--l-E5E5E0); }
  .hdr button { height: 40px; font-size: 16px; color: var(--f-666766); } .hdr .sv { color: var(--ink); font-weight: 500; } .hdr .sv:disabled { opacity: 0.35; }
  .idt { font-size: 12px; letter-spacing: 0.12em; color: var(--ink); }
  .sec { font-size: 13px; letter-spacing: 0.1em; color: var(--ink); margin: 26px 0 8px; }
  .fl { font-size: 10px; letter-spacing: 0.08em; color: var(--ink); display: block; }
  .fld { display: block; margin-top: 12px; }
  .in { width: 100%; border: 0; border-bottom: 1px solid var(--l-DADAD4); padding: 6px 0; font-size: 17px; background: transparent; outline: none; border-radius: 0; }
  .in:focus { border-bottom: 2px solid var(--ink); }
  .in.name { font-size: 28px; } textarea.in { resize: vertical; font-size: 15px; } select.in { appearance: none; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .opts { display: flex; gap: 6px; margin-top: 6px; }
  .opt { min-width: 44px; height: 34px; border-radius: 999px; border: 1px solid var(--l-DADAD4); color: var(--f-666766); font-size: 15px; padding: 0 12px; }
  .opt.on { background: var(--pill); border-color: var(--pill); color: var(--f-FFFFFF); }
  .hint { font-size: 12px; color: var(--f-A0603A); margin-top: 6px; line-height: 1.35; }
  .trait { display: grid; grid-template-columns: 44px 72px 1fr; gap: 10px; align-items: baseline; margin-top: 14px; }
  .tnum { font-size: 22px; text-align: center; } .tr5 { font-size: 10px; color: var(--f-A8A8A0); }
  .note { margin: 0 0 0 54px; } .note .in { font-size: 14px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .chip { height: 34px; border-radius: 999px; border: 1px solid var(--l-DADAD4); color: var(--f-666766); font-size: 14px; padding: 0 13px; }
  .chip.on { background: var(--pill); border-color: var(--pill); color: var(--f-FFFFFF); }
  .addw { display: flex; gap: 8px; align-items: center; margin-top: 8px; } .addw .in { font-size: 14px; }
  .sw { display: flex; align-items: center; gap: 10px; height: 44px; font-size: 16px; width: 100%; text-align: left; }
  .sw i { width: 36px; height: 20px; border-radius: 999px; background: var(--b-E3E3DE); position: relative; flex: none; }
  .sw i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--b-FFFFFF); transition: left 0.15s; }
  .sw i.on { background: var(--pill); } .sw i.on::after { left: 18px; }
  .sw small { font-size: 12px; color: var(--f-8C8A93); }
  .foot { font-size: 11px; color: var(--f-9D9A96); margin-top: 18px; }
  .savebar { display: block; width: 100%; height: 48px; margin-top: 28px; border-radius: 999px; background: var(--pill); color: var(--f-FFFFFF); font-size: 17px; font-weight: 300; letter-spacing: 0.04em; }
  .savebar:disabled { opacity: 0.35; }
</style>
