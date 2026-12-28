() => {
 G.paused=true;
 const P=G.Player,A=G.Voo,dt=1/60,vm=G.mods.find(m=>m.name==='voo'),fm=G.mods.find(m=>m.name==='forca'),out={entries:[],wanted:[],flight:[]};
 function pos(x,y,z){Object.assign(P,{x,y,z,vx:0,vz:0,vy:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true});Object.assign(G.player,{x,y,z});G.focus.set(x,y,z);G.camera.position.set(x+4,y+3,z+4);G.camera.lookAt(x,y+1,z);G.camera.updateMatrixWorld(true);G.cam.pos.copy(G.camera.position);G.cam.tgt.set(x,y+1,z);G.sub=0;}
 for(const v of A.list){ const S=v.S,x=v.x+Math.cos(v.h)*S.porta[0]+Math.sin(v.h)*S.porta[1],z=v.z-Math.sin(v.h)*S.porta[0]+Math.cos(v.h)*S.porta[1];pos(x,v.y,z);G.Sol.mod.update(.4);vm.update(.3);const b=G.onAct();const entered=P.vehicle===v;out.entries.push({name:S.nome,model:v.tipo??v.kind,entered,consumed:b});if(entered){G.onAct();if(P.vehicle===v){const a=G.Veh.exit(v);P.exitVehicle(a);}}else if(P.vehicle) {G.Veh.exit(P.vehicle);P.vehicle=null;}
 }
 // Use the actual areas from this fictional map; check the wanted level after entry.
 for(const [id,uv] of [['forte',[0,15]],['aero',[0,-100]],['aero-terminal',[0,-40]],['aero-estacionamento',[0,4]]]){
  const s=G.Forca.sites.find(s=>s.id===id.split('-')[0]);const a=s.F.W(...uv);G.clearWanted();pos(a[0],s.y+.2,a[1]);G.Sol.mod.update(.3);
  for(let i=0;i<16;i++){G.clock+=dt;fm.update(dt);}
  out.wanted.push({id,inside:G.Forca.dentro(s.id),stars:G.wantedLevel(),guards:s.vivos.length});
 }
 return out;
}
