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
})()
