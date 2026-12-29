import subprocess,numpy as np
SR=16000
def wav(f,sr=SR): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(sr),'-f','f32le','-'],capture_output=True).stdout,np.float32)
def f0(x):
    o=[]
    for i in range(0,len(x)-1024,320):
        w=x[i:i+1024]*np.hanning(1024); e=np.sqrt((w**2).mean())
        if e<.01: continue
        r=np.fft.irfft(np.abs(np.fft.rfft(w,4096))**2)[:400]; k=np.argmax(r[45:260])+45
        if r[k]>.45*r[0]: o.append(SR/k)
    return np.array(o)
def fala(x,lim=.03):
    e=np.sqrt(np.convolve(x**2,np.ones(320)/320,'same')); m=np.where(e>lim*e.max())[0]; return m[0]/SR,m[-1]/SR
if __name__=='__main__':
    import glob
    for f in sorted(glob.glob('/home/claude/cine/voz/teste/*.mp3')): x=wav(f); p=f0(x); a,b=fala(x); print(f.split('/')[-1],'dur',round(b-a,2),'tom medio',round(np.median(p)),'Hz variacao',round(np.percentile(p,90)-np.percentile(p,10)))
