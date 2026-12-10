// The organ, drawn as one SVG: a Baroque case with gilded pipes on green velvet, three
// manuals, a radial pedal board, a stop jamb of pegs on the left, the cymbal button and
// the wind gauge on the right, and a shoe bellows pumping on the floor. Everything is
// built from code — no pictures — and every key, peg and plate answers to both the
// keyboard and the mouse.

import { STOPS } from './stops';

export type Board = 'pedal' | 'm1' | 'm2' | 'm3';

export interface OrganHandlers {
  onNoteDown(board: Board, midi: number): void;
  onNoteUp(board: Board, midi: number): void;
  onStopToggle(id: string): void;
  onMode(mode: number): void;
  onCymbal(): void;
}

export interface OrganUI {
  setMode(mode: number): void;
  pressKey(board: Board, midi: number, down: boolean): void;
  setStop(id: string, drawn: boolean): void;
  setWind(w: number): void;
  setSoundingPcs(pcs: Set<number>): void;
  setBellows(px: number): void;
  pulseCymbal(): void;
}

const NS = 'http://www.w3.org/2000/svg';
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const BLACK = [1, 3, 6, 8, 10];
const BASE: Record<Board, number> = { pedal: 36, m1: 60, m2: 60, m3: 60 };

const noteName = (midi: number): string => `${NAMES[midi % 12] ?? ''}${Math.floor(midi / 12) - 1}`;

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

function grad(id: string, stops: [number, string][], vertical = true): SVGElement {
  const g = el('linearGradient', { id, x1: 0, y1: 0, x2: vertical ? 0 : 1, y2: vertical ? 1 : 0 });
  for (const [offset, color] of stops) g.append(el('stop', { offset: `${offset * 100}%`, 'stop-color': color }));
  return g;
}

const css = `
  body { margin: 0; background: #0b0906; color: #d8c9a8; font-family: Georgia, 'Times New Roman', serif; }
  #app { display: flex; flex-direction: column; align-items: center; padding: 10px 12px 26px; }
  svg.organ { display: block; user-select: none; -webkit-user-select: none; touch-action: manipulation;
    /* Fit the whole organ in the window, whatever the window is: no scrolling mid-performance. */
    width: min(100%, 1200px, calc((100vh - 96px) * 1.3953)); height: auto; margin: 0 auto; }
  .organ text { pointer-events: none; }
  .key { cursor: pointer; transition: filter .07s; }
  .key:hover { filter: brightness(1.13); }
  .key.down { transform: translateY(2px); filter: brightness(.78); }
  .board { transition: opacity .2s, filter .2s; }
  .board.dim { opacity: .55; }
  .board.active { filter: drop-shadow(0 0 6px rgba(226, 171, 47, .35)); }
  .jamb { transition: filter .2s; }
  .jamb.active { filter: drop-shadow(0 0 8px rgba(226, 171, 47, .5)); }
  .peg { cursor: pointer; }
  .peg .knob, .peg .ring, .peg .plate-label { transition: transform .15s, opacity .15s, fill .15s; }
  .peg .knob { transform: translateX(0); }
  .peg.drawn .knob { transform: translateX(4px); }
  .peg .ring { opacity: 0; }
  .peg.drawn .ring { opacity: 1; }
  .peg.drawn .plate-label { fill: #e2ab2f; }
  .plate { cursor: pointer; }
  .plate rect, .plate text { transition: fill .15s; }
  .plate.active { filter: drop-shadow(0 0 5px rgba(226, 171, 47, .45)); }
  .plate.active rect { fill: url(#brass); }
  .plate.active text { fill: #241708; }
  .cymbalbtn { cursor: pointer; }
  .cymbalbtn.hit { animation: cympulse .18s ease-out; transform-box: fill-box; transform-origin: center; }
  @keyframes cympulse { 0% { transform: scale(.9); } 100% { transform: scale(1); } }
  .pipe { transition: filter .09s; }
  .pipe.sounding { filter: brightness(1.5) drop-shadow(0 0 5px rgba(226, 171, 47, .75)); }
  #tremLamp { transition: fill .15s; }
  #tremLamp.on { fill: #e2ab2f; filter: drop-shadow(0 0 4px rgba(226, 171, 47, .9)); }
  #needle { transition: transform .12s; }
  .help { max-width: 1020px; text-align: center; font: 400 13px/1.8 system-ui, sans-serif;
    color: #a89878; margin-top: 4px; }
  .help b { color: #e2ab2f; font-weight: 600; }
  #hint { font: 400 13px system-ui, sans-serif; color: #e2ab2f; margin-top: 6px;
    animation: hintpulse 1.6s ease-in-out infinite; }
  #hint[hidden] { display: none; }
  @keyframes hintpulse { 50% { opacity: .4; } }
`;

