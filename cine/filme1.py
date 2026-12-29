import sys; PL_=sys.argv[1]; sys.argv=['x','nada']
from tomadas import *; from ual import *; import roteiro,boca
FPS=12
PLN={p['n']:p for p in roteiro.monta()}
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a)))) if b>a else float(x>=a)
def ruido(t,s,f=.35): return (math.sin(t*f*6.28+s*1.7)+.6*math.sin(t*f*6.28*1.73+s*3.1)+.35*math.sin(t*f*6.28*2.9+s*5.3))/1.95
class Trilha:
    # chaves (tempo, dict de vetores/numeros), passagem suave entre elas
    def __init__(s,K): s.K=sorted(K,key=lambda k:k[0])
    def __call__(s,t):
        K=s.K
        if t<=K[0][0]: return K[0][1]
        if t>=K[-1][0]: return K[-1][1]
        for a,b in zip(K,K[1:]):
            if a[0]<=t<=b[0]:
                k=ss(a[0],b[0],t); o={}
                for q in b[1]:
                    x,y=a[1].get(q),b[1][q]
                    if x is None: x=0 if np.isscalar(y) else y
                    o[q]=x*(1-k)+y*k if np.isscalar(y) else np.array(x,float)*(1-k)+np.array(y,float)*k
                for q in a[1]:
                    if q not in b[1]: o[q]=a[1][q]*(1-k) if np.isscalar(a[1][q]) else a[1][q]
                return o
def esp(pos,dedos,palma,polo,dobra=(18,26,18),polegar=(4,8,6),abre=0): return dict(pos=V(*pos),dedos=V(*dedos),palma=V(*palma),polo=V(*polo),dobra=V(*dobra),polegar=V(*polegar),abre=float(abre))
class Ator:
    def __init__(s,k,seed): s.p=Pessoa(k); s.rt=Retarget(s.p); s.seed=seed; s.falas=[]; s.expr=Trilha([(0,{})]); s.olho=lambda t:olhoR; s.cab=lambda t:(.85,0); s.pisca=[]; s.E=s.D=None; s.incl=lambda t:12.; s.dy=lambda t:0.; r=np.random.RandomState(seed); q=.6+r.rand()*1.5; s.B=[]
    def prepara(s,plano,quem):
        r=np.random.RandomState(s.seed+sum(map(ord,plano['n']))); s.falas=[(a,d,boca.trilha(roteiro.TX[l][1],d,**AUD.get(l,{}))) for l,a,d in plano['falas'] if roteiro.TX[l][0]==quem]; t=.5+r.rand()*1.6; s.B=[]
        while t<plano['d']: s.B.append(t); t+=1.9+r.rand()*3.2
        s.ruim=r.rand()*50
    def fala(s,t):
        for a,d,f in s.falas:
            if a<=t<a+d: return f(t-a),f.forca(t-a)
        return {},0.
    def forca(s,t):  # energia da fala, macia
        return float(np.mean([s.fala(t+q)[1] for q in np.linspace(-.18,.18,9)]))/.3
    def rosto(s,t,alvo):
        e=dict(s.expr(t)); v,_=s.fala(t); 
        for k,x in v.items():
            b=e.get(k,0); e[k]=min(1.1,max(b*.55 if k in('mouthSmile','mouthPress','mouthFrown') else b*.3,0)+x)
        if v: e['mouthPress']=v.get('mouthPress',0)
        f=s.forca(t); e['browInnerUp']=e.get('browInnerUp',0)+.10*max(0,ruido(t,s.seed+9,.7))*(1 if f>.2 else .3); b=0
        for q in s.B: d=t-q; b=max(b,ss(-.07,0,d)*(1-ss(.03,.17,d)))
        e['eyeBlink']=min(1,b+.05); s.p.cara(**e); u=t+s.ruim; sc=V(ruido(math.floor(u*1.1),s.seed,.77)*.035,0,ruido(math.floor(u*1.1+.5),s.seed+3,.61)*.02); s.p.olha(np.array(alvo)+sc); 
        return e
    def sentado(s,t,y,h,x=UX,cab=True):
        p=s.p; u=t+s.ruim; p.zera(); p.lug(x,y,h); p.senta(incl=s.incl(t),frente=s.dy(t)); br=math.sin(u*6.28*.27); f=s.forca(t); n=lambda i,q=.21:ruido(u,s.seed+i,q)
        p.L['Spine']=p.L['Spine']@eul(n(1)*1.3,n(2)*1.2,n(3)*1.6); p.L['Spine1']=p.L['Spine1']@eul(-.7*br+n(4)*.6,n(5)*.8,n(6)*1.2); p.L['Spine2']=p.L['Spine2']@eul(-.6*br,0,n(7)*1.0)
        for S,g in(('Left',1),('Right',-1)): p.L[S+'Shoulder']=p.L[S+'Shoulder']@ry(-g*(.9*br+f*1.2*max(0,n(8+g,.5))))
        p.pes((.15,-.40),(-.13,-.30)); s.bracos(t); s.cabeca(t)
    def bracos(s,t):
        for S,T in(('Left',s.E),('Right',s.D)):
            if T is None: continue
            k=T(t); 
            if k is None: continue
            u=t+s.ruim; w=k.get('solto',0); q=np.array(k['pos'])+w*V(ruido(u,s.seed+20,.5),ruido(u,s.seed+21,.5),ruido(u,s.seed+22,.6))*.010+V(0,0,.018*w*s.forca(t)); M=s.p.base[1].T; s.p.mao(S,s.p.w2a(q),M@k['dedos'],M@k['palma'],s.p.w2a(k['polo']),dobra=k['dobra'],polegar=k['polegar'],abre=k['abre'])
            if k.get('tres',0)>0:
                ax=np.cross(s.p.pal[S][:,0],s.p.pal[S][:,1]); w=k['tres']
                for j,g in((1,88),(2,95),(3,60)): b=f'{S}HandPinky{j}'; s.p.L[b]=Ro.from_rotvec(ax*math.radians(g*w)).as_matrix()
            if 'pinca' in k and k['pinca']>.5: 
                for b,m in s.dp[S].items(): s.p.L[b]=m
    def cabeca(s,t):
        p=s.p; al=s.olho(t); k,ti=s.cab(t); u=t+s.ruim; f=s.forca(t); p.cabeca(al,k,ti+ruido(u,s.seed+11,.23)*1.8); nod=-2.6*f*max(0,ruido(u,s.seed+12,.95))+ruido(u,s.seed+13,.3)*.9; p.L['Head']=p.L['Head']@eul(nod+2.2*f*max(0,ruido(u,s.seed+15,1.2)),0,ruido(u,s.seed+14,.27)*1.6+f*ruido(u,s.seed+16,.8)*1.5); s.rosto(t,al)
    def capta(s,S,**k):  # guarda a pose atual do punho em coordenadas do mundo
        R,P=s.p.fk(); return P
