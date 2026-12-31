// What a line of the recommendation lists says (Home and the full list; artboards 65–67)
import { fmt1 } from './colors.js';
export const CATS = [['bestValue', 'Best Value'], ['overdue', 'Overdue'], ['sweetSpot', 'Sweet Spot'], ['unvisited', 'Unvisited']];
export const listOf = (recs, cat, lately) => recs[cat === 'bestValue' && lately ? 'bestLately' : cat];
export function why(cat, r) {
  if (cat === 'bestValue') return r.lately != null ? { big: fmt1(r.lately), sub: `was ${fmt1(r.value)} ▲` } : { big: fmt1(r.value), sub: 'Value' };
  if (cat === 'overdue') return { big: r.since + ' d', sub: `usual ${Math.round(r.gap)} d` };
  if (cat === 'sweetSpot') return r.ome != null ? { big: r.since + ' d', sub: 'since last' } : { big: fmt1(r.codes), sub: 'codes per visit' };
  return r.never ? { big: 'new', sub: 'no visit yet' } : { big: r.since + ' d', sub: 'one visit' };
}
// The small line under the name; null: the usual one (place and visits)
export const under = (cat, r) => (r.lately != null ? 'last two visits' : cat === 'sweetSpot' && r.ome != null ? `Ome ${fmt1(r.ome)} · Ohim ${fmt1(r.ohim)}` : null);
