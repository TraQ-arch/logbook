<script>
  import { setPin, checkPin, pinFails } from './pin.js';
  let { mode = 'enter', onDone, onCancel = null, onErase = null } = $props();   // mode: 'enter' | 'set'
  let digits = $state('');
  let first = $state(null);
  let message = $state('');
  let wait = $state(0);
  let busy = $state(false);
  let forgot = $state(false);
  let eraseText = $state('');

  const title = $derived(mode === 'set' ? (first === null ? 'Choose a 4-digit PIN' : 'Repeat the PIN') : 'TraQ');

  async function press(d) {
    if (busy || wait > 0 || digits.length >= 4) return;
    digits += d; message = '';
    if (digits.length === 4) { busy = true; await submit(); busy = false; }
  }
  async function submit() {
    if (mode === 'set') {
      if (first === null) { first = digits; digits = ''; return; }
      if (first !== digits) { message = 'The two PINs differ. Start again.'; first = null; digits = ''; return; }
      await setPin(digits); onDone();
      return;
    }
    if (await checkPin(digits)) { onDone(); return; }
    digits = '';
    const n = await pinFails();
    message = 'Wrong PIN';
    if (n >= 5) { wait = 30; const t = setInterval(() => { wait -= 1; if (wait <= 0) clearInterval(t); }, 1000); }
  }
  const back = () => { digits = digits.slice(0, -1); };
</script>

<div class="lock">
  <div class="top">
    <img src="icon-192.png" alt="" width="64" height="64" />
    <div class="title">{title}</div>
    <div class="dots">{#each [0, 1, 2, 3] as i}<span class:on={digits.length > i}></span>{/each}</div>
    <div class="msg">{wait > 0 ? `Wait ${wait} s` : message}</div>
  </div>
  {#if forgot}
    <div class="forgot stack">
      <p>A forgotten PIN cannot be recovered. You can erase all TraQ data on this phone, set a new PIN, then restore your latest backup.</p>
      <p>Type ERASE to confirm.</p>
      <input bind:value={eraseText} autocapitalize="characters" />
      <div><button class="pill dark" disabled={eraseText !== 'ERASE'} onclick={onErase}>Erase this phone's data</button></div>
      <div><button class="pill ghost" onclick={() => (forgot = false)}>Back</button></div>
    </div>
  {:else}
    <div class="pad">
      {#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d}<button onclick={() => press(d)}>{d}</button>{/each}
      <button class="soft" onclick={() => (onCancel ? onCancel() : mode === 'enter' && onErase ? (forgot = true) : null)}>{onCancel ? 'cancel' : mode === 'enter' && onErase ? 'forgot?' : ''}</button>
      <button onclick={() => press('0')}>0</button>
      <button class="soft" onclick={back}>⌫</button>
    </div>
  {/if}
</div>

<style>
  .lock { position: fixed; inset: 0; background: var(--page); display: flex; flex-direction: column; justify-content: space-between; padding: 60px 24px calc(40px + var(--safe-b)); z-index: 50; }
  .top { display: flex; flex-direction: column; align-items: center; gap: 14px; }
  img { border-radius: 16px; }
  .title { font-size: 17px; letter-spacing: 0.08em; color: var(--text2); }
  .dots { display: flex; gap: 18px; }
  .dots span { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid var(--text2); }
  .dots span.on { background: var(--text2); }
  .msg { min-height: 20px; color: var(--warn); font-size: 14px; }
  .pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; max-width: 320px; margin: 0 auto; width: 100%; }
  .pad button { height: 68px; border-radius: 34px; background: var(--card); font-size: 28px; font-weight: 300; }
  .pad button.soft { background: none; font-size: 15px; color: var(--text2); }
  .forgot { max-width: 340px; margin: 0 auto; color: var(--text2); }
  .forgot input { width: 100%; height: 44px; border: 1px solid var(--line); border-radius: 10px; padding: 0 12px; background: var(--paper); }
</style>
