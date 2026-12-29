# render final de um plano, quadro a quadro, continuavel: python3 render1.py p06 [quadros]
import os,sys; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2,time,OpenEXR
if len(sys.argv)<3 and os.path.exists(f'/home/claude/cine/quadros/{sys.argv[1]}/pronto'): sys.exit()
n=sys.argv[1]; Q=sys.argv[2] if len(sys.argv)>2 else None; sys.argv=['x',n]
from filme1 import *
W,H=int(os.environ.get('RW','1024')),int(os.environ.get('RH','474')); D=f'/home/claude/cine/quadros/{n}'; os.makedirs(D,exist_ok=True); C=Cena(n); s=bpy.context.scene; c=s.cycles; s.view_settings.exposure=.75
s.render.resolution_x=W; s.render.resolution_y=H; s.render.resolution_percentage=100; c.use_adaptive_sampling=False; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'; c.max_bounces=3; c.diffuse_bounces=1; c.glossy_bounces=2; c.transparent_max_bounces=5; c.transmission_bounces=1; c.sample_clamp_indirect=3; c.caustics_reflective=c.caustics_refractive=False; s.render.use_persistent_data=True; c.light_sampling_threshold=.03
for m in bpy.data.materials: # dente dentro da boca fica na sombra do labio, nunca branco aceso
    if m.name.startswith('dentes_') and m.node_tree:
        for q in m.node_tree.nodes:
            if q.type=='BSDF_PRINCIPLED': q.inputs['Base Color'].default_value=(.150,.128,.100,1); q.inputs['Roughness'].default_value=.5
s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
def le(f):
    q=OpenEXR.File(f).channels(); a=list(q.values())[0].pixels.astype(np.float32); return a if a.shape[-1]==4 else np.dstack([a,np.ones((H,W),np.float32)])
def render(sp,transp,pre='FAST'):
    c.samples=sp; c.denoising_prefilter=pre; s.render.film_transparent=transp; i=s.render.image_settings; i.file_format='OPEN_EXR'; i.color_mode='RGBA'; i.color_depth='16'; s.render.filepath=f'/tmp/r_{n}.exr'; bpy.ops.render.render(write_still=True); return le(f'/tmp/r_{n}.exr')
IM=bpy.data.images.new('saida',W,H,float_buffer=True,alpha=False)
def salva(a,f):
    b=np.dstack([a[...,:3],np.ones((H,W),np.float32)])[::-1]; IM.pixels.foreach_set(b.astype(np.float32).ravel()); i=s.render.image_settings; i.file_format='PNG'; i.color_mode='RGB'; i.color_depth='8'; i.compression=30; IM.save_render(f+'.tmp.png',scene=s); os.replace(f+'.tmp.png',f)
figs=C.fig; cen=None; dele=lambda p:[o for o in p.o.values() if o.type in('MESH','CURVES')]; R,T=dele(C.R.p),dele(C.T.p); soltos=[]
for o in C.obj: soltos+=[o]+list(o.children_recursive)
soltos=[o for o in soltos if o.type=='MESH']
def ve(L,v):
    for o in L: o.visible_camera=v
def furo(L,v):
    for o in L: o.is_holdout=v
cen=[o for o in s.objects if o.type in('MESH','CURVES') and o not in figs and o not in soltos]
# fundo pronto pintado direto nos objetos da cena, so para a camera: o contorno dos atores sai limpo
def pinta(img,ligado):
    for m in {ms for o in cen for ms in o.data.materials if ms}:
        N=m.node_tree.nodes; L=m.node_tree.links; O=N.get('Material Output') or [x for x in N if x.type=='OUTPUT_MATERIAL'][0]
        if 'PRATO' not in N:
            org=O.inputs[0].links[0].from_socket; mx=N.new('ShaderNodeMixShader'); mx.name='PRATO'; e=N.new('ShaderNodeEmission'); t=N.new('ShaderNodeTexImage'); t.name='PIMG'; t.interpolation='Linear'; t.extension='EXTEND'; tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.name='PMAP'; mp.vector_type='POINT'; lp=N.new('ShaderNodeLightPath'); mu=N.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.name='PLIG'; L.new(tc.outputs['Window'],mp.inputs[0]); L.new(mp.outputs[0],t.inputs[0]); L.new(t.outputs[0],e.inputs[0]); L.new(lp.outputs['Is Camera Ray'],mu.inputs[0]); L.new(mu.outputs[0],mx.inputs[0]); L.new(org,mx.inputs[1]); L.new(e.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],O.inputs[0])
        N['PIMG'].image=img; N['PLIG'].inputs[1].default_value=1. if ligado else 0.
