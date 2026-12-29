import sys,math,json,os; sys.path.insert(0,'/home/claude/humano')
import warnings; warnings.filterwarnings('ignore')
import bpy,numpy as np; from mathutils import Matrix,Vector
F0=.27; CA='/home/claude/cine/casa/'
from scipy.spatial.transform import Rotation as Ro
rx=lambda d:Ro.from_euler('x',d,degrees=True).as_matrix(); ry=lambda d:Ro.from_euler('y',d,degrees=True).as_matrix(); rz=lambda d:Ro.from_euler('z',d,degrees=True).as_matrix()
eul=lambda x=0,y=0,z=0:rz(z)@ry(y)@rx(x)
V=lambda *a:np.array(a,float)
nz=lambda v:v/(np.linalg.norm(v)+1e-12)
def lin(h): h=h.lstrip('#'); c=np.array([int(h[i:i+2],16)/255 for i in(0,2,4)]); return tuple(np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4))
def novo(): 
    bpy.ops.wm.read_homefile(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.render.threads_mode='AUTO'; return s
def mat(n,c=(.8,.8,.8),ro=.5,**k):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=ro
    for a,v in k.items(): b.inputs[a.replace('_',' ')].default_value=v
    return m
# ------------------------------------------------------------------ casa
def malha_jogo(nome,off=(0,0,0),corta=None):
    v=np.fromfile(CA+nome+'.v',np.float32).reshape(-1,15); f=np.fromfile(CA+nome+'.i',np.uint32).reshape(-1,3); lay=np.round(v[f[:,0],11]).astype(int); eg=np.round(v[f[:,0],13]).astype(int); gl=np.round(v[f[:,0],12]).astype(int); q=v[f][:,:,:3]; ar=np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1); ok=ar>1e-9
    if corta is not None: ok&=~corta(q.mean(1))
    f,lay,eg,gl=f[ok],lay[ok],eg[ok],gl[ok]
    # faces encostadas no mesmo plano ficam pretas no traçado: cada peca anda uma fracao de milimetro
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    E_=np.concatenate([f[:,[0,1]],f[:,[1,2]]]); _,lb=connected_components(coo_matrix((np.ones(len(E_)),(E_[:,0],E_[:,1])),(len(v),len(v))),False); v=v.copy(); rr_=np.random.RandomState(2).rand(lb.max()+1); v[:,:3]+=v[:,3:6]*(rr_[lb]*.0012)[:,None]; key=lay*1000000+eg*1000+gl; ks=np.unique(key); me=bpy.data.meshes.new(nome); me.from_pydata((v[:,:3]+np.array(off)).tolist(),[],f.tolist()); 
    vi=f.ravel(); u=me.uv_layers.new(name='uv'); uv=v[vi][:,6:8].copy(); uv[:,1]=1-uv[:,1]; u.data.foreach_set('uv',uv.astype(np.float32).ravel()); c=me.color_attributes.new('cor','FLOAT_COLOR','CORNER'); c.data.foreach_set('color',np.c_[v[vi][:,8:11],np.ones(len(vi))].astype(np.float32).ravel()); em=me.attributes.new('emi','FLOAT','FACE'); em.data.foreach_set('value',(v[f[:,0],14]/40).astype(np.float32))
    M=json.load(open(CA+'mats.json')); nm={}; 
    for a,b in M.items(): nm.setdefault(b['l'],a)
    for i,k in enumerate(ks): l,e,g=k//1000000,(k//1000)%1000,k%1000; me.materials.append(superficie(nm[l],l,e,g/255))
    me.polygons.foreach_set('material_index',np.searchsorted(ks,key).astype(np.int32)); me.validate(); me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool)); me.normals_split_custom_set_from_vertices([tuple(x) for x in v[:,3:6]]) if len(me.vertices)==len(v) else None
    o=bpy.data.objects.new(nome,me); bpy.context.collection.objects.link(o); return o
