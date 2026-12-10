// One-time import of the seed workbook (APP_DATA v1.2.3) plus its private import pack.
// Pure: takes parsed sheets (arrays of row objects keyed by header) and the pack, returns records + a report.
// The generic rules live here; every rule that names a person, place or word lives in the pack (never in this code).
import { splitAddress } from '../engine/address.js';

const has = x => x !== null && x !== undefined && x !== '';
const str = x => (has(x) ? String(x).trim() : '');
const num = x => (has(x) && !Number.isNaN(Number(x)) ? Number(x) : null);
const bool = x => x === true || x === 1 || /^(true|yes|1)$/i.test(String(x ?? '').trim());
const isoDate = d => {
  if (!has(d)) return null;
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : null;
};
const splitCodes = s => str(s).replace(/ /g, ' ').split(/[,;]/).map(c => c.trim()).filter(Boolean);
const levelNo = l => num(String(l).replace(/^L/i, ''));

export const REQUIRED_SHEETS = ['Visits', 'Employees', 'Locations', 'Contacts', 'Employee_Features', 'Feature_Vocabulary', 'Ome_Ohim_Rules'];

export function buildSeed(sheets, pack, importDate) {
  const report = { applied: [], flags: [], counts: {} };
  const missing = REQUIRED_SHEETS.filter(n => !sheets[n]);
  if (missing.length) throw new Error('Missing sheets: ' + missing.join(', '));
  if (!pack || pack.format !== 'traq-seed-pack') throw new Error('The import pack is missing or not a TraQ import pack.');

  // Rule table and vocabulary: imported as data
  const rules = sheets.Ome_Ohim_Rules.filter(r => has(r.system)).map(r => ({
    system: str(r.system), level: levelNo(r.level), codes: splitCodes(r.codes), scoring: str(r.scoring), rule: str(r.rule),
  }));
  const features = sheets.Feature_Vocabulary.filter(r => has(r.feature)).map(r => ({ word: str(r.feature), category: str(r.category) }));

  // Locations
  const kinds = new Set(pack.kinds.map(k => k.name));
  const locations = sheets.Locations.filter(r => has(r.location_id)).map(r => {
    const split = splitAddress(str(r.address_current));
    const meta = {};
    for (const c of ['address_parse_status', 'address_parse_notes', 'address_history_raw', 'google_maps_long_url', 'google_maps_label_type',
      'coordinate_source', 'coordinate_status', 'coordinate_precision', 'coordinates_verified_at', 'location_notes_archive', 'created_at']) if (has(r[c])) meta[c] = r[c] instanceof Date ? isoDate(r[c]) : r[c];
    if (!kinds.has(str(r.kind))) report.flags.push(`${r.location_id}: kind "${str(r.kind)}" is not in the pack`);
    return {
      id: str(r.location_id), prefix: str(r.prefix) || 'cs', displayName: str(r.display_name), fullName: str(r.full_name), aliases: str(r.aliases),
      kind: str(r.kind),
      addressText: str(r.address_current), addressRaw: str(r.address_current_raw),
      house: str(r.address_house_number), ngach: str(r.address_ngach), ngo: str(r.address_ngo), streetType: split.streetType || '',
      street: str(r.address_street), places: str(r.address_place_marker) ? str(r.address_place_marker).split(/\s*·\s*/) : [],
      ward: str(r.address_ward), district: str(r.address_district), city: str(r.address_city), country: str(r.address_country), postalCode: str(r.address_postal_code),
      lat: num(r.latitude), lng: num(r.longitude), accuracy: null,
      shortLinks: str(r.maps_urls).split(/\s+/).filter(Boolean), mapsName: str(r.google_maps_place_name),
      website: str(r.website_url), otherUrls: str(r.other_urls), notes: str(r.notes),
      prices: { 60: null, 75: null, 90: null, 120: null }, contactVia: null,
      archived: bool(r.archived), importNote: meta, createdAt: null,
    };
  });
  report.applied.push('Google Place IDs dropped; address and coordinate metadata kept in each location\'s hidden import note');
  report.applied.push(`Street type read from the cleaned address on ${locations.filter(l => l.streetType).length} locations`);

  // Employees
  const employees = sheets.Employees.filter(r => has(r.employee_id)).map(r => ({
    id: str(r.employee_id), prefix: str(r.name_prefix), displayName: str(r.display_name), fullName: str(r.full_name),
    birthYear: num(r.birth_year), que: str(r.hometown_que),
    beau: num(r.beau_score_5), beauNotes: str(r.beau_notes), size: num(r.size_score_5), sizeNotes: str(r.size_notes),
    tech: num(r.tech_score_5), techNotes: str(r.tech_notes),
    notes: str(r.individual_notes), additionalNotes: '', knownSince: null,
    statusSeed: str(r.status_seed), quenManual: bool(r.quen_manual) || str(r.status_seed) === 'quen', retired: bool(r.retired), archived: bool(r.archived),
    contactVia: has(r.contact_via_entity_id) ? { type: str(r.contact_via_entity_type).toLowerCase(), id: str(r.contact_via_entity_id) } : null,
    features: [], createdAt: null,
    _reessayer: bool(r.revisit_priority_active),
  }));
  report.applied.push(`${employees.filter(e => e.statusSeed === 'quen').length} seed quen → manual quen flag`);

  const empById = new Map(employees.map(e => [e.id, e]));
  for (const f of sheets.Employee_Features) {
    const e = empById.get(str(f.employee_id));
    if (e && has(f.feature) && !e.features.includes(str(f.feature))) e.features.push(str(f.feature));
  }

  // Contacts (statuses lower-case; no automatic primary)
  const contacts = sheets.Contacts.filter(r => has(r.contact_id)).map(r => ({
    id: str(r.contact_id), ownerType: str(r.owner_type).toLowerCase(), ownerId: str(r.owner_id), type: str(r.contact_type),
    value: str(r.contact_value), label: str(r.contact_label), status: str(r.contact_status).toLowerCase() || null, notes: str(r.contact_notes),
  }));

  // Visits
  const locById = new Map(locations.map(l => [l.id, l]));
  let quenNotes = 0, unknownMarks = 0;
  const visits = sheets.Visits.filter(r => has(r.visit_id)).map(r => {
    const ome = splitCodes(r.ome_codes), ohim = splitCodes(r.ohim_codes);
    const q = c => c !== '?';
    if (ome.some(c => !q(c)) || ohim.some(c => !q(c))) unknownMarks++;
    let notes = str(r.notes);
    if (/^quen$/i.test(notes)) { notes = ''; quenNotes++; }
    const loc = locById.get(str(r.location_id));
    if (!loc) report.flags.push(`${r.visit_id}: location ${r.location_id} not found`);
    return {
      id: str(r.visit_id), vis: str(r.visit_id), state: 'logged',
      date: isoDate(r.visit_date), start: null, duration: num(r.duration_minutes),
      locationId: str(r.location_id), kind: loc?.kind ?? null,
      employeeId: str(r.employee_id) || null, employeeUnknown: !has(r.employee_id) && /unknown/i.test(str(r.employee_status)),
      fee: num(r.fee_vnd), tip: num(r.tip_vnd), rating: num(r.evaluation_score_prorated),
      omeCodes: ome.filter(q), ohimCodes: ohim.filter(q), omePlus: false, ohimPlus: false,
      highlights: '', caCh: null, reessayer: false, notes, forNextTime: '',
      shown: { imported: true }, importNote: { status: str(r.status) },
      createdAt: null, updatedAt: null, loggedAt: null,
    };
  });
  report.applied.push(`${visits.length} visits imported as logged, keeping their VIS numbers; rating = prorated score`);
  report.applied.push(`${visits.filter(v => v.employeeUnknown).length} visits keep employee Unknown`);
  report.applied.push(`${quenNotes} notes saying only "quen" removed`);
  if (unknownMarks) report.applied.push(`${unknownMarks} visit(s) with "?" codes: codes left empty`);

  // Pack fixes (named corrections decided with the owner)
  const tables = { employees, locations, contacts, visits };
  for (const op of pack.fixes || []) applyFix(op, tables, report);

  // Generic rules after fixes
  const firstVisit = new Map(), firstEmpVisit = new Map();
  for (const v of [...visits].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (!firstVisit.has(v.locationId)) firstVisit.set(v.locationId, v.date);
    if (v.employeeId && !firstEmpVisit.has(v.employeeId)) firstEmpVisit.set(v.employeeId, v.date);
  }
  for (const l of locations) l.createdAt = firstVisit.get(l.id) || importDate;
  for (const e of employees) e.createdAt = firstEmpVisit.get(e.id) || importDate;
  report.applied.push('Location created dates set to the first visit there');

  const events = [];
  for (const e of employees) {
    if (e._reessayer && !e.retired) events.push({ employeeId: e.id, on: true, at: `${importDate} 00:00`, source: 'import' });
    else if (e._reessayer && e.retired) report.applied.push(`Réessayer cleared on retired ${e.prefix} ${e.displayName}`);
    delete e._reessayer;
  }
  report.applied.push(`${events.length} Réessayer flags start fresh (3 visits) from ${importDate}`);

  // x → cs proposals: x-prefixed places with 3+ visits
  const counts = new Map(); for (const v of visits) counts.set(v.locationId, (counts.get(v.locationId) || 0) + 1);
  const proposals = locations.filter(l => l.prefix === 'x' && (counts.get(l.id) || 0) >= 3).map(l => ({ type: 'prefix', locationId: l.id, from: 'x', to: 'cs' }));

  // Integrity checks
  const empIds = new Set(employees.map(e => e.id));
  for (const v of visits) if (v.employeeId && !empIds.has(v.employeeId)) report.flags.push(`${v.id}: employee ${v.employeeId} not found`);
  for (const c of contacts) if (!(c.ownerType === 'employee' ? empIds : locById).has(c.ownerId)) report.flags.push(`${c.id}: owner ${c.ownerId} not found`);
  for (const r of [...employees, ...locations]) if (r.contactVia && !(r.contactVia.type === 'employee' ? empIds : locById).has(r.contactVia.id)) report.flags.push(`${r.id}: contact via ${r.contactVia.id} not found`);

  const settingsPatch = { kinds: pack.kinds, baseGroup: pack.baseGroup, ...(pack.settings || {}) };
  report.counts = { visits: visits.length, employees: employees.length, locations: locations.length, contacts: contacts.length,
    features: employees.reduce((n, e) => n + e.features.length, 0), vocabulary: features.length, rules: rules.length, reessayer: events.length, proposals: proposals.length };
  return { employees, locations, contacts, visits, features, rules, events, proposals, settingsPatch, report };
}

