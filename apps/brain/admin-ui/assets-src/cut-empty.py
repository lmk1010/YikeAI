"""空状态表：底色团块和白底只差 ~20，slice-sheet 默认 tol=20 会把团块吃掉，这里复用它的 cutout 并调小阈值。
用法: python3 cut-empty.py <sheet.png> <输出目录> 名1,名2,名3 <宽>"""
import sys, pathlib, numpy as np
from PIL import Image
src = pathlib.Path('~/.claude-bnb3/skills/handmade-ui-design/scripts/slice-sheet.py').read_text()
ns = {}; exec(src.rsplit('\nmain()', 1)[0], ns)
sheet, out, names, width = sys.argv[1], pathlib.Path(sys.argv[2]), sys.argv[3].split(','), int(sys.argv[4])
out.mkdir(parents=True, exist_ok=True)
im = ns['cutout'](Image.open(sheet), tol=6, soft=14)
W, H = im.size
for i, n in enumerate(names):
    c = im.crop((W * i // len(names), 0, W * (i + 1) // len(names), H))
    c = c.crop(c.getbbox())
    pad = int(max(c.size) * .03)
    p = Image.new('RGBA', (c.width + 2 * pad, c.height + 2 * pad), (0, 0, 0, 0)); p.paste(c, (pad, pad))
    p = p.resize((width, round(p.height * width / p.width)), Image.LANCZOS)
    p.save(out / f'{n}.png'); print(n, p.size)
