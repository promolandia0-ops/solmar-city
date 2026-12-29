# monta um irmao em alta qualidade para as cutscenes: python3 gente.py moreno|branco
import sys,time; sys.path.insert(0,'/home/claude/humano'); k=sys.argv[1]
from cabelo import *
from roupa import *
OUT='/home/claude/humano/out/'
lw,shirt=dict(moreno=('davi',dict(hem=.845,ease=.036,sleeve=.66)),branco=('caio',dict(hem=.85,ease=.030,sleeve=.60)))[k]
sp=SPEC[k]; P=morph(palpebra(B0,*sp.get('pal',(10,3))),sp['m']); Q,W,order,Tm=conform(P); o=load(); ix={n:i for i,n in enumerate(order)}; hh={a:G2B(M[:3,3]) for a,M in hero()[0].items()}; E=eyes(o,Q,None)
def rigida(V,W):
    t=np.clip((V[:,2]-.32*V[:,1]-1.553)/.050,0,1); t=(t*t*(3-2*t))[:,None]*(np.abs(V[:,:1])<.12); W=W*(1-t); W[:,ix['Head']]+=t[:,0]; return W
W=rigida(Q,W)
bpy.context.scene.unit_settings.scale_length=1
# ---- materiais
def tex(m,p,cs='sRGB'): t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=img(p,cs); t.interpolation='Cubic'; return t
def pele(n,part,rough=None):
    m=bpy.data.materials.new(n); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; b=N['Principled BSDF']; a=tex(m,OUT+f'{k}_{part}_a.jpg'); mu=N.new('ShaderNodeMix'); mu.data_type='RGBA'; mu.blend_type='MULTIPLY'; mu.inputs[0].default_value=1; mu.inputs[7].default_value=(1.05,1.,.88,1) if k=='moreno' else (1.,1.03,.98,1); L.new(a.outputs[0],mu.inputs[6]); L.new(mu.outputs[2],b.inputs['Base Color'])
    if part=='face': r=tex(m,OUT+f'{k}_face_r.jpg','Non-Color'); s=N.new('ShaderNodeSeparateColor'); L.new(r.outputs[0],s.inputs[0]); mr=N.new('ShaderNodeMath'); mr.operation='MULTIPLY'; mr.inputs[1].default_value=.72; L.new(s.outputs[1],mr.inputs[0]); L.new(mr.outputs[0],b.inputs['Roughness'])
    else: b.inputs['Roughness'].default_value=.52
    nm=N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value=1.5 if part=='face' else 1.0; q=tex(m,OUT+f'{k}_{part}_n.jpg','Non-Color'); L.new(q.outputs[0],nm.inputs['Color']); L.new(nm.outputs[0],b.inputs['Normal'])
    b.inputs['Subsurface Weight'].default_value=1.; b.inputs['Subsurface Radius'].default_value=(1,.32,.16) ; b.inputs['Subsurface Scale'].default_value=.0032 if k=='moreno' else .0036; b.inputs['Specular IOR Level'].default_value=.42; return m
def cor(h): h=h.lstrip('#'); c=np.array([int(h[i:i+2],16)/255 for i in(0,2,4)]); return tuple(np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4))
MF,MT,MA=pele('face_'+k,'face'),pele('torso_'+k,'torso'),pele('arms_'+k,'arms')
MB=simple('boca_'+k,cor('#7a3530'),.35); MG=simple('gengiva_'+k,cor('#a85c54'),.25); MD=simple('dentes_'+k,cor('#cdbfa6'),.3); ML=simple('lingua_'+k,cor('#b05a54'),.35)
for m in(MB,MG,ML,MD): b=m.node_tree.nodes['Principled BSDF']; b.inputs['Subsurface Weight'].default_value=.4; b.inputs['Subsurface Scale'].default_value=.002; b.inputs['Emission Color'].default_value=b.inputs['Base Color'].default_value; b.inputs['Emission Strength'].default_value=.09
# ---- pele: malha original (com as expressoes), so o que aparece
mi=np.array([p.material_index for p in o.data.polygons]); setpos(o,Q)
def armk(x):
    L='Left' if x[0]>0 else 'Right'; a0,a1=hh[L+'Arm'],hh[L+'ForeArm']; dd=a1-a0; ln=np.linalg.norm(dd); return (x-a0)@dd/ln>ln*(shirt['sleeve']-.45)
