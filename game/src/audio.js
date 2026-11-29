let audioCtx = null;
let soundOn = true;

export function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioCtx = new AudioContextClass();
  }
  return audioCtx;
}

export function setSoundOn(on) {
  soundOn = Boolean(on);
}

export function isSoundOn() {
  return soundOn;
}

export function playImpact(strength) {
  if (!soundOn || !audioCtx) return;
  const now = audioCtx.currentTime;
  const volume = 0.12 * strength;
  const oscillator = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(90 - 40 * strength, now);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  oscillator.connect(gain);
  gain.connect(audioCtx.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.18);
}

export function playExplosion() {
  if (!soundOn || !audioCtx) return;
  const now = audioCtx.currentTime;
  const duration = 0.4;
  const buffer = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * duration), audioCtx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

  const source = audioCtx.createBufferSource();
  const filter = audioCtx.createBiquadFilter();
  const gain = audioCtx.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(400, now);
  gain.gain.setValueAtTime(0.25, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  source.start(now);
  source.stop(now + duration);
}

export function playUiClick() {
  if (!soundOn || !audioCtx) return;
  const now = audioCtx.currentTime;
  const oscillator = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  oscillator.type = 'square';
  oscillator.frequency.setValueAtTime(660, now);
  gain.gain.setValueAtTime(0.05, now);
  oscillator.connect(gain);
  gain.connect(audioCtx.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.03);
}

export function playContractCleared() {
  if (!soundOn || !audioCtx) return;
  const now = audioCtx.currentTime;
  const notes = [
    { frequency: 659.25, start: 0 },
    { frequency: 783.99, start: 0.15 },
  ];
  for (const note of notes) {
    const oscillator = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(note.frequency, now + note.start);
    gain.gain.setValueAtTime(0.12, now + note.start);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + 0.15);
    oscillator.connect(gain);
    gain.connect(audioCtx.destination);
    oscillator.start(now + note.start);
    oscillator.stop(now + note.start + 0.15);
  }
}
