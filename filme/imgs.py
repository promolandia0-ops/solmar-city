import monta as m,numpy as np,cv2,subprocess
from PIL import Image
D='../gh_solmar/img/'
def g(f): return m.grade(np.ascontiguousarray(f),0)
def sv(a,n,w=1280): Image.fromarray(a).resize((w,round(w*a.shape[0]/a.shape[1])),Image.LANCZOS).save(D+n+'.jpg',quality=84,optimize=True,progressive=True)
for n,c,i in [('a_praia','praia',26),('a_ravi','ravi',38),('a_salao','salao',44),('a_perseg','perseg',26),('a_jet','jet',38),('a_pol','pol2',30),('a_para','para',75),('a_dupla','dupla',70)]:
    p=subprocess.run(['ffmpeg','-loglevel','error','-ss',str(i/30),'-i',f'v/{c}.mp4','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE).stdout; sv(g(np.frombuffer(p,np.uint8).reshape(m.H,m.W,3)),n)
import glob
for a,b in (('menuT','m_branco'),('menuR','m_moreno')): sv(g(np.array(Image.open(sorted(glob.glob(f'v/{a}_*.jpg'),key=lambda q:__import__('os').path.getmtime(q))[-1]).convert('RGB').resize((m.W,m.H)))),b,1600)