def apoio(a,S,pos,dedos,palma,polo,**k):
    # mao pousada na mesa, resolvida com o corpo na posicao: vira alvo fixo no mundo
    fo=k.pop('folga',.0075); a.p.pousa(S,MZ,pos,dedos,palma,polo,folga=fo,**k); R,P=a.p.fk(); M=a.p.base[1]; return dict(pos=a.p.a2w(P[S+'Hand']),dedos=M@V(*dedos),palma=M@V(*palma),polo=a.p.a2w(V(*polo)),dobra=V(*k.get('dobra',(10,15,12))),polegar=V(*k.get('polegar',(0,0,0))),abre=0.,solto=0.)
def gesto(a,pos,dedos,palma,polo,dobra=(18,26,18),polegar=(4,8,6),abre=4,solto=1.):
    M=a.p.base[1]; return dict(pos=a.p.a2w(V(*pos)),dedos=M@V(*dedos),palma=M@V(*palma),polo=a.p.a2w(V(*polo)),dobra=V(*dobra),polegar=V(*polegar),abre=float(abre),solto=float(solto))
AUD={}
_a='/home/claude/cine/audio.json'
if os.path.exists(_a):
    for l,q in json.load(open(_a)).items(): AUD[l]=dict(env=np.array(q['env']),marcas=q.get('marcas'))
