// Synthesised sound for Sunset Strikers. No audio files are shipped: every
// effect is built from oscillators and filtered noise through WebAudio, so
// the game stays a handful of static files and plays offline.
import { mulberry32 } from './random.js';

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
    this.cheerNoise = null;
  }

  // Browsers only allow audio after a user gesture; call this from one.
  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    // One shared noise buffer for the crowd cheer and the kick thump.
    const length = this.context.sampleRate;
    this.cheerNoise = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = this.cheerNoise.getChannelData(0);
    const noise = mulberry32(0x676f616c);
    for (let i = 0; i < length; i += 1) data[i] = noise() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, duration, type, volume, slideTo) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(this.context.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration, volume, filterFreq) {
    if (!this.context || this.muted || !this.cheerNoise) return;
    const now = this.context.currentTime;
    const src = this.context.createBufferSource();
    src.buffer = this.cheerNoise;
    src.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq || 900;
    filter.Q.value = 0.7;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter).connect(gain).connect(this.context.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  // A short thump when a boot meets the ball.
  kick(power) {
    this.tone(150, 0.09, 'triangle', 0.22 * (power || 1), 55);
    this.noise(0.06, 0.1, 500);
  }

  // A soft tap for a short pass.
  pass() {
    this.tone(220, 0.07, 'triangle', 0.14, 130);
  }

  // The referee's whistle: one blast, or three for full time.
  whistle(blasts) {
    if (!this.context || this.muted) return;
    const count = blasts || 1;
    for (let i = 0; i < count; i += 1) {
      const delay = i * 0.28;
      setTimeout(() => this.tone(2350, 0.22, 'square', 0.06), delay * 1000);
      setTimeout(() => this.tone(2450, 0.22, 'square', 0.05), delay * 1000);
    }
  }

  // Crowd roar plus a little rising arpeggio when a goal goes in.
  goalCheer() {
    this.noise(1.6, 0.32, 800);
    this.tone(523, 0.16, 'triangle', 0.12);
    setTimeout(() => this.tone(659, 0.16, 'triangle', 0.12), 110);
    setTimeout(() => this.tone(784, 0.3, 'triangle', 0.14), 220);
  }

  click() {
    this.tone(660, 0.05, 'square', 0.07);
  }
}
