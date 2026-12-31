// Writes src/theme.css: every colour variable used in src (--f- foreground, --b- surface, --l- line) with its
// light value, and the three other appearances (stage 5, Part C, artboards 32–33 and 36):
//   dark  : warm near-blacks; surfaces darkened, keeping their hue (family tints, score colours deepened);
//           dark text turned light; light text on coloured pills kept light.
//   high  : same layout and palette; surfaces whiter or more saturated, text and lines darker, firmer outlines.
//   dark + high: the dark set with lighter text and lines and stronger colour.
// Run: node scripts/palette.mjs  (also run by `npm run build`). Pinned values (PIN) match the approved artboards.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : /\.(svelte|js|css)$/.test(f) && !p.endsWith('theme.css') && files.push(p); } })(path.join(root, 'src'));
const used = new Set();
for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/var\(--([fbl])-([0-9A-F]{6})\)/g)) used.add(m[1] + '-' + m[2]);

// ---------- sRGB ⇄ OKLCH ----------
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function toOklch(hex) {
  const [r, g, b] = [0, 2, 4].map(i => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), H: Math.atan2(B, A) };
}
function toHex({ L, C, H }) {
  for (let c = C; ; c = Math.max(0, c - 0.005)) {   // reduce chroma until the colour fits in sRGB, down to a plain grey
    const A = c * Math.cos(H), B = c * Math.sin(H);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (rgb.every(x => x >= -0.0005 && x <= 1.0005) || c === 0) return rgb.map(x => Math.round(Math.max(0, Math.min(1, gam(Math.max(0, x)))) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const WARM = 1.2;   // hue of the near-blacks (warm, as on the artboards), radians in OKLab

// ---------- the four appearances, by role ----------
function dark(role, o) {
  if (role === 'f') {
    if (o.L < 0.6) return { L: clamp(0.95 - o.L * 0.5, 0.62, 0.93), C: o.C * 0.85, H: o.H };
    return { L: Math.min(o.L, 0.93), C: o.C, H: o.H };                 // light text on coloured pills stays light
  }
  if (role === 'l') return { L: clamp(0.2 + (0.985 - o.L) * 0.9, 0.26, 0.42), C: o.C * 0.8, H: o.C < 0.02 ? WARM : o.H };
  // surfaces
  if (o.L >= 0.5) return { L: clamp(0.18 + (0.985 - o.L) * 1.25, 0.17, 0.6), C: Math.min(o.C * 1.15, 0.12), H: o.C < 0.012 ? WARM : o.H, ...(o.C < 0.012 ? { C: 0.008 } : {}) };
  return { L: clamp(0.4 + (0.5 - o.L) * 0.2, 0.4, 0.5), C: o.C, H: o.H };   // dark buttons stay mid-dark, so their white text still reads
}
function high(role, o) {
  if (role === 'f') return o.L < 0.8 ? { L: o.L * 0.62, C: o.C * 1.2, H: o.H } : o;
  if (role === 'l') return { L: clamp(o.L - 0.2, 0.35, 0.75), C: o.C * 1.2, H: o.H };
  if (o.L >= 0.955) return { L: Math.min(1, o.L + 0.03), C: o.C * 0.5, H: o.H };       // fields and paper whiter
  if (o.C >= 0.02) return { L: o.L - 0.04, C: Math.min(o.C * 1.4, 0.16), H: o.H };      // score colours, pills, family tints: more saturated
  return { L: o.L - 0.03, C: o.C, H: o.H };                                              // greys a touch darker
}
function darkHigh(role, o) {
  const d = dark(role, o);
  if (role === 'f') return { ...d, L: Math.min(0.98, d.L + 0.07) };
  if (role === 'l') return { ...d, L: d.L + 0.12 };
  return { ...d, C: Math.min(d.C * 1.25, 0.14) };
}

// Pinned: the artboards' own values for the main tones
const PIN = {
  dark: { 'b-EDE9E6': '1B1A19', 'b-E5E0DD': '262422', 'b-F8F6F4': '2B2927', 'b-F3F1EF': '2B2927', 'b-DBDFDA': '45484A', 'f-7A838D': 'A3A9B0', 'l-D2CFCC': '504C48', 'l-E3DFDC': '3F3C39', 'b-E1DFDE': '3A3735', 'b-DADAD9': '4A4846', 'b-C7CBD0': '565B62', 'f-161813': 'ECE8E4', 'f-666766': '9C9893', 'f-918E8B': '77736F', 'b-4A4744': 'D8D2CC', 'f-FFFFFF': 'F3F1EC' },
  high: { 'f-666766': '454443', 'f-918E8B': '6E6A66', 'b-F8F6F4': 'FFFFFF' },
};

const sets = { dark: {}, high: {}, darkHigh: {} };
const lines = [':root {'];
for (const key of [...used].sort()) {
  const [role, hex] = key.split('-'), o = toOklch(hex);
  lines.push(`  --${key}: #${hex};`);
  sets.dark[key] = PIN.dark[key] || toHex(dark(role, o));
  sets.high[key] = PIN.high[key] || toHex(high(role, o));
  sets.darkHigh[key] = toHex(darkHigh(role, PIN.dark[key] && role !== 'f' ? o : o));
}
lines.push('}');
const block = (sel, m) => [`${sel} {`, ...Object.entries(m).map(([k, v]) => `  --${k}: #${v};`), '}'].join('\n');
const css = [
  '/* Generated by scripts/palette.mjs: do not edit by hand. Light + low contrast is the default. */',
  lines.join('\n'),
  block('html[data-theme="dark"]', sets.dark),
  block('html[data-contrast="high"]', sets.high),
  block('html[data-theme="dark"][data-contrast="high"]', sets.darkHigh),
  'html[data-theme="dark"] { color-scheme: dark; }',
].join('\n');
fs.writeFileSync(path.join(root, 'src', 'theme.css'), css + '\n');
console.log(`theme.css: ${used.size} colours × 4 appearances`);
