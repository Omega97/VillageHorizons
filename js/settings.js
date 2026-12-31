// ====================== SETTINGS AND STORAGE ======================
// Everything that is remembered by the browser goes through here.

const STORAGE_PREFIX = 'village-horizons-';

/** Read something from the browser. null if it is missing, broken, or if the browser does not allow it */
function readStorage(name) {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_PREFIX + name));
  } catch {
    return null;
  }
}

/** Remember something in the browser. null deletes it */
function writeStorage(name, value) {
  try {
    if (value === null) localStorage.removeItem(STORAGE_PREFIX + name);
    else localStorage.setItem(STORAGE_PREFIX + name, JSON.stringify(value));
  } catch (e) {
    console.warn(`Could not save "${name}":`, e); // The game works anyway
  }
}

// The choices of each setting, as shown in the menu
const SETTINGS = {
  sound: ['off', 'low', 'medium', 'high'],
  animations: ['normal', 'fast', 'off'],
  board: ['3D', '2D'],
  tiltShift: ['off', 'on']
};
const DEFAULT_SETTINGS = { sound: 'medium', animations: 'normal', board: '3D', tiltShift: 'off' };

let savedSettings = {}; // Only what the player has chosen
{
  const saved = readStorage('settings');
  for (const [name, choices] of Object.entries(SETTINGS)) {
    if (choices.includes(saved?.[name])) savedSettings[name] = saved[name];
  }
}

function getSetting(name) {
  if (savedSettings[name]) return savedSettings[name];
  // Until the player chooses, follow the "reduce motion" setting of the system
  if (name === 'animations' && matchMedia('(prefers-reduced-motion: reduce)').matches) return 'off';
  return DEFAULT_SETTINGS[name];
}

function setSetting(name, value) {
  savedSettings[name] = value;
  writeStorage('settings', savedSettings);
  applySettings();
}

/** For what is made with CSS: the animations, and the blur of the tilt-shift */
function applySettings() {
  document.body.classList.toggle('no-motion', getSetting('animations') === 'off');
  document.body.classList.toggle('tilt-shift', getSetting('tiltShift') === 'on');
}

applySettings();
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', applySettings);
