import { describe, it, expect } from 'vitest';
import { leaves } from '../src/ui/swipe.js';
describe('swipe a sheet down', () => {
  it('leaves past a quarter of its height, at most 160 px', () => { expect(leaves(101, 400, 0)).toBe(true); expect(leaves(99, 400, 0)).toBe(false); expect(leaves(161, 800, 0)).toBe(true); });
  it('leaves on a quick flick, not on a small twitch', () => { expect(leaves(40, 700, 0.9)).toBe(true); expect(leaves(12, 700, 2)).toBe(false); });
  it('never leaves upwards', () => { expect(leaves(-200, 400, 3)).toBe(false); });
});
