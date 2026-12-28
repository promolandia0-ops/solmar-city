async () => {
 G.paused=true;
 const P=G.Player,A=G.Voo,q=A.pq,dt=1/60,vm=G.mods.find(m=>m.name==='voo'),out={photos:{}};
 const v=A.list.find(v=>v.tipo==='civil'||v.kind==='civil');
 if(!v)throw Error('civil aircraft missing');
 const S=v.S; const x=v.x+Math.cos(v.h)*S.porta[0]+Math.sin(v.h)*S.porta[1],z=v.z-Math.sin(v.h)*S.porta[0]+Math.cos(v.h)*S.porta[1];
 Object.assign(P,{x,y:v.y,z,vx:0,vy:0,vz:0,vehicle:null,swim:false,fall:null,ground:true,sentado:null});
 Object.assign(G.player,{x,y:v.y,z});G.focus.set(x,v.y,z);G.camera.position.set(x+6,v.y+4,z+6);
 G.Sol.mod.update(.4);vm.update(.3);G.onAct();
 out.entered=P.vehicle===v;
 if(!out.entered)return out;
 // Controlled fictional in-game starting position to isolate the parachute state.
 v.y=G.ground(v.x,v.z)+125;v.gy=G.ground(v.x,v.z);v.chao=false;v.agua=false;v.vx=v.vz=v.vy=0;
 G.onAct();out.exitedAircraft=P.vehicle===q&&q.on;
 v.hidden=true;
 function frame(mx=0,my=0){G.inp.mx=mx;G.inp.my=my;G.inp.b.a=0;G.clock+=dt;vm.update(dt);if(q.on){Object.assign(P,{x:q.x,y:q.y,z:q.z});Object.assign(G.player,{x:q.x,y:q.y,z:q.z});} }
 async function photo(name){if(!window.__testGL)return;G.camera.position.set(q.x+6,q.y+3,q.z+10);G.camera.lookAt(q.x,q.y+2.5,q.z);G.camera.updateMatrixWorld(true);G.focus.set(q.x,q.y,q.z);G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos[name]=G.renderer.domElement.toDataURL('image/png');}
 for(let i=0;i<48;i++)frame();out.fall={on:q.on,opened:!!q.ab,vy:q.vy,bodyVisible:P.c.root.visible};await photo('paraquedas-queda');
 G.onAct();for(let i=0;i<70;i++)frame();out.deploy={opened:!!q.ab,fraction:q.k,bodyVisible:P.c.root.visible};await photo('paraquedas-aberto');
 const heading=q.h;for(let i=0;i<40;i++)frame(.7,0);out.turn={delta:Math.abs(q.h-heading),roll:q.roll};await photo('paraquedas-curva');
 let frames=0;for(;frames<4200&&q.on;frames++){frame(0,-.4);if(frames%60===0)G.Sol.mod.update(.05);}
 out.land={frames,on:q.on,exited:P.vehicle!==q,swim:!!P.swim,fall:!!P.fall,groundError:Math.abs(P.y-G.standY(P.x,P.z,P.y+.5,.4)),finite:[P.x,P.y,P.z].every(Number.isFinite)};
 return out;
}