CAMS={'W':((-1.02,15.05,Z+1.55),(-3.25,11.65,Z+1.08),25,5.6),'A':((-2.05,12.05,Z+1.50),(-2.33,14.1,Z+1.14),42,3.2),'B':((-1.90,15.05,Z+1.50),(-2.36,12.9,Z+1.12),42,3.2),'C':((UX+.40,13.82,Z+1.36),(UX+.05,12.86,Z+1.335),52,4),'D':((UX+.46,13.22,Z+1.36),(UX+.00,14.22,Z+1.33),52,4),'N':((-2.52,13.60,MZ+.42),(-2.50,13.345,MZ),34,4),'K':((-2.20,13.18,MZ+.24),(-2.70,13.70,MZ+.03),42,4),'L':((-.76,13.52,Z+1.35),(-2.42,13.58,Z+1.27),21,5.6),'S':None}
RY,TY=12.78,14.34
class Cena:
    def __init__(s,n):
        s.pl=PLN[n]; s.n=n; c=s.cam=s.pl['cam']; s.d=s.pl['d']; s.nq=int(round(s.d*FPS)); s.obj=[]; ab={'W':-68,'S':0}.get(c,0); ch0=c in 'WK' or n in('p03','p04'); s.pt=None
        s.sc=cenario(ab,CH0 if ch0 else CH); s.cad=[o for o in s.sc.objects if o.name.startswith('cadeira') and o.location.z>-50]
        if c!='S': mesa(c!='L')
        s.R=Ator('moreno',3); s.T=Ator('branco',8); s.R.prepara(s.pl,'R'); s.T.prepara(s.pl,'T'); getattr(s,'m_'+c)()
        s.fig=set(s.R.p.o.values())|set(s.T.p.o.values())
    # ------------- mesa: poses de base
    def base_sent(s):
        R,T=s.R,s.T; R.incl=lambda t:5.; T.incl=lambda t:5.; R.sentado(0,RY,180); T.sentado(0,TY,0)
        s.re=apoio(R,'Left',(.13,-.50,.80),(-.85,-.55,-.05),(0,0,-1),(.6,-.05,.45),dobra=(14,20,14),polegar=(2,8,6),folga=.034); s.rd=apoio(R,'Right',(-.17,-.47,.80),(.80,-.62,-.03),(0,0,-1),(-.6,-.05,.45),dobra=(10,14,10),polegar=(0,6,4)); s.te=apoio(T,'Left',(.20,-.52,.80),(-.65,-.8,-.02),(0,0,-1),(.52,.04,.35),dobra=(9,13,9),polegar=(0,6,4)); s.td=apoio(T,'Right',(-.18,-.50,.80),(.65,-.8,-.02),(0,0,-1),(-.52,.04,.35),dobra=(10,14,10),polegar=(0,6,4))
        R.E=Trilha([(0,s.re)]); R.D=Trilha([(0,s.rd)]); T.E=Trilha([(0,s.te)]); T.D=Trilha([(0,s.td)]); s.eR=R.p.olho(); s.eT=T.p.olho(); R.olho=lambda t:s.eT; T.olho=lambda t:s.eR; R.cab=lambda t:(.9,0); T.cab=lambda t:(.92,0)
    def f_sent(s,t): s.R.sentado(t,RY,180); s.T.sentado(t,TY,0)
    def chave_theo(s,p=(-2.66,13.66,MZ),r=200): return molho(p,r)
    def m_A(s):
        s.base_sent(); T,R=s.T,s.R; n=s.n; brilho(CAMS['A'][0],T.p,.55,9); s.f=s.f_sent; L=[(a,b) for _,a,b in s.pl['falas']]; a,d=L[0] if L else(0,1); g=lambda *q,**k:gesto(T,*q,**k)
        AL=g((-.22,-.42,1.00),(.10,-.75,.55),(.80,.05,.55),(-.46,.06,.45),dobra=(20,26,18),polegar=(-6,6,4)); PA=g((-.27,-.40,1.02),(-.25,-.80,.40),(.35,.25,.85),(-.50,.06,.45),dobra=(12,16,10),polegar=(-8,4,2),abre=7); PE=g((.27,-.40,1.02),(.25,-.80,.40),(-.35,.25,.85),(.50,.06,.45),dobra=(12,16,10),polegar=(-8,4,2),abre=7)
        sor=dict(mouthSmile=.45,cheekSquint=.25,browOuterUp=.25,browInnerUp=.15); s.chave_theo()
        if n=='p04': return s.senta_theo()
        T.expr=Trilha([(0,sor)])
        if n=='p06': T.D=Trilha([(0,s.td),(a+.1,s.td),(a+.7,AL),(a+1.7,AL),(a+2.4,PA),(a+d-.3,PA),(a+d+.5,s.td)]); T.expr=Trilha([(0,sor),(a+.5,dict(sor,browOuterUp=.45,browInnerUp=.35))]); T.incl=lambda t:5+4*ss(a,a+1,t)
        if n=='p08': PO=g((-.33,-.30,1.10),(-.55,-.10,.80),(.5,-.6,.1),(-.55,.10,.55),dobra=(70,85,60),polegar=(-14,2,0)); T.D=Trilha([(0,s.td),(a+.8,s.td),(a+1.5,PO),(a+3.0,PO),(a+3.7,s.td)]); T.incl=lambda t:7.; T.expr=Trilha([(0,dict(browInnerUp=.2,mouthSmile=.15)),(a+1,sor)])
        if n=='p10': T.D=Trilha([(0,s.td),(a+.35,PA),(a+1.5,PA),(a+2.2,AL),(a+4.8,AL),(a+5.4,PA),(a+d+.3,s.td)]); T.E=Trilha([(0,s.te),(a+.35,PE),(a+1.5,PE),(a+2.2,s.te)]); T.incl=lambda t:5+5*ss(a,a+.8,t); T.expr=Trilha([(0,dict(browDown=.25,mouthSmile=.1)),(a+1.6,dict(browOuterUp=.3,browInnerUp=.2,mouthSmile=.15)),(a+5,dict(sor,mouthSmile=.6))])
        if n=='p10c': T.D=Trilha([(0,s.td),(a,s.td),(a+.45,PA),(a+1.6,PA),(a+2.3,s.td),(a+3,AL),(a+4.8,AL),(a+5.5,s.td)]); T.E=Trilha([(0,s.te),(a,s.te),(a+.45,PE),(a+1.6,PE),(a+2.3,s.te)]); T.expr=Trilha([(0,sor),(a+.4,dict(browInnerUp=.6,browOuterUp=.4,mouthShrugLower=.35,mouthFrown=.25)),(a+1.8,dict(browOuterUp=.2,mouthSmile=.2))]); T.cab=lambda t:(.88,5*ss(a,a+.5,t)*(1-ss(a+1.5,a+2.2,t)))
        if n=='p10e': TR=g((-.22,-.34,1.10),(.10,-.12,.99),(.35,-1,-.10),(-.46,.06,.55),dobra=(2,4,2),polegar=(34,40,28),abre=9,solto=.5); TR['tres']=1.; T.D=Trilha([(0,s.td),(a-.15,s.td),(a+.35,TR),(a+d+.1,TR),(a+d+.7,s.td)]); T.expr=Trilha([(0,sor),(a+.2,dict(mouthSmile=.6,cheekSquint=.4,browOuterUp=.5,browInnerUp=.2))])
        if n=='p12': PT=g((-.16,-.50,.97),(.10,-.75,-.60),(.30,-.55,.70),(-.48,.04,.45),dobra=(12,18,12),polegar=(-4,6,4),abre=5); T.D=Trilha([(0,s.td),(a+.5,PA),(a+3.2,PA),(a+3.9,PT),(a+5.2,PT)]); T.expr=Trilha([(0,dict(browOuterUp=.45,mouthSmile=.25,browInnerUp=.2)),(a+4,dict(browInnerUp=.35,mouthSmile=.35))]); T.olho=lambda t:s.eR if t<a+3.7 or t>a+5.1 else V(-2.45,13.35,MZ+.05); T.cab=lambda t:(.92-.35*ss(a+3.6,a+4,t),0)
    def senta_theo(s):
        T,R=s.T,s.R; cad=min(s.cad,key=lambda o:abs(o.location.x-UX)+abs(o.location.y-14.16)); a,d=[(a,b) for _,a,b in s.pl['falas']][0]; y0=14.16; puxa=lambda t:y0+(14.42-y0)*ss(.45,1.15,t)-(14.42-14.28)*ss(2.5,3.1,t); T.expr=Trilha([(0,dict(mouthSmile=.35,browOuterUp=.2)),(a+.2,dict(mouthSmile=.65,cheekSquint=.45,browOuterUp=.45,browInnerUp=.1))])
        ini=1.75; fimc=ini+1.3
        def f(t):
            R.sentado(t,RY,180); cad.location.y=puxa(t); x=-2.90+(UX+2.90)*ss(1.0,1.9,t); y=14.62-(.62-(TY-.27-14.0))*ss(.95,1.8,t); p=T.p; p.zera(); u=t+T.ruim
            q=T.rt.pose('Idle_Loop',u,True) if t<ini else alivia(T.rt.pose('Sitting_Enter',(t-ini)),.55,.85); 
            if ini-.35<t<ini: q=mistura(q,alivia(T.rt.pose('Sitting_Enter',0),.55,.85),ss(ini-.35,ini,t))
            if t<1.95 and t>.95: # passo de lado
                w=math.sin(math.pi*(t-.95)); q['hip']=q['hip']+V(0,0,.0)
            p.lug(x,y,0); p.L.update({b:v for b,v in q['L'].items()}); p.hip=q['hip'].copy()
            # inclina para alcancar o encosto
            lz=1-ss(1.3,1.8,t); p.L['Spine']=rx(14*lz)@p.L['Spine']; p.L['Spine1']=rx(8*lz)@p.L['Spine1']
            k=ss(fimc-.35,fimc+.35,t); 
            if k>0:
                S0=dict(L={b:v.copy() for b,v in p.L.items()},hip=p.hip.copy()); 
                # mundo: raiz do clipe -> raiz sentada
                T.sentado(t,TY,0); S1=dict(L={b:v.copy() for b,v in p.L.items()},hip=p.hip.copy()+V(0,TY-y,0)); m=mistura(S0,S1,k); p.lug(x,y,0); p.L.update(m['L']); p.hip=m['hip']; 
            else:
                # mao esquerda no alto do encosto
                m=1-ss(1.35,1.75,t); 
                if m>0:
                    alv=V(UX-.13,puxa(t)+.245,F0+.905); E=esp(alv+V(-.03,.085,.035),(.15,-1,-.12),(0,-.10,-1),(-2.2,15.0,F0+1.0),dobra=(55,60,35),polegar=(6,14,10)); L0={b:v.copy() for b,v in p.L.items()}; M=p.base[1].T; p.mao('Left',p.w2a(E['pos']),M@E['dedos'],M@E['palma'],p.w2a(E['polo']),dobra=E['dobra'],polegar=E['polegar']); p.L.update(mistura(dict(L=L0,hip=p.hip),dict(L=dict(p.L),hip=p.hip),m)['L'])
                T.cabeca(t)
        s.f=f
        # posicao final conferida: raiz sentada
    def m_B(s):
        s.base_sent(); T,R=s.T,s.R; n=s.n; brilho(CAMS['B'][0],R.p,-.55,9); s.f=s.f_sent; a,d=[(a,b) for _,a,b in s.pl['falas']][0]; g=lambda *q,**k:gesto(R,*q,**k); 
        if n!='p03': s.chave_theo()
        des=dict(browDownLeft=.5,browOuterUpRight=.45,eyeSquint=.3,mouthFrown=.2,mouthPress=.2); MA=g((-.24,-.42,.98),(-.10,-.85,.30),(.45,.15,.85),(-.52,.06,.40),dobra=(14,20,14),polegar=(-8,4,2),abre=5)
        R.expr=Trilha([(0,des)])
        if n=='p03':
            T.f0=1; T.olho=lambda t:s.eR; R.olho=lambda t:V(-2.55,13.3,MZ) if t<a-.1 or a+1.2<t<a+1.7 else V(-2.80,14.55,Z+1.62); R.cab=lambda t:(.55+.35*ss(a-.2,a+.2,t),2); R.expr=Trilha([(0,dict(browDown=.35,mouthPress=.3)),(a,dict(browDown=.1,browOuterUp=.2,mouthFrown=.1)),(a+1.4,dict(browInnerUp=.35,mouthPress=.25,mouthFrown=.3))])
            def f(t): R.sentado(t,RY,180); T.p.zera(); q=T.rt.pose('Idle_Loop',t,True); T.p.lug(-2.90,14.62,0); T.p.L.update(q['L']); T.p.hip=q['hip']; T.cabeca(t)
            s.f=f
        if n=='p05': R.expr=Trilha([(0,dict(browDown=.3,mouthPress=.3,mouthFrown=.15)),(a+1.2,dict(browOuterUpRight=.55,browDownLeft=.35,mouthSmileLeft=.25,eyeSquint=.2))]); R.cab=lambda t:(.9,-4*ss(a,a+1,t))
        if n=='p07': R.expr=Trilha([(0,dict(browDown=.25)),(a+.4,dict(des,browOuterUpRight=.7))]); R.cab=lambda t:(.9,5*ss(a,a+.6,t))
        if n=='p09': R.expr=Trilha([(0,dict(browOuterUp=.35,mouthPress=.3)),(a+.8,dict(browOuterUp=.5,mouthSmileRight=.30,eyeSquint=.3)),(a+d+.3,dict(browDown=.2,mouthPress=.35))]); R.cab=lambda t:(.86,-6*ss(a,a+.7,t))
        if n in('p10b','p10d'): R.expr=Trilha([(0,des),(a,dict(browDown=.5,eyeSquint=.35)),(a+d,dict(des))]); R.incl=lambda t:5+3*ss(0,a+.4,t)
        if n=='p11': R.D=Trilha([(0,s.rd),(a+.1,s.rd),(a+.7,MA),(a+2.0,MA),(a+2.7,s.rd)]); R.expr=Trilha([(0,dict(browOuterUp=.5,browInnerUp=.3)),(a+.5,dict(browOuterUp=.6,browInnerUp=.4,eyeWide=.3)),(a+2.4,dict(browDown=.55,eyeSquint=.4,mouthFrown=.25))]); R.incl=lambda t:5+4*ss(a+2,a+2.8,t)
    def m_C(s):
        s.base_sent(); R,T=s.R,s.T; s.chave_theo(); a,d=[(a,b) for _,a,b in s.pl['falas']][0]; n=s.n; brilho((UX+.4,13.7,Z+1.3),R.p,-.45,4.5); s.f=s.f_sent; R.expr=Trilha([(0,dict(browInnerUp=.30,browDown=.40,eyeSquint=.18,mouthFrown=.15))]); s.empurra=(.20,s.d) if n=='p14' else (.05,s.d)
        if n=='p14': b=a+2.0; R.olho=lambda t:V(-2.5,13.4,MZ) if t<a-.05 or a+1.9<t<a+2.7 else s.eT; R.cab=lambda t:(.70+.22*ss(a-.2,a+.2,t)-.25*ss(a+1.8,a+2.1,t)+.25*ss(a+2.7,a+3.0,t),2); R.expr=Trilha([(0,dict(browInnerUp=.45,mouthPress=.35)),(a+.3,dict(browDown=.45,eyeSquint=.2)),(a+2.2,dict(browInnerUp=.55,browDown=.25,mouthFrown=.25)),(a+5.2,dict(browDown=.55,browInnerUp=.25,eyeSquint=.2)),(a+d+.3,dict(browInnerUp=.4,mouthPress=.4,browDown=.3))])
        if n=='p16': R.expr=Trilha([(0,dict(browDown=.35,browInnerUp=.2)),(a+.3,dict(browDown=.2,browOuterUpLeft=.4,browInnerUp=.35,eyeSquint=.15))]); R.cab=lambda t:(.92,4*ss(a,a+.5,t))
        if n=='p18': R.expr=Trilha([(0,dict(browInnerUp=.5,mouthPress=.2)),(a+.6,dict(browInnerUp=.3,browDown=.3)),(a+d,dict(browInnerUp=.35,mouthSmileLeft=.18))])
        if n=='p20': R.expr=Trilha([(0,dict(browInnerUp=.3,browDown=.2)),(a+.4,dict(browInnerUp=.55,eyeWide=.12))]); R.incl=lambda t:5+3*ss(0,1.2,t)
    def m_D(s):
        s.base_sent(); R,T=s.R,s.T; s.chave_theo(); a,d=[(a,b) for _,a,b in s.pl['falas']][0]; n=s.n; brilho((UX+.46,13.35,Z+1.3),T.p,.45,6); s.f=s.f_sent; s.empurra=(.06,s.d); ser=dict(browInnerUp=.5,mouthFrown=.12)
        T.expr=Trilha([(0,ser)])
        if n=='p15': T.olho=lambda t:s.eR if t<.35 else V(-2.35,13.4,MZ+.05); T.cab=lambda t:(.92-.45*ss(.25,.7,t),-3*ss(.3,.8,t)); T.expr=Trilha([(0,dict(mouthSmile=.40,browOuterUp=.2,cheekSquint=.2)),(.6,dict(browInnerUp=.55,mouthFrown=.18,mouthPress=.15))])
        if n=='p17': T.olho=lambda t:V(-2.35,13.4,MZ+.05) if a+.7<t<a+1.4 or a+4.9<t<a+5.6 else s.eR; T.cab=lambda t:(.88,-3+4*ruido(t,2,.12)); T.expr=Trilha([(0,ser),(a+1.5,dict(browInnerUp=.65,browDown=.2)),(a+5.6,dict(browInnerUp=.45,browOuterUp=.2,mouthSmile=.08)),(a+d,ser)])
        if n=='p19': T.expr=Trilha([(0,ser),(a+.5,dict(browOuterUp=.3,mouthSmile=.18)),(a+3.6,dict(browDown=.25,browInnerUp=.3)),(a+d,dict(browInnerUp=.4,mouthPress=.15))]); T.cab=lambda t:(.92,3*ss(a,a+.5,t)-5*ss(a+3.5,a+4.2,t))
        if n=='p21': T.expr=Trilha([(0,dict(browInnerUp=.45)),(a+.3,dict(browInnerUp=.35,mouthSmile=.18)),(s.d,dict(mouthSmile=.38,cheekSquint=.2,browInnerUp=.2))])
    def m_N(s):
        s.base_sent(); s.f=s.f_sent
        for T_ in(s.R.E,s.R.D): T_.K=[(a,{**b,'pos':b['pos']+V(0,-.085,0)}) for a,b in T_.K]
        void=0; s.chave_theo(); s.empurra=(.05,s.d)
    # ------------- plano aberto: Theo chega
    def m_W(s):
        R,T=s.R,s.T; brilho(CAMS['W'][0],R.p,.4,8) if 0 else None; ravi_contas(R.p); 
        # refaz pinca e guarda dedos
        p=R.p; ravi_contas(p,papel_=False); P=p.fk(); dl={b:p.L[b].copy() for b in p.ord if b.startswith('LeftHand') and b!='LeftHand'}; R.dp={'Left':dl}; M=p.base[1]; pl=V(-.45,-1,.25); s.re=dict(pos=p.a2w(P[1]['LeftHand']),dedos=M@V(-.45,-1,.25),palma=M@V(-.65,.05,-.75),polo=p.a2w(V(.6,-.05,.6)),dobra=V(20,20,20),polegar=V(0,0,0),abre=0.,solto=0.,pinca=1.); s.rd=dict(pos=p.a2w(P[1]['RightHand']),dedos=M@V(.25,-1,-.02),palma=M@V(.05,0,-1),polo=p.a2w(V(-.55,-.1,.5)),dobra=V(10,14,10),polegar=V(0,6,4),abre=0.,solto=0.)
        folha=[o for o in bpy.data.objects if o.name.startswith('papel') and o.data.materials[0].name.startswith('papel_c4')][0]; p.aplica(); cola(folha,p,'LeftHand'); s.obj.append(folha)
        v=lambda q,**k:{**q,**k}; r2=v(s.rd,pos=s.rd['pos']+V(-.05,.03,0)); R.E=Trilha([(0,s.re),(1.6,v(s.re,pos=s.re['pos']+V(.0,-.015,.02))),(3.2,s.re),(8,v(s.re,pos=s.re['pos']+V(.01,.01,-.01)))]); R.D=Trilha([(0,s.rd),(.9,s.rd),(1.5,r2),(4,r2),(4.8,s.rd)]); R.incl=lambda t:15.; a=[x for _,x,_ in s.pl['falas']]; D_=[x for _,_,x in s.pl['falas']]
        pap=V(UX-.10,13.20,MZ+.12); R.olho=lambda t:pap if t<a[1]+1.6 or t>a[1]+D_[1]+.3 else T.p.olho() if hasattr(T,'pronto') else pap; R.cab=lambda t:(.80-.15*ss(a[1]+1.5,a[1]+1.9,t),0); R.expr=Trilha([(0,dict(browDown=.4,eyeSquint=.12,mouthPress=.35)),(a[1],dict(browDown=.35)),(a[1]+1.8,dict(browOuterUpRight=.4,browDown=.2)),(a[2],dict(browDown=.3,mouthPress=.3))])
        # caminho: porta, sala, passa pela cozinha e chega na mesa
        PT_=np.array([(-3.05,4.5),(-3.05,6.0),(-3.55,8.0),(-4.35,10.1),(-4.75,12.0),(-4.75,13.8),(-4.2,14.85),(-3.0,14.8)]); from scipy.interpolate import CubicSpline; q=np.r_[0,np.cumsum(np.linalg.norm(np.diff(PT_,axis=0),axis=1))]; cs=CubicSpline(q,PT_); lt=np.linspace(0,q[-1],400); X=cs(lt); al=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]
        VEL=vel_passo(T,'Walk_Loop')
        T.expr=Trilha([(0,dict(mouthSmile=.55,cheekSquint=.35,browOuterUp=.25)),(a[2]-.2,dict(mouthSmile=.25,browInnerUp=.5,browOuterUp=.4)),(a[2]+1.5,dict(mouthSmile=.5,cheekSquint=.3))]); T.olho=lambda t:R.p.olho(); T.cab=lambda t:(.80,0)
        def f(t):
            R.sentado(t,RY,180); p=T.p; dist=VEL*.86*max(0,t); u=np.interp(dist,al,lt); x,y=cs(u); dx,dy=cs(u,1); h=math.degrees(math.atan2(dx,-dy)); q=T.rt.pose('Walk_Loop',.86*t,True); p.zera(); p.lug(x,y,h); p.L.update(q['L']); p.hip=q['hip']
            g=T.dg; 
            for b,m in g.items(): p.L[b]=m
            T.cabeca(t); T.pronto=1; s.chv(t)
        # mao direita segura o molho de chaves
        T.p.zera(); T.p.mao('Right',(-.30,-.10,.86),(0,-.2,-1),(1,0,0),(-.5,.5,1.1)); T.p.pinca('Right',.012,('Index',),(48,58,40)); T.dg={b:T.p.L[b].copy() for b in T.p.ord if b.startswith('RightHand') and b!='RightHand'}; k=molho((0,0,0),0); 
        def chv(t): 
            P=T.p.dedos_pts('Right'); c=T.p.a2w((P['Thumb']+P['Index'])/2); k.location=c+V(0,0,-.013); k.rotation_euler=(0,math.radians(84+6*math.sin(t*7)),math.radians(40+T.p.esq.rotation_euler[2]*57.3))
        s.chv=chv; s.obj.append(k); s.f=f
    # ------------- detalhe: chaves na mesa
    def m_K(s):
        s.base_sent(); R,T=s.R,s.T; T.p.zera(); T.p.lug(-2.80,14.36,2); T.p.L['Spine']=rx(22); T.p.L['Spine1']=rx(14); T.p.L['Spine2']=rx(8); c0=V(-2.66,13.66,MZ); M=T.p.base[1]; s.base=dict(T.p.L)
        E=lambda dz,dx=0,dy=0:dict(pos=c0+V(-.045+dx,.135+dy,.088+dz),dedos=V(.25,-.72,-.62),palma=V(.35,-.45,-.80),polo=V(-3.35,14.6,Z+1.0),dobra=V(20,30,20),polegar=V(4,8,6),abre=0.,solto=0.)
        T.p.mao('Right',T.p.w2a(E(0)['pos']),M.T@E(0)['dedos'],M.T@E(0)['palma'],T.p.w2a(E(0)['polo'])); c,n=T.p.pinca('Right',.012,('Index',),(44,54,38)); dg={b:T.p.L[b].copy() for b in T.p.ord if b.startswith('RightHand') and b!='RightHand'}; ab={b:(np.eye(3) if 'Thumb' in b else Ro.from_rotvec(np.cross(T.p.pal['Right'][:,0],T.p.pal['Right'][:,1])*math.radians(16)).as_matrix()) for b in dg}; off=c0-c; print('ajuste da chave',off,flush=True); E2=lambda *q:{**E(*q),'pos':E(*q)['pos']+V(off[0],off[1],off[2]+.016)}; tr=Trilha([(0,E2(.20,-.10,.10)),(.55,E2(.004)),(.80,E2(.0)),(1.0,E2(.034,-.01,.01)),(1.7,E2(.24,-.14,.16))]); k=molho((0,0,0),0)
        def f(t):
            R.sentado(t,RY,180); p=T.p; p.L.update(s.base); e=tr(t); q=lambda v:p.base[1].T@v; p.mao('Right',p.w2a(e['pos']),q(e['dedos']),q(e['palma']),p.w2a(e['polo'])); w=ss(.80,.98,t); p.L.update(mistura(dict(L=dg,hip=p.hip),dict(L=ab,hip=p.hip),w)['L']); P=p.dedos_pts('Right'); c=p.a2w((P['Thumb']+P['Index'])/2)
            if t<.62 or not hasattr(s,'cx'): z=max(MZ,c[2]-.034); s.cx=V(c[0]+.012,c[1]-.012,MZ); (print('chave em',s.cx,flush=True) if .60<t<.70 else 0)
            q=1-ss(.45,.64,t); s.zs=max(MZ,c[2]-.034) if t<.62 else getattr(s,'zs',MZ+.16); k.location=V(s.cx[0],s.cx[1],MZ+(s.zs-MZ)*max(0,1-((t-.62)/.15)**2)) if t>.62 else V(s.cx[0],s.cx[1],max(MZ+.0,c[2]-.012-.02*(1-q))); k.rotation_euler=(0,math.radians(80*q),math.radians(200-140*q)); T.p.cara()
        s.f=f; s.obj.append(k)
    # ------------- plano lateral: a decisao
    def m_L(s):
        R,T=s.R,s.T; s.base_sent(); s.chave_theo(); L=[(a,b) for _,a,b in s.pl['falas']]; cR=min(s.cad,key=lambda o:abs(o.location.x-UX)+abs(o.location.y-12.84)); cT=min(s.cad,key=lambda o:abs(o.location.x-UX)+abs(o.location.y-14.28)); brilho(CAMS['L'][0],R.p,.3,8); brilho(CAMS['L'][0],T.p,-.3,8)
        # contas espalhadas que viram um maco
        PP=[papel(t,(x,y,MZ+.0008*i),r+(180 if t!='c1.png' else 0),seed=i,on=.0018) for i,(t,x,y,r) in enumerate((('c3.png',-2.62,13.30,14),('c2.png',-2.33,13.30,-9),('c5.png',-2.53,13.45,-24),('c1.png',-2.44,13.33,186)),1)]; ini=[(np.array(o.location),o.rotation_euler[2]) for o in PP]; alvo=V(-2.44,13.24,MZ)
        ck=molho((-2.02+.0,13.17,MZ),150,True); ck.location=(-2.14,13.16,MZ); ck0=np.array(ck.location); s.obj+=[ck]+PP
        lev=2.35; rs=dur('Sitting_Exit')*1.25; lv=L[1][0]+.7
        def rav(t):
            p=R.p; 
            if t<lev: R.sentado(t,RY,180); return
            q=alivia(R.rt.pose('Sitting_Exit',(t-lev)/1.25)) if t<lev+rs else R.rt.pose('Idle_Loop',t,True); 
            if lev+rs-.0<=t<lev+rs+.4: q=mistura(alivia(R.rt.pose('Sitting_Exit',9)),q,ss(lev+rs,lev+rs+.4,t))
            y=RY-.27+.0; k=ss(lev,lev+.35,t); y1=12.95-.0; root=RY+.27; p.zera(); p.lug(UX,root,180); p.L.update(q['L']); p.hip=q['hip'].copy()
            if k<1:
                S1=dict(L={b:v.copy() for b,v in p.L.items()},hip=p.hip.copy()); R.sentado(t,RY,180); S0=dict(L={b:v.copy() for b,v in p.L.items()},hip=p.hip.copy()+V(0,.27,0)); m=mistura(S0,S1,k); p.lug(UX,root,180); p.L.update(m['L']); p.hip=m['hip']
            # de pe: recua meio passo e vira um pouco para a porta no fim
            r=ss(lev+.7,lev+1.7,t); g=ss(L[4][0]+1.0,L[4][0]+2.6,t); p.lug(UX+.05*r,root-.22*r,180-8*r-55*g); R.bracos(t); R.cabeca(t)
        def the(t):
            p=T.p
            if t<lv: T.sentado(t,TY,0); return
            root=TY-.27; q=alivia(T.rt.pose('Sitting_Exit',(t-lv)/1.2)) if t<lv+rs else T.rt.pose('Idle_Loop',t,True); 
            if lv+rs<=t<lv+rs+.4: q=mistura(alivia(T.rt.pose('Sitting_Exit',9)),q,ss(lv+rs,lv+rs+.4,t))
            k=ss(lv,lv+.35,t); p.zera(); p.lug(UX,root,0); p.L.update(q['L']); p.hip=q['hip'].copy()
            if k<1: S1=dict(L={b:v.copy() for b,v in p.L.items()},hip=p.hip.copy()); T.sentado(t,TY,0); S0=dict(L={b:v.copy() for b,v in p.L.items()},hip=p.hip.copy()+V(0,-(-.27),0)); m=mistura(S0,S1,k); p.lug(UX,root,0); p.L.update(m['L']); p.hip=m['hip']
            r=ss(lv+.8,lv+1.7,t); p.lug(UX,root+.24*r,6*r); T.bracos(t); T.cabeca(t)
        # maos do Ravi: junta, levanta o maco, pega a chave do carro
        p=R.p; R.sentado(0,RY,180); q=p.a2w; E1=dict(s.re,pos=V(-2.60,13.17,MZ+.055),dedos=V(.55,.80,-.18),palma=V(.30,-.05,-1),dobra=V(16,22,14)); D1=dict(s.rd,pos=V(-2.28,13.17,MZ+.055),dedos=V(-.55,.80,-.18),palma=V(-.30,-.05,-1),dobra=V(16,22,14)); E0=dict(E1,pos=V(-2.74,13.16,MZ+.05)); D0=dict(D1,pos=V(-2.12,13.14,MZ+.05))
        # pose de pe
        p.zera(); p.lug(UX+.05,RY+.05,172); p.hip=V(0,0,0); W=lambda a,b,c,d,**k:dict(gesto(R,a,b,c,d,**k)); EP=W((.19,-.34,1.06),(-.35,-1,.15),(-.75,.05,-.6),(.65,.25,1.0),solto=.4); p.mao('Left',(.19,-.34,1.06),(-.35,-1,.15),(-.75,.05,-.6),(.65,.25,1.0)); c,n=p.pinca('Left'); dl={b:p.L[b].copy() for b in p.ord if b.startswith('LeftHand') and b!='LeftHand'}; EP['pinca']=1.
        maoL=p.fk(); HP=(maoL[0]['LeftHand'],maoL[1]['LeftHand']); f0=papel_mao('c1.png',c,n,V(.35,.75,.55),(.05,-.07),seed=7,on=.0022); bpy.context.view_layer.update(); FM=np.array(f0.matrix_world); bpy.data.objects.remove(f0); A2=np.eye(4); A2[:3,:3]=p.base[1]@HP[0]; A2[:3,3]=p.a2w(HP[1]); rel=np.linalg.inv(A2)@FM   # folha no referencial da mao
        p.mao('Right',(-.24,-.36,1.02),(.10,-1,.10),(.85,.1,-.5),(-.6,.2,1.0)); p.pinca('Right',.012,('Index',),(52,60,40)); dr={b:p.L[b].copy() for b in p.ord if b.startswith('RightHand') and b!='RightHand'}; R.dp={'Left':dl,'Right':dr}
        tk=lev+1.75; DK=dict(pos=ck0+V(-.02,-.115,.075),dedos=V(.10,.80,-.62),palma=V(.0,.62,-.78),polo=V(-1.75,12.5,Z+1.0),dobra=V(24,34,22),polegar=V(6,10,8),abre=0.,solto=0.); DP=W((-.24,-.36,1.02),(.10,-1,.10),(.85,.1,-.5),(-.6,.2,1.0),solto=.4); DP['pinca']=1.; DA=W((-.27,-.12,.90),(.05,-.6,-.8),(1,0,-.1),(-.55,.35,1.1),solto=.3); 
        R.E=Trilha([(0,s.re),(.9,s.re),(1.35,E0),(1.95,E1),(lev,dict(E1,pinca=1.)),(lev+1.1,EP)]); R.D=Trilha([(0,s.rd),(.9,s.rd),(1.35,D0),(1.95,D1),(lev,D1),(lev+.9,DA),(tk,DK),(tk+.12,dict(DK,pinca=1.)),(tk+.9,DP)])
        G=lambda *a,**k:gesto(T,*a,**k); T.p.zera(); T.p.lug(UX,TY-.03,6); T.p.hip=V(0,0,0)
        te2=G((.30,-.10,.90),(-.05,-.5,-.9),(-1,0,-.1),(.5,.5,1.1),solto=.3); td2=G((-.30,-.10,.90),(.05,-.5,-.9),(1,0,-.1),(-.5,.5,1.1),solto=.3); ab1=G((-.32,-.34,1.12),(-.35,-.8,.40),(.25,.25,.9),(-.55,.25,1.0),dobra=(12,16,10),polegar=(-8,4,2),abre=7); ab2=G((.32,-.34,1.12),(.35,-.8,.40),(-.25,.25,.9),(.55,.25,1.0),dobra=(12,16,10),polegar=(-8,4,2),abre=7); a4,d4=L[3]; a2=L[1][0]
        T.E=Trilha([(0,s.te),(lv+.35,s.te),(lv+1.3,te2),(a4+.1,te2),(a4+.7,ab2),(a4+d4-.5,ab2),(a4+d4+.3,te2)]); T.D=Trilha([(0,s.td),(lv+.45,s.td),(lv+1.35,td2),(a4+.1,td2),(a4+.6,ab1),(a4+d4-.4,ab1),(a4+d4+.4,td2)])
        pilha=V(-2.45,13.33,MZ+.03); R.olho=lambda t:pilha if t<lev+.3 else ck0+V(0,0,.05) if lev+1.05<t<tk+.35 else (V(-3,6,Z+1.4) if t>L[4][0]+1.5 else T.p.olho()); T.olho=lambda t:R.p.olho(); R.cab=lambda t:(.80,0); T.cab=lambda t:(.88,0); a3,d3=L[2]; a5=L[4][0]
        R.expr=Trilha([(0,dict(browInnerUp=.35,mouthPress=.35)),(.9,dict(browInnerUp=.25,mouthPress=.45,browDown=.2)),(L[0][0],dict(browDown=.3)),(a3-.1,dict(browDown=.3,browOuterUpRight=.4,eyeSquint=.2)),(a3+d3,dict(mouthSmileLeft=.3,browOuterUp=.3)),(a5,dict(browDown=.3,mouthSmile=.12))]); T.expr=Trilha([(0,dict(browInnerUp=.3)),(L[0][0]+1,dict(mouthSmile=.4,browOuterUp=.3)),(a2,dict(browInnerUp=.5,browOuterUp=.4,mouthFrown=.15)),(a3+d3-.4,dict(browOuterUp=.5,mouthSmile=.2,eyeWide=.15)),(a4+.5,dict(browOuterUp=.5,browInnerUp=.35,mouthSmile=.35)),(a4+d4,dict(mouthSmile=.6,cheekSquint=.4))])
        # respiracao funda no comeco
        R.dy=lambda t:0.; R.incl=lambda t:6-6*ss(0,.55,t)*(1-ss(.55,1.0,t))
        def f(t):
            rav(t); the(t); cR.location.y=12.84-.24*ss(lev+.2,lev+1.1,t); cT.location.y=14.28+.26*ss(lv+.2,lv+1.1,t); q=ss(1.35,1.95,t); fr=R.p.fk(); A=np.eye(4); A[:3,:3]=R.p.base[1]@fr[0]['LeftHand']; A[:3,3]=R.p.a2w(fr[1]['LeftHand']); mao=A@rel; w=ss(lev-.05,lev+.35,t)
            for i,o in enumerate(PP):
                p0=ini[i][0]*(1-q)+(alvo+V(0,.12,.0011*i+.0006))*q; al=math.pi*(1 if i<3 else 1); r0=ini[i][1]; r1=math.pi+.03*(i-1.5); r=r0+((r1-r0+math.pi)%(2*math.pi)-math.pi)*q; Mt=np.eye(4); Mt[:3,:3]=rz(math.degrees(r)); Mt[:3,3]=p0
                if w>0: H=mao.copy(); H[:3,3]+=H[:3,2]*(.0012*i-.002); rot=Slerp([0,1],Ro.from_matrix([Mt[:3,:3],H[:3,:3]/np.linalg.norm(H[:3,:3],axis=0)]))(w).as_matrix(); X=np.eye(4); X[:3,:3]=rot; X[:3,3]=Mt[:3,3]*(1-w)+H[:3,3]*w; Mt=X
                o.matrix_world=Matrix(Mt.tolist())
            P=R.p.dedos_pts('Right'); c=R.p.a2w((P['Thumb']+P['Index'])/2); k=ss(tk+.10,tk+.40,t); ck.location=ck0*(1-k)+(c+V(0,0,-.012))*k; ck.rotation_euler=(0,math.radians(82*k),math.radians(0+20*k))
        s.f=f; s.trav=(L[4][0]-2.2,s.d)
    # ------------- por tras, ate a porta
    def m_S(s):
        R,T=s.R,s.T; po=[o for o in bpy.data.objects if o.name=='porta'][0]; hx=-3-1.03/2; r_=1.03-.07-.085; VEL=vel_passo(R,'Walk_Loop'); chega=2.55; yR=5.33; ab=lambda t:-62*ss(3.45,4.6,t); s.obj.append(po); L1_=bpy.data.lights
        ma=lambda t:(lambda an:V(hx+r_*math.cos(an)-.066*math.sin(an),5+r_*math.sin(an)+.066*math.cos(an),1.055+F0))(math.radians(ab(t)))
        R.p.zera(); R.p.mao('Right',(-.29,-.04,.86),(0,-.25,-1),(1,0,-.1),(-.55,.4,1.1)); R.p.pinca('Right',.012,('Index',),(52,60,40)); dg={b:R.p.L[b].copy() for b in R.p.ord if b.startswith('RightHand') and b!='RightHand'}; ck=molho((0,0,0),0,True); s.obj.append(ck)
        T.olho=lambda t:R.p.olho()+V(0,0,-.1); T.cab=lambda t:(.7,0); T.expr=Trilha([(0,dict(mouthSmile=.35))]); R.olho=lambda t:V(-2.7,4.5,Z+1.25); R.cab=lambda t:(.5,0)
        def anda(A,t,x,yf,fase,cheg,h):
            p=A.p; tt=max(0,cheg-t); y=yf+VEL*.9*tt if t<cheg-.0 else yf; q=A.rt.pose('Walk_Loop',.9*t+fase,True); k=ss(cheg-.25,cheg+.25,t); 
            if k>0: q=mistura(q,A.rt.pose('Idle_Loop',t,True),k)
            p.zera(); p.lug(x,y,h); p.L.update(q['L']); p.hip=q['hip'].copy(); return p
        def f(t):
            av=.55*ss(3.7,4.6,t); p=anda(R,t,-2.99+.02*math.sin(t*2),yR-av,.0,chega,4); p.L['Spine']=rx(5*ss(2.4,3.0,t))@p.L['Spine']
            for b,m in dg.items(): p.L[b]=m
            m=ss(2.45,3.10,t)*(1-ss(4.35,4.6,t)); 
            if m>0:
                L0={b:v.copy() for b,v in p.L.items()}; M=p.base[1].T; al=ma(t)+V(.030,.088,.052); al[2]-=.018*ss(3.2,3.45,t); p.mao('Left',p.w2a(al),(-.30,-1,-.42),(0,-.40,-1),(.5,.45,.9),dobra=(48,60,30),polegar=(14,18,12)); p.L.update(mistura(dict(L=L0,hip=p.hip),dict(L=dict(p.L),hip=p.hip),m)['L'])
            R.cabeca(t); anda(T,t,-3.60,6.75-av*.8,.62,chega+.15,-8); T.cabeca(t); po.rotation_euler[2]=math.radians(ab(t)); P=p.dedos_pts('Right'); c=p.a2w((P['Thumb']+P['Index'])/2); ck.location=c+V(0,0,-.012); ck.rotation_euler=(0,math.radians(82+4*math.sin(t*6)),math.radians(70))
        s.f=f; o=luz('AREA',(-1.3,8.3,Z+2.3),(-3.1,5.6,Z+1.1),34,(1,.86,.70),1.2); o.visible_camera=False; s.vel=VEL; s.cheg=chega
    def camera(s,t):
        c=s.cam
        if c=='S': y=8.75+s.vel*.9*max(0,s.cheg-t)*.92-.5*ss(3.4,4.6,t); b=.008*math.sin(t*9); a=(-2.30,y,Z+1.6+b); al=(-3.22+.20*ss(3.2,4.4,t),y-2.75,Z+1.18+b*.5); camera(a,al,32,(-2.99,s.R.p.base[0][1],Z+1.4),5.6); return
        a,b,l,f=CAMS[c]; a,b=np.array(a),np.array(b)
        if s.n=='p04': b[2]+=.40*(1-ss(1.75,3.0,t)); a[2]+=.10*(1-ss(1.75,3.0,t))
        if hasattr(s,'empurra'): e,d=s.empurra; k=e*ss(0,d,t) if e>.1 else e*t/d; v=nz(b-a); a=a+v*k; b=b+v*k
        if hasattr(s,'trav'): k=ss(*s.trav,t); a=a+V(0,-.62,0)*k; b=b+V(0,-.42,0)*k
        foco={'W':s.R.p.olho(),'A':s.T.p.olho(),'B':s.R.p.olho(),'C':s.R.p.olho(),'D':s.T.p.olho(),'N':b,'K':V(-2.66,13.70,MZ),'L':V(UX,13.4,Z+1.4)}[c]; camera(a,b,l,foco,f)
    def quadro(s,t): s.t=t; s.f(t); s.R.p.aplica(); s.T.p.aplica(); s.camera(t); bpy.context.view_layer.update()
