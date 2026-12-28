async () => {
  G.paused = true;
  const P = G.Player, T = G.T, PL = G.Places, city = G.mods.find(m => m.name === 'cidade'),
        places = G.mods.find(m => m.name === 'lugares'), S = G.Sol;
  if (!P || !PL || !city || !places || !S) throw new Error('Active city/places/physics module missing');
  // Apply the same runtime marker placement/height sync used after the detailed physics grid loads.
  city.update(.016);
  const suns = PL.spots.filter(s => s.label === 'TOCAR O SOL');
  const saint = PL.spots.find(s => s.name === 'São Bola Perdida');
  const read = () => {
    try { const a = JSON.parse(localStorage.getItem('solmar_sois') || '[]'); return Array.isArray(a) ? a : []; }
    catch (_) { return []; }
  };
  const out = { count: suns.length, initiallySaved: read(), items: [], saint: null, photos: {}, failures: [] };
  const round = n => Number(n.toFixed(3));
  if (suns.length !== 10) out.failures.push('Expected 10 active sun interaction points');
  if (out.initiallySaved.length) out.failures.push('Fresh browser context required to test every reward independently');
  function pos(x, y, z, tx=x, tz=z) {
    Object.assign(P,{x,y,z,vehicle:null,vx:0,vy:0,vz:0,fall:null,swim:false,sentado:null,ground:true,_px:x,_pz:z});
    Object.assign(G.player,{x,y,z});
    P.h=Math.atan2(tx-x,tz-z);
    P.c.root.position.set(x,y,z); P.c.root.rotation.y=P.h; P.c.root.visible=true;
    G.focus.set(x,y+1,z); G.camera.position.set(x+2,y+1.8,z+2); G.camera.lookAt(tx,y+1,tz); G.camera.updateMatrixWorld(true);
    G.cam.pos.copy(G.camera.position); G.cam.tgt.set(tx,y+1,tz);
    G.sub=0; G.travelling=false;
  }
  function supported(s, x, z) {
    // Probe at marker level instead of using the terrain alone (e.g. pier deck).
    const h=G.standY(x,z,s.y+.65,.05);
    if (!Number.isFinite(h)||Math.abs(h-s.y)>2.0) return null;
    const depth=G.waterY(x,z)-h;
    if(depth>.9)return null; // on-foot interaction; do not pretend a submerged floor is dry
    const q={x,z};
    G.pushOut(q,.35,h+.3);
    if(Math.hypot(q.x-x,q.z-z)>.025)return null;
    return {x,z,y:h,depth};
  }
  function localRoute(s) {
    // Flood-fill from the perimeter of a 12 m neighborhood. A marker that is
    // inside a sealed wall, floating above the floor, or under deep water must
    // not pass merely because the test can teleport to its exact coordinates.
    const d=.45,R=13,n=R*2+1,a=[],idx=(i,j)=>(j+R)*n+i+R;
    const valid=(i,j)=>i>=-R&&i<=R&&j>=-R&&j<=R;
    for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++)
      a[idx(i,j)]=supported(s,s.x+i*d,s.z+j*d);
    const seen=new Uint8Array(n*n),prev=new Int32Array(n*n).fill(-1),queue=[];
    for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){
      if(Math.max(Math.abs(i),Math.abs(j))!==R)continue;
      const k=idx(i,j); if(a[k]) {seen[k]=1;queue.push([i,j]);}
    }
    const edges=queue.length;
    for(let k=0;k<queue.length;k++){
      const [i,j]=queue[k],id=idx(i,j),p=a[id];
      for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const ni=i+di,nj=j+dj;if(!valid(ni,nj))continue;
        const id2=idx(ni,nj),q=a[id2];if(seen[id2]||!q||Math.abs(p.y-q.y)>.4)continue;
        // Thin wall/ledge between two sampled points.
        const mid=supported(s,(p.x+q.x)/2,(p.z+q.z)/2);
        if(!mid||Math.abs(mid.y-p.y)>.4||Math.abs(mid.y-q.y)>.4)continue;
        seen[id2]=1;prev[id2]=id;queue.push([ni,nj]);
      }
    }
    const candidates=[];
    for(let k=0;k<a.length;k++){
      const p=a[k];if(!p||!seen[k]||Math.abs(p.y-s.y)>=1.55)continue;
      const r=Math.hypot(p.x-s.x,p.z-s.z);
      if(r<s.r-.04){
        let length=0,cur=k;while(prev[cur]>=0){length++;cur=prev[cur];}
        candidates.push({...p,distance:r,pathLength:length*d});
      }
    }
    candidates.sort((p,q)=>p.distance-q.distance||Math.abs(p.y-s.y)-Math.abs(q.y-s.y));
    return {edges,reachable:queue.length,candidates};
  }
  function select(s, candidates) {
    let looked=0,label=null;
    for(const p of candidates){
      pos(p.x,p.y,p.z,s.x,s.z);
      G.actLabel=null;places.update(.016);label=G.actLabel||null;looked++;
      if(label===s.label)return {p,label,looked};
    }
    return {p:null,label,looked};
  }
  async function photo(name,s,p,w=3.8,h=2.6) {
    if(!window.__testGL)return;
    if(G.World.prefetch)for(let i=0;i<20&&!G.World.prefetch(s.x,s.z);i++) await new Promise(r=>setTimeout(r,0));
    G.camera.position.set(s.x+w,p.y+h,s.z+w);
    G.camera.lookAt(s.x,p.y+.45,s.z);G.camera.updateMatrixWorld(true);
    G.focus.set(s.x,p.y+.5,s.z);G.cam.pos.copy(G.camera.position);G.cam.tgt.copy(G.focus);
    G.mods.find(m=>m.name==='obra')?.update(1);
    city.update(.016);G.pauseDraw=1;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    out.photos[name]=G.renderer.domElement.toDataURL('image/png');
  }
  const money0=G.money;
  let photographed=0;
  for(let i=0;i<suns.length;i++){
    const s=suns[i]; const [x,z]=[s.x,s.z];
    pos(x,s.y,z); S.foco(x,z,true); city.update(.016);
    const h=G.standY(x,z,s.y,.05),center=supported(s,x,z);
    const route=localRoute(s);
    const a={i:i+1, hint:G.Cidade?.sois?.find(q=>q[0]===x&&q[1]===z)?.[2]||null,x,z,y:s.y,
      ground:G.ground(x,z),water:G.waterY(x,z),centerSupport:h,centerClear:!!center,
      markerFloorError:round(s.y-h),markerFloorOK:Math.abs(s.y-h)<=.25,outerApproachPoints:route.edges,
      reachablePoints:route.reachable,interactionCandidates:route.candidates.length,
      onBefore:!!s.on?.()};
    if(!route.candidates.length){
      a.error='No locally walkable approach to the interaction radius';
      out.failures.push('Sun '+a.i+': '+a.error);out.items.push(a);
      if(window.__testGL&&!out.photos['segredo-inacessivel'])await photo('segredo-inacessivel',s,{y:s.y});
      continue;
    }
    const selected=select(s,route.candidates);
    a.actionLabel=selected.label;a.probed=selected.looked;
    if(!selected.p||!a.onBefore){
      a.error='Interaction was not exposed from a locally reachable standing point';
      out.failures.push('Sun '+a.i+': '+a.error);out.items.push(a);continue;
    }
    const p=selected.p;
    a.approach={x:round(p.x),y:round(p.y),z:round(p.z),distance:round(p.distance),pathLength:round(p.pathLength),waterDepth:round(p.depth)};
    const before=read(),cash=G.money;
    // Same proximity hook consumed by the game's real action button; never call s.act directly.
    a.action=G.onAct()===true;
    a.reward=G.money-cash;
    const after=read();a.savedAfter=after.slice();
    // The last collectible has a different reward; base on actual count, not test loop index.
    a.expectedReward=before.length===9?50000:500;
    a.rewardPass=a.reward===a.expectedReward;
    a.persisted=after.length===before.length+1&&after.includes(i)&&new Set(after).size===after.length;
    a.onAfter=!!s.on?.();
    const cash2=G.money;
    G.actLabel=null;places.update(.016);
    a.secondLabel=G.actLabel||null;
    // A completed sun must disappear from the actual action-selection system.
    // Do not trigger a different nearby interaction if that one legitimately wins now.
    if(a.secondLabel===s.label)G.onAct();
    a.duplicateReward=G.money-cash2;
    a.noDuplicate=!a.onAfter&&a.secondLabel!==s.label&&a.duplicateReward===0&&read().length===after.length;
    a.pass=a.markerFloorOK&&a.action&&a.rewardPass&&a.persisted&&a.noDuplicate;
    if(!a.pass)out.failures.push('Sun '+a.i+': marker support/action/reward/persistence/repeat check failed');
    out.items.push(a);
    if(window.__testGL&&(photographed===0||i===suns.length-1)) {
      await photo(photographed===0?'segredo-sol':'segredo-sol-final',s,p);photographed++;
    }
  }
  out.moneyEarned=G.money-money0;
  out.saved=read();
  // A fresh, same-origin document reads the same persisted key independently
  // of the collectible closure. A full game reload is intentionally not
  // attempted in a single page.evaluate harness (would destroy the test context).
  try{
    const f=document.createElement('iframe');f.hidden=true;
    const loaded=new Promise(resolve=>f.addEventListener('load',resolve,{once:true}));
    f.src='about:blank';document.body.appendChild(f);
    await Promise.race([loaded,new Promise(r=>setTimeout(r,1000))]);
    out.freshDocumentSaved=JSON.parse(f.contentWindow.localStorage.getItem('solmar_sois')||'[]');
    f.remove();
  }catch(e){out.freshDocumentError=String(e);}
  out.allSuns=out.saved.length===10&&new Set(out.saved).size===10
    &&out.moneyEarned===54500&&JSON.stringify(out.freshDocumentSaved)===JSON.stringify(out.saved);
  if(!out.allSuns)out.failures.push('Full collectible set, $54,500 reward, or fresh-document storage incomplete');
  if(saint){
    pos(saint.x,saint.y,saint.z);S.foco(saint.x,saint.z,true);
    const route=localRoute(saint),selected=select(saint,route.candidates);
    const a=out.saint={x:saint.x,z:saint.z,y:saint.y,interactionCandidates:route.candidates.length,
      outerApproachPoints:route.edges,actionLabel:selected.label,onBefore:!!saint.on?.()};
    if(selected.p&&a.onBefore){
      const p=selected.p;a.approach={x:round(p.x),y:round(p.y),z:round(p.z),pathLength:round(p.pathLength)};
      const beforeMoney=G.money;
      const balls=G.scene.children.find(o=>o.isInstancedMesh&&o.count===46&&Math.abs((o.geometry?.parameters?.radius??0)-.22)<.00001);
      a.ballMeshBefore=!!balls;a.initiallyVisible=!!balls?.visible;
      a.action=G.onAct()===true;
      const frame=()=>city.update(.05);
      for(let i=0;i<28;i++)frame();
      a.ballMeshVisible=!!balls?.visible;a.ballCount=balls?.count||0;
      if(balls){
        const m=new T.Matrix4(),L=[];
        for(let i=0;i<balls.count;i++){balls.getMatrixAt(i,m);const x=m.elements[12],y=m.elements[13],z=m.elements[14];L.push([x,y,z]);}
        a.finiteBallTransforms=L.every(v=>v.every(Number.isFinite));a.airborneBalls=L.filter(([x,y,z])=>y>G.ground(x,z)+.5).length;
        const m0=L[0];frame();balls.getMatrixAt(0,m);a.ballsMoving=Math.hypot(m.elements[12]-m0[0],m.elements[13]-m0[1],m.elements[14]-m0[2])>.01;
      }
      a.blockedDuringRain=!saint.on?.();
      G.actLabel=null;places.update(.016);a.secondLabel=G.actLabel||null;
      if(a.secondLabel===saint.label)G.onAct();
      a.noRepeatWhileActive=a.blockedDuringRain&&a.secondLabel!==saint.label;
      a.moneyChange=G.money-beforeMoney;
      await photo('segredo-sao-bola',saint,p,4,2.9);
      // This event intentionally re-arms after 45 seconds (unlike collectibles).
      for(let i=0;i<920&&!saint.on?.();i++)frame();
      a.rearmedAfterCooldown=!!saint.on?.();a.hiddenAfterCooldown=!balls?.visible;
      a.pass=a.action&&a.ballMeshVisible&&a.ballCount===46&&a.finiteBallTransforms&&a.airborneBalls>0&&a.ballsMoving&&a.noRepeatWhileActive&&a.moneyChange===0&&a.rearmedAfterCooldown&&a.hiddenAfterCooldown;
    }else a.error='No locally accessible action point';
    if(!a.pass)out.failures.push('São Bola Perdida: access, activation, moving balls, or cooldown failed');
  }else out.failures.push('São Bola Perdida missing');
  out.pass=out.failures.length===0;
  return out;
}
