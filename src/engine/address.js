// Address splitter for Vietnamese (Hanoi) addresses as pasted from Google Maps or typed by hand.
// Pure function, no data inside: safe for the public repository.
// Output fields: house, ngach, ngo, streetType ('phố' | 'đường' | ''), street, places[] (place markers),
// ward, city, country, flags[] (things to check by hand).


const strip = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const clean = s => s.replace(/\s+/g, ' ').trim();

const COUNTRY = /^(viet ?nam|vn)$/;
const CITY = /^(thanh pho |tp\.? ?)?(ha noi|hanoi)$/;
const NUM = '[0-9]+[A-Za-z0-9]*(?:\\/[0-9]+[A-Za-z0-9]*)*';

function splitAddress(input) {
  const out = { name: '', house: '', ngach: '', ngo: '', streetType: '', street: '', places: [], ward: '', district: '', city: '', country: '', flags: [] };
  if (!input || !clean(input)) return out;
  let text = clean(String(input).normalize('NFC').replace(/\n/g, ', '));

  // Two versions in one line ("A/B" where both sides are addresses, not a ngách number like 82/2):
  // the second is used, and its empty fields are filled from the first.
  const alt = text.split(/(?<=[A-Za-zÀ-ỹ.])\s*\/\s*(?=(?:số|so)\s*\d|\d|ng|p\.|đ\.)/i);
  if (alt.length === 2 && /[A-Za-zÀ-ỹ]{3,}/.test(alt[0])) {
    const tail = alt[1].includes(',') ? alt[1].slice(alt[1].indexOf(',')) : '';
    const first = splitAddress(alt[0] + tail), second = splitAddress(alt[1]);
    ['house', 'ngach', 'ngo', 'street', 'streetType'].forEach(k => { if (!second[k] && first[k]) second[k] = first[k]; });
    second.flags = second.flags.filter(f => f !== 'No house number' || !second.house);
    second.flags.unshift('Two versions in one address (' + clean(alt[0]) + ' / …): the second was used, gaps filled from the first; check');
    return second;
  }

  let parts = text.split(',').map(clean).filter(Boolean);

  // A place name in front of the address (as in some Maps shares): no digit, and the next part starts with a number
  if (parts.length > 2 && !/\d/.test(parts[0]) && !/^(ngõ|ngo|ng\.|ngách|ngh\.|phố|p\.|đường|đ\.)\s/i.test(parts[0]) && /^((số|so)\s*)?\d/i.test(parts[1])) {
    out.name = parts.shift();
    out.flags.push('Read "' + out.name + '" as the place name');
  }

  // Country, postal code, city from the end
  if (parts.length && COUNTRY.test(strip(parts[parts.length - 1]))) { out.country = 'Việt Nam'; parts.pop(); }
  if (parts.length) {
    const last = parts[parts.length - 1].replace(/\s+\d{5,6}$/, '');
    if (CITY.test(strip(last))) { out.city = 'Hà Nội'; parts.pop(); }
  }
  if (out.city && !out.country) out.country = 'Việt Nam';

  // Street line: the first part, plus following parts that are a bare number, start with ngõ/ngách,
  // or (while no street is known yet) start with a street type (phố, đường, P., Đ.)
  const lead = /^((số|so)\s*)?[0-9]+[A-Za-z0-9]*$|^(ngách|ngach|ngh\.|ngõ|ngo|ng\.|hẻm|hem|kiệt|kiet)(\s|$)/i;
  const typed = /^(phố|pho|p\.|đường|duong|đ\.)\s+/i;
  const segs = [parts.shift() || ''];
  parseLine(segs[0], out);
  while (parts.length && (lead.test(parts[0]) || (!out.street && typed.test(parts[0]) && !/^phố cổ/i.test(parts[0])))) {
    parseLine(parts.shift(), out);
  }
  if (!out.house) out.flags.push('No house number');

  // An explicit "phường X" is the ward; a part after it (an old district) goes to the district field
  const pw = parts.findIndex(p => /^(phường|phuong)\s/i.test(p));
  if (pw >= 0 && pw < parts.length - 1) {
    out.district = parts.slice(pw + 1).map(p => p.replace(/^(quận|quan|q\.|huyện|huyen)\s*/i, '')).join(', ');
    parts = parts.slice(0, pw + 1);
  }
  // "quận X" written explicitly is a district
  const qi = parts.findIndex(p => /^(quận|quan|q\.|huyện|huyen)\s/i.test(p));
  if (qi >= 0 && parts.length > 1) {
    out.district = parts[qi].replace(/^(quận|quan|q\.|huyện|huyen)\s*/i, '');
    parts.splice(qi, 1);
  }

  // Remaining parts: the last is the ward, the others are place markers
  if (parts.length) {
    let w = parts.pop();
    w = w.replace(/^(phường|phuong|p\.|quận|quan|q\.|huyện|huyen|xã|xa)\s*/i, '');
    out.ward = clean(w);
  }
  out.places = parts;
  if (!out.ward) out.flags.push('No ward found');
  if (!out.city) out.flags.push('No city found');
  return out;
}

