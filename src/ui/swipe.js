// Drag a bottom sheet down by its handle to close it (Olivier, 30 Dec). The sheet follows the thumb and the page behind
// clears; let go past a quarter of its height, or with a quick flick, and it leaves; otherwise it comes back up.
// use:swipeDown={close} on the sheet, whose first child is the handle (.grab or .gz). With { close, body: true }, a pull
// anywhere on the sheet works too once it is scrolled to its top.
export const HANDLE = 48;                                   // the top strip that counts as the handle, in px
export const leaves = (dy, height, speed) => dy > 0 && (dy > Math.min(160, height * 0.25) || (dy > 24 && speed > 0.35));

export function swipeDown(node, arg) {
  let opt = typeof arg === 'function' ? { close: arg } : arg;
  let s = null, busy = false;
  const dim = () => { const p = node.previousElementSibling; return p && /\b(t?dim|scrim)\b/.test(p.className) ? p : null; };
  const put = (y, ms) => {
    const d = dim(), h = node.offsetHeight || 1;
    node.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.2, 0, 0, 1)` : 'none'; node.style.transform = y ? `translateY(${y}px)` : '';
    if (d) { d.style.transition = ms ? `opacity ${ms}ms linear` : 'none'; d.style.opacity = y ? String(Math.max(0, 1 - y / h)) : ''; }
  };
  const start = e => {
    if (busy || e.touches.length !== 1) { s = null; return; }
    const t = e.touches[0], handle = t.clientY - node.getBoundingClientRect().top <= HANDLE;
    if (!handle && !(opt.body && node.scrollTop <= 0)) return;
    s = { x: t.clientX, y: t.clientY, handle, on: false, dy: 0, pts: [[e.timeStamp, t.clientY]] };
  };
  const move = e => {
    if (!s) return;
    if (e.touches.length !== 1) { end(); return; }
    const t = e.touches[0], dy = t.clientY - s.y, dx = t.clientX - s.x;
    if (!s.on) {
      if (Math.hypot(dx, dy) < 6) { if (s.handle && e.cancelable) e.preventDefault(); return; }
      if (dy <= 0 || Math.abs(dx) > dy) { s = null; return; }   // a scroll or a sideways drag: leave it alone
      s.on = true;
    }
    if (e.cancelable) e.preventDefault();
    s.pts.push([e.timeStamp, t.clientY]); while (s.pts.length > 2 && e.timeStamp - s.pts[0][0] > 120) s.pts.shift();
    s.dy = Math.max(0, dy); put(s.dy);
  };
  const end = e => {
    const g = s; s = null; if (!g?.on) return;
    // Speed over the last moments; a thumb that stopped before letting go is no flick
    const a = g.pts[0], z = g.pts[g.pts.length - 1], still = !e || e.timeStamp - z[0] > 100;
    const speed = still || z[0] <= a[0] ? 0 : (z[1] - a[1]) / (z[0] - a[0]), h = node.offsetHeight;
    if (e?.type !== 'touchcancel' && leaves(g.dy, h, speed)) {
      busy = true; put(h + 20, 180);
      // Hidden before closing, so that the usual leaving motion does not show it a second time
      setTimeout(() => { node.style.visibility = 'hidden'; const d = dim(); if (d) d.style.visibility = 'hidden'; opt.close(); setTimeout(() => { if (node.isConnected && !node.inert) { busy = false; node.style.visibility = ''; const q = dim(); if (q) q.style.visibility = ''; put(0); } }, 500); }, 180);
    } else put(0, 200);
  };
  node.addEventListener('touchstart', start, { passive: true }); node.addEventListener('touchmove', move, { passive: false });
  node.addEventListener('touchend', end); node.addEventListener('touchcancel', end);
  return {
    update(a) { opt = typeof a === 'function' ? { close: a } : a; },
    destroy() { node.removeEventListener('touchstart', start); node.removeEventListener('touchmove', move); node.removeEventListener('touchend', end); node.removeEventListener('touchcancel', end); },
  };
}
