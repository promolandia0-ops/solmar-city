# boca: texto -> visemas no tempo (portugues do Brasil)
import re,numpy as np,unicodedata
V=dict(
 A=dict(jawOpen=.34,mouthLowerDown=.14,mouthUpperUp=.20,mouthStretch=.05), E=dict(jawOpen=.21,mouthSmile=.10,mouthStretch=.16,mouthLowerDown=.12,mouthUpperUp=.18), I=dict(jawOpen=.10,mouthSmile=.20,mouthStretch=.20,mouthLowerDown=.12,mouthUpperUp=.15),
 O=dict(jawOpen=.24,mouthFunnel=.38,mouthPucker=.18), U=dict(jawOpen=.09,mouthPucker=.55,mouthFunnel=.22), M=dict(jawOpen=.03,mouthClose=.03,mouthPress=.22,mouthRollLower=.10,mouthRollUpper=.08),
 F=dict(jawOpen=.07,mouthRollLower=.32,mouthUpperUp=.16,mouthLowerDown=0), S=dict(jawOpen=.06,mouthStretch=.18,mouthSmile=.08,mouthLowerDown=.16,mouthUpperUp=.14), T=dict(jawOpen=.11,mouthLowerDown=.10,mouthUpperUp=.12), X=dict(jawOpen=.10,mouthFunnel=.36,mouthPucker=.10,mouthLowerDown=.08), K=dict(jawOpen=.15,mouthLowerDown=.06), _=dict())
def fon(tx):
    t=tx.lower(); o=[]; i=0; st=lambda c:unicodedata.normalize('NFD',c)[0]
    while i<len(t):
        c=t[i]; d=t[i:i+2]
        if d in('ch','lh','nh','rr','ss','qu','gu'): v={'ch':'X','lh':'T','nh':'I','rr':'K','ss':'S','qu':'K','gu':'K'}[d]; o.append((v,.75)); i+=2; continue
        b=st(c); ac=c!=b and c not in 'ãõç'
        if b in 'aeiou' and c!='ç':
            v=b.upper(); fim=i+1>=len(t) or not t[i+1].isalpha()
            if fim and b=='e' and not ac: v='I'
            if fim and b=='o' and not ac: v='U'
            o.append((v,(1.5 if ac else 1.05)*(1.15 if fim else 1)))
        elif b in 'pbm': o.append(('M',.75))
        elif b in 'fv': o.append(('F',.75))
        elif b in 'sz' or c=='ç': o.append(('S',.75))
        elif b=='c': o.append(('S' if i+1<len(t) and st(t[i+1]) in 'ei' else 'K',.65))
        elif b=='g': o.append(('X' if i+1<len(t) and st(t[i+1]) in 'ei' else 'K',.65))
        elif b in 'jx': o.append(('X',.75))
        elif b in 'tdnlr': o.append(('T',.50))
        elif b in 'kqh': o.append(('K',.3))
        elif c==' ': o.append(('=',.12))
        elif c in ',': o.append(('_',2.0))
        elif c in '.?!': o.append(('_',3.6 if i+1<len(t) else .01))
        i+=1
    return o
def trilha(tx,dur,fps=120,env=None,marcas=None):
    # devolve funcao t -> dict de expressoes; marcas: [(ini,fim)] de cada fonema, vindos do audio
    f=fon(tx); n=int(dur*fps)+2; ch=sorted({k for v in V.values() for k in v}); A=np.zeros((n,len(ch)))
    w=np.array([a[1] for a in f]); e=np.r_[0,np.cumsum(w)]; e=e/e[-1]*(dur-.06)+.0
    if marcas is not None: e=np.array(marcas)
    ult='_'
    for i,(v,_) in enumerate(f):
        if v=='=': v=ult if ult!='M' else '_'
        a,b=int(e[i]*fps),int(e[i+1]*fps)+1; A[a:b]=[V[v].get(k,0) for k in ch]; ult=v
    g=np.hanning(int(.095*fps)|1); g/=g.sum(); S=np.stack([np.convolve(np.pad(A[:,j],20,mode='constant'),g,'same')[20:-20] for j in range(len(ch))],1)
    # labios encostam de verdade em p, b, m
    for i,(v,_) in enumerate(f):
        if v in 'MF' and len(v)==1:
            m=(e[i]+e[i+1])/2; q=np.exp(-((np.arange(n)/fps-m)/.034)**2)[:,None]; S=S*(1-q)+np.array([V[v].get(k,0) for k in ch])*q
    if env is not None: k_=np.interp(np.arange(n)/fps,np.arange(len(env))/100,env)[:,None]; S*=.55+.6*k_
    j=ch.index('jawOpen'); forca=S[:,j]
    def fn(t):
        if t<0 or t>=dur: return {}
        x=min(n-1,t*fps); a=int(x); r=x-a; y=S[a]*(1-r)+S[min(n-1,a+1)]*r; return {c:float(v) for c,v in zip(ch,y) if v>.002}
    fn.forca=lambda t:0 if t<0 or t>=dur else float(forca[min(n-1,int(t*fps))])
    return fn
