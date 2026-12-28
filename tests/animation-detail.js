async () => {
  G.paused=true;
  const B=G.People,C=G.Combat,T=THREE,P=G.Player, out={visualOnly:true,checks:[],states:[],photos:{}};
  const M=B.makeChar('man',7),W=B.makeChar('woman',7),hero=P.c;
  const chars=[['player',hero],['man',M],['woman',W]];
  const vec=b=>b.getWorldPosition(new T.Vector3());
  const lower=['Hips','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
  for(const [kind,c] of chars){
    const bm=B.boneMap(c.model); c.root.updateMatrixWorld(true);
    for(const name of ['pistolAimDown','mira','pistolAimUp','pistolIdle','pistolReload','pistolShoot','hit','hitHead','punchJab']){
      // This test is animation sampling only: no game attack, projectile or target logic.
      const ref=Object.fromEntries(Object.entries(bm).map(([k,b])=>[k,b.quaternion.clone()]));
      const rh=vec(bm.RightHand),lh=vec(bm.LeftHand),headPos=vec(bm.Head),hp=vec(bm.Hips),root=c.root.position.clone();
      const ok=B.visualHead(c,name,.47,.7);
      const qDelta=k=>Math.hypot(bm[k].quaternion.x-ref[k].x,bm[k].quaternion.y-ref[k].y,bm[k].quaternion.z-ref[k].z,bm[k].quaternion.w-ref[k].w);
      const delta=Math.max(...Object.keys(bm).filter(k=>k!=='Head').map(qDelta));
      const legDelta=Math.max(...lower.map(qDelta));
      out.checks.push({kind,name,ok,headChanged:qDelta('Head')>1e-5,otherLocalDelta:delta,legDelta,
        handPositionDelta:Math.max(vec(bm.RightHand).distanceTo(rh),vec(bm.LeftHand).distanceTo(lh)),
        headPositionDelta:vec(bm.Head).distanceTo(headPos),hipsPositionDelta:vec(bm.Hips).distanceTo(hp),
        rootPositionDelta:c.root.position.distanceTo(root),finite:Number.isFinite(bm.Head.quaternion.length())});
      for(const [k,b] of Object.entries(bm))b.quaternion.copy(ref[k]);c.root.updateMatrixWorld(true);
    }
  }
  // Verify the shared visual pose API picks exact source names from existing states.
  const refTime=C.state.lastShotT; C.state.lastShotT=-99;
  const seq=[
    ['pistol-idle',{mode:'hold',hold:'pistol',dir:new T.Vector3(0,0,1)},'pistolIdle'],
    ['pistol-aim',{mode:'aim',hold:'pistol',dir:new T.Vector3(0,0,1)},'mira'],
    ['pistol-up',{mode:'aim',hold:'pistol',dir:new T.Vector3(0,.6,1)},'pistolAimUp'],
    ['pistol-down',{mode:'aim',hold:'pistol',dir:new T.Vector3(0,-.6,1)},'pistolAimDown'],
    ['pistol-reload',{mode:'reload',hold:'pistol',style:'pistol',f:.45,dir:new T.Vector3(0,0,1)},'pistolReload'],
    ['rifle-existing',{mode:'aim',hold:'rifle',dir:new T.Vector3(0,0,1)},null],
    ['swap-existing',{mode:'draw',hold:'pistol',style:'pistol',f:.5,dir:new T.Vector3(0,0,1)},null],
    ['jab',{mode:'swing',hold:'melee',s:.48,dir:new T.Vector3(0,0,1)},'punchJab']
  ];
  for(const [kind,c] of chars)for(const [name,o,want] of seq){
    c.mix.update(.016);C.pose(c,{...o,gun:null});
    out.states.push({kind,state:name,expected:want,chosen:c._headVisual?.name||null,ok:(c._headVisual?.name||null)===want});
  }
  // Supply only an animation-state timestamp; don't execute game attacks to test visual selection.
  C.state.lastShotT=G.clock-.08;C.pose(hero,{mode:'aim',hold:'pistol',dir:new T.Vector3(0,0,1),gun:null});
  out.states.push({kind:'player',state:'shoot-visual',expected:'pistolShoot',chosen:hero._headVisual?.name||null,ok:hero._headVisual?.name==='pistolShoot'});
  C.state.lastShotT=refTime;
  out.fullClipAvailable=chars.every(([,c])=>!!c.A.die&&!!c.A.pickupTable);
  if(window.__testGL){
    const x=P.x,y=P.y,z=P.z;
    chars.forEach(([,c],i)=>{c.root.visible=true;c.root.position.set(x+(i-1)*1.5,y,z);c.root.rotation.set(0,0,0);c.mix.update(.016);C.pose(c,{mode:i===1?'reload':'aim',hold:'pistol',style:'pistol',f:.47,dir:new T.Vector3(0,0,1),gun:null});});
    G.camera.position.set(x,y+1.5,z+6);G.camera.lookAt(x,y+1,z);G.camera.updateMatrixWorld(true);G.focus.set(x,y+1,z);G.pauseDraw=1;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    out.photos['anim-visual-cabeca']=G.renderer.domElement.toDataURL('image/png');
  }
  return out;
}