bm=bmesh.new(); bm.from_mesh(o.data); il=bm.verts.layers.int.new('orig')
for v in bm.verts: v[il]=v.index
kill=[]
for f in bm.faces:
    c=np.array(f.calc_center_median()); m=f.material_index
    if m in(0,1,2,6) or(m==4 and not(c[2]>1.30 and abs(c[0])<.17)) or(m==5 and not armk(c)): kill.append(f)
bmesh.ops.delete(bm,geom=kill,context='FACES')
[bm.verts.layers.deform.remove(l) for l in list(bm.verts.layers.deform.values())]
me=bpy.data.meshes.new('pele_'+k); bm.to_mesh(me); bm.free()
pl=bpy.data.objects.new('pele_'+k,me); bpy.context.collection.objects.link(pl); MI=np.empty(len(me.polygons),np.int32); me.polygons.foreach_get('material_index',MI); me.materials.clear(); 
for m in(MB,MB,MB,MF,MT,MA,MB,MB,ML,MG,MD): me.materials.append(m)
me.polygons.foreach_set('material_index',MI)
src=np.empty(len(me.vertices),int); me.attributes['orig'].data.foreach_get('value',src)
me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool))
def pesos(q,w):
    for n,i in ix.items():
        j=np.where(w[:,i]>.002)[0]
        if len(j):
            g=q.vertex_groups.new(name=n)
            for a in j: g.add([int(a)],float(w[a,i]),'REPLACE')
pesos(pl,W[src])
pl.shape_key_add(name='Basis'); import glob
for f in sorted(glob.glob(R+'morphs/L3/*.npz')):
    z=np.load(f); D=np.zeros_like(Q); D[z['idx']]=z['delta']; s=pl.shape_key_add(name=os.path.basename(f)[:-4]); s.slider_min=-1; s.slider_max=1.5; s.data.foreach_set('co',(Q+D)[src].astype(np.float32).ravel())
# dentes: os de baixo descem um pouco (o labio cobre) e os de cima aparecem mais
_K=pl.data.shape_keys.key_blocks; _n=len(me.vertices); _B=np.empty(_n*3,np.float32); _K['Basis'].data.foreach_get('co',_B); _J=np.empty(_n*3,np.float32); _K['jawOpen'].data.foreach_get('co',_J); _D=np.linalg.norm((_J-_B).reshape(-1,3),axis=1); _dn=np.zeros(_n,bool)
for f in me.polygons:
    if f.material_index in(9,10):
        for v in f.vertices: _dn[v]=True
_d=np.zeros((_n,3),np.float32); _d[_dn&(_D>.006),2]=-.0078; _d[_dn&(_D>.006),1]=.0012; _d[_dn&(_D<=.006),2]=-.0040
for b in _K: a_=np.empty(_n*3,np.float32); b.data.foreach_get('co',a_); b.data.foreach_set('co',(a_.reshape(-1,3)+_d).ravel())
_V=np.empty(_n*3,np.float32); me.vertices.foreach_get('co',_V); me.vertices.foreach_set('co',(_V.reshape(-1,3)+_d).ravel())
# ---- esqueleto
H=hero()[0]; ar=bpy.data.armatures.new('esq_'+k); ao=bpy.data.objects.new('esq_'+k,ar); bpy.context.collection.objects.link(ao); act(ao); bpy.ops.object.mode_set(mode='EDIT')
par={}; 
def pai(n):
    if n=='Hips': return None
    if n.endswith('UpLeg') or n=='Spine': return 'Hips'
    s='Left' if n.startswith('Left') else 'Right' if n.startswith('Right') else ''
    t={'Spine1':'Spine','Spine2':'Spine1','Neck':'Spine2','Head':'Neck',s+'Shoulder':'Spine2',s+'Arm':s+'Shoulder',s+'ForeArm':s+'Arm',s+'Hand':s+'ForeArm',s+'Leg':s+'UpLeg',s+'Foot':s+'Leg',s+'ToeBase':s+'Foot'}
    if n in t: return t[n]
    return s+'Hand' if n[-1]=='1' else n[:-1]+str(int(n[-1])-1)
