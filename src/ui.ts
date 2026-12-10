// The organ console, seen from the bench: three terraced manuals, the pedal board below,
// and a stop jamb of drawknobs on each side, angled towards the player the way real
// consoles terrace them. There is no camera here — the scene is defined in centimetres and
// projected through a pinhole (`proj`), so the manuals converge the way they do in a
// photograph, the black keys stand up off the whites, and a drawn knob stands off its
// jamb. The wood is procedural: feTurbulence stretched along the grain, desaturated and
// multiplied into the oak. Each stop carries a little tin nameplate with its name cut into
// it, highlighted on one edge so the letters read as engraved rather than printed.
//
// The console's bounding box becomes the viewBox at runtime, and the svg covers the window
// with preserveAspectRatio slice: on a landscape page the jambs reach the left and right
// edges, and the crop falls where the case is plainest.

import { DIV_NAMES, STOPS } from './stops';
import type { Division, Stop } from './stops';

export type Board = 'pedal' | 'm1' | 'm2' | 'm3';

export interface OrganHandlers {
  onNoteDown(board: Board, midi: number): void;
  onNoteUp(board: Board, midi: number): void;
  onStopToggle(id: string): void;
  onMode(mode: number): void;
  onApplause(): void;
}

export interface OrganUI {
  setMode(mode: number): void;
  pressKey(board: Board, midi: number, down: boolean): void;
  setStop(id: string, drawn: boolean): void;
  setWind(w: number): void;
  setSoundingPcs(pcs: Set<number>): void;
  pulseApplause(): void;
}

const NS = 'http://www.w3.org/2000/svg';
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const BLACK = [1, 3, 6, 8, 10];
const BASE: Record<Board, number> = { pedal: 36, m1: 60, m2: 60, m3: 60 };

const noteName = (midi: number): string => `${NAMES[midi % 12] ?? ''}${Math.floor(midi / 12) - 1}`;

// The camera: a head's height above the keys, a bench's distance back, tilted down at the
// manuals. Everything else in the file is centimetres going through this.
const PHI = 0.33;
const H = 40;
const ZC = 150;
const FOC = 1200;
const CX = 600;
const CY = 314;
const CP = Math.cos(PHI);
const SP = Math.sin(PHI);

type Pt = [number, number];
type Pt3 = [number, number, number];

function proj(x: number, y: number, z: number): Pt {
  const depth = (H - y) * SP + (ZC - z) * CP;
  const yc = (y - H) * CP - (z - ZC) * SP;
  const k = FOC / depth;
  return [CX + x * k, CY - yc * k];
}

const pts = (...ps: Pt[]): string => ps.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

// An affine map from a panel's own centimetre grid to the screen, so engravings lie on the
// plane they are carved into. Local y runs downwards, so text reads the right way up.
function panelMatrix(o: Pt3, ex: Pt3, ey: Pt3): string {
  const s0 = proj(...o);
  const sx = proj(o[0] + ex[0], o[1] + ex[1], o[2] + ex[2]);
  const sy = proj(o[0] + ey[0], o[1] + ey[1], o[2] + ey[2]);
  const le = Math.hypot(ex[0], ex[1], ex[2]);
  const lv = Math.hypot(ey[0], ey[1], ey[2]);
  const a = (sx[0] - s0[0]) / le;
  const b = (sx[1] - s0[1]) / le;
  const c = (sy[0] - s0[0]) / lv;
  const d = (sy[1] - s0[1]) / lv;
  return `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${c.toFixed(4)} ${d.toFixed(4)} ${s0[0].toFixed(1)} ${s0[1].toFixed(1)})`;
}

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

// Oak: fractal noise stretched along one axis (that is what makes noise read as grain),
// taken to grey, lifted into the 0.5..1.3 range, and multiplied into the board colour.
function woodFilter(id: string, bf: string, seed: number): SVGElement {
  const f = el('filter', { id, x: '-10%', y: '-10%', width: '120%', height: '120%', 'color-interpolation-filters': 'sRGB' });
  f.append(
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: bf, numOctaves: 4, seed, result: 'n' }),
    el('feColorMatrix', { in: 'n', type: 'saturate', values: 0, result: 'g' }),
  );
  const transfer = el('feComponentTransfer', { in: 'g', result: 't' });
  const fns: Array<keyof SVGElementTagNameMap> = ['feFuncR', 'feFuncG', 'feFuncB'];
  for (const fn of fns) transfer.append(el(fn, { type: 'linear', slope: 0.8, intercept: 0.5 }));
  f.append(
    transfer,
    el('feBlend', { in: 'SourceGraphic', in2: 't', mode: 'multiply', result: 'm' }),
    el('feComposite', { in: 'm', in2: 'SourceAlpha', operator: 'in' }),
  );
  return f;
}

