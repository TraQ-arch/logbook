// Read every sheet of a workbook into arrays of row objects keyed by the header row.
// reader = { readXlsxFile, readSheetNames } from 'read-excel-file' (browser) or 'read-excel-file/node'.
export async function readSheets(reader, input) {
  const names = await reader.readSheetNames(input);
  const out = {};
  for (const name of names) {
    const rows = await reader.readXlsxFile(input, { sheet: name });
    if (!rows.length) { out[name] = []; continue; }
    const head = rows[0].map(h => (h === null ? '' : String(h).trim()));
    out[name] = rows.slice(1).filter(r => r.some(c => c !== null && c !== '')).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? null])));
  }
  return out;
}
