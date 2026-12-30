"""휴대폰 실측(docs/screens/mobile-check.json)을 사람이 읽는 배치도 docs/phone.md 로 옮긴다.

그림 파일을 열지 않아도 휴대폰 화면이 위에서부터 어떻게 놓이는지(자리, 높이, 간격, 여백, 글꼴, 색, 적힌 글)를
글로 확인할 수 있게 하려는 것. 숫자는 모두 demo/mobile_check.js 가 실제 사이트를 360×740 으로 열어 잰 값이고,
이 스크립트는 옮겨 적기만 한다.

    python scripts/phone_doc.py [docs/screens/mobile-check.json] [docs/phone.md]
"""
import datetime
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
KST = datetime.timezone(datetime.timedelta(hours=9))

# 배치를 정한 CSS: (설명, 그 줄에 들어 있는 글자). 줄 번호는 실행할 때 찾아 적는다
CSS_RULES = [
    ("색과 글꼴", "--paper:#f4f1e8"),
    ("글꼴 두 가지", '--serif:"Noto Serif KR"'),
    ("휴대폰(600px 아래) 치수", "@media (max-width:600px){"),
    ("휴대폰 치수 값", ":root{--body:15px"),
    ("넓은 화면(900px 위) 2단", "@media (min-width:900px){"),
    ("좌우 여백 20px", "main,.mast,.folio,footer{"),
    ("제호 아래 겹줄", ".mast{display:flex"),
    ("첫 화면의 두 귀(왼쪽, 오른쪽 같은 너비)", ".ears{display:grid"),
    ("아래 구획의 열 번의 겨울 듣기 줄(한 단: AI 답, 주말 고르기, 결론 한 줄, 동그라미, 단추)", ".hearline.tw{display:grid"),
    ("해마다의 동그라미 열 개와 올해(11칸, 칸마다 높이 44px)", ".twl{display:grid"),
    ("기록 구획의 맞대기(세 칸: 왼쪽 이름, 날 수, 오른쪽 이름)", ".hearline.duo{display:grid"),
    ("맞대기 기록표: 좋은 날만 진하게", ".dg .r,.dg .w"),
    ("붙여 넣기 구획(머리글 바로 아래)", ".paste{padding"),
    ("붙여 넣기 칸", ".paste textarea{display:block"),
    ("근거의 큰 숫자", ".facts dt{font"),
    ("접어 둔 구획의 제목 줄", "details.fold>summary{display:grid"),
    ("펼치기 표시", 'details.fold>summary::after{content:"펼치기"'),
    ("접어 둔 구획을 차례처럼 한 줄씩(PC 두 단)", ".folds{display:grid"),
    ("두 귀에 그린 10년 날씨 악보", ".score{display:block"),
    ("AI와 나의 이중주: 옅은 음은 왼쪽 귀(AI), 진한 음은 오른쪽 귀(나)", ".bst{position:relative"),
    ("휴대폰에서는 한 단", "@media (max-width:600px){.folds{"),
]


def css_lines(css_text):
    """CSS_RULES 의 줄을 찾아 [(설명, 줄 번호, 그 줄)]."""
    out = []
    lines = css_text.splitlines()
    for label, needle in CSS_RULES:
        for no, line in enumerate(lines, 1):
            if needle in line:
                text = line.strip()
                out.append((label, no, text if len(text) <= 230 else text[:230] + "…"))
                break
    return out


def gaps(blocks):
    """구획마다 바로 위 구획의 아래 끝에서 얼마나 떨어져 있는지(px). 첫 구획은 화면 위에서."""
    out, prev_bottom = [], 0
    for b in blocks:
        out.append(b["top"] - prev_bottom)
        prev_bottom = b["top"] + b["height"]
    return out


def diagram(blocks, view_h):
    """첫 화면을 위에서 아래로 한 줄에 한 구획씩. 첫 화면 끝(view_h)에 선을 긋는다."""
    rows, cut = ["     0px ┬ 화면 맨 위"], False
    for b in blocks:
        if not cut and b["top"] >= view_h:
            rows.append(f"{view_h:>6}px ┴ 여기까지가 스크롤 없이 보이는 첫 화면")
            cut = True
        mark = "│" if not cut else "┆"
        rows.append(f"{b['top']:>6}px {mark} {b['block']} (높이 {b['height']}px, 아래 끝 {b['top'] + b['height']}px)")
    if not cut:
        rows.append(f"{view_h:>6}px ┴ 여기까지가 스크롤 없이 보이는 첫 화면")
    return "\n".join(rows)


def cell(text):
    return str(text).replace("|", "\\|").replace("\n", " ")


