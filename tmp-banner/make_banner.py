from PIL import Image, ImageEnhance, ImageFilter
import math
import os

# Wide strip: mountain, jeep and raft share one short band so a compact
# banner crop still shows all three.
OUT_W, OUT_H = 1800, 600


def cover_crop(im: Image.Image, tw: int, th: int, fx: float, fy: float) -> Image.Image:
    scale = max(tw / im.width, th / im.height)
    nw, nh = int(im.width * scale + 0.5), int(im.height * scale + 0.5)
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    left = int((nw - tw) * fx)
    top = int((nh - th) * fy)
    left = max(0, min(left, nw - tw))
    top = max(0, min(top, nh - th))
    return resized.crop((left, top, left + tw, top + th))


def cosine_blend_mask(width: int, height: int, start: int, end: int) -> Image.Image:
    row = []
    span = max(1, end - start)
    for x in range(width):
        if x <= start:
            row.append(0)
        elif x >= end:
            row.append(255)
        else:
            t = (x - start) / span
            row.append(int(255 * (0.5 - 0.5 * math.cos(math.pi * t))))
    mask = Image.new("L", (width, 1))
    mask.putdata(row)
    return mask.resize((width, height))


jeep = Image.open("tmp-banner/merapi-jeep.jpg").convert("RGB")
raft = Image.open("tmp-banner/raft-rapids.jpg").convert("RGB")

left = cover_crop(jeep, 1220, OUT_H, fx=0.38, fy=0.54)
right = cover_crop(raft, 1100, OUT_H, fx=0.50, fy=0.60)

canvas = Image.new("RGB", (OUT_W, OUT_H))
canvas.paste(left, (0, 0))

right_layer = canvas.copy()
right_layer.paste(right, (OUT_W - right.width, 0))

mask = cosine_blend_mask(OUT_W, OUT_H, start=820, end=1180)
canvas = Image.composite(right_layer, canvas, mask)

canvas = ImageEnhance.Color(canvas).enhance(1.10)
canvas = ImageEnhance.Contrast(canvas).enhance(1.05)
canvas = ImageEnhance.Sharpness(canvas).enhance(1.08)
canvas = canvas.filter(ImageFilter.UnsharpMask(radius=1.2, percent=80, threshold=2))

os.makedirs("tmp-banner", exist_ok=True)
canvas.save("tmp-banner/preview.jpg", quality=92)
print("preview", canvas.size)
