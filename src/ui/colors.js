// Gradients v.2: 11 brackets (0–0.9 … 10.0), one scale per score.
import { bracket } from '../engine/visit.js';

export const GRADIENTS = {
  rating: ['#E9ECDF', '#E3EADB', '#DDE8D7', '#D8E7D4', '#D2E5D0', '#CCE3CC', '#C7E2C9', '#C1E0C4', '#BADEC1', '#B4DCBD', '#AEDAB9'],
  value: ['#E9ECDF', '#E4E4D6', '#DFDECE', '#DBD7C6', '#D6D1BD', '#D2CBB6', '#CEC5AF', '#CAC0A6', '#C6BA9F', '#C1B498', '#BCAF91'],
  ome: ['#E9ECDF', '#DDDFD8', '#D0D4D1', '#C5C9CC', '#B9BFC6', '#AFB5C0', '#A5ACBA', '#9AA3B5', '#919AB0', '#8893AA', '#7E8AA5'],
  ohim: ['#E9ECDF', '#E0DDD6', '#D8D0CF', '#D1C5C8', '#CABAC1', '#C3AEBA', '#BCA4B3', '#B599AC', '#AE8FA6', '#A986A0', '#A37C9A'],
};
export const EMPTY = { rating: '#E9ECDF', value: '#E9ECDF', ome: '#DDE0EB', ohim: '#E6DEEA' };
export const tone = (scale, x) => { const b = bracket(x); return b === null ? EMPTY[scale] : GRADIENTS[scale][b]; };
// Dark enough for white text?
export const ink = (scale, x) => { const b = bracket(x); return b !== null && b >= 5 ? '#fff' : '#666766'; };

export const fmt1 = x => (x === null || x === undefined || Number.isNaN(x) ? '–' : (Math.round(x * 10) / 10).toFixed(1));
export const kNum = vnd => (vnd === null || vnd === undefined ? '–' : String(Math.round(vnd / 1000)));
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
