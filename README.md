# Musical instrument — Advent of AI Slop, day 10

A playable Baroque pipe organ, drawn from the bench: three terraced manuals, the pedal
board under them, and a jamb of drawknobs on each side angled towards the player, all in
procedural oak with the grain generated on the fly. Every voice is synthesised live with
the Web Audio API — no samples, no server, no dependencies.

Play it: <https://track-37.github.io/advent-of-slop-10-musical-instrument/>

## Playing

- `0` pedal board, `1`–`3` manuals I–III, `4` stop picker.
- `A`–`Z` play the selected keyboard chromatically from C — C4 on the manuals, C2 on the
  pedals; a key sounds while it is held, like a real pipe.
- In mode `4`, `A`–`Z` draw and push the twenty-six stop knobs, left jamb first; drawn
  knobs stand off the jamb with a ring of light, pushed ones sit flush.
- Each manual commands its own division: I the Great, II the Swell, III the Choir, and the
  pedals the Pedal — a key sounds only the stops drawn in that division, as on a real
  console, so the same key on two manuals is two different rooms.
- `Space` is the audience's applause — a synthesized crowd that builds, holds and falls
  away, whoop included; the brass APPLAUSE button on the knee panel joins in. `↑` / `↓`
  move the blower — wind sets the volume (four times as loud at full wind as at half),
  the brightness, and below a whisper of wind the organ cannot speak at all. The organ
  opens at half wind. The applause ignores the blower; the audience did not bring it.
- On touch and mouse, the pair of blower treadles lying in front of the pedal board, the
  way the old pump organs set theirs, does the blower's work: the left one lets the wind
  out, the right one feeds it in. They rock under the press like a real treadle; a tap
  steps a notch, holding keeps it stepping.
- A music desk stands above the top manual: a little shelf with the chorus of Jingle
  Bells lying on it — white paper, black notes, a repeat and two endings, the keyboard
  letter under every notehead — and a brass lamp at the shelf's end leaning over the
  page, as if the organist were reading it. Static: paper, ink and no motion.
- The mouse and touch play anywhere: press any key, click any knob, plate or the APPLAUSE
  button, whatever mode is showing.
- Any window works: the console's bounding box is the viewBox, so on a landscape page the
  jambs reach the page edges, on a portrait phone the whole console fits inside, and at
  every size in between nothing is out of reach.
- For Advent, an evergreen garland with warm incandescent lights — the amber-white of a
  real Christmas mini-light — is swagged across the top of the case, and nothing else.

## Stops

Twenty-six of them, a letter each, across the two jambs: Bourdon 16′, Principal 8′,
Gedackt 8′, Salicional 8′, Rohrflöte 8′, Octave 4′, Spitzflöte 4′, Quinte 5⅓′, Nazard 2⅔′,
Super Octave 2′, Cornet V, Tierce 1⅗′, Larigot 1⅓′, Sifflöte 1′, Mixtur IV, Scharff IV,
Trumpet 8′, Clarion 4′, Posaune 16′, Vox Humana 8′, Vox Celeste 8′, Unda Maris 8′,
Tremulant, Campane, Subprincipal 16′ and Zimbel III — plus Principal 8′ and Octave 4′ in
the Pedal column, the ranks that make the pedals audible; mode 4's letters cover the
original twenty-six, so those two answer to the mouse. Beside each knob a little tin
nameband carries its name cut into it and lit on one edge so it reads as engraved — long
names condensed to the band — and each drawknob stands in a dark holder let into the panel:
pushed, the face sits flush and dark; drawn, it stands off on a stem, catches the light on
top and casts a soft shadow on the panel. The reeds are cut in red, as builders colour them.
The columns are grouped by division — Great and
Swell on the left jamb, Choir and Pedal on the right — and the Tremulant stands outside
the divisions, pulsing the whole wind. The organ arrives with Principal and Octave drawn in
the Great, Gedackt and Vox Celeste in the Swell, Spitzflöte and Vox Humana in the Choir,
and Bourdon, Principal and Octave in the Pedal.

## How the sound is made

Additive synthesis, the way organ pipes actually work: each stop's colour is a set of
relative harmonic amplitudes (Principals near 1/n, flutes much faster, reeds bright with a
bump on the seventh), folded by the browser into one `PeriodicWave` per rank, so a whole
rank costs a single oscillator. Pipes speak in 5–50 ms with no decay while held and fall
away in a tenth of a second; flue pipes begin with a short heterochromatic chiff of filtered
noise, reeds with a half-step pip and a tanh saturation whose lowpass follows the wind. The
celeste is two ranks a few cents apart and the cornet five ranks under one key; the bells
are inharmonic partials as separate sines with their own decays; the applause is an
ensemble, after Lee & Reiss (*Real-Time Sound Synthesis of Audience Applause*, AES 2020):
clappers in rows for distance and columns for stereo, each quasi-periodic at a general
rate with its own variance, every clap a stack of micro-bursts through a filter bank shaped
by the measured clap spectrum — plus the occasional whoop. Everything sits in a generated
stone-room convolution reverb, behind a wind valve and a safety limiter.

## Sources

Nothing external. Every sound is computed in the browser at runtime; the page loads no
external data, pictures or audio. `public/preview.png` is a screenshot of the page itself,
and `public/sheet.png` — the chorus sheet on the music desk — is drawn by
`tools/make-sheet.py` (Pillow) from the note tables in its own header, with its treble
clef taken from the Noto Music font installed on the machine that generates it; regenerate
it with `python3 tools/make-sheet.py`.

## How it was made

- Agent: [OpenCode](https://opencode.ai), in one session.
- Model: Qwen 4 (`qwen4-35b`), provider `strata`.
- Tokens, as of the final push of this entry: 433,509 in, 87,620 out, 156,955 reasoning,
  23,852,413 read from cache. (Counted from the session log; the numbers kept moving while
  this page was being rewritten.)
- Research first: Pykett's trendline analysis of pipe spectra and Stratman's *Synthesizing
  Organ Sounds* for the stop profiles, chiff and reed attack; noise-through-formant
  recipes for the applause.

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```