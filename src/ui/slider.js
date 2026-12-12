// A steady slider (rating, quick-add Beau / Size / Tech): only a tap or a clearly sideways drag sets a value.
// A swipe that starts on the slider scrolls the page, and a touch that only stops a moving page (fling) is not a tap.
// Thresholds from the 11 Dec phone report: a sideways drag of 14 px, 2.5 × more sideways than vertical.
let lastScroll = 0;
if (typeof window !== 'undefined') window.addEventListener('scroll', () => (lastScroll = Date.now()), { capture: true, passive: true });

// set(fraction 0–1, event). Returns the four pointer handlers for the track element.
export function steadySlider(set) {
  let drag = null;
  const at = e => { const r = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  return {
    onpointerdown(e) { drag = { x: e.clientX, y: e.clientY, t: Date.now(), on: false, still: Date.now() - lastScroll > 250 }; },
    onpointermove(e) {
      if (!drag) return;
      if (e.pointerType === 'mouse' && !e.buttons) { drag = null; return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dy) > 6) { drag = null; return; }
        if (Math.abs(dx) > 14 && Math.abs(dx) > 2.5 * Math.abs(dy)) { drag.on = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} }
      }
      if (drag.on) set(at(e), e);
    },
    onpointerup(e) {
      const tap = drag && !drag.on && drag.still && Date.now() - drag.t < 400 && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6 && Date.now() - lastScroll > 250;
      if (drag && (drag.on || tap)) set(at(e), e);
      drag = null;
    },
    onpointercancel() { drag = null; },
  };
}
