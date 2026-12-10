// Import, backup and restore on invented data (safe to publish).
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import writeXlsxFile from 'write-excel-file/node';
import { openDb, currentSettings, saveSettings, counts } from '../src/data/db.js';
import { buildSeed } from '../src/data/seedImport.js';
import { writeSeed, makeBackup, restoreBackup, makeExcel, validateBackup } from '../src/data/store.js';
import { computeAll } from '../src/engine/compute.js';
import { runAutomaticRules } from '../src/data/auto.js';

const sheets = {
  Visits: [
    { visit_id: 'VIS-0001', visit_date: new Date(Date.UTC(2026, 0, 2)), location_id: 'LOC-0001', employee_id: 'EMP-0001', employee_status: 'Known', fee_vnd: 200000, tip_vnd: 250000, duration_minutes: 90, evaluation_score_prorated: 6.5, ome_codes: 'a3, a4', ohim_codes: 'b4', notes: 'quen', status: 'Completed' },
    { visit_id: 'VIS-0002', visit_date: new Date(Date.UTC(2026, 0, 5)), location_id: 'LOC-0002', employee_id: null, employee_status: 'Unknown', fee_vnd: 300000, tip_vnd: 300000, duration_minutes: 60, evaluation_score_prorated: 4, ome_codes: '?', ohim_codes: '?', notes: 'busy', status: 'Needs review' },
  ],
  Employees: [{ employee_id: 'EMP-0001', name_prefix: 'e', display_name: 'Alpha', beau_score_5: 4, tech_score_5: 3, status_seed: 'quen', quen_manual: true, retired: false, revisit_priority_active: true },
    { employee_id: 'EMP-0002', name_prefix: 'x', display_name: 'Beta', status_seed: 'retired', retired: true, revisit_priority_active: true }],
  Locations: [{ location_id: 'LOC-0001', display_name: 'One', prefix: 'cs', kind: 'K1', address_current: 'Số 1, phố Hàng Gai, Hoàn Kiếm, Hà Nội', latitude: 21.03, longitude: 105.85, google_place_id: 'drop-me' },
    { location_id: 'LOC-0002', display_name: 'Two', prefix: 'x', kind: 'K2' }],
  Contacts: [{ contact_id: 'CON-0001', owner_type: 'Employee', owner_id: 'EMP-0001', contact_type: 'Phone', contact_value: '000', contact_status: 'Current' }],
  Employee_Features: [{ employee_id: 'EMP-0001', feature: 'w1' }],
  Feature_Vocabulary: [{ feature: 'w1', category: 'c' }, { feature: 'w2', category: 'c' }],
  Ome_Ohim_Rules: [{ system: 'Ome', level: 'L3', codes: 'a3' }, { system: 'Ome', level: 'L4', codes: 'a4' }, { system: 'Ohim', level: 'L4', codes: 'b4' }],
};
const pack = {
  format: 'traq-seed-pack', version: 1, baseGroup: 'K1',
  kinds: [{ name: 'K1', group: 'K1', floor: { 1: 1, 2: 2, 3: 3, 4: 100000, 5: 5, 6: 6, 7: 7 } }, { name: 'K2', group: 'K2', floor: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7 } }],
  settings: { allowance: { K2: 60000 }, bc: { K1: 500000, K2: 800000 }, eMedian: 7 },
  fixes: [{ op: 'appendNote', table: 'employees', id: 'EMP-0001', text: 'met somewhere', say: 'note added' }, { op: 'set', table: 'employees', id: 'EMP-9999', values: {} }],
};

describe('seed import', () => {
  const seed = buildSeed(sheets, pack, '2026-02-01');
  it('applies the generic rules', () => {
    const [v1, v2] = seed.visits;
    expect(v1).toMatchObject({ date: '2026-01-02', state: 'logged', kind: 'K1', notes: '', omeCodes: ['a3', 'a4'], shown: { imported: true } });
    expect(v2).toMatchObject({ employeeId: null, employeeUnknown: true, omeCodes: [], ohimCodes: [], notes: 'busy' });
    expect(seed.employees[0]).toMatchObject({ quenManual: true, features: ['w1'], notes: 'met somewhere', createdAt: '2026-01-02' });
    expect(seed.events).toEqual([{ employeeId: 'EMP-0001', on: true, at: '2026-02-01 00:00', source: 'import' }]);
    expect(seed.locations[0]).toMatchObject({ streetType: 'phố', createdAt: '2026-01-02' });
    expect(JSON.stringify(seed.locations[0])).not.toContain('drop-me');
    expect(seed.report.flags).toEqual(['Fix skipped (set): employees EMP-9999 not found']);
    expect(seed.contacts[0]).toMatchObject({ ownerType: 'employee', status: 'current' });
  });
  it('refuses a missing pack', () => {
    expect(() => buildSeed(sheets, null, '2026-02-01')).toThrow(/import pack/);
  });
});

describe('database, backup, restore', () => {
  it('round trip', async () => {
    const d = openDb('t1');
    await writeSeed(d, buildSeed(sheets, pack, '2026-02-01'), { importDate: '2026-02-01', files: ['a', 'b'] });
    await d.meta.put({ key: 'pin', value: { hash: 'secret' } });
    const s = await currentSettings(d);
    expect(s.kinds.length).toBe(2); expect(s.version).toBe(1);
    const s2 = await saveSettings({ t0: 70000 }, 'test', d);
    expect(s2.version).toBe(2); expect((await currentSettings(d)).t0).toBe(70000);

    const ctx = { employees: new Map((await d.employees.toArray()).map(e => [e.id, e])), rules: await d.rules.toArray(), settings: s };
    const all = computeAll(await d.visits.toArray(), ctx);
    expect(all[0].ome).toBe(4.0); expect(all[0].lmax).toBe(4);

    const b = await makeBackup(d);
    expect(validateBackup(b)).toBeNull();
    expect(JSON.stringify(b)).not.toContain('secret');
    const before = await counts(d);
    await d.visits.clear();
    await restoreBackup(d, JSON.parse(JSON.stringify(b)));
    expect({ ...(await counts(d)), meta: 0 }).toEqual({ ...before, meta: 0 });
    expect((await d.meta.get('pin')).value.hash).toBe('secret');
    expect(validateBackup({ format: 'x' })).toMatch(/not a TraQ backup/);
    expect(validateBackup({ ...b, schema: 99 })).toMatch(/newer/);

    expect(await runAutomaticRules(d)).toEqual([]);
    expect(await d.meta.get('autoRanOn')).toBeTruthy();
    const buf = await makeExcel(d, (data, opts) => writeXlsxFile(data, { ...opts, buffer: true }));
    expect(buf.length).toBeGreaterThan(1000);
  });
});
