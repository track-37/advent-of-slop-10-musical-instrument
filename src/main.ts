// The page starts here: the organ is built, the keyboard is wired to it, and the bellows
// never stops breathing. Controls — 0 pedals, 1–3 manuals, 4 stops; a–z play; Space is
// the applause; ↑/↓ move the blower. The mouse may play and pull stops anywhere.

import { OrganEngine } from './audio';
import { buildOrgan } from './ui';
import type { Board } from './ui';
import { STOPS } from './stops';
import { buildSheetCard } from './sheet';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const WIND_STEP = 0.05;

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

const engine = new OrganEngine();

let mode = 1;
let wind = 0.75;
// How many hands hold each note, keyboard and mouse together: a note sounds once and
// falls only when the last hand leaves it.
const held = new Map<string, number>();
// Keyboard holds remember which board they came from, so changing mode mid-press cannot
// strand a note.
const kbHeld = new Map<string, { board: Board; midi: number }>();

const ui = buildOrgan(app, {
  onNoteDown: (board, midi) => play(board, midi),
  onNoteUp: (board, midi) => stopNote(board, midi),
  onStopToggle: (id) => toggleStop(id),
  onMode: (m) => setMode(m),
  onApplause: () => hitApplause(),
  onWindStep: (dir) => {
    wake();
    setWind(wind + dir * WIND_STEP);
  },
});

  // The instructions pop up at startup with a Play! button; pressing it (or playing
  // anywhere outside the panel) shrinks them to a small "?" at the top left, which brings
  // them back at any time. Nothing of the console is covered for long, and never the pedals.
  const intro = document.createElement('div');
  intro.className = 'intro';
  intro.setAttribute('role', 'dialog');
  intro.setAttribute('aria-label', 'How to play');
  const introText = document.createElement('div');
  introText.innerHTML =
    '<ul>' +
    '<li>Press <kbd>0</kbd> for the pedal board</li>' +
    '<li>Press <kbd>1</kbd>, <kbd>2</kbd> or <kbd>3</kbd> for manuals I–III</li>' +
    '<li>Press <kbd>4</kbd> for the stop picker</li>' +
    '<li>Then <kbd>A</kbd>–<kbd>Z</kbd> play the selected keyboard</li>' +
    '<li><kbd>Space</kbd> makes the audience applaud</li>' +
    '<li><kbd>↑</kbd> <kbd>↓</kbd> or the treadles move the blower</li>' +
    '</ul>' +
    '<p class="note">Mouse and touch play anywhere — press any key, pull any stop.</p>';
  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'playbtn';
  playBtn.textContent = 'Play!';
  intro.append(introText, playBtn);
  app.append(intro);

  const helpBtn = document.createElement('button');
  helpBtn.type = 'button';
  helpBtn.className = 'helpbtn';
  helpBtn.textContent = '?';
  helpBtn.setAttribute('aria-label', 'How to play');
  helpBtn.hidden = true;
  app.append(helpBtn);

  // The sheet of music is permanent: a paper placard pinned at the top of the page.
  app.append(buildSheetCard());

  const showIntro = (): void => {
    intro.hidden = false;
    helpBtn.hidden = true;
  };
  const hideIntro = (): void => {
    intro.hidden = true;
    helpBtn.hidden = false;
  };
  showIntro();
  playBtn.addEventListener('click', () => {
    wake();
    hideIntro();
  });
  helpBtn.addEventListener('click', showIntro);
  document.addEventListener('pointerdown', (e) => {
    if (!intro.hidden && !intro.contains(e.target as Node)) hideIntro();
  });

function wake(): void {
  engine.ensure();
}

function setMode(m: number): void {
  mode = m;
  ui.setMode(m);
}

function setWind(w: number): void {
  wind = Math.min(1, Math.max(0, w));
  engine.setWind(wind);
  ui.setWind(wind);
}

function play(board: Board, midi: number): void {
  wake();
  const k = `${board}:${midi}`;
  const n = (held.get(k) ?? 0) + 1;
  held.set(k, n);
  if (n === 1) {
    engine.noteOn(board, midi);
    ui.pressKey(board, midi, true);
    updatePcs();
  }
}

function stopNote(board: Board, midi: number): void {
  const k = `${board}:${midi}`;
  const n = held.get(k);
  if (n === undefined) return;
  if (n > 1) {
    held.set(k, n - 1);
    return;
  }
  held.delete(k);
  engine.noteOff(board, midi);
  ui.pressKey(board, midi, false);
  updatePcs();
}

// The pipes of a sounding pitch class shimmer while any note of that class is held.
function updatePcs(): void {
  const pcs = new Set<number>();
  for (const k of held.keys()) pcs.add(Number(k.split(':')[1]) % 12);
  ui.setSoundingPcs(pcs);
}

function toggleStop(id: string): void {
  wake();
  ui.setStop(id, engine.toggleStop(id));
}

function hitApplause(): void {
  wake();
  engine.applause();
  ui.pulseApplause();
}

function boardForMode(m: number): Board {
  return m === 0 ? 'pedal' : m === 1 ? 'm1' : m === 2 ? 'm2' : 'm3';
}

window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (!intro.hidden) hideIntro();
  wake();
  if (e.key >= '0' && e.key <= '4') {
    setMode(Number(e.key));
    return;
  }
  if (e.key === ' ') {
    e.preventDefault();
    if (!e.repeat) hitApplause();
    return;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    setWind(wind + WIND_STEP);
    return;
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    setWind(wind - WIND_STEP);
    return;
  }
  const i = LETTERS.indexOf(e.key.toLowerCase());
  if (i < 0) return;
  if (mode === 4) {
    if (e.repeat) return;
    const stop = STOPS[i];
    if (stop !== undefined) toggleStop(stop.id);
    return;
  }
  if (e.repeat) return;
  const board = boardForMode(mode);
  const midi = (mode === 0 ? 36 : 60) + i;
  kbHeld.set(e.key.toLowerCase(), { board, midi });
  play(board, midi);
});

window.addEventListener('keyup', (e: KeyboardEvent) => {
  const hold = kbHeld.get(e.key.toLowerCase());
  if (hold === undefined) return;
  kbHeld.delete(e.key.toLowerCase());
  stopNote(hold.board, hold.midi);
});

window.addEventListener('blur', () => {
  for (const hold of kbHeld.values()) stopNote(hold.board, hold.midi);
  kbHeld.clear();
});

// Arrive with the chorus registration drawn and the blower at half.
setMode(1);
setWind(0.5);
for (const stop of STOPS) ui.setStop(stop.id, engine.isDrawn(stop.id));