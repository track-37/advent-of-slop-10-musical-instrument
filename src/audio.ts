// The organ's voice, built entirely from the Web Audio API — no samples, no server.
//
// The shape of the sound follows what is known about real pipes: a rank's colour is the
// set of relative harmonic amplitudes (additive synthesis), a pipe speaks in 5–50 ms with
// no decay while the key is held and falls away in a tenth of a second after it, flue
// pipes begin with a short heterochromatic "chiff", reeds do not chiff but buzz, and the
// whole instrument sits in a generated stone-room reverb whose brightness follows the
// blower, because real organs grow bright as the wind comes up.

import type { Stop } from './stops';
import { DIV_OF_BOARD, DEFAULT_REG, STOPS } from './stops';

const NOTE_LEVEL = 0.16; // one drawn rank under one note
const MAX_NOTES = 18; // simultaneous notes before the oldest is released
const WIND_GATE = 0.05; // below this the organ cannot speak at all
const TREM_RATE = 6.5; // Hz of the tremulant's pulsing

interface Voice {
  oscs: OscillatorNode[];
  gain: GainNode;
  release: number;
  bell: boolean;
  end?: number;
}

interface ActiveNote {
  startedAt: number;
  voices: Voice[];
  timer?: number;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buf;
}

// Reed tongues saturate: a tanh curve adds the odd harmonics a metal reed gets under
// pressure, smoothly rather than harshly.
function reedCurve(): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(n);
  const k = Math.tanh(1.7);
  for (let i = 0; i < n; i += 1) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(1.7 * x) / k;
  }
  return curve;
}

export class OrganEngine {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private waves = new Map<string, PeriodicWave>();
  // Each division keeps its own drawn stops, as on a real console: a key sounds only the
  // chorus of the division its keyboard commands.
  private drawnByDiv = new Map<string, Set<string>>(
    Object.entries(DEFAULT_REG).map(([div, ids]) => [div, new Set(ids)]),
  );
  // The tremulant is not a division's voice but a pulsing of the wind itself.
  private tremOn = false;
  private active = new Map<string, ActiveNote>();
  private wind = 0.5;

  private noteBus: GainNode | null = null;
  private reedIn: BiquadFilterNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private cymBus: GainNode | null = null; // kept as the effects bus: applause dry+wet, past the wind valve
  private windGain: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private brightness: BiquadFilterNode | null = null;
  private tremDepth: GainNode | null = null;

