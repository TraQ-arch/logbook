// Scores from ticked codes. The code table itself is data (imported), never written here.
// rules: [{ system: 'Ome' | 'Ohim' (any two system names), level: 1..7, codes: ['..', ...] }]
import { round1 } from './stats.js';

export function levelMap(rules, system) {
  const m = new Map();
  for (const r of rules) if (r.system === system) for (const c of r.codes) m.set(c, r.level);
  return m;
}

export const systemsOf = rules => [...new Set(rules.map(r => r.system))];

// Score one system. Returns { score, bonus, maxLevel, unknown[], conflict } — score null when nothing is ticked.
export function scoreSystem(codes, levels, sc, plus = false) {
  const unknown = [], seen = [];
  for (const c of codes || []) { if (!levels.has(c)) unknown.push(c); else if (!seen.includes(c)) seen.push(c); }
  if (!seen.length) return { score: plus ? round1(Math.min(sc.cap, sc.discretionary)) : null, bonus: 0, maxLevel: 0, unknown, conflict: false };
  const by = l => seen.filter(c => levels.get(c) === l).length;
  const maxLevel = Math.max(...seen.map(c => levels.get(c)));
  if (by(sc.exclusiveLevel)) return { score: 0, bonus: 0, maxLevel: sc.exclusiveLevel, unknown, conflict: seen.length > 1 };
  let base = 0;
  if (by(4)) base = sc.l4Base + sc.l4Extra * (by(4) - 1);
  else if (by(3)) base = sc.l3Base + sc.l3Extra * (by(3) - 1);
  else if (by(2)) base = sc.l2Each * by(2);
  let s = base + sc.l5Each * by(5) + sc.l6Each * by(6) + (plus ? sc.discretionary : 0);
  const bonus = Math.min(sc.bonusCap, sc.bonusEach * by(sc.bonusLevel));
  return { score: round1(Math.min(s, sc.cap)), bonus, maxLevel, unknown, conflict: false };
}

// Both systems for a visit. Shared codes are simply stored in both lists.
export function visitScores(visit, rules, settings) {
  const [a, b] = ['Ome', 'Ohim'];
  const ome = scoreSystem(visit.omeCodes, levelMap(rules, a), settings.scoring, !!visit.omePlus);
  const ohim = scoreSystem(visit.ohimCodes, levelMap(rules, b), settings.scoring, !!visit.ohimPlus);
  return { ome: ome.score, ohim: ohim.score, omeBonus: ome.bonus, ohimBonus: ohim.bonus, lmax: Math.max(ome.maxLevel, ohim.maxLevel), unknown: [...ome.unknown, ...ohim.unknown] };
}
