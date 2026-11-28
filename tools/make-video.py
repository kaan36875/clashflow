# Assembles the demo video from screen recordings, AI narration and music (run: python tools/make-video.py).
# Inputs in video-src/ (git-ignored): scene-*.mp4, narration-1..8.mp3, music.mp3. Output: video-src/build/clashflow-demo.mp4
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importlib import import_module

assets = import_module("marketplace-assets")

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "video-src"
OUT = SRC / "build"
OUT.mkdir(exist_ok=True)
FFMPEG = "C:/ffmpeg/bin/ffmpeg.exe"
FFPROBE = "C:/ffmpeg/bin/ffprobe.exe"
W, H, FPS = 1920, 1080, 30
# Recordings are full-screen 1920x1080: drop the browser tab/bookmark bars, the taskbar and the Jira sidebar, keep 16:9.
CROP = "crop=1636:920:284:120"
NARRATION_DELAY = 0.5
TAIL = 0.8


def duration(path: Path) -> float:
    out = subprocess.run([FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True).stdout
    return float(out.strip())


def card(name: str, title: str, subtitle: str, lines: list[str], footer: str = "") -> Path:
    img = Image.new("RGB", (W, H), (233, 242, 255))
    d = ImageDraw.Draw(img)
    ic = assets.icon(150, True)
    img.paste(ic, (160, 170), ic)
    d.text((160, 360), title, font=assets.font(True, 96), fill=assets.TEXT)
    d.text((160, 480), subtitle, font=assets.font(False, 48), fill=assets.SUBTLE)
    for i, line in enumerate(lines):
        y = 600 + i * 72
        d.ellipse([164, y + 18, 184, y + 38], fill=assets.BLUE)
        d.text((210, y), line, font=assets.font(False, 40), fill=assets.TEXT)
    if footer:
        d.text((160, H - 110), footer, font=assets.font(False, 30), fill=assets.SUBTLE)
    path = OUT / f"{name}.png"
    img.save(path)
    return path


def make_cards() -> dict[str, Path]:
    return {
        "title": card("card-title", "Clashflow", "BCF coordination for Jira", [],
                      "Codegeist 2026 · Atlassian Forge"),
        "pain": card("card-pain", "Coordination today", "BCF files end up as just another attachment", [
            "Clash screenshots pasted into slides",
            "Issue lists in Excel",
            "\u201cWho has this clash?\u201d",
        ]),
        "close": card("card-close", "Clashflow", "BIM coordination, tracked in Jira", [
            "Built entirely on Forge · Runs on Atlassian",
            "BCF parsed in the browser · no data leaves your site",
            "Jira issues · Rovo agent · Confluence reports",
            "Open source (MIT) · github.com/kaan36875/clashflow",
        ], "Synthetic demo data · AI voice-over"),
    }


def build_scene(n: int, segments: list[tuple], narration: Path) -> Path:
    """segments: ("img", png, seconds) or ("vid", file, start, end, speed)."""
    args: list[str] = [FFMPEG, "-v", "error", "-y"]
    parts: list[str] = []
    video_len = 0.0
    for i, seg in enumerate(segments):
        if seg[0] == "img":
            _, png, secs = seg
            args += ["-loop", "1", "-framerate", str(FPS), "-t", f"{secs}", "-i", str(png)]
            parts.append(f"[{i}:v]scale={W}:{H},fps={FPS},setsar=1,format=yuv420p[v{i}]")
            video_len += secs
        else:
            _, f, start, end, speed = seg
            args += ["-i", str(SRC / f)]
            parts.append(f"[{i}:v]trim={start}:{end},setpts=(PTS-STARTPTS)/{speed},{CROP},scale={W}:{H}:flags=lanczos,"
                         f"fps={FPS},setsar=1,format=yuv420p[v{i}]")
            video_len += (end - start) / speed
    k = len(segments)
    args += ["-i", str(narration)]
    total = max(video_len, NARRATION_DELAY + duration(narration) + TAIL)
    ms = int(NARRATION_DELAY * 1000)
    concat = "".join(f"[v{i}]" for i in range(k))
    parts.append(f"{concat}concat=n={k}:v=1:a=0,tpad=stop_mode=clone:stop_duration={total},trim=0:{total:.3f},"
                 f"setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.3[v]")
    parts.append(f"[{k}:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay={ms}|{ms},apad,atrim=0:{total:.3f}[a]")
    out = OUT / f"part-{n}.mp4"
    args += ["-filter_complex", ";".join(parts), "-map", "[v]", "-map", "[a]",
             "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS),
             "-c:a", "aac", "-b:a", "192k", "-ar", "48000", str(out)]
    subprocess.run(args, check=True)
    print(f"part {n}: {total:.1f} s (video {video_len:.1f} s)")
    return out


def main() -> None:
    c = make_cards()
    narr = {i: SRC / f"narration-{i}.mp3" for i in range(1, 9)}
    scenes = {
        1: [("img", c["title"], 5.0), ("img", c["pain"], 13.5)],
        2: [("vid", "scene-2.mp4", 0.5, 14.2, 1)],
        3: [("vid", "scene-3.mp4", 1.0, 18.5, 1), ("vid", "scene-3.mp4", 19.0, 20.5, 1),
            ("vid", "scene-3.mp4", 73.5, 78.3, 1)],
        4: [("vid", "scene-4.1.mp4", 3.0, 8.6, 1), ("vid", "scene-4.2.mp4", 0.0, 23.5, 1.4)],
        5: [("vid", "scene-5.mp4", 4.0, 25.0, 1.3), ("vid", "scene-5.mp4", 25.0, 38.6, 1),
            ("vid", "scene-5.mp4", 39.0, 40.5, 1), ("vid", "scene-5.mp4", 61.8, 64.3, 1),
            ("vid", "scene-7.mp4", 0.0, 2.5, 1)],
        6: [("vid", "scene-6.mp4", 3.0, 9.5, 1), ("vid", "scene-6.mp4", 12.5, 35.5, 1.3),
            ("vid", "scene-6.mp4", 35.5, 38.0, 1), ("vid", "scene-6.mp4", 41.0, 59.5, 1.3),
            ("vid", "scene-6.mp4", 60.0, 68.0, 1), ("vid", "scene-6.mp4", 72.0, 79.5, 1),
            ("vid", "scene-6.mp4", 79.5, 99.8, 1.5)],
        7: [("vid", "scene-7.mp4", 2.5, 8.5, 1), ("vid", "scene-7.mp4", 21.5, 26.0, 1),
            ("vid", "scene-7.mp4", 37.5, 50.0, 1)],
        8: [("img", c["close"], 12.0)],
    }
    parts = [build_scene(n, segs, narr[n]) for n, segs in scenes.items()]
    listing = OUT / "parts.txt"
    listing.write_text("".join(f"file '{p.as_posix()}'\n" for p in parts), encoding="utf-8")
    joined = OUT / "joined.mp4"
    subprocess.run([FFMPEG, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy", str(joined)],
                   check=True)
    total = duration(joined)
    final = OUT / "clashflow-demo.mp4"
    mix = (f"[1:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:{total:.3f},volume=0.12,"
           f"afade=t=in:d=2,afade=t=out:st={total - 3:.3f}:d=3[m];"
           f"[0:a][m]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo[a];"
           f"[0:v]fade=t=out:st={total - 1:.3f}:d=1[v]")
    subprocess.run([FFMPEG, "-v", "error", "-y", "-i", str(joined), "-stream_loop", "-1", "-i", str(SRC / "music.mp3"),
                    "-filter_complex", mix, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18",
                    "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart", str(final)], check=True)
    print(f"{final} ({total:.1f} s)")


if __name__ == "__main__":
    main()
