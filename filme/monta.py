import cv2, numpy as np, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
W,H=1600,740; BAR=4*60/140*30
b=lambda n:int(round(n*BAR))
ORD=[('mar',0,2),('praia',2,3),('salao',3,4),('theo',4,5),('perseg',5,6),('ravi',6,7),('jet',7,8),('tiroT',8,8.5),('pol1',8.5,9),('pol2',9,10),('frente',10,11),('para',11,13),('gangue',13,14),('dupla',14,16),('fim',16,19)]
AN='f_Anton_400.ttf'; BC='f_BarlowCondensed_700.ttf'; BM='f_BarlowCondensed_500.ttf'
def txt(s,f,size,cor=(255,255,255),tr=0,sombra=10):
    F=ImageFont.truetype(f,size); w=sum(F.getlength(c)+tr for c in s)-tr; im=Image.new('RGBA',(int(w)+80,int(size*1.5)+60)); d=ImageDraw.Draw(im); x=40
    for c in s: d.text((x,30),c,font=F,fill=cor+(255,)); x+=F.getlength(c)+tr
    a=np.array(im).astype(np.float32); al=a[...,3]/255; sh=cv2.GaussianBlur(al,(0,0),sombra)*.62 if sombra else al*0; rgb=a[...,:3]; A=al+sh*(1-al); out=np.dstack([rgb*(al/np.maximum(A,1e-4))[...,None],A]); return out
def cola(fr,im,x,y,a=1,esc=1.0,corta=None):
    if a<=0: return
    if esc!=1: h,w=im.shape[:2]; x-=w*(esc-1)/2; y-=h*(esc-1)/2; im=cv2.resize(im,None,fx=esc,fy=esc,interpolation=cv2.INTER_LINEAR if esc>1 else cv2.INTER_AREA)
    M=np.float32([[1,0,x-int(x)],[0,1,y-int(y)]]); im=cv2.warpAffine(im,M,(im.shape[1]+1,im.shape[0]+1)); x,y=int(x),int(y); h,w=im.shape[:2]
    if corta is not None: w=int(w*corta); im=im[:,:max(1,w)]; h,w=im.shape[:2]
    x0,y0=max(0,x),max(0,y); x1,y1=min(W,x+w),min(H,y+h)
    if x1<=x0 or y1<=y0: return
    p=im[y0-y:y1-y,x0-x:x1-x]; A=(p[...,3:]*a); r=fr[y0:y1,x0:x1].astype(np.float32); fr[y0:y1,x0:x1]=np.clip(r*(1-A)+p[...,:3]*A,0,255).astype(np.uint8)
