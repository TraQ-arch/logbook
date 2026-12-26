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

// Trend strips on the employee profile (Olivier, 26 Dec): the same families, with more contrast between low and high.
export const STRIPS = {
  rating: ['var(--b-E7D8D1)', 'var(--b-E7D8D1)', 'var(--b-E0D5CC)', 'var(--b-D0D0C1)', 'var(--b-C2CBB7)', 'var(--b-B2C6AD)', 'var(--b-A4C0A2)', 'var(--b-94BB98)', 'var(--b-86B68E)', 'var(--b-76B183)', 'var(--b-6FAE7E)'],
  value: ['var(--b-EFE8DC)', 'var(--b-EFE8DC)', 'var(--b-EAE2D4)', 'var(--b-DED5C4)', 'var(--b-D4C8B3)', 'var(--b-C8BCA3)', 'var(--b-BEAF93)', 'var(--b-B2A383)', 'var(--b-A89672)', 'var(--b-9C8962)', 'var(--b-97835A)'],
  ome: ['var(--b-E9ECF1)', 'var(--b-E9ECF1)', 'var(--b-E0E4EB)', 'var(--b-CFD4DE)', 'var(--b-BEC4D1)', 'var(--b-ACB4C5)', 'var(--b-9BA4B8)', 'var(--b-8994AC)', 'var(--b-78849F)', 'var(--b-677492)', 'var(--b-5E6C8C)'],
  ohim: ['var(--b-F0E8EE)', 'var(--b-F0E8EE)', 'var(--b-E9DFE7)', 'var(--b-DCCDD8)', 'var(--b-CFBBC9)', 'var(--b-C1A9BA)', 'var(--b-B497AC)', 'var(--b-A6859D)', 'var(--b-99738E)', 'var(--b-8C617F)', 'var(--b-855878)'],
};
export const strip = (k, x) => { const b = bracket(x); return b === null ? 'var(--b-EEEDE6)' : STRIPS[k][b]; };
