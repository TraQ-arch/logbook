// Dropbox sync (Olivier, 19 Dec): TraQ keeps its live data on the phone and sends a full copy to its own Dropbox
// folder (Dropbox › Apps › TraQ) after meaningful changes: a current file, replaced each time, and one copy per day
// kept for settings.syncKeepDays days. Sign-in is Dropbox's own page (OAuth 2 with PKCE, no secret in the code);
// the long-lived refresh key stays in this phone's database (never in a backup file). On an empty phone TraQ looks
// for the current copy and offers to restore it.
import { db, getMeta, setMeta, currentSettings, onTouch, isEmpty } from './db.js';
import { makeBackup, restoreBackup, validateBackup } from './store.js';
import { todayISO } from '../engine/everyday.js';

export const APP_KEY = '93gulhe19gqgsna';          // the Dropbox app's public key (app folder access)
const AUTH = 'https://www.dropbox.com/oauth2/authorize';
const TOKEN = 'https://api.dropboxapi.com/oauth2/token';
const API = 'https://api.dropboxapi.com/2/';
const CONTENT = 'https://content.dropboxapi.com/2/';
export const CURRENT = '/TraQ_current.json';
export const DAILY = '/daily';
export const dailyPath = date => `${DAILY}/TraQ_${date}.json`;
const PENDING = 'traq.dropboxPending';             // verifier and state, across the trip to Dropbox and back
const QUIET_MS = 15000;                            // a copy goes out after 15 s without changes

let fetcher = (...a) => fetch(...a);
export const _setFetch = f => { fetcher = f; };   // tests
const redirectUri = () => (typeof location !== 'undefined' ? location.origin + (import.meta.env?.BASE_URL || '/') : 'https://traq-arch.github.io/logbook/');

// ---------- state, for the screens ----------
const listeners = new Set();
export const onSyncChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const changed = () => listeners.forEach(f => { try { f(); } catch {} });

export async function status(d = db) {
  const conn = await getMeta('dropbox', d), st = (await getMeta('syncState', d)) || {};
  const lastChangeAt = await getMeta('lastChangeAt', d);
  // Unsent: a change since the last copy, or no copy yet at all (an empty phone is never "unsent": see syncNow)
  const dirty = !st.lastOkAt ? !(await isEmpty(d)) : !!lastChangeAt && (!st.syncedChangeAt || lastChangeAt > st.syncedChangeAt);
  return {
    connected: !!conn?.refresh, needsSignIn: !!conn?.lost, account: conn?.account || null,
    lastOkAt: st.lastOkAt || null, lastError: st.lastError || null, lastTryAt: st.lastTryAt || null,
    visits: st.visits ?? null, dailyCount: st.dailyCount ?? null, dirty, busy,
  };
}
/** "waiting": connected, unsent changes, and no copy for a day (or never). */
export function isWaiting(s, now = Date.now(), hours = 24) {
  return s.connected && s.dirty && (!s.lastOkAt || now - Date.parse(s.lastOkAt) > hours * 3600000);
}

// ---------- PKCE sign-in ----------
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function makeVerifier() { return b64url(crypto.getRandomValues(new Uint8Array(48))); }
export async function challengeOf(verifier) { return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))); }

/** Leaves TraQ for Dropbox's sign-in page; Dropbox sends the phone back to TraQ with a code. */
export async function startConnect() {
  const verifier = makeVerifier(), state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  localStorage.setItem(PENDING, JSON.stringify({ verifier, state, at: Date.now() }));
  const q = new URLSearchParams({ client_id: APP_KEY, response_type: 'code', code_challenge: await challengeOf(verifier), code_challenge_method: 'S256',
    token_access_type: 'offline', redirect_uri: redirectUri(), state });
  location.assign(`${AUTH}?${q}`);
}