interface KeyRefs {
  group: SVGGElement;
  keys: Map<string, SVGElement>;
}

// One manual: fifteen white keys and eleven black, from C to C♯♯ — twenty-six letters'
// worth of keys, drawn the way a keyboard is drawn: whites in a row, blacks riding on top.
function buildManual(board: Board, y: number, handlers: OrganHandlers, keys: Map<string, SVGElement>): KeyRefs {
  const group = el('g', { class: 'board', 'data-board': board });
  const x0 = 352;
  const ww = 33;
  const whites: SVGElement[] = [];
  const blacks: SVGElement[] = [];
  let slot = 0;
  for (let i = 0; i < 26; i += 1) {
    const midi = BASE[board] + i;
    const isBlack = BLACK.includes(midi % 12);
    const letter = LETTERS[i] ?? '';
    const title = el('title', {}, `${noteName(midi)} — key ${letter.toUpperCase()}`);
    if (isBlack) {
      const rect = el('rect', {
        class: 'key black', x: x0 + slot * ww - 9, y, width: 18, height: 32, rx: 2,
        fill: 'url(#ebony)', stroke: '#000', 'stroke-width': 0.75,
      }, title);
      blacks.push(rect);
    } else {
      const rect = el('rect', {
        class: 'key white', x: x0 + slot * ww, y, width: ww, height: 52, rx: 2,
        fill: 'url(#ivory)', stroke: '#2a1c10', 'stroke-width': 0.75,
      }, title);
      whites.push(rect);
      slot += 1;
    }
    keys.set(`${board}:${midi}`, isBlack ? (blacks[blacks.length - 1] as SVGElement) : (whites[whites.length - 1] as SVGElement));
  }
  for (const r of whites) group.append(r);
  for (const r of blacks) group.append(r);
  // Cheeks, so the keyboard sits in a wooden frame like a real manual.
  group.append(
    el('rect', { x: 340, y: y - 6, width: 12, height: 64, rx: 2, fill: 'url(#woodDark)', stroke: '#241708' }),
    el('rect', { x: 847, y: y - 6, width: 12, height: 64, rx: 2, fill: 'url(#woodDark)', stroke: '#241708' }),
  );
  wireNotes(group, board, handlers);
  return { group, keys };
}

// The pedal board: the same twenty-six letters, but as big wooden keys — naturals long and
// wide, sharps short and set between them, the way a pedal board is built.
function buildPedals(handlers: OrganHandlers, keys: Map<string, SVGElement>): KeyRefs {
  const group = el('g', { class: 'board', 'data-board': 'pedal' });
  const x0 = 340;
  let cursor = x0;
  const sharps: SVGElement[] = [];
  const naturals: SVGElement[] = [];
  for (let i = 0; i < 26; i += 1) {
    const midi = BASE.pedal + i;
    const isBlack = BLACK.includes(midi % 12);
    const letter = LETTERS[i] ?? '';
    const title = el('title', {}, `${noteName(midi)} — key ${letter.toUpperCase()}`);
    if (isBlack) {
      const rect = el('rect', {
        class: 'key black', x: cursor, y: 736, width: 15, height: 54, rx: 2,
        fill: 'url(#ebony)', stroke: '#000', 'stroke-width': 0.75,
      }, title);
      sharps.push(rect);
      cursor += 16;
    } else {
      const rect = el('rect', {
        class: 'key white', x: cursor, y: 736, width: 22, height: 88, rx: 2,
        fill: 'url(#pedalWood)', stroke: '#241708', 'stroke-width': 0.75,
      }, title);
      naturals.push(rect);
      cursor += 23;
    }
    keys.set(`pedal:${midi}`, isBlack ? (sharps[sharps.length - 1] as SVGElement) : (naturals[naturals.length - 1] as SVGElement));
  }
  for (const r of sharps) group.append(r);
  for (const r of naturals) group.append(r);
  group.append(
    el('rect', { x: 332, y: 824, width: 536, height: 10, rx: 3, fill: 'url(#woodDark)', stroke: '#241708' }),
    el('ellipse', { cx: 600, cy: 838, rx: 300, ry: 10, fill: 'rgba(0,0,0,.4)' }),
  );
  wireNotes(group, 'pedal', handlers);
  return { group, keys };
}

