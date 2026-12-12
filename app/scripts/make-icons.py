"""Draw the app icon (a leaf-green tile with a bowl and a rising arc) as PNGs for iOS and the manifest.

Usage: python app/scripts/make-icons.py
"""
import pathlib

from PIL import Image, ImageDraw

OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "icons"
BG = (34, 139, 84)
FG = (255, 255, 255)


def draw(size: int, pad: float = 0.0) -> Image.Image:
    s = 1024
    img = Image.new("RGB", (s, s), BG)
    d = ImageDraw.Draw(img)
    inset = int(s * pad)
    box = lambda x0, y0, x1, y1: [inset + (s - 2 * inset) * v / s for v in (x0, y0, x1, y1)]
    # bowl
    d.chord(box(212, 330, 812, 870), start=0, end=180, fill=FG)
    d.rectangle(box(190, 585, 834, 625), fill=FG)
    # steam / progress arc above the bowl
    d.arc(box(300, 150, 724, 574), start=200, end=340, fill=FG, width=int(56 * (1 - 2 * pad)))
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    draw(180).save(OUT / "apple-touch-icon.png")
    draw(192).save(OUT / "icon-192.png")
    draw(512).save(OUT / "icon-512.png")
    draw(512, pad=0.1).save(OUT / "icon-maskable-512.png")
    print("icons ->", OUT)


if __name__ == "__main__":
    main()
