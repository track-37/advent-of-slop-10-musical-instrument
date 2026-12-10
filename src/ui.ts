// The organ console, seen from the bench: three terraced manuals, the pedal board below,
// and a stop jamb of drawknobs on each side, angled towards the player the way real
// consoles terrace them. There is no camera here — the scene is defined in centimetres and
// projected through a pinhole (`proj`), so the manuals converge the way they do in a
// photograph, the black keys stand up off the whites, and a drawn knob stands off its
// jamb on a stem. The wood is procedural: feTurbulence stretched along the grain, desaturated
// and multiplied into the oak. Each stop carries a little tin nameband beside its knob, the
// name cut into it and lit on one edge so the letters read as engraved rather than printed,
// condensed to the band when it is too long.
//
// The console's bounding box becomes the viewBox at runtime, and the svg fits that box to the
// window: the whole console stays inside whatever size it is shown at.

import { DIV_NAMES, STOPS } from './stops';
import type { Division, Stop } from './stops';

export type Board = 'pedal' | 'm1' | 'm2' | 'm3';

export interface OrganHandlers {
  onNoteDown(board: Board, midi: number): void;
  onNoteUp(board: Board, midi: number): void;
  onStopToggle(id: string): void;
  onMode(mode: number): void;
  onApplause(): void;
  onWindStep(dir: -1 | 1): void;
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
  .peg .stem, .peg .ring, .peg .shadow { transition: opacity .15s; }
  .plate { cursor: pointer; }
  .plate rect, .plate text { transition: fill .15s; }
  .plate.active { filter: drop-shadow(0 0 5px rgba(226, 171, 47, .45)); }
  .plate.active rect { fill: url(#brass); }
  .plate.active text { fill: #241708; }
  .applausebtn { cursor: pointer; }
  .applausebtn.hit { animation: cympulse .18s ease-out; transform-box: fill-box; transform-origin: center; }
  @keyframes cympulse { 0% { transform: scale(.9); } 100% { transform: scale(1); } }
  .treadle { cursor: pointer; }
  .pipe { transition: filter .09s; }
  .pipe.sounding { filter: brightness(1.6) drop-shadow(0 0 6px rgba(226, 171, 47, .8)); }
  #tremLamp { transition: fill .15s; }
  #tremLamp.on { fill: #e2ab2f; filter: drop-shadow(0 0 4px rgba(226, 171, 47, .9)); }
  .bulbglow { animation: twinkle 2.8s ease-in-out infinite; }
  @keyframes twinkle { 0%, 100% { opacity: .7; } 50% { opacity: 1; } }
  #needle { transition: transform .12s; }
  .intro { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 5;
    max-width: min(620px, 94vw); padding: 16px 20px 14px; text-align: center;
    font: 400 13px/1.7 system-ui, sans-serif; color: #a89878;
    background: rgba(11, 9, 6, .93); border: 1px solid #8f6a1f; border-radius: 12px;
    box-shadow: 0 10px 40px rgba(0, 0, 0, .6); }
  .intro ul { margin: 10px 0 0; padding: 0; list-style: none; text-align: left; }
  .intro li { margin: 4px 0; }
  .intro kbd { display: inline-block; min-width: 1.5em; padding: 1px 5px; text-align: center;
    font: 600 11px/1.4 system-ui, sans-serif; color: #e2ab2f; background: #241708;
    border: 1px solid #8f6a1f; border-radius: 4px; }
  .intro .note { margin: 10px 0 0; font-size: 12px; color: #8f7f60; }
  .intro .playbtn { display: block; margin: 12px auto 0; padding: 7px 30px; cursor: pointer;
    font: 700 15px Georgia, serif; letter-spacing: .5px; color: #241708;
    background: linear-gradient(#e8bd5e, #c1913a 55%, #8f6a1f); border: 1px solid #6e4f14; border-radius: 8px; }
  .intro .playbtn:hover { filter: brightness(1.08); }
  .intro[hidden], .helpbtn[hidden] { display: none; }
  .helpbtn { position: fixed; top: 10px; left: 10px; z-index: 5; width: 34px; height: 34px; cursor: pointer;
    font: 700 16px Georgia, serif; color: #e2ab2f; background: rgba(11, 9, 6, .85);
    border: 1.5px solid #8f6a1f; border-radius: 50%; }
  .helpbtn:hover { filter: brightness(1.2); }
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
  face: SVGEllipseElement;
  glint: SVGEllipseElement;
  stem: SVGPolygonElement;
  shadow: SVGEllipseElement;
  ring: SVGEllipseElement;
  drawn: { c: Pt; rx: number; ry: number };
  pushed: { c: Pt; rx: number; ry: number };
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
// per division it serves, with the division's name engraved above them. Beside each knob a
// little tin band carries its name, cut in and lit on one edge so it reads as engraved;
// the reeds' names are cut in red, as builders colour them. Each knob stands in a dark
// holder let into the panel: pushed, the face sits flush and dark; drawn, it stands off on
// a stem, catches the light on top and casts a soft shadow on the panel below.
function buildJamb(
  side: -1 | 1,
  groups: JambGroup[],
  handlers: OrganHandlers,
): { group: SVGGElement; pegs: Map<string, PegRefs>; fit: Array<{ el: SVGTextElement; max: number }> } {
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
  group.append(
    quad(at(0, 0), at(34, 0), at(34, 26), at(0, 26), '#57381a'),
    quad(at(1.5, 1.5), at(32.5, 1.5), at(32.5, 24.5), at(1.5, 24.5), '#00000000'),
  );
  const pegs = new Map<string, PegRefs>();
  const fit: Array<{ el: SVGTextElement; max: number }> = [];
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
      const reed = stop.kind === 'reed';
      // The name band and the knob holder sit side by side on the panel: the band carries the
      // engraved name, the holder carries the drawknob, and at any row pitch neither overlaps
      // the other — stacked the old way, the knob of the row below sat on the name.
      const band = el('polygon', {
        points: pts(
          proj(...at(a - 5.6, up + 0.9, 0.12)), proj(...at(a + 1.6, up + 0.9, 0.12)),
          proj(...at(a + 1.6, up - 0.9, 0.12)), proj(...at(a - 5.6, up - 0.9, 0.12)),
        ),
        fill: 'url(#tin)', stroke: '#4c4a42', 'stroke-width': 0.25,
      });
      // The name twice — a dark cut and a light edge a hair above it, which is how engraving
      // catches the light. Names wider than the band are condensed to it once the page can
      // measure them (buildOrgan, after the jamb is in the document).
      const shine = el('text', {
        transform: panelMatrix(at(a - 2.0, up - 0.22, 0.16), ex, [0, -1, 0]),
        'text-anchor': 'middle', 'font-size': 1.2, fill: 'rgba(255,255,255,.4)', 'font-family': 'Georgia, serif',
      }, stop.short);
      const engrave = el('text', {
        transform: panelMatrix(at(a - 2.0, up - 0.3, 0.16), ex, [0, -1, 0]),
        'text-anchor': 'middle', 'font-size': 1.2, fill: reed ? '#7a1408' : '#241708', 'font-family': 'Georgia, serif',
      }, stop.short);
      fit.push({ el: shine, max: 6.4 }, { el: engrave, max: 6.4 });
      // The holder: a dark rose let into the panel, with the knob standing out of it along the
      // panel's normal. Radii are measured at each knob's own distance, so the perspective
      // grows the face as it comes towards the player.
      const knobX = a + 3.4;
      const sp = proj(...at(knobX, up, 0));
      const rxU = Math.hypot(proj(...at(knobX + 1, up))[0] - sp[0], proj(...at(knobX + 1, up))[1] - sp[1]);
      const ryU = Math.hypot(proj(...at(knobX, up + 1))[0] - sp[0], proj(...at(knobX, up + 1))[1] - sp[1]);
      const rose = el('ellipse', { cx: sp[0], cy: sp[1], rx: rxU * 1.3, ry: ryU * 1.3, fill: '#2a1a0c', stroke: 'rgba(0,0,0,.55)', 'stroke-width': 0.3 });
      const fd = proj(...at(knobX, up, 1.15));
      const rxD = Math.hypot(proj(...at(knobX + 1, up, 1.15))[0] - fd[0], proj(...at(knobX + 1, up, 1.15))[1] - fd[1]);
      const ryD = Math.hypot(proj(...at(knobX, up + 1, 1.15))[0] - fd[0], proj(...at(knobX, up + 1, 1.15))[1] - fd[1]);
      const fp = proj(...at(knobX, up, -0.15));
      const rxP = Math.hypot(proj(...at(knobX + 1, up, -0.15))[0] - fp[0], proj(...at(knobX + 1, up, -0.15))[1] - fp[1]);
      const ryP = Math.hypot(proj(...at(knobX, up + 1, -0.15))[0] - fp[0], proj(...at(knobX, up + 1, -0.15))[1] - fp[1]);
      // The stem: a little neck of wood between the rose and the drawn face, seen from the
      // side the knob stands out.
      const dx = fd[0] - sp[0];
      const dy = fd[1] - sp[1];
      const dl = Math.hypot(dx, dy) || 1;
      const px = -dy / dl;
      const py = dx / dl;
      const w0 = rxU * 0.5;
      const w1 = rxU * 0.4;
      const stem = el('polygon', {
        points: pts(
          [sp[0] + px * w0, sp[1] + py * w0], [fd[0] + px * w1, fd[1] + py * w1],
          [fd[0] - px * w1, fd[1] - py * w1], [sp[0] - px * w0, sp[1] - py * w0],
        ),
        fill: '#3a2c18', opacity: 0,
      });
      // The shadow the standing knob casts on the panel below it, soft-edged.
      const sc = proj(...at(knobX, up - 1.15, 0.02));
      const shadow = el('ellipse', { cx: sc[0], cy: sc[1], rx: rxU * 1.15, ry: ryU * 0.5, fill: 'rgba(0,0,0,.45)', filter: 'url(#knobSoft)', opacity: 0 });
      const face = el('ellipse', { cx: fp[0], cy: fp[1], rx: rxP, ry: ryP, fill: 'url(#knobPushed)', stroke: '#3a2c18', 'stroke-width': 0.4 });
      const glint = el('ellipse', { cx: fp[0] - rxP * 0.32, cy: fp[1] - ryP * 0.38, rx: rxP * 0.42, ry: ryP * 0.26, fill: 'rgba(255,255,255,.35)' });
      const ring = el('ellipse', { cx: fd[0], cy: fd[1], rx: rxD * 1.3, ry: ryD * 1.3, fill: 'none', stroke: '#e2ab2f', 'stroke-width': 0.8, opacity: 0 });
      const peg = el('g', { class: 'peg' }, band, shine, engrave, shadow, rose, stem, face, glint, ring,
        el('title', {}, `${DIV_NAMES[g.division]} — ${stop.name} — click, or key ${letter} in mode 4`));
      peg.addEventListener('click', () => handlers.onStopToggle(stop.id));
      pegs.set(stop.id, {
        face, glint, stem, shadow, ring,
        drawn: { c: fd, rx: rxD, ry: ryD },
        pushed: { c: fp, rx: rxP, ry: ryP },
      });
      group.append(peg);
    });
  }
  return { group, pegs, fit };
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
    // Drawknob faces: light from above, so a drawn face is lit ivory fading down and a pushed
    // one is the same shape in shadow.
    grad('knobDrawn', [[0, '#f7efdb'], [0.55, '#d9cdb2'], [1, '#94896f']]),
    grad('knobPushed', [[0, '#a99c86'], [0.55, '#847965'], [1, '#554e3e']]),
    woodFilter('woodOak', '0.005 0.09', 7),
    woodFilter('woodDark', '0.008 0.13', 23),
  );
  const soft = el('filter', { id: 'knobSoft', x: '-80%', y: '-80%', width: '260%', height: '260%' });
  soft.append(el('feGaussianBlur', { stdDeviation: 0.9 }));
  defs.append(soft);
  const bulbGlow = el('radialGradient', { id: 'bulbGlow', cx: 0.5, cy: 0.5, r: 0.5 });
  bulbGlow.append(
    el('stop', { offset: '0%', 'stop-color': 'rgba(255,190,110,0.55)' }),
    el('stop', { offset: '40%', 'stop-color': 'rgba(255,160,70,0.28)' }),
    el('stop', { offset: '100%', 'stop-color': 'rgba(255,140,50,0)' }),
  );
  defs.append(bulbGlow);
  const lampGlow = el('radialGradient', { id: 'lampGlow', cx: 0.5, cy: 0.5, r: 0.5 });
  lampGlow.append(
    el('stop', { offset: '0%', 'stop-color': 'rgba(255,196,120,0.55)' }),
    el('stop', { offset: '55%', 'stop-color': 'rgba(255,176,90,0.22)' }),
    el('stop', { offset: '100%', 'stop-color': 'rgba(255,160,70,0)' }),
  );
  defs.append(lampGlow);
  svg.append(defs);

  // Everything the player sees lives in `world`; its bounding box becomes the viewBox, so the
  // whole console stays inside whatever window it is shown at.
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
  // Condense any engraving wider than its band so every name fits inside its plate. The text
  // can only be measured now that the jambs are in the document.
  for (const t of [...left.fit, ...right.fit]) {
    const len = t.el.getComputedTextLength();
    if (Number.isFinite(len) && len > t.max) {
      t.el.setAttribute('textLength', String(t.max));
      t.el.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
  }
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

  // The blower treadles: a pair of broad oak boards lying in front of the pedal board, the
  // way the old pump organs set theirs — the left one lets the wind out, the right one feeds
  // it in. They rock under the thumb like a real treadle: the near half dips and the far
  // half kicks up and back. A tap steps the blower one notch; holding keeps it stepping.
  const TH = 0.26; // radians of rock under a press
  const TC = Math.cos(TH);
  const TS = Math.sin(TH);
  const treadle = (x0: number, x1: number, dir: -1 | 1, label: string): void => {
    const y = -16;
    const z0 = 28.5;
    const z1 = 35;
    const zm = (z0 + z1) / 2;
    const xm = (x0 + x1) / 2;
    // Rock about the lateral axis through the middle of the board: a point (dy, dz) away
    // from it moves to (dy·cos − dz·sin, dy·sin + dz·cos), so the near half dips and the far
    // half rises and bends back.
    const rock = (x: number, dy: number, dz: number): Pt3 => [x, y + dy * TC - dz * TS, zm + dy * TS + dz * TC];
    const topRest = pts(proj(x0, y, z0), proj(x1, y, z0), proj(x1, y, z1), proj(x0, y, z1));
    const topRocked = pts(
      proj(...rock(x0, 0, z0 - zm)), proj(...rock(x1, 0, z0 - zm)),
      proj(...rock(x1, 0, z1 - zm)), proj(...rock(x0, 0, z1 - zm)),
    );
    const frontRest = pts(proj(x0, y, z1), proj(x1, y, z1), proj(x1, y - 2.2, z1), proj(x0, y - 2.2, z1));
    const frontRocked = pts(
      proj(...rock(x0, 0, z1 - zm)), proj(...rock(x1, 0, z1 - zm)),
      proj(...rock(x1, -2.2, z1 - zm)), proj(...rock(x0, -2.2, z1 - zm)),
    );
    const capT = (o: Pt3, ey: Pt3): string => panelMatrix(o, [1, 0, 0], ey);
    const shineT = capT([xm, y, zm + 0.42], [0, 0, 1]);
    const engrT = capT([xm, y, zm + 0.5], [0, 0, 1]);
    const shineR = capT(rock(xm, 0, 0.42), [0, -TS, TC]);
    const engrR = capT(rock(xm, 0, 0.5), [0, -TS, TC]);
    const g = el('g', { class: 'treadle' });
    const top = el('polygon', { points: topRest, fill: 'url(#pedalTop)', filter: 'url(#woodOak)', stroke: '#241708', 'stroke-width': 0.3 });
    const front = el('polygon', { points: frontRest, fill: 'url(#pedalFront)', filter: 'url(#woodOak)', stroke: '#241708', 'stroke-width': 0.3 });
    const shine = el('text', {
      transform: shineT, 'text-anchor': 'middle', 'font-size': 1.15, fill: 'rgba(255,255,255,.25)', 'font-family': 'Georgia, serif', 'letter-spacing': 0.2,
    }, label);
    const engrave = el('text', {
      transform: engrT, 'text-anchor': 'middle', 'font-size': 1.15, fill: '#241708', 'font-family': 'Georgia, serif', 'letter-spacing': 0.2,
    }, label);
    const press = (on: boolean): void => {
      top.setAttribute('points', on ? topRocked : topRest);
      front.setAttribute('points', on ? frontRocked : frontRest);
      shine.setAttribute('transform', on ? shineR : shineT);
      engrave.setAttribute('transform', on ? engrR : engrT);
    };
    g.append(top, front, shine, engrave,
      el('title', {}, dir < 0 ? 'Wind down — tap, or hold to keep stepping' : 'Wind up — tap, or hold to keep stepping'));
    let holdTimer = 0;
    let holdInterval = 0;
    const release = (): void => {
      press(false);
      window.clearTimeout(holdTimer);
      window.clearInterval(holdInterval);
    };
    g.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      press(true);
      handlers.onWindStep(dir);
      // A tap is one notch; held, the blower keeps walking.
      holdTimer = window.setTimeout(() => {
        holdInterval = window.setInterval(() => handlers.onWindStep(dir), 120);
      }, 380);
      const up = (ev: PointerEvent): void => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        release();
      };
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    window.addEventListener('blur', release);
    world.append(g);
  };
  treadle(-18, -2.5, -1, 'WIND −');
  treadle(2.5, 18, 1, 'WIND +');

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

  // The music desk: a little shelf above the top manual, the chorus sheet lying on it the
  // way an organist's music lies — white paper, black notes, tilted back to read — with a
  // brass lamp at the end of the shelf leaning over to light the page.
  const desk = el('g', {});
  for (const px of [-13, 13]) {
    desk.append(el('polygon', {
      points: pts(proj(px - 0.7, 10.5, -9), proj(px + 0.7, 10.5, -9), proj(px + 0.7, 17.6, -9), proj(px - 0.7, 17.6, -9)),
      fill: '#4a2f14', filter: 'url(#woodDark)', stroke: '#241708', 'stroke-width': 0.3,
    }));
  }
  desk.append(
    el('polygon', {
      points: pts(proj(-15, 17.6, -8.4), proj(15, 17.6, -8.4), proj(15, 17.6, -10.4), proj(-15, 17.6, -10.4)),
      fill: '#5a3a18', filter: 'url(#woodOak)', stroke: '#241708', 'stroke-width': 0.3,
    }),
    el('polygon', {
      points: pts(proj(-15, 17.6, -8.4), proj(15, 17.6, -8.4), proj(15, 16.9, -8.4), proj(-15, 16.9, -8.4)),
      fill: '#4a2f14', filter: 'url(#woodOak)', stroke: '#241708', 'stroke-width': 0.3,
    }),
    el('title', {}, 'The music desk — Jingle Bells, chorus, with the letter under each note'),
  );
  // The paper, tilted back on the shelf as a music desk tilts. The sheet is a flat image
  // lying on the page, 29.9 cm across and as long as the paper slants — a fifth bigger
  // than the shelf's own spare width, so it reads from across the room — placed on its
  // plane by one affine matrix: a leaf element with one bbox, nothing to explode.
  desk.append(el('image', {
    href: 'sheet.png', width: 26 * 1.15, height: Math.hypot((22.0 - 17.7) * 1.15, (10.1 - 8.5) * 1.15),
    preserveAspectRatio: 'none',
    transform: panelMatrix(
      [-13 * 1.15, 17.7 + (22.0 - 17.7) * 1.15, -8.5 - (10.1 - 8.5) * 1.15],
      [1, 0, 0],
      [0, (17.7 - 22.0) * 1.15, (-8.5 + 10.1) * 1.15],
    ),
  }));
  // The lamp: a brass post and arm at the shelf's right end, a shade leaning over the
  // page, and a warm glow lying on the paper.
  const lampX = 17.5;
  const lb = proj(lampX, 17.7, -9.2);
  const lt = proj(lampX, 21.6, -9.4);
  const la = proj(lampX - 3.2, 21.9, -9.5);
  desk.append(
    el('ellipse', { cx: lb[0], cy: lb[1], rx: 2.4, ry: 1.0, fill: '#6e4f14', stroke: '#241708', 'stroke-width': 0.2 }),
    el('line', { x1: lb[0], y1: lb[1], x2: lt[0], y2: lt[1], stroke: '#8f6a1f', 'stroke-width': 1.2, 'stroke-linecap': 'round' }),
    el('line', { x1: lt[0], y1: lt[1], x2: la[0], y2: la[1], stroke: '#8f6a1f', 'stroke-width': 1.2, 'stroke-linecap': 'round' }),
    el('polygon', {
      points: pts(la, proj(lampX - 5.0, 20.7, -9.4), proj(lampX - 2.2, 20.3, -9.6)),
      fill: 'url(#brass)', stroke: '#6e4f14', 'stroke-width': 0.2,
    }),
  );
  const gc = proj(0, 19.8, -9.3);
  desk.append(el('ellipse', { cx: gc[0], cy: gc[1], rx: 95, ry: 42, fill: 'url(#lampGlow)', opacity: 0.5, 'pointer-events': 'none' }));
  world.append(desk);

  // The garland goes on last of the world's own parts, so its drapes hang in front of the
  // pipes, the case back and the music desk, the way a garland slung over a console would.
  world.append(buildGarland());

  svg.addEventListener('contextmenu', (e) => e.preventDefault());

  // The console's own bounding box becomes the viewBox, and the svg fits it to whatever
  // window it is in: on a landscape page the jambs reach the left and right edges, on a
  // portrait page the whole console stays inside with room to breathe, and at any size
  // between the two nothing is out of reach. A lamp from above and a vignette at the
  // corners cover the console's box.
  const bb = world.getBBox();
  const m = 6;
  let fx = bb.x - m;
  let fy = bb.y - m;
  let fw = bb.width + 2 * m;
  let fh = bb.height + 2 * m;
  // One stray element should never be able to shrink the console: if the box comes back
  // unusable — non-finite or absurdly large — fall back to the console's own extent.
  if (!Number.isFinite(fx) || !Number.isFinite(fy) || !Number.isFinite(fw) || !Number.isFinite(fh) || fw > 2000 || fh > 2000) {
    fx = 200;
    fy = 60;
    fw = 800;
    fh = 440;
  }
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
      const s = drawn ? peg.drawn : peg.pushed;
      peg.face.setAttribute('cx', String(s.c[0]));
      peg.face.setAttribute('cy', String(s.c[1]));
      peg.face.setAttribute('rx', String(s.rx));
      peg.face.setAttribute('ry', String(s.ry));
      peg.face.setAttribute('fill', drawn ? 'url(#knobDrawn)' : 'url(#knobPushed)');
      peg.glint.setAttribute('cx', String(s.c[0] - s.rx * 0.32));
      peg.glint.setAttribute('cy', String(s.c[1] - s.ry * 0.38));
      peg.glint.setAttribute('rx', String(s.rx * 0.42));
      peg.glint.setAttribute('ry', String(s.ry * 0.26));
      peg.stem.setAttribute('opacity', drawn ? '1' : '0');
      peg.shadow.setAttribute('opacity', drawn ? '0.75' : '0');
      peg.ring.setAttribute('opacity', drawn ? '1' : '0');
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