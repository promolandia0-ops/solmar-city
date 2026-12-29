import sys; n=sys.argv[1]; sys.argv=['x',n]
from filme1 import *
D='/home/claude/cine/previa/'+n; os.makedirs(D,exist_ok=True); C=Cena(n); s=bpy.context.scene; c=s.cycles; s.view_settings.exposure=.75; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
for q in(C.R.p,C.T.p):
    q.o['raspa'].hide_render=(C.cam not in 'CD')
    for k in('pele','camisa','calca','gola'):
        for m in q.o[k].modifiers:
            if m.type=='SUBSURF': m.render_levels=1 if k=='pele' else 0
s.render.resolution_x=576; s.render.resolution_y=266; s.render.resolution_percentage=100; c.use_adaptive_sampling=False; c.samples=3; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_prefilter='FAST'; c.max_bounces=2; c.diffuse_bounces=1; c.glossy_bounces=1; c.transparent_max_bounces=3; c.sample_clamp_indirect=3; c.caustics_reflective=c.caustics_refractive=False; s.render.use_persistent_data=True; i=s.render.image_settings; i.file_format='JPEG'; i.quality=92
import time; t0=time.time(); N=int(math.ceil(C.d*8))
for k in range(N):
    f=f'{D}/{k:04d}.jpg'
    if os.path.exists(f): continue
    C.quadro(min(C.d,k/8)); s.render.filepath=f; bpy.ops.render.render(write_still=True)
print('PRONTO',n,N,round(time.time()-t0),'s',flush=True)
