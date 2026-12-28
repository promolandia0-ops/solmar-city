async () => {
  G.paused = true;
  const P = G.Player, F = G.Fis, RU = G.Rua, V = G.Veh;
  const FM = G.mods.find(m => m.name === 'fisica'), RM = G.mods.find(m => m.name === 'rua');
  const out = { count: RU.count, solids: [], impacts: [], fallback: {}, photos: {} };
  const start = [P.x, P.z], nearest = k => RU.items.filter(i => i.k === k && !i.gone && i.col).sort((a,b) => Math.hypot(a.x-start[0], a.z-start[1]) - Math.hypot(b.x-start[0],b.z-start[1]))[0];
  const hitCol = it => {
    const c = it.col, p = {x:it.x,z:it.z};
    const registered = G.colsNear(it.x,it.z).includes(c);
    const result = G.pushOut(p,.35,it.y+.3);
    return {registered, y0:c.y0, top:c.h, blocked:!!result, displacement:Math.hypot(p.x-it.x,p.z-it.z)};
  };
  for (const k of ['poste','poste2','madeira','lixeira','hidrante']) {
    const it = nearest(k);
    if(!it) {out.solids.push({kind:k,missing:true}); continue;}
    G.Sol.foco(it.x,it.z,true);
    out.solids.push({kind:k,x:it.x,z:it.z,...hitCol(it)});
  }
  const v = V.list.find(v=>v.kind==='car' && v.k!=null && !v.fake && !v.hidden && !v.cj);
  if (!v) throw new Error('no active car in test');
  G.U.night.value=1;
  function position(it) {
    G.Sol.foco(it.x,it.z,true); P.x=it.x; P.y=it.y; P.z=it.z-4;
    P.vehicle=v; P.fall=null; P.swim=false; P.c.root.position.set(P.x,P.y,P.z);
    Object.assign(G.player,{x:P.x,y:P.y,z:P.z});
    G.focus.set(it.x,it.y+1,it.z);
    G.camera.position.set(it.x+8,it.y+3.5,it.z+7); G.camera.lookAt(it.x,it.y+1.2,it.z); G.camera.updateMatrixWorld(true);
    const front=(v.hl||2.3)+0.25;
    Object.assign(v,{x:it.x,y:it.y,z:it.z-front,h:0,vx:0,vz:16,vf:16,vr:0,vy:0,air:0,hidden:false,mode:'player'});
    for(let i=0;i<9;i++) RM.update(1/30);
  }
  async function render(name) {
    if(!window.__testGL)return;
    G.pauseDraw=1;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    out.photos[name]=G.renderer.domElement.toDataURL('image/png');
  }
  for(const k of ['poste','hidrante']) {
    const it=nearest(k); if(!it){out.impacts.push({kind:k,missing:true});continue;}
    position(it);
    const info={kind:k,x:it.x,y:it.y,z:it.z,before:hitCol(it),lightBefore:!!it.real};
    // Same detector that runs before the car integrator on every gameplay frame.
    FM.update(1/30); RM.update(1/30);
    const body=F.bodies.find(b=>b.it===it), jet=F.jets.find(j=>j.x===it.x&&j.z===it.z);
    Object.assign(info,{gone:!!it.gone,topAfter:it.col.h,lightAfter:!!it.real,jetSeconds:jet?.t||0,body:!!body,vehicleSpeedAfter:v.vf,emissive:body?Array.from(body.mesh.geometry.attributes.aM.array).filter((n,i)=>i%2===0&&n===G.Obra.M.neon).length:null});
    // Stop the vehicle. Advance particles without moving the test camera.
    v.vx=v.vz=v.vf=0;
    const A=G.mods.find(m=>m.name==='agua');
    for(let i=0;i<12;i++){FM.update(1/30);if(A?.update)A.update(1/30);}
    out.impacts.push(info);
    await render(k==='poste'?'impacto-poste':'impacto-hidrante');
  }
  const victim=nearest('hidrante');
  if(victim){
    const oldAdd=F.add, time=G.clock;
    // Simulate the legitimate rigid-body pool being full of persistent objects.
    F.add=()=>null;
    try {F.breakItem(victim,10,.5,0);} finally {F.add=oldAdd;}
    out.fallback={gone:!!victim.gone,jet:F.jets.some(j=>j.x===victim.x&&j.z===victim.z),queued:F.back.includes(victim),breakCol:victim.col.h};
    G.clock=time+21; G.camera.position.x=victim.x+150; G.camera.position.z=victim.z+150;
    for(let i=0;i<10;i++)FM.update(.05);
    out.fallback.restored=!victim.gone && victim.col.h===victim.colH; G.clock=time;
  }
  P.vehicle=null;
  return out;
}
