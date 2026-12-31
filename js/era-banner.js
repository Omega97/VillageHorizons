// ====================== NEW ERA ======================
// A banner over the board when a new era begins, with its cards. Any key, click or tap closes it.

const ERA_BANNER_DURATION = 5000; // ms before it closes by itself (default = 5000)
const ERA_BANNER_GUARD = 400;     // ms when the keys do not close it yet: the player was still using cards (default = 400)

let eraBanner = null; // { time, timer }

function showEraBanner() {
  document.getElementById('era-banner-title').textContent = `✨ Era ${ROMAN[game.era]} begins!`;
  const cards = Object.keys(CARD_TEMPLATES).filter(id => CARD_TEMPLATES[id].era === game.era);
  document.getElementById('era-banner-cards').replaceChildren(...cards.map(id => {
    const slot = document.createElement('div');
    slot.className = 'market-deck-card';
    slot.append(createHandStyleCard(id), createMarketEffect(id));
    return slot;
  }));
  const overlay = document.getElementById('era-banner');
  overlay.className = `era-${game.era}`;
  overlay.hidden = false;
  clearTimeout(eraBanner?.timer);
  eraBanner = { time: performance.now(), timer: setTimeout(hideEraBanner, ERA_BANNER_DURATION) };
  animateElement(document.getElementById('era-banner-box'), { transform: ['scale(0.5)', 'scale(1.05)', 'scale(1)'], opacity: [0, 1, 1] }, { duration: 400, easing: 'ease-out' });
  playSound('era');
}

function hideEraBanner() {
  if (!eraBanner) return;
  clearTimeout(eraBanner.timer);
  eraBanner = null;
  document.getElementById('era-banner').hidden = true;
  updateHint();
}

document.getElementById('era-banner').onclick = hideEraBanner;

window.addEventListener('keydown', (e) => {
  if (!eraBanner || e.ctrlKey || e.altKey || e.metaKey) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (!e.repeat && performance.now() - eraBanner.time > ERA_BANNER_GUARD) hideEraBanner();
}, { capture: true });
