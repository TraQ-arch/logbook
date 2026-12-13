<script>
  // Bottom bar (APP ARCHITECTURE 03, UI_UX_GUIDELINES §3d): a capsule of four tabs, icons only;
  // the active tab opens into a pill with icon and title. The round + sits on the right, outside the capsule.
  let { tab, onTab, onPlus } = $props();
  const tabs = [
    ['home', 'Home', 'M4 11 12 4l8 7v9h-5v-6H9v6H4z'],
    ['explore', 'Explore', null],
    ['logs', 'Logs', 'M5 6h14M5 12h14M5 18h9'],
    ['insights', 'Insights', 'M5 19v-6M10 19V8M15 19v-4M20 19V5'],
  ];
</script>

<div class="bar">
  <nav aria-label="Tabs">
    {#each tabs as [k, label, d]}
      <button class:on={tab === k} aria-label={label} aria-current={tab === k ? 'page' : undefined} onclick={() => onTab(k)}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          {#if d}<path {d} />{:else}<circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2 5-5 2 2-5z" />{/if}
        </svg>
        {#if tab === k}<span>{label}</span>{/if}
      </button>
    {/each}
  </nav>
  <button class="plus" aria-label="New visit" onclick={onPlus}><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2v16M2 10h16" /></svg></button>
</div>

<style>
  .bar { position: fixed; left: 12px; right: 12px; bottom: calc(14px + var(--safe-b)); height: 62px; display: flex; align-items: center; gap: 10px; z-index: 20; view-transition-name: tabbar; }
  nav { flex: 1; height: 62px; border-radius: 31px; display: flex; align-items: center; justify-content: space-between; padding: 0 10px;
    background: color-mix(in srgb, var(--b-F8F6F4) 74%, transparent); backdrop-filter: blur(18px) saturate(1.2); -webkit-backdrop-filter: blur(18px) saturate(1.2); box-shadow: 0 8px 28px rgba(60, 40, 30, 0.12); }
  nav button { width: 48px; height: 48px; display: flex; align-items: center; justify-content: center; gap: 7px; border-radius: 24px; transition: background 0.15s; }
  nav button.on { width: auto; height: 44px; padding: 0 16px 0 13px; background: var(--b-DDD8D4); }
  svg { fill: none; stroke: var(--text2); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .on svg { stroke: var(--text); }
  nav span { font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--text); }
  .plus { width: 62px; height: 62px; flex: none; border-radius: 50%; background: var(--b-4A4744); display: flex; align-items: center; justify-content: center; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.16); }
  .plus svg { stroke: var(--b-F8F6F4); stroke-width: 1.8; }   /* the paper colour: white on the dark disc, dark on the light disc of dark mode */
</style>