def render(report, css_text, screens="screens"):
    fs = report["first_screen"]
    w, h = (int(v) for v in fs["viewport"].split("×"))
    blocks = sorted(fs["blocks"], key=lambda b: (b["top"], b["left"]))
    row_end = fs.get("reply_row_bottom_px")   # 접은 줄 안의 칸과 구획은 펼쳤을 때의 자리라, 처음 연 화면의 배치도에는 넣지 않는다
    if row_end:
        blocks = [b for b in blocks if b["top"] + b["height"] <= row_end]
    when = datetime.datetime.fromisoformat(report["checked_at"].replace("Z", "+00:00")).astimezone(KST)
    ds = report["design_summary"]
    out = [
        "# 휴대폰 화면 배치도 (360×740 실측)",
        "",
        f"실제 배포 사이트를 휴대폰 크기({fs['viewport']}, Chromium)로 열어 `demo/mobile_check.js`가 잰 값을 옮긴 글입니다. "
        f"잰 때는 {when:%Y-%m-%d %H:%M} KST이고, 이 파일은 `scripts/phone_doc.py`가 "
        f"[mobile-check.json]({screens}/mobile-check.json)에서 만들었습니다. "
        f"같은 화면의 그림은 [mobile-home.png]({screens}/mobile-home.png)(390×844), "
        f"붙여 넣은 뒤는 [mobile-paste.png]({screens}/mobile-paste.png)입니다.",
        "",
        "## 첫 화면: 스크롤하기 전에 보이는 것",
        "",
        "```",
        diagram(blocks, h),
        "```",
        "",
    ]
    use = fs.get("listen_and_buttons_without_scrolling", fs.get("buttons_and_sample_without_scrolling"))
    hear_end = fs.get("listen_line_bottom_px")
    # 단추의 아래 끝은 위 배치도와 같은 셈(구획의 위치 + 높이)으로 적는다: 따로 반올림한 값은 1px 어긋날 수 있다
    go = next((b for b in blocks if "캡처 올리기" in b["block"]), None)
    go_end = go["top"] + go["height"] if go else fs.get("reply_row_bottom_px")
    if use is not None:
        out += [
            f"이름을 가리고 고르기(귀 두 칸, 단추는 듣기 하나)와 그 아래 접은 줄 '받은 AI 답에 갈 날짜 달기'(누르면 붙여 넣는 칸과 '캡처 올리기')는 스크롤 없이 통째로 {'보입니다' if use else '보이지 않습니다'}. "
            f"고르는 구획의 아래 끝이 위에서 {hear_end}px, 접은 줄의 아래 끝이 {go_end}px이고 화면 높이는 {h}px입니다. "
            "이 조건이 깨지면 실측 전체가 실패로 기록됩니다(`all_ok`).",
            "",
        ]
    ln = fs.get("length")
    if ln:
        out += [
            f"쪽 전체 길이는 처음 열었을 때 {ln['folded_px']:,}px로 화면 {ln['folded_screens']}장입니다. "
            f"구획 {len(ln['folds'])}개({', '.join('#' + x for x in ln['folds'])})를 제목과 한 줄 요약만 보이게 접어 두었기 때문이고, "
            f"모두 펼치면 {ln['all_open_px']:,}px입니다. 처음부터 펼쳐 둔 것은 이름을 가리고 고르기뿐이고, 붙여 넣는 칸(높이 {ln['box_height_px']}px)은 접은 줄 안에 있습니다. "
            f"접은 채로 본문에 보이는 글은 {ln['text_chars_folded']:,}자입니다.",
            "",
        ]
    out += [
        "| 구획 | 화면에 적힌 글 | 위에서 | 높이 | 위 구획과의 간격 | 왼쪽 여백 · 폭 | 글꼴 | 글자색 | 첫 화면 안 |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for b, gap in zip(blocks, gaps(blocks)):
        inside = "통째로" if b.get("whole_in_first_view") else ("윗부분" if b.get("in_first_view") else "아래(스크롤)")
        out.append(f"| {cell(b['block'])} | {cell(b.get('text', ''))} | {b['top']}px | {b['height']}px | {gap}px | "
                   f"{b['left']}px · {b['width']}px | {cell(b['font'])} | `{b['color']}` | {inside} |")
    facts = fs.get("facts", {})
    out += [
        "",
        f"화면 폭 {w}px에서 좌우 여백은 {facts.get('좌우 여백', '20px')}씩이고 글이 놓이는 폭은 "
        f"{max((b['width'] for b in blocks if b['left'] > 0), default=w)}px입니다. 받은 웹 글꼴: {facts.get('웹 글꼴(받은 것)', '')}.",
        "",
        "## 휴대폰과 PC에서 달라지는 것",
        "",
        "| 무엇 | 휴대폰 360px | PC 1280px |",
        "|---|---|---|",
    ]
    out += [f"| {cell(r['what'])} | {cell(r['phone_360'])} | {cell(r['pc_1280'])} |" for r in report.get("responsive", [])]
    if report.get("widths"):
        out += [
            "",
            "## 폭 여섯 가지에서 다섯 쪽씩 잰 것",
            "",
            "첫 화면, 채점표, 장소 쪽, 질문 쪽, 달 쪽을 폭마다 열어 잰 값입니다. 단추는 button, a.btn, summary 가운데 가장 낮은 것.",
            "",
            "| 폭 | 옆으로 넘침 | 가장 낮은 단추 | 가장 작은 글자 | 제호와 메뉴 | 첫 화면 듣기 단추 끝 |",
            "|---|---|---|---|---|---|",
        ]
        out += [f"| {w['width']}px | {w['overflow_px']}px | {w['lowest_button_px']}px | {w['smallest_text_px']}px | {cell(w.get('masthead', ''))} | "
                f"{w.get('listen_buttons_bottom_px')}px ({'스크롤 없이' if w.get('listen_buttons_without_scrolling') else '스크롤해야'}) |" for w in report["widths"]]
    out += [
        "",
        f"## {len(report['results'])}쪽을 모두 잰 결과",
        "",
        "| 쪽 | 가로 넘침 | 24px보다 작은 누르는 곳 | 12px보다 작은 글자 | 명암비 4.5:1 아래 | 가장 옅은 글자의 명암비 |",
        "|---|---|---|---|---|---|",
    ]
    for r in report["results"]:
        out.append(f"| {cell(r['page'])} | {r['overflow_px']}px | {len(r['targets_under_24px'])}곳 | {len(r['text_under_12px'])}곳 | "
                   f"{len(r['text_low_contrast'])}곳 | {r.get('measured', {}).get('lowest_text_contrast') or ''} |")
    out += [
        "",
        f"보이는 요소 {ds['elements']:,}개에서 그라데이션 {ds['gradients']}, 그림자 {ds['shadows']}, 흐림 효과 {ds['filters']}, "
        f"둥근 상자 {len(ds['rounded_boxes'])}, 왼쪽 색 띠 {len(ds['left_color_bands'])}, 이모지 {ds['emoji']}. "
        f"글꼴은 {', '.join(ds['fonts'])}. 글자색 {len(ds['text_colors'])}가지: {' '.join('`' + c + '`' for c in ds['text_colors'])}.",
        "",
        "## 이 배치를 정한 코드 (`static/style.css`)",
        "",
        "| 무엇 | 줄 | 그 줄 |",
        "|---|---|---|",
    ]
    out += [f"| {label} | `static/style.css:{no}` | `{cell(line)}` |" for label, no, line in css_lines(css_text)]
    out += [
        "",
        "첫 화면의 구획 순서는 `scripts/build.py`의 `index_page()`가 정합니다: 하는 일 한 줄(`section.lead`의 h1) 바로 아래에 "
        "이름을 가리고 고르기(`div#blind`: 규칙 한 줄, 왼쪽 귀와 오른쪽 귀 두 칸, 단추는 `▶ 눈 감고 두 곳 듣기` 하나, 고르면 그 자리에 AI 추천 수와 그대로·바꾸기 두 단추, 정하면 이름과 AI 답이 열림. 짝과 소리의 종류는 `scripts/blind.py`, 화면과 소리는 `static/blind.js`, 소리의 재료는 `static/sound.js`)와 센 것 한 줄(`p.bfact`) → 이름표 \"받은 AI 답이 있다면\"(줄 끝에 글 단추 '실제 AI 답으로 해 보기'), 글로 붙여 넣는 칸과 그 옆의 '캡처 올리기', 예시 한 줄, 이번 주 답에서 센 것 한 줄(부제)(`section.paste`) → 이번 주말 한 줄 → "
        "쪽 끝의 한 줄 `details#more`를 누르면 나오는 접어 둔 구획 여덟(`div.folds` 안의 `details.fold`: AI가 말한 풍경을 그 주말에 간 열 번의 종으로 듣는 줄(`p#hero`, `static/hear.js` `tenInit()`), 빨간 펜을 대 본 근거(`#why`: 큰 숫자 둘과 고친 답안지 그림), 두 주말 맞대어 듣기와 한 곳의 10년 기록표, 지난 판과 달라진 것, 이번 주 제철 소식, 2027년 연휴와 연차, 열두 달 여행 달력, 질문별로 보기. "
        "닫혀 있을 때는 제목만 괘선 사이에 한 줄씩(휴대폰 한 단·PC 두 단) 놓이고, 누르면 그 자리에서 쪽 너비로 펼쳐집니다). "
        "`scripts/check_site.py`는 이 순서가 바뀌거나 접어 둘 구획이 펼쳐진 채 나가면 배포를 멈춥니다.",
        "",
    ]
    return "\n".join(out)


def main(argv):
    src = pathlib.Path(argv[1]) if len(argv) > 1 else ROOT / "docs/screens/mobile-check.json"
    dst = pathlib.Path(argv[2]) if len(argv) > 2 else ROOT / "docs/phone.md"
    report = json.loads(src.read_text(encoding="utf-8"))
    css = (ROOT / "static/style.css").read_text(encoding="utf-8")
    dst.write_text(render(report, css), encoding="utf-8")
    print(f"{dst} ({len(report['first_screen']['blocks'])}구획, {len(report['results'])}쪽)")


if __name__ == "__main__":
    main(sys.argv)
