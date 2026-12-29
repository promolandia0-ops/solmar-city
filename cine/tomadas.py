from cena1 import *
s0=sys.argv; T_=s0[1]; W,H,SP=(int(x) for x in(s0[2:5] if len(s0)>4 else(800,370,14)))
OUT=s0[5] if len(s0)>5 else '/tmp/cine_'
CH=[(UX,12.84,180),(UX,14.28,0),(-3.275,12.94,180),(-3.275,14.16,0)]; CH0=[CH[0],(UX,14.16,0),CH[2],CH[3]]
olhoR=(UX,12.80,Z+1.20); olhoT=(UX,14.25,Z+1.17)
def brilho(cam,quem,lado=.5,e=7,cor=(1,.90,.78)):
    # luz de rosto: suave, ao lado da camera, deixa os olhos vivos
    q=np.array(quem.olho()); c=np.array(cam); d=nz(q-c); r=np.cross(d,[0,0,1]); dist=min(1.5,np.linalg.norm(q-c)*.8); p=q-d*dist+r*lado+np.array([0,0,.42]); o=luz('AREA',p,q,e,cor,.5); o.visible_camera=False
def fim(a,b,l,foco,f=2.8,n='',ex=.75): bpy.context.scene.view_settings.exposure=ex; camera(a,b,l,foco,f); foto(f'{OUT}{T_}{n}.jpg',W,H,SP)
def ravi_contas(R,olhar=None,papel_=True):
    sentado(R,12.78,180,incl=9); R.rot('LeftShoulder',0,0,0)
    R.mao('Left',(.17,-.43,.90),(-.45,-1,.25),(-.65,.05,-.75),(.6,-.05,.6)); c,n=R.pinca('Left'); 
    if papel_: f=papel_mao('c4.png',c,n,V(.5,.8,.30),(.055,-.075))
    R.pousa('Right',MZ,(-.20,-.50,.798),(.25,-1,-.02),(.05,0,-1),(-.55,-.1,.5),dobra=(10,14,10),polegar=(0,6,4))
def ravi_mesa(R,incl=13):
    # maos cruzadas sobre a mesa
    sentado(R,12.68,180,incl=incl); R.pousa('Left',MZ,(.13,-.50,.80),(-.85,-.55,-.05),(0,0,-1),(.6,-.05,.45),dobra=(14,20,14),polegar=(2,8,6),folga=.034); R.pousa('Right',MZ,(-.17,-.47,.80),(.80,-.62,-.03),(0,0,-1),(-.6,-.05,.45),dobra=(10,14,10),polegar=(0,6,4))
def theo_mesa(T,gesto=True,incl=15):
    sentado(T,14.44,0,incl=incl); T.pousa('Left',MZ,(.20,-.52,.80),(-.65,-.8,-.02),(0,0,-1),(.52,.04,.35),dobra=(9,13,9),polegar=(0,6,4))
    if gesto: T.mao('Right',(-.20,-.50,.98),(.15,-.85,.35),(.75,.10,.65),(-.46,.06,.45),dobra=(18,24,16),polegar=(-6,6,4),abre=5)
    else: T.pousa('Right',MZ,(-.18,-.50,.80),(.65,-.8,-.02),(0,0,-1),(-.65,-.05,.45),dobra=(10,14,10),polegar=(0,6,4))
if T_=='t2':
    cenario(aberta=-68,cad=CH0); mesa(); R=Pessoa('moreno'); T=Pessoa('branco'); ravi_contas(R)
    R.cara(browDown=.4,eyeSquint=.12,mouthPress=.35); R.cabeca((UX-.10,13.20,MZ+.10),.80); R.olha((UX-.10,13.20,MZ+.12)); R.aplica()
    T.lug(-3.02,8.9,172); T.hip=np.array([0,0,-.03]); T.rot('Hips',2,0,-5); T.rot('Spine',2,0,4); T.rot('Spine2',1,0,5); T.pes((.10,-.30,.112),(-.10,.25,.165)); T.L['RightFoot']=rx(30)@T.L['RightFoot']
    T.mao('Right',(-.30,-.22,.90),(.0,-.6,-.8),(1,.1,-.1),(-.55,.35,1.1),dobra=(38,48,34),polegar=(14,20,14)); T.mao('Left',(.31,.12,.83),(.0,-.15,-1),(-1,-.1,0),(.5,.6,1.1),dobra=(18,26,18),polegar=(4,8,6))
    T.cara(mouthSmile=.6,cheekSquint=.4,browOuterUp=.3,browInnerUp=.15,jawOpen=.10,mouthUpperUp=.15); T.cabeca((UX,12.68,Z+1.35),.9); T.olha((UX,12.68,Z+1.35)); T.aplica()
    brilho((-1.02,15.05,Z+1.55),R,.4,8)
    fim((-1.02,15.05,Z+1.55),(-3.25,11.65,Z+1.08),25,(UX,12.72,Z+1.2),5.6)
