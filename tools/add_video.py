#!/usr/bin/env python3
"""Legg til et drone-/FPV-klipp på siden.

  python3 tools/add_video.py ~/Videos/DJI_0042.MP4 "Solnedgang over Nesodden" --place Nesodden --date 2026-11

Lager komprimert mp4 + webm + poster i v2/video/ og legger klippet øverst i
v2/video/videos.json. Deretter: git add v2/video && git commit && git push.
Krever ffmpeg og ffprobe.
"""
import argparse, json, re, subprocess, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "v2" / "video"
LIST = OUT / "videos.json"


def run(cmd):
    subprocess.run(cmd, check=True, stdin=subprocess.DEVNULL)


def slug(t):
    t = unicodedata.normalize("NFKD", t.lower().replace("æ", "ae").replace("ø", "o").replace("å", "a"))
    return re.sub(r"[^a-z0-9]+", "-", t.encode("ascii", "ignore").decode()).strip("-") or "klipp"


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("fil", help="videofilen fra dronen")
    a.add_argument("tittel")
    a.add_argument("--place", default="", help="sted (valgfritt)")
    a.add_argument("--date", default="", help="dato, f.eks. 2026-11 (valgfritt)")
    a.add_argument("--tag", default="FPV", help="liten merkelapp på bildet, f.eks. FPV eller DJI")
    a.add_argument("--height", type=int, default=720, help="maks høyde i px (720)")
    a.add_argument("--max-sec", type=float, default=0, help="klipp til de første N sekundene")
    a.add_argument("--start", type=float, default=0, help="start ved N sekunder")
    a.add_argument("--name", help="filnavn uten endelse (standard: laget av tittelen)")
    a = a.parse_args()

    src = Path(a.fil).expanduser()
    if not src.exists():
        sys.exit(f"Finner ikke {src}")
    name = a.name or slug(a.tittel)
    OUT.mkdir(parents=True, exist_ok=True)

    info = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height:stream_side_data=rotation:stream_tags=rotate",
        "-of", "json", str(src)], text=True)
    st = json.loads(info)["streams"][0]
    w, h = st["width"], st["height"]
    rot = 0
    for sd in st.get("side_data_list", []):
        rot = sd.get("rotation", rot)
    rot = int(st.get("tags", {}).get("rotate", rot))
    if abs(rot) % 180 == 90:
        w, h = h, w
    ar = round(w / h, 4)

    trim = []
    if a.start: trim += ["-ss", str(a.start)]
    if a.max_sec: trim += ["-t", str(a.max_sec)]
    vf = f"scale=-2:'min({a.height},ih)',fps=30,format=yuv420p"
    common = ["ffmpeg", "-y", "-loglevel", "error", *trim, "-i", str(src), "-an", "-vf", vf]
    print("Lager mp4 …")
    run(common + ["-c:v", "libx264", "-crf", "26", "-preset", "slow", "-movflags", "+faststart", str(OUT / f"{name}.mp4")])
    print("Lager webm …")
    run(common + ["-c:v", "libvpx-vp9", "-crf", "35", "-b:v", "0", "-row-mt", "1", str(OUT / f"{name}.webm")])
    print("Lager poster …")
    run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(a.start + 1), "-i", str(src), "-frames:v", "1",
         "-vf", f"scale=-2:'min({a.height},ih)'", "-q:v", "4", str(OUT / f"{name}.jpg")])

    clips = json.loads(LIST.read_text() or "[]") if LIST.exists() else []
    clips = [c for c in clips if c.get("file") != f"{name}.mp4"]
    clip = {"file": f"{name}.mp4", "title": a.tittel, "ar": ar}
    for k, v in (("place", a.place), ("date", a.date)):
        if v: clip[k] = v
    if a.tag != "FPV": clip["tag"] = a.tag
    clips.insert(0, clip)
    LIST.write_text(json.dumps(clips, ensure_ascii=False, indent=2) + "\n")

    for ext in ("mp4", "webm", "jpg"):
        f = OUT / f"{name}.{ext}"
        print(f"  {f.name}: {f.stat().st_size/1e6:.1f} MB")
    print("Ferdig. Neste: git add v2/video && git commit -m 'Nytt klipp' && git push")


main()
