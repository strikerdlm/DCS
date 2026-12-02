"""Run inside Blender. Render the actual animated master at each distinct liquid pose."""
import json
import sys
from pathlib import Path

import bpy

folder = Path(sys.argv[sys.argv.index("--") + 1])
frames = json.loads((folder / "poses.json").read_text(encoding="utf-8"))
scene = bpy.context.scene
if (scene.frame_start, scene.frame_end, scene.render.fps) != (0, 287, 24):
    raise ValueError("The Blender master has a different exposure timeline")
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.use_file_extension = True
scene.render.use_persistent_data = True
for i, frame in enumerate(frames):
    output = folder / f"pose-{frame:03}.png"
    if output.exists():
        continue
    scene.frame_set(frame)
    temp = output.with_suffix(".partial.png")
    scene.render.filepath = str(temp)
    bpy.ops.render.render(write_still=True)
    temp.replace(output)
    print(f"Native liquid pose {i+1}/{len(frames)} · frame {frame}", flush=True)