// Fix operations from the pack. Generic verbs only; the pack supplies ids and values.
function applyFix(op, t, report) {
  const find = (table, id) => {
    const r = t[table]?.find(x => x.id === id);
    if (!r) report.flags.push(`Fix skipped (${op.op}): ${table} ${id} not found`);
    return r;
  };
  const say = () => op.say && report.applied.push(op.say);
  switch (op.op) {
    case 'set': { const r = find(op.table, op.id); if (!r) return; for (const [k, v] of Object.entries(op.values)) r[k] = v; return say(); }
    case 'appendNote': { const r = find(op.table, op.id); if (!r) return; const f = op.field || 'notes'; if (!(r[f] || '').includes(op.text)) r[f] = r[f] ? `${r[f].replace(/[.\s]+$/, '')}. ${op.text}` : op.text; return say(); }
    case 'replaceText': {
      for (const table of op.tables || [op.table]) for (const r of t[table]) for (const f of op.fields) if (typeof r[f] === 'string' && r[f].includes(op.from) && (!op.ids || op.ids.includes(r.id))) r[f] = r[f].split(op.from).join(op.to);
      return say();
    }
    case 'addFeatures': { const r = find('employees', op.id); if (!r) return; for (const w of op.words) if (!r.features.includes(w)) r.features.push(w); return say(); }
    case 'removeFeatures': { const r = find('employees', op.id); if (!r) return; r.features = r.features.filter(w => !op.words.includes(w)); return say(); }
    case 'add': { if (t[op.table].some(x => x.id === op.record.id)) { report.flags.push(`Fix skipped: ${op.record.id} already exists`); return; } t[op.table].push(structuredClone(op.record)); return say(); }
    case 'remove': { const i = t[op.table].findIndex(x => x.id === op.id); if (i < 0) { report.flags.push(`Fix skipped (remove): ${op.id} not found`); return; } t[op.table].splice(i, 1); return say(); }
    default: report.flags.push(`Unknown fix operation: ${op.op}`);
  }
}