/** On start: if Dropbox just sent us back, swap the code for keys. Returns null, { ok: true } or { error }. */
let notice = null;
/** The outcome of the last sign-in, once (Home and Settings show it). */
export const takeNotice = () => { const n = notice; notice = null; return n; };
export async function finishConnect(search = typeof location !== 'undefined' ? location.search : '', d = db) {
  const r0 = await finishConnect0(search, d);
  if (r0) notice = r0;
  return r0;
}
async function finishConnect0(search, d) {
  const p = new URLSearchParams(search);
  if (!p.has('code') && !p.has('error')) return null;
  const clean = () => { try { history.replaceState(history.state, '', redirectUri()); } catch {} };
  let pending = null; try { pending = JSON.parse(localStorage.getItem(PENDING) || 'null'); } catch {}
  localStorage.removeItem(PENDING);
  clean();
  if (p.has('error')) return { error: p.get('error') === 'access_denied' ? 'Dropbox access was not allowed.' : 'Dropbox sign-in failed.' };
  if (!pending || pending.state !== p.get('state')) return { error: 'Dropbox sign-in could not be matched; try again.' };
  const r = await fetcher(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: p.get('code'), grant_type: 'authorization_code', client_id: APP_KEY, code_verifier: pending.verifier, redirect_uri: redirectUri() }) });
  if (!r.ok) return { error: 'Dropbox sign-in failed (' + r.status + ').' };
  const t = await r.json();
  const conn = { refresh: t.refresh_token, access: t.access_token, expiresAt: Date.now() + (t.expires_in || 14400) * 1000, accountId: t.account_id, at: new Date().toISOString() };
  await setMeta('dropbox', conn, d);
  try { const a = await call('users/get_current_account', null, d); conn.account = a?.name?.display_name || a?.email || null; await setMeta('dropbox', conn, d); } catch {}
  changed();
  return { ok: true };
}

async function accessToken(d = db, force = false) {
  const conn = await getMeta('dropbox', d);
  if (!conn?.refresh) throw new SyncError('not connected', 'off');
  if (!force && conn.access && conn.expiresAt - 60000 > Date.now()) return conn.access;
  const r = await fetcher(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: conn.refresh, client_id: APP_KEY }) });
  if (r.status === 400 || r.status === 401) { await setMeta('dropbox', { ...conn, access: null, lost: true }, d); changed(); throw new SyncError('Dropbox sign-in needed again', 'signin'); }
  if (!r.ok) throw new SyncError('Dropbox not reachable (' + r.status + ')', 'net');
  const t = await r.json();
  await setMeta('dropbox', { ...conn, access: t.access_token, expiresAt: Date.now() + (t.expires_in || 14400) * 1000, lost: false }, d);
  return t.access_token;
}
export class SyncError extends Error { constructor(m, kind) { super(m); this.kind = kind; } }

// One Dropbox call; an expired key is renewed once
async function call(endpoint, body, d = db, { content = false, arg = null, data = null, raw = false } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const tok = await accessToken(d, attempt > 0);
    const headers = { Authorization: 'Bearer ' + tok };
    let payload;
    if (content) { headers['Dropbox-API-Arg'] = JSON.stringify(arg); if (data != null) { headers['Content-Type'] = 'application/octet-stream'; payload = data; } }
    else if (body != null) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    let r;
    try { r = await fetcher((content ? CONTENT : API) + endpoint, { method: 'POST', headers, body: payload }); }
    catch { throw new SyncError('No network', 'net'); }
    if (r.status === 401 && attempt === 0) continue;
    if (r.status === 409) { const e = await r.json().catch(() => ({})); const err = new SyncError(e.error_summary || 'conflict', 'conflict'); err.summary = e.error_summary || ''; throw err; }
    if (!r.ok) throw new SyncError('Dropbox error ' + r.status, 'net');
    return raw ? r.text() : r.json();
  }
}
const notFound = e => e instanceof SyncError && e.kind === 'conflict' && /not_found/.test(e.summary || '');

export const upload = (path, text, d = db) => call('files/upload', null, d, { content: true, arg: { path, mode: 'overwrite', autorename: false, mute: true }, data: new Blob([text], { type: 'application/octet-stream' }) });
export async function download(path, d = db) {
  try { return await call('files/download', null, d, { content: true, arg: { path }, raw: true }); }
  catch (e) { if (notFound(e)) return null; throw e; }
}
export async function listDaily(d = db) {
  let out = [], res;
  try { res = await call('files/list_folder', { path: DAILY }, d); }
  catch (e) { if (notFound(e)) return []; throw e; }
  out.push(...res.entries);
  while (res.has_more) { res = await call('files/list_folder/continue', { cursor: res.cursor }, d); out.push(...res.entries); }
  return out.filter(e => e['.tag'] === 'file' && /^TraQ_\d{4}-\d{2}-\d{2}\.json$/.test(e.name))
    .map(e => ({ path: e.path_display || `${DAILY}/${e.name}`, date: e.name.slice(5, 15), size: e.size })).sort((a, b) => (a.date < b.date ? 1 : -1));
}
/** Daily copies older than keepDays (by their date in the name), newest first given. */
export function toPrune(list, today, keepDays) {
  const cut = new Date(Date.parse(today + 'T00:00:00Z') - (keepDays - 1) * 86400000).toISOString().slice(0, 10);
  return list.filter(x => x.date < cut);
}

