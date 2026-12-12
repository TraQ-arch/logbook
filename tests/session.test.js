import { describe, it, expect } from 'vitest';
import { recall, keepIn, forget, visibility, onSessionReset, SESSION_MS } from '../src/ui/session.js';
describe('session memory', () => {
  it('keeps copies, forgets by prefix', () => {
    const o = { q: 'a' }; keepIn('logs', o); o.q = 'b';
    expect(recall('logs', null)).toEqual({ q: 'a' });
    keepIn('logs:month', '2026-11'); forget('logs');
    expect(recall('logs', 'none')).toBe('none'); expect(recall('logs:month', 'none')).toBe('none');
  });
  it('resets after more than 10 minutes off screen, not before', () => {
    let n = 0; onSessionReset(() => n++);
    keepIn('explore', { sort: 'value' });
    visibility(true, 0); expect(visibility(false, SESSION_MS - 1000)).toBe(false); expect(recall('explore', null)).toEqual({ sort: 'value' });
    visibility(true, 0); expect(visibility(false, SESSION_MS + 1000)).toBe(true);
    expect(recall('explore', null)).toBe(null); expect(n).toBe(1);
  });
});
