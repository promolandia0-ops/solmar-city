# animacoes capturadas (Universal Animation Library, CC0) -> esqueleto dos irmaos
import json,struct,numpy as np
from scipy.spatial.transform import Rotation as Ro, Slerp
C=np.array([[1,0,0],[0,0,-1],[0,1,0]],float); CT={5123:np.uint16,5125:np.uint32,5126:np.float32,5121:np.uint8}; NC={'SCALAR':1,'VEC3':3,'VEC4':4,'MAT4':16}
class Lib:
    def __init__(s,f):
        b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.B=b[20+n+8:]; s.pai={c:i for i,q in enumerate(s.j['nodes']) for c in q.get('children',[])}; s.nm={q.get('name'):i for i,q in enumerate(s.j['nodes'])}; s.an={a['name']:a for a in s.j['animations']}; s.ca={}
    def acc(s,i): a=s.j['accessors'][i]; v=s.j['bufferViews'][a['bufferView']]; c=NC[a['type']]; return np.frombuffer(s.B,CT[a['componentType']],a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c)
    def clipe(s,n):
        if n in s.ca: return s.ca[n]
        a=s.an[n]; T={}; 
        for c in a['channels']:
            q=a['samplers'][c['sampler']]; T[(c['target']['node'],c['target']['path'])]=(s.acc(q['input'])[:,0].astype(float),s.acc(q['output']).astype(float))
        dur=max(v[0][-1] for v in T.values()); s.ca[n]=(T,dur); return s.ca[n]
    def mundo(s,n,t,nomes):
        T,dur=s.clipe(n); M={}
        def go(i):
            if i in M: return M[i]
            q=s.j['nodes'][i]; r=np.array(q.get('rotation',[0,0,0,1.])); p=np.array(q.get('translation',[0,0,0.]))
            if (i,'rotation') in T:
                k,v=T[(i,'rotation')]; tt=np.clip(t,k[0],k[-1]); a=int(np.clip(np.searchsorted(k,tt)-1,0,len(k)-2)) if len(k)>1 else 0
                if len(k)>1: f=(tt-k[a])/(k[a+1]-k[a]); x,y=v[a],v[a+1]; y=y*(1 if x@y>=0 else -1); r=x*(1-f)+y*f
                else: r=v[0]
            if (i,'translation') in T: k,v=T[(i,'translation')]; p=np.array([np.interp(t,k,v[:,c]) for c in range(3)])
            R=Ro.from_quat(r/np.linalg.norm(r)).as_matrix(); 
            if i in s.pai: A,B=go(s.pai[i]); M[i]=(A@R,A@p+B)
            else: M[i]=(R,p)
            return M[i]
        return {x:go(s.nm[x]) for x in nomes}
MAPA={'Hips':'pelvis','Spine':'spine_01','Spine1':'spine_02','Spine2':'spine_03','Neck':'neck_01','Head':'Head'}
for S,l in(('Left','l'),('Right','r')):
    MAPA.update({S+'Shoulder':'clavicle_'+l,S+'Arm':'upperarm_'+l,S+'ForeArm':'lowerarm_'+l,S+'Hand':'hand_'+l,S+'UpLeg':'thigh_'+l,S+'Leg':'calf_'+l,S+'Foot':'foot_'+l,S+'ToeBase':'ball_'+l})
    for F,f in(('Thumb','thumb'),('Index','index'),('Middle','middle'),('Ring','ring'),('Pinky','pinky')):
        for i in(1,2,3): MAPA[f'{S}Hand{F}{i}']=f'{f}_0{i}_{l}'
L1=Lib('/home/claude/dl_ual/UAL1.glb'); L2=Lib('/home/claude/dl_ual/UAL2.glb')
nz=lambda v:v/np.linalg.norm(v)
def alinha(a,b):
    a,b=nz(a),nz(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
class Retarget:
    def __init__(s,p):
        s.p=p; nm=list(MAPA.values()); s.ref={}; 
        for lib in(L1,L2): s.ref[lib]=lib.mundo('A_TPose',0,nm)
        r=p.r; s.R0={b:np.eye(3) for b in p.ord}
        for S,sg in(('Left',1),('Right',-1)):
            X=np.array([sg,0,0.]); s.R0[S+'Arm']=alinha(r[S+'ForeArm']-r[S+'Arm'],X); s.R0[S+'ForeArm']=alinha(r[S+'Hand']-r[S+'ForeArm'],X)
            f,n=p.pal[S][:,0],p.pal[S][:,1]; A=np.c_[f,n,np.cross(f,n)]; B=np.c_[X,[0,0,-1.],np.cross(X,[0,0,-1.])]; H=B@A.T; s.R0[S+'Hand']=H
            for F in('Thumb','Index','Middle','Ring','Pinky'):
                for i in(1,2,3): s.R0[f'{S}Hand{F}{i}']=H
            s.R0[S+'UpLeg']=alinha(r[S+'Leg']-r[S+'UpLeg'],[0,0,-1.]); s.R0[S+'Leg']=alinha(r[S+'Foot']-r[S+'Leg'],[0,0,-1.])
        s.k=p.r['Hips'][2]/ (C@s.ref[L1]['pelvis'][1])[2]
    def pose(s,clipe,t,loop=False,dedos=True):
        lib=L1 if clipe in L1.an else L2; dur=lib.clipe(clipe)[1]; t=t%dur if loop else min(max(t,0),dur); M=lib.mundo(clipe,t,list(MAPA.values())); rf=s.ref[lib]; Rw={}
        for b in s.p.ord:
            if b not in MAPA: continue
            D=C@(M[MAPA[b]][0]@rf[MAPA[b]][0].T)@C.T; Rw[b]=D@s.R0[b]
        L={}
        for b in s.p.ord:
            q=s.p.pai[b]
            if b not in Rw: L[b]=np.eye(3); continue
            L[b]=(Rw[q].T if q else np.eye(3))@Rw[b]
        if not dedos:
            for b in L:
                if 'Hand' in b and b[-1].isdigit(): L[b]=np.eye(3)
        hip=C@(M['pelvis'][1]-rf['pelvis'][1])*s.k; return dict(L=L,hip=hip)
def dur(c): lib=L1 if c in L1.an else L2; return lib.clipe(c)[1]
def mistura(a,b,k,so=None):
    if k<=0: return a
    if k>=1 and so is None: return b
    L={}
    for q in a['L']:
        if so is not None and q not in so: L[q]=a['L'][q]; continue
        r=Ro.from_matrix(a['L'][q].T@b['L'][q]).as_rotvec(); L[q]=a['L'][q]@Ro.from_rotvec(r*k).as_matrix()
    return dict(L=L,hip=a['hip']*(1-k)+b['hip']*k if so is None else a['hip'])
