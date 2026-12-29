import numpy as np, cairocffi as cairo, sys
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
W,H=1600,740; S=2
def j_mask(cx,cy,h):  # J proprio: haste pesada, serifa cortada, gancho em bloco
    s=cairo.ImageSurface(cairo.FORMAT_A8,W*S,H*S); c=cairo.Context(s); c.scale(S,S); c.translate(cx,cy); k=h/400; c.scale(k,k)
    # caixa: 400 de altura, haste a direita
    c.transform(cairo.Matrix(1,0,-.10,1,0,0))
    c.move_to(-70,-200); c.line_to(130,-200); c.line_to(130,75); c.curve_to(130,155,75,200,-5,200); c.curve_to(-85,200,-140,155,-140,80); c.line_to(-140,40); c.line_to(-40,40); c.line_to(-40,72); c.curve_to(-40,94,-27,106,-6,106); c.curve_to(15,106,28,94,28,70); c.line_to(28,-108); c.line_to(-70,-108); c.close_path(); c.fill()
    return s
def a8(s): 
    b=np.frombuffer(bytes(s.get_data()),np.uint8).reshape(H*S,s.get_stride())[:,:W*S]; return b/255.
JX,JY,JH=455,360,430
mj=a8(j_mask(JX,JY,JH))
f=ImageFont.truetype('/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf',int(172*S)); f.set_variation_by_axes([900])
im=Image.new('L',(W*S,H*S)); idx=np.zeros((H*S,W*S),np.uint8); x=636*S; base=574*S; letras=[]
for i,ch in enumerate('GAMES'):
    t=Image.new('L',(W*S,H*S)); ImageDraw.Draw(t).text((x,base),ch,font=f,fill=255,anchor='ls'); a=np.array(t); im=Image.fromarray(np.maximum(np.array(im),a)); xs=np.where(a.max(0)>0)[0]; letras.append((xs[0]/S,xs[-1]/S)); idx[:,xs[0]-4:xs[-1]+5]=i+1; x+=f.getlength(ch)+5*S
mg=np.array(im)/255.; print('letras',letras,'fim',x/S)
HOLES=[(568,212),(530,372),(420,505)]
R=11.0
yy,xx=np.mgrid[0:H*S,0:W*S]/S
hj=mj.copy()
for (a,b) in HOLES: 
    d=np.hypot(xx-a,yy-b); hj*=np.clip((d-R)*S+.5,0,1)
def bevel(m,larg):
    d=edt(m>.5)/S; h=np.minimum(d,larg); h=larg*np.sin(np.clip(h/larg,0,1)*np.pi/2); h=gf(h,1.2*S/2); gy,gx=np.gradient(h,1/S); return gx,gy
gxj,gyj=bevel(hj,11); gxg,gyg=bevel(mg,6)
ds=lambda a:a.reshape(H,S,W,S).mean((1,3))
rng=np.random.default_rng(3)
esc=gf(rng.standard_normal((H,W)),(0.5,26))*7+gf(rng.standard_normal((H,W)),(.6,.6))*.5   # escovado
risc=np.zeros((H,W))
par=sum(gf(rng.standard_normal((H,W)),s)*s*g for s,g in((1.2,.5),(5,.7),(22,1.1),(70,1.6)));par/=par.std()  # parede
gyp,gxp=np.gradient(gf(par,1.0))
def fb(seed):
    r=np.random.default_rng(seed); a=np.zeros((H,W*4))
    for s,g in((10,.5),(28,.9),(75,1.4),(160,2)): b=gf(r.standard_normal((H,W*4)),s,mode='wrap')*s*g; a+=b/ b.std()*g
    return a/a.std()
fum=fb(5)
out=[ds(hj),ds(mg),ds(gxj),ds(gyj),ds(gxg),ds(gyg),esc,par,gxp,gyp,idx[::S,::S].astype(float)]
np.concatenate([np.float32(o).ravel() for o in out]+[np.float32(fum).ravel()]).tofile('logo.bin')
open('logo.h','w').write('#define NH %d\nstatic const float HX[NH]={%s},HY[NH]={%s},LX0[5]={%s},LX1[5]={%s};\n'%(len(HOLES),','.join('%g'%h[0] for h in HOLES),','.join('%g'%h[1] for h in HOLES),','.join('%g'%l[0] for l in letras),','.join('%g'%l[1] for l in letras)))
Image.fromarray(np.uint8(255*np.maximum(ds(hj),ds(mg)))).save('logo_mask.png')