const css = `
  body { margin: 0; background: #0b0906; color: #d8c9a8; font-family: Georgia, 'Times New Roman', serif; }
  #app { position: fixed; inset: 0; }
  svg.organ { position: absolute; inset: 0; width: 100%; height: 100%; display: block;
    user-select: none; -webkit-user-select: none; touch-action: manipulation; }
  .organ text { pointer-events: none; }
  .key { cursor: pointer; transition: filter .07s; }
  .key:hover { filter: brightness(1.14); }
  .key.down { filter: brightness(.78); }
  .board { transition: opacity .2s, filter .2s; }
  .board.dim { opacity: .6; }
  .board.active { filter: drop-shadow(0 0 7px rgba(226, 171, 47, .4)); }
  .jamb { transition: filter .2s; }
  .jamb.active { filter: drop-shadow(0 0 9px rgba(226, 171, 47, .55)); }
  .peg { cursor: pointer; }
  .peg .knob, .peg .ring, .peg .shadow { transition: opacity .15s; }
  .plate { cursor: pointer; }
  .plate rect, .plate text { transition: fill .15s; }
  .plate.active { filter: drop-shadow(0 0 5px rgba(226, 171, 47, .45)); }
  .plate.active rect { fill: url(#brass); }
  .plate.active text { fill: #241708; }
  .applausebtn { cursor: pointer; }
  .applausebtn.hit { animation: cympulse .18s ease-out; transform-box: fill-box; transform-origin: center; }
  @keyframes cympulse { 0% { transform: scale(.9); } 100% { transform: scale(1); } }
  .pipe { transition: filter .09s; }
  .pipe.sounding { filter: brightness(1.6) drop-shadow(0 0 6px rgba(226, 171, 47, .8)); }
  #tremLamp { transition: fill .15s; }
  #tremLamp.on { fill: #e2ab2f; filter: drop-shadow(0 0 4px rgba(226, 171, 47, .9)); }
  .bulbglow { animation: twinkle 2.8s ease-in-out infinite; }
  @keyframes twinkle { 0%, 100% { opacity: .7; } 50% { opacity: 1; } }
  #needle { transition: transform .12s; }
  .foot { position: absolute; left: 50%; transform: translateX(-50%); bottom: 8px;
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    max-width: min(1020px, 96vw); }
  .help { text-align: center; font: 400 12px/1.6 system-ui, sans-serif;
    color: #a89878; background: rgba(11, 9, 6, .78); border-radius: 8px; padding: 3px 14px; }
  .help b { color: #e2ab2f; font-weight: 600; }
  #hint { font: 400 13px system-ui, sans-serif; color: #e2ab2f; background: rgba(11, 9, 6, .78);
    border-radius: 8px; padding: 3px 14px; animation: hintpulse 1.6s ease-in-out infinite; }
  #hint[hidden] { display: none; }
  @keyframes hintpulse { 50% { opacity: .4; } }
`;

interface GeomEntry {
  poly: SVGPolygonElement;
  rest: string;
  down: string;
}

interface KeyRefs {
  group: SVGGElement;
  keys: Map<string, SVGElement>;
}

interface PegRefs {
  knob: SVGEllipseElement;
  ring: SVGEllipseElement;
  shadow: SVGEllipseElement;
  drawn: Pt;
  pushed: Pt;
}

