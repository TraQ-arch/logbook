import '@fontsource/roboto-condensed/300.css';
import '@fontsource/roboto-condensed/400.css';
import '@fontsource/roboto-condensed/500.css';
import '@fontsource/roboto-condensed/700.css';
import './app.css';
import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import App from './App.svelte';

const needRefresh = $state({ v: false });
const updateSW = registerSW({ onNeedRefresh() { needRefresh.v = true; } });
mount(App, { target: document.getElementById('app'), props: { updateSW, needRefresh } });
