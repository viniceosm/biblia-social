"""Generate the fixed ARC line map. Usage: python paginar.py arc.json regular.ttf bold.ttf.
Use EB Garamond 400/700. Keep the fixed CSS measure in sync with the widths below.
The map stores word counts, not Bible text: high bit means ragged end-of-paragraph.
"""
import json
import sys
from functools import lru_cache
from pathlib import Path

from PIL import ImageFont

arc, regular, bold = sys.argv[1:]
library = json.loads(Path(arc).read_text(encoding="utf-8"))
# Fractional widths in pixels; disable kerning to match the HTML reader.
sizes = {
    "word": ImageFont.truetype(regular, 16),
    "verse": ImageFont.truetype(bold, 10),
    "chapter": ImageFont.truetype(bold, 24),
}
MEASURE = 175.0  # 176px column, with 1px for cross-engine rounding.
lines = bytearray()
count = 0
width = 0.0
total_words = 0


@lru_cache(maxsize=65536)
def measure(text, role="word"):
    return sizes[role].getlength(text, features=["-kern"])


def flush(ragged=False):
    global count, width
    if count:
        assert count < 128
        lines.append(count | (128 if ragged else 0))
        count = 0
        width = 0.0


for book in library:
    flush(True)
    lines.append(129)  # one synthetic token, the book title
    total_words += 1
    for chapter_no, verses in enumerate(book["chapters"], 1):
        for verse_no, text in enumerate(verses, 1):
            words = text.replace("pri\u0085ncipes", "príncipes").split()
            assert words, (book["name"], chapter_no, verse_no)
            total_words += len(words)
            for idx, word in enumerate(words):
                w = measure(word)
                if idx == 0:
                    w += measure(str(verse_no), "verse") + 2
                    if verse_no == 1:
                        w += measure(str(chapter_no), "chapter") + 3
                assert w < MEASURE, (book["name"], chapter_no, verse_no, word)
                space = measure(" ") if count else 0
                if count and width + space + w > MEASURE:
                    flush()
                    space = 0
                width += space + w
                count += 1
flush(True)
assert sum(n & 127 for n in lines) == total_words
Path(__file__).with_name("arc-linhas.bin").write_bytes(lines)
print(f"{total_words:,} tokens, {len(lines):,} linhas, {(len(lines) + 61) // 62:,} páginas")
