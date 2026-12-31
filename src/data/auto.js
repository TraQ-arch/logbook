// Automatic rules, run at most once a day when the app opens. Each change is saved as a new settings
// version and announced in one line on Home (brief §5c: "the app maintains it by rule and says so").
import { db as defaultDb, currentSettings, saveSettings, getMeta, setMeta } from './db.js';
import { computeAll } from '../engine/compute.js';
import { allowanceUpdate, ownGroupCheck, refitDue, refitRating, feeWatch } from '../engine/rules.js';
import { byTags } from '../engine/tagfair.js';
import { todayISO } from '../engine/everyday.js';

const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

export async function runAutomaticRules(d = defaultDb, { force = false } = {}) {
  let s = await currentSettings(d);
  const today = todayISO(s.timezone);
  if (!force && (await getMeta('autoRanOn', d)) === today) return [];
  const importedAt = await getMeta('importedAt', d);
  if (!importedAt) return [];
  const visits = await d.visits.toArray();
  const employees = new Map((await d.employees.toArray()).map(e => [e.id, e]));
  const rules = await d.rules.toArray();
  const run = () => computeAll(visits, { employees, rules, settings: s });
  const notices = [];
  const apply = async (r, note) => { s = await saveSettings(r.patch, note, d); notices.push({ at: today, text: r.message }); };

  // Own benchmarks and the allowance belong to the earlier formula: the fair tip by tags needs neither
  const own = byTags(s) ? null : ownGroupCheck(run(), s);
  if (own) await apply(own, 'Automatic: own benchmarks');

  const lastAllow = await getMeta('lastAllowanceCheck', d);
  if (!byTags(s) && (!lastAllow || days(lastAllow, today) >= s.allowanceEveryDays)) {
    const r = allowanceUpdate(run(), s, today);
    if (r) await apply(r, 'Automatic: allowance');
    await setMeta('lastAllowanceCheck', today, d);
  }

  const shown = new Map(visits.map(v => [v.id, v.shown || {}]));
  const lastRefit = (await getMeta('lastRefit', d)) || { date: importedAt };
  if (refitDue(run(), shown, s, lastRefit, today)) {
    const r = refitRating(run(), shown, s);
    if (r) await apply(r, 'Automatic: rating refit');
    await setMeta('lastRefit', { date: today }, d);
  }

  // Fees moving in most places: one line on Home, the question itself is in Insights (never changed without his yes)
  const fee = byTags(s) ? feeWatch(run(), s, today) : null, told = await getMeta('feeTold', d);
  if (fee && (!told || days(told, today) >= s.feeWatch.askAgainDays)) {
    notices.push({ at: today, text: `Fees have changed in most ${s.baseGroup || 'usual'} places. See Insights, Fees.` });
    await setMeta('feeTold', today, d);
  }

  if (notices.length) await setMeta('notices', [...notices, ...((await getMeta('notices', d)) || [])].slice(0, 20), d);
  await setMeta('autoRanOn', today, d);
  return notices;
}