for n in order:
    b=ar.edit_bones.new(n); b.head=hh[n]; b.tail=b.head+Vector((0,0,.05)) if (Vector:=__import__('mathutils').Vector) else 0; b.roll=0; p=pai(n)
    if p: b.parent=ar.edit_bones[p]
for i,(c,r) in enumerate(E): b=ar.edit_bones.new('Olho'+('L' if c[0]>0 else 'R')); b.head=c; b.tail=Vector(c)+Vector((0,0,.02)); b.parent=ar.edit_bones['Head']
bpy.ops.object.mode_set(mode='OBJECT')
def veste(q,lv,arm=True):
    q.parent=ao
    if arm: m=q.modifiers.new('esq','ARMATURE'); m.object=ao
    if lv: m=q.modifiers.new('sub','SUBSURF'); m.levels=1; m.render_levels=lv; m.boundary_smooth='PRESERVE_CORNERS'
veste(pl,2); pv=getpos(pl); w=np.zeros(len(pv)); nb=hh['Neck']; mt_=np.zeros(len(pv),int)
for f in pl.data.polygons:
    for v in f.vertices: mt_[v]=max(mt_[v],f.material_index if f.material_index in(4,5) else 0)
w[mt_==4]=np.clip((np.hypot(pv[:,0],pv[:,1]-nb[1])-.10)/.03,0,1)[mt_==4]
for L in('Left','Right'):
    a0,a1=hh[L+'Arm'],hh[L+'ForeArm']; dd=a1-a0; ln=np.linalg.norm(dd); t=(pv-a0)@dd/ln/ln; q=(mt_==5)&((pv[:,0]>0)==(L=='Left')); w[q]=np.clip((shirt['sleeve']-.10-t)/.12,0,1)[q]
g=pl.vertex_groups.new(name='sob')
for i in np.where(w>.01)[0]: g.add([int(i)],float(w[i]),'REPLACE')
m=pl.modifiers.new('enc','DISPLACE'); m.vertex_group='sob'; m.mid_level=0; m.strength=-.011; pl.modifiers.move(len(pl.modifiers)-1,1)
# ---- olhos
for i,(c,r) in enumerate(E):
    e=eyeball((0,0,0),r*.985,OUT+f'{k}_olho.png',f'olho{"L" if c[0]>0 else "R"}_{k}'); e.location=(0,0,0); d=getpos(e); setpos(e,d+c); g=e.vertex_groups.new(name='Olho'+('L' if c[0]>0 else 'R')); g.add(list(range(len(d))),1,'REPLACE'); veste(e,1); b=e.data.materials[0].node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.06; b.inputs['Coat Weight'].default_value=1; b.inputs['Coat Roughness'].default_value=.02; b.inputs['Subsurface Weight'].default_value=.15; b.inputs['Subsurface Scale'].default_value=.002
