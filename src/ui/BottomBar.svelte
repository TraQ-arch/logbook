<script>
  let { tab, onTab, onPlus } = $props();
  const left = [['home', 'Home'], ['explore', 'Explore']], right = [['logs', 'Logs'], ['insights', 'Insights']];
</script>

<nav>
  {#each left as [k, label]}<button class:on={tab === k} onclick={() => onTab(k)}><i></i>{label}</button>{/each}
  <button class="plus" aria-label="New visit" onclick={onPlus}>+</button>
  {#each right as [k, label]}<button class:on={tab === k} onclick={() => onTab(k)}><i></i>{label}</button>{/each}
</nav>

<style>
  nav { position: fixed; left: 12px; right: 12px; bottom: calc(12px + var(--safe-b)); height: 66px; border-radius: 33px; display: grid; grid-template-columns: 1fr 1fr 64px 1fr 1fr; align-items: center;
    background: rgba(248, 246, 244, 0.72); backdrop-filter: blur(18px) saturate(1.2); -webkit-backdrop-filter: blur(18px) saturate(1.2); box-shadow: 0 8px 28px rgba(60, 40, 30, 0.12); z-index: 20; }
  button { display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text2); height: 100%; }
  button.on { color: var(--text); }
  i { width: 10px; height: 10px; border-radius: 50%; border: 1.3px solid currentColor; margin-top: 16px; }
  button.on i { background: currentColor; }
  .plus { width: 58px; height: 58px; border-radius: 50%; background: var(--mauve); color: #fff; font-size: 34px; font-weight: 300; justify-content: center; margin: -14px auto 0; letter-spacing: 0; box-shadow: 0 6px 16px rgba(120, 90, 140, 0.25); }
</style>