// One manual: twenty-six keys standing in terraced oak, whites in a row and blacks riding
// on top, with a rail of thumb pistons under the front edge.
function buildManual(
  board: Board,
  keyY: number,
  zF: number,
  handlers: OrganHandlers,
  keys: Map<string, SVGElement>,
  geom: Map<string, GeomEntry[]>,
): KeyRefs {
  const group = el('g', { class: 'board', 'data-board': board });
  const depth = 15;
  const x0 = -18;

  // Rail and cheeks first, so the keys sit in front of them.
  group.append(
    el('polygon', {
      points: pts(proj(x0 - 3, keyY - 1.4, zF + 0.6), proj(x0 + 39, keyY - 1.4, zF + 0.6), proj(x0 + 39, keyY - 3.8, zF + 0.6), proj(x0 - 3, keyY - 3.8, zF + 0.6)),
      fill: '#5a3a18', filter: 'url(#woodOak)', stroke: 'rgba(0,0,0,.35)', 'stroke-width': 0.4,
    }),
  );
  for (const side of [-1, 1]) {
    const a = side < 0 ? x0 - 3 : x0 + 36;
    const b = side < 0 ? x0 : x0 + 39;
    group.append(
      el('polygon', {
        points: pts(proj(a, keyY + 1.8, zF - depth), proj(b, keyY + 1.8, zF - depth), proj(b, keyY + 1.8, zF), proj(a, keyY + 1.8, zF)),
        fill: '#66431f', filter: 'url(#woodOak)', stroke: 'rgba(0,0,0,.3)', 'stroke-width': 0.3,
      }),
      el('polygon', {
        points: pts(proj(a, keyY + 1.8, zF), proj(b, keyY + 1.8, zF), proj(b, keyY - 3.8, zF), proj(a, keyY - 3.8, zF)),
        fill: '#4a2f14', filter: 'url(#woodOak)', stroke: 'rgba(0,0,0,.3)', 'stroke-width': 0.3,
      }),
    );
  }
  // Thumb pistons: a row of little ivory studs, decorative, as on a real keydesk.
  for (let i = 0; i < 7; i += 1) {
    const p = proj(x0 + 3 + i * 5, keyY - 2.6, zF + 0.7);
    const k = FOC / ((H - keyY) * SP + (ZC - zF) * CP);
    group.append(el('ellipse', { cx: p[0], cy: p[1], rx: 0.55 * k, ry: 0.4 * k, fill: '#e8dfc8', stroke: 'rgba(0,0,0,.4)', 'stroke-width': 0.3 }));
  }

  const entries: GeomEntry[] = [];
  let slot = 0;
  const whites: SVGElement[] = [];
  const blacks: SVGElement[] = [];
  for (let i = 0; i < 26; i += 1) {
    const midi = BASE[board] + i;
    const isBlack = BLACK.includes(midi % 12);
    const letter = LETTERS[i] ?? '';
    const title = el('title', {}, `${noteName(midi)} — key ${letter.toUpperCase()}`);
    const g = el('g', { class: 'key', 'data-midi': midi }, title);
    const list: GeomEntry[] = [];
    if (isBlack) {
      const mid = x0 + slot * 2.4;
      const a = mid - 0.65;
      const b = mid + 0.65;
      const z0 = zF - 0.8;
      const z1 = zF - 9.5;
      const top = el('polygon', { fill: 'url(#ebonyTop)', stroke: '#000', 'stroke-width': 0.25 });
      const front = el('polygon', { fill: 'url(#ebonyFront)', stroke: '#000', 'stroke-width': 0.25 });
      g.append(top, front);
      const rest = [
        pts(proj(a, keyY + 1.5, z0), proj(b, keyY + 1.5, z0), proj(b, keyY + 1.5, z1), proj(a, keyY + 1.5, z1)),
        pts(proj(a, keyY + 1.5, z0), proj(b, keyY + 1.5, z0), proj(b, keyY, z0), proj(a, keyY, z0)),
      ];
      const down = [
        pts(proj(a, keyY + 0.6, z0), proj(b, keyY + 0.6, z0), proj(b, keyY + 0.6, z1), proj(a, keyY + 0.6, z1)),
        pts(proj(a, keyY + 0.6, z0), proj(b, keyY + 0.6, z0), proj(b, keyY - 0.9, z0), proj(a, keyY - 0.9, z0)),
      ];
      list.push({ poly: top, rest: rest[0] ?? '', down: down[0] ?? '' }, { poly: front, rest: rest[1] ?? '', down: down[1] ?? '' });
      blacks.push(g);
    } else {
      const a = x0 + slot * 2.4;
      const b = a + 2.4;
      const top = el('polygon', { fill: 'url(#ivoryTop)', stroke: '#2a1c10', 'stroke-width': 0.25 });
      const front = el('polygon', { fill: 'url(#ivoryFront)', stroke: '#2a1c10', 'stroke-width': 0.25 });
      g.append(top, front);
      const rest = [
        pts(proj(a, keyY, zF), proj(b, keyY, zF), proj(b, keyY, zF - depth), proj(a, keyY, zF - depth)),
        pts(proj(a, keyY, zF), proj(b, keyY, zF), proj(b, keyY - 1.4, zF), proj(a, keyY - 1.4, zF)),
      ];
      const down = [
        pts(proj(a, keyY - 0.9, zF), proj(b, keyY - 0.9, zF), proj(b, keyY - 0.9, zF - depth), proj(a, keyY - 0.9, zF - depth)),
        pts(proj(a, keyY - 0.9, zF), proj(b, keyY - 0.9, zF), proj(b, keyY - 2.3, zF), proj(a, keyY - 2.3, zF)),
      ];
      list.push({ poly: top, rest: rest[0] ?? '', down: down[0] ?? '' }, { poly: front, rest: rest[1] ?? '', down: down[1] ?? '' });
      whites.push(g);
      slot += 1;
    }
    for (const e of list) {
      e.poly.setAttribute('points', e.rest);
      entries.push(e);
    }
    keys.set(`${board}:${midi}`, g);
    geom.set(`${board}:${midi}`, list);
  }
  for (const g of whites) group.append(g);
  for (const g of blacks) group.append(g);
  wireNotes(group, board, handlers);
  return { group, keys };
}

