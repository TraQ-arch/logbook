import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: '/logbook/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'TraQ', short_name: 'TraQ', description: 'Personal logbook',
        start_url: '/logbook/', scope: '/logbook/', display: 'standalone', orientation: 'portrait',
        background_color: '#EDE9E6', theme_color: '#EDE9E6',
        // Share from Google Maps → TraQ (UI_UX_GUIDELINES §3): name in title, short link in text
        share_target: { action: '/logbook/index.html', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,woff2}'], globIgnores: ['**/*cyrillic*', '**/*greek*'], navigateFallback: '/logbook/index.html' },
    }),
  ],
  test: { include: ['tests/**/*.test.js'] },
});
