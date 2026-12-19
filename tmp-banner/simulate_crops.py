from PIL import Image

src = Image.open("tmp-banner/preview.jpg").convert("RGB")


def object_cover(im: Image.Image, tw: int, th: int, px: float, py: float) -> Image.Image:
    scale = max(tw / im.width, th / im.height)
    nw, nh = int(im.width * scale + 0.5), int(im.height * scale + 0.5)
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    left = int((nw - tw) * px)
    top = int((nh - th) * py)
    left = max(0, min(left, nw - tw))
    top = max(0, min(top, nh - th))
    return resized.crop((left, top, left + tw, top + th))


for name, size, pos in [
    ("desk-200-55", (1152, 200), (0.5, 0.55)),
    ("desk-220-55", (1152, 220), (0.5, 0.55)),
    ("desk-240-52", (1152, 240), (0.5, 0.52)),
    ("mob-200-55", (358, 200), (0.5, 0.55)),
    ("mob-210-58", (358, 210), (0.5, 0.58)),
]:
    object_cover(src, size[0], size[1], pos[0], pos[1]).save(f"tmp-banner/{name}.jpg", quality=88)
    print(name)
