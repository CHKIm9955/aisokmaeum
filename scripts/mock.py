"""API 키 없이 화면을 개발·테스트하기 위한 가짜 데이터 생성기.

실제 배포에서는 쓰지 않는다 (fetch.py 결과가 있으면 build.py가 그걸 쓴다).
"""
import json
import random
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
random.seed(7)

MODELS = [("m/chatgpt", "ChatGPT"), ("m/gemini", "Gemini"), ("m/claude", "Claude"),
          ("m/perplexity", "Perplexity"), ("m/copilot", "Copilot"), ("m/clova", "CLOVA X")]

CATS = {
    "food-chicken": ("치킨 프랜차이즈", ["교촌치킨", "BBQ", "bhc", "굽네치킨", "푸라닭", "처갓집양념치킨", "네네치킨", "60계치킨"]),
    "tech-laptop": ("노트북", ["LG 그램", "삼성 갤럭시북", "맥북 에어", "레노버 씽크패드", "ASUS 젠북", "HP 파빌리온", "델 XPS"]),
    "app-delivery": ("배달 앱", ["배달의민족", "쿠팡이츠", "요기요", "땡겨요", "위메프오"]),
    "finance-card": ("신용카드", ["현대카드", "신한카드", "삼성카드", "KB국민카드", "롯데카드", "하나카드", "우리카드"]),
    "beauty-sunscreen": ("선크림", ["라운드랩", "닥터지", "아누아", "토리든", "비오레", "라로슈포제", "이니스프리"]),
    "travel-ota": ("여행 예약 앱", ["야놀자", "여기어때", "아고다", "부킹닷컴", "트립닷컴", "에어비앤비"]),
    "edu-english": ("영어 회화 앱", ["스픽", "듀오링고", "케이크", "말해보카", "링글", "캠블리"]),
    "coffee-chain": ("커피 프랜차이즈", ["스타벅스", "메가MGC커피", "컴포즈커피", "투썸플레이스", "이디야", "빽다방", "폴바셋"]),
}


def main():
    DATA.mkdir(exist_ok=True)
    (DATA / "cat").mkdir(exist_ok=True)
    (DATA / "models.json").write_text(json.dumps({"models": [
        {"model_id": m, "name": n, "provider": "", "weight": 1, "web_search": True}
        for m, n in MODELS]}, ensure_ascii=False), "utf-8")
    cats = []
    for key, (name, brands) in CATS.items():
        cats.append({"key": key, "name_ko": name, "name_en": key, "level": 1,
                     "geo_mode": "country", "questions": random.randint(4, 20),
                     "brands": len(brands)})
        base = sorted(((b, random.random() ** 0.6) for b in brands), key=lambda x: -x[1])
        rankings = [{"id": f"e{i}", "slug": f"{key}-{i}", "name": b, "rank": i + 1,
                     "score": round(s * 100, 1),
                     "previous_rank": max(1, i + 1 + random.choice([-2, -1, 0, 0, 1, 2]))}
                    for i, (b, s) in enumerate(base)]
        rows = []
        for i, (b, s) in enumerate(base):
            cells = []
            for mid, _ in MODELS:
                trials = 24
                bias = random.choice([0.2, 1, 1, 1, 1.8])
                p = min(0.97, max(0.0, s * bias + random.uniform(-0.15, 0.15)))
                cells.append({"model_id": mid, "trials": trials,
                              "mentions": round(trials * p)})
            t = sum(c["trials"] for c in cells)
            m = sum(c["mentions"] for c in cells)
            rows.append({"id": f"e{i}", "slug": f"{key}-{i}", "name": b, "rank": i + 1,
                         "pinned": False, "cells": cells,
                         "total": {"trials": t, "mentions": m}})
        cat = {"key": key, "name_ko": name, "name_en": key, "level": 1, "geo_mode": "country"}
        (DATA / "cat" / f"{key}.json").write_text(json.dumps({
            "rankings": {"category": cat, "week_start": "2026-12-14",
                         "previous_week": "2026-12-07", "rankings": rankings},
            "matrix": {"category": cat,
                       "window": {"from_week": "2026-11-23", "to_week": "2026-12-14"},
                       "surfaces": [{"model_id": m, "name": n, "role": "scored", "weight": 1}
                                    for m, n in MODELS],
                       "rows": rows}}, ensure_ascii=False), "utf-8")
    (DATA / "categories.json").write_text(json.dumps({"categories": cats}, ensure_ascii=False), "utf-8")
    (DATA / "MOCK").write_text("이 데이터는 개발용 가짜 데이터입니다.\n", "utf-8")
    print("mock data:", len(cats), "categories")


if __name__ == "__main__":
    main()
