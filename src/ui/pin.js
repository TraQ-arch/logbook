// PIN lock: a salted PBKDF2 hash in the database; re-lock after N hours without use.
// The PIN guards the screen; it does not encrypt the data on the phone.
import { getMeta, setMeta } from '../data/db.js';

const ACTIVE_KEY = 'traq.lastActive';
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

async function derive(pin, saltHex, iterations) {
  const salt = Uint8Array.from(saltHex.match(/../g).map(h => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

export const hasPin = async () => !!(await getMeta('pin'));

export async function setPin(pin) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer), iterations = 150000;
  await setMeta('pin', { salt, iterations, hash: await derive(pin, salt, iterations) });
  await setMeta('pinFails', 0);
}

export async function checkPin(pin) {
  const p = await getMeta('pin'); if (!p) return true;
  const ok = (await derive(pin, p.salt, p.iterations)) === p.hash;
  await setMeta('pinFails', ok ? 0 : ((await getMeta('pinFails')) || 0) + 1);
  return ok;
}
export const pinFails = async () => (await getMeta('pinFails')) || 0;

export function markActive() { try { localStorage.setItem(ACTIVE_KEY, String(Date.now())); } catch { /* private mode */ } }
export function clearActive() { try { localStorage.removeItem(ACTIVE_KEY); } catch { /* */ } }
export function lockDue(hours) {
  let t = 0; try { t = Number(localStorage.getItem(ACTIVE_KEY)) || 0; } catch { /* */ }
  return !t || Date.now() - t > hours * 3600000;
}
