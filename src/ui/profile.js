// Shared pieces for the Employee and Location profiles (mock-ups 12 and 14, Olivier's Mock-ups_03).
import { quantile } from '../engine/stats.js';
import { bracket } from '../engine/visit.js';
import { GRADIENTS } from './colors.js';
import empZalo from './icons/emp-zalo.svg?url';
import empPhone from './icons/emp-phone.svg?url';
import empFacebook from './icons/emp-facebook.svg?url';
import locZalo from './icons/loc-zalo.svg?url';
import locPhone from './icons/loc-phone.svg?url';
import locFacebook from './icons/loc-facebook.svg?url';

export const ICONS = { employee: { Zalo: empZalo, Phone: empPhone, Facebook: empFacebook }, location: { Zalo: locZalo, Phone: locPhone, Facebook: locFacebook } };

// Rating and Value gradients on profiles: employee (greenish) and location (pinkish) variants [Olivier, 10 Dec]
export const PROFILE_GRADIENTS = {
  employee: {
    rating: ['#E2B5BA', '#E4C7C6', '#E7D8D1', '#E9EADD', '#E1E8D8', '#D8E5D3', '#D0E3CE', '#C8E1C8', '#BFDFC3', '#B7DCBE', '#AFDAB9'],
    value: ['#E2B5BA', '#E4C7C6', '#E7D8D1', '#E9EADD', '#E3E2D2', '#DDD9C8', '#D6D1BD', '#D0C8B2', '#CAC0A8', '#C3B79D', '#BDAF92'],
  },
  location: {
    rating: ['#E2B5BA', '#E4C2C6', '#E6D0D2', '#E8DDDE', '#E0DDD9', '#D8DCD3', '#D0DCCE', '#C7DBC9', '#BFDBC4', '#B7DABE', '#AFDAB9'],
    value: ['#E2B5BA', '#E4C2C6', '#E6D0D2', '#E8DDDE', '#E2D6D3', '#DCD0C8', '#D5C9BD', '#CFC3B3', '#C9BCA8', '#C3B69D', '#BDAF92'],
  },
};
export const scale = (family, kind) => (kind === 'ome' || kind === 'ohim' ? GRADIENTS[kind] : PROFILE_GRADIENTS[family][kind]);
export const ptone = (family, kind, x) => { const b = bracket(x); return b === null ? '#EEEDE6' : scale(family, kind)[b]; };

// Range-and-dot plot (no axis): the core as a pill (quartiles), values outside it as dots. Positions in % of 0–10.
export function rangePlot(xs) {
  const a = xs.filter(Number.isFinite);
  if (!a.length) return null;
  const q1 = quantile(a, 0.25), q3 = quantile(a, 0.75);
  const pct = x => Math.max(0, Math.min(100, x * 10));
  const dots = [...new Set(a.filter(x => x < q1 - 1e-9 || x > q3 + 1e-9).map(x => Math.round(x * 10) / 10))].map(pct);
  return { left: pct(q1), width: Math.max(2, pct(q3) - pct(q1)), dots };
}

// Contact links. Zalo opens the person's Zalo profile, never a call [Olivier, 11 Dec].
const digits = s => String(s || '').replace(/[^\d+]/g, '');
export function contactHref(c) {
  const v = String(c.value || '').trim();
  if (!v) return null;
  if (c.type === 'Zalo') return /^https?:\/\//i.test(v) ? v.replace(/^http:/i, 'https:') : /^[\d\s+().-]+$/.test(v) ? `https://zalo.me/${digits(v).replace(/^\+84/, '0')}` : `https://zalo.me/${encodeURIComponent(v)}`;
  if (c.type === 'Phone') return `tel:${digits(v)}`;
  if (c.type === 'Facebook') return /^https?:\/\//i.test(v) ? v : `https://www.facebook.com/${encodeURIComponent(v)}`;
  return /^https?:\/\//i.test(v) ? v : null;
}
export const phoneText = v => { const d = digits(v); return d.length === 10 ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : v; };
// Contacts of one owner, current first, former last; one icon per type (the first that is not former)
export function contactsOf(contacts, ownerType, ownerId) {
  const rank = s => (s === 'former' ? 3 : s === 'alternative' ? 2 : s === 'booking' ? 1 : 0);
  const mine = contacts.filter(c => c.ownerType === ownerType && c.ownerId === ownerId).sort((a, b) => rank(a.status) - rank(b.status));
  const icons = [];
  for (const t of ['Zalo', 'Phone', 'Facebook']) { const c = mine.find(x => x.type === t && x.status !== 'former'); if (c) icons.push(c); }
  return { all: mine, icons, phone: mine.find(x => x.type === 'Phone' && x.status !== 'former') || null };
}
// Google "Maps URLs" search link from coordinates (opens the Maps app directly on the Samsung; test 10 Dec)
export const mapsHref = l => (Number.isFinite(l?.lat) && Number.isFinite(l?.lng) ? `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}` : l?.shortLinks?.[0] || null);

export const dmy = d => (d ? d.split('-').reverse().join('-') : '—');
export const k = vnd => (vnd == null ? '–' : String(Math.round(vnd / 1000)));
export const signedK = x => { if (x == null) return '–'; const n = Math.round(x / 1000); return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n) + 'k'; };
// Bonus codes (bonus level) of a visit in one system, e.g. "+0.5 SL"
export function bonusText(raw, sys, bonus, rules, bonusLevel) {
  if (!bonus) return '';
  const lv = new Map(rules.filter(r => r.system === sys).flatMap(r => r.codes.map(c => [c, r.level])));
  const codes = ((sys === 'Ome' ? raw.omeCodes : raw.ohimCodes) || []).filter(c => lv.get(c) === bonusLevel);
  return `+${bonus.toFixed(1)} ${codes.join(', ')}`.trim();
}
// Long-press helper: calls fn after `ms` unless the finger moves or lifts
export function longPress(node, fn) {
  let t = null, at = null;
  const down = e => { at = { x: e.clientX, y: e.clientY }; t = setTimeout(() => { t = null; navigator.vibrate?.(10); fn(); }, 500); };
  const move = e => { if (t && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 10) { clearTimeout(t); t = null; } };
  const up = () => { if (t) { clearTimeout(t); t = null; } };
  node.addEventListener('pointerdown', down); node.addEventListener('pointermove', move);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => node.addEventListener(n, up));
  node.addEventListener('contextmenu', e => e.preventDefault());
  return { destroy() { clearTimeout(t); } };
}
