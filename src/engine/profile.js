// Derived employee state: status and the Réessayer flag. Nothing here is stored as a fact.
import { byTime, visitSortKey } from './compute.js';

// Status: retired > quen (manual flag, or N+ logged visits) > new
export function derivedStatus(emp, loggedCount, s) {
  if (emp.retired) return 'retired';
  if (emp.quenManual || loggedCount >= s.quenThreshold) return 'quen';
  return 'new';
}

// Réessayer without a stored counter.
// events: [{ employeeId, on: true|false, at: sort key (date + time) }]; a visit with reessayer ticked counts as an "on" event at that visit.
// The flag is on when the latest event is "on" and fewer than N logged visits with that employee follow it.
export function reessayerState(employeeId, events, visits, s, emp = null) {
  if (emp?.retired) return { active: false, remaining: 0 };
  const mine = visits.filter(v => v.employeeId === employeeId && v.state === 'logged').sort(byTime);
  const ev = [
    ...events.filter(e => e.employeeId === employeeId).map(e => ({ on: e.on, at: e.at })),
    ...mine.filter(v => v.reessayer).map(v => ({ on: true, at: visitSortKey(v), visitKey: visitSortKey(v) })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const last = ev[ev.length - 1];
  if (!last || !last.on) return { active: false, remaining: 0 };
  const after = mine.filter(v => visitSortKey(v) > last.at).length;
  const remaining = Math.max(0, s.reessayerVisits - after);
  return { active: remaining > 0, remaining };
}