function parseLine(seg, out) {
  let s = clean(seg.replace(/\s+-\s+/g, ' '));
  s = s.replace(/^(số|so)\s*/i, '');
  let m;
  // House number (only once, and only before any ngách/ngõ)
  if (!out.house && !out.ngach && !out.ngo && (m = s.match(new RegExp('^(' + NUM + ')(?=\\s|$)')))) {
    out.house = m[1].toUpperCase(); s = clean(s.slice(m[0].length));
  }
  // ngách (a repeated identical ngách is ignored)
  while ((m = s.match(/^(ngách|ngach|ngh\.)\s*([0-9A-Za-z]+(?:\/[0-9A-Za-z]+)?)/i))) {
    const v = m[2].toUpperCase();
    if (out.ngach && out.ngach !== v) out.flags.push('Two different ngách: ' + out.ngach + ' and ' + v);
    if (!out.ngach) out.ngach = v;
    s = clean(s.slice(m[0].length));
  }
  // ngõ: a number, or a name filling the rest of this segment
  if ((m = s.match(/^(ngõ|ngo|ng\.|hẻm|hem|kiệt|kiet)\s*/i))) {
    s = clean(s.slice(m[0].length));
    const n = s.match(new RegExp('^(' + NUM + ')(?=\\s|$)'));
    if (n) {
      out.ngo = n[1].toUpperCase(); s = clean(s.slice(n[0].length));
      if (out.ngo.includes('/')) out.flags.push('ngõ written as ' + out.ngo + ': check whether the second number is a ngách');
    }
    else { out.ngo = s; s = ''; }
  }
  // ngách written as "82/2" inside ngõ 82 → 2
  if (out.ngach.includes('/') && out.ngo && out.ngach.split('/')[0] === out.ngo) out.ngach = out.ngach.split('/')[1];
  if (!s) return;
  // Street type, at most one prefix (keeps street names that begin with "Đường" intact)
  let type = '';
  if ((m = s.match(/^(p\.|phố|pho)\s+/i))) { type = 'phố'; s = s.slice(m[0].length); }
  else if ((m = s.match(/^(đ\.|đường|duong)\s+/i))) { type = 'đường'; s = s.slice(m[0].length); }
  if (!out.street) { out.street = clean(s); out.streetType = type; }
}

// Formatted preview in the seed's style: "Số 12, phố Hàng Gai, phường Hoàn Kiếm, Hà Nội"
function formatAddress(a) {
  const bits = [];
  if (a.house) bits.push('Số ' + a.house);
  if (a.ngach) bits.push('ngách ' + a.ngach);
  if (a.ngo) bits.push('ngõ ' + a.ngo);
  if (a.street) bits.push((a.streetType ? a.streetType + ' ' : '') + a.street);
  (a.places || []).forEach(p => bits.push(p));
  if (a.ward) bits.push(a.ward);
  if (a.district) bits.push(a.district);
  if (a.city) bits.push(a.city);
  return bits.join(', ');
}

export { splitAddress, formatAddress };
