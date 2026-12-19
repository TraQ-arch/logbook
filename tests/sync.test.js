// Dropbox sync against a simulated Dropbox (invented data; no network).
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { openDb, setMeta, getMeta, touch } from '../src/data/db.js';
import { makeBackup } from '../src/data/store.js';
import { _setFetch, finishConnect, syncNow, status, isWaiting, remoteCopy, restoreRemote, listDaily, toPrune, dailyPath, CURRENT, challengeOf, disconnect } from '../src/data/sync.js';

// ---------- a small Dropbox ----------
function fakeDropbox() {
  const files = new Map(), calls = [];
  let access = 'A1', refreshOk = true;
  const json = (o, status = 200) => ({ ok: status < 300, status, json: async () => o, text: async () => JSON.stringify(o) });
  const fetcher = async (url, init = {}) => {
    calls.push(url);
    if (url.endsWith('/oauth2/token')) {
      const p = new URLSearchParams(init.body);
      if (p.get('grant_type') === 'authorization_code') return json({ access_token: access, refresh_token: 'R1', expires_in: 14400, account_id: 'id1' });
      if (p.get('grant_type') === 'refresh_token') return refreshOk ? json({ access_token: (access = 'A2'), expires_in: 14400 }) : json({ error: 'invalid_grant' }, 400);
    }
    const auth = init.headers?.Authorization;
    if (auth !== 'Bearer ' + access) return json({ error_summary: 'expired_access_token/' }, 401);
    const arg = init.headers?.['Dropbox-API-Arg'] ? JSON.parse(init.headers['Dropbox-API-Arg']) : null;
    const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    if (url.endsWith('/users/get_current_account')) return json({ name: { display_name: 'Test User' } });
    if (url.endsWith('/files/upload')) { files.set(arg.path, await init.body.text()); return json({ path_display: arg.path }); }
    if (url.endsWith('/files/download')) return files.has(arg.path) ? { ok: true, status: 200, text: async () => files.get(arg.path) } : json({ error_summary: 'path/not_found/' }, 409);
    if (url.endsWith('/files/list_folder')) {
      const es = [...files.keys()].filter(k => k.startsWith(body.path + '/')).map(k => ({ '.tag': 'file', name: k.split('/').pop(), path_display: k, size: files.get(k).length }));
      return es.length ? json({ entries: es, has_more: false }) : json({ error_summary: 'path/not_found/' }, 409);
    }
    if (url.endsWith('/files/delete_v2')) { files.delete(body.path); return json({}); }
    if (url.endsWith('/auth/token/revoke')) return json({});
    return json({ error_summary: 'unknown' }, 400);
  };
  return { files, calls, fetcher, expire: () => { access = 'A-new'; }, breakRefresh: () => { refreshOk = false; } };
}

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };

let n = 0;
async function freshDb() {
  const d = openDb('sync-test-' + ++n);
  await d.settings.put({ version: 1, values: { timezone: 'Asia/Ho_Chi_Minh', syncKeepDays: 60 }, at: 'x', note: '' });
  await d.visits.bulkPut([{ id: 'v1', vis: 'VIS-0001', state: 'logged', date: '2026-01-02' }, { id: 'v2', state: 'draft', date: '2026-01-03' }]);
  await setMeta('pin', { hash: 'secret' }, d);
  return d;
}
async function connect(d, dbx) {
  _setFetch(dbx.fetcher);
  store.set('traq.dropboxPending', JSON.stringify({ verifier: 'v'.repeat(64), state: 's1' }));
  return finishConnect('?code=C1&state=s1', d);
}

