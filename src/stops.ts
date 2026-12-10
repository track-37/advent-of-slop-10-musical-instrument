// The stops of the organ: twenty-six of them, a letter each, across the two stop jambs.
// A real console does not hand one chorus to every manual: each manual commands its own
// division of pipes, and a key sounds only that division's drawn stops. So every stop here
// belongs to a division — Great (manual I), Swell (II), Choir (III) or Pedal — and the
// Tremulant, which is a pulsing of the wind itself, stands outside the divisions and
// breathes on all of them at once.
//
// `shift` moves a rank away from the written pitch in semitones (−12 is a 16′ rank, +12 an
// Octave, +19 a Nazard, +24 a Super Octave). `harmonics` holds the amplitude of each
// harmonic, index 0 unused: the browser folds the array into one PeriodicWave, so a whole
// rank costs a single oscillator, and the stop's colour is exactly the shape of that array
// — Principals fall off near 1/n, flutes much faster, strings hold their partials longer,
// reeds stay bright with a bump on the seventh (the buzz), and a mixture sits on upper
// harmonics only, which is what makes it glitter. `compound` is for the voices that are
// really several ranks in a coat (Cornet): a list of [semitone shift, amplitude] pairs.

export type StopKind = 'flue' | 'mixture' | 'reed' | 'celeste' | 'bell' | 'effect' | 'compound';
export type Division = 'great' | 'swell' | 'choir' | 'pedal';

export const DIVISIONS: Division[] = ['great', 'swell', 'choir', 'pedal'];

export const DIV_NAMES: Record<Division, string> = {
  great: 'Great', swell: 'Swell', choir: 'Choir', pedal: 'Pedal',
};

// The board whose letters play a division: the manuals in order, then the pedals.
export const DIV_OF_BOARD: Record<string, Division> = {
  m1: 'great', m2: 'swell', m3: 'choir', pedal: 'pedal',
};

export interface Stop {
  id: string;
  name: string;
  short: string;
  kind: StopKind;
  division: Division;
  shift: number;
  gain: number;
  attack: number;
  release: number;
  harmonics: number[];
  mixBase?: number;
  detune?: number;
  chiff?: boolean;
  reed?: boolean;
  compound?: [number, number][];
}

