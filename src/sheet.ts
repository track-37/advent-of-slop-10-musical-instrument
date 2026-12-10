// A static memory sheet for the organ: the chorus of Jingle Bells on one treble staff,
// with the keyboard letter printed under every notehead so the tune can be played by
// typing. The chorus is written once with a repeat and its two endings — hey! on G the
// first time, the way down to C the second — which is all the space it needs. Paper,
// ink and no motion: nothing here animates, makes a sound or answers a click. The
// letters follow the console's chromatic keyboard, A = C4 upwards.

const C4 = 60;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

interface Note {
  midi: number;
  beats: number;
}

const q = (midi: number, beats = 1): Note => ({ midi, beats });

// Bars 1–6, the chorus as every source prints it: the repeated Es, the run up to G and
// back down to C, the dotted F in "one-horse", and the run of Es under "open sleigh".
const CHORUS: Note[] = [
  q(64), q(64), q(64, 2),
  q(64), q(64), q(64, 2),
  q(64), q(67), q(60, 1.5), q(62, 0.5),
  q(64, 4),
  q(65), q(65), q(65, 1.5), q(65, 0.5),
  q(65), q(64), q(64), q(64, 0.5), q(64, 0.5),
];
// First ending, bars 7–8: "…open sleigh, hey!" — the long-short pair and the leap to G.
const ENDING_1: Note[] = [
  q(64), q(62), q(62), q(64),
  q(62, 2), q(67, 2),
];
// Second ending, bars 15–16: the way down, G G F D to the long C.
const ENDING_2: Note[] = [
  q(67), q(67), q(65), q(62),
  q(60, 4),
];

// The scene's units are centimetres; the sheet's are paper points. One staff step is
// LINE, a beat is SLOT, and the bottom line of the staff sits at the system's base.
const LINE = 8;
const SLOT = 15;
const LEFT = 8;
const CLEF_W = 30;
const SIG_W = 20;
const NOTE_RX = 4.4;
const NOTE_RY = 3.3;

const NS = 'http://www.w3.org/2000/svg';
const INK = '#241708';
const PAPER = '#f2e8d5';

// Diatonic step above C4 (0,1,2,… for C,D,E,…); the bottom staff line is E4, step 2.
const STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 6, 6];
const stepOf = (midi: number): number => Math.floor((midi - C4) / 12) * 7 + STEP[midi % 12]!;

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  ...kids: Array<SVGElement | string>
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  for (const kid of kids) node.append(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  return node;
}

// A stylised treble clef, drawn as strokes in local coordinates where the staff lines
// sit at y = 0, 8, 16, 24, 32: spine with its top hook, the spiral around the G line,
// and the hook at the bottom. No font is trusted for the real glyph.
const CLEF =
  'M 12 -7 C 10 -3 9 3 9 9 C 9 17 10 25 10 31 C 10 36 8 39 5 38 C 2 37 2 33 5 32 C 8 31 10 34 9 37 ' +
  'M 10 17 C 5 17 4 25 9 27 C 14 29 16 23 12 20 C 9 18 6 20 6 23 ' +
  'M 12 -7 C 14 -5 14 -2 12 0';