# ---- cabelo e cilios: fios de verdade
setpos(o,Q); o.modifiers.clear(); N0=np.array([v.normal[:] for v in o.data.vertices],np.float32); PM=cv2.resize(np.load(f'/tmp/pm_{k}.npy'),(768,768)); C,wd,n0,tp=grow(k,o,Q,N0,PM); r=RS(11)
def fios(nome,S,rad,mat,osso='Head'):
    N,K,_=S.shape; c=bpy.data.hair_curves.new(nome); c.add_curves([K]*N); c.attributes['position'].data.foreach_set('vector',S.astype(np.float32).ravel()); 
    ra=c.attributes.get('radius') or c.attributes.new('radius','FLOAT','POINT'); t=np.linspace(0,1,K); ra.data.foreach_set('value',(rad[:,None]*(1-.75*t[None]**2)).astype(np.float32).ravel()); c.materials.append(mat); q=bpy.data.objects.new(nome,c); bpy.context.collection.objects.link(q); q.parent=ao; q.parent_type='BONE'; q.parent_bone=osso; bpy.context.view_layer.update(); q.matrix_parent_inverse=(ao.matrix_world@ao.pose.bones[osso].matrix@__import__('mathutils').Matrix.Translation((0,ar.bones[osso].length,0))).inverted(); return q
def cab(n,mel,ver,ro=.42):
    m=bpy.data.materials.new(n); m.use_nodes=True; N=m.node_tree.nodes; h=N.new('ShaderNodeBsdfHairPrincipled'); h.parametrization='MELANIN'; h.inputs['Melanin'].default_value=mel; h.inputs['Melanin Redness'].default_value=ver; h.inputs['Roughness'].default_value=ro; h.inputs['Random Color'].default_value=.25; h.inputs['Random Roughness'].default_value=.2; m.node_tree.links.new(h.outputs[0],N['Material Output'].inputs[0]); return m
MC=cab('cabelo_'+k,.99 if k=='moreno' else .86,.45 if k=='moreno' else .6)
m_=9 if k=='moreno' else 16; T_=np.gradient(C,axis=1); T_/=np.linalg.norm(T_,axis=2,keepdims=True)+1e-9; sd=np.cross(T_,n0[:,None]); sd/=np.linalg.norm(sd,axis=2,keepdims=True)+1e-6; nn=np.cross(sd,T_); A=[]; K=C.shape[1]; t=np.linspace(0,1,K)[None,:,None]
for i in range(m_):
    a=(r.rand(len(C))-.5)*wd*1.25; b=r.randn(len(C))*.0006; ln=(.72+.36*r.rand(len(C)))[:,None,None]; cv=(r.randn(len(C))*.0011)[:,None,None]; S=C[:,:1]+(C-C[:,:1])*ln+sd*a[:,None,None]*(1-.25*t)+nn*b[:,None,None]+sd*cv*t**2; A.append(S)
S=np.concatenate(A); 
# mais pontos: curva suave
from scipy.interpolate import CubicSpline
tt=np.linspace(0,1,K); S=CubicSpline(tt,S,axis=1)(np.linspace(0,1,K*2-1)); fios('cabelo_'+k,S,(.000042 if k=='moreno' else .000036)*(.8+.5*r.rand(len(S))),MC); print('fios',len(S))
bpy.context.view_layer.update()
# raspado: fios curtinhos por todo o couro, some a borda do cabelo
bp,pp,nn_=scalp(o,Q,N0,cv2.resize(np.load(f'/tmp/pm_{k}.npy'),(1024,1024))); hl,az=hairline(bp); ok=(hl>-.0005)&~((bp[:,2]<1.70)&(bp[:,1]<.045)&(np.abs(bp[:,0])<.066)); bp,pp,nn_,hl=bp[ok],pp[ok],nn_[ok],hl[ok]; d,_=cKDTree(pp).query(pp,k=6); w=d[:,-1]**2*np.clip((hl+.0008)/.006,.05,1); NN=34000; j=r.choice(len(pp),NN,p=w/w.sum()); L=(.0022+(.0050 if k=='moreno' else .0125)*sm(1.705,1.80,bp[j,2]))*(.6+.6*r.rand(NN)); D=nn_[j]*.8+np.c_[r.randn(NN)*.25,r.randn(NN)*.2+.25,r.randn(NN)*.2-.45]; D/=np.linalg.norm(D,axis=1,keepdims=True); p0=pp[j]+r.randn(NN,3)*.0004; fios('raspa_'+k,np.stack([p0-nn_[j]*.0008+D*(L*q)[:,None] for q in(0,.35,.7,1)],1),np.full(NN,.000040),MC)
f=pl; tmp=o.copy(); tmp.data=o.data.copy(); bpy.context.collection.objects.link(tmp); q_,d_=None,None
def sub1(ob):
    m=ob.modifiers.new('s','SUBSURF'); m.levels=1; m.boundary_smooth='PRESERVE_CORNERS'; apply(ob); return ob
