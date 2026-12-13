<script>
  import { scrimT } from './motion.js';
  // A guard card (mock-up 7): a question, one line of detail, two or three buttons. Warnings guide; they never block.
  let { q, s = '', buttons = [], onClose = null, top = false } = $props();   // buttons: [{ label, kind: 'p'|'g'|'r'|'rf', act }]
</script>

<div class="scrim" in:scrimT out:scrimT onclick={() => onClose?.()} role="presentation"></div>
<div class="cd" in:scrimT out:scrimT class:top role="dialog" aria-modal="true">
  <div class="q">{@html q}</div>
  {#if s}<div class="s">{@html s}</div>{/if}
  <div class="bs">{#each buttons as b}<button class="b {b.kind || 'g'}" onclick={b.act}>{b.label}</button>{/each}</div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: rgba(40, 30, 32, 0.18); z-index: 60; }
  .cd { position: fixed; left: 16px; right: 16px; bottom: calc(24px + var(--safe-b)); z-index: 61; background: rgba(255, 255, 255, 0.95);
    border-radius: 20px; padding: 14px 16px; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.08); }
  .cd.top { bottom: auto; top: 60px; }
  .q { font-size: 16px; color: #3E3C3A; line-height: 1.35; }
  .s { font-size: 12px; color: #666766; margin-top: 4px; line-height: 1.35; }
  .bs { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .b { height: 38px; border-radius: 999px; font-size: 14px; font-weight: 300; padding: 0 16px; }
  .p { background: #5F5C59; color: #fff; }
  .g { background: #fff; border: 1px solid #D5D1CE; color: #666766; }
  .r { background: #fff; border: 1px solid #C9A2A8; color: #8E5A63; }
  .rf { background: #9C7479; color: #fff; }
  :global(.cd .loc) { color: #9C7479; } :global(.cd .emp) { color: #6E7D4C; }
</style>