// The pedal board: broad oak keys under the manuals, sharps narrow and short between them.
function buildPedals(handlers: OrganHandlers, keys: Map<string, SVGElement>, geom: Map<string, GeomEntry[]>): KeyRefs {
  const group = el('g', { class: 'board', 'data-board': 'pedal' });
  const y = -16;
  const zF = 28;
  const depth = 12;
  let cursor = -36.1;
  const entries: GeomEntry[] = [];
  const sharps: SVGElement[] = [];
  const naturals: SVGElement[] = [];
  for (let i = 0; i < 26; i += 1) {
    const midi = BASE.pedal + i;
    const isBlack = BLACK.includes(midi % 12);
    const letter = LETTERS[i] ?? '';
    const title = el('title', {}, `${noteName(midi)} — key ${letter.toUpperCase()}`);
    const g = el('g', { class: 'key', 'data-midi': midi }, title);
    const list: GeomEntry[] = [];
    if (isBlack) {
      const a = cursor;
      const b = cursor + 2.2;
      const top = el('polygon', { fill: 'url(#ebonyTop)', stroke: '#000', 'stroke-width': 0.3 });
      const front = el('polygon', { fill: 'url(#ebonyFront)', stroke: '#000', 'stroke-width': 0.3 });
      g.append(top, front);
      const rest = [
        pts(proj(a, y + 1.2, zF), proj(b, y + 1.2, zF), proj(b, y + 1.2, zF - 8), proj(a, y + 1.2, zF - 8)),
        pts(proj(a, y + 1.2, zF), proj(b, y + 1.2, zF), proj(b, y, zF), proj(a, y, zF)),
      ];
      const down = [
        pts(proj(a, y + 0.3, zF), proj(b, y + 0.3, zF), proj(b, y + 0.3, zF - 8), proj(a, y + 0.3, zF - 8)),
        pts(proj(a, y + 0.3, zF), proj(b, y + 0.3, zF), proj(b, y - 0.9, zF), proj(a, y - 0.9, zF)),
      ];
      list.push({ poly: top, rest: rest[0] ?? '', down: down[0] ?? '' }, { poly: front, rest: rest[1] ?? '', down: down[1] ?? '' });
      sharps.push(g);
      cursor += 2.2;
    } else {
      const a = cursor;
      const b = cursor + 3.2;
      const top = el('polygon', { fill: 'url(#pedalTop)', stroke: '#241708', 'stroke-width': 0.3 });
      const front = el('polygon', { fill: 'url(#pedalFront)', stroke: '#241708', 'stroke-width': 0.3 });
      g.append(top, front);
      const rest = [
        pts(proj(a, y, zF), proj(b, y, zF), proj(b, y, zF - depth), proj(a, y, zF - depth)),
        pts(proj(a, y, zF), proj(b, y, zF), proj(b, y - 2.4, zF), proj(a, y - 2.4, zF)),
      ];
      const down = [
        pts(proj(a, y - 0.9, zF), proj(b, y - 0.9, zF), proj(b, y - 0.9, zF - depth), proj(a, y - 0.9, zF - depth)),
        pts(proj(a, y - 0.9, zF), proj(b, y - 0.9, zF), proj(b, y - 3.3, zF), proj(a, y - 3.3, zF)),
      ];
      list.push({ poly: top, rest: rest[0] ?? '', down: down[0] ?? '' }, { poly: front, rest: rest[1] ?? '', down: down[1] ?? '' });
      naturals.push(g);
      cursor += 3.2;
    }
    for (const e of list) {
      e.poly.setAttribute('points', e.rest);
      entries.push(e);
    }
    keys.set(`pedal:${midi}`, g);
    geom.set(`pedal:${midi}`, list);
  }
  // Side blocks and the base board the whole board stands on.
  for (const side of [-1, 1]) {
    const a = side < 0 ? -40 : 36.1;
    const b = side < 0 ? -36.1 : 40;
    group.append(
      el('polygon', {
        points: pts(proj(a, y + 2, zF - depth), proj(b, y + 2, zF - depth), proj(b, y + 2, zF), proj(a, y + 2, zF)),
        fill: '#5a3a18', filter: 'url(#woodOak)', stroke: 'rgba(0,0,0,.3)', 'stroke-width': 0.3,
      }),
      el('polygon', {
        points: pts(proj(a, y + 2, zF), proj(b, y + 2, zF), proj(b, y - 4, zF), proj(a, y - 4, zF)),
        fill: '#4a2f14', filter: 'url(#woodOak)', stroke: 'rgba(0,0,0,.3)', 'stroke-width': 0.3,
      }),
    );
  }
  for (const g of sharps) group.append(g);
  for (const g of naturals) group.append(g);
  wireNotes(group, 'pedal', handlers);
  return { group, keys };
}

