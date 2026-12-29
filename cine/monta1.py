# junta tudo: tomada 1 (jogo) + planos do Blender (12 fps -> 24 com fluxo optico) + letreiro + legendas -> out/cap1.mp4
# uso: monta1.py [plano ...]  (com planos: so um teste daquele trecho, sem som)
import cv2,numpy as np,os,sys,json,glob,subprocess,re; sys.path.insert(0,'/home/claude/cine'); from roteiro import monta,F
from PIL import Image,ImageDraw,ImageFont
cv2.setNumThreads(1); W,H,FPS=1440,666,24; Q='/home/claude/cine/quadros/'; FO='/home/claude/filme/f_'; AB=11.9; M=monta(); TX={a:(b,c) for a,b,c,_ in F}; ENV=json.load(open('/home/claude/cine/audio.json'))
so=sys.argv[1:]
dis=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); dis.setFinestScale(0)
gx,gy=None,None
def warp(I,f): return cv2.remap(I,gx+f[...,0],gy+f[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
class Par:
    def __init__(s,a,b):
        global gx,gy
        s.a,s.b=a,b; h,w=a.shape[:2]
        if gx is None: gx,gy=np.meshgrid(np.arange(w,dtype='f4'),np.arange(h,dtype='f4'))
        A,B=cv2.cvtColor(a,cv2.COLOR_BGR2GRAY),cv2.cvtColor(b,cv2.COLOR_BGR2GRAY); s.igual=cv2.absdiff(A,B).max()<3
        if s.igual: return
        s.f=dis.calc(A,B,None); s.g=dis.calc(B,A,None); s.af,s.bf=a.astype('f4'),b.astype('f4')
        # confianca: ida e volta tem de fechar
        e1=np.linalg.norm(s.f+cv2.remap(s.g,gx+s.f[...,0],gy+s.f[...,1],cv2.INTER_LINEAR),axis=2); e2=np.linalg.norm(s.g+cv2.remap(s.f,gx+s.g[...,0],gy+s.g[...,1],cv2.INTER_LINEAR),axis=2)
        s.ca=cv2.GaussianBlur(np.exp(-(e1/1.6)**2).astype('f4'),(0,0),1.5)+.02; s.cb=cv2.GaussianBlur(np.exp(-(e2/1.6)**2).astype('f4'),(0,0),1.5)+.02
    def em(s,t):
        if t<=0 or s.igual: return s.a
        f0=-(1-t)*t*s.f+t*t*s.g; f1=(1-t)**2*s.f-t*(1-t)*s.g; a,b=warp(s.af,f0),warp(s.bf,f1); wa=(1-t)*cv2.remap(s.ca,gx+f0[...,0],gy+f0[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); wb=t*cv2.remap(s.cb,gx+f1[...,0],gy+f1[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); k=((wa+1e-4*(1-t))/(wa+wb+1e-4))[...,None]; return np.clip(a*k+b*(1-k)+.5,0,255).astype('u1')
def amplia(I): 
    J=cv2.resize(I,(W,H),interpolation=cv2.INTER_LANCZOS4).astype('f4'); B=cv2.GaussianBlur(J,(0,0),1.3); return np.clip(J+(J-B)*.65+.5,0,255).astype('u1')
def plano(n,nq):
    D=Q+n+'/'; T=sorted(int(os.path.basename(p)[:4]) for p in glob.glob(D+'[0-9]*.png')); assert T,n; I={}; PR={}; J={}
    def limpa(X,i): [X.pop(k) for k in list(X) if k<i-8]
    def cru(i):
        if i not in I: I[i]=cv2.imread(D+f'{i:04d}.png'); limpa(I,i)
        return I[i]
    def par(i,j):
        if i not in PR: PR[i]=Par(cru(i),cru(j)); limpa(PR,i)
        return PR[i]
    def le(i): # pele sem piscar: media com o vizinho de antes (ja limpo) e o de depois, trazidos pelo fluxo, so onde combinam
        if i in J: return J[i]
        a=cru(i); k=T.index(i); ag=cv2.cvtColor(a,cv2.COLOR_BGR2GRAY).astype('f4'); ac=a.astype('f4'); pe=np.ones(ag.shape+(1,),'f4'); al=cv2.GaussianBlur(ac,(0,0),2.2); ac=ac.copy()
        for v,pz in((T[k-1] if k else None,1.9),(T[k+1] if k+1<len(T) else None,.9)):
            if v is None or abs(v-i)>4: continue
            P=par(v,i) if v<i else par(i,v); b=(J.get(v) if v<i else None); b=(cru(v) if b is None else b).astype('f4')
            if P.igual: wb=b; ca=1.
            else: wb=warp(b,P.g if v<i else P.f); ca=P.cb if v<i else P.ca
            d=np.abs(cv2.GaussianBlur(wb,(0,0),2.2)-al).max(2); fi=cv2.GaussianBlur(np.abs(cv2.cvtColor(np.clip(wb,0,255),cv2.COLOR_BGR2GRAY)-ag),(0,0),1.2); w=(ca*np.exp(-(d/17.)**2-(fi/11.)**2))[...,None]*pz; ac+=wb*w; pe+=w
        J[i]=np.clip(ac/pe+.5,0,255).astype('u1'); limpa(J,i); return J[i]
    for q in range(nq):
        t=q/2.; a=max([x for x in T if x<=t] or [T[0]]); c=[x for x in T if x>t]
        if t==a or not c: yield amplia(le(a)); continue
        b=c[0]
        r=dict(p02=(0,9),p23=(3.35,4.75)).get(n)
        if r and r[0]<=t/12.<=r[1]: yield amplia(le(a) if t-a<(b-a)/2 or n=='p02' else le(b)); continue # rapido demais para inventar o meio
        P=par(a,b); A_,B_=le(a),le(b); P.a,P.b=A_,B_
        if not P.igual: P.af,P.bf=A_.astype('f4'),B_.astype('f4')
        yield amplia(P.em((t-a)/(b-a)))
def mp4(f): 
    p=subprocess.Popen(['ffmpeg','-v','error','-i',f,'-f','rawvideo','-pix_fmt','bgr24','-'],stdout=subprocess.PIPE)
    while True:
        b=p.stdout.read(W*H*3)
        if len(b)<W*H*3: break
        yield np.frombuffer(b,'u1').reshape(H,W,3)
# ---- letras
fn=lambda n,t:ImageFont.truetype(FO+n+'.ttf',t); f5,f7,fA=fn('BarlowCondensed_500',35),fn('BarlowCondensed_700',35),fn('Anton_400',62)
def camada(des):
    im=Image.new('RGBA',(W,H),(0,0,0,0)); so_=Image.new('L',(W,H),0); des(ImageDraw.Draw(im),ImageDraw.Draw(so_)); s=cv2.GaussianBlur(np.array(so_),(0,0),3.2).astype('f4')/255; s=np.clip(s*1.7,0,1)*.85; x=np.array(im).astype('f4'); return x[...,2::-1],x[...,3:]/255,s[...,None]
def cola(I,c,k): cor,al,s=c; J=I.astype('f4')*(1-s*k); return np.clip(J*(1-al*k)+cor*al*k+.5,0,255).astype('u1')
def legenda(q,t):
    nome={'T':'THEO','R':'RAVI'}[q]; cn={'T':(142,205,255,255),'R':(255,205,120,255)}[q]; ps=t.split(' '); mx=980; L=[[]]; nw=f7.getlength(nome+'  ')
    for p in ps:
        if f5.getlength(' '.join(L[-1]+[p]))+(nw if len(L)==1 else 0)>mx: L.append([])
        L[-1].append(p)
    if len(L)==2: # equilibra as duas linhas
        tot=ps; best=min(range(1,len(tot)),key=lambda i:abs(nw+f5.getlength(' '.join(tot[:i]))-f5.getlength(' '.join(tot[i:])))); L=[tot[:best],tot[best:]]
    L=[' '.join(x) for x in L]; y0=H-34-42*len(L)
    def d(a,b):
        for i,l in enumerate(L):
            w=f5.getlength(l)+(nw if i==0 else 0); x=(W-w)/2; y=y0+i*42
            for D,cor in((b,None),(a,1)):
                xx=x
                if i==0: D.text((xx,y),nome,font=f7,fill=255 if cor is None else cn,**({'stroke_width':3} if cor is None else {})); xx+=nw
                D.text((xx,y),l,font=f5,fill=255 if cor is None else (255,255,255,255),**({'stroke_width':3} if cor is None else {}))
    return camada(d)
LG=[]
for p in M:
    for i,a,d in p['falas']:
        q,t=TX[i]; t0=AB+p['t0']+a; S=re.split(r'(?<=[.?!])\s+',t); G=[S[0]]
        for s in S[1:]:
            if len(G[-1])+len(s)<72: G[-1]+=' '+s
            else: G.append(s)
        e=np.convolve(np.array(ENV[i]['env']),np.ones(12)/12,'same'); ca=0; ini=0.
        for k,g in enumerate(G):
            ca+=len(g)+1; fi=d
            if k<len(G)-1: c=ca/len(t)*len(e); r=np.arange(len(e)); fi=float(np.argmin(e+((r-c)/60.)**2*.5))/100
            LG.append([t0+ini,t0+fi,q,g]); ini=fi
for k,x in enumerate(LG): lim=LG[k+1][0]-.04 if k+1<len(LG) else 1e9; x[1]=min(x[1]+(.35 if x[1]<lim else 0),max(lim,x[1]-.04)); x.append(None)
def tit(a,b):
    for D,c1,c2 in((b,255,255),(a,(255,205,120,255),(255,255,255,255))):
        D.text((70,H-168),'CAPÍTULO 1',font=f7,fill=c1); D.text((68,H-132),'A PRIMEIRA OPORTUNIDADE',font=fA,fill=c2)
TITULO=camada(tit)
ss=lambda a,b,t:(lambda k:k*k*(3-2*k))(min(1,max(0,(t-a)/(b-a))))
def saida(f,som): return subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-']+(['-i',som,'-map','0:v','-map','1:a','-c:a','aac','-b:a','160k','-shortest'] if som else [])+['-c:v','libx264','-preset','slow' if som else 'veryfast','-profile:v','high','-crf','21','-maxrate','3600k','-bufsize','7200k','-pix_fmt','yuv420p','-g','48','-movflags','+faststart',f],stdin=subprocess.PIPE)
def trecho(f): return subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','veryfast','-crf','9','-pix_fmt','yuv444p',f],stdin=subprocess.PIPE)
def letras(I,t):
    k=ss(1.0,1.9,t)*(1-ss(5.6,6.5,t)); 
    if k>0: I=cola(I,TITULO,k)
    for x in LG:
        if x[0]-.02<=t<x[1]:
            if x[4] is None: x[4]=legenda(x[2],x[3])
            I=cola(I,x[4],min(1,(t-x[0]+.06)/.12,(x[1]-t+.03)/.10)); break
    return I
if so:
    for n in so:
        p=[p for p in M if p['n']==n][0]; o=trecho(f'out/s_{n}.tmp.mp4'); a=round((AB+p['t0'])*FPS); b=round((AB+p['t0']+p['d'])*FPS)
        for j,I in enumerate(plano(n,b-a)): o.stdin.write(letras(I,(a+j)/FPS).tobytes())
        o.stdin.close(); o.wait(); os.replace(f'out/s_{n}.tmp.mp4',f'out/s_{n}.mp4'); print(n,b-a,flush=True)
    sys.exit()
o=saida('out/cap1.tmp.mp4','out/som1.wav'); q=0; TT=AB+M[-1]['t0']+M[-1]['d']; NT=round(TT*FPS)
def abertura():
    A=list(range(132)); a=mp4('/home/claude/filme/v/ta1.mp4'); b=mp4('/home/claude/filme/v/ta2.mp4'); X=[]; tr=12; n=round(AB*FPS)
    for i in range(132-tr): yield next(a)
    for i in range(tr): k=ss(0,1,(i+1)/(tr+1)); yield np.clip(next(a)*(1-k)+next(b)*k+.5,0,255).astype('u1')
    u=None; i=132
    for I in b:
        if i>=n: return
        u=I; i+=1; yield I
    while i<n: i+=1; yield u
def tudo():
    yield from abertura(); 
    for p in M: a=round((AB+p['t0'])*FPS); b=round((AB+p['t0']+p['d'])*FPS); yield from (mp4(f"out/s_{p['n']}.mp4"))
for I in tudo():
    t=q/FPS; I=letras(I,t) if t<AB else I; k=ss(0,.5,t)*(1-ss(TT-.85,TT-.08,t)); I=I if k>=1 else (I*k).astype('u1'); o.stdin.write(I.tobytes()); q+=1
o.stdin.close(); o.wait(); os.replace('out/cap1.tmp.mp4','out/cap1.mp4'); print('quadros',q,'esperado',NT)