describe('Dropbox sync', () => {
  let dbx;
  beforeEach(() => { dbx = fakeDropbox(); });

  it('PKCE challenge is base64url SHA-256 of the verifier', async () => {
    expect(await challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('connects: the code becomes a lasting key kept on the phone, never in a backup', async () => {
    const d = await freshDb();
    expect(await connect(d, dbx)).toEqual({ ok: true });
    const conn = await getMeta('dropbox', d);
    expect(conn.refresh).toBe('R1'); expect(conn.account).toBe('Test User');
    const b = await makeBackup(d);
    expect(JSON.stringify(b)).not.toContain('R1');
    expect(JSON.stringify(b)).not.toContain('secret');
  });

  it('a sign-in that does not match its own request is refused', async () => {
    const d = await freshDb(); _setFetch(dbx.fetcher);
    store.set('traq.dropboxPending', JSON.stringify({ verifier: 'x', state: 'other' }));
    expect((await finishConnect('?code=C1&state=s1', d)).error).toMatch(/matched/);
    expect(await getMeta('dropbox', d)).toBeUndefined();
  });

  it('sends the current copy and today\'s daily copy, then nothing is waiting', async () => {
    const d = await freshDb(); await connect(d, dbx); await touch(d);
    expect((await status(d)).dirty).toBe(true);
    expect((await syncNow(d)).ok).toBe(true);
    expect(dbx.files.has(CURRENT)).toBe(true);
    expect([...dbx.files.keys()].some(k => /^\/daily\/TraQ_\d{4}-\d{2}-\d{2}\.json$/.test(k))).toBe(true);
    const s = await status(d);
    expect(s.dirty).toBe(false); expect(s.visits).toBe(1); expect(isWaiting(s)).toBe(false);
    expect(dbx.files.get(CURRENT)).not.toContain('R1');
  });

  it('an expired key is renewed once, without a new sign-in', async () => {
    const d = await freshDb(); await connect(d, dbx); await touch(d);
    await setMeta('dropbox', { ...(await getMeta('dropbox', d)), expiresAt: Date.now() + 3600000 }, d);
    dbx.expire();
    expect((await syncNow(d)).ok).toBe(true);
  });

  it('a revoked connection asks for a sign-in again and keeps the changes waiting', async () => {
    const d = await freshDb(); await connect(d, dbx); await touch(d);
    dbx.expire(); dbx.breakRefresh();
    expect((await syncNow(d)).kind).toBe('signin');
    const s = await status(d);
    expect(s.needsSignIn).toBe(true); expect(s.dirty).toBe(true);
  });

  it('daily copies beyond the kept days are pruned', async () => {
    const list = ['2026-12-19', '2026-11-20', '2026-10-21', '2026-10-20'].map(date => ({ date, path: dailyPath(date) }));
    expect(toPrune(list, '2026-12-19', 60).map(x => x.date)).toEqual(['2026-10-20']);
    const d = await freshDb(); await connect(d, dbx);
    dbx.files.set(dailyPath('2020-01-01'), '{}');
    await touch(d); await syncNow(d);
    expect(dbx.files.has(dailyPath('2020-01-01'))).toBe(false);
    expect((await listDaily(d)).length).toBe(1);
  });

  it('an empty phone finds the copy and restores it, keeping its own PIN and connection, with nothing left to send', async () => {
    const a = await freshDb(); await connect(a, dbx); await touch(a); await syncNow(a);
    const b = openDb('sync-empty-' + ++n);
    await setMeta('pin', { hash: 'new' }, b);
    await connect(b, dbx);
    const copy = await remoteCopy(CURRENT, b);
    expect(copy.visits).toBe(1);
    await restoreRemote(copy, b);
    expect(await b.visits.count()).toBe(2);
    expect((await getMeta('pin', b)).hash).toBe('new');
    expect((await getMeta('dropbox', b)).refresh).toBe('R1');
    expect((await status(b)).dirty).toBe(false);
  });

  it('no copy in Dropbox gives null; disconnect forgets the key', async () => {
    const d = await freshDb(); await connect(d, dbx);
    expect(await remoteCopy(CURRENT, d)).toBeNull();
    await disconnect(d);
    expect((await status(d)).connected).toBe(false);
    expect((await syncNow(d)).skipped).toBe('off');
  });

  it('an empty phone never sends its emptiness over the copy in Dropbox', async () => {
    const a = await freshDb(); await connect(a, dbx); await touch(a); await syncNow(a);
    const before = dbx.files.get(CURRENT);
    const b = openDb('sync-blank-' + ++n); await setMeta('pin', { hash: 'p' }, b); await connect(b, dbx); await touch(b);
    expect((await status(b)).dirty).toBe(false);
    expect((await syncNow(b)).skipped).toBe('empty');
    expect(dbx.files.get(CURRENT)).toBe(before);
  });

  it('a first copy is due right after connecting, even without a change mark', async () => {
    const d = await freshDb(); await connect(d, dbx);
    expect((await status(d)).dirty).toBe(true);
  });

  it('waiting = connected, unsent changes and no copy for a day', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    expect(isWaiting({ connected: true, dirty: true, lastOkAt: '2026-12-18T10:00:00Z' }, now)).toBe(true);
    expect(isWaiting({ connected: true, dirty: true, lastOkAt: '2026-12-19T10:00:00Z' }, now)).toBe(false);
    expect(isWaiting({ connected: true, dirty: false, lastOkAt: null }, now)).toBe(false);
  });
});
