# mistura final: vozes + ambiente + sons de cena + musica  -> /home/claude/cine/out/som1.wav
import numpy as np,subprocess,json,sys; sys.path.insert(0,'/home/claude/cine'); from roteiro import monta
SR=48000; AB=11.9 # abertura (tomada 1)
def ler(f,ch=2,af=None): c=['ffmpeg','-v','error','-i',f]+(['-af',af] if af else [])+['-ac',str(ch),'-ar',str(SR),'-f','f32le','-']; return np.frombuffer(subprocess.run(c,capture_output=True,check=True).stdout,'f4').reshape(-1,ch).astype('f8')
M=monta(); TT=AB+M[-1]['t0']+M[-1]['d']; N=int(TT*SR); P={p['n']:AB+p['t0'] for p in M}
db=lambda d:10**(d/20)
def bus(): return np.zeros((N,2))
def poe(b,x,t,g=0,pan=0.,fi=.004,fo=.03):
    x=x.copy(); n=len(x); a=int(fi*SR); z=min(int(fo*SR),n); x[:a]*=np.linspace(0,1,a)[:,None]; x[n-z:]*=np.linspace(1,0,z)[:,None]; i=int(t*SR); j=max(0,-i); i=max(0,i); m=min(n-j,N-i)
    if m>0: b[i:i+m]+=x[j:j+m]*db(g)*np.array([1-max(0,pan),1+min(0,pan)])
def env(pts): t=np.arange(N)/SR; return np.interp(t,[p[0] for p in pts],[p[1] for p in pts])[:,None]
# vozes
V=bus(); fala=np.zeros(N)
for p in M:
    for id_,a,d in p['falas']:
        x=ler(f'voz/falas/{id_}.wav',2,'highpass=f=70'); r=np.sqrt((x[np.abs(x).max(1)>.02]**2).mean()); x*=db(-21)/r; x=np.tanh(x*1.0)
        t=P[p['n']]+a; poe(V,x,t); fala[int((t-.18)*SR):int((t+d+.25)*SR)]=1
# sala: duas reflexoes curtas e uma cauda pequena
rng=np.random.default_rng(3); L=int(.22*SR); ir=np.exp(-np.arange(L)/SR/.05)[:,None]*rng.normal(size=(L,2))*.0105; ir[:int(.007*SR)]=0
F=1<<int(np.ceil(np.log2(N+L))); 
def conv(x,ir): return np.stack([np.fft.irfft(np.fft.rfft(x[:,c],F)*np.fft.rfft(ir[:,c],F),F)[:N] for c in(0,1)],1)
V=V+conv(V,ir)*.55
# ambiente: fora aberto, dentro abafado
am=ler('sons/amb.mp3'); am*=db(-34)/np.sqrt((am**2).mean()); xf=int(2*SR); n=len(am); vol=np.zeros((N+n,2)); i=0
while i<N: y=am.copy(); y[:xf]*=np.sqrt(np.linspace(0,1,xf))[:,None]; y[-xf:]*=np.sqrt(np.linspace(1,0,xf))[:,None]; vol[i:i+n]+=y; i+=n-xf
vol=vol[:N]; X=np.fft.rfft(vol,axis=0); fr=np.fft.rfftfreq(N,1/SR); den=np.fft.irfft(X*(1/np.sqrt(1+(fr/900)**4))[:,None],N,axis=0)
abre=P['p23']+3.5; fora=env([(0,1),(AB-.25,1),(AB+.1,0),(abre,0),(abre+1.1,1),(TT,1)]); A=vol*fora*db(5)+den*(1-fora)*db(4)
# sons de cena
S=bus(); ps=ler('sons/passos.mp3'); ps/=np.abs(ps).max(); on=[.558,1.251,1.954,2.621,3.293,3.948,4.630,5.295,5.973,6.638,7.333,7.995,8.696,9.440]; passo=lambda k:ps[int((on[k%14]-.012)*SR):int((on[k%14]+.30)*SR)]
for k in range(15):
    t=k*.6667/.86-.02
    if 0<=t<11.0: poe(S,passo(k),P['p01']+t,-25+9*min(1,t/8),-.15)