// Mouse and touch: press a key and it sounds, whatever the mode; pointer ids are tracked
// so chords work and a finger sliding off still releases its note.
function wireNotes(group: SVGGElement, board: Board, handlers: OrganHandlers): void {
  group.addEventListener('pointerdown', (e) => {
    const g = (e.target as SVGElement).closest?.('g.key');
    if (g === null || g === undefined) return;
    e.preventDefault();
    const midi = Number(g.getAttribute('data-midi'));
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

const DIV_COLOR: Record<Division, string> = {
  great: '#e2ab2f', swell: '#8fb4d9', choir: '#9fc98f', pedal: '#d98f7f',
};

// Advent, at the top of the case: an evergreen garland swagged in three drapes, with warm
// incandescent bulbs woven into the branches — the amber-white of a real Christmas
// mini-light (~2400 K), no colours, just a faint shimmer as the glass breathes.
const GREENS = ['#16301c', '#1e4028', '#2a5233', '#20452a', '#123a20', '#33603c'];
const BULB_CORES = ['#ffe9c4', '#ffdfae', '#fff3d8'];

function buildGarland(): SVGGElement {
  const g = el('g', { 'pointer-events': 'none' });
  const yTop = 16.5;
  const sag = 3.2;
  const knots = [-44, -14.67, 14.67, 44];
  const at = (t: number, x0: number, x1: number): Pt3 => {
    const u = t * 2 - 1;
    return [x0 + (x1 - x0) * t, yTop - sag * (1 - u * u), -8];
  };
  // The woody stem first, in three drapes, then the boughs' needles over it.
  const swags: Array<{ x0: number; x1: number }> = [];
  const cord: string[] = [];
  for (let s = 0; s < knots.length - 1; s += 1) {
    const x0 = knots[s] ?? 0;
    const x1 = knots[s + 1] ?? 0;
    swags.push({ x0, x1 });
    const path: string[] = [];
    for (let i = 0; i <= 40; i += 1) {
      const p = proj(...at(i / 40, x0, x1));
      path.push(`${p[0].toFixed(1)} ${p[1].toFixed(1)}`);
    }
    cord.push(`M ${path.join(' L ')}`);
  }
  g.append(el('path', { d: cord.join(' '), fill: 'none', stroke: '#33230e', 'stroke-width': 2.6, opacity: 0.95 }));
  for (const { x0, x1 } of swags) {
    for (let i = 0; i <= 40; i += 1) {
      const t = i / 40;
      const p = proj(...at(t, x0, x1));
      // The tangent of the drape, so the needles sweep backwards along the stem the way
      // needles sweep along a cut bough.
      const q = proj(...at(Math.min(1, t + 0.03), x0, x1));
      const ax = q[0] - p[0];
      const ay = q[1] - p[1];
      const len = Math.hypot(ax, ay) || 1;
      const ux = ax / len;
      const uy = ay / len;
      for (let k = 0; k < 8; k += 1) {
        const spread = (k / 7 - 0.5) * 2.6 + (Math.random() - 0.5) * 0.3;
        const c = Math.cos(spread);
        const s2 = Math.sin(spread);
        const dx = -ux * c + uy * s2;
        const dy = -ux * s2 - uy * c;
        const l = 4 + Math.random() * 4;
        g.append(el('line', {
          x1: p[0], y1: p[1], x2: p[0] + dx * l, y2: p[1] + dy * l,
          stroke: GREENS[(i + k) % GREENS.length] ?? '#1e4028',
          'stroke-width': 1.1, 'stroke-linecap': 'round', opacity: 0.95,
        }));
      }
    }
    // The bulbs, woven into the branches rather than hung in front of them.
    for (let k = 0; k < 6; k += 1) {
      const p = proj(...at((k + 0.5) / 6, x0, x1));
      g.append(
        el('circle', {
          class: 'bulbglow', cx: p[0], cy: p[1] + 1.5, r: 8, fill: 'url(#bulbGlow)',
          style: `animation-delay:-${(Math.random() * 2.8).toFixed(2)}s`,
        }),
        el('circle', { cx: p[0], cy: p[1] + 1.5, r: 2.2, fill: BULB_CORES[k % BULB_CORES.length] ?? '#ffe9c4' }),
      );
    }
  }
  return g;
}

interface JambGroup {
  division: Division;
  col: 0 | 1;
  stops: Array<{ stop: Stop; letter: string }>;
}

// A stop jamb: an oak panel angled towards the player, carrying one column of drawknobs
// per division it serves, with the division's name engraved above them. Drawn knobs stand
// off the panel and catch a ring of light; pushed ones sit flush and dark. Under each knob
// a little tin plate carries its name, cut in and lit on one edge so it reads as engraved;
// the reeds' names are cut in red, as builders colour them.
function buildJamb(
  side: -1 | 1,
  groups: JambGroup[],
  handlers: OrganHandlers,
): { group: SVGGElement; pegs: Map<string, PegRefs> } {
  const group = el('g', { class: 'jamb' });
  const o: Pt3 = [46 * side, -10, 14];
  const d1: Pt3 = [-0.55 * side, 0, -0.835];
  const n: Pt3 = [-0.835 * side, 0, 0.55];
  // Engravings run along the panel's long axis, but on the right jamb that axis points
  // screen-left, which would mirror the letters: flip it there.
  const ex: Pt3 = side < 0 ? d1 : [-d1[0], 0, -d1[2]];
  const at = (along: number, up: number, out = 0): Pt3 => [
    o[0] + d1[0] * along + n[0] * out,
    o[1] + up,
    o[2] + d1[2] * along + n[2] * out,
  ];
  const along = (col: 0 | 1): number => (col === 0 ? 9 : 21);
  const quad = (a: Pt3, b: Pt3, c: Pt3, d: Pt3, fill: string): SVGPolygonElement =>
    el('polygon', { points: pts(proj(...a), proj(...b), proj(...c), proj(...d)), fill, filter: 'url(#woodOak)', stroke: 'rgba(0,0,0,.35)', 'stroke-width': 0.4 });
  // The panel reaches 1.2 below the lowest knob of the grid: a nameplate hangs 4.1 below its
  // knob and the lowest knob sits at 3.3, so without this the bottom plate would hang off the
  // case edge. The inner border keeps its 1.5 inset from the new bottom too.
  group.append(
    quad(at(0, -1.2), at(34, -1.2), at(34, 26), at(0, 26), '#57381a'),
    quad(at(1.5, 0.3), at(32.5, 0.3), at(32.5, 24.5), at(1.5, 24.5), '#00000000'),
  );
  const pegs = new Map<string, PegRefs>();
  for (const g of groups) {
    const a = along(g.col);
    group.append(el('text', {
      transform: panelMatrix(at(a, 25.8, 0.1), ex, [0, -1, 0]),
      'text-anchor': 'middle', 'font-size': 1.4, fill: DIV_COLOR[g.division],
      'font-family': 'Georgia, serif', 'letter-spacing': 0.3,
    }, DIV_NAMES[g.division].toUpperCase()));
    const nRows = g.stops.length;
    const step = nRows > 7 ? (22.5 - 3.3) / (nRows - 1) : 3.2;
    g.stops.forEach(({ stop, letter }, i) => {
      const up = 22.5 - i * step;
      const c = at(a, up);
      const drawnC = at(a, up, 1.1);
      const pushedC = at(a, up, -0.2);
      const sp = proj(...c);
      const rx = Math.hypot(proj(...at(a + 1.05, up))[0] - sp[0], proj(...at(a + 1.05, up))[1] - sp[1]);
      const ry = Math.hypot(proj(...at(a, up + 1.05))[0] - sp[0], proj(...at(a, up + 1.05))[1] - sp[1]);
      const reed = stop.kind === 'reed';
      // The nameplate: a tin rectangle on the panel, with the name twice — a dark cut and
      // a light edge a hair below it, which is how engraving catches the light.
      const plate = el('polygon', {
        points: pts(
          proj(...at(a - 4.6, up - 1.7, 0.12)), proj(...at(a + 4.6, up - 1.7, 0.12)),
          proj(...at(a + 4.6, up - 4.1, 0.12)), proj(...at(a - 4.6, up - 4.1, 0.12)),
        ),
        fill: 'url(#tin)', stroke: '#4c4a42', 'stroke-width': 0.25,
      });
      const shine = el('text', {
        transform: panelMatrix(at(a, up - 2.58, 0.16), ex, [0, -1, 0]),
        'text-anchor': 'middle', 'font-size': 1.55, fill: 'rgba(255,255,255,.4)', 'font-family': 'Georgia, serif',
      }, stop.short);
      const engrave = el('text', {
        transform: panelMatrix(at(a, up - 2.5, 0.16), ex, [0, -1, 0]),
        'text-anchor': 'middle', 'font-size': 1.55, fill: reed ? '#7a1408' : '#241708', 'font-family': 'Georgia, serif',
      }, stop.short);
      const shadow = el('ellipse', { class: 'shadow', cx: proj(...at(a, up, 0.5))[0], cy: proj(...at(a, up, 0.5))[1], rx, ry, fill: 'rgba(0,0,0,.5)', opacity: 0 });
      const knob = el('ellipse', { class: 'knob', cx: proj(...pushedC)[0], cy: proj(...pushedC)[1], rx, ry, fill: '#9d927c', stroke: '#3a2c18', 'stroke-width': 0.5 });
      const ring = el('ellipse', { class: 'ring', cx: proj(...drawnC)[0], cy: proj(...drawnC)[1], rx: rx * 1.25, ry: ry * 1.25, fill: 'none', stroke: '#e2ab2f', 'stroke-width': 0.8, opacity: 0 });
      const peg = el('g', { class: 'peg' }, plate, shine, engrave, shadow, knob, ring,
        el('title', {}, `${DIV_NAMES[g.division]} — ${stop.name} — click, or key ${letter} in mode 4`));
      peg.addEventListener('click', () => handlers.onStopToggle(stop.id));
      pegs.set(stop.id, { knob, ring, shadow, drawn: proj(...drawnC), pushed: proj(...pushedC) });
      group.append(peg);
    });
  }
  return { group, pegs };
}

export function buildOrgan(root: HTMLElement, handlers: OrganHandlers): OrganUI {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  const svg = el('svg', { class: 'organ', viewBox: '0 0 1200 740', preserveAspectRatio: 'xMidYMin slice', role: 'img', 'aria-label': 'An organ console seen from the player’s bench' });
  const defs = el('defs');
  defs.append(
    grad('ivoryTop', [[0, '#f8f1de'], [1, '#e6dab8']]),
    grad('ivoryFront', [[0, '#d9cba8'], [1, '#b3a486']]),
    grad('ebonyTop', [[0, '#332414'], [1, '#150d06']]),
    grad('ebonyFront', [[0, '#1a1108'], [1, '#0a0603']]),
    grad('pedalTop', [[0, '#7d5427'], [1, '#5a3a18']]),
    grad('pedalFront', [[0, '#452a12'], [1, '#2e1c0b']]),
    grad('goldPipe', [[0, '#f4d98c'], [0.45, '#c99a35'], [1, '#8a6320']], false),
    grad('brass', [[0, '#e8bd5e'], [0.5, '#c1913a'], [1, '#8f6a1f']]),
    grad('tin', [[0, '#e8e8e6'], [0.5, '#bdbdb9'], [1, '#8f8f8b']], false),
    woodFilter('woodOak', '0.005 0.09', 7),
    woodFilter('woodDark', '0.008 0.13', 23),
  );
  const bulbGlow = el('radialGradient', { id: 'bulbGlow', cx: 0.5, cy: 0.5, r: 0.5 });
  bulbGlow.append(
    el('stop', { offset: '0%', 'stop-color': 'rgba(255,190,110,0.55)' }),
    el('stop', { offset: '40%', 'stop-color': 'rgba(255,160,70,0.28)' }),
    el('stop', { offset: '100%', 'stop-color': 'rgba(255,140,50,0)' }),
  );
  defs.append(bulbGlow);
  svg.append(defs);

  // Everything the player sees lives in `world`; its bounding box becomes the viewBox, so
  // the console always fills the window edge to edge on a landscape page.
  const world = el('g');
  svg.append(world);
  root.append(svg);

  // The tops of the pipes, a thin band of gold above the top manual; they shimmer with the
  // note.
  const pipesByPc = new Map<number, SVGElement[]>();
  const pipeFlat = el('g');
  for (let i = 0; i < 21; i += 1) {
    const xc = -20 + i * 2;
    const h = 2 + (10 - Math.abs(i - 10)) * 0.2;
    const pipe = el('g', { class: 'pipe', 'data-pc': i % 12, opacity: 0.75 },
      el('polygon', {
        points: pts(proj(xc - 0.75, 11, -14), proj(xc + 0.75, 11, -14), proj(xc + 0.75, 11 + h, -14), proj(xc - 0.75, 11 + h, -14)),
        fill: 'url(#goldPipe)', stroke: '#6e4f14', 'stroke-width': 0.2,
      }),
    );
    const pc = i % 12;
    const list = pipesByPc.get(pc) ?? [];
    list.push(pipe);
    pipesByPc.set(pc, list);
    pipeFlat.append(pipe);
  }
  world.append(pipeFlat);

  // The case back behind the manuals.
  world.append(
    el('polygon', {
      points: pts(proj(-44, -6, -11), proj(44, -6, -11), proj(44, 10.5, -11), proj(-44, 10.5, -11)),
      fill: '#4a2f14', filter: 'url(#woodDark)', stroke: '#241708', 'stroke-width': 0.5,
    }),
  );

  // Stop jambs, left then right: each column serves one division, thirteen-plus columns
  // of drawknobs in all, grouped the way a builder groups them by division.
  const byDiv = new Map<Division, Array<{ stop: Stop; letter: string }>>();
  STOPS.forEach((stop, i) => {
    const list = byDiv.get(stop.division) ?? [];
    list.push({ stop, letter: LETTERS[i] ?? '' });
    byDiv.set(stop.division, list);
  });
  const left = buildJamb(-1, [
    { division: 'great', col: 0, stops: byDiv.get('great') ?? [] },
    { division: 'swell', col: 1, stops: byDiv.get('swell') ?? [] },
  ], handlers);
  const right = buildJamb(1, [
    { division: 'choir', col: 0, stops: byDiv.get('choir') ?? [] },
    { division: 'pedal', col: 1, stops: byDiv.get('pedal') ?? [] },
  ], handlers);
  world.append(left.group, right.group);
  const pegs = new Map<string, PegRefs>([...left.pegs, ...right.pegs]);

  // The three manuals, back to front.
  const keys = new Map<string, SVGElement>();
  const geom = new Map<string, GeomEntry[]>();
  const boards: Record<string, KeyRefs> = {};
  boards.m1 = buildManual('m1', 10, -4, handlers, keys, geom);
  boards.m2 = buildManual('m2', 4, 2, handlers, keys, geom);
  boards.m3 = buildManual('m3', -2, 8, handlers, keys, geom);
  world.append(boards.m1.group, boards.m2.group, boards.m3.group);

  // The knee panel: the case front between the lowest manual and the pedals, carrying the
  // mode rail, the wind gauge and the applause button.
  world.append(
    el('polygon', {
      points: pts(proj(-44, -6, 10), proj(44, -6, 10), proj(44, -16, 10), proj(-44, -16, 10)),
      fill: '#5a3a18', filter: 'url(#woodOak)', stroke: '#241708', 'stroke-width': 0.5,
    }),
    el('polygon', {
      points: pts(proj(-44, -6, 10), proj(44, -6, 10), proj(44, -7.5, 10.4), proj(-44, -7.5, 10.4)),
      fill: '#7a552c', filter: 'url(#woodOak)', stroke: 'rgba(0,0,0,.3)', 'stroke-width': 0.3,
    }),
    // The name, cut into the knee panel like the stop plates.
    el('text', {
      transform: panelMatrix([0, -8.88, 10.2], [1, 0, 0], [0, -1, 0]),
      'text-anchor': 'middle', 'font-size': 1.9, fill: 'rgba(255,255,255,.28)', 'font-family': 'Georgia, serif', 'letter-spacing': 0.2,
    }, 'SLOPPEL · OPVS X'),
    el('text', {
      transform: panelMatrix([0, -8.8, 10.2], [1, 0, 0], [0, -1, 0]),
      'text-anchor': 'middle', 'font-size': 1.9, fill: '#241708', 'font-family': 'Georgia, serif', 'letter-spacing': 0.2,
    }, 'SLOPPEL · OPVS X'),
    // The shadowed well between the knee panel and the pedal board.
    el('polygon', {
      points: pts(proj(-36, -16, 10), proj(36, -16, 10), proj(36, -16, 16), proj(-36, -16, 16)),
      fill: '#241708', stroke: 'none',
    }),
  );

  // Pedal board, base and cheeks.
  const pedals = buildPedals(handlers, keys, geom);
  world.append(pedals.group);

  // Mode plates on a rail across the knee panel.
  const plates: SVGElement[] = [];
  const plateSpecs: [string, number, number][] = [['PEDALS', 0, 74], ['I', 1, 34], ['II', 2, 40], ['III', 3, 40], ['STOPS', 4, 74]];
  const railP = proj(0, -13, 10);
  const railY = railP[1] - 13;
  let px = 600 - (74 + 34 + 40 + 40 + 74 + 4 * 10) / 2;
  for (const [label, mode, w] of plateSpecs) {
    const group = el('g', { class: 'plate', 'data-mode': mode },
      el('rect', { x: px, y: railY, width: w, height: 26, rx: 4, fill: '#241708', stroke: '#8f6a1f', 'stroke-width': 1.25 }),
      el('text', { x: px + w / 2, y: railY + 18, 'text-anchor': 'middle', 'font-size': 11, fill: '#d8c9a8', 'font-family': 'Georgia, serif', 'letter-spacing': 1.5 }, label),
      el('title', {}, mode === 4 ? 'Stop picker — key 4' : `Keyboard ${label} — key ${mode}`),
    );
    group.addEventListener('click', () => handlers.onMode(mode));
    plates.push(group);
    px += w + 10;
  }
  world.append(...plates);

  // Wind gauge on the right of the knee panel, applause button and tremulant lamp on the left.
  const gA = proj(32, -11, 12);
  const needle = el('line', { id: 'needle', x1: gA[0], y1: gA[1] + 5, x2: gA[0], y2: gA[1] - 17, stroke: '#e2ab2f', 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  needle.style.transformBox = 'view-box';
  needle.style.transformOrigin = `${gA[0]}px ${gA[1]}px`;
  const ticks: SVGElement[] = [];
  for (let k = 0; k <= 4; k += 1) {
    const a = ((-120 + k * 60) * Math.PI) / 180;
    ticks.push(el('line', {
      x1: gA[0] + Math.sin(a) * 16, y1: gA[1] - Math.cos(a) * 16,
      x2: gA[0] + Math.sin(a) * 20, y2: gA[1] - Math.cos(a) * 20,
      stroke: '#d8c9a8', 'stroke-width': 1.5,
    }));
  }
  const windText = el('text', { x: gA[0], y: gA[1] + 36, 'text-anchor': 'middle', 'font-size': 11, fill: '#e2ab2f', 'font-family': 'Georgia, serif' }, '50%');
  world.append(
    el('circle', { cx: gA[0], cy: gA[1], r: 24, fill: '#14100a', stroke: 'url(#brass)', 'stroke-width': 3 }),
    ...ticks,
    el('text', { x: gA[0], y: gA[1] + 14, 'text-anchor': 'middle', 'font-size': 6, fill: '#d8c9a8', 'font-family': 'Georgia, serif', 'letter-spacing': 1 }, 'WIND'),
    needle,
    el('circle', { cx: gA[0], cy: gA[1], r: 2.5, fill: '#e8bd5e' }),
    windText,
  );

  const cA = proj(-32, -11, 12);
  const applauseBtn = el('g', { class: 'applausebtn' },
    el('circle', { cx: cA[0], cy: cA[1], r: 17, fill: 'url(#brass)', stroke: '#6e4f14', 'stroke-width': 2 }),
    el('circle', { cx: cA[0], cy: cA[1], r: 12, fill: 'none', stroke: 'rgba(255,255,255,.25)' }),
    el('text', { x: cA[0], y: cA[1] + 2, 'text-anchor': 'middle', 'font-size': 5.6, fill: '#2a1c08', 'font-family': 'Georgia, serif', 'letter-spacing': 0.3 }, 'APPLAUSE'),
    el('title', {}, 'Applause — Space, or click'),
  );
  applauseBtn.addEventListener('click', () => handlers.onApplause());
  const tremLamp = el('circle', { id: 'tremLamp', cx: cA[0], cy: cA[1] - 26, r: 4, fill: '#3a2a12', stroke: '#6e4f14' });
  world.append(
    applauseBtn,
    el('text', { x: cA[0], y: cA[1] + 28, 'text-anchor': 'middle', 'font-size': 7, fill: '#c9b98f', 'font-family': 'Georgia, serif', 'letter-spacing': 1 }, 'SPACE'),
    tremLamp,
    el('text', { x: cA[0], y: cA[1] - 34, 'text-anchor': 'middle', 'font-size': 6, fill: '#c9b98f', 'font-family': 'Georgia, serif', 'letter-spacing': 1 }, 'TREM.'),
  );

  // The garland goes on last of the world's own parts, so its drapes hang in front of the
  // pipes and the case back, the way a garland slung over a console would.
  world.append(buildGarland());

  svg.addEventListener('contextmenu', (e) => e.preventDefault());

  // The console's own bounding box becomes the viewBox, and the svg fits it to whatever
  // window it is in: on a landscape page the jambs reach the left and right edges, on a
  // portrait page the whole console stays inside with room to breathe, and at any size
  // between the two nothing is out of reach. A lamp from above and a vignette at the
  // corners cover the console's box.
  const bb = world.getBBox();
  const m = 6;
  const fx = bb.x - m;
  const fy = bb.y - m;
  const fw = bb.width + 2 * m;
  const fh = bb.height + 2 * m;
  svg.setAttribute('viewBox', `${fx.toFixed(1)} ${fy.toFixed(1)} ${fw.toFixed(1)} ${fh.toFixed(1)}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  const lamp = el('radialGradient', { id: 'lamp', cx: 0.5, cy: 0.5, r: 0.5 });
  lamp.append(
    el('stop', { offset: '0%', 'stop-color': 'rgba(255,214,140,0.12)' }),
    el('stop', { offset: '100%', 'stop-color': 'rgba(255,214,140,0)' }),
  );
  const vig = el('radialGradient', { id: 'vignette', cx: 0.5, cy: 0.45, r: 0.75 });
  vig.append(
    el('stop', { offset: '55%', 'stop-color': 'rgba(0,0,0,0)' }),
    el('stop', { offset: '100%', 'stop-color': 'rgba(0,0,0,0.42)' }),
  );
  defs.append(lamp, vig);
  for (const fill of ['url(#lamp)', 'url(#vignette)']) {
    svg.append(el('rect', { x: fx.toFixed(1), y: fy.toFixed(1), width: fw.toFixed(1), height: fh.toFixed(1), fill, 'pointer-events': 'none' }));
  }

  const boardGroups: Record<string, SVGGElement> = {
    pedal: pedals.group,
    m1: boards.m1?.group as SVGGElement,
    m2: boards.m2?.group as SVGGElement,
    m3: boards.m3?.group as SVGGElement,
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
      left.group.classList.toggle('active', mode === 4);
      right.group.classList.toggle('active', mode === 4);
    },
    pressKey(board, midi, down): void {
      for (const e of geom.get(`${board}:${midi}`) ?? []) e.poly.setAttribute('points', down ? e.down : e.rest);
    },
    setStop(id, drawn): void {
      const peg = pegs.get(id);
      if (peg === undefined) return;
      const p = drawn ? peg.drawn : peg.pushed;
      peg.knob.setAttribute('cx', String(p[0]));
      peg.knob.setAttribute('cy', String(p[1]));
      peg.knob.setAttribute('fill', drawn ? '#efe6d0' : '#9d927c');
      peg.ring.setAttribute('opacity', drawn ? '1' : '0');
      peg.shadow.setAttribute('opacity', drawn ? '0.55' : '0');
      if (id === 'tremulant') tremLamp.classList.toggle('on', drawn);
    },
    setWind(w): void {
      needle.style.transform = `rotate(${-120 + w * 240}deg)`;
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
    pulseApplause(): void {
      applauseBtn.classList.remove('hit');
      // Force a reflow so the animation can play again on the next hit.
      void applauseBtn.getBoundingClientRect();
      applauseBtn.classList.add('hit');
      window.setTimeout(() => applauseBtn.classList.remove('hit'), 200);
    },
  };
}