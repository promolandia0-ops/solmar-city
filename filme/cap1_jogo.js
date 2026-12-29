(()=>{const h=G.Homes.list.find(h=>h.id==='palmeiras'),K=h.K,Y=K.Y+G.Places.F0,C=CENAS;window.HC={h,K,Y};
const vis=(u,v,y,u2,v2,y2,f)=>{const a=K.P(u,v),b=K.P(u2,v2);olha(a[0],Y+y,a[1],b[0],Y+y2,b[1],f)};
const perto=()=>{const p=K.P(-3,-30);poe(p[0],p[1],0);G.Player.c.root.visible=false};
const some=()=>{G.Player.c.root.visible=false};
C.fr={n:2,hora:7+10/60,antes(){const p=K.P(-60,4);poe(p[0],p[1],0)},f(){some();vis(-3,3.2,1.5,-3,-8,1.5,60)}};
C.tr={n:2,hora:7+10/60,antes:perto,f(){some();vis(-2.9,16.5,1.5,-2.9,28,1.5,60)}};
C.cz={n:2,hora:7+10/60,antes:perto,f(){some();vis(-9.5,13.5,1.5,-20,13.5,1.5,60)}};
C.fachada={n:2,hora:7+10/60,antes:perto,f(){some();vis(-1,-14,3,-2,5,1.6,42)}};
C.gar={n:2,hora:7+10/60,antes:perto,f(){some();vis(1.5,-3,1.8,6.6,11,1,55)}};
C.orla={n:2,hora:7+10/60,antes(){poe(300,1330,0);G.Player.c.root.visible=false},f(){some();olha(-60,55,1450,-60-60,55-34.6*1.0,1450-20-20,45)}};

const longe=()=>{poe(300,1330,0);some()};
C.a1={n:3,hora:7+10/60,antes:longe,f(t,k){some();const V=[[-260,62,1400,120,4,1110],[60,72,1560,60,6,1120],[420,60,1330,60,4,1100]][Math.round(k*2)];olha(...V,46)}};
const rua=(k)=>{const e=S3(k);vis(L(-46,-10,e),L(-11.5,-13.5,e),L(3.4,2.6,e),L(-6,-1.5,e),L(-7,6,e),L(2.2,1.9,e),44)};
C.r1={n:3,hora:7+10/60,antes:perto,f(t,k){some();rua(k)}};

const chega=(k)=>{const e=k*k*(3-2*k)*.35+k*.65;vis(L(2.2,-.6,e),L(-66,-17,e),L(3.6,2.7,e),L(-1.5,-1.2,e),5,L(2.0,1.75,e),40)};
C.r2={n:3,hora:7+10/60,antes:perto,f(t,k){some();chega(k)}};
const aer=(k)=>{olha(L(-300,-150,k),L(66,56,k),L(1420,1385,k),L(80,230,k),L(6,8,k),L(1130,1080,k),46)};
C.ta1={n:132,hora:7+10/60,antes:longe,f(t,k){some();aer(k)}};
C.ta2={n:165,hora:7+10/60,antes(){const p=K.P(-3,34);poe(p[0],p[1],0);some()},f(t,k){some();chega(k)}};
})()
