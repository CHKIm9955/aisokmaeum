"""쪽마다 다른 1200×630 공유 그림 (Pillow). 지워진 이름이 줄 친 편지지에 흐리게 남은 모습."""
import glob
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
PAPER, LINE, INK, MUTED, RED, GHOST, RULE = "#ffffff", "#cfdccb", "#1e2320", "#566057", "#b3261e", "#c9cfc8", "#f0c84b"


@lru_cache(maxsize=1)
def _path():
    for pat in ("NotoSerifCJK-Bold.ttc", "NotoSansCJK-Bold.ttc", "NanumMyeongjoBold.ttf", "wqy-zenhei.ttc"):
        got = glob.glob(f"/usr/share/fonts/**/{pat}", recursive=True)
        if got:
            return got[0]
    return None


@lru_cache(maxsize=32)
def font(size):
    p = _path()
    return ImageFont.truetype(p, size, index=1 if p.endswith("CJK-Bold.ttc") else 0) if p else ImageFont.load_default()


def wrap(d, text, f, maxw, lines):
    out, cur = [], ""
    for w in text.split(" "):
        t = f"{cur} {w}".strip()
        if d.textlength(t, font=f) > maxw and cur:
            out.append(cur)
            cur = w
        else:
            cur = t
    out.append(cur)
    if len(out) > lines:
        out = out[:lines]
        out[-1] = out[-1].rstrip(".,") + "…"
    return out


def cover(path: Path, title, sub, erased):
    im = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(im)
    for y in range(70, H - 90, 74):
        d.line((0, y, W, y), fill=LINE, width=2)
    d.text((64, 22), "그해엔 없던 곳", font=font(30), fill=MUTED)
    y, size = 84, 68 if len(title) < 26 else 56
    for ln in wrap(d, title, font(size), W - 128, 2):
        d.text((64, y), ln, font=font(size), fill=INK)
        y += 74 + (size > 60) * 0
    for ln in wrap(d, sub, font(34), W - 128, 2 if erased else 3):
        d.text((64, y + 14), ln, font=font(34), fill=MUTED)
        y += 52
    y = max(y + 30, 330)
    x = 64
    for n in erased:
        w = d.textlength(n, font=font(44))
        if x + w > W - 64:
            x, y = 64, y + 74
            if y > H - 160:
                break
        d.text((x, y), n, font=font(44), fill=GHOST)
        d.line((x, y + 34, x + w, y + 30), fill=RED, width=4)
        x += w + 40
    d.rectangle((0, H - 64, W, H), fill=RULE)
    for i in range(0, W, 12):
        d.line((i, H - 64, i, H - 64 + (26 if i % 120 == 0 else 14)), fill=INK, width=2)
    d.text((64, H - 38), "AI 답: GenRank.com", font=font(22), fill=INK)
    path.parent.mkdir(parents=True, exist_ok=True)
    im.quantize(32).save(path, "PNG", optimize=True)