def zoom_prato(z):
    for m in {ms for o in cen for ms in o.data.materials if ms}:
        q=m.node_tree.nodes['PMAP']; q.inputs['Scale'].default_value=(1/z,1/z,1); q.inputs['Location'].default_value=(.5-.5/z,.5-.5/z,0)
cam=C.cam; lista=[int(x) for x in Q.split(',')] if Q else list(range(C.nq)); falta=[i for i in lista if not os.path.exists(f'{D}/{i:04d}.png')]
def parado(i):
    t=i/FPS
    if i%2==0 or i>=C.nq-1 or cam in 'WLSK' or (n=='p04' and t<4.2): return False
    for A in(C.R,C.T):
        for a,d,_ in A.falas:
            if a-.16<t<a+d+.12: return False
        if any(-.12<t-q<.24 for q in A.B): return False
    return True
falta=[i for i in falta if not parado(i)]
cheio=cam in 'WLSK'; SPF=3; SPC=3
def cam_quadro(t): C.quadro(t)
if cam=='N':
    C.quadro(0); a=render(48,False,'ACCURATE')
    for i in falta: z=1+.045*i/C.nq; M=cv2.getRotationMatrix2D((W/2,H/2),0,z); salva(cv2.warpAffine(a,M,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT),f'{D}/{i:04d}.png')
    falta=[]
ini=time.time(); prato=None; frente=None
PRI,SEG=(T,R) if cam in 'AD' else (R,T)
def pratos():
    # fundo sem os atores (mas com as sombras deles) e o ator de costas, uma vez so
    global prato,frente
    C.quadro(C.d*.55 if n!='p04' else C.d*.8); fp=f'{D}/prato.npz' if n in('p03','p04') else f'/home/claude/cine/quadros/prato_{cam}.npz'
    if os.path.exists(fp): z=np.load(fp); prato,frente=z['p'],z['f']; return
    ve(PRI+SEG,False); prato=render(32,False,'ACCURATE'); ve(SEG,True); 
    if cam in 'AB': ve(cen+soltos,True); furo(cen+soltos+PRI,True); ve(PRI,True); frente=render(20,True,'ACCURATE'); furo(cen+soltos+PRI,False)
    else: frente=np.zeros((H,W,4),np.float32)
    ve(PRI+SEG,True); np.savez(fp,p=prato.astype(np.float16),f=frente.astype(np.float16)); print('prato',round(time.time()-ini),'s',flush=True)
TT={}
def limpa(a):
    # o contorno (alfa) nao passa pelo filtro de ruido: alisa so a faixa da borda, cor e alfa juntos
    al=a[...,3]; m=((al>.01)&(al<.99)).astype(np.uint8); m=cv2.GaussianBlur(cv2.dilate(m,np.ones((3,3),np.uint8)).astype(np.float32),(0,0),1.)[...,None]; md=np.dstack([a[...,:3],cv2.medianBlur(al,5)]); g=cv2.GaussianBlur(md,(0,0),.95); return a*(1-m)+g*m
def desloca(a,dx,dy,z=1): M=cv2.getRotationMatrix2D((W/2,H/2),0,z); M[0,2]+=dx; M[1,2]+=dy; return cv2.warpAffine(a,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
for i in falta:
    t=i/FPS; t0=time.time(); intei=cheio or (n=='p04' and t<3.05)
    if intei: C.quadro(t); a=render(SPF,False); salva(a,f'{D}/{i:04d}.png')
    else:
        if prato is None: pratos(); prato,frente=prato.astype(np.float32),frente.astype(np.float32)
        C.quadro(t); z=1
        ve(SEG,False); furo(cen+soltos,True); a=limpa(render(SPC,True)); furo(cen+soltos,False); ve(SEG,True)
        if hasattr(C,'empurra'): e,d=C.empurra; k=e*ss(0,d,t) if e>.1 else e*t/d; z=1+k/7
        b=desloca(prato,0,0,z)[...,:3]; b=a[...,:3]+b*(1-a[...,3:]); f=desloca(frente,2.2*ruido(t,4,.13),1.6*math.sin(t*1.7)+1.2*ruido(t,6,.2)); b=f[...,:3]+b*(1-f[...,3:]); salva(b,f'{D}/{i:04d}.png')
    print(n,i,round(time.time()-t0,1),flush=True)
if not Q: open(D+'/pronto','w').write('ok')