tmp=sub1(tmp); fz=getpos(tmp); ids={v for p in tmp.data.polygons if p.material_index==3 for v in p.vertices}; fz=fz[np.array(sorted(ids))]; le=lashes(fz,E); bpy.data.objects.remove(tmp)
print('cilios',len(le)); np.savez(f'casa/cil_{k}.npz',le=le)
if len(le): # presos na palpebra: viram parte da pele por malha de fitas finas
    Vv=[];Ff=[];tr=cKDTree(Q); 
    for s in le:
        s=CubicSpline(np.linspace(0,1,4),s,axis=0)(np.linspace(0,1,7)); b=len(Vv)*0+sum(len(x) for x in Vv); w_=np.linspace(.00006,.00001,7)[:,None]; X=np.array([1,0,0])*w_; Y=np.array([0,.5,.8])*w_; Vv.append(np.concatenate([s+X,s-X*.5+Y,s-X*.5-Y])); 
        for i in range(6):
            for a_,c_ in((0,7),(7,14),(14,0)): Ff.append((b+a_+i,b+c_+i,b+c_+i+1,b+a_+i+1))
    Vv=np.concatenate(Vv); cq=obj('cilios_'+k,Vv,np.array(Ff)); cq.data.materials.append(simple('cil_'+k,(.008,.005,.004),.5)); g=cq.vertex_groups.new(name='Head'); g.add(list(range(len(Vv))),1,'REPLACE'); cq.shape_key_add(name='Basis')
    root=np.repeat(le[:,0],21,0); dd,ii=tr.query(root,k=4); wg=1/(dd+.0004)**2; wg/=wg.sum(1,keepdims=True)
    for nme in('eyeBlinkLeft','eyeBlinkRight','eyeSquintLeft','eyeSquintRight','eyeWideLeft','eyeWideRight','eyeLookDownLeft','eyeLookDownRight','eyeLookUpLeft','eyeLookUpRight'):
        z=np.load(R+f'morphs/L3/{nme}.npz'); D=np.zeros_like(Q); D[z['idx']]=z['delta']; s=cq.shape_key_add(name=nme); s.slider_max=1.5; s.data.foreach_set('co',(Vv+(D[ii]*wg[...,None]).sum(1)).astype(np.float32).ravel())
    veste(cq,0)