export const STOPS: Stop[] = [
  // A–M: the flues, low ranks first, as a builder would set them.
  {
    id: 'bourdon', name: 'Bourdon 16′', short: 'BOURDON 16', kind: 'flue', division: 'pedal', shift: -12,
    gain: 0.6, attack: 0.035, release: 0.18, chiff: true,
    harmonics: [0, 1, 0.32, 0.1, 0.04, 0.02],
  },
  {
    id: 'principal', name: 'Principal 8′', short: 'PRINCIPAL 8', kind: 'flue', division: 'great', shift: 0,
    gain: 0.62, attack: 0.012, release: 0.13, chiff: true,
    harmonics: [0, 1, 0.5, 0.28, 0.16, 0.1, 0.06, 0.035, 0.02],
  },
  {
    id: 'gedackt', name: 'Gedackt 8′', short: 'GEDACKT 8', kind: 'flue', division: 'swell', shift: 0,
    gain: 0.5, attack: 0.022, release: 0.15, chiff: true,
    harmonics: [0, 1, 0.22, 0.07, 0.03],
  },
  {
    id: 'salicional', name: 'Salicional 8′', short: 'SALICIONAL 8', kind: 'flue', division: 'swell', shift: 0,
    gain: 0.4, attack: 0.055, release: 0.22,
    harmonics: [0, 1, 0.5, 0.34, 0.24, 0.17, 0.12, 0.09, 0.06, 0.04],
  },
  {
    id: 'rohrfloete', name: 'Rohrflöte 8′', short: 'ROHRFLÖTE 8', kind: 'flue', division: 'swell', shift: 0,
    gain: 0.46, attack: 0.026, release: 0.16,
    harmonics: [0, 1, 0.16, 0.05],
  },
  {
    id: 'octave', name: 'Octave 4′', short: 'OCTAVE 4', kind: 'flue', division: 'great', shift: 12,
    gain: 0.45, attack: 0.01, release: 0.12, chiff: true,
    harmonics: [0, 1, 0.42, 0.22, 0.12, 0.06, 0.03],
  },
  {
    id: 'spitzfloete', name: 'Spitzflöte 4′', short: 'SPITZFLÖTE 4', kind: 'flue', division: 'choir', shift: 12,
    gain: 0.38, attack: 0.016, release: 0.14, chiff: true,
    harmonics: [0, 1, 0.26, 0.08, 0.03],
  },
  {
    id: 'quinte', name: 'Quinte 5⅓′', short: 'QUINTE 5⅓', kind: 'flue', division: 'great', shift: 7,
    gain: 0.34, attack: 0.014, release: 0.13, chiff: true,
    harmonics: [0, 1, 0.4, 0.2, 0.1, 0.06],
  },
  {
    id: 'nazard', name: 'Nazard 2⅔′', short: 'NAZARD 2⅔', kind: 'flue', division: 'choir', shift: 19,
    gain: 0.3, attack: 0.012, release: 0.12,
    harmonics: [0, 1, 0.38, 0.18, 0.09, 0.05],
  },
  {
    id: 'superoctave', name: 'Super Octave 2′', short: 'SUP. OCT. 2', kind: 'flue', division: 'great', shift: 24,
    gain: 0.3, attack: 0.009, release: 0.11,
    harmonics: [0, 1, 0.35, 0.16, 0.08],
  },
  {
    id: 'cornet', name: 'Cornet V', short: 'CORNET V', kind: 'compound', division: 'choir', shift: 0,
    gain: 0.4, attack: 0.02, release: 0.15,
    harmonics: [0, 1],
    compound: [[0, 1], [12, 0.6], [16, 0.45], [19, 0.5], [24, 0.35]],
  },
  {
    id: 'tierce', name: 'Tierce 1⅗′', short: 'TIERCE 1⅗', kind: 'flue', division: 'choir', shift: 28,
    gain: 0.24, attack: 0.01, release: 0.11,
    harmonics: [0, 1, 0.3, 0.12],
  },
  {
    id: 'larigot', name: 'Larigot 1⅓′', short: 'LARIGOT 1⅓', kind: 'flue', division: 'choir', shift: 31,
    gain: 0.24, attack: 0.009, release: 0.11,
    harmonics: [0, 1, 0.32, 0.12],
  },
  {
    id: 'siffloete', name: 'Sifflöte 1′', short: 'SIFFLÖTE 1', kind: 'flue', division: 'choir', shift: 36,
    gain: 0.22, attack: 0.008, release: 0.1,
    harmonics: [0, 1, 0.24, 0.08],
  },
  {
    id: 'mixtur', name: 'Mixtur IV', short: 'MIXTUR IV', kind: 'mixture', division: 'great', shift: 0, mixBase: 2,
    gain: 0.26, attack: 0.01, release: 0.12,
    // The wave sits at 2× the note, so its harmonics land on 2, 4, 6, 8, 10, 12 × the note:
    // octaves and fifths at once, the sparkle of a real mixture.
    harmonics: [0, 0.55, 0.34, 0.26, 0.18, 0.12, 0.08],
  },
  {
    id: 'scharff', name: 'Scharff IV', short: 'SCHARFF IV', kind: 'mixture', division: 'great', shift: 0, mixBase: 4,
    gain: 0.22, attack: 0.008, release: 0.11,
    harmonics: [0, 0.5, 0.32, 0.22, 0.15, 0.1],
  },
  {
    id: 'trumpet', name: 'Trumpet 8′', short: 'TRUMPET 8', kind: 'reed', division: 'great', shift: 0, reed: true,
    gain: 0.42, attack: 0.008, release: 0.1,
    harmonics: [0, 1, 0.72, 0.58, 0.48, 0.4, 0.55, 0.24, 0.19, 0.15, 0.12, 0.09],
  },
  {
    id: 'clarion', name: 'Clarion 4′', short: 'CLARION 4', kind: 'reed', division: 'swell', shift: 12, reed: true,
    gain: 0.34, attack: 0.007, release: 0.1,
    harmonics: [0, 1, 0.8, 0.62, 0.5, 0.42, 0.55, 0.3, 0.24, 0.18, 0.14, 0.1],
  },
  {
    id: 'posaune', name: 'Posaune 16′', short: 'POSAUNE 16', kind: 'reed', division: 'pedal', shift: -12, reed: true,
    gain: 0.44, attack: 0.02, release: 0.14,
    harmonics: [0, 1, 0.8, 0.5, 0.35, 0.25, 0.3, 0.18, 0.12, 0.09, 0.07, 0.05],
  },
  {
    id: 'voxhumana', name: 'Vox Humana 8′', short: 'VOX HUMANA 8', kind: 'reed', division: 'choir', shift: 0, reed: true,
    gain: 0.3, attack: 0.06, release: 0.2,
    harmonics: [0, 1, 0.6, 0.5, 0.4, 0.3, 0.35, 0.25, 0.2, 0.15, 0.1, 0.08],
  },
  {
    id: 'voxceleste', name: 'Vox Celeste 8′', short: 'VOX CELESTE 8', kind: 'celeste', division: 'swell', shift: 0, detune: 8,
    gain: 0.36, attack: 0.05, release: 0.22,
    harmonics: [0, 1, 0.45, 0.3, 0.2, 0.14, 0.1],
  },
  {
    id: 'undamaris', name: 'Unda Maris 8′', short: 'UNDA MARIS 8', kind: 'celeste', division: 'swell', shift: 0, detune: 6,
    gain: 0.32, attack: 0.06, release: 0.24,
    harmonics: [0, 1, 0.24, 0.08, 0.03],
  },
  {
    id: 'tremulant', name: 'Tremulant', short: 'TREMULANT', kind: 'effect', division: 'pedal', shift: 0,
    gain: 0, attack: 0, release: 0,
    harmonics: [0, 1],
  },
  {
    id: 'campane', name: 'Campane', short: 'CAMPAINE', kind: 'bell', division: 'swell', shift: 0,
    gain: 0.55, attack: 0.003, release: 0.3,
    harmonics: [0, 1],
  },
  {
    id: 'subprincipal', name: 'Subprincipal 16′', short: 'SUBPRINC. 16', kind: 'flue', division: 'pedal', shift: -12,
    gain: 0.55, attack: 0.016, release: 0.15, chiff: true,
    harmonics: [0, 1, 0.45, 0.25, 0.14, 0.08, 0.05],
  },
  {
    id: 'zimbel', name: 'Zimbel III', short: 'ZIMBEL III', kind: 'mixture', division: 'choir', shift: 0, mixBase: 6,
    gain: 0.18, attack: 0.008, release: 0.1,
    harmonics: [0, 0.45, 0.28, 0.18, 0.12],
  },
  // The pedal division's audibility ranks, added after the letter map was fixed at 26:
  // mode 4's letters cover the stops above, so these two answer to the mouse. Real pedal
  // divisions carry them for exactly this reason — a 16′ rank alone is a sub-bass flourish,
  // not something a small speaker (or a small hall) can hear.
  {
    id: 'bassprincipal', name: 'Principal 8′', short: 'PRINCIPAL 8', kind: 'flue', division: 'pedal', shift: 0,
    gain: 0.55, attack: 0.014, release: 0.13, chiff: true,
    harmonics: [0, 1, 0.5, 0.28, 0.16, 0.1, 0.06, 0.035, 0.02],
  },
  {
    id: 'bassoctave', name: 'Octave 4′', short: 'OCTAVE 4', kind: 'flue', division: 'pedal', shift: 12,
    gain: 0.4, attack: 0.01, release: 0.12, chiff: true,
    harmonics: [0, 1, 0.42, 0.22, 0.12, 0.06, 0.03],
  },
];

// The registration the organ arrives in: a warm chorus per division, as a player would
// find it after drawing a few stops before the service.
export const DEFAULT_REG: Record<Division, string[]> = {
  great: ['principal', 'octave'],
  swell: ['gedackt', 'voxceleste'],
  choir: ['spitzfloete', 'voxhumana'],
  pedal: ['bourdon', 'bassprincipal', 'bassoctave'],
};