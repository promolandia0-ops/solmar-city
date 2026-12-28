async () => {
  G.paused=true;
  const P=G.Player, B=G.People, dt=1/60, out={photos:{},checks:{}};
  const pm=G.mods.find(m=>m.name==='people'), cargo=G.mods.find(m=>m.name==='carga'), vm=G.mods.find(m=>m.name==='voo');
  const c=P.c, orig=[P.x,P.y,P.z], qn=c=>c._visual?{name:c._visual.name,weight:+c._visual.w.toFixed(3),phase:+c._visual.phase.toFixed(3),appliedBones:c._visual.n}:null;
  const bm=c=>B.boneMap(c.model);
  const finite=c=>Object.values(bm(c)).every(b=>Number.isFinite(b.quaternion.length())&&Math.abs(b.quaternion.length()-1)<.025);
  function pos(x,y,z,h=0) {
    Object.assign(P,{x,y,z,h,vx:0,vz:0,vy:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true,_px:x,_pz:z,_mv:0});
    G.Passo.reset(); Object.assign(G.player,{x,y,z}); c.root.position.set(x,y,z); c.root.rotation.set(0,h,0); c.root.visible=true;
    G.focus.set(x,y,z); G.camera.position.set(x+3,y+1.5,z+3); G.camera.lookAt(x,y+1,z); G.camera.updateMatrixWorld(true);G.cam.pos.copy(G.camera.position); G.cam.tgt.set(x,y+1,z);
  }
  async function photo(name,x,y,z,h=0) {
    if(!window.__testGL)return; G.camera.position.set(x+Math.sin(h)*3+Math.cos(h)*1.5,y+1.45,z+Math.cos(h)*3-Math.sin(h)*1.5);
    G.camera.lookAt(x,y+1,z); G.camera.updateMatrixWorld(true); G.focus.set(x,y+1,z);G.pauseDraw=1;
    G.mods.find(m=>m.name==='districts').update(.05);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    out.photos[name]=G.renderer.domElement.toDataURL('image/png');
  }
  // Live player cargo state through normal people movement / cargo object attachment modules.
  pos(...orig); G.inp.mx=0;G.inp.my=.45;G.inp.run=false;G.inp.jump=false;G.cam.yaw=P.h;
  const start=[P.x,P.z]; G.Carga.get('fardo');
  for(let i=0;i<45;i++){G.clock+=dt;pm.update(dt);cargo.update(dt);}
  out.checks.playerCarry={pose:qn(c),travel:Math.hypot(P.x-start[0],P.z-start[1]),itemVisible:!!G.Carga.m?.visible,finite:finite(c),ground:P.ground};
  await photo('anim-carga',P.x,P.y,P.z,P.h);
  G.Carga.drop(); G.inp.my=0;
  for(let i=0;i<28;i++){pm.update(dt);cargo.update(dt);}
  out.checks.carryRelease={pose:qn(c),finite:finite(c)};
  // Existing pickup flag selects Interact without creating a new action/button.
  P.pega=.5; for(let i=0;i<9;i++){pm.update(dt);cargo.update(dt);}
  out.checks.pickup={pose:qn(c),finite:finite(c)};
  P.pega=0;
  // A real world bench and standard seating IK, not a stand-in pose.
  const seat=G.Bancos.list.find(s=>!s.g&&Number.isFinite(s.y)&&Number.isFinite(s.x));
  if(seat) {
    const floor=seat.f??G.ground(seat.x,seat.z); pos(seat.x,floor,seat.z,seat.h);
    P.sentado={q:seat,t:0};
    for(let i=0;i<55;i++)G.Bancos.passo(P,c,dt);
    const hips=bm(c).Hips.getWorldPosition(new THREE.Vector3());
    out.checks.playerSeated={pose:qn(c),seated:!!P.sentado,hipsSeatDelta:+(hips.y-seat.y).toFixed(3),finite:finite(c)};
    await photo('anim-sentado',seat.x,P.y,seat.z,seat.h);
    G.Bancos.levantar();
  } else out.checks.playerSeated={missing:true};
  // Same gait on differently dressed NPCs: upper-body formal style must not change hip/leg tracks.
  const formal=B.makeChar('man',3,{body:'terno2'}), control=B.makeChar('man',3,{body:'m01'});
  pos(...orig); formal.ph=control.ph=.25;
  for(let i=0;i<72;i++){B.locomote(formal,1.35,dt,false);formal.mix.update(dt);B.locomote(control,1.35,dt,false);control.mix.update(dt);}
  const m1=bm(formal),m2=bm(control),legs=['Hips','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
  out.checks.formal={formal:qn(formal),control:qn(control),hipPosDelta:m1.Hips.position.distanceTo(m2.Hips.position),maxLegDelta:Math.max(...legs.map(k=>m1[k].quaternion.angleTo(m2[k].quaternion))),upperDelta:m1.LeftArm.quaternion.angleTo(m2.LeftArm.quaternion),finite:finite(formal)&&finite(control)};
  formal.root.position.set(P.x-1.15,P.y,P.z);control.root.position.set(P.x+1.15,P.y,P.z);formal.root.visible=control.root.visible=true;formal.root.rotation.y=control.root.rotation.y=0;
  await photo('anim-social',P.x,P.y,P.z,0);
  formal.root.visible=control.root.visible=false;
  // Existing worker role and carried cargo state; use the live district pool if available.
  const work=G.Dist._roles?.find(r=>r.type==='worker');
  if(work && G.Dist._dbg().built) {
    G.Dist._rebind(work.x,work.z);
    if(work.body){const w=work.body.c,save=[work.carry,work.reach,work.fleeing];work.carry=true;work.reach=0;work.fleeing=false;
      for(let i=0;i<65;i++){B.locomote(w,1.25,dt,false);w.mix.update(dt);}
      out.checks.worker={pose:qn(w),finite:finite(w)};
      [work.carry,work.reach,work.fleeing]=save;
    }
  }
  // Actual civilian aircraft cockpit entry via the existing interaction and normal update.
  const v=G.Voo?.list.find(v=>v.tipo==='civil'&&v.S?.sent);
  if(v) {const S=v.S, x=v.x+Math.cos(v.h)*S.porta[0]+Math.sin(v.h)*S.porta[1],z=v.z-Math.sin(v.h)*S.porta[0]+Math.cos(v.h)*S.porta[1];
    pos(x,v.y,z,v.h);G.Sol.mod.update(.4);vm.update(.3);G.onAct();
    const entered=P.vehicle===v;
    if(entered){for(let i=0;i<44;i++){G.clock+=dt;vm.update(dt);}
      out.checks.driver={entered,pose:qn(c),finite:finite(c),visible:c.root.visible};
      const at=G.Veh.exit(v);P.exitVehicle(at);
    } else out.checks.driver={entered:false};
  }
  return out;
}
