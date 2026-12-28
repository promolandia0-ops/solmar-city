() => {
 G.paused=true;const P=G.Player,F=G.Frota,V=G.Veh,mm=G.mods.find(m=>m.name==='frota'),out=[];
 const good=F.spots.filter(s=>(s.o==='aeroporto'&&s.t==='carro')||(s.o==='orla'&&s.t==='triciclo'));
 function player(x,y,z){Object.assign(P,{x,y,z,vx:0,vz:0,vy:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true});G.player.x=x;G.player.y=y;G.player.z=z;G.camera.position.set(x+3,y+2,z+3);G.focus.set(x,y,z);G.camera.lookAt(x,y+1,z);G.camera.updateMatrixWorld(true);}
 for(const s of good){
  for(const q of F.spots)if(q.v)F.tirar(q.v);
  let y=G.ground(s.x,s.z);player(s.x,y,s.z);G.Sol.mod.update(.4);
  const spawn=F.spawn(F.spots.indexOf(s)),v=s.v,item={o:s.o,t:s.t,x:s.x,z:s.z,spawn,neg:s.neg||0};
  if(v){let sides=[];for(let side of [-1,1]){let x=v.x+side*Math.cos(v.h)*((v.hw||1)+.65),z=v.z-side*Math.sin(v.h)*((v.hw||1)+.65),gy=G.standY(x,z,v.y);player(x,gy,z);sides.push({side,nearest:V.nearest(x,z,5.5)===v,ray:G.rayCols(x,gy+1.2,z,v.x,v.y+1.2,v.z),dy:gy-v.y});}item.sides=sides;}
  out.push(item);
 }
 return out;
}
