// Money, dates, pay periods and search.

// Typing 225 means 225,000. Larger numbers are taken as VND.
export function parseMoney(input) {
  if (input === null || input === undefined) return null;
  const t = String(input).replace(/[\s,]/g, '').replace(/k$/i, '');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n < 10000 ? n * 1000 : n);
}
export function formatK(vnd, { sign = false } = {}) {
  if (vnd === null || vnd === undefined || Number.isNaN(vnd)) return '–';
  const k = Math.round(vnd / 1000);
  return (sign && k > 0 ? '+' : '') + k.toLocaleString('en-US') + 'k';
}

// Today in the app's timezone, as YYYY-MM-DD
export function todayISO(tz = 'Asia/Ho_Chi_Minh', now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function nowTime(tz = 'Asia/Ho_Chi_Minh', now = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
}

// Pay period: from the start day (15th) to the day before it next month.
export function payPeriod(dateISO, startDay = 15) {
  const [y, m, d] = dateISO.split('-').map(Number);
  let sy = y, sm = m;
  if (d < startDay) { sm -= 1; if (sm === 0) { sm = 12; sy -= 1; } }
  let ey = sy, em = sm + 1; if (em === 13) { em = 1; ey += 1; }
  const pad = n => String(n).padStart(2, '0');
  const next = Date.UTC(ey, em - 1, startDay) - 86400000;   // the day before the next start
  return { start: `${sy}-${pad(sm)}-${pad(startDay)}`, end: new Date(next).toISOString().slice(0, 10), key: `${sy}-${pad(sm)}` };
}

// Search: accent-insensitive unless the query itself has accents.
const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const hasAccents = q => fold(q) !== q.toLowerCase();
export function matches(text, query) {
  if (!query) return true;
  if (!text) return false;
  const q = query.trim().normalize('NFC');
  return hasAccents(q) ? text.normalize('NFC').toLowerCase().includes(q.toLowerCase()) : fold(text).includes(fold(q));
}

// Word-start search (Explore): every word of the query must begin a word of the text, with the same accent rule.
export function matchesWords(text, query) {
  if (!query?.trim()) return true;
  if (!text) return false;
  const acc = hasAccents(query.trim());
  const norm = s => (acc ? s.normalize('NFC').toLowerCase() : fold(s));
  const words = norm(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return norm(query.trim()).split(/[^\p{L}\p{N}]+/u).filter(Boolean).every(q => words.some(w => w.startsWith(q)));
}

// Stray spaces: trimmed at both ends, runs of spaces made single (line breaks kept). Applied to every string
// of a record when it is saved (Olivier, 12 Dec). Returns a plain copy (no Svelte proxies).
export const tidyText = s => s.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
export function tidy(x) {
  if (typeof x === 'string') return tidyText(x);
  if (Array.isArray(x)) return x.map(tidy);
  if (x && typeof x === 'object') { const o = {}; for (const [k, v] of Object.entries(x)) o[k] = tidy(v); return o; }
  return x;
}
