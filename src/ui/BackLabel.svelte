<script>
  // The back arrow names its destination ("Explore", "e Đăng", "VIS 0142"), in that family's colour (stage 5).
  import { nav } from './nav.svelte.js';
</script>
{#if nav.back?.label}<span class="bkl" style:color={nav.back.ink}>{nav.back.label}</span>{/if}
<style>
  .bkl { font-size: 14px; letter-spacing: 0.02em; white-space: nowrap; max-width: 150px; overflow: hidden; text-overflow: ellipsis; margin-left: 8px; }
</style>