if T_ in('t3a','t3b','t4a','t4b'):
    cenario(0,CH); mesa(); molho((-2.66,13.66,MZ),200); R=Pessoa('moreno'); T=Pessoa('branco')
if T_=='t3a':
    ravi_mesa(R); theo_mesa(T); brilho((-2.05,12.05,Z+1.5),T,.55,9); R.cara(browDown=.3); R.cabeca(T.olho(),.9); R.olha(T.olho()); R.aplica(); T.cara(jawOpen=.26,mouthSmile=.45,browInnerUp=.45,browOuterUp=.35,cheekSquint=.25,mouthUpperUp=.2,mouthLowerDown=.25); T.cabeca(R.olho(),.92,-3); T.olha(R.olho()); T.aplica()
    fim((-2.05,12.05,Z+1.50),(-2.33,14.1,Z+1.14),42,T.olho(),3.2)
if T_=='t3b':
    ravi_mesa(R); theo_mesa(T); brilho((-1.9,15.05,Z+1.5),R,-.55,9); R.cara(browDownLeft=.55,browOuterUpRight=.5,browDownRight=.05,eyeSquint=.35,mouthFrown=.25,mouthPress=.25,mouthLeft=.12); R.cabeca(T.olho(),.9,4); R.olha(T.olho()); R.aplica(); T.cara(jawOpen=.2,mouthSmile=.3); T.cabeca(R.olho(),.9); T.olha(R.olho()); T.aplica()
    fim((-1.90,15.05,Z+1.50),(-2.36,12.9,Z+1.12),42,R.olho(),3.2)
if T_=='t4a':
    ravi_mesa(R); theo_mesa(T,False); R.cara(); R.aplica(); T.cara(); T.aplica(); fim((-2.52,13.58,MZ+.42),(-2.50,13.335,MZ),34,(-2.5,13.34,MZ),4)
if T_=='t4b':
    ravi_mesa(R,11); theo_mesa(T,False,14); brilho((UX+.4,13.7,Z+1.3),R,-.45,4.5); R.cara(browInnerUp=.35,browDown=.35,eyeSquint=.18,jawOpen=.14,mouthFrown=.2,mouthLowerDown=.02,mouthFunnel=.15,mouthUpperUp=.1); R.cabeca(T.olho(),.92); R.olha(T.olho()); R.aplica(); T.cara(); T.cabeca(R.olho()); T.aplica(); e=R.olho()
    fim((UX+.40,e[1]+.92,e[2]+.0),(e[0]+.03,e[1],e[2]-.045),58,e,4)
