"""Builds public/fonts/glass-tty-latin.woff2, the about page's font.

Get the original from https://github.com/svofski/glasstty, then run:

    uv run --no-project --with fonttools --with brotli python scripts/glass-tty.py Glass_TTY_VT220.ttf
"""
import sys
from pathlib import Path

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

DOT = 50  # A dot's width, and the height of its lit half. The scan line below it is as high again.
COLUMNS = 10
ROWS = range(-150, 750, 2 * DOT)
DRAWN = {
    '…': lambda x, y: y in (2, 3) and x % 4 < 2,
    '░': lambda x, y: (x + 2 * y) % 4 == 0,
    '▒': lambda x, y: (x + y) % 2 == 0,
    '▓': lambda x, y: (x + 2 * y) % 4 != 0,
    '█': lambda x, y: True,
}

font = TTFont(sys.argv[1])
for character, lit in DRAWN.items():
    pen = TTGlyphPen(None)
    for row, y in enumerate(ROWS):
        for column in range(COLUMNS):
            if lit(column, row):
                x = column * DOT
                pen.moveTo((x, y))
                pen.lineTo((x, y + DOT))
                pen.lineTo((x + DOT, y + DOT))
                pen.lineTo((x + DOT, y))
                pen.closePath()
    name = f'uni{ord(character):04X}'
    font.setGlyphOrder([*font.getGlyphOrder(), name])
    font['glyf'][name] = pen.glyph()
    font['hmtx'][name] = (COLUMNS * DOT, 0)
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[ord(character)] = name

options = Options(flavor='woff2', layout_features=[], drop_tables=[*Options().drop_tables, 'FFTM'])
subsetter = Subsetter(options)
subsetter.populate(unicodes=[*range(0x20, 0x7F), *map(ord, DRAWN)])
subsetter.subset(font)
font.flavor = 'woff2'
font.save(Path(__file__).parent.parent / 'public/fonts/glass-tty-latin.woff2')
