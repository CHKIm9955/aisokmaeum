"""페이지마다 1200×630 공유 그림을 그린다 (Pillow)."""
from __future__ import annotations

import glob
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
PAPER, INK, MUTED, RULE = "#f4f1e8", "#1c1b18", "#6a665c", "#d8d2c2"
COLOR = {"good": "#2f6b4f", "meh": "#84600f", "bad": "#b4432d", "best": "#2f6b4f", "snow": "#3d6788"}
WORD = {"good": "가기 좋음", "meh": "애매", "bad": "피하세요", "snow": "눈꽃"}   # best: 가장 좋은 주말 (날짜만 적는다)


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
    d.text((72, 52), "AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다", font=font(30), fill=INK)
    d.line((72, 104, W - 72, 104), fill=RULE, width=2)
    t, f = _fit(d, title, 84, W - 144)
    d.text((72, 140), t, font=f, fill=INK)
    sub, sf = _fit(d, subtitle, 34, W - 144)
    d.text((72, 258), sub, font=sf, fill=MUTED)
    y = 320
    for label, weather, verdict in rows[:4]:
        c = COLOR.get(verdict, MUTED)
        d.ellipse((72, y + 12, 96, y + 36), fill=c)
        lab, lf = _fit(d, label, 40, 560)
        d.text((116, y), lab, font=lf, fill=INK)
        wt, wf = _fit(d, weather, 40, 205 if WORD.get(verdict) else 420)
        d.text((700, y), wt, font=wf, fill=INK)
        d.text((920, y + 4), WORD.get(verdict, ""), font=font(34), fill=c)
        y += 56
    d.line((72, H - 76, W - 72, H - 76), fill=RULE, width=2)
    d.text((72, H - 60), "AI 추천: GenRank.com · 예보: Open-Meteo · 10년 기록: NOAA", font=font(26), fill=MUTED)
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "PNG")


def ears(path: Path, title: str, subtitle: str):
    """첫 화면의 공유 그림: 이름을 가린 왼쪽 귀와 오른쪽 귀 (칸 열 개는 한 해씩 열 해)."""
    im = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 10), fill=INK)
    d.text((72, 52), "AI 추천 여행지, 그 주말의 10년을 소리로 듣습니다", font=font(30), fill=INK)
    d.line((72, 104, W - 72, 104), fill=RULE, width=2)
    t, f = _fit(d, title, 60, W - 144)
    d.text((72, 128), t, font=f, fill=INK)
    sub, sf = _fit(d, subtitle, 32, W - 144)
    d.text((72, 212), sub, font=sf, fill=MUTED)
    w = (W - 144 - 32) // 2
    for k, name in enumerate(("왼쪽 귀", "오른쪽 귀")):
        x, on = 72 + k * (w + 32), k == 0
        c = PAPER if on else INK
        d.rectangle((x, 280, x + w, 524), fill=INK if on else PAPER, outline=INK, width=3)
        d.text((x + 28, 300), name, font=font(34), fill=c)
        for i in range(10):
            bx = x + 28 + i * (w - 56) // 10
            d.rectangle((bx, 368, bx + (w - 56) // 10 - 8, 412), fill=c if on and i < 7 else None, outline=c, width=2)
        d.text((x + 28, 440), "이름 가림", font=font(48), fill=c)
    d.line((72, H - 76, W - 72, H - 76), fill=RULE, width=2)
    d.text((72, H - 60), "AI 추천: GenRank.com · 10년 기록: NOAA", font=font(26), fill=MUTED)
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, "PNG")
