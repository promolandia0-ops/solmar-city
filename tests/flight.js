async () => {
 G.paused=true;
 const P=G.Player,A=G.Voo,dt=1/60,vm=G.mods.find(m=>m.name==='voo'),out={cases:[],photos:{}};
 function pos(x,y,z){Object.assign(P,{x,y,z,vx:0,vz:0,vy:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true});Object.assign(G.player,{x,y,z});G.focus.set(x,y,z);G.camera.position.set(x+4,y+3,z+4);G.camera.lookAt(x,y+1,z);G.camera.updateMatrixWorld(true);G.cam.pos.copy(G.camera.position);G.cam.tgt.set(x,y+1,z);G.sub=0;}
 for(const type of ['civil','ataque','teco','regional','jumbo','executivo','cargueiro','transporte','caca','agricola']){
  const v=A.list.find(v=>v.tipo===type||v.kind===type);if(!v){out.cases.push({type,missing:true});continue;}
  const S=v.S,he=S.t==='he';
  if(!he){ // fictional runway in the existing map, not a real-aircraft procedure
   const F=G.Grandes.aero,p=F.W(-400,-340);v.x=p[0];v.z=p[1];v.h=F.a+Math.PI/2;v._c=Math.cos(v.h);v._s=Math.sin(v.h);v.y=v.gy=G.ground(v.x,v.z);v.vx=v.vz=v.vy=v.vf=v._vx=v._vy=v._vz=0;v.chao=true;v.agua=false;v.q.setFromAxisAngle(new THREE.Vector3(0,1,0),v.h);
  }
  let x=v.x+Math.cos(v.h)*S.porta[0]+Math.sin(v.h)*S.porta[1],z=v.z-Math.sin(v.h)*S.porta[0]+Math.cos(v.h)*S.porta[1];
  pos(x,v.y,z);G.Sol.mod.update(.4);vm.update(.3);G.onAct();
  let ok=P.vehicle===v,peak=0,travel=0,ground0=v.y,sx=v.x,sz=v.z;const item={type,entered:ok};
  if(ok){
   G.inp.b.a=1;G.inp.b.b=G.inp.b.c=G.inp.b.d=G.inp.b.e=0;G.inp.mx=0;G.inp.my=0;
   for(let i=0;i<1800;i++){
    G.clock+=dt; if(!he&&Math.abs(v.vf||0)>S.vr)G.inp.my=-.6;
    v.ext(v,dt,G.clock,()=>{});Object.assign(P,{x:v.x,y:v.y,z:v.z});Object.assign(G.player,{x:v.x,y:v.y,z:v.z});if(i%30===0)G.Sol.mod.update(.5);
    peak=Math.max(peak,v.y-ground0);travel=Math.hypot(v.x-sx,v.z-sz);
    if(v.burnt||P.vehicle!==v||peak>30)break;
   }
   Object.assign(item,{peak,travel,crash:!!v.burnt,stillPiloting:P.vehicle===v,ground:!!v.chao});
   if(window.__testGL&&['civil','ataque','teco'].includes(type)&&!v.burnt){G.camera.position.set(v.x+Math.cos(v.h)*14,v.y+8,v.z-Math.sin(v.h)*14-8);G.camera.lookAt(v.x,v.y+1,v.z);G.camera.updateMatrixWorld(true);G.focus.set(v.x,v.y,v.z);G.mods.find(m=>m.name==='districts').update(.3);G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos['voo-'+type]=G.renderer.domElement.toDataURL("image/png");}
   G.inp.b.a=0;G.inp.my=0;let at=G.Veh.exit(v);P.exitVehicle(at);v.hidden=true;
  }
  out.cases.push(item);
 }
 return out;
}
