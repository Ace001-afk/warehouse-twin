"""Joins the recorded frames and the soundtrack into one MP4 with Blender's video editor.
blender -b --factory-startup --python-exit-code 1 -P tools/film/encode.py -- <frames folder> <score.wav> <out.mp4> [fps]"""
import bpy, os, sys
src, wav, out, *more = sys.argv[sys.argv.index('--') + 1:]; fps = int(more[0]) if more else 30
F = sorted(f for f in os.listdir(src) if f.startswith('f') and f.endswith('.jpg')); assert [int(f[1:6]) for f in F] == list(range(len(F))), 'frames missing'
sc = bpy.context.scene; r = sc.render; ed = sc.sequence_editor_create(); r.resolution_x, r.resolution_y, r.resolution_percentage, r.fps, sc.frame_start, sc.frame_end = 1920, 1080, 100, fps, 1, len(F)
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.sequencer_colorspace_settings.name = 'sRGB'
st = ed.strips.new_image('film', os.path.join(src, F[0]), 1, 1)
for f in F[1:]: st.elements.append(f)
st.frame_final_duration = len(F); ed.strips.new_sound('score', wav, 2, 1)
if hasattr(r.image_settings, 'media_type'): r.image_settings.media_type = 'VIDEO'
r.image_settings.file_format = 'FFMPEG'; v = r.ffmpeg; v.format, v.codec, v.constant_rate_factor, v.ffmpeg_preset, v.gopsize = 'MPEG4', 'H264', 'MEDIUM', 'GOOD', fps * 2
v.audio_codec, v.audio_bitrate, v.audio_mixrate = 'AAC', 256, 48000; r.filepath = os.path.abspath(out); r.use_file_extension = False; r.use_sequencer = True; bpy.ops.render.render(animation=True); print('@@ frames', len(F), 'MB', round(os.path.getsize(out) / 1e6, 1))
