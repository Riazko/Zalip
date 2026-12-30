"""Check both saved MP4s using Blender's Video Sequence Editor in a clean session."""
import bpy
import json
import sys
import hashlib
from pathlib import Path
from array import array

root = Path(__file__).resolve().parents[2]
work = root / 'work' / 'vse'
work.mkdir(exist_ok=True, parents=True)
report = {'blender': bpy.app.version_string, 'avcodec': bpy.app.ffmpeg.avcodec_version_string,
          'project': [1080, 1920], 'fps': 30, 'clips': []}
scene = bpy.context.scene
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920
scene.render.resolution_percentage = 100
scene.render.fps = 30
scene.render.fps_base = 1
scene.render.use_sequencer = True
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.compression = 12
editor = scene.sequence_editor_create()
flow = '--flow' in sys.argv
if flow:
    manifest = json.loads((root / 'work' / 'export.json').read_text(encoding='utf-8'))
for name, seconds in ([('ready',30),('custom',43)] if flow else [('short',5),('long',43)]):
    if flow:
        path = root / 'work' / (name + '.mp4')
        assert hashlib.sha256(path.read_bytes()).hexdigest() == manifest[name]['sha256']
    else:
        path = root / 'outputs' / f'zalip-ring-flow-{seconds}s-1080x960.mp4'
        if not path.exists():
            path = root / 'samples' / path.name
    strip = editor.strips.new_movie('Ring', str(path), 1, 1, fit_method='ORIGINAL')
    strip.transform.offset_y = -480
    dims = [strip.elements[0].orig_width, strip.elements[0].orig_height]
    assert dims == [1080, 960], dims
    assert (strip.transform.scale_x, strip.transform.scale_y) == (1, 1)
    assert strip.frame_duration == seconds * 30 and abs(strip.fps - 30) < .001
    clip = {'seconds': seconds, 'size': dims, 'frames': strip.frame_duration, 'fps': strip.fps,
            'scale': 1, 'offset_y': strip.transform.offset_y, 'checks': []}
    report['clips'].append(clip)
    if flow:
        clip.update(name=name, sha256=manifest[name]['sha256'])
    for i in [0, seconds*15, seconds*30-1]:
        scene.frame_set(i+1)
        file = work / f'{seconds}s-{i}.png'
        scene.render.filepath = str(file)
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(str(file), check_existing=False)
        pixels = array('f', [0]) * (1080*1920*4)
        im.pixels.foreach_get(pixels)
        # Blender rows begin at the bottom. Only the lower half may contain the circle.
        indices = [p//4 for p in range(0,len(pixels),4)
                   if pixels[p] > .14 or pixels[p+1] > .14 or pixels[p+2] > .14]
        assert len(indices) > 40000 and max(indices) < 1080*960
        xx = [k % 1080 for k in indices]
        bbox = [min(xx), 1919-max(indices)//1080, max(xx), 1919-min(indices)//1080]
        print('Clip', seconds, i, bbox, len(indices), flush=True)
        assert max(abs(p-q) for p,q in zip(bbox, (125,1059,954,1888))) <= 4
        clip['checks'].append({'frame':i, 'litPixels':len(indices),'bbox':bbox})
        bpy.data.images.remove(im)
    editor.strips.remove(strip)
result = 'blender-flow.json' if flow else 'blender.json'
(root / 'reports' / result).write_text(json.dumps(report,indent=2)+'\n', encoding='utf-8')
print('VSE OK')