export function buildSheetCard(): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'placard';
  const head = document.createElement('div');
  head.className = 'head';
  const title = document.createElement('span');
  title.className = 't';
  title.textContent = 'Jingle Bells — chorus';
  const sub = document.createElement('span');
  sub.className = 's';
  sub.textContent = 'the letter under each note is the key to type';
  head.append(title, sub);
  card.append(head);

  const beatsOf = (notes: Note[]): number => notes.reduce((n, x) => n + x.beats, 0);
  const width = LEFT + CLEF_W + SIG_W + (beatsOf(CHORUS) + beatsOf(ENDING_1) + beatsOf(ENDING_2)) * SLOT + 16;
  const height = 16 + 4 * LINE + 34;
  const top = 16; // y of the top staff line; the headroom above carries the ending brackets
  const base = top + 4 * LINE; // y of the bottom staff line (E4)
  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'The chorus of Jingle Bells on a treble staff, with the keyboard letter under every note' });

  const g = el('g', {});
  for (let l = 0; l < 5; l += 1) {
    g.append(el('line', { x1: LEFT, y1: top + l * LINE, x2: width - 6, y2: top + l * LINE, stroke: INK, 'stroke-width': 0.7, opacity: 0.75 }));
  }
  g.append(el('path', { d: CLEF, transform: `translate(${LEFT + 2}, ${top})`, fill: 'none', stroke: INK, 'stroke-width': 1.5, 'stroke-linecap': 'round' }));
  g.append(el('text', { x: LEFT + CLEF_W + 4, y: top + 12, 'font-family': 'Georgia, serif', 'font-size': 13, 'font-weight': 700, fill: INK }, '4'));
  g.append(el('text', { x: LEFT + CLEF_W + 4, y: top + 26, 'font-family': 'Georgia, serif', 'font-size': 13, 'font-weight': 700, fill: INK }, '4'));

  // Lay the notes out in three runs — the repeated body, then the two endings — and
  // return where each run began and ended.
  const barline = (x: number): void => {
    g.append(el('line', { x1: x, y1: top, x2: x, y2: base, stroke: INK, 'stroke-width': 0.9, opacity: 0.8 }));
  };
  const run = (notes: Note[], from: number): { start: number; end: number } => {
    let x = from;
    let inBar = 0;
    for (const n of notes) {
      const cx = x + (n.beats * SLOT) / 2;
      const cy = base - (stepOf(n.midi) - 2) * (LINE / 2);
      const hollow = n.beats >= 2;
      if (stepOf(n.midi) <= 0) {
        // C4: a ledger line under the staff.
        g.append(el('line', { x1: cx - 6, y1: cy, x2: cx + 6, y2: cy, stroke: INK, 'stroke-width': 0.9 }));
      }
      g.append(el('ellipse', {
        cx, cy, rx: NOTE_RX, ry: NOTE_RY,
        fill: hollow ? PAPER : INK, stroke: INK, 'stroke-width': hollow ? 1.1 : 0,
      }));
      if (n.beats < 4) {
        const up = stepOf(n.midi) < 6;
        const sx = up ? cx + NOTE_RX - 0.4 : cx - NOTE_RX + 0.4;
        g.append(el('line', { x1: sx, y1: cy, x2: sx, y2: up ? cy - 26 : cy + 26, stroke: INK, 'stroke-width': 1 }));
      }
      g.append(el('text', { x: cx, y: base + 22, 'text-anchor': 'middle', 'font-family': 'Georgia, serif', 'font-size': 10, fill: INK }, LETTERS[n.midi - C4] ?? '?'));
      x += n.beats * SLOT;
      inBar += n.beats;
      if (inBar >= 4) {
        barline(x);
        inBar = 0;
      }
    }
    return { start: from, end: x };
  };

  const body = run(CHORUS, LEFT + CLEF_W + SIG_W);
  // The repeat sign: a barline with its two dots in the spaces around the middle line.
  barline(body.end);
  for (const dy of [LINE * 1.5, LINE * 2.5]) {
    g.append(el('circle', { cx: body.end - 5, cy: top + dy, r: 1.7, fill: INK }));
  }
  const end1 = run(ENDING_1, body.end + 4);
  const end2 = run(ENDING_2, end1.end + 4);

  // Ending brackets above the staff: a horizontal rule over each ending with a drop at
  // its left, numbered 1. and 2.
  const bracket = (from: number, to: number, label: string): void => {
    const y = top - 8;
    g.append(el('line', { x1: from, y1: y, x2: to, y2: y, stroke: INK, 'stroke-width': 1 }));
    g.append(el('line', { x1: from, y1: y, x2: from, y2: top - 1, stroke: INK, 'stroke-width': 1 }));
    g.append(el('text', { x: from + 3, y: y - 3, 'font-family': 'Georgia, serif', 'font-size': 9, fill: INK }, label));
  };
  bracket(end1.start, end1.end, '1.');
  bracket(end2.start, end2.end, '2.');

  // The final double bar.
  g.append(el('line', { x1: end2.end + 3, y1: top, x2: end2.end + 3, y2: base, stroke: INK, 'stroke-width': 0.9, opacity: 0.8 }));
  g.append(el('line', { x1: end2.end + 6, y1: top, x2: end2.end + 6, y2: base, stroke: INK, 'stroke-width': 2.4 }));

  svg.append(g);
  card.append(svg);
  return card;
}