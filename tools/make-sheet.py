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
CLEF_W = 76
SIG_W = 52
TOP = 60           # y of the top staff line
BASE = TOP + 4 * LINE
NOTE_RX, NOTE_RY = 10, 7.5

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

# A stylised treble clef: spine, top hook and the spiral around the G line.
cx = LEFT + 26
d.line([(cx + 6, TOP - 26), (cx + 6, BASE + 14)], fill=INK, width=5)
d.arc([cx - 16, TOP - 34, cx + 22, TOP + 4], 200, 380, fill=INK, width=5)
d.arc([cx - 20, TOP + 2 * LINE - 22, cx + 20, TOP + 2 * LINE + 18], 90, 450, fill=INK, width=5)
d.arc([cx - 12, TOP + 2 * LINE - 12, cx + 12, TOP + 2 * LINE + 10], 180, 430, fill=INK, width=4)
d.arc([cx - 4, BASE - 2, cx + 20, BASE + 22], 90, 360, fill=INK, width=5)

# The time signature.
d.text((LEFT + CLEF_W, TOP + 2), "4", font=font, fill=INK)
d.text((LEFT + CLEF_W, TOP + 2 + LINE), "4", font=font, fill=INK)


def barline(x):
    d.line([(x, TOP), (x, BASE)], fill=INK, width=2)


def run(notes, x0):
    x = x0
    in_bar = 0.0
    for midi, beats in notes:
        cx = x + beats * SLOT / 2
        cy = BASE - (step_of(midi) - 2) * (LINE / 2)
        hollow = beats >= 2
        if step_of(midi) <= 0:
            d.line([(cx - 14, cy), (cx + 14, cy)], fill=INK, width=2)
        if hollow:
            d.ellipse([cx - NOTE_RX, cy - NOTE_RY, cx + NOTE_RX, cy + NOTE_RY],
                      outline=INK, width=3)
        else:
            d.ellipse([cx - NOTE_RX, cy - NOTE_RY, cx + NOTE_RX, cy + NOTE_RY], fill=INK)
        if beats < 4:
            up = step_of(midi) < 6
            sx = cx + NOTE_RX - 1 if up else cx - NOTE_RX + 1
            d.line([(sx, cy), (sx, cy - 62 if up else cy + 62)], fill=INK, width=3)
        letter = LETTERS[midi - C4] if 0 <= midi - C4 < len(LETTERS) else "?"
        d.text((cx, BASE + 44), letter, font=font, fill=INK, anchor="ma")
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