// Mouse and touch: press a key and it sounds, however the mode is set — the mouse may
// hover over anything. Pointer ids are tracked so multi-touch chords work and a finger
// sliding off still releases its note.
function wireNotes(group: SVGGElement, board: Board, handlers: OrganHandlers): void {
  group.addEventListener('pointerdown', (e) => {
    const target = e.target as SVGElement;
    const key = target.classList?.contains('key') ? (target as SVGRectElement) : null;
    if (key === null) return;
    e.preventDefault();
    const midi = Number(key.getAttribute('data-midi'));
    if (!Number.isFinite(midi)) return;
    handlers.onNoteDown(board, midi);
    const pid = e.pointerId;
    const up = (ev: PointerEvent): void => {
      if (ev.pointerId !== pid) return;
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      handlers.onNoteUp(board, midi);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
}

export function buildOrgan(root: HTMLElement, handlers: OrganHandlers): OrganUI {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  const svg = el('svg', { class: 'organ', viewBox: '0 0 1200 860', role: 'img', 'aria-label': 'A Baroque pipe organ' });
  const defs = el('defs');
  defs.append(
    grad('bg', [[0, '#1d1712'], [1, '#0d0a07']]),
    grad('floor', [[0, '#1b150a'], [1, '#0b0906']]),
    grad('wood', [[0, '#5b3d22'], [0.5, '#4a2f14'], [1, '#3a2410']]),
    grad('woodDark', [[0, '#3a2413'], [1, '#241505']]),
    grad('woodSide', [[0, '#553818'], [1, '#35200c']], false),
    grad('velvet', [[0, '#16402f'], [1, '#0c2a1f']]),
    grad('goldPipe', [[0, '#f4d98c'], [0.45, '#c99a35'], [1, '#8a6320']], false),
    grad('brass', [[0, '#e8bd5e'], [0.5, '#c1913a'], [1, '#8f6a1f']]),
    grad('ivory', [[0, '#f8f1de'], [1, '#e0d3b2']]),
    grad('ebony', [[0, '#2a1c10'], [1, '#0d0803']]),
    grad('pedalWood', [[0, '#7d5427'], [1, '#452a12']]),
  );
  const halo = el('radialGradient', { id: 'halo', cx: 0.5, cy: 0.5, r: 0.5 });
  halo.append(
    el('stop', { offset: '0%', 'stop-color': 'rgba(226,171,47,0.16)' }),
    el('stop', { offset: '100%', 'stop-color': 'rgba(226,171,47,0)' }),
  );
  defs.append(halo);
  svg.append(defs);

  // Room, floor, halo.
  svg.append(
    el('rect', { x: 0, y: 0, width: 1200, height: 860, fill: 'url(#bg)' }),
    el('ellipse', { cx: 600, cy: 300, rx: 560, ry: 300, fill: 'url(#halo)' }),
    el('rect', { x: 0, y: 756, width: 1200, height: 104, fill: 'url(#floor)' }),
    el('rect', { x: 0, y: 756, width: 1200, height: 2, fill: 'rgba(226,171,47,.08)' }),
  );

  // The duct from the bellows up into the case, drawn first so the plinth covers its end.
  svg.append(el('path', {
    d: 'M 252 786 C 284 786 290 764 290 728',
    fill: 'none', stroke: '#4a2f1b', 'stroke-width': 13, 'stroke-linecap': 'round',
  }));

  // Plinth, case, pilasters, cornice.
  svg.append(
    el('rect', { x: 196, y: 700, width: 808, height: 26, rx: 2, fill: 'url(#woodDark)', stroke: '#1c0f04' }),
    el('ellipse', { cx: 600, cy: 732, rx: 430, ry: 12, fill: 'rgba(0,0,0,.45)' }),
    el('rect', { x: 210, y: 64, width: 780, height: 636, fill: 'url(#wood)', stroke: '#1c0f04', 'stroke-width': 2 }),
    el('rect', { x: 210, y: 64, width: 26, height: 636, fill: 'url(#woodSide)' }),
    el('rect', { x: 964, y: 64, width: 26, height: 636, fill: 'url(#woodSide)' }),
    el('rect', { x: 234, y: 64, width: 2, height: 636, fill: 'rgba(226,171,47,.3)' }),
    el('rect', { x: 964, y: 64, width: 2, height: 636, fill: 'rgba(226,171,47,.3)' }),
    el('rect', { x: 192, y: 34, width: 816, height: 30, rx: 2, fill: 'url(#wood)', stroke: '#241708' }),
    el('rect', { x: 192, y: 60, width: 816, height: 3, fill: '#8f6a1f' }),
  );

  // Green velvet behind the pipes.
  svg.append(
    el('rect', { x: 238, y: 88, width: 724, height: 296, fill: 'url(#velvet)', stroke: '#0a241b' }),
    el('rect', { x: 244, y: 94, width: 712, height: 284, fill: 'none', stroke: 'rgba(226,171,47,.3)' }),
  );

  // Twenty-one gilded flats, tallest in the middle. Each pipe keeps its pitch class, so
  // the pipe (or pipes) of a sounding note shimmer.
  const pipesByPc = new Map<number, SVGElement[]>();
  const pipeFlat = el('g');
  for (let i = 0; i < 21; i += 1) {
    const x = 306 + i * 28;
    const h = 260 - Math.abs(i - 10) * 8;
    const y = 372 - h;
    const cx = x + 10;
    const pipe = el('g', { class: 'pipe', 'data-pc': i % 12 },
      el('rect', { x, y, width: 20, height: h, rx: 1.5, fill: 'url(#goldPipe)', stroke: '#6e4f14', 'stroke-width': 0.75 }),
      el('rect', { x: x + 3.5, y: y + 4, width: 4, height: h - 8, rx: 2, fill: 'rgba(255,255,255,.3)' }),
      el('polygon', { points: `${cx - 7},356 ${cx + 7},356 ${cx},363`, fill: '#d9a441' }),
      el('rect', { x: cx - 6, y: 363, width: 12, height: 9, rx: 1, fill: '#1c0f04' }),
    );
    const pc = i % 12;
    const list = pipesByPc.get(pc) ?? [];
    list.push(pipe);
    pipesByPc.set(pc, list);
    pipeFlat.append(pipe);
  }
  svg.append(pipeFlat);

  // Moulding under the pipes.
  svg.append(
    el('rect', { x: 226, y: 372, width: 748, height: 20, fill: 'url(#woodDark)', stroke: '#241708' }),
    el('rect', { x: 226, y: 372, width: 748, height: 2, fill: 'rgba(226,171,47,.4)' }),
  );

  // Wind gauge: a brass dial whose needle follows the blower.
  const gauge = el('g');
  const needle = el('line', { id: 'needle', x1: 264, y1: 305, x2: 264, y2: 281, stroke: '#e2ab2f', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  needle.style.transformBox = 'view-box';
  needle.style.transformOrigin = '264px 300px';
  const ticks: SVGElement[] = [];
  for (let k = 0; k <= 4; k += 1) {
    const a = ((-120 + k * 60) * Math.PI) / 180;
    ticks.push(el('line', {
      x1: 264 + Math.sin(a) * 19, y1: 300 - Math.cos(a) * 19,
      x2: 264 + Math.sin(a) * 23, y2: 300 - Math.cos(a) * 23,
      stroke: '#d8c9a8', 'stroke-width': 1.5,
    }));
  }
  const windText = el('text', { x: 264, y: 346, 'text-anchor': 'middle', 'font-size': 12, fill: '#e2ab2f', 'font-family': 'Georgia, serif' }, '75%');
  gauge.append(
    el('circle', { cx: 264, cy: 300, r: 30, fill: 'url(#brass)', stroke: '#6e4f14', 'stroke-width': 2 }),
    el('circle', { cx: 264, cy: 300, r: 25, fill: '#14100a' }),
    ...ticks,
    el('text', { x: 264, y: 316, 'text-anchor': 'middle', 'font-size': 6.5, fill: '#d8c9a8', 'font-family': 'Georgia, serif', 'letter-spacing': 1 }, 'WIND'),
    needle,
    el('circle', { cx: 264, cy: 300, r: 3, fill: '#e8bd5e' }),
    windText,
  );
  svg.append(gauge);

  // Mode plates: which keyboard the letters play, and the stop picker.
  const plates: SVGElement[] = [];
  const plateSpecs: [string, number, number][] = [['PEDALS', 0, 96], ['I', 1, 44], ['II', 2, 52], ['III', 3, 52], ['STOPS', 4, 92]];
  let px = 408;
  for (const [label, mode, w] of plateSpecs) {
    const group = el('g', { class: 'plate', 'data-mode': mode },
      el('rect', { x: px, y: 402, width: w, height: 32, rx: 4, fill: '#241708', stroke: '#8f6a1f', 'stroke-width': 1.25 }),
      el('text', { x: px + w / 2, y: 423, 'text-anchor': 'middle', 'font-size': 11, fill: '#d8c9a8', 'font-family': 'Georgia, serif', 'letter-spacing': 1.5 }, label),
      el('title', {}, mode === 4 ? 'Stop picker — key 4' : `Keyboard ${label} — key ${mode}`),
    );
    group.addEventListener('click', () => handlers.onMode(mode));
    plates.push(group);
    px += w + 12;
  }
  svg.append(...plates);

  // The three manuals.
  const keys = new Map<string, SVGElement>();
  const boards: Record<string, KeyRefs> = {};
  boards.m1 = buildManual('m1', 446, handlers, keys);
  boards.m2 = buildManual('m2', 506, handlers, keys);
  boards.m3 = buildManual('m3', 566, handlers, keys);
  // data-midi for the pointer wiring.
  for (const [key, rect] of keys) {
    const midi = Number(key.split(':')[1]);
    rect.setAttribute('data-midi', String(midi));
  }
  svg.append(boards.m1.group, boards.m2.group, boards.m3.group);

  // Nameboard.
  svg.append(
    el('rect', { x: 460, y: 646, width: 280, height: 36, rx: 4, fill: 'url(#brass)', stroke: '#6e4f14', 'stroke-width': 1.5 }),
    el('text', { x: 600, y: 669, 'text-anchor': 'middle', 'font-size': 13, fill: '#2a1c08', 'font-family': 'Georgia, serif', 'letter-spacing': 2.5 }, 'SLOPPEL · OPVS X'),
  );

  // Stop jamb, left: one peg per stop.
  const jamb = el('g', { class: 'jamb', 'data-jamb': 'stops' });
  jamb.append(
    el('rect', { x: 236, y: 446, width: 102, height: 250, rx: 4, fill: 'url(#woodDark)', stroke: '#241708' }),
    el('rect', { x: 242, y: 452, width: 90, height: 238, fill: 'none', stroke: 'rgba(226,171,47,.25)' }),
  );
  const pegs = new Map<string, SVGGElement>();
  STOPS.forEach((stop, k) => {
    const y = 462 + k * 22;
    const peg = el('g', { class: 'peg', 'data-stop': stop.id },
      el('rect', { x: 242, y: y - 10, width: 90, height: 20, fill: 'transparent' }),
      el('circle', { class: 'ring', cx: 256, cy: y, r: 9.5, fill: 'none', stroke: '#e2ab2f', 'stroke-width': 1.2 }),
      el('circle', { class: 'knob', cx: 256, cy: y, r: 6.5, fill: 'url(#brass)', stroke: '#6e4f14' }),
      el('text', { class: 'plate-label', x: 272, y: y + 3, 'font-size': 8, fill: '#c9b98f', 'font-family': 'Georgia, serif' }, stop.short),
      el('title', {}, `${stop.name} — click, or key ${LETTERS[k]?.toUpperCase()} in mode 4`),
    );
    peg.addEventListener('click', () => handlers.onStopToggle(stop.id));
    pegs.set(stop.id, peg);
    jamb.append(peg);
  });
  svg.append(jamb);

  // Right jamb: the cymbal button, a rosette, and the tremulant lamp.
  const rightJamb = el('g', { class: 'jamb' });
  const cymbalBtn = el('g', { class: 'cymbalbtn' },
    el('circle', { cx: 913, cy: 492, r: 21, fill: 'url(#brass)', stroke: '#6e4f14', 'stroke-width': 2 }),
    el('circle', { cx: 913, cy: 492, r: 16, fill: 'none', stroke: 'rgba(255,255,255,.25)' }),
    el('text', { x: 913, y: 496, 'text-anchor': 'middle', 'font-size': 8, fill: '#2a1c08', 'font-family': 'Georgia, serif', 'letter-spacing': 0.5 }, 'CYMBEL'),
    el('title', {}, 'Cymbal — Space, or click'),
  );
  cymbalBtn.addEventListener('click', () => handlers.onCymbal());
  const tremLamp = el('circle', { id: 'tremLamp', cx: 913, cy: 650, r: 5, fill: '#3a2a12', stroke: '#6e4f14' });
  rightJamb.append(
    el('rect', { x: 862, y: 446, width: 102, height: 250, rx: 4, fill: 'url(#woodDark)', stroke: '#241708' }),
    el('rect', { x: 868, y: 452, width: 90, height: 238, fill: 'none', stroke: 'rgba(226,171,47,.25)' }),
    cymbalBtn,
    el('text', { x: 913, y: 530, 'text-anchor': 'middle', 'font-size': 8.5, fill: '#c9b98f', 'font-family': 'Georgia, serif' }, 'SPACE'),
    el('circle', { cx: 913, cy: 584, r: 24, fill: 'none', stroke: '#8f6a1f' }),
    el('circle', { cx: 913, cy: 584, r: 16, fill: 'none', stroke: '#8f6a1f' }),
    el('circle', { cx: 913, cy: 584, r: 8, fill: 'url(#brass)', opacity: 0.8 }),
    tremLamp,
    el('text', { x: 913, y: 670, 'text-anchor': 'middle', 'font-size': 7, fill: '#c9b98f', 'font-family': 'Georgia, serif', 'letter-spacing': 1 }, 'TREM.'),
  );
  svg.append(rightJamb);

  // The bellows: a shoe bellows on the floor, breathing on its own. The top board and the
  // folds move together; main.ts drives them from an animation frame.
  const bellowsTop = el('g');
  const fold = el('rect', { x: 104, y: 724, width: 152, height: 72, fill: '#2a1608' });
  const ribs = [142, 180, 218].map((x) => el('line', { x1: x, y1: 726, x2: x, y2: 794, stroke: '#1c0e04', 'stroke-width': 3 }));
  bellowsTop.append(
    el('rect', { x: 100, y: 712, width: 160, height: 12, rx: 2, fill: 'url(#wood)', stroke: '#241708' }),
    el('rect', { x: 66, y: 714, width: 36, height: 8, rx: 3, fill: 'url(#woodDark)' }),
    el('circle', { cx: 66, cy: 718, r: 6, fill: 'url(#brass)' }),
  );
  svg.append(
    fold,
    ...ribs,
    bellowsTop,
    el('rect', { x: 96, y: 796, width: 168, height: 14, rx: 2, fill: 'url(#woodDark)', stroke: '#241708' }),
  );

  // The pedal board.
  const pedals = buildPedals(handlers, keys);
  svg.append(pedals.group);
  for (const [key, rect] of keys) {
    if (!key.startsWith('pedal:')) continue;
    rect.setAttribute('data-midi', key.split(':')[1] ?? '');
  }

  svg.addEventListener('contextmenu', (e) => e.preventDefault());
  root.append(svg);

  const boardGroups: Record<string, SVGGElement> = {
    pedal: pedals.group, m1: boards.m1?.group as SVGGElement, m2: boards.m2?.group as SVGGElement, m3: boards.m3?.group as SVGGElement,
  };

  let sounding = new Set<number>();

  return {
    setMode(mode: number): void {
      plates.forEach((p, i) => p.classList.toggle('active', i === mode));
      const activeBoard = mode <= 3 ? (mode === 0 ? 'pedal' : `m${mode}`) : null;
      for (const [name, g] of Object.entries(boardGroups)) {
        g.classList.toggle('active', name === activeBoard);
        g.classList.toggle('dim', activeBoard === null || name !== activeBoard);
      }
      jamb.classList.toggle('active', mode === 4);
    },
    pressKey(board, midi, down): void {
      keys.get(`${board}:${midi}`)?.classList.toggle('down', down);
    },
    setStop(id, drawn): void {
      pegs.get(id)?.classList.toggle('drawn', drawn);
      if (id === 'tremulant') tremLamp.classList.toggle('on', drawn);
    },
    setWind(w): void {
      const deg = -120 + w * 240;
      needle.style.transform = `rotate(${deg}deg)`;
      windText.textContent = `${Math.round(w * 100)}%`;
    },
    setSoundingPcs(pcs: Set<number>): void {
      for (const [pc, list] of pipesByPc) {
        const on = pcs.has(pc);
        const was = sounding.has(pc);
        if (on === was) continue;
        for (const p of list) p.classList.toggle('sounding', on);
      }
      sounding = pcs;
    },
    setBellows(pump: number): void {
      bellowsTop.setAttribute('transform', `translate(0 ${pump})`);
      fold.setAttribute('y', String(724 + pump));
      fold.setAttribute('height', String(72 - pump));
      for (const rib of ribs) rib.setAttribute('y1', String(726 + pump));
    },
    pulseCymbal(): void {
      cymbalBtn.classList.remove('hit');
      // Force a reflow so the animation can play again on the next hit.
      void cymbalBtn.getBoundingClientRect();
      cymbalBtn.classList.add('hit');
      window.setTimeout(() => cymbalBtn.classList.remove('hit'), 200);
    },
  };
}