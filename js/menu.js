// ====================== MENU AND GAME OVER ======================
// Two windows made of buttons. Keys: the arrows move between the buttons, Space / Enter press one, Escape closes the menu.

const MENU_LABELS = { off: 'Off', on: 'On', low: 'Low', medium: 'Medium', high: 'High', normal: 'Normal', fast: 'Fast', '3D': '3D', '2D': '2D' };

function showMenu() {
  renderMenu();
  document.querySelector('#menu-window details').open = !isTouching; // Mostly keys: not useful on a phone
  document.getElementById('menu-overlay').hidden = false;
  document.getElementById('menu-window').scrollTop = 0; // On small screens it can be taller than the window
  document.querySelector('#menu-window [aria-pressed="true"]').focus({ preventScroll: true });
}

function hideMenu() {
  document.getElementById('menu-overlay').hidden = true;
}

/** One group of buttons for each setting, with the current choice highlighted */
function renderMenu() {
  document.querySelectorAll('#menu-overlay [data-setting]').forEach(group => {
    const name = group.dataset.setting;
    group.replaceChildren(...SETTINGS[name].map(choice => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = MENU_LABELS[choice];
      button.dataset.choice = choice;
      button.className = 'window-button';
      button.setAttribute('aria-pressed', choice === getSetting(name));
      button.onclick = () => {
        setSetting(name, choice);
        if (name === 'sound') playSound('gold'); // To hear the volume
        renderMenu();
        group.querySelector(`[data-choice="${choice}"]`).focus();
      };
      return button;
    }));
  });
}

/** Years completed, then the highest population */
function isBetterResult(result, best) {
  return !best || result.years > best.years || (result.years === best.years && result.population > best.population);
}

function showGameOver() {
  deleteSave();
  stopHints();
  const { structures } = game.board;
  const result = { years: game.year - 1, population: game.maxCitizens, era: game.era };
  const saved = readStorage('best');
  const best = Number.isInteger(saved?.years) && Number.isInteger(saved?.population) ? saved : null;
  const isBest = isBetterResult(result, best);
  if (isBest) writeStorage('best', result);

  const rows = [
    ['📅 Years survived', result.years],
    ['👥 Highest population', result.population],
    ['✨ Era reached', ROMAN[result.era]],
    ['🏠 Buildings', structures.size]
  ];
  document.getElementById('game-over-stats').replaceChildren(...rows.flatMap(([label, value]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    return [dt, dd];
  }));
  document.getElementById('game-over-best').textContent = isBest
    ? '🏆 This is your best result!'
    : `Your best: ${best.years} years, ${best.population} citizens`;
  document.getElementById('game-over-overlay').hidden = false;
  document.getElementById('game-over-new').focus();
}

document.getElementById('btn-menu').onclick = () => { if (game) showMenu(); };
document.getElementById('menu-close').onclick = hideMenu;
document.getElementById('menu-overlay').onclick = (e) => { if (e.target.id === 'menu-overlay') hideMenu(); };
document.getElementById('menu-new-game').onclick = async () => {
  if (await showConfirm('Start a new game? This village will be lost.')) startNewGame();
  else document.getElementById('menu-new-game').focus();
};
document.getElementById('game-over-new').onclick = startNewGame;

// Capture: while one of these windows is open, the keys do nothing else
window.addEventListener('keydown', (e) => {
  const overlay = ['menu-overlay', 'game-over-overlay'].map(id => document.getElementById(id)).find(el => !el.hidden);
  if (!overlay || isOverlayOpen('dialog-overlay') || e.ctrlKey || e.altKey || e.metaKey) return;
  e.stopImmediatePropagation();

  const key = WASD[e.key.toLowerCase()] || e.key;
  const buttons = [...overlay.querySelectorAll('button')];
  const current = buttons.indexOf(document.activeElement);
  if (key.startsWith('Arrow')) {
    e.preventDefault();
    const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
    buttons[(Math.max(current, 0) + step + buttons.length) % buttons.length].focus();
  } else if (key === ' ' || key === 'Enter') {
    e.preventDefault();
    if (!e.repeat && current >= 0) buttons[current].click();
  } else if ((key === 'Escape' || key.toLowerCase() === 'm') && overlay.id === 'menu-overlay') {
    e.preventDefault();
    hideMenu();
  }
}, { capture: true });
