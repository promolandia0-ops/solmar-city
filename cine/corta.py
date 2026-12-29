# separa as gravacoes em um arquivo por fala, usando os silencios
import sys; sys.path.insert(0,'/home/claude/cine'); from voz import *; import roteiro,json,subprocess
G=dict(R1=['02','04','06','08','10','12','14'],R2=['16','18','20','22','24'],R3=['26','28','30'],T1=['01','03','05','07','09','11'],T2=['13','15','17','19','21'],T3=['23','25','27','29'])
def sil(x,lim=.018):
    h=160; e=np.array([np.sqrt((x[i:i+h]**2).mean()) for i in range(0,len(x)-h,h)]); e=np.convolve(e,np.ones(3)/3,'same'); v=e>lim*e.max(); o=[];i=0
    while i<len(v):
        if not v[i]:
            j=i
            while j<len(v) and not v[j]: j+=1
            o.append((i/100,j/100)); i=j
        else: i+=1
    return o,len(v)/100,e

import boca,os
PW=json.load(open('/home/claude/cine/palavras.json')); GI=dict(R1='evVxRRaa1E3lbh5yjOIF',R2='0FKJMbX3SyQ4ZcfQ4SVZ',R3='DeaX0rOSMpU5x0akckGw',T1='AFGcvUZ1vqljbBv0EF8d',T2='duh2ynGvF5O5m9wmEJOo',T3='GvNJwhEPJenl7KFGCLcZ')
def palavras(g):
    o=[];dentro=False
    for w in PW[GI[g]]:
        if w['type']!='word': continue
        t=w['text']
        if t.startswith('['): dentro=True
        if not dentro: o.append((t,w['start'],w['end']))
        if t.endswith(']'): dentro=False
    return o
J={};A={}; os.makedirs('/home/claude/cine/voz/falas',exist_ok=True)
for g,L in G.items():
    x=wav(f'/home/claude/cine/voz/{g}.mp3'); S,T,e=sil(x); mid=sorted([(b-a,a,b) for a,b in S if a>.05 and b<T-.05],reverse=True)[:len(L)-1]; assert mid[-1][0]>.8; mid.sort(key=lambda q:q[1]); a0=0; cor=[]
    for d,a,b in mid: cor.append((a0,a)); a0=b
    cor.append((a0,T))
    ww=palavras(g); pos=0
    for l,(a,b) in zip(L,cor):
        v=[(p,q) for p,q in S if p>=a-1e-6 and q<=b+1e-6]
        # comeco e fim reais
        n0=int(a*100); n1=int(b*100); lim=.018*e.max(); w=np.where(e[n0:n1]>lim)[0]; a1=max(0,(n0+w[0])/100-.05); b1=min(T,(n0+w[-1])/100+.14); d=b1-a1
        subprocess.run(['ffmpeg','-y','-v','error','-ss',f'{a1:.3f}','-t',f'{d:.3f}','-i',f'/home/claude/cine/voz/{g}.mp3','-af',f'afade=t=in:d=0.02,afade=t=out:st={d-.06:.3f}:d=0.06','-ar','48000','-ac','1',f'/home/claude/cine/voz/falas/{l}.wav'])
        J[l]=round(d,3); E=e[int(a1*100):int(b1*100)+1]; E=E/np.percentile(E,95); tx=roteiro.TX[l][1]; f=boca.fon(tx); W=np.array([q[1] for q in f]); ped=[i for i,q in enumerate(f) if q[0]=='_' and i<len(f)-1]
        # pausas internas: os maiores silencios, na ordem
        si=[(p-a1,q-a1) for p,q in S if p>a1+.12 and q<b1-.18]; si=sorted(sorted(si,key=lambda z:z[0]-z[1])[:len(ped)]); si=[z for z in si if z[1]-z[0]>.05]; m=np.zeros(len(f)+1); ini=.05; fim_=d-.14
        if len(si)<len(ped): # menos pausas que pontuacao: usa as pontuacoes mais fortes
            ordem=sorted(ped,key=lambda i:-W[i])[:len(si)]; usa=sorted(ordem)
        else: usa=ped
        ps=0; t=ini; cur=0
        def reparte(i0,i1,t0,t1):
            k=np.arange(int(t0*100),max(int(t0*100)+2,int(t1*100)+1)); en=np.interp(k,np.arange(len(E)),E)**.6+.12; c=np.r_[0,np.cumsum(en)]; c/=c[-1]; w=np.r_[0,np.cumsum(W[i0:i1])]; w/=max(w[-1],1e-6); tt=.5*(t0+w*(t1-t0))+.5*np.interp(w,c,np.linspace(t0,t1,len(c))); m[i0:i1+1]=tt
        for u,(p,q) in zip(usa,si): reparte(cur,u,t,p); m[u]=p; m[u+1]=q; cur=u+1; t=q
        reparte(cur,len(f),t,fim_); m[-1]=d
        # tempo de cada palavra (alinhamento do audio): distribui os sons dentro da palavra
        T_=tx.split(); mw=ww[pos:pos+len(T_)]; pos+=len(T_); 
        lim_=lambda q:''.join(c for c in q.lower() if c.isalpha())
        assert [lim_(q) for q in T_]==[lim_(q[0]) for q in mw],(T_,mw)
        k=0; m2=np.zeros(len(f)+1); dif=[]
        for wi,(tw,ws,we) in enumerate(mw):
            fw=boca.fon(T_[wi]+(' ' if wi<len(T_)-1 else '')); letras=[q for q in fw if q[0] not in '=_']; nl=len(letras); a_=max(0,ws-a1); b_=min(d,we-a1); wt=np.r_[0,np.cumsum([q[1] for q in letras])]; m2[k:k+nl]=a_+wt[:-1]/max(wt[-1],1e-6)*(b_-a_); prox=(mw[wi+1][1]-a1) if wi<len(mw)-1 else d; ex=len(fw)-nl; m2[k+nl:k+nl+ex]=np.linspace(b_,prox,ex,endpoint=False) if ex else []; k+=len(fw); dif.append(abs(m2[k-len(fw)]-m[min(k-len(fw),len(m)-1)]))
        # a pontuacao final do texto conta como fonema na trilha inteira
        assert k in(len(f),len(f)-1,len(f)+1),(k,len(f)); m2[-1]=d; m=np.maximum.accumulate(m2); print('  dif media',round(float(np.mean(dif)),2),end=' ')
        A[l]=dict(env=[round(float(z),3) for z in np.clip(np.convolve(E,np.ones(5)/5,'same'),0,1.2)],marcas=[round(float(z),3) for z in m]); print(l,round(d,2),'est',round(roteiro.est(tx),2),'pausas',len(si),'/',len(ped),tx)
json.dump(J,open('/home/claude/cine/tempos.json','w')); json.dump(A,open('/home/claude/cine/audio.json','w'))