// ---------- sending a copy ----------
let busy = false, again = false, timer = null;
export async function syncNow(d = db) {
  if (busy) { again = true; return { queued: true }; }
  const conn = await getMeta('dropbox', d); if (!conn?.refresh || conn.lost) return { skipped: 'off' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { skipped: 'offline' };
  // Never send an empty phone: it would replace the good copy in Dropbox (the wiped-phone case)
  if (await isEmpty(d)) return { skipped: 'empty' };
  busy = true; changed();
  const st = (await getMeta('syncState', d)) || {};
  try {
    const changeAt = await getMeta('lastChangeAt', d);
    const b = await makeBackup(d);
    const text = JSON.stringify(b);
    const s = await currentSettings(d), today = todayISO(s.timezone);
    await upload(CURRENT, text, d);
    await upload(dailyPath(today), text, d);
    const next = { ...st, lastOkAt: new Date().toISOString(), lastTryAt: new Date().toISOString(), lastError: null, syncedChangeAt: changeAt || st.syncedChangeAt || null,
      visits: b.tables.visits.filter(v => v.state === 'logged').length };
    if (st.prunedOn !== today) {   // once a day: drop daily copies beyond the kept days
      const list = await listDaily(d);
      for (const x of toPrune(list, today, s.syncKeepDays || 60)) { try { await call('files/delete_v2', { path: x.path }, d); } catch {} }
      next.prunedOn = today; next.dailyCount = list.length - toPrune(list, today, s.syncKeepDays || 60).length;
    }
    await setMeta('syncState', next, d);
    return { ok: true };
  } catch (e) {
    await setMeta('syncState', { ...st, lastTryAt: new Date().toISOString(), lastError: e.message || String(e) }, d);
    return { error: e.message || String(e), kind: e.kind };
  } finally {
    busy = false; changed();
    if (again) { again = false; syncSoon(1000, d); }
  }
}
/** A copy soon: after `ms` without further changes (changes push it back). */
export function syncSoon(ms = QUIET_MS, d = db) {
  clearTimeout(timer);
  timer = setTimeout(() => { timer = null; syncNow(d); }, ms);
}
/** Unsent changes go out now (leaving the screen, opening TraQ, coming back online). */
export async function flushIfDirty(d = db) {
  const s = await status(d);
  if (s.connected && !s.needsSignIn && s.dirty) { clearTimeout(timer); timer = null; return syncNow(d); }
  return { skipped: 'clean' };
}
let started = false;
export function startSync(d = db) {
  if (started || typeof window === 'undefined') return; started = true;
  onTouch(() => syncSoon(QUIET_MS, d));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushIfDirty(d); });
  window.addEventListener('pagehide', () => flushIfDirty(d));
  window.addEventListener('online', () => flushIfDirty(d));
  setInterval(() => flushIfDirty(d), 10 * 60000);   // a safety net while TraQ stays open
  flushIfDirty(d);
}

// ---------- the copy in Dropbox, for an empty phone or a restore ----------
export async function remoteCopy(path = CURRENT, d = db) {
  const text = await download(path, d);
  if (text == null) return null;
  let b; try { b = JSON.parse(text); } catch { throw new SyncError('The copy in Dropbox is damaged.', 'bad'); }
  const err = validateBackup(b); if (err) throw new SyncError(err, 'bad');
  const t = b.tables;
  return { backup: b, path, createdAt: b.createdAt, visits: t.visits.filter(v => v.state === 'logged').length, employees: t.employees.length, locations: t.locations.length };
}
export async function restoreRemote(copy, d = db) {
  await restoreBackup(d, copy.backup);
  // What was restored is what Dropbox holds: nothing to send back
  const st = (await getMeta('syncState', d)) || {};
  await setMeta('syncState', { ...st, syncedChangeAt: await getMeta('lastChangeAt', d), lastOkAt: st.lastOkAt || copy.createdAt }, d);
  changed();
}

export async function disconnect(d = db) {
  const conn = await getMeta('dropbox', d);
  if (conn?.access) { try { await fetcher(API + 'auth/token/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + conn.access } }); } catch {} }
  await d.meta.delete('dropbox');
  changed();
}