# correcao de cor
x=np.arange(256)/255.; S=lambda v,k:v+(v*v*(3-2*v)-v)*k
base=S(np.clip((x-.018)/.965,0,1),.40)
lr=np.clip(base*1.0+.030*base*(1-base)*4*.6,0,1); lg=np.clip(base*.995,0,1); lb=np.clip(base*.93+.040*(1-base)**3*(base>0),0,1)
LUT=np.uint8(np.stack([lr,lg,lb],1)*255+.5)[None]
yy,xx=np.mgrid[0:H,0:W]; vg=1-.34*np.clip((np.hypot((xx-W/2)/(W*.62),(yy-H/2)/(H*.74)))**2.6,0,1); VG=np.uint8(np.dstack([vg]*3)*255)
rng=np.random.default_rng(1); GR=[np.clip(rng.normal(0,3.1,(H,W,1)),-9,9).repeat(3,2).astype(np.int16) for _ in range(5)]
BARRA=36
def grade(f,i):
    f=cv2.LUT(f,LUT[:, :, ::1].reshape(1,256,3)); g=cv2.resize(f,(W//4,H//4),interpolation=cv2.INTER_AREA); g=cv2.subtract(g,(150,150,150)); g=cv2.GaussianBlur(g,(0,0),9); g=cv2.resize(g,(W,H)); f=cv2.addWeighted(f,1,g,.5,0)
    _g=cv2.cvtColor(cv2.cvtColor(f,cv2.COLOR_RGB2GRAY),cv2.COLOR_GRAY2RGB); f=cv2.addWeighted(f,.84,_g,.16,0); f=cv2.addWeighted(f,1.18,cv2.resize(cv2.GaussianBlur(cv2.resize(f,(W//4,H//4),interpolation=cv2.INTER_AREA),(0,0),7),(W,H)),-.18,0); f=cv2.multiply(f,VG,scale=1/255.); return np.clip(f.astype(np.int16)+GR[i%5],0,255).astype(np.uint8)
E_=lambda k:1-(1-min(1,max(0,k)))**3
TAPR=txt('J GAMES',AN,46,tr=10); TAP2=txt('APRESENTA',BC,30,(255,214,150),tr=9)
NT=txt('THEO',AN,235,tr=2,sombra=16); NR=txt('RAVI',AN,235,tr=2,sombra=16); ST=txt('Chegou ontem. Já deve favor pra meio mundo.',BC,34); SR=txt('Voltou com uma mochila e um plano.',BC,34)
LG=np.array(Image.open('solmar.png').convert('RGBA')).astype(np.float32); LG[...,3]/=255; LG=cv2.resize(LG,None,fx=.74,fy=.74,interpolation=cv2.INTER_AREA)
pad=60; L2=np.zeros((LG.shape[0]+2*pad,LG.shape[1]+2*pad,4),np.float32); L2[pad:-pad,pad:-pad]=LG; sh=cv2.GaussianBlur(L2[...,3],(0,0),16)*.7; A=L2[...,3]+sh*(1-L2[...,3]); L2[...,:3]*=(L2[...,3]/np.maximum(A,1e-4))[...,None]; L2[...,3]=A
def nome(f,i,N,S,x,y,cor,dirx):
    k=E_((i-3)/7); 
    if i<3: return
    o=min(1,(52-i)/3); cola(f,N,x-70*dirx*(1-k)+i*.35*dirx,y,k*o); cv2.fillPoly(f,[np.int32([[x+48,y+318],[x+48+300*E_((i-7)/8),y+318],[x+44+300*E_((i-7)/8),y+328],[x+44,y+328]])],cor) if i>7 and o>=1 else None; cola(f,S,x+4,y+322,E_((i-10)/7)*o)
def poe(n,i,N,f):
    if n=='mar':
        k=E_((i-30)/14)*min(1,max(0,(98-i)/10)); cola(f,TAPR,W/2-TAPR.shape[1]/2,H*.13,k,1+.0006*i); cola(f,TAP2,W/2-TAP2.shape[1]/2,H*.13+66,E_((i-38)/14)*min(1,max(0,(98-i)/10)))
        if i<26: f[:]=np.uint8(f*(i/26.)**1.4)
    if n=='theo': nome(f,i,NT,ST,44,268,(41,196,210),1)
    if n=='ravi': nome(f,i,NR,SR,1010,268,(255,80,110),-1)
    if n=='fim':
        s=1+.9*(1-E_((i+1)/6))+.00035*i; w0=L2.shape[1]; cola(f,L2,W/2-w0/2,H*.215-60,min(1,(i+1)/3),s)
        q=(i-34)/20.
        if 0<q<1.2:
            m=cv2.resize(L2[...,3],None,fx=s,fy=s); 
    return f
def le(n): return subprocess.Popen(['ffmpeg','-loglevel','error','-i',f'v/{n}.mp4','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
def cena(n,a,z,out,so=None):
    N=b(z)-b(a); p=le(n); l=None
    for i in range(N):
        d=p.stdout.read(W*H*3)
        if len(d)==W*H*3: l=np.frombuffer(d,np.uint8).reshape(H,W,3)
        if so is not None and i not in so: continue
        f=l
        forte=n in('theo','perseg','ravi','gangue','frente','tiroT','jet','pol1','pol2'); z0=1+(.055*(1-E_((i+1)/6)) if forte else 0)
        if n in('tiroT','pol2'):
            fr=(i%7==3) if 1 else 0; z0+=.012*fr
        if z0>1.001: f=cv2.warpAffine(f,cv2.getRotationMatrix2D((W/2,H/2),0,z0),(W,H),flags=cv2.INTER_LINEAR)
        f=grade(f,i)
        if n=='fim': f=cv2.convertScaleAbs(f,alpha=1-.32*min(1,i/6),beta=0)
        if n in('theo','fim') and i<4: f=cv2.addWeighted(f,1,np.full_like(f,255),[.75,.42,.2,.07][i],0)
        f=np.ascontiguousarray(f); f[:BARRA]=0; f[-BARRA:]=0
        poe(n,i,N,f)
        if n=='fim' and i>N-14: f=np.uint8(f*((N-1-i)/14.))
        out(n,i,f)
    p.stdout.close(); p.wait()
if __name__=='__main__':
    if sys.argv[1]=='still':
        for n,a,z in ORD:
            if len(sys.argv)<3 or n in sys.argv[2:]:
                N=b(z)-b(a); cena(n,a,z,lambda n,i,f:Image.fromarray(f).save(f'v/m_{n}_{i:03d}.jpg',quality=90),{int(N*.25),int(N*.8)})
    else:
        ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-crf','19','-preset','medium','-pix_fmt','yuv420p','-g','60','v/filme.tmp.mp4'],stdin=subprocess.PIPE); p=le('ident')
        for i in range(210): ff.stdin.write(p.stdout.read(W*H*3))
        for n,a,z in ORD: cena(n,a,z,lambda n,i,f:ff.stdin.write(f.tobytes()))
        ff.stdin.close(); ff.wait(); import os; os.rename('v/filme.tmp.mp4','v/filme.mp4')
