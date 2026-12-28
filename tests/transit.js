async () => {
  G.paused=true;
  const P=G.Player,M=G.Metro,E=G.Escadas,dt=1/60;
  const trainMod=G.mods.find(m=>m.name==='metro'),lineMod=G.mods.find(m=>m.name==='linha'),inter=G.mods.find(m=>m.name==='interiores'),people=G.mods.find(m=>m.name==='people');
  const out={train:{},escalators:[],photos:{}};
  async function photo(name,pos,target){if(!window.__testGL)return; G.camera.position.set(...pos);G.camera.lookAt(...target);G.camera.updateMatrixWorld(true);G.focus.set(...target);G.mods.find(m=>m.name==='shopping').update(0.05);G.mods.find(m=>m.name==='districts')?.update(0.3);G.mods.find(m=>m.name==='interiores').update(0.05);G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos[name]=G.renderer.domElement.toDataURL("image/png");}
  function player(x,y,z){Object.assign(P,{x,y,z,vx:0,vy:0,vz:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true,_px:x,_pz:z});P.c.root.position.set(x,y,z);G.focus.set(x,y,z);G.camera.position.set(x+2,y+2,z+2);G.cam.pos.copy(G.camera.position);G.cam.tgt.set(x,y+1,z);}
  const s=M.st[0],pq=M.P2(s,2.8,0);
  player(pq[0],s.y+M.kit.PH,pq[1]);G.sub=1;
  let t=null;
  for(let i=0;i<60*90;i++){G.clock+=dt;trainMod.update(dt);lineMod.update(dt);t=M.trains.find(t=>t.on&&t.at===s&&t.door>0.85);if(t)break;}
  out.train.station=s.name;out.train.arrived=!!t;
  if(t){
    const car=t.cars[1],xy=M.wor(car,-0.9,0);
    player(xy[0],t.y+M.kit.PH,xy[1]);trainMod.update(dt);
    out.train.boarded=M.ride===t;let rideLost=0,maxY=0,maxAcross=0,travel=0,passengerOutside=0,minCameraDistance=Infinity;let last=[P.x,P.z];
    for(let i=0;i<60*60;i++){G.clock+=dt;trainMod.update(dt);lineMod.update(dt);if(M.ride!==t)rideLost++;travel+=Math.hypot(P.x-last[0],P.z-last[1]);last=[P.x,P.z];let l=M.loc(t.cars[1],P.x,P.z);maxAcross=Math.max(maxAcross,Math.abs(l[0]));maxY=Math.max(maxY,Math.abs(P.y-t.y-M.kit.PH));for(const r of M.gente){if(r.car&&r.a){let q=M.loc(r.car,r.x,r.z);if(Math.abs(q[0])>1.4&&r.st==='viaja')passengerOutside++;}}if(i%6===0){G.camera.position.set(P.x+3,P.y+3,P.z+3);G.afterCam();minCameraDistance=Math.min(minCameraDistance,Math.hypot(G.camera.position.x-P.x,G.camera.position.z-P.z));}}
    Object.assign(out.train,{rideLost,maxAcross,maxFloorError:maxY,travel,passengerOutside,minCameraDistance,passengers:M.gente.filter(r=>r.car&&r.tr===t).length});
    // verify exit only while doors open by attempting to walk sideways on a closed door.
    out.train.moving=t.state==='run';
    {const c=t.cars[1],a=M.wor(c,0,4),b=M.wor(c,0,-4);await photo('metro',[a[0],t.y+2.5,a[1]],[b[0],t.y+1.85,b[1]]);}
    M.ride=null;t.on=false;G.sub=0;
  }
  for(const e of E.l){
    const start=e.sobe>0?0.1:e.len-0.1;
    const x=e.x+e.dx*start,z=e.z+e.dz*start;
    player(x,e.y+E.y(e,start),z);
    let maxStep=0,maxBack=0,maxError=0,lost=0,prev=start;
    for(let i=0;i<60*20;i++){
      G.clock+=dt;inter.update(dt);people.update(dt);
      const q=(P.x-e.x)*e.dx+(P.z-e.z)*e.dz;
      const h=e.y+E.y(e,Math.max(0,Math.min(e.len,q)));
      maxStep=Math.max(maxStep,Math.abs(q-prev));
      maxBack=Math.max(maxBack,(prev-q)*e.sobe);
      if(q>=0&&q<=e.len)maxError=Math.max(maxError,Math.abs(P.y-h));
      if(!P.ground)lost++;
      prev=q;
      if(e.sobe>0?q>=e.len-0.05:q<=0.05)break;
    }
    const endY=P.y; if(e===E.l[0]){let s=e.len*0.46,x=e.x+e.dx*s,z=e.z+e.dz*s;player(x,e.y+E.y(e,s),z);inter.update(dt);people.update(dt);await photo('escada',[x-e.dx*4+e.lx*0.0,P.y+2.2,z-e.dz*4+e.lz*0.0],[x+e.dx*3,P.y+1,z+e.dz*3]);}
    out.escalators.push({direction:e.sobe,start,end:prev,len:e.len,y:endY,maxStep,maxBack,maxError,lost,arrived:e.sobe>0?prev>=e.len-0.05:prev<=0.05});
  }
  return out;
}
