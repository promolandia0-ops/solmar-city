async () => {
  G.paused = true;
  const P=G.Player, pm=G.mods.find(m=>m.name==='people'), dt=1/60, S=G.Sol, out={pools:S.pools.length,deep:0,shallow:0,types:{},probes:[],physicalRegistrationFailures:[],photos:{}};
  const roadLevel = (x,z) => G.ground(x,z);
  const nearLot = p => G.Obra.lots.find(l=>{const a=l.a, dx=p.x-l.x,dz=p.z-l.z, u=dx*Math.cos(a)-dz*Math.sin(a),v=dx*Math.sin(a)+dz*Math.cos(a);return Math.abs(u)<l.m.w/2+1 && v<1&&v>-l.m.d-2;});
  function place(p,x=p.x,z=p.z,y=p.top+.2) { if(P.swim) G.Agua.leave(P); Object.assign(P,{x,y,z,h:0,vx:0,vy:0,vz:0,vehicle:null,fall:null,sentado:null,climb:null,swim:false,ground:true,_px:x,_pz:z,_pdt:dt}); G.Passo.reset(); G.Sol.foco(x,z,true); G.camera.position.set(x,y+3,z+4); G.focus.set(x,y,z); }
  const samples=new Map();
  for(const p of S.pools){
    const l=nearLot(p), kind=l?.m.id||'outros';
    if(p.raso)out.shallow++;else out.deep++;
    out.types[kind] = (out.types[kind]||0)+1;
    if(!p.raso && !samples.has(kind)) samples.set(kind,p);
    P.x=p.x;P.z=p.z;P.y=p.top+.1;
    const got=S.pool(p.x,p.z),depth=G.waterY(p.x,p.z)-G.ground(p.x,p.z);
    if(got!==p || Math.abs(depth-(p.top-p.bed))>.001)out.physicalRegistrationFailures.push({kind,x:p.x,z:p.z,top:p.top,expectedDepth:p.top-p.bed,depth,selectedTop:got?.top});
  }
  for(const [kind,p] of samples){
    place(p);
    const before={ground:G.ground(p.x,p.z),water:G.waterY(p.x,p.z),standing:G.standY(p.x,p.z,p.bed+.05),deep:G.isDeepWater(p.x,p.z),query:S.pool(p.x,p.z)===p};
    const [x,z]=[p.x+(p.r?p.r+1:p.hw+1)*p.c,p.z-(p.r?p.r+1:p.hw+1)*p.s];
    const outside={pool:!!S.pool(x,z),ground:roadLevel(x,z),water:G.waterY(x,z)};
    out.probes.push({kind,center:[p.x,p.z],depth:p.top-p.bed,r:p.r,hw:p.hw,hd:p.hd,top:p.top,bed:p.bed,before,outside});
  }
  // Real player falling into, diving and swimming out across a pool boundary.
  const p=samples.get('mansaoBranca')||samples.get('mansaoHeli')||[...samples.values()].find(p=>!p.r&&p.hw>=2&&p.hd>=2), result={};
  if(p){
    place(p);
    Object.assign(G.inp,{mx:0,my:0,run:false,jump:false,dive:false});
    function frames(n){for(let i=0;i<n;i++){G.clock+=dt;pm.update(dt);if(i%20===0)G.Sol.mod.update(dt);}}
    frames(180);
    result.enter={swim:P.swim,y:P.y,water:G.waterY(P.x,P.z),ground:G.ground(P.x,P.z),error:Math.abs(P.y-G.Agua.surf(P.x,P.z))};
    G.inp.dive=true;frames(90);G.inp.dive=false;result.dive={under:G.Agua.S.under,y:P.y,bed:p.bed,withinBed:P.y>=p.bed+.43};
    if(G.Sol.poolVisuals){G.Sol.poolVisuals(P.x,P.z);result.basinMeshes=G.scene.children.filter(m=>m.name==='piscina_bacia').length;}
    if(window.__testGL){
      const d=Math.min(3.1,p.hw-.3);G.camera.position.set(p.x+p.c*d,p.bed+1.05,p.z-p.s*d);G.camera.lookAt(P.x,Math.max(p.bed+.35,Math.min(P.y,p.top-.2)),P.z);G.camera.updateMatrixWorld(true);
      G.camera.fov=74;G.camera.updateProjectionMatrix();
      G.mods.find(m=>m.name==='underwater')?.update(dt);G.mods.find(m=>m.name==='agua')?.update(dt);
      result.visualBounds=G.Agua.poolPose?.(P,p);result.bedClearance=result.visualBounds?.min-p.bed;result.surfaceClearance=p.top-result.visualBounds?.max;result.underSkyVisible=G.sky?.visible;
      result.capMeshes=G.scene.children.filter(m=>m.name==='piscina_bacia'&&m.children.some(c=>c.name==='piscina_superficie_inferior')).length;
      G.pauseDraw=1;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos['piscina-mergulho']=G.renderer.domElement.toDataURL('image/png');G.pauseDraw=0;
    }
    G.inp.jump=true;frames(120);G.inp.jump=false;result.return={under:G.Agua.S.under,y:P.y};
    if(window.__testGL){
      G.camera.position.set(p.x+Math.min(p.hw,4)*p.c,p.top+5,p.z+Math.min(p.hd,4));G.camera.lookAt(P.x,p.top,P.z);G.camera.updateMatrixWorld(true);G.mods.find(m=>m.name==='underwater')?.update(dt);G.focus.set(p.x,p.top,p.z);
      G.mods.find(m=>m.name==='districts')?.update(.4);G.mods.find(m=>m.name==='obra')?.update(.4);
      G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos['piscina-nadar']=G.renderer.domElement.toDataURL('image/png');
      G.pauseDraw=0;
    }
    G.cam.yaw=Math.atan2(p.c,-p.s);G.inp.my=1;frames(720);G.inp.my=0;result.exit={swim:P.swim,y:P.y,ground:G.ground(P.x,P.z),inside:S.dentro(p,P.x,P.z),distance:Math.hypot(P.x-p.x,P.z-p.z),climb:!!P.climb};
    out.movement=result;
  }
  return out;
}
