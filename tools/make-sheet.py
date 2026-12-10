#!/usr/bin/env python3
"""Draw the chorus of Jingle Bells as public/sheet.png.

The console's music desk shows this one flat image: white paper, black notes, the
keyboard letter under every notehead. The note data mirrors src/sheet.ts's old tables
(bar by bar, beats in quarters); the page no longer draws the music itself, so this
script is the single source of truth for the sheet. Regenerate with:

    python3 tools/make-sheet.py
"""

import os

from PIL import Image, ImageDraw, ImageFont

C4 = 60
LETTERS = "abcdefghijklmnopqrstuvwxyz"

# Bars 1-6, then the two endings: the chorus as every source prints it.
CHORUS = [
    (64, 1), (64, 1), (64, 2),
    (64, 1), (64, 1), (64, 2),
    (64, 1), (67, 1), (60, 1.5), (62, 0.5),
    (64, 4),
    (65, 1), (65, 1), (65, 1.5), (65, 0.5),
    (65, 1), (64, 1), (64, 1), (64, 0.5), (64, 0.5),
]
ENDING_1 = [(64, 1), (62, 1), (62, 1), (64, 1), (62, 2), (67, 2)]
ENDING_2 = [(67, 1), (67, 1), (65, 1), (62, 1), (60, 4)]

STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 6, 6]


def step_of(midi: int) -> int:
    return ((midi - C4) // 12) * 7 + STEP[midi % 12]


W, H = 1600, 282
PAPER = (246, 241, 226)
INK = (36, 23, 8)
LINE = 34          # px between staff lines
SLOT = 34          # px per beat
LEFT = 20
CLEF_W = 104
SIG_W = 52
TOP = 48           # y of the top staff line; 48 leaves the letter band room below
BASE = TOP + 4 * LINE
STEM = 3.2 * LINE  # the engraver's stem length, a touch under three and a half spaces
HEAD_W, HEAD_H, TILT = 28, 15, 25

img = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(img)

font_path = None
for cand in (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/TTF/DejaVuSans.ttf",
):
    if os.path.exists(cand):
        font_path = cand
        break
font = ImageFont.truetype(font_path, 26) if font_path else ImageFont.load_default()
small = ImageFont.truetype(font_path, 20) if font_path else ImageFont.load_default()

# The five staff lines.
for i in range(5):
    y = TOP + i * LINE
    d.line([(LEFT, y), (W - 12, y)], fill=INK, width=2)

# The clef is a real engraver's glyph from Noto Music, a music font that ships with the
# system. The noteheads are drawn by hand below, tilted to the same angle the font uses.
MUSIC_PATH = "/usr/share/fonts/truetype/noto/NotoMusic-Regular.ttf"
MUSIC = ImageFont.truetype(MUSIC_PATH, 4 * LINE)


def glyph(ch: str, x: float, y: float, anchor: str = "lb"):
    d.text((x, y), ch, font=MUSIC, fill=INK, anchor=anchor)


# A real treble clef: the G clef from Noto Music's Unicode range. The font draws the
# glyph whole above its baseline, so the baseline sits a little below the bottom line to
# land the G loop on the G line, second from the bottom.
glyph("\U0001D11E", LEFT + 6, BASE + 1.8 * LINE)

# The time signature.
d.text((LEFT + CLEF_W, TOP + 2), "4", font=font, fill=INK)
d.text((LEFT + CLEF_W, TOP + 2 + LINE), "4", font=font, fill=INK)


def barline(x):
    d.line([(x, TOP), (x, BASE)], fill=INK, width=2)


def head(cx, cy, hollow):
    """A tilted oval notehead centred on (cx, cy): filled for quarter and eighth,
    hollow for half and whole. Drawn on its own layer so the engraver's tilt is a
    rotation rather than a shear, then pasted back over the stem it sits on."""
    layer = Image.new("RGBA", (72, 56), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    box = [36 - HEAD_W / 2, 28 - HEAD_H / 2, 36 + HEAD_W / 2, 28 + HEAD_H / 2]
    if hollow:
        ld.ellipse(box, outline=INK, width=3)
    else:
        ld.ellipse(box, fill=INK)
    layer = layer.rotate(TILT, resample=Image.BICUBIC, expand=True)
    img.paste(layer, (int(cx - layer.width / 2), int(cy - layer.height / 2)), layer)


def run(notes, x0):
    x = x0
    in_bar = 0.0
    for midi, beats in notes:
        cx = x + beats * SLOT / 2
        cy = BASE - (step_of(midi) - 2) * (LINE / 2)
        if step_of(midi) <= 0:
            d.line([(cx - 17, cy), (cx + 17, cy)], fill=INK, width=2)
        sx = cx + 11
        if beats < 4:
            # The stem runs up from the head's right edge; the head is pasted over its
            # root afterwards, so the join hides inside the ink.
            d.line([(sx, cy - 3), (sx, cy - STEM)], fill=INK, width=3)
        if beats <= 0.5:
            # An eighth wears a flag: a comma of ink curving out from the stem's tip.
            t = cy - STEM
            d.polygon([(sx, t), (sx + 13, t + 5), (sx + 15, t + 19), (sx + 10, t + 13), (sx + 1, t + 8)], fill=INK)
        head(cx, cy, hollow=beats >= 2)
        letter = LETTERS[midi - C4] if 0 <= midi - C4 < len(LETTERS) else "?"
        # The keyboard letter rides in a band under the staff, clear of the ledger line
        # a C4 notehead sits on.
        d.text((cx, BASE + 56), letter, font=font, fill=INK, anchor="mt")
        x += beats * SLOT
        in_bar += beats
        if in_bar >= 4:
            barline(x)
            in_bar = 0.0
    return x


end_body = run(CHORUS, LEFT + CLEF_W + SIG_W)
# The repeat sign: barline with its two dots around the middle line.
barline(end_body)
d.ellipse([end_body - 12, TOP + LINE * 1.5 - 4, end_body - 4, TOP + LINE * 1.5 + 4], fill=INK)
d.ellipse([end_body - 12, TOP + LINE * 2.5 - 4, end_body - 4, TOP + LINE * 2.5 + 4], fill=INK)

end1 = run(ENDING_1, end_body + 10)
end2 = run(ENDING_2, end1 + 10)


def bracket(x0, x1, label):
    y = TOP - 20
    d.line([(x0, y), (x1, y)], fill=INK, width=2)
    d.line([(x0, y), (x0, TOP - 2)], fill=INK, width=2)
    d.text((x0 + 6, y - 24), label, font=small, fill=INK)


bracket(end_body + 10, end1, "1.")
bracket(end1 + 10, end2, "2.")

# The final double bar.
d.line([(end2 + 6, TOP), (end2 + 6, BASE)], fill=INK, width=2)
d.line([(end2 + 12, TOP), (end2 + 12, BASE)], fill=INK, width=5)

out = os.path.join(os.path.dirname(__file__), "..", "public", "sheet.png")
img.save(os.path.normpath(out), optimize=True)
print("wrote", os.path.normpath(out), img.size)