_S={}
def superficie(n,l,e,g):
    k=(l,e,g)
    if k in _S and _S[k].name in bpy.data.materials: return _S[k]
    m=bpy.data.materials.new(f'{n}_{e}_{g:.2f}'); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; b=N['Principled BSDF']; t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(CA+f't{l}.png',check_existing=True); at=N.new('ShaderNodeVertexColor'); at.layer_name='cor'; mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; L.new(t.outputs[0],mx.inputs[6]); L.new(at.outputs[0],mx.inputs[7]); L.new(mx.outputs[2],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value={0:.9}.get(g,max(.08,.85-.8*g)); 
    if n in('madeira','tabuas','ripado'): b.inputs['Roughness'].default_value=.38 if n=='tabuas' else .46; b.inputs['Coat Weight'].default_value=.25; b.inputs['Coat Roughness'].default_value=.25
    if n=='inox': b.inputs['Metallic'].default_value=.9; b.inputs['Roughness'].default_value=.28
    if n in('tecido','cortina','tapete','listrado'): b.inputs['Sheen Weight'].default_value=.3
    if n in('cortina',): b.inputs['Transmission Weight'].default_value=0; tl=N.new('ShaderNodeBsdfTranslucent'); L.new(mx.outputs[2],tl.inputs[0]); ms=N.new('ShaderNodeMixShader'); ms.inputs[0].default_value=.45; L.new(b.outputs[0],ms.inputs[1]); L.new(tl.outputs[0],ms.inputs[2]); L.new(ms.outputs[0],N['Material Output'].inputs[0])
    bu=N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.35; bu.inputs['Distance'].default_value={'reboco':.004,'tecido':.0015,'tapete':.003}.get(n,.0008); L.new(t.outputs[0],bu.inputs['Height']); 
    if n=='reboco': no=N.new('ShaderNodeTexNoise'); tc=N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'],no.inputs['Vector']); no.inputs['Scale'].default_value=55; no.inputs['Detail'].default_value=5; L.new(no.outputs[0],bu.inputs['Height']); bu.inputs['Strength'].default_value=.18
    L.new(bu.outputs[0],b.inputs['Normal'])
    if e: a=N.new('ShaderNodeAttribute'); a.attribute_name='emi'; L.new(mx.outputs[2],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=0.0 if e in(2,3) else .8
    _S[k]=m; return m
def caixa(n,c,s,m,bev=0,rot=0,seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1,location=c,rotation=(0,0,rot)); o=bpy.context.object; o.name=n; o.scale=s; bpy.ops.object.transform_apply(location=False,rotation=False); o.data.materials.append(m)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; o.data.polygons.foreach_set('use_smooth',np.ones(len(o.data.polygons),bool))
    return o
def luz(tp,loc,alvo,e,c=(1,1,1),sz=1,sy=None,**k):
    L=bpy.data.lights.new('l',tp); L.energy=e; L.color=c; o=bpy.data.objects.new('l',L); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(alvo)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    if tp=='AREA': L.size=sz; 
    if sy: L.shape='RECTANGLE'; L.size_y=sy
    for a,v in k.items(): setattr(L,a,v)
    return o
def camera(p,a,lens=35,foco=None,f=2.8,roll=0):
    s=bpy.context.scene; 
    if not s.camera: c=bpy.data.cameras.new('cam'); q=bpy.data.objects.new('cam',c); s.collection.objects.link(q); s.camera=q
    q=s.camera; q.data.sensor_width=36; q.data.lens=lens; q.data.clip_start=.02; q.location=p; q.rotation_euler=(Vector(a)-Vector(p)).to_track_quat('-Z','Y').to_euler(); q.data.dof.use_dof=foco is not None
    if foco is not None: q.data.dof.focus_distance=float((Vector(foco)-Vector(p)).dot((Vector(a)-Vector(p)).normalized())); q.data.dof.aperture_fstop=f
    return q
def foto(p,w=1600,h=740,sp=48,pct=100):
    s=bpy.context.scene; s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=pct; c=s.cycles; c.samples=sp; c.use_adaptive_sampling=True; c.adaptive_threshold=.03; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=4; c.diffuse_bounces=2; c.glossy_bounces=2; c.transparent_max_bounces=6; c.transmission_bounces=2; c.denoising_prefilter='ACCURATE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'; B=os.environ.get('CROP'); s.render.use_border=bool(B); s.render.use_crop_to_border=bool(B); c.sample_clamp_indirect=4; c.caustics_reflective=c.caustics_refractive=False; c.blur_glossy=1; s.render.use_persistent_data=True
    
    if B: b=[float(x) for x in B.split(',')]; s.render.border_min_x,s.render.border_min_y,s.render.border_max_x,s.render.border_max_y=b
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=95; s.render.filepath=p; import time; t=time.time(); bpy.ops.render.render(write_still=True); print('FOTO',p,round(time.time()-t,1),'s',flush=True)
# ------------------------------------------------------------------ pessoa
PAI={}
class Pessoa:
    def __init__(s,k,x=0,y=0,h=0,z=F0):
        s.k=k
        with bpy.data.libraries.load(CA+k+'.blend') as (a,b): b.objects=list(a.objects)
        s.o={}
        for q in b.objects:
            if q is None or q.name.startswith('cm_'): continue
            bpy.context.collection.objects.link(q); s.o[q.name.split('_'+k)[0]]=q
        s.esq=s.o['esq']; s.pele=s.o['pele']; s.cil=s.o['cilios']; A=s.esq.data.bones; s.ord=[b.name for b in A]; s.pai={b.name:(b.parent.name if b.parent else None) for b in A}; s.r={b.name:np.array(b.head_local) for b in A}; s.M0=np.array(A['Hips'].matrix_local.to_3x3()); s.L={}; s.lug(x,y,h,z); s.hip=np.zeros(3); s.zera()
        for b in s.esq.pose.bones: b.rotation_mode='QUATERNION'
        s.eixos()
    def lug(s,x,y,h=0,z=F0): s.esq.location=(x,y,z); s.esq.rotation_euler=(0,0,math.radians(h)); s.base=(np.array([x,y,z]),rz(h))
    def w2a(s,p): return s.base[1].T@(np.array(p,float)-s.base[0])
    def a2w(s,p): return s.base[1]@np.array(p,float)+s.base[0]
    def zera(s):
        s.L={b:np.eye(3) for b in s.ord}; s.hip=np.zeros(3); s.L['LeftShoulder']=rz(-4)@ry(2.5); s.L['RightShoulder']=rz(4)@ry(-2.5)
    def olho(s): R,P=s.fk(); return s.a2w(P['Head']+R['Head']@np.array([0,-.085,.122]))
    def eixos(s):
        s.pal={}
        for S in('Left','Right'):
            f=nz(s.r[S+'HandMiddle1']-s.r[S+'Hand']); ac=nz(s.r[S+'HandPinky1']-s.r[S+'HandIndex1']); n=nz(np.cross(f,ac)); d=nz(s.r[S+'HandMiddle3']-s.r[S+'HandMiddle2'])-f; n*=np.sign(n@d) or 1; ac=np.cross(n,f); s.pal[S]=np.c_[f,n,ac]   # dedos, palma, lado
    def fk(s):
        R={};P={}
        for b in s.ord:
            p=s.pai[b]
            if p is None: R[b]=s.L[b]; P[b]=s.r[b]+s.hip
            else: R[b]=R[p]@s.L[b]; P[b]=P[p]+R[p]@(s.r[b]-s.r[p])
        return R,P
    def rot(s,b,x=0,y=0,z=0): s.L[b]=eul(x,y,z); return s
    def ik(s,S,tipo,alvo,polo,Rm=None):
        # tipo 'arm'|'leg'; alvo e polo no referencial do corpo
        a,b,c=((S+'Arm',S+'ForeArm',S+'Hand') if tipo=='arm' else (S+'UpLeg',S+'Leg',S+'Foot')); R,P=s.fk(); A=P[a]; l1=np.linalg.norm(s.r[b]-s.r[a]); l2=np.linalg.norm(s.r[c]-s.r[b]); d=np.array(alvo,float)-A; D=min(np.linalg.norm(d),(l1+l2)*.997); d=nz(d); x=(l1*l1-l2*l2+D*D)/(2*D); y=math.sqrt(max(0,l1*l1-x*x)); p=np.array(polo,float)-A; p=nz(p-d*(p@d)); E=A+d*x+p*y; T=A+d*D
        def fr(u,n): u=nz(u); n=nz(n-u*(n@u)); return np.c_[u,n,np.cross(u,n)]
        u0=s.r[b]-s.r[a]; v0=s.r[c]-s.r[b]; pr=(s.r[b]-s.r[a]); chord=nz(s.r[c]-s.r[a]); po=pr-chord*(pr@chord); 
        if tipo=='leg': po=np.array([0,-1.,0])
        R1=fr(E-A,p)@fr(u0,po).T; R2=fr(T-E,p)@fr(v0,po).T
        if tipo=='arm': # meia torcao do antebraco segue a mao
            pass
        pa=R[s.pai[a]]; s.L[a]=pa.T@R1; s.L[b]=R1.T@R2
        if Rm is not None: s.L[c]=R2.T@Rm
        return s
    def mao(s,S,pos,dedos,palma,polo,dobra=(10,15,12),polegar=(0,0,0),abre=0,indic=None):
        # pos = punho; dedos/palma = direcoes (referencial do corpo)
        f=nz(np.array(dedos,float)); n=np.array(palma,float); n=nz(n-f*(n@f)); Rm=np.c_[f,n,np.cross(f,n)]@np.c_[s.pal[S][:,0],s.pal[S][:,1],np.cross(s.pal[S][:,0],s.pal[S][:,1])].T; s.ik(S,'arm',pos,polo,Rm)
        ax=np.cross(s.pal[S][:,0],s.pal[S][:,1]); 
        # torcao: reparte metade no antebraco
        R,_=s.fk(); q=Ro.from_matrix(R[S+'ForeArm'].T@Rm); e=nz(s.r[S+'Hand']-s.r[S+'ForeArm']); v=q.as_quat(); tw=2*math.atan2(v[:3]@e,v[3]); tw=(tw+math.pi)%(2*math.pi)-math.pi; T=Ro.from_rotvec(e*tw*.5).as_matrix(); s.L[S+'ForeArm']=s.L[S+'ForeArm']@T; s.L[S+'Hand']=T.T@s.L[S+'Hand']
        for i,F in enumerate(('Index','Middle','Ring','Pinky')):
            for j in range(3):
                g=(indic if (indic and F=='Index') else dobra)[j]*(1+.08*i); s.L[f'{S}Hand{F}{j+1}']=Ro.from_rotvec(ax*math.radians(g)).as_matrix()@(Ro.from_rotvec(s.pal[S][:,1]*math.radians(abre*(1.5-i)*(1 if S=='Left' else 1))).as_matrix() if j==0 else np.eye(3))
        td=nz(s.r[S+'HandThumb3']-s.r[S+'HandThumb1']); ta=nz(np.cross(td,s.pal[S][:,1])); 
        for j in range(3): s.L[f'{S}HandThumb{j+1}']=Ro.from_rotvec(ta*math.radians(polegar[j])).as_matrix()
        return s
    def dedos_pts(s,S):
        R,P=s.fk(); o={}
        for F,l in(('Thumb',.026),('Index',.021),('Middle',.022),('Ring',.021),('Pinky',.018)):
            b3=f'{S}Hand{F}3'; b2=f'{S}Hand{F}2'; d=nz(s.r[b3]-s.r[b2]); o[F]=P[b3]+R[b3]@(d*l); o[F+'j']=P[b3]
        return o
    def pousa(s,S,z,pos,*a,folga=.0075,**k):
        # mao apoiada: a ponta mais baixa dos dedos encosta no tampo (z do mundo)
        pos=np.array(pos,float)
        for _ in range(6):
            s.mao(S,pos,*a,**k); m=min(v[2] for n,v in s.dedos_pts(S).items()); R,P=s.fk(); d=(z-s.base[0][2]+folga)-m; pos[2]+=d
            if abs(d)<.0004: break
        return s
    def pinca(s,S,vao=.010,quais=('Index','Middle'),resto=(38,48,34)):
        # polegar contra o indicador (e o medio): resolve as juntas ate as pontas quase se tocarem
        from scipy.optimize import minimize
        f,n=s.pal[S][:,0],s.pal[S][:,1]; ax=np.cross(f,n); td=nz(s.r[S+'HandThumb3']-s.r[S+'HandThumb1']); ta=nz(np.cross(td,n)); tb=nz(np.cross(td,ta)); e=lambda a,v:Ro.from_rotvec(v*math.radians(a)).as_matrix()
        def poe(x):
            for i,F in enumerate(('Index','Middle','Ring','Pinky')):
                g=(x[0]+i*3,x[1]+i*3,x[2]+i*2) if F in quais else resto
                for j in range(3): s.L[f'{S}Hand{F}{j+1}']=e(g[j],ax)
            s.L[S+'HandThumb1']=e(x[3],ta)@e(x[4],tb)@e(x[5],td); s.L[S+'HandThumb2']=e(x[6],ta); s.L[S+'HandThumb3']=e(x[7],ta)
        def c(x):
            poe(x); o=s.dedos_pts(S); m=o['Index'] if len(quais)==1 else (o['Index']+o['Middle'])/2; d=np.linalg.norm(o['Thumb']-m); x0=np.array([38,30,16,8,0,0,12,14.]); lim=sum(max(0,abs(v-c0)-l)**2 for v,c0,l in zip(x,x0,(30,30,18,30,30,25,25,30))); return (d-vao)**2*3e5+((x-x0)**2).sum()*.0012+lim*.05
        r=minimize(c,[38,30,16,8,0,0,12,14.],method='Powell',options=dict(maxiter=40)); poe(r.x); o=s.dedos_pts(S); m=o['Index'] if len(quais)==1 else (o['Index']+o['Middle'])/2; print('pinca',S,r.x.round(0),np.linalg.norm(o['Thumb']-m).round(4)); return s.a2w((o['Thumb']+m)/2),nz(s.base[1]@(o['Thumb']-m))
    def aplica(s,quadro=None):
        M=s.M0; h=s.esq.pose.bones
        for b in s.ord:
            B=M.T@s.L[b]@M; q=Ro.from_matrix(B).as_quat(); h[b].rotation_quaternion=(q[3],q[0],q[1],q[2])
            if s.pai[b] is None: h[b].location=M.T@s.hip
            if quadro is not None: h[b].keyframe_insert('rotation_quaternion',frame=quadro); 
            if quadro is not None and s.pai[b] is None: h[b].keyframe_insert('location',frame=quadro)
        return s
    def cara(s,quadro=None,**k):
        for ob in(s.pele,s.cil):
            K=ob.data.shape_keys.key_blocks
            for b in K:
                if b.name=='Basis': continue
                v=k.get(b.name); 
                if v is None:
                    for l in('Left','Right'):
                        if b.name.endswith(l): v=k.get(b.name[:-len(l)])
                b.value=v or 0
                if quadro is not None: b.keyframe_insert('value',frame=quadro)
        s._c=k; return s
    def olha(s,alvo,cab=0.):
        # olhos para um ponto do mundo; palpebra acompanha
        R,P=s.fk(); al=s.w2a(alvo); up=dn=0
        for S in('L','R'):
            b='Olho'+S; d=nz(R['Head'].T@(al-P[b])); az=math.degrees(math.atan2(d[0],-d[1])); el=math.degrees(math.asin(d[2])); az=max(-28,min(28,az)); el=max(-22,min(18,el)); s.L[b]=rz(az)@rx(-el); up=max(0,el)/25; dn=max(0,-el)/25
            c=s._c; k=dict(c); L='Left' if S=='L' else 'Right'; o_=(az if S=='L' else -az)/28; k['eyeLookOut'+L]=max(0,o_)*.8; k['eyeLookIn'+L]=max(0,-o_)*.8; k['eyeLookUp'+L]=up*.8; k['eyeLookDown'+L]=dn*.9; s.cara(**k)
        return s
    def cabeca(s,alvo,k=.75,tilt=0):
        R,P=s.fk(); al=s.w2a(alvo); d=nz(R['Spine2'].T@(al-P['Head']-np.array([0,0,.09]))); az=math.degrees(math.atan2(d[0],-d[1]))*k; el=math.degrees(math.asin(d[2]))*k; az=max(-62,min(62,az)); el=max(-32,min(26,el)); s.L['Neck']=rz(az*.4)@rx(-el*.35); s.L['Head']=rz(az*.6)@rx(-el*.65)@ry(tilt); return s
    def pes(s,L,R,abre=12):
        for S,p in(('Left',L),('Right',R)):
            sg=1 if S=='Left' else -1; Rm=rz(sg*abre); s.ik(S,'leg',(p[0],p[1],p[2] if len(p)>2 else s.r[S+'Foot'][2]),(p[0]*1.4+sg*.03,p[1]-3,1.2),Rm)
        return s
    def senta(s,assento=.495,incl=8,frente=0):
        # quadril no assento; coluna levemente curvada
        s.hip=np.array([0,frente,assento+.098-s.r['Hips'][2]]); s.L['Hips']=rx(-12); s.L['Spine']=rx(incl+6); s.L['Spine1']=rx(incl*.6+3); s.L['Spine2']=rx(incl*.4+1); return s
    def veste_sim(s,q0=1,q1=45,extra=[]):
        # tecido de verdade: a camisa cai sobre o corpo enquanto ele vai do repouso ate a pose
        for n in('corpo','calca'):
            q=s.o[n]; m=q.modifiers.new('col','COLLISION'); q.collision.thickness_outer=.004; q.collision.cloth_friction=14; q.collision.damping=.6
        c=s.o['camisa']; m=c.modifiers.new('pano','CLOTH'); k=m.settings; k.quality=10; k.mass=.16; k.air_damping=2.5; k.tension_stiffness=25; k.compression_stiffness=12; k.shear_stiffness=10; k.bending_model='ANGULAR'; k.bending_stiffness=1.6; k.vertex_group_mass='pin'; k.pin_stiffness=1; x=m.collision_settings; x.collision_quality=4; x.distance_min=.004; x.use_self_collision=True; x.self_distance_min=.003; m.point_cache.frame_start=q0; m.point_cache.frame_end=q1
        bpy.context.view_layer.objects.active=c; i=[z.name for z in c.modifiers].index('pano'); c.modifiers.move(i,1)
    def do_repouso(s,q0=1,q1=30):
        # grava repouso -> pose atual, com passagem suave
        L=dict(s.L); hip=s.hip.copy(); 
        for f in range(q0,q1+1):
            t=(f-q0)/(q1-q0); t=t*t*(3-2*t)
            for b in s.ord: s.L[b]=Ro.from_rotvec(Ro.from_matrix(L[b]).as_rotvec()*t).as_matrix()
            s.hip=hip*t; s.aplica(f)
        s.L=L; s.hip=hip
    def punho(s,S,w): return s.w2a(w)
