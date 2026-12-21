"""페이지마다 1200×630 공유 그림을 그린다 (Pillow)."""
from __future__ import annotations

import glob
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
PAPER, INK, MUTED, RULE = "#f4f1e8", "#1c1b18", "#6a665c", "#d8d2c2"
COLOR = {"good": "#2f6b4f", "meh": "#a2761a", "bad": "#b4432d"}
WORD = {"good": "가기 좋음", "meh": "애매", "bad": "피하세요"}


@lru_cache(maxsize=1)
def _font_path():
    cands = (glob.glob("/usr/share/fonts/**/NotoSansCJK-Bold.ttc", recursive=True)
             + glob.glob("/usr/share/fonts/**/NotoSansCJKkr-Bold.otf", recursive=True)
             + glob.glob("/usr/share/fonts/**/NanumGothicBold.ttf", recursive=True)
             + glob.glob("/usr/share/fonts/**/wqy-zenhei.ttc", recursive=True))
    return cands[0] if cands else None


@lru_cache(maxsize=16)
def font(size):
    p = _font_path()
    if not p:
        return ImageFont.load_default()
    # NotoSansCJK.ttc 의 한국어 글꼴은 index 1 (KR)
    idx = 1 if p.endswith("NotoSansCJK-Bold.ttc") else 0
    return ImageFont.truetype(p, size, index=idx)


def _fit(d, text, size, maxw):
    while size > 28 and d.textlength(text, font=font(size)) > maxw:
        size -= 4
    if d.textlength(text, font=font(size)) > maxw:
        while text and d.textlength(text + "…", font=font(size)) > maxw:
            text = text[:-1]
        text += "…"
    return text, font(size)


def render(path: Path, title: str, subtitle: str, rows: list[tuple[str, str, str]]):
    im = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 10), fill=INK)
    d.text((72, 52), "AI 추천 여행지, 이번 주말엔 가지 마세요", font=font(30), fill=INK)
    d.line((72, 104, W - 72, 104), fill=RULE, width=2)
    t, f = _fit(d, title, 84, W - 144)
    d.text((72, 140), t, font=f, fill=INK)
    d.text((72, 258), subtitle, font=font(34), fill=MUTED)
    y = 330
    for label, weather, verdict in rows[:4]:
        c = COLOR.get(verdict, MUTED)
        d.ellipse((72, y + 12, 96, y + 36), fill=c)
        lab, lf = _fit(d, label, 40, 560)
        d.text((116, y), lab, font=lf, fill=INK)
        d.text((700, y), weather, font=font(40), fill=INK)
        d.text((920, y + 4), WORD.get(verdict, ""), font=font(34), fill=c)
        y += 62
    d.line((72, H - 76, W - 72, H - 76), fill=RULE, width=2)
    d.text((72, H - 60), "AI 추천: GenRank.com · 날씨: Open-Meteo", font=font(26), fill=MUTED)
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "PNG")