# ---- roupa
near=lambda V,k_=6:(lambda d,i:(lambda w:(W[i]*(w/w.sum(1,keepdims=True))[...,None]).sum(1))(1/(d+.004)**2))(*cKDTree(Q).query(V,k=k_))
V,U,WW,F,im=lower(lw); cv2.imwrite(OUT+f'../../cine/casa/{k}_calca.png',cv2.resize(im,None,fx=2,fy=2,interpolation=cv2.INTER_LANCZOS4)); b=o.copy(); b.data=o.data.copy(); bpy.context.collection.objects.link(b); subdiv(b,Q,1); apply(b); p=obj('calca_'+k,V,F,np.c_[U[:,0],1-U[:,1]]); t0=time.time(); c=camiseta(Q,W,order,V,**shirt); simular(c,[b,p]); print('camisa',time.time()-t0); bpy.data.objects.remove(b)
m=c.modifiers.new('sm','SMOOTH'); m.iterations=3; m.factor=.4; apply(c); c=gola(c); c.name='camisa_'+k; v=getpos(c); a=np.arctan2(v[:,0],-(v[:,1]-.02)); uv=np.c_[a*.17,v[:,2]]; l=c.data.uv_layers.new() if not c.data.uv_layers else c.data.uv_layers[0]; vi=np.empty(len(c.data.loops),int); c.data.loops.foreach_get('vertex_index',vi); l.data.foreach_set('uv',uv[vi].astype(np.float32).ravel()); c.data.polygons.foreach_set('use_smooth',np.ones(len(c.data.polygons),bool))
for L in('Left','Right'): # manga mais junto do braco: sem buraco aberto
    a0,a1=hh[L+'Arm'],hh[L+'ForeArm']; dd=a1-a0; ln=np.linalg.norm(dd); dd=dd/ln; v=getpos(c); t=(v-a0)@dd; ax_=a0+t[:,None]*dd; r_=np.linalg.norm(v-ax_,axis=1); w=np.clip((t/ln-.12)/.30,0,1)*(r_<.16)*((v[:,0]>0)==(L=='Left')); w=w*w*(3-2*w); al=.060+(r_-.060)*.45; v=ax_+(v-ax_)*((1-w)+w*np.minimum(al/np.maximum(r_,1e-6),1))[:,None]; setpos(c,v)
v=getpos(c)
bw=near(v); hd=[ix['Head'],ix['Neck']]; bw[:,ix['Spine2']]+=bw[:,hd].sum(1); bw[:,hd]=0; lg=[ix['LeftUpLeg'],ix['RightUpLeg']]; bw[:,ix['Hips']]+=bw[:,lg].sum(1)*.55; bw[:,lg]*=.45; pesos(c,bw/bw.sum(1,keepdims=True))
def malha(n,c1):
    m=simple(n,c1,.95); N=m.node_tree.nodes; L=m.node_tree.links; b=N['Principled BSDF']; b.inputs['Sheen Weight'].default_value=.12; b.inputs['Sheen Roughness'].default_value=.45; b.inputs['Specular IOR Level'].default_value=.2; tc=N.new('ShaderNodeTexCoord'); w1=N.new('ShaderNodeTexWave'); w1.inputs['Scale'].default_value=260; w1.inputs['Distortion'].default_value=1.2; w1.bands_direction='X'; L.new(tc.outputs['UV'],w1.inputs[0]); w2=N.new('ShaderNodeTexNoise'); w2.inputs['Scale'].default_value=900; L.new(tc.outputs['UV'],w2.inputs['Vector']); ad=N.new('ShaderNodeMath'); L.new(w1.outputs[1],ad.inputs[0]); L.new(w2.outputs[0],ad.inputs[1]); bu=N.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=.00025; bu.inputs['Strength'].default_value=.55; L.new(ad.outputs[0],bu.inputs['Height']); L.new(bu.outputs[0],b.inputs['Normal']); return m
# gola: peca costurada na abertura, so acompanha o corpo (nao cai na simulacao)
bm=bmesh.new(); bm.from_mesh(c.data); vis=set(); il=[]
bm.verts.ensure_lookup_table()
for v0 in bm.verts:
    if v0.index in vis: continue
    f=[v0]; vis.add(v0.index); I=[]
    while f:
        q=f.pop(); I.append(q.index)
        for e in q.link_edges:
            z=e.other_vert(q)
            if z.index not in vis: vis.add(z.index); f.append(z)
    il.append(I)
