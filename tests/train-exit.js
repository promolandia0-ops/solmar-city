() => {
 G.paused=true;
 const P=G.Player,M=G.Metro,dt=1/60,mm=G.mods.find(m=>m.name==='metro'),lm=G.mods.find(m=>m.name==='linha');
 const s=M.st[0],out={};
 function pos(x,y,z){Object.assign(P,{x,y,z,vx:0,vy:0,vz:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true,_px:x,_pz:z});P.c.root.position.set(x,y,z);G.focus.set(x,y,z);G.camera.position.set(x,y+2,z+1);G.cam.pos.copy(G.camera.position);G.cam.tgt.set(x,y+1,z);}
 function step(){G.clock+=dt;mm.update(dt);lm.update(dt);}
 function wait(f,n){for(let i=0;i<n;i++){step();if(f())return true;}return false;}
 let a=M.P2(s,2.8,0);pos(a[0],s.y+M.kit.PH,a[1]);G.sub=1;
 let t;out.arrival=wait(()=>!!(t=M.trains.find(t=>t.on&&t.at===s&&t.door>0.85)),5400);
 if(!t)return out;
 let c=t.cars[1];a=M.wor(c,-.9,0);pos(a[0],t.y+M.kit.PH,a[1]);step();out.boarded=M.ride===t;
 out.departed=wait(()=>t.state==='run'&&t.v>5,3000);
 a=M.wor(c,-1.55,0);pos(a[0],t.y+M.kit.PH,a[1]);step();out.closedDoorHeld=M.ride===t&&Math.abs(M.loc(c,P.x,P.z)[0])<1.06;
 // Put the player at the aisle of an active walking passenger, then simulate ordinary station/train updates.
 const r=M.gente.find(r=>r.tr===t&&r.car&&r.a);
 if(r){c=r.car;r.sit=0;r.st='procura';r.rota=[[0,r.lz]];r.lx=0;r.lz=0;r.lat=0;r.i=t.cars.indexOf(c);r.lug=[r.i,1.03,3];let q=M.wor(c,0,0.1);pos(q[0],t.y+M.kit.PH,q[1]);let sep=0;
 for(let i=0;i<45;i++){step();sep=Math.hypot(P.x-r.x,P.z-r.z);}
 out.passengerSeparation=sep;out.stayed=M.ride===t;
 }
 out.nextStation=wait(()=>t.state==='parado'&&t.door>0.85,12000);
 if(out.nextStation){c=t.cars[1];a=M.wor(c,-1.55,0);pos(a[0],t.y+M.kit.PH,a[1]);step();out.exit=M.ride!==t;out.exitStation=t.at?.name;}
 return out;
}
