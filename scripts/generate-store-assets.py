#!/usr/bin/env python3
"""Generate store and native icon/splash assets from public/dojo-cover.png."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import subprocess

root = Path(__file__).resolve().parents[1]
src = Image.open(root / "public/dojo-cover.png").convert("RGBA")
cover = Image.new("RGB", src.size, (16, 29, 40))
cover.paste(src, mask=src.getchannel("A"))
store = root / "store-assets"
store.mkdir(exist_ok=True)

def resized(size):
    return cover.resize((size, size), Image.Resampling.LANCZOS)

apple = resized(1024).convert("RGB")
apple.save(store / "apple-app-store-1024.png", optimize=True)
resized(512).save(store / "google-play-icon-512.png", optimize=True)

def font(size):
    try:
        path = subprocess.check_output(["fc-match", "-f", "%{file}", "Cinzel:bold"], text=True).strip()
        if not path:
            raise ValueError()
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default(size=size)

def splash(w, h):
    bg = Image.new("RGB", (w, h), (16, 29, 40))
    side = max(1, int(min(w, h) * .72))
    bg.paste(resized(side), ((w-side)//2, (h-side)//2))
    return bg

# Google Play feature graphic: original cover artwork beside the game title.
w, h = 1024, 500
bg = cover.resize((1024, 1024), Image.Resampling.LANCZOS).crop((0, 262, 1024, 762))
bg = bg.filter(ImageFilter.GaussianBlur(22))
bg = Image.blend(bg, Image.new("RGB", (w, h), (12, 22, 30)), .72)
feature = bg.copy()
art = cover.crop((150, 500, 1900, 1830))
art_w = 560
art = art.resize((art_w, round(art.height * art_w / art.width)), Image.Resampling.LANCZOS)
x = w - art.width - 12
y = (h - art.height)//2
mask = Image.new("L", art.size, 255)
md = ImageDraw.Draw(mask)
for i in range(60):
    md.line((i, 0, i, art.height), fill=round(255*i/60))
for i in range(35):
    alpha = round(255*i/35)
    for yy in (i, art.height-1-i):
        for xx in range(art.width):
            mask.putpixel((xx, yy), min(mask.getpixel((xx, yy)), alpha))
feature.paste(art, (x, y), mask)
d = ImageDraw.Draw(feature)
gold = (244, 211, 139)
d.text((48, 112), "DOJO", font=font(112), fill=gold)
d.text((52, 245), "OF THE", font=font(32), fill=(255, 243, 214))
d.text((52, 288), "THREE HANDS", font=font(43), fill=(255, 243, 214))
d.line((52, 365, 410, 365), fill=gold, width=2)
d.text((52, 385), "THREE HANDS. ONE CHAMPION.", font=font(20), fill=gold)
feature.convert("RGB").save(store / "google-play-feature-1024x500.png", optimize=True)

ios = root / "ios/App/App/Assets.xcassets"
apple.save(ios / "AppIcon.appiconset/AppIcon-512@2x.png", optimize=True)
ios_splash = splash(2732, 2732)
for f in (ios / "Splash.imageset").glob("*.png"):
    ios_splash.save(f, optimize=True)

res = root / "android/app/src/main/res"
for density, scale in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
    folder = res / f"mipmap-{density}"
    n = round(48 * scale)
    icon = resized(n)
    icon.save(folder / "ic_launcher.png", optimize=True)
    mask = Image.new("L", (n*4, n*4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, n*4-1, n*4-1), fill=255)
    rounded = icon.convert("RGBA")
    rounded.putalpha(mask.resize((n, n), Image.Resampling.LANCZOS))
    rounded.save(folder / "ic_launcher_round.png", optimize=True)
    # Adaptive icons crop to the central area; keep the complete cover visible.
    a = round(108 * scale)
    fg = Image.new("RGBA", (a, a), (0, 0, 0, 0))
    inner = round(72 * scale)
    fg.paste(resized(inner), ((a-inner)//2, (a-inner)//2))
    fg.save(folder / "ic_launcher_foreground.png", optimize=True)

(res / "values/ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#101D28</color>\n</resources>\n')

for f in res.glob("drawable*/splash.png"):
    with Image.open(f) as im:
        size = im.size
    splash(*size).save(f, optimize=True)
print("Generated store, iOS, and Android assets.")
