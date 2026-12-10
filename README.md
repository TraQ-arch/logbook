# logbook

A small personal logbook, installable as a web app (PWA). It works offline; all data stays on the device and in the owner's own backup files. Nothing in this repository contains data.

- `src/engine/` — pure calculation functions (no storage, no screens). All constants come from settings; vocabularies and rule tables arrive with imported data.
- `src/data/` — device database (IndexedDB via Dexie), import, backup (JSON + Excel copy) and restore.
- `src/ui/` — screens (Svelte).
- `tests/` — tests on invented sample data.

```
npm install
npm test
npm run dev
```

Published to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.
