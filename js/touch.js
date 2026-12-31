// ====================== TAPS ======================
// Some phone browsers ignore a tap that comes right after a drag (for example, when placing a card and then
// choosing a tile). When a finger taps and no click arrives, the game makes the click by itself.

const TAP_MAX_DURATION = 500; // ms. A longer press is not a tap (default = 500)
const TAP_CLICK_DELAY = 50;   // ms to wait for the click of the browser (default = 50)

let tap = null; // The last press with a finger: { id, target, x, y, time, isClicked, isReplaced }

window.addEventListener('pointerdown', (e) => {
  tap = e.pointerType === 'mouse' || !e.isPrimary ? null : {
    id: e.pointerId, target: e.target, x: e.clientX, y: e.clientY, time: performance.now(), isClicked: false, isReplaced: false
  };
}, { capture: true });

window.addEventListener('pointerup', (e) => {
  const current = tap;
  if (!current || e.pointerId !== current.id) return;
  if (Math.hypot(e.clientX - current.x, e.clientY - current.y) >= TOUCH_THRESHOLD) return;
  if (performance.now() - current.time > TAP_MAX_DURATION) return;

  setTimeout(() => {
    if (tap !== current || current.isClicked || !current.target.isConnected) return;
    current.isReplaced = true;
    current.target.click();
  }, TAP_CLICK_DELAY);
}, { capture: true });

window.addEventListener('click', (e) => {
  if (!tap || !e.isTrusted || e.detail === 0) return; // detail 0: a button pressed with the keyboard
  if (tap.isReplaced) { // The click of the browser came late: it has already been replaced
    e.stopImmediatePropagation();
    e.preventDefault();
  }
  tap.isClicked = true;
}, { capture: true });
