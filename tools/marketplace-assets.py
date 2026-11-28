# Builds the Marketplace listing images from docs/screenshots (run: python tools/marketplace-assets.py).
# Output: docs/marketplace/ — logo 144x144, banner 1120x548, highlight screenshots 1840x900 and crops 580x330.
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "screenshots"
OUT = ROOT / "docs" / "marketplace"
OUT.mkdir(parents=True, exist_ok=True)

BG = (244, 245, 247)
TEXT = (23, 43, 77)
SUBTLE = (68, 84, 111)
BLUE = (29, 122, 252)
GREY = (133, 144, 162)
RED = (227, 73, 53)
FONTS = Path("C:/Windows/Fonts")


def font(bold: bool, size: int) -> ImageFont.FreeTypeFont:
    for name in (["segoeuib.ttf", "arialbd.ttf"] if bold else ["segoeui.ttf", "arial.ttf"]):
        if (FONTS / name).exists():
            return ImageFont.truetype(str(FONTS / name), size)
    return ImageFont.load_default()


def icon(size: int, background: bool) -> Image.Image:
    """The app icon (static/public/icon.svg) drawn at 8x and downsampled for smooth edges."""
    s = size * 8
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    u = s / 24
    if background:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(5 * u), fill=(255, 255, 255, 255))
    pad = 1.5 if background else 0
    k = (24 - 2 * pad) / 24

    def p(v: float) -> float:
        return (pad + v * k) * u

    d.rounded_rectangle([p(2), p(9), p(22), p(15)], radius=int(1.2 * k * u), fill=GREY + (255,))
    d.rounded_rectangle([p(9), p(2), p(15), p(22)], radius=int(1.2 * k * u), fill=BLUE + (230,))
    r = 4.2
    d.ellipse([p(12 - r), p(12 - r), p(12 + r), p(12 + r)], outline=RED + (255,), width=int(2 * k * u))
    return img.resize((size, size), Image.LANCZOS)


def fit(src: Image.Image, w: int, h: int) -> Image.Image:
    """Scales a screenshot to fit w x h and centres it on the page background."""
    scale = min(w / src.width, h / src.height)
    im = src.resize((round(src.width * scale), round(src.height * scale)), Image.LANCZOS)
    canvas = Image.new("RGB", (w, h), BG)
    canvas.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
    return canvas


def crop(src: Image.Image, box: tuple[int, int, int, int], w: int = 580, h: int = 330) -> Image.Image:
    """Cuts box (x0, y0, x1, y1) from the screenshot, widened to the w:h ratio, then resizes."""
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    if bw / bh < w / h:
        nw = bh * w / h
        x0 -= (nw - bw) / 2
        x1 = x0 + nw
    else:
        nh = bw * h / w
        y0 -= (nh - bh) / 2
        y1 = y0 + nh
    # Shift (not shrink) the box back inside the image so no empty border appears.
    dx = max(0, -x0) - max(0, x1 - src.width)
    dy = max(0, -y0) - max(0, y1 - src.height)
    x0, x1, y0, y1 = x0 + dx, x1 + dx, y0 + dy, y1 + dy
    return src.crop((round(x0), round(y0), round(x1), round(y1))).resize((w, h), Image.LANCZOS)


def banner(shot: Image.Image) -> Image.Image:
    w, h = 1120, 548
    b = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(b)
    d.rectangle([0, 0, w, h], fill=(233, 242, 255))
    b.paste(icon(88, True), (64, 72), icon(88, True))
    d.text((64, 186), "Clashflow", font=font(True, 56), fill=TEXT)
    d.text((64, 258), "BCF coordination for Jira", font=font(False, 30), fill=SUBTLE)
    lines = ["Import clash reports from any BIM tool", "Track every coordination round", "Export to BCF · Rovo agent · Confluence"]
    for i, line in enumerate(lines):
        y = 330 + i * 40
        d.ellipse([66, y + 10, 78, y + 22], fill=BLUE)
        d.text((92, y), line, font=font(False, 21), fill=TEXT)
    # Product shot on the right, cropped to the overview matrix.
    pic = crop(shot, (300, 175, 1300, 640), 470, 330)
    frame = Image.new("RGB", (pic.width + 2, pic.height + 2), (200, 206, 216))
    frame.paste(pic, (1, 1))
    b.paste(frame, (w - frame.width - 40, (h - frame.height) // 2))
    return b


def main() -> None:
    shots = {p.stem: Image.open(p).convert("RGB") for p in sorted(SRC.glob("*.jpg"))}
    icon(144, False).save(OUT / "logo-144.png")
    icon(144, True).save(OUT / "logo-144-chiclet.png")
    banner(shots["3-overview"]).save(OUT / "banner-1120x548.png")
    for name, im in shots.items():
        fit(im, 1840, 900).save(OUT / f"{name}-1840x900.png")
    # Highlight crops (580x330), boxes in the 1532x784 screenshot coordinates.
    crop(shots["1-import-preview"], (300, 170, 1400, 560)).save(OUT / "highlight-1-import-580x330.png")
    crop(shots["2-round2-diff"], (300, 180, 1424, 560)).save(OUT / "highlight-2-rounds-580x330.png")
    crop(shots["4-issue-panel"], (280, 160, 1040, 520)).save(OUT / "highlight-3-panel-580x330.png")
    print("\n".join(sorted(p.name for p in OUT.iterdir())))


if __name__ == "__main__":
    main()
