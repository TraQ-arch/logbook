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
    rating: ['var(--b-E2B5BA)', 'var(--b-E4C7C6)', 'var(--b-E7D8D1)', 'var(--b-E9EADD)', 'var(--b-E1E8D8)', 'var(--b-D8E5D3)', 'var(--b-D0E3CE)', 'var(--b-C8E1C8)', 'var(--b-BFDFC3)', 'var(--b-B7DCBE)', 'var(--b-AFDAB9)'],
    value: ['var(--b-E2B5BA)', 'var(--b-E4C7C6)', 'var(--b-E7D8D1)', 'var(--b-E9EADD)', 'var(--b-E3E2D2)', 'var(--b-DDD9C8)', 'var(--b-D6D1BD)', 'var(--b-D0C8B2)', 'var(--b-CAC0A8)', 'var(--b-C3B79D)', 'var(--b-BDAF92)'],
  },
  location: {
    rating: ['var(--b-E2B5BA)', 'var(--b-E4C2C6)', 'var(--b-E6D0D2)', 'var(--b-E8DDDE)', 'var(--b-E0DDD9)', 'var(--b-D8DCD3)', 'var(--b-D0DCCE)', 'var(--b-C7DBC9)', 'var(--b-BFDBC4)', 'var(--b-B7DABE)', 'var(--b-AFDAB9)'],
    value: ['var(--b-E2B5BA)', 'var(--b-E4C2C6)', 'var(--b-E6D0D2)', 'var(--b-E8DDDE)', 'var(--b-E2D6D3)', 'var(--b-DCD0C8)', 'var(--b-D5C9BD)', 'var(--b-CFC3B3)', 'var(--b-C9BCA8)', 'var(--b-C3B69D)', 'var(--b-BDAF92)'],
  },
};
export const scale = (family, kind) => (kind === 'ome' || kind === 'ohim' ? GRADIENTS[kind] : PROFILE_GRADIENTS[family][kind]);
export const ptone = (family, kind, x) => { const b = bracket(x); return b === null ? 'var(--b-EEEDE6)' : scale(family, kind)[b]; };

// Range plot (Olivier, 26 Dec; no axis, positions in % of 0–10): one long capsule from the lowest to the
// highest score, leaving out real outliers, which show as separate dots. An outlier lies more than 1.5 × the
// width of the middle half beyond that half, and at least 1 point: with very steady scores, a visit 0.5 lower is
// no outlier. No median tick: the big number on the card says it.
export function rangePlot(xs) {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const q1 = quantile(a, 0.25), q3 = quantile(a, 0.75), far = Math.max(1.5 * (q3 - q1), 1) + 1e-9;
  const lo = q1 - far, hi = q3 + far;
  const inside = a.filter(x => x >= lo && x <= hi);
  const pct = x => Math.max(0, Math.min(100, x * 10));
  const dots = [...new Set(a.filter(x => x < lo || x > hi).map(x => Math.round(x * 10) / 10))].map(pct);
  return { left: pct(inside[0]), right: pct(inside[inside.length - 1]), dots };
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
