<script>
  // The back arrow names its destination ("Explore", "e Đăng", "VIS 0142") in the arrow's own colour (Olivier, 13 Dec):
  // the label inherits the back button's colour, so it follows each page's theme. Never cut: the button takes its width.
  import { nav } from './nav.svelte.js';
</script>
{#if nav.back?.label}<span class="bkl">{nav.back.label}</span>{/if}
<style>
  .bkl { font-size: 14px; letter-spacing: 0.02em; white-space: nowrap; margin-left: 8px; color: inherit; }
</style>