bm.free(); il.sort(key=len); print('partes da camisa',[len(i) for i in il]); gi=np.zeros(len(c.data.vertices),bool); 
for I in il[:-1]: gi[I]=True
def separa(ob,m,nome):
    q=ob.copy(); q.data=ob.data.copy(); q.name=nome; bpy.context.collection.objects.link(q); b=bmesh.new(); b.from_mesh(q.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b,geom=[v for v in b.verts if not m[v.index]],context='VERTS'); b.to_mesh(q.data); b.free(); return q
b=bmesh.new(); b.from_mesh(c.data); b.verts.ensure_lookup_table()
for _ in range(40):
    N_={v:sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary),v.co*0)/2 for v in b.verts if not gi[v.index] and v.is_boundary and v.co.z<1.36 and sum(e.is_boundary for e in v.link_edges)==2}
    for v,q in N_.items(): v.co=v.co*.5+q*.5
b.to_mesh(c.data); b.free()
go=separa(c,gi,'gola_'+k); c2=separa(c,~gi,'tmp'); bpy.data.objects.remove(c); c=c2; c.name='camisa_'+k; gv=getpos(go)
c.data.materials.clear(); c.data.materials.append(malha('camisa_'+k,cor('#dedad2') if k=='moreno' else cor('#1a2136'))); veste(c,1); m=c.modifiers.new('cs','CORRECTIVE_SMOOTH'); m.iterations=14; m.factor=.6; m.smooth_type='LENGTH_WEIGHTED'; c.modifiers.move(len(c.modifiers)-1,1)
m=c.modifiers.new('esp','SOLIDIFY'); m.thickness=.0014; m.offset=0; go.data.materials.clear(); go.data.materials.append(c.data.materials[0]); veste(go,1)
m=p.modifiers.new('w','WELD'); m.merge_threshold=1e-4; apply(p); pesos(p,(lambda d,i:(lambda w:(WW[i]*(w/w.sum(1,keepdims=True))[...,None]).sum(1))(1/(d+.004)**2))(*cKDTree(V).query(getpos(p),k=3))); p.data.polygons.foreach_set('use_smooth',np.ones(len(p.data.polygons),bool)); mj=simple('calca_'+k,(1,1,1),.85); N=mj.node_tree.nodes; t=tex(mj,f'/home/claude/cine/casa/{k}_calca.png'); mj.node_tree.links.new(t.outputs[0],N['Principled BSDF'].inputs['Base Color']); bu=N.new('ShaderNodeBump'); bu.inputs['Distance'].default_value=.0015; bu.inputs['Strength'].default_value=.5; mj.node_tree.links.new(t.outputs[0],bu.inputs['Height']); mj.node_tree.links.new(bu.outputs[0],N['Principled BSDF'].inputs['Normal']); p.data.materials.append(mj); veste(p,1)
bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index not in(3,4,5,6)],context='FACES'); il=bm.verts.layers.int.new('orig')
for v in bm.verts: v[il]=int(np.argmin(np.abs(Q-np.array(v.co)).sum(1)))
[bm.verts.layers.deform.remove(l) for l in list(bm.verts.layers.deform.values())]
me=bpy.data.meshes.new('corpo_'+k); bm.to_mesh(me); bm.free(); cp=bpy.data.objects.new('corpo_'+k,me); bpy.context.collection.objects.link(cp); i_=np.empty(len(me.vertices),int); me.attributes['orig'].data.foreach_get('value',i_); pesos(cp,W[i_]); cp.parent=ao; m=cp.modifiers.new('esq','ARMATURE'); m.object=ao; cp.hide_render=True
g=c.vertex_groups.new(name='pin'); v=getpos(c); dd,_=cKDTree(gv).query(v); w=np.clip(1-(dd-.012)/.05,0,1)
for i in np.where(w>.01)[0]: g.add([int(i)],float(w[i]),'REPLACE')
bpy.data.objects.remove(o); bpy.ops.wm.save_as_mainfile(filepath=f'/home/claude/cine/casa/{k}.blend'); print([x.name for x in bpy.data.objects])
