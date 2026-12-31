// ====================== SOUND ======================
// Short effects made by the browser: there are no audio files. See playSound() for the names.

const VOLUMES = { off: 0, low: 0.25, medium: 0.6, high: 1 };

// Each effect is a list of notes: [start (s), frequency (Hz), duration (s), volume, wave, final frequency (optional)].
// Wave "noise" is a rustle, and its frequency is the tone of the noise
const SOUNDS = {
  draw: [[0, 1800, 0.09, 0.35, 'noise', 3200]],
  play: [[0, 420, 0.09, 0.3, 'triangle', 620], [0, 1200, 0.05, 0.2, 'noise']],
  build: [[0, 170, 0.12, 0.6, 'triangle', 90], [0, 700, 0.06, 0.4, 'noise'], [0.13, 210, 0.14, 0.6, 'triangle', 110], [0.13, 900, 0.06, 0.4, 'noise']],
  gold: [[0, 1320, 0.12, 0.2, 'sine'], [0.07, 1760, 0.25, 0.2, 'sine']],
  disaster: [[0, 130, 0.9, 0.5, 'sawtooth', 45], [0, 300, 0.9, 0.6, 'noise', 90]],
  blessing: [[0, 659, 0.2, 0.22, 'sine'], [0.1, 880, 0.2, 0.22, 'sine'], [0.2, 1175, 0.5, 0.25, 'sine']],
  era: [[0, 523, 0.18, 0.25, 'triangle'], [0.14, 659, 0.18, 0.25, 'triangle'], [0.28, 784, 0.18, 0.25, 'triangle'], [0.42, 1047, 0.6, 0.3, 'triangle']]
};

let audio = null; // Browsers allow sounds only after the first click or key

for (const type of ['pointerdown', 'keydown']) {
  window.addEventListener(type, () => {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
  }, { capture: true });
}

/** delay: seconds before it starts */
function playSound(name, delay = 0) {
  const volume = VOLUMES[getSetting('sound')];
  if (!audio || volume === 0) return;
  for (const note of SOUNDS[name]) playNote(audio, note, audio.currentTime + delay, volume);
}

function playNote(context, [start, frequency, duration, noteVolume, wave, finalFrequency = frequency], time, volume) {
  const from = time + start;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, from);
  gain.gain.linearRampToValueAtTime(noteVolume * volume * 0.5, from + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, from + duration);
  gain.connect(context.destination);

  let source;
  let tone; // What the frequency changes
  if (wave === 'noise') {
    source = context.createBufferSource();
    source.buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = source.buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    tone = context.createBiquadFilter();
    tone.type = 'bandpass';
    source.connect(tone).connect(gain);
  } else {
    source = tone = context.createOscillator();
    source.type = wave;
    source.connect(gain);
  }
  tone.frequency.setValueAtTime(frequency, from);
  tone.frequency.exponentialRampToValueAtTime(finalFrequency, from + duration);
  source.start(from);
  source.stop(from + duration);
}