def alivia(q,k=.45,h=.75):
    # levantar sem dobrar demais: costas so inclinadas
    L=dict(q['L'])
    for b,f in(('Hips',h),('Spine',k),('Spine1',k),('Spine2',k)): L[b]=Ro.from_rotvec(Ro.from_matrix(L[b]).as_rotvec()*f).as_matrix()
    return dict(L=L,hip=q['hip'])
_v={}
def vel_passo(A,c):
    # velocidade do pe apoiado: o corpo anda exatamente isso e o pe nao escorrega
    p=A.p; D=dur(c); Y=[]
    for t in np.linspace(0,D,60,endpoint=False): q=A.rt.pose(c,t,True); p.zera(); p.L.update(q['L']); p.hip=q['hip']; R,P=p.fk(); Y.append([(P[S+'ToeBase'][1],P[S+'ToeBase'][2]) for S in('Left','Right')])
    Y=np.array(Y); v=[]; dt=D/60
    for k in(0,1):
        z=Y[:,k,1]; dy=(np.roll(Y[:,k,0],-1)-Y[:,k,0])/dt; m=(z<z.min()+.018)&(dy>.3); v+=list(dy[m])
    return float(np.median(v))
def leve(C):
    for q in(C.R.p,C.T.p):
        for n in('cabelo','raspa'): q.o[n].hide_render=True
        for n in('pele','camisa','calca','gola'):
            for m in q.o[n].modifiers:
                if m.type=='SUBSURF': m.render_levels=0
if __name__=='__main__':
    import time; C=Cena(PL_); (leve(C) if not os.environ.get('CHEIO') else 0); os.makedirs('/tmp/prev',exist_ok=True); s=bpy.context.scene; s.view_settings.exposure=.75; Q=[int(x) for x in os.environ['Q'].split(',')] if os.environ.get('Q') else range(0,C.nq,int(os.environ.get('PASSO','1')))
    for i in Q: C.quadro(i/FPS); foto(f'/tmp/prev/{PL_}_{i:04d}.jpg',int(os.environ.get('LW','480')),int(int(os.environ.get('LW','480'))*.4625),int(os.environ.get('SP','2')))
