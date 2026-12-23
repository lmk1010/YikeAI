"""把 slice-sheet 抠出的圆形头像重新套一个干净的抗锯齿圆形蒙版，输出正方形 PNG。
用法: python3 circle-mask.py <in.png> <out.png> <size>"""
import sys, numpy as np
from PIL import Image
src, dst, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
im = np.asarray(Image.open(src).convert('RGBA')).astype(np.float32)
a = im[..., 3]
ys, xs = np.nonzero(a > 128)
cy, cx = ys.mean(), xs.mean()
r = np.sqrt((a > 128).sum() / np.pi) - 2.0          # 内缩 2px，去掉生成图里发虚的圆边
yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
d = np.hypot(yy + .5 - cy - .5, xx + .5 - cx - .5)
ring = (d > r - 8) & (d < r - 3) & (a > 250)
bg = np.median(im[ring][:, :3], axis=0)
rgb = np.where((a > 200)[..., None], im[..., :3], bg)
mask = np.clip(r - d + .5, 0, 1)
out = np.dstack([rgb, mask * 255]).astype(np.uint8)
x0, y0 = int(round(cx - r - 1)), int(round(cy - r - 1)); s = int(np.ceil(2 * r + 2))
c = Image.fromarray(out, 'RGBA')
sq = Image.new('RGBA', (s, s), (0, 0, 0, 0)); sq.paste(c.crop((x0, y0, x0 + s, y0 + s)), (0, 0))
sq.resize((size, size), Image.LANCZOS).save(dst)