  /** Creates the context on the first gesture and keeps it alive; browsers require one. */
  ensure(): void {
    if (this.ctx === null) this.build();
    if (this.ctx !== null && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get running(): boolean {
    return this.ctx !== null;
  }

  isDrawn(id: string): boolean {
    if (id === 'tremulant') return this.tremOn;
    const stop = STOPS.find((s) => s.id === id);
    return stop !== undefined && (this.drawnByDiv.get(stop.division)?.has(id) ?? false);
  }

  /** Draws a stop in or pushes it out, in its own division; returns whether it is drawn. */
  toggleStop(id: string): boolean {
    if (id === 'tremulant') {
      this.tremOn = !this.tremOn;
      if (this.ctx !== null) {
        this.tremDepth?.gain.setTargetAtTime(this.tremOn ? 0.3 : 0, this.ctx.currentTime, 0.05);
      }
      return this.tremOn;
    }
    const stop = STOPS.find((s) => s.id === id);
    if (stop === undefined) return false;
    const set = this.drawnByDiv.get(stop.division);
    if (set === undefined) return false;
    if (set.has(id)) set.delete(id);
    else set.add(id);
    return set.has(id);
  }

  setWind(w: number): void {
    this.wind = clamp01(w);
    this.applyWind();
  }

  private build(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.noise = makeNoise(ctx);

    // Master chain, right to left: a safety limiter, a brightness filter that follows the
    // wind, the tremulant's pulsing gain, and the wind itself — the blower's valve.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 8;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.2;
    const brightness = ctx.createBiquadFilter();
    brightness.type = 'lowpass';
    brightness.Q.value = 0.5;
    const trem = ctx.createGain();
    trem.gain.value = 1;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windGain.connect(trem);
    trem.connect(brightness);
    brightness.connect(limiter);
    limiter.connect(ctx.destination);
    this.windGain = windGain;
    this.brightness = brightness;

    // Tremulant: an LFO wiggling the trem gain, depth 0 until the peg is drawn.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = TREM_RATE;
    const depth = ctx.createGain();
    depth.gain.value = 0;
    lfo.connect(depth);
    depth.connect(trem.gain);
    lfo.start();
    this.tremDepth = depth;

    // A generated stone-room impulse: decaying noise with a few early reflections.
    const conv = ctx.createConvolver();
    conv.buffer = this.makeIR(2.4);
    const wetNote = ctx.createGain();
    wetNote.gain.value = 0.3;
    const wetCym = ctx.createGain();
    wetCym.gain.value = 0.45;
    conv.connect(wetNote);
    conv.connect(wetCym);
    wetNote.connect(windGain);
    wetCym.connect(trem); // the applause ignores the blower; the audience did not bring it

    // The keyboards' bus: dry plus reverb, into the wind.
    this.noteBus = ctx.createGain();
    const dryNote = ctx.createGain();
    dryNote.gain.value = 0.9;
    this.noteBus.connect(dryNote);
    dryNote.connect(windGain);
    this.noteBus.connect(conv);

    // Reeds run through a shared saturator into a lowpass whose cutoff follows the wind:
    // a real trumpet rank grows brighter and sharper as the pressure comes up.
    this.reedIn = ctx.createBiquadFilter();
    this.reedIn.type = 'lowpass';
    this.reedIn.Q.value = 0.8;
    this.reedIn.frequency.value = 4000;
    this.reedIn.connect(this.noteBus);
    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = reedCurve();
    this.shaper.oversample = '2x';
    this.shaper.connect(this.reedIn);

    // Effects bus (applause): dry and wet, but past the wind valve.
    this.cymBus = ctx.createGain();
    const dryCym = ctx.createGain();
    dryCym.gain.value = 0.8;
    this.cymBus.connect(dryCym);
    dryCym.connect(trem);
    this.cymBus.connect(conv);

    // The wind bed: a faint hum of air in the chest, scaling with the blower.
    const bed = ctx.createBufferSource();
    bed.buffer = this.noise;
    bed.loop = true;
    const bedLP = ctx.createBiquadFilter();
    bedLP.type = 'lowpass';
    bedLP.frequency.value = 240;
    const bedG = ctx.createGain();
    bedG.gain.value = 0;
    bed.connect(bedLP);
    bedLP.connect(bedG);
    bedG.connect(trem);
    bed.start();
    this.bedGain = bedG;

    this.applyWind();
  }

  private applyWind(): void {
    if (this.ctx === null) return;
    const t = this.ctx.currentTime;
    // Three times as loud at full wind as the old curve gave at half: the headroom to
    // actually sit at 100%, and a gentle 50% to open with.
    const speaking = this.wind < WIND_GATE ? 0 : 3 * this.wind * this.wind;
    this.windGain?.gain.setTargetAtTime(speaking, t, 0.06);
    this.bedGain?.gain.setTargetAtTime(0.028 * this.wind * this.wind, t, 0.1);
    this.brightness?.frequency.setTargetAtTime(1600 + this.wind * 9500, t, 0.1);
    this.reedIn?.frequency.setTargetAtTime(1100 + this.wind * 6800, t, 0.1);
  }

  private makeIR(seconds: number): AudioBuffer {
    const ctx = this.ctx as AudioContext;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i += 1) {
        const x = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 2.6);
      }
      // Early reflections, mirrored between the ears, give the room a shape.
      const reflections: [number, number][] = [[17, 0.5], [31, 0.38], [47, 0.3], [68, 0.2], [90, 0.14]];
      for (const [ms, amp] of reflections) {
        const i = Math.floor((ms / 1000) * ctx.sampleRate) + ch * 13;
        if (i < len) data[i] = (data[i] ?? 0) + amp * (ch === 0 ? 1 : -1);
      }
    }
    return buf;
  }

  private wave(stop: Stop): PeriodicWave {
    return this.waveOf(stop.id, stop.harmonics);
  }

  private waveOf(id: string, harmonics: number[]): PeriodicWave {
    const cached = this.waves.get(id);
    if (cached !== undefined) return cached;
    const ctx = this.ctx as AudioContext;
    const n = harmonics.length;
    const imag = new Float32Array(n);
    for (let i = 1; i < n; i += 1) imag[i] = harmonics[i] ?? 0;
    const wave = new PeriodicWave(ctx, { real: new Float32Array(n), imag });
    this.waves.set(id, wave);
    return wave;
  }

  noteOn(board: string, midi: number): void {
    if (this.ctx === null) return;
    const key = `${board}:${midi}`;
    if (this.active.has(key)) return;
    if (this.active.size >= MAX_NOTES) {
      let oldest: [string, ActiveNote] | undefined;
      for (const entry of this.active) {
        if (oldest === undefined || entry[1].startedAt < oldest[1].startedAt) oldest = entry;
      }
      if (oldest !== undefined) this.release(oldest[0]);
    }
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const f0 = 440 * Math.pow(2, (midi - 69) / 12);
    const voices: Voice[] = [];
    let bellEnd = 0;
    // Only the division this keyboard commands sounds; the rest of the organ keeps quiet.
    const drawn = this.drawnByDiv.get(DIV_OF_BOARD[board] ?? 'great');
    for (const stop of STOPS) {
      if (stop.kind === 'effect' || drawn === undefined || !drawn.has(stop.id)) continue;
      if (stop.kind === 'bell') {
        const v = this.bellVoice(stop, f0, t);
        voices.push(v);
        bellEnd = Math.max(bellEnd, v.end ?? 0);
        continue;
      }
      if (stop.kind === 'compound') {
        voices.push(this.compoundVoice(stop, f0, t));
        continue;
      }
      const f = f0 * Math.pow(2, stop.shift / 12);
      voices.push(this.toneVoice(stop, f, t));
      if (stop.chiff) this.chiff(f * 2.83, stop.gain, t);
      if (stop.reed) this.reedPip(f * Math.pow(2, 1 / 12), stop.gain, t);
    }
    if (voices.length === 0) return;
    const note: ActiveNote = { startedAt: t, voices };
    if (bellEnd > 0) {
      // Bells ring on their own; if the key is never lifted, forget them when they die.
      note.timer = window.setTimeout(() => {
        if (this.active.get(key) === note) this.active.delete(key);
      }, (bellEnd - t) * 1000 + 300);
    }
    this.active.set(key, note);
  }

  noteOff(board: string, midi: number): void {
    this.release(`${board}:${midi}`);
  }

  allNotesOff(): void {
    for (const key of [...this.active.keys()]) this.release(key);
  }

  private release(key: string): void {
    const note = this.active.get(key);
    if (note === undefined || this.ctx === null) return;
    this.active.delete(key);
    if (note.timer !== undefined) window.clearTimeout(note.timer);
    const now = this.ctx.currentTime;
    for (const v of note.voices) {
      // Read the value the automation has reached, then fall from there: cancelAndHold is
      // not universal, and .value after cancelScheduledValues is.
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setValueAtTime(v.gain.gain.value, now);
      v.gain.gain.linearRampToValueAtTime(0, now + v.release);
      for (const osc of v.oscs) osc.stop(now + v.release + 0.05);
    }
  }

  // Cornet and its like: several ranks under one key. Each rank is a simple flue voice at
  // its own pitch, so the blend comes from the stops themselves rather than from one
  // invented spectrum.
  private compoundVoice(stop: Stop, f0: number, t: number): Voice {
    const ctx = this.ctx as AudioContext;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + stop.attack);
    gain.connect(this.noteBus as GainNode);
    const wave = this.waveOf('compound', [0, 1, 0.3, 0.1]);
    const oscs: OscillatorNode[] = [];
    for (const [shift, amp] of stop.compound ?? []) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      osc.frequency.value = f0 * Math.pow(2, shift / 12);
      osc.detune.value = (Math.random() * 2 - 1) * 1.5;
      const g = ctx.createGain();
      g.gain.value = amp * stop.gain * NOTE_LEVEL;
      osc.connect(g);
      g.connect(gain);
      osc.start(t);
      oscs.push(osc);
    }
    return { oscs, gain, release: stop.release, bell: false };
  }

  private toneVoice(stop: Stop, f: number, t: number): Voice {
    const ctx = this.ctx as AudioContext;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const out = stop.reed && this.shaper !== null ? this.shaper : (this.noteBus as GainNode);
    gain.connect(out);

    const jitter = (Math.random() * 2 - 1) * 1.5; // cents: no two notes sit perfectly still
    const base = f * (stop.mixBase ?? 1);
    const oscs: OscillatorNode[] = [];
    // A celeste is two ranks a few cents apart; every other rank speaks with one voice.
    const n = stop.detune !== undefined ? 2 : 1;
    const level = stop.gain * NOTE_LEVEL * (n === 2 ? 0.55 : 1);
    for (let k = 0; k < n; k += 1) {
      const cents = stop.detune !== undefined ? (k === 0 ? -stop.detune : stop.detune) : 0;
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(this.wave(stop));
      osc.frequency.value = base;
      if (cents === 0 && stop.kind !== 'reed' && f < 700) {
        // Pipes do not speak perfectly on pitch: a small gulp that settles within 60 ms.
        osc.detune.setValueAtTime(jitter - 20, t);
        osc.detune.linearRampToValueAtTime(jitter, t + 0.06);
      } else {
        osc.detune.value = jitter + cents;
      }
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g);
      g.connect(gain);
      osc.start(t);
      oscs.push(osc);
    }
    // The envelope of a pipe: up in a few milliseconds, no decay while held, a short fall.
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + stop.attack);
    return { oscs, gain, release: stop.release, bell: false };
  }

  // Bells are inharmonic, so they cannot share a PeriodicWave: each partial gets its own
  // sine with its own decay — the hum longest, the upper partials dying first.
  private bellVoice(stop: Stop, f0: number, t: number): Voice {
    const ctx = this.ctx as AudioContext;
    const gain = ctx.createGain();
    gain.gain.value = 1;
    gain.connect(this.noteBus as GainNode);
    const partials: [number, number, number][] = [
      [0.5, 0.6, 6.5], [1, 1, 5.5], [1.19, 0.45, 4.5], [1.5, 0.7, 4], [2, 0.8, 3.2], [2.66, 0.3, 2.2],
    ];
    const oscs: OscillatorNode[] = [];
    let end = t;
    for (const [ratio, amp, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f0 * ratio * (1 + (Math.random() * 2 - 1) * 0.001);
      const g = ctx.createGain();
      const peak = amp * stop.gain * NOTE_LEVEL * 1.5;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.003);
      g.gain.exponentialRampToValueAtTime(Math.max(peak * 1e-4, 1e-5), t + decay);
      g.gain.linearRampToValueAtTime(0, t + decay + 0.05);
      osc.connect(g);
      g.connect(gain);
      osc.start(t);
      osc.stop(t + decay + 0.1);
      oscs.push(osc);
      end = Math.max(end, t + decay + 0.1);
    }
    return { oscs, gain, release: stop.release, bell: true, end };
  }

  // The chiff: a short band of noise about an octave and a half above the pipe, shaped
  // like a tadpole. It is what makes a flue pipe sound like air being admitted, not a
  // keyboard triggering a tone.
  private chiff(f: number, stopGain: number, t: number): void {
    if (f > 9000 || this.ctx === null || this.noise === null) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    const peak = 0.05 * stopGain;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 0.045);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.noteBus as GainNode);
    src.start(t, Math.random() * 1.8, 0.08);
  }

  // Reeds do not chiff. A metal tongue starts a half-step high for a diamond-stiff moment.
  private reedPip(f: number, stopGain: number, t: number): void {
    if (this.ctx === null) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = f;
    const g = ctx.createGain();
    const peak = 0.035 * stopGain;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.003);
    g.gain.linearRampToValueAtTime(0, t + 0.015);
    osc.connect(g);
    g.connect(this.reedIn as BiquadFilterNode);
    osc.start(t);
    osc.stop(t + 0.02);
  }

  // Applause: the audience, not an instrument. Each clap is a short noise burst through a
  // hand-slap bandpass, scheduled at a density that builds, holds and falls away like a
  // real one; a voice or two in the crowd occasionally adds a whoop. It runs past the wind
  // valve — the audience does not need the blower.
  applause(): void {
    if (this.ctx === null || this.noise === null) return;
    const t0 = this.ctx.currentTime;
    const dur = 4.2;
    const claps = 96;
    for (let i = 0; i < claps; i += 1) {
      const u = (i + Math.random() * 0.9) / claps;
      const at = t0 + 0.12 + u * (dur - 0.7) + (Math.random() - 0.5) * 0.04;
      const env = this.applauseEnv(at - t0);
      if (env <= 0.02) continue;
      this.clap(at, env * (0.45 + Math.random() * 0.55));
    }
    // One or two single voices in the crowd, never a chorus of them.
    for (let k = 0; k < 2; k += 1) {
      if (Math.random() < 0.5) this.whoop(t0 + 0.6 + Math.random() * (dur - 1.6));
    }
  }

  // The shape of an applause: a quick build, a long imperfect hold, a patient fall.
  private applauseEnv(x: number): number {
    if (x < 0) return 0;
    const attack = 0.18;
    const hold = 2.2;
    const decay = 1.9;
    if (x < attack) return x / attack;
    if (x < attack + hold) return 1 - 0.15 * Math.sin(x * 7.3);
    const d = (x - attack - hold) / decay;
    return d >= 1 ? 0 : Math.pow(1 - d, 1.6);
  }

  private clap(t: number, level: number): void {
    if (this.ctx === null || this.noise === null) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    // Every pair of hands is a little different: the slap band wanders.
    bp.frequency.value = 1200 + Math.random() * 2600;
    bp.Q.value = 0.8 + Math.random() * 1.2;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6000 + Math.random() * 3000;
    const g = ctx.createGain();
    const peak = 0.16 * level;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 0.05 + Math.random() * 0.05);
    src.connect(bp);
    bp.connect(lp);
    lp.connect(g);
    g.connect(this.cymBus as GainNode);
    src.start(t, Math.random() * 1.8, 0.12);
  }

  // A single voice in the crowd: noise through two formant bands with a rising contour,
  // kept low so it reads as one person, not a section.
  private whoop(t: number): void {
    if (this.ctx === null || this.noise === null) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(600, t);
    f1.frequency.linearRampToValueAtTime(900, t + 0.18);
    f1.frequency.linearRampToValueAtTime(700, t + 0.42);
    f1.Q.value = 4;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 1250;
    f2.Q.value = 5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.05);
    g.gain.setValueAtTime(0.05, t + 0.25);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 0.45);
    src.connect(f1);
    src.connect(f2);
    f1.connect(g);
    f2.connect(g);
    g.connect(this.cymBus as GainNode);
    src.start(t, Math.random() * 1.5, 0.5);
  }
}