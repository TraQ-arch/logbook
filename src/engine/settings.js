// Default constants for the engine. Every value here is editable in Settings and versioned.
// Money is integer VND. Nothing here names a kind, a code or a person: kinds, their tables
// and the code rule table arrive with the imported data (see data/seedImport.js).

export const DEFAULT_SETTINGS = {
  version: 1,

  // Service score S = ohim·w + ome·w
  service: { ohim: 0.55, ome: 0.45 },
  // Looks/skill index E (0–10) from three 0–5 scores
  eIndex: { size: 0.40, beau: 0.30, tech: 0.30, twoScore: 0.5 },
  // Quality Q = (1 − e)·S + e·E
  qualityE: 0.35,

  // Fair tip = max(floor, (t0 + slope·S + allowance[group]) · duration / 90)
  t0: 66000,
  slope: 37000,
  allowance: {},            // per kind group (non-base groups), ratchets down only; filled at import
  eMedian: 7.34,            // frozen; set from the import pack (the seed's median)
  eCredit: 0.25,
  k: 60000,                 // money per Value point in the tip ledger
  fairPoint: 6,
  feeWeight: 0.5,
  feeRef: 225000,
  valueExponent: 0.5,
  // How the fair tip and Value are worked out: 'line' (a line on the service score) or 'tags' (engine/tagfair.js).
  // The table of the second is the owner's: it arrives with his settings, never with the code.
  formula: 'line',
  fairTags: null,
  worth: { base: 3.2, quality: 0.54, tipPer: 100000, leanMax: 1.5 },   // Value = base + quality·Q − fee − tip over fair
  feeRefs: [],              // later fee references: [{ from: 'YYYY-MM-DD', amount, tips }]; tips: level of the tip amounts from then on

  bc: {},                   // usual (fee + tip) per 90 by kind group; filled at import

  // Tip tags (tip ÷ LIVE)
  tags: { lean: 0.90, fair: 1.10, generous: 1.25 },
  overpayment: 0.25,

  // Suggested rating
  rating: { a: 2.14, ome: 0.60, ohim: 0.21, blend: 0.70, minHistory: 2 },

  // Readouts
  pastWindow: 5,
  tier: { sWindow: 1.0, eWindow: 1.2, minVisits: 3, quantile: 0.25 },

  // Kinds: [{ name, group, floor: {1..7: VND at 90 min} }] — filled at import
  kinds: [],
  baseGroup: null,
  // Floor exception: at levels ≥ fromLevel, a rating below maxRating uses the floor of dropTo
  floorException: { fromLevel: 5, maxRating: 5.0, dropTo: 4 },

  // Code scoring (levels from the imported rule table)
  scoring: {
    exclusiveLevel: 1,                   // the level whose code excludes every other (score 0)
    l2Each: 0.5,
    l3Base: 2.0, l3Extra: 0.8,
    l4Base: 4.0, l4Extra: 0.6,
    l5Each: 0.6, l6Each: 1.0,
    bonusLevel: 7, bonusEach: 0.5, bonusCap: 1.5,
    discretionary: 0.5, cap: 10,
  },

  // Automatic rules
  ownGroupAt: 10,                                        // a kind sharing a group gets its own at N logged visits
  feeWatch: { days: 90, minPlaces: 4, share: 0.5, minStep: 10000, askAgainDays: 30 },
  refit: { months: 12, ratedVisits: 40, minVisits: 10 },
  allowanceEveryDays: 30,
  allowanceRule: { windowDays: 90, minVisits: 6, levelQuantile: 0.40, share: 0.5 },

  // Status and flags
  quenThreshold: 4,
  reessayerVisits: 3,

  // Everyday
  durations: [60, 75, 90, 120],
  defaultDuration: 90,
  periodStartDay: 15,
  budgetCap: null,          // monthly (pay-cycle) budget cap in VND: a soft pacing indicator only, never blocks logging
  timezone: 'Asia/Ho_Chi_Minh',
  relockHours: 3,
  backupReminderDays: 7,
  syncKeepDays: 60,          // Dropbox: daily copies kept (days)
  draftReminderDays: 7,
  optionalDays: 30,         // a logged visit without codes stays on the Incomplete page this long
  continueHours: 4,         // New Visit offers to continue a draft this close in time
  sharedCodes: [],          // codes counted in both systems (ticked together); set from the data, never in code
  cCodes: [],               // codes counted in a pay cycle's C total with CA and CH; set from the data, never in code
  logsGapDays: 4,           // Logs: days between two visits from which a gap pill is shown
  darkMode: false,

  // Label sets and Home recommendations (brief §5f). "Rated highly" = mean rating ≥ ratedHighly.
  labels: {
    ratedHighly: 7.0,
    generosity: { minVisits: 2, lean: 0.90, fair: 1.10, generous: 1.25 },        // median tip ÷ fair tip
    consistency: { minRated: 3, sigma: 1.0 },                                      // rating σ
    retention: { freshDays: 60, driftRatio: 2, driftMinDays: 30, regularDays: 4, guiltyValue: 5.5, homeGap: 14 },
    diversity: { starShare: 0.6, rotating: 0.5 },
    staff: { minVisits: 4, minStaff: 2, anchorMin: 2, mvpMin: 2, wvpValue: 5.0, warnRating: 5.0, warnValue: 4.0, top: 3 },
    feelGapMin: 3,
    recs: {
      top: 3,
      bestValue: { minVisits: 2, value: 5.5, rating: 6.0, lately: 2 },               // lately: the last n visits, against his own average
      overdue: { ratio: 1.5, minDays: 14, maxDays: 120, singleGap: 30 },
      sweet: { minVisits: 2, codes: 3, levels: [5, 6], last: 5, topShare: 0.5 },     // by tags: good tags per visit over the last n; the lighter top tags in fewer than half
      unvisited: { minDays: 14 },
    },
  },
};

export function mergeSettings(base, patch) {
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
      out[k] = mergeSettings(out[k], v);
    } else out[k] = structuredClone(v);
  }
  return out;
}

export const kindInfo = (s, kind) => s.kinds.find(k => k.name === kind) || null;
export const groupOf = (s, kind) => kindInfo(s, kind)?.group ?? kind;
export const isBaseGroup = (s, group) => group === s.baseGroup;
