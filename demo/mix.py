"""시연 영상에 내레이션과 배경음악을 입힌다 (ffmpeg).

쓰기: python3 demo/mix.py demo/out/녹화.webm demo/out/cues.json demo/demo.mp4

- cues.json 은 demo/record.js 가 적는다: {"trim": 앞에서 잘라 낼 초, "cues": [{"id": "n01", "at": 녹화 시작부터의 초}, ...]}
- 문장마다 demo/audio/<id>.mp3 를 그 시각에 놓는다. 문장과 길이는 demo/audio/narration.json
- 배경음악 demo/audio/music.mp3 는 말소리가 나오는 동안 저절로 작아지고(sidechaincompress), 처음과 끝은 서서히 켜고 끈다
- cues.json 의 sounds({"file", "at", "sec"})는 사이트가 내는 소리 그대로다: record.js 가 화면의 '10년 듣기'와 같은 기록표로 만든 파일(Hear.render)을
  단추를 누른 시각에 그 길이만큼 놓는다. 그동안은 말소리처럼 음악이 작아진다
- 다 섞은 소리는 조금 키우고(GAIN_DB) 최고 크기를 넘지 않게 누른다(alimiter)
- 함께 만드는 것: 목소리만 담은 demo/voice.mp3 (말이 맞게 들어갔는지 확인용), 자막 demo/demo.ko.srt
- 내레이션은 ElevenLabs 의 AI 음성, 음악은 Suno 로 만든 연주곡이다 (README 의 AI 사용 내역)
"""
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
AUDIO = HERE / "audio"
BED_DB = -9.0      # 말이 없을 때 음악 크기
GAIN_DB = 3.0      # 다 섞은 뒤 전체 크기 (유튜브 기준인 -14 LUFS 가까이로)
LIMIT = 0.89       # 넘지 않을 최고 크기 (약 -1 dB)
SOUND_DB = 2.5     # 사이트가 내는 소리(10년 듣기)를 말소리 크기에 맞춰 키우는 양
FADE_OUT = 3.0     # 끝에서 음악을 끄는 시간(초)


def seconds(path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True).stdout
    return float(out.strip())


def stamp(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def plan(spec: dict, lines: dict, have) -> list:
    """문장을 놓을 자리: [(id, 시작 초)]. 앞을 잘라 낸 만큼 당기고, 파일이 없는 문장은 뺀다."""
    trim = max(0.0, float(spec.get("trim", 0)))
    return [(c["id"], round(max(0.0, c["at"] - trim), 3)) for c in spec.get("cues", []) if c["id"] in lines and have(c["id"])]


def sounds_of(spec: dict, folder: Path) -> list:
    """사이트가 낸 소리를 놓을 자리: [(파일, 시작 초, 길이 초)]. 앞을 잘라 낸 만큼 당기고, 파일이 없으면 뺀다."""
    trim = max(0.0, float(spec.get("trim", 0)))
    return [(folder / s["file"], round(max(0.0, s["at"] - trim), 3), float(s["sec"]))
            for s in spec.get("sounds", []) if (folder / s["file"]).exists() and float(s.get("sec", 0)) > 0]


def srt(cues: list, lines: dict) -> str:
    """자막: 문장이 시작한 때부터 그 길이만큼. 다음 문장과 겹치면 다음 문장 앞에서 끊는다."""
    out = []
    for i, (cid, at) in enumerate(cues):
        end = at + lines[cid]["sec"]
        if i + 1 < len(cues):
            end = min(end, cues[i + 1][1] - 0.05)
        out.append(f"{i + 1}\n{stamp(at)} --> {stamp(max(end, at + 0.5))}\n{lines[cid]['text']}\n")
    return "\n".join(out)


def main(video: str, cues_path: str, out: str) -> None:
    spec = json.loads(Path(cues_path).read_text(encoding="utf-8"))
    lines = {n["id"]: n for n in json.loads((AUDIO / "narration.json").read_text(encoding="utf-8"))}
    cues = plan(spec, lines, lambda cid: (AUDIO / f"{cid}.mp3").exists())
    fx = sounds_of(spec, Path(cues_path).parent)
    trim = max(0.0, float(spec.get("trim", 0)))
    total = seconds(video) - trim
    music = AUDIO / "music.mp3"

    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{trim:.3f}", "-i", video]
    for cid, _ in cues:
        cmd += ["-i", str(AUDIO / f"{cid}.mp3")]
    for path, _, _ in fx:
        cmd += ["-i", str(path)]
    if music.exists():
        cmd += ["-stream_loop", "-1", "-i", str(music)]

    graph = [f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={int(at * 1000)}:all=1[c{i}]" for i, (_, at) in enumerate(cues, start=1)]
    # 사이트가 낸 소리: 누른 시각부터 멈춘 시각까지만, 끝은 짧게 줄여 끊는다
    graph += [f"[{i}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{sec:.3f},afade=t=out:st={max(0.0, sec - 0.15):.3f}:d=0.15,"
              f"volume={SOUND_DB}dB,adelay={int(at * 1000)}:all=1[c{i}]" for i, (_, at, sec) in enumerate(fx, start=len(cues) + 1)]
    n_in = len(cues) + len(fx)
    ins = "".join(f"[c{i}]" for i in range(1, n_in + 1))
    if n_in:
        graph.append(f"{ins}amix=inputs={n_in}:normalize=0:dropout_transition=0,apad=whole_dur={total:.3f},atrim=0:{total:.3f},asplit=3[say][key][solo]")
    else:
        graph.append(f"anullsrc=r=48000:cl=stereo,atrim=0:{total:.3f},asplit=3[say][key][solo]")
    if music.exists():
        m = n_in + 1
        graph.append(f"[{m}:a]aresample=48000,atrim=0:{total:.3f},volume={BED_DB}dB,afade=t=in:d=1.2,afade=t=out:st={max(0.0, total - FADE_OUT):.3f}:d={FADE_OUT}[bed]")
        graph.append("[bed][key]sidechaincompress=threshold=0.03:ratio=9:attack=120:release=700:knee=4[duck]")
        graph.append(f"[duck][say]amix=inputs=2:normalize=0,volume={GAIN_DB}dB,alimiter=limit={LIMIT}:level=false[mix]")
    else:
        graph.append("[key]anullsink")
        graph.append(f"[say]volume={GAIN_DB}dB,alimiter=limit={LIMIT}:level=false[mix]")

    cmd += ["-filter_complex", ";".join(graph),
            "-map", "0:v", "-map", "[mix]", "-t", f"{total:.3f}", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20",
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out,
            "-map", "[solo]", "-t", f"{total:.3f}", "-c:a", "libmp3lame", "-b:a", "96k", str(Path(out).with_name("voice.mp3"))]
    subprocess.run(cmd, check=True)
    Path(out).with_suffix(".ko.srt").write_text(srt(cues, lines), encoding="utf-8")
    print(f"{out}: {total:.1f}초, 문장 {len(cues)}개, 사이트 소리 {len(fx)}개, 음악 {'있음' if music.exists() else '없음'}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
