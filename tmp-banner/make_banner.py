from PIL import Image, ImageEnhance, ImageFilter
import os

OUT_W, OUT_H = 1800, 720


def cover_crop(im: Image.Image, tw: int, th: int, fx: float, fy: float) -> Image.Image:
    scale = max(tw / im.width, th / im.height)
    nw, nh = int(im.width * scale + 0.5), int(im.height * scale + 0.5)
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    left = int((nw - tw) * fx)
    top = int((nh - th) * fy)
    left = max(0, min(left, nw - tw))
    top = max(0, min(top, nh - th))
    return resized.crop((left, top, left + tw, top + th))


def h_mask(width: int, height: int, start: int, end: int) -> Image.Image:
    row = []
    span = max(1, end - start)
    for x in range(width):
        if x <= start:
            row.append(0)
        elif x >= end:
            row.append(255)
        else:
            row.append(int(255 * ((x - start) / span)))
    mask = Image.new("L", (width, 1))
    mask.putdata(row)
    return mask.resize((width, height))


def v_mask(width: int, height: int, start: int, end: int) -> Image.Image:
    col = []
    span = max(1, end - start)
    for y in range(height):
        if y <= start:
            col.append(0)
        elif y >= end:
            col.append(255)
        else:
            col.append(int(255 * ((y - start) / span)))
    mask = Image.new("L", (1, height))
    mask.putdata(col)
    return mask.resize((width, height))


jeep = Image.open("tmp-banner/merapi-jeep.jpg").convert("RGB")
raft = Image.open("tmp-banner/raft-rapids.jpg").convert("RGB")

# Mountain fills the whole strip so the scene stays continuous.
bg = cover_crop(jeep, OUT_W, OUT_H, fx=0.48, fy=0.22)
scene = cover_crop(jeep, OUT_W, OUT_H, fx=0.40, fy=0.55)
# Keep the jeep and volcano readable on the left/center.
canvas = Image.composite(scene, bg, h_mask(OUT_W, OUT_H, start=980, end=1280).point(lambda p: 255 - p))
# h_mask above is inverted via point: left stays scene, right fades to mountain bg.

river = cover_crop(raft, 980, OUT_H, fx=0.50, fy=0.60)
river_layer = Image.new("RGB", (OUT_W, OUT_H))
river_layer.paste(river, (OUT_W - river.width, 0))

# River enters from the right and rises from the lower half, so the mountain
# ridge can continue above the water.
side = h_mask(OUT_W, OUT_H, start=860, end=1180)
rise = v_mask(OUT_W, OUT_H, start=150, end=310)
river_mask = Image.frombytes(
    "L",
    (OUT_W, OUT_H),
    bytes(min(a, b) for a, b in zip(side.tobytes(), rise.tobytes())),
)
river_mask = river_mask.filter(ImageFilter.GaussianBlur(radius=10))
canvas = Image.composite(river_layer, canvas, river_mask)

canvas = ImageEnhance.Color(canvas).enhance(1.12)
canvas = ImageEnhance.Contrast(canvas).enhance(1.06)
canvas = ImageEnhance.Sharpness(canvas).enhance(1.08)

os.makedirs("tmp-banner", exist_ok=True)
canvas.save("tmp-banner/preview.jpg", quality=91)
print("preview", canvas.size)
