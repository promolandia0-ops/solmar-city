async () => {
  const G=window.G, P=G.Player, F=G.Phone, phone=G.mods.find(m=>m.name==='phone'),out={checks:{},photos:{}};
  const $=id=>document.getElementById(id), sleep=ms=>new Promise(r=>setTimeout(r,ms)), total=()=>G.money+F.bank;
  function tick(dt=.05){G.clock+=dt;phone.update(dt,G.clock);}
  function at(x,y,z,h=0){Object.assign(P,{x,y,z,h,vx:0,vy:0,vz:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true});Object.assign(G.player,{x,y,z});P.c.root.position.set(x,y,z);G.focus.set(x,y,z);G.camera.position.set(x+3,y+1.5,z+3);G.camera.lookAt(x,y+1,z);G.camera.updateMatrixWorld(true);G.cam.pos.copy(G.camera.position);G.cam.tgt.set(x,y+1,z);}
  function app(name){if(!$('phone').classList.contains('on'))$('phBtn').click();else $('phHome').click();const b=[...document.querySelectorAll('#phScr .app')].find(b=>b.textContent.trim().endsWith(name));if(!b)throw Error('App ausente '+name);b.click();}
  const money0=G.money,bank0=F.bank,oldScooter={...F.scooter};
  G.paused=false; const open=G.Inv.open('itens');
  const mapBtn=[...document.querySelectorAll('#invG button')].find(b=>b.textContent.includes('Mapa'));
  if(mapBtn)mapBtn.click(); G.paused=true;
  out.checks.inventoryMap={entry:open,button:!!mapBtn,opened:$('bigmap').classList.contains('on'),inventoryClosed:!G.Inv.isOpen()};
  if($('bigmap').classList.contains('on')){await sleep(500);$('bmClose').click();}
  // Actual destination selection from RydeMe; the shortcut must not teleport or bypass booking.
  G.money=10000; F.bank=0; G.refreshMoney(); G.clearWanted(); const start=[P.x,P.y,P.z], priorServices=new Set(G.Veh.list.filter(v=>v.service));
  app('RydeMe'); $('pickMap')?.click();
  const choices=[...document.querySelectorAll('[data-go]')].map(b=>({b,d:G.DEST[b.dataset.go],key:b.dataset.go})).filter(q=>q.d&&q.d.every(Number.isFinite)&&!/comando|quartel|armas|delegacia/.test(q.key)).sort((a,b)=>Math.hypot(b.d[0]-P.x,b.d[1]-P.z)-Math.hypot(a.d[0]-P.x,a.d[1]-P.z));
  const pick=choices[0];
  if(!pick)throw Error('Mapa sem atalhos');
  const [dx,dz]=pick.d;
  pick.b.click(); const visible=$('bmGo').style.display==='block',selectedText=$('bmGo').textContent;
  out.checks.taxiMap={mapOpened:$('bigmap').classList.contains('on'),destination:pick.key,confirmVisible:visible,confirmLabel:selectedText,notTeleported:Math.hypot(P.x-start[0],P.z-start[2])<.01&&!G.travelling};
  if(window.__testGL)out.photos['mapa-destino-taxi']=$('bm').toDataURL('image/png');
  $('bmGo').click();
  const taxi=G.Veh.list.find(v=>v.service&&!priorServices.has(v));
  out.checks.taxiMap.booked=!!taxi; out.checks.taxiMap.closed=!$('bigmap').classList.contains('on');out.checks.taxiMap.notTeleportedAfterBooking=Math.hypot(P.x-start[0],P.z-start[2])<.01;
  if(taxi){
    // Make the real service arrive deterministically, then board using the actual world action.
    Object.assign(taxi,{x:P.x+2,z:P.z,y:P.y,vf:0,vx:0,vz:0});tick(); G.onAct();tick();
    const b=$('rSkip'), boarded=P.vehicle===taxi; const fare=Number(b?.textContent.match(/\$(\d+)/)?.[1]);
    out.checks.taxiSkip={boarded,button:!!b,fare};
    if(boarded&&b&&Number.isFinite(fare)){
      b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:44}));
      for(let i=0;i<5;i++)tick();
      const b2=$('rSkip');out.checks.taxiSkip.stable=(b2===b&&b.isConnected);
      b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:44}));
      const before=total(); b.click(); b.click();
      const paid=before-total();out.checks.taxiSkip.firstCharge=paid;out.checks.taxiSkip.longTransition=!!G.travelling;
      // Normal frame-driven sky transition; same actual callback used on a device.
      let frames=0;
      while(typeof G.camOverride==='function'&&frames++<300){G.camOverride(.05);tick(.05);if(frames%30===0)await sleep(5);}
      if(!out.checks.taxiSkip.longTransition)await sleep(800);
      for(let i=0;i<6;i++)tick();
      out.checks.taxiSkip.exited=P.vehicle!==taxi;out.checks.taxiSkip.arrivalDistance=Math.hypot(P.x-dx,P.z-dz);out.checks.taxiSkip.totalCharge=before-total();out.checks.taxiSkip.correctFareOnce=out.checks.taxiSkip.totalCharge===fare;out.checks.taxiSkip.transitionFinished=!G.travelling&&!G.camOverride;
    }
  }
  if(P.vehicle&&taxi&&P.vehicle===taxi){const exit=G.Veh.exit(taxi);P.exitVehicle(exit);}
  // Obtain a real previous car through the existing enter/exit functions.
  const car=G.Veh.list.find(v=>v.kind==='car'&&v.mode==='parked'&&!v.fake&&!v.service&&!v.burnt);
  if(car){
    const terminal=[P.x,P.y,P.z];
    at(car.x,car.y,car.z,car.h);G.Veh.enter(car);P.enterVehicle(car);const exit=G.Veh.exit(car);P.exitVehicle(exit);
    G.Veh.damage(car,180,{x:car.x,y:car.y,z:car.z},{glass:true});
    const hp=car.hp, beforePos=[car.x,car.z],broken=!!car.glassBroken;
    at(...terminal);G.clearWanted();F.scooter={day:new Date().toDateString(),used:3};G.money=0;F.bank=0;G.refreshMoney();
    app('Scooter Bros');let b=$('sDel');const quoted=Number(b?.textContent.match(/\$(\d+)/)?.[1]);if(b)b.click();
    out.checks.scooter={button:!!b,quoted,damaged:hp<car.hpMax,glassWasBroken:broken,insufficientBlocked:Math.hypot(car.x-beforePos[0],car.z-beforePos[1])<.01&&car.hp===hp};
    G.money=10000;G.refreshMoney();const before=total();b=$('sDel');if(b)b.click();
    out.checks.scooter.charge=before-total();out.checks.scooter.repaired=car.hp===car.hpMax&&!car.glassBroken&&!car.burnt&&!car.det&&!car.onFire;
    out.checks.scooter.delivered=Math.hypot(car.x-P.x,car.z-P.z)<25&&!car.hidden;out.checks.scooter.correctCharge=out.checks.scooter.charge===quoted;
    if(window.__testGL){G.camera.position.set(car.x+5,car.y+3,car.z+5);G.camera.lookAt(car.x,car.y+.9,car.z);G.camera.updateMatrixWorld(true);G.focus.set(car.x,car.y,car.z);G.pauseDraw=2;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos['scooter-carro-reparado']=G.renderer.domElement.toDataURL('image/png');}
  }
  G.money=money0;F.bank=bank0;F.scooter=oldScooter;G.refreshMoney();
  return out;
}
