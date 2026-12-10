// Incomplete profiles (UI_UX_GUIDELINES §3). Size, quê and birth year never make a profile incomplete.
const has = x => x !== null && x !== undefined && x !== '';
const hasContact = (r, type, contacts) => !!r.contactVia || contacts.some(c => c.ownerType === type && c.ownerId === r.id && c.status !== 'former');

export function incompleteEmployee(e, contacts) {
  const out = [];
  if (!has(e.prefix)) out.push('prefix');
  if (!has(e.beau)) out.push('Beau');
  if (!has(e.tech)) out.push('Tech');
  if (!hasContact(e, 'employee', contacts)) out.push('contact');
  return out;
}
export function incompleteLocation(l, contacts) {
  const out = [];
  if (!has(l.kind)) out.push('kind');
  if (!has(l.addressText) && !has(l.street)) out.push('address');
  if (!Number.isFinite(l.lat) || !Number.isFinite(l.lng)) out.push('position');
  if (!hasContact(l, 'location', contacts)) out.push('contact');
  return out;
}
