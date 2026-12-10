# Musical instrument — Advent of AI Slop, day 10

A playable Baroque pipe organ in the browser: three manuals, a 26-key pedal board, a side
board of stop pegs, a brass wind gauge, a shoe bellows that pumps on its own, and a cymbal
just for fun. Every voice is synthesised live with the Web Audio API — no samples, no
server, no dependencies.

Play it: <https://track-37.github.io/advent-of-slop-10-musical-instrument/>

## Playing

- `0` pedal board, `1`–`3` manuals I–III, `4` stop picker.
- `A`–`Z` play the selected keyboard chromatically from C — C4 on the manuals, C2 on the
  pedals; a key sounds while it is held, like a real pipe.
- In mode `4`, `A`–`K` draw and push the stop pegs.
- `Space` is the cymbal; `↑` / `↓` move the blower — wind sets the volume, the brightness
  and how hard the bellows work, and below a whisper of wind the organ cannot speak at all.
- The mouse and touch play anywhere: press any key, click any peg, plate or the CYMBEL
  button, whatever mode is showing.

## Stops

Bourdon 16′, Principal 8′, Gedackt 8′, Octave 4′, Quinte 2⅔′, Super Octave 2′, Mixtur IV
and Trumpet 8′ — the usual ranks — plus Celeste II′, a Tremulant and Campane (bells).
Principal, Gedackt and Octave are drawn when the page arrives.

## How the sound is made

Additive synthesis, the way organ pipes actually work: each stop's colour is a set of
relative harmonic amplitudes (Principals near 1/n, flutes much faster, reeds bright with a
bump on the seventh), folded by the browser into one `PeriodicWave` per rank, so a whole
rank costs a single oscillator. Pipes speak in 5–50 ms with no decay while held and fall
away in a tenth of a second; flue pipes begin with a short heterochromatic chiff of filtered
noise, reeds with a half-step pip and a tanh saturation whose lowpass follows the wind. The
celeste is two ranks a few cents apart; the bells are inharmonic partials as separate
sines with their own decays; the cymbal is noise through a filter sweep. Everything sits in
a generated stone-room convolution reverb, behind a wind valve and a safety limiter.

## Sources

None. Every sound is computed in the browser at runtime; the page loads no external data,
pictures or audio, and `public/preview.png` is a screenshot of the page itself.

## How it was made

- Agent: [OpenCode](https://opencode.ai), in one session.
- Model: Qwen 4 (`qwen4-35b`), provider `strata`.
- Tokens, as of the final push of this entry: 68,386 in, 33,456 out, 69,562 reasoning,
  4,022,782 read from cache. (Counted from the session log; the numbers kept moving while
  this page was being written.)
- Research first: Pykett's trendline analysis of pipe spectra and Stratman's *Synthesizing
  Organ Sounds* for the stop profiles, chiff and reed attack; the usual noise-plus-filter
  recipes for the cymbal.

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```