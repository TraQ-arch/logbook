import '@fontsource/roboto-condensed/300.css';
import '@fontsource/roboto-condensed/400.css';
import '@fontsource/roboto-condensed/500.css';
import '@fontsource/roboto-condensed/700.css';
import './theme.css';
import './app.css';
import { applyAppearance } from './ui/appearance.js';
applyAppearance();
import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import App from './App.svelte';

const needRefresh = $state({ v: false });
const updateSW = registerSW({
  onNeedRefresh() { needRefresh.v = true; },
  // Look for a new version each time TraQ comes back on screen (at most every 10 minutes)
  onRegisteredSW(_url, r) {
    if (!r) return;
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - last > 600000) { last = Date.now(); r.update().catch(() => {}); }
    });
  },
});
mount(App, { target: document.getElementById('app'), props: { updateSW, needRefresh } });
