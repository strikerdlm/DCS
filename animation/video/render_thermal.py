"""Produce the narrated paired-surface film from the native Blender camera."""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
VIDEO = ROOT / "video"
MASTER = ROOT / "blender/armstrong-blood.blend"
OUT = ROOT / "public/films"
SCRATCH = Path(os.environ.get("FILM_SCRATCH", ROOT / ".artifacts/film-2x")) / "thermal"
INK, MUTED, TEAL, COPPER = "#ecf4f3", "#9cb3b8", "#79d5cf", "#edb987"
FPS = 24


def digest(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()


def input_hashes():
    paths = [MASTER, ROOT / "model/profiles.json", ROOT / "model/index.ts",
             ROOT / "model/armstrong.ts", VIDEO / "armstrong-frames.mjs",
             VIDEO / "native_thermal_poses.py", Path(__file__), VIDEO / "thermal-script.json",
             VIDEO / "narrate.ps1", VIDEO / "narrate.mjs", VIDEO / "production.mjs", VIDEO / "timing.json"]
    return {p.relative_to(ROOT).as_posix(): digest(p.read_bytes()) for p in sorted(paths)}


def pose_references(frames):
    # The native subject, comparator and studio are static apart from the two
    # liquid shapes and their registered profiles. Identical poses share pixels.
    first = {}
    refs = []
    for row in frames:
        key = tuple(row[case]["relief"] for case in ("warm", "cool"))
        refs.append(first.setdefault(key, row["frame"]))
    return refs


@lru_cache(maxsize=None)
def font(size, weight="regular"):
    filename = {"regular":"segoeui.ttf", "bold":"segoeuib.ttf", "mono":"consola.ttf"}[weight]
    return ImageFont.truetype(str(Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts" / filename), size)


def compose(pose, state, data, i, caption):
    frame = Image.new("RGB", (1600, 900), "#0a1921")
    d = ImageDraw.Draw(frame)

    def text(x, y, label, size, color=INK, weight="regular", anchor="lt"):
        d.text((x, y), label, font=font(size, weight), fill=color, anchor=anchor)

    text(30, 16, "STRATA   /   AEROSPACE PHYSIOLOGY", 15, TEAL, "mono")
    text(30, 43, "The Armstrong line", 38, INK, "bold")
    text(435, 55, "Two exposed whole-blood samples", 22, MUTED)
    text(1568, 55, f"{i//FPS:02}s   {i%FPS:02}f", 18, MUTED, "mono", "rt")
    # Preserve the entire native camera, including the calibrated profile axes.
    frame.paste(pose, (24, 107))
    sx = 1240
    d.rounded_rectangle((1223, 107, 1576, 770), radius=12, fill="#122932")
    text(sx, 131, "ONE CHAMBER  /  BOTH SAMPLES", 16, TEAL, "mono")
    text(sx, 170, f"{state['altitudeFt']:,.0f} ft", 38, INK, "bold")
    text(sx, 223, f"{state['pressureKpa']:.3f} kPa absolute", 22)
    for j,(key, label, color) in enumerate([("warm","LEFT  /  HELD",COPPER),("cool","RIGHT  /  COOLING CASE",TEAL)]):
        s = state[key]
        y = 278 + j*118
        d.line((sx, y-15, 1554, y-15), fill="#37525b")
        text(sx, y, label, 15, color, "mono")
        text(sx, y+28, f"{s['temperatureC']:.2f} °C", 28, INK, "bold")
        text(1553, y+34, f"{s['marginKpa']*1000:+,.0f} Pa", 20, color, "mono", "rt")
        text(sx, y+74, f"Equilibrium  {s['referenceKpa']:.3f} kPa", 17, MUTED)
    text(sx, 517, "Margin = equilibrium − ambient", 18, MUTED)
    text(sx, 558, "SHARED PRESSURE TRACE", 15, TEAL, "mono")
    x0,x1,y0,y1 = sx+3,1552,592,665
    low,high = data[-1]["pressureKpa"],data[0]["pressureKpa"]
    begin,end = data[0]["minute"],data[-1]["minute"]

    def xy(row):
        return (x0 + (x1-x0)*(row["minute"]-begin)/(end-begin),
                y1 - (y1-y0)*(row["pressureKpa"]-low)/(high-low))

    arrival = data[144+144]
    d.line((x0,y1,x1,y1), fill="#426069")
    d.line([xy(data[0]),xy(arrival),xy(data[-1])], fill="#627982", width=2)
    dot = xy(state)
    line = [xy(data[0])]
    if i >= 288:
        line.append(xy(arrival))
    d.line(line+[dot], fill=TEAL, width=3)
    d.ellipse((dot[0]-4,dot[1]-4,dot[0]+4,dot[1]+4), fill="white")
    text(x0, y1+11, "0 s", 15, MUTED, "mono")
    text(x1, y1+11, "60 s", 15, MUTED, "mono", "rt")
    clock = ((state["minute"]-begin)*60 if i < 288 else state["secondsSinceArrival"])
    text(sx, 724, ("Ascent   " if i < 288 else "Plateau   ")+f"{clock:.3f} s", 20)
    d.line((24,797,1576,797), fill="#37525b")
    text(30, 811, caption, 24)
    text(30, 864, "Author: Dr Diego Malpica - Aerospace Medicine", 16, MUTED)
    text(1570, 864, "NISTIR 5078, TABLE 1   ·   PRESCRIBED SURFACE TEMPERATURE", 15, MUTED, "mono", "rt")
    return frame


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blender", default=os.environ.get("BLENDER_PATH") or shutil.which("blender")
                        or "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe")
    args = parser.parse_args()
    inputs = input_hashes()
    track = json.loads(subprocess.check_output(["node", str(VIDEO/"armstrong-frames.mjs")]))
    if track["fps"] != FPS or len(track["overview"]) != 144 or len(track["frames"]) != 288:
        raise ValueError("Unexpected extreme-profile film timeline")
    native_script = VIDEO/"native_thermal_poses.py"
    native_frames = track["frames"]
    refs = pose_references(native_frames)
    version = subprocess.check_output([args.blender, "--version"], text=True, encoding="utf-8").splitlines()[0]
    revision = digest(json_bytes([inputs["blender/armstrong-blood.blend"],inputs["video/native_thermal_poses.py"],
                                  version, native_frames]))
    folder = SCRATCH / ("native-" + revision[:16])
    folder.mkdir(parents=True, exist_ok=True)
    poses = sorted(set(refs))
    (folder/"poses.json").write_bytes(json_bytes(poses))
    for index in poses:
        existing = folder/f"pose-{index:03}.png"
        if existing.exists():
            with Image.open(existing) as img:
                img.verify()
    with (folder/"blender.log").open("w", encoding="utf-8") as log:
        print(f"{version}: rendering {len(poses)} distinct poses in {folder}", flush=True)
        subprocess.run([args.blender, "-b", str(MASTER), "--python-exit-code", "1",
                        "-P", str(native_script), "--", str(folder)], stdout=log, stderr=subprocess.STDOUT, check=True)
    data = track["overview"] + native_frames
    indices = [refs[0]]*len(track["overview"]) + refs
    script = json.loads((VIDEO/"thermal-script.json").read_text(encoding="utf-8"))
    captions = [ch["cues"][0] for ch in script]
    vtt = ["WEBVTT",""]
    meta = [";FFMETADATA1","title=The Armstrong line — paired blood surfaces","artist=Dr Diego Malpica - Aerospace Medicine",
            "copyright=Original chamber model and film CC BY 4.0"]
    for j,ch in enumerate(script):
        vtt += [f"00:00:{j*6:02}.000 --> 00:00:{(j+1)*6:02}.000", captions[j], ""]
        meta += ["[CHAPTER]","TIMEBASE=1/1000",f"START={j*6000}",f"END={(j+1)*6000}","title="+ch["title"]]
    side = folder/"armstrong-thermal.vtt"
    side.write_text("\n".join(vtt),encoding="utf-8",newline="\n")
    (folder/"credits.ffmeta").write_text("\n".join(meta)+"\n",encoding="utf-8",newline="\n")
    audio = SCRATCH/"narration.wav"
    speech = json.loads((SCRATCH/"speech.json").read_text(encoding="utf-8"))
    if speech["duration"] != 18 or speech["cueCount"] != 3:
        raise ValueError("Run node video/narrate.mjs --thermal")
    output = folder/"armstrong-thermal.mp4"
    command = ["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s","1600x900","-r","24",
               "-i","pipe:0","-i",str(audio),"-i",str(side),"-f","ffmetadata","-i",str(folder/"credits.ffmeta"),
               "-map","0:v","-map","1:a","-map","2:s","-map_metadata","3","-map_chapters","3","-c:v","libx264",
               "-threads","4","-crf","18","-preset","veryfast","-pix_fmt","yuv420p","-c:a","aac","-b:a","80k",
               "-metadata:s:a:0","language=eng","-c:s","mov_text","-metadata:s:s:0","language=eng","-movflags","+faststart",str(output)]
    encoder = subprocess.Popen(command, stdin=subprocess.PIPE)
    try:
        last = None
        for i,(row,index) in enumerate(zip(data,indices,strict=True)):
            if index != last:
                with Image.open(folder/f"pose-{index:03}.png") as source:
                    pose = source.convert("RGB").resize((1184,666), Image.Resampling.LANCZOS)
                last = index
            encoder.stdin.write(compose(pose,row,data,i,captions[i//144]).tobytes())
    finally:
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("FFmpeg encoding failed")
    if input_hashes() != inputs:
        raise RuntimeError("A native film input changed during rendering")
    for asset in [output,side]:
        partial = OUT/(asset.name+".partial")
        shutil.copyfile(asset,partial)
        partial.replace(OUT/asset.name)
    receipt = {"files":inputs, "revision":digest(json_bytes(inputs)), "blender":version,
               "nativeFrameCount":len(native_frames),"uniqueNativeCameraPoses":len(poses),"exposureTraceSha256":digest(json_bytes(track)),
               "narration":{**speech,"pcmSha256":digest(audio.read_bytes())}}
    (ROOT/"qa/thermal-film-inputs.json").write_text(json.dumps(receipt,indent=2,ensure_ascii=False)+"\n",encoding="utf-8",newline="\n")
    print(output.name, digest(output.read_bytes()), flush=True)


if __name__ == "__main__":
    main()
