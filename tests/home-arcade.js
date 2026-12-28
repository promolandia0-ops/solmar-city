async () => {
  G.paused = true;
  const P = G.Player, H = G.Homes.main(), C = G.Int.casas.l.find(h => h.h.id === H.id), F = G.Fliper;
  const im = G.mods.find(m => m.name === 'interiores'), places = G.mods.find(m => m.name === 'lugares');
  const out = { home: H.id, furnishings: {}, doors: {}, arcade: [], photos: {} };
  if (!C) throw Error('Casa principal sem interior');
  function pos(x,y,z) {
    Object.assign(P,{x,y,z,vx:0,vy:0,vz:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true,_px:x,_pz:z});
    P.c.root.position.set(x,y,z); G.focus.set(x,y,z); G.camera.position.set(x,y+1.7,z);
    G.cam.pos.copy(G.camera.position); G.cam.tgt.set(x,y+1,z+1); G.camera.lookAt(x,y+1,z+1); G.camera.updateMatrixWorld(true);
  }
  function point(u,v) { const p=C.k.P(u,v); return [p[0],C.k.y+C.k.F0,p[1]]; }
  function step(dt=.04) { im.update(dt); places.update(dt); }
  function advance(n,dt=.04) { for(let i=0;i<n;i++) step(dt); }
  function collision(x,y,z,r=.35) { const q={x,z}; const h=G.pushOut(q,r,y+.3); return { hit:!!h, moved:+Math.hypot(q.x-x,q.z-z).toFixed(3) }; }
  function atDoor(d,l=0.85) { pos(d.x+d.f[0]*l,d.y,d.z+d.f[1]*l); step(); }
  function leaf(d,ratio=.82) {
    const e=d.k*d.k*(3-2*d.k), a=d.th+(d.lk||1)*1.62*d.lado*e;
    const l=(d.w-.012)*ratio;
    return [d.hx+Math.cos(a)*l,d.y,d.hz-Math.sin(a)*l];
  }
  async function photo(name,eye,target) {
    if(!window.__testGL)return;
    G.camera.position.set(...eye); G.camera.lookAt(...target); G.camera.updateMatrixWorld(true); G.focus.set(...target);
    G.cam.pos.copy(G.camera.position); G.cam.tgt.set(...target); im.update(.016); G.pauseDraw=1;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    out.photos[name]=G.renderer.domElement.toDataURL('image/png');
  }
  const d=H.portas.find(p=>p.rua), other=G.Portas.l.find(q=>q.rua && q.casa!==H.id && q.trancada);
  if (!d) throw Error('Casa sem porta de entrada');
  out.doors.count=H.portas.length;
  atDoor(d);
  d.trancada=false; G.Portas.fecha(d); advance(28);
  out.doors.closed={k:d.k,...collision(d.x,d.y,d.z,.2)};
  const lock=()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='TRANCAR');
  atDoor(d); const bt=lock();
  out.doors.lockButton=!!bt && bt.style.display!=='none';
  if(bt) bt.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:71}));
  out.doors.locked=d.trancada;
  out.doors.lockBlocks=G.Portas.abre(d,P.x,P.z)===false && d.alvo===0;
  out.doors.unlockedAction=G.onAct(); out.doors.unlocked=!d.trancada;
  atDoor(d); out.doors.openAction=G.onAct();
  let n=0; while(d.k<.45&&n++<30)step();
  out.doors.mid={k:+d.k.toFixed(3),...collision(...leaf(d),.11)};
  // Place the player outside the doorway while inspecting the real mid-swing panel.
  if(window.__testGL) {
    const [lx,ly,lz]=leaf(d);
    await photo('casa-porta-meio',[d.x+d.f[0]*2.9,ly+1.55,d.z+d.f[1]*2.9],[lx,ly+1.05,lz]);
  }
  advance(30);
  out.doors.open={k:d.k,leaf:collision(...leaf(d),.11),aperture:collision(d.x,d.y,d.z,.25)};
  atDoor(d); out.doors.closeAction=G.onAct(); advance(30);
  out.doors.closedAgain={k:d.k,...collision(d.x,d.y,d.z,.2)};
  if(other) { atDoor(other); out.doors.unownedLockHidden=!lock() || lock().style.display==='none'; }
  pos(...point(-3.2,6.15)); step();
  for(const [name,u,v] of [['sofa',-5.35,7.6],['coffeeTable',-7.05,7.6],['kitchenIsland',-7.72,11.25],['outerWall',-9,8.7],['interiorWall',-.6,6.9],['bed',.62,7.6]]) out.furnishings[name]=collision(...point(u,v));
  const clear=point(-3.2,6.15); out.furnishings.clear=collision(...clear);
  const y=G.standY(clear[0],clear[2],clear[1]+.03); out.furnishings.floorError=+(y-clear[1]).toFixed(4);
  const target=point(-7.1,8.1), eye=point(-3.3,6.2); eye[1]+=1.45; target[1]+=1.05;
  await photo('casa-interior',eye,target);
  // Test paid cabinets by using the action selected from the real proximity system.
  const originalMoney=G.money;
  G.money=100; G.addMoney(0);
  out.cabinets=F.l.length;
  for (const id of ['cobra','cesta','contramao']) {
    const m=F.l.find(s=>s.id===id);
    if(!m) {out.arcade.push({id,error:'sem máquina'}); continue;}
    const a={id,previousRecord:+localStorage.getItem('solmar_rec_'+id)||0}, before=G.money;
    localStorage.removeItem('solmar_rec_'+id);
    const tick=()=>{places.update(.016);};
    pos(m.x,m.y,m.z); P.h=m.h; tick();
    a.label=G.actLabel; a.action=G.onAct(); a.paid=before-G.money; let q=F.estado();
    a.open=!!q&&q.id===id;
    if(!a.open) { if(q)F.sai(); out.arcade.push(a); continue; }
    for(let i=0;i<1600&&!q.fim;i++){
      // Real inputs: Cobra begins moving right toward food; basketball uses keyboard-shoot; car coasts.
      if(id==='cesta'&&i%30===0)q.i.kp.z=1;
      F.passo(.05);
      if(q.p>=1 && window.__testGL && !out.photos['fliper-'+id]) {
        out.photos['fliper-'+id]=document.querySelector('#fliper canvas').toDataURL('image/png');
      }
    }
    a.score=Math.floor(q.p); a.gameOver=!!q.fim;
    a.ticketBeforeExit=F.tk;
    const screen=document.querySelector('#fliper .s');
    if(screen)screen.click(); else F.sai();
    a.exit=!F.estado(); a.record=+localStorage.getItem('solmar_rec_'+id)||0;
    a.ticketAfterExit=F.tk; a.recordSaved=a.score>0&&a.record===a.score;
    a.noDuplicateTickets=a.ticketAfterExit===a.ticketBeforeExit;
    const money2=G.money;
    // Re-enter and verify the active record comes from saved storage, then exit without playing.
    pos(m.x,m.y,m.z); tick(); G.onAct(); q=F.estado();
    a.loadedRecord=q?.rec||0; a.secondPaid=money2-G.money;
    if(q)F.sai();
    if(a.previousRecord>a.record)localStorage.setItem('solmar_rec_'+id,a.previousRecord);
    out.arcade.push(a);
  }
  // Verify early exit after positive score actually preserves record (no game-over required).
  const m=F.l.find(s=>s.id==='contramao');
  if(m){ const beforeRec=+localStorage.getItem('solmar_rec_contramao')||0; localStorage.removeItem('solmar_rec_contramao');
    pos(m.x,m.y,m.z); places.update(.016); G.onAct(); const q=F.estado();
    if(q){for(let i=0;i<20&&!q.fim;i++)F.passo(.05); const p=Math.floor(q.p),t=F.tk,live=!q.fim; F.sai();
      out.earlyExit={score:p,live,record:+localStorage.getItem('solmar_rec_contramao')||0,noTickets:F.tk===t};
      localStorage.setItem('solmar_rec_contramao',Math.max(p,beforeRec));
    }
  }
  G.money=originalMoney; G.addMoney(0);
  if(m){ pos(m.x,m.y,m.z); const eye=[m.x-Math.sin(m.h)*2.4,m.y+1.6,m.z-Math.cos(m.h)*2.4],tar=[m.x+Math.sin(m.h)*1.2,m.y+1.2,m.z+Math.cos(m.h)*1.2]; await photo('fliperama-interior',eye,tar); }
  return out;
}
