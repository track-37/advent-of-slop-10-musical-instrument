// The stops of the organ: one peg on the side board each. Draw a stop in and every note
// sounds that rank too. `shift` moves a rank away from the written pitch in semitones
// (−12 is a 16′ Bourdon, +12 an Octave, +19 a Quinte, +24 a Super Octave or Celeste).
//
// `harmonics` holds the amplitude of each harmonic, index 0 unused. The browser folds the
// array into one PeriodicWave, so a whole rank costs a single oscillator — and the stop's
// colour is exactly the shape of that array: Principals fall off near 1/n, flutes like
// Gedackt much faster, reeds stay bright with a bump on the seventh (the buzz), and a
// mixture sits on upper harmonics only, which is what makes it glitter.

export type StopKind = 'flue' | 'mixture' | 'reed' | 'celeste' | 'bell' | 'effect';

export interface Stop {
  id: string;
  name: string;
  short: string;
  kind: StopKind;
  shift: number;
  gain: number;
  attack: number;
  release: number;
  harmonics: number[];
  mixBase?: number;
  detune?: number;
  chiff?: boolean;
  reed?: boolean;
}

export const STOPS: Stop[] = [
  {
    id: 'bourdon', name: 'Bourdon 16′', short: 'BOURDON 16', kind: 'flue', shift: -12,
    gain: 0.6, attack: 0.035, release: 0.18, chiff: true,
    harmonics: [0, 1, 0.32, 0.1, 0.04, 0.02],
  },
  {
    id: 'principal', name: 'Principal 8′', short: 'PRINCIPAL 8', kind: 'flue', shift: 0,
    gain: 0.62, attack: 0.012, release: 0.13, chiff: true,
    harmonics: [0, 1, 0.5, 0.28, 0.16, 0.1, 0.06, 0.035, 0.02],
  },
  {
    id: 'gedackt', name: 'Gedackt 8′', short: 'GEDACKT 8', kind: 'flue', shift: 0,
    gain: 0.5, attack: 0.022, release: 0.15, chiff: true,
    harmonics: [0, 1, 0.22, 0.07, 0.03],
  },
  {
    id: 'octave', name: 'Octave 4′', short: 'OCTAVE 4', kind: 'flue', shift: 12,
    gain: 0.45, attack: 0.01, release: 0.12, chiff: true,
    harmonics: [0, 1, 0.42, 0.22, 0.12, 0.06, 0.03],
  },
  {
    id: 'quinte', name: 'Quinte 2⅔′', short: 'QUINTE 2⅔', kind: 'flue', shift: 19,
    gain: 0.34, attack: 0.012, release: 0.12, chiff: true,
    harmonics: [0, 1, 0.38, 0.18, 0.09, 0.05],
  },
  {
    id: 'superoctave', name: 'Super Octave 2′', short: 'SUP. OCT. 2', kind: 'flue', shift: 24,
    gain: 0.3, attack: 0.009, release: 0.11,
    harmonics: [0, 1, 0.35, 0.16, 0.08],
  },
  {
    id: 'mixtur', name: 'Mixtur IV', short: 'MIXTUR IV', kind: 'mixture', shift: 0, mixBase: 2,
    gain: 0.26, attack: 0.01, release: 0.12,
    // The wave sits at 2× the note, so its harmonics land on 2, 4, 6, 8, 10, 12 × the note:
    // octaves and fifths at once, the sparkle of a real mixture.
    harmonics: [0, 0.55, 0.34, 0.26, 0.18, 0.12, 0.08],
  },
  {
    id: 'trumpet', name: 'Trumpet 8′', short: 'TRUMPET 8', kind: 'reed', shift: 0, reed: true,
    gain: 0.42, attack: 0.008, release: 0.1,
    harmonics: [0, 1, 0.72, 0.58, 0.48, 0.4, 0.55, 0.24, 0.19, 0.15, 0.12, 0.09],
  },
  {
    id: 'celeste', name: 'Celeste II′', short: 'CELESTE II', kind: 'celeste', shift: 24, detune: 7,
    gain: 0.34, attack: 0.03, release: 0.2,
    harmonics: [0, 1, 0.2, 0.06],
  },
  {
    id: 'tremulant', name: 'Tremulant', short: 'TREMULANT', kind: 'effect', shift: 0,
    gain: 0, attack: 0, release: 0,
    harmonics: [0, 1],
  },
  {
    id: 'campane', name: 'Campane', short: 'CAMPAINE', kind: 'bell', shift: 0,
    gain: 0.55, attack: 0.003, release: 0.3,
    harmonics: [0, 1],
  },
];

// The registration the organ arrives in: a warm chorus to start with.
export const DEFAULT_DRAWN: string[] = ['principal', 'gedackt', 'octave'];