for k in range(5):
    t=k*.6667/.9-.02
    if 0<=t<2.6: poe(S,passo(k+3),P['p23']+t,-15); 
    u=(k*.6667-.62+.6667)/.9
    if 0<=u<2.7: poe(S,passo(k+8),P['p23']+u,-19,-.3)
poe(S,passo(5),P['p23']+4.05,-16); poe(S,passo(6),P['p23']+4.55,-18)
nz=lambda f:(lambda x:x/np.abs(x).max())(ler(f)); po=nz('sons/porta.mp3'); ca=nz('sons/cadeira.mp3'); ch=nz('sons/chaves.mp3'); pa=nz('sons/papel.mp3'); c=lambda x,a,b:x[int(a*SR):int(b*SR)]
poe(S,c(po,.14,.62),AB-1.55,-15); poe(S,c(po,1.24,1.75),AB-1.15,-14); poe(S,c(po,3.1,4.9),AB-1.05,-17); # porta da frente ouvida ainda na rua
poe(S,c(ch,.90,1.75),P['p02']+.745,-9)
poe(S,c(ca,.40,3.4),P['p04']+.42,-13,.0)
poe(S,c(pa,.48,2.6),P['p13']+.25,-21); 
G22=P['p22']; poe(S,c(pa,.48,2.7),G22+.95,-15); poe(S,c(ca,.40,1.6),G22+2.55,-16,-.25,fo=.25); poe(S,c(ch,.90,1.6),G22+4.05,-17,-.2); poe(S,c(ca,.40,1.6),G22+7.25,-17,.25,fo=.25); poe(S,passo(2),G22+3.45,-22,-.2); poe(S,passo(7),G22+3.95,-23,-.2); poe(S,passo(4),G22+8.1,-23,.2)
poe(S,c(po,.14,.62),P['p23']+3.16,-10); poe(S,c(po,1.24,1.75),P['p23']+3.38,-10); poe(S,c(po,3.1,4.95),P['p23']+3.48,-14)
S=S+conv(S,ir)*.6
# musica: cheia na abertura e no fim, baixa e fora do caminho das vozes no dialogo
mu=ler('sons/musica.mp3'); mu=np.vstack([mu,np.zeros((max(0,N-len(mu)),2))])[:N]; mu*=db(-19)/np.sqrt((mu[:SR*60]**2).mean())
X=np.fft.rfft(mu,axis=0); oco=1-.45*np.exp(-(np.log2(np.maximum(fr,1)/1700)/1.1)**2); mo=np.fft.irfft(X*oco[:,None],N,axis=0)
k=np.exp(-np.arange(int(.9*SR))/SR/.22); k/=k.sum(); f2=np.convolve(fala[::48],np.ones(260)/260,'same'); f2=np.interp(np.arange(N),np.arange(len(f2))*48,f2)[:,None]
cheia=env([(0,1),(AB-.6,1),(AB+1.2,0),(P['p23']-.6,0),(P['p23']+.8,1),(TT-1.6,1),(TT-.05,0)]); fundo=db(-10.5)*(1-f2)+db(-15.5)*f2; m=mu*cheia+mo*(1-cheia)*fundo; m*=env([(0,0),(.25,1),(TT,1)])
x=V*db(3)+A+S*db(1)+m*db(4)
fim=env([(0,1),(TT-.9,1),(TT-.02,0)]); x*=fim
pk=np.abs(x).max(); y=np.tanh(x/.9)*.9 if pk>.9 else x; print('pico',round(pk,2),'dur',round(TT,2))
for nome,b in(('voz',V*db(3)),('musica no dialogo',(m*db(4))[int(20*SR):int(90*SR)]),('voz no dialogo',(V*db(3))[int(20*SR):int(90*SR)]),('cena',S*db(1)),('amb',A)): print(nome,round(20*np.log10(np.sqrt((b**2).mean())+1e-9),1))
(y.astype('<f4')).tofile('out/som1.f32'); subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','out/som1.f32','-af','loudnorm=I=-16:TP=-1.5:LRA=11','-ar','48000','out/som1.wav'],check=True)
