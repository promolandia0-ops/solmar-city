async () => {
 const P=G.Player,F=G.Frota,V=G.Veh;
 G.paused=true;
 const out={counts:F.info(),cases:[]};
 function pos(x,y,z,v){Object.assign(P,{x,y,z,vx:0,vy:0,vz:0,vehicle:null,fall:null,swim:!!v&&v.kind==='jet',sentado:null,ground:!(v&&v.kind==='jet'),_px:x,_pz:z});P.c.root.position.set(x,y,z);G.player.x=x;G.player.z=z;G.player.y=y;G.focus.set(x,y,z);G.camera.position.set(x+2,y+2,z+2);G.camera.lookAt(x,y+1,z);G.camera.updateMatrixWorld(true);G.cam.pos.copy(G.camera.position);G.cam.tgt.set(x,y+1,z);}
 const mm=G.mods.find(m=>m.name==='frota'),l=G.mods.find(m=>m.name==='lugares');
 const f=F.spots;
 const cases=[['carro aeroporto',f.find(s=>s.o==='aeroporto'&&s.t==='carro')||f.find(s=>s.o==='aeroporto'&&['taxi','van','jipe'].includes(s.t))],['triciclo orla',f.find(s=>s.o==='orla'&&s.t==='triciclo')],['bicicleta orla',f.find(s=>s.o==='orla'&&s.t==='bici')],['lancha marina',F.barcos.spots[0]]];
 const wait=async(pred,ms)=>{let start=performance.now();while(!pred()&&performance.now()-start<ms)await new Promise(r=>setTimeout(r,50));return pred();};
 for(const [name,s] of cases){
  let item={name,spot:s?{x:s.x,z:s.z,o:s.o,t:s.t}:null};
  if(!s){out.cases.push(item);continue;}
  pos(s.x,G.ground(s.x,s.z),s.z);G.sub=0;mm.update(.4);
  if(name!=='lancha marina'&&!s.v)item.spawn=F.spawn(f.indexOf(s));
  else if(name==='lancha marina')for(let i=0;i<4&&!s.v;i++)mm.update(.31);
  let v=s.v;
  item.exists=!!v;
  if(!v){out.cases.push(item);continue;}
  item.vehicle={kind:v.kind,type:v.tipo??v.type,mode:v.mode,hidden:v.hidden,noEnter:v.noEnter,y:v.y};
  let offsets=[1,-1,2,-2];
  let selected=false;
  for(let offset of offsets){let x=v.x+Math.cos(v.h)*((v.hw||1)+.5)*offset,z=v.z-Math.sin(v.h)*((v.hw||1)+.5)*offset,y=v.kind==='jet'?v.y-1.1:G.standY(x,z,v.y);
   if(!Number.isFinite(y))y=v.y;
   pos(x,y,z,v);
   if(V.nearest(P.x,P.z,5.5)===v){selected=true;break;}
  }
  item.nearest=selected;item.ground=P.y;item.ray=G.rayCols(P.x,P.y+1.2,P.z,v.x,v.y+1.2,v.z);
  G.paused=false;
  const expected=name==='carro aeroporto'?'ENTRAR NO CARRO':name==='triciclo orla'?'SUBIR NO TRICICLO DE CARGA':name==='bicicleta orla'?'PEGAR A BIKE':'PILOTAR A LANCHA';
  item.correctLabel=await wait(()=>document.getElementById('bAct').style.display!=='none'&&document.getElementById('bAct').textContent===expected,2000);
  item.button=document.getElementById('bAct').textContent;
  document.getElementById('bAct').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1}));
  item.enter=await wait(()=>P.vehicle===v&&!G.carjack.busy(),10000);
  if(item.enter){
   const sx=v.x,sz=v.z;
   G.inp.b.a=1;await new Promise(r=>setTimeout(r,2200));G.inp.b.a=0;
   item.travel=Math.hypot(v.x-sx,v.z-sz);item.speed=v.vf;
   await wait(()=>Math.abs(v.vf||0)<6,2500);
   // brake, then exit with the real UI action
   G.inp.b.b=1;await wait(()=>Math.abs(v.vf||0)<1.5,1500);G.inp.b.b=0;
   document.getElementById('bAct').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:2}));
   item.exit=await wait(()=>!P.vehicle&&!G.carjack.busy(),10000);
  }
  G.paused=true;
  if(G.carjack.busy())G.carjack.abort();
  if(P.vehicle){V.exit(P.vehicle);P.vehicle=null;}
  out.cases.push(item);
 }
 return out;
}
