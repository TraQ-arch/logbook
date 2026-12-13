// Gradients v.2: 11 brackets (0–0.9 … 10.0), one scale per score.
import { bracket } from '../engine/visit.js';

export const GRADIENTS = {
  rating: ['var(--b-E9ECDF)', 'var(--b-E3EADB)', 'var(--b-DDE8D7)', 'var(--b-D8E7D4)', 'var(--b-D2E5D0)', 'var(--b-CCE3CC)', 'var(--b-C7E2C9)', 'var(--b-C1E0C4)', 'var(--b-BADEC1)', 'var(--b-B4DCBD)', 'var(--b-AEDAB9)'],
  value: ['var(--b-E9ECDF)', 'var(--b-E4E4D6)', 'var(--b-DFDECE)', 'var(--b-DBD7C6)', 'var(--b-D6D1BD)', 'var(--b-D2CBB6)', 'var(--b-CEC5AF)', 'var(--b-CAC0A6)', 'var(--b-C6BA9F)', 'var(--b-C1B498)', 'var(--b-BCAF91)'],
  ome: ['var(--b-E9ECDF)', 'var(--b-DDDFD8)', 'var(--b-D0D4D1)', 'var(--b-C5C9CC)', 'var(--b-B9BFC6)', 'var(--b-AFB5C0)', 'var(--b-A5ACBA)', 'var(--b-9AA3B5)', 'var(--b-919AB0)', 'var(--b-8893AA)', 'var(--b-7E8AA5)'],
  ohim: ['var(--b-E9ECDF)', 'var(--b-E0DDD6)', 'var(--b-D8D0CF)', 'var(--b-D1C5C8)', 'var(--b-CABAC1)', 'var(--b-C3AEBA)', 'var(--b-BCA4B3)', 'var(--b-B599AC)', 'var(--b-AE8FA6)', 'var(--b-A986A0)', 'var(--b-A37C9A)'],
};
export const EMPTY = { rating: 'var(--b-E9ECDF)', value: 'var(--b-E9ECDF)', ome: 'var(--b-DDE0EB)', ohim: 'var(--b-E6DEEA)' };
export const tone = (scale, x) => { const b = bracket(x); return b === null ? EMPTY[scale] : GRADIENTS[scale][b]; };
// Dark enough for white text?
export const ink = (scale, x) => { const b = bracket(x); return b !== null && b >= 5 ? 'var(--f-FFFFFF)' : 'var(--f-666766)'; };

export const fmt1 = x => (x === null || x === undefined || Number.isNaN(x) ? '–' : (Math.round(x * 10) / 10).toFixed(1));
export const kNum = vnd => (vnd === null || vnd === undefined ? '–' : String(Math.round(vnd / 1000)));
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