if T_=='t5':
    cenario(0,[(UX-.05,12.45,184),(UX,14.62,0),CH[2],CH[3]]); caneca((-2.80,13.27,MZ),rot=2.6); contas(); molho((-2.66,13.66,MZ),200); R=Pessoa('moreno'); T=Pessoa('branco')
    # Ravi em pe com as contas numa mao e a chave do carro na outra
    R.zera(); R.lug(UX+.02,12.72,172); R.hip=np.array([0,-.02,-.02]); R.rot('Spine',5); R.rot('Spine1',4); R.rot('Spine2',3,0,-4); R.pes((.13,-.04),(-.13,.05)); R.mao('Left',(.20,-.33,1.06),(-.35,-1,.15),(-.75,.05,-.6),(.65,.25,1.0)); c,n=R.pinca('Left'); 
    for i,t in enumerate(('c2.png','c3.png','c1.png')): f=papel_mao(t,c+n*.0012*i,n,V(.35,.75,.55)+V(.05*i,0,0),(.05,-.07),seed=7,on=.0022)
    R.mao('Right',(-.24,-.36,1.03),(.10,-1,.10),(.85,.1,-.5),(-.6,.2,1.0)); c,n=R.pinca('Right',.012,('Index',),(52,60,40)); k=molho((0,0,0),0,True); k.rotation_euler=(0,math.radians(80),math.radians(20)); k.location=c+V(0,0,-.012)
    R.cara(browDown=.25,mouthPress=.15,jawOpen=.10,mouthSmileRight=.12); al=(UX,14.4,Z+1.45); R.cabeca(al,.85); R.olha(al); R.aplica()
    # Theo se levantando
    T.zera(); T.lug(UX,14.48,4); T.hip=np.array([0,-.10,-.13]); T.L['Hips']=rx(12); T.rot('Spine',8); T.rot('Spine1',5); T.rot('Spine2',2); T.pes((.15,-.22),(-.14,-.05)); T.pousa('Right',MZ,(-.22,-.62,.80),(.25,-1,-.05),(0,0,-1),(-.65,.0,1.0),dobra=(8,12,8),polegar=(0,6,4)); T.pousa('Left',MZ,(.23,-.55,.80),(-.25,-1,-.05),(0,0,-1),(.65,.0,1.0),dobra=(9,14,9),polegar=(0,6,4))
    T.cara(mouthSmile=.55,browOuterUp=.4,browInnerUp=.3,jawOpen=.15,cheekSquint=.3); al=(UX,12.72,Z+1.66); T.cabeca(al,.85); T.olha(al); T.aplica()
    brilho((-.76,13.52,Z+1.35),R,.3,8); brilho((-.76,13.52,Z+1.35),T,-.3,8)
    fim((-.76,13.52,Z+1.35),(-2.42,13.58,Z+1.27),21,(-2.42,13.4,Z+1.4),5.6)
if T_=='t6':
    ab=-9; cenario(ab,CH0); R=Pessoa('moreno'); T=Pessoa('branco'); an=math.radians(ab); hx=-3-1.03/2; r_=1.03-.07-.085; ma=np.array([hx+r_*math.cos(an)-.066*math.sin(an),5+r_*math.sin(an)+.066*math.cos(an),1.055+F0])
    R.zera(); R.lug(-2.99,5.33,4); R.rot('Hips',4); R.rot('Spine',5); R.rot('Spine1',3); R.rot('Spine2',2,0,-7); R.pes((.10,-.24,.105),(-.11,.20,.135)); a=R.w2a(ma); R.mao('Left',a+V(.030,.088,.052),(-.30,-1,-.42),(0,-.40,-1),(.5,.45,.9),dobra=(48,60,30),polegar=(14,18,12)); R.mao('Right',(-.29,-.04,.86),(0,-.25,-1),(1,0,-.1),(-.55,.4,1.1)); c,n=R.pinca('Right',.012,('Index',),(52,60,40)); k=molho((0,0,0),0,True); k.rotation_euler=(0,math.radians(82),math.radians(70)); k.location=c+V(0,0,-.012); R.cara(); R.cabeca((-2.6,4.2,Z+1.3),.7); R.aplica()
    T.zera(); T.lug(-3.60,6.62,-14); T.hip=np.array([0,0,-.02]); T.rot('Hips',1,0,4); T.rot('Spine2',1,0,-5); T.pes((.10,.18,.13),(-.10,-.22)); T.mao('Left',(.31,-.10,.86),(0,-.25,-1),(-1,0,-.1),(.55,.4,1.1),dobra=(20,28,20)); T.mao('Right',(-.30,.08,.84),(0,-.1,-1),(1,0,0),(-.5,.5,1.1),dobra=(20,28,20)); T.cara(mouthSmile=.4); T.cabeca(R.olho(),.8); T.olha(R.olho()); T.aplica()
    o=luz('AREA',(-1.3,8.3,Z+2.3),(-3.1,5.6,Z+1.1),34,(1,.86,.70),1.2); o.visible_camera=False
    print('alcance',np.linalg.norm(R.a2w(R.fk()[1]['LeftHand'])-R.a2w(a+V(.030,.088,.052))))
    fim((-2.30,8.05,Z+1.6),(-3.26,5.3,Z+1.18),32,(-2.9,5.6,Z+1.3),5.6,ex=1.05)
