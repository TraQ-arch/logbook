<script>
  // Contacts in the edit forms: type, value, status (current, alternative, booking, former; none = plain). No automatic primary.
  import { ICONS } from './profile.js';
  let { contacts = $bindable([]), family } = $props();
  const TYPES = ['Zalo', 'Phone', 'Facebook'];
  const STATUSES = ['', 'current', 'alternative', 'booking', 'former'];
  const add = () => (contacts = [...contacts, { id: null, type: 'Zalo', value: '', status: 'current', label: '', notes: '' }]);
  const remove = i => (contacts = contacts.filter((_, j) => j !== i));
  const placeholder = t => (t === 'Zalo' ? 'zaloapp.com/qr/p/… or phone number' : t === 'Phone' ? 'phone number' : 'facebook.com/…');
</script>

{#each contacts as c, i}
  <div class="ct" class:former={c.status === 'former'}>
    <img src={ICONS[family][c.type] || ICONS[family].Phone} alt="" />
    <div class="mid">
      <input class="in" bind:value={c.value} placeholder={placeholder(c.type)} inputmode={c.type === 'Phone' ? 'tel' : 'text'} autocomplete="off" />
      <div class="sel">
        <select bind:value={c.type} aria-label="Contact type">{#each TYPES as t}<option value={t}>{t}</option>{/each}</select>
        <select bind:value={c.status} aria-label="Contact status">{#each STATUSES as s}<option value={s || null}>{s || '—'}</option>{/each}</select>
      </div>
    </div>
    <button class="x" aria-label="Remove contact" onclick={() => remove(i)}>✕</button>
  </div>
{/each}
<button class="addc {family}" onclick={add}>+ add a contact</button>

<style>
  .ct { display: grid; grid-template-columns: 30px 1fr 36px; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--l-EEEEEA); }
  .ct img { width: 30px; height: 30px; } .ct.former { opacity: 0.5; }
  .in { width: 100%; border: 0; padding: 4px 0; font-size: 16px; background: transparent; outline: none; }
  .sel { display: flex; gap: 8px; margin-top: 2px; }
  .sel select { appearance: none; border: 1px solid var(--l-E0E0DA); border-radius: 999px; padding: 3px 10px; font-size: 11px; letter-spacing: 0.06em; color: var(--f-666766); background: var(--b-FFFFFF); text-transform: uppercase; }
  .x { width: 36px; height: 36px; color: var(--f-A29E9A); }
  .addc { margin-top: 10px; height: 36px; border-radius: 999px; border: 1px dashed currentColor; padding: 0 14px; font-size: 14px; }
  .addc.employee { color: var(--f-5E7350); } .addc.location { color: var(--f-8E5A63); }
</style>
