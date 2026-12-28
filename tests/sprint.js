async () => {
 G.paused=true;
 const P=G.Player,S=G.Passo,dt=1/60,pm=G.mods.find(m=>m.name==='people'),em=G.mods.find(m=>m.name==='energy'),out={photos:{}};
 const F=G.Grandes.aero,a=F.W(-240,-340),h=F.a+Math.PI/2;
 Object.assign(P,{x:a[0],y:G.ground(a[0],a[1]),z:a[1],vx:0,vz:0,vy:0,h,vehicle:null,fall:null,sentado:null,swim:false,ground:true,_px:a[0],_pz:a[1]});
 G.cam.yaw=h;G.camera.position.set(P.x+3,P.y+3,P.z+3);G.focus.set(P.x,P.y,P.z);G.Sol.mod.update(.4);S.reset();
 Object.assign(G.inp,{mx:0,my:1,run:true,jump:false,dive:false});
 let max=0,last=[P.x,P.z],maxY=0,air=0;
 for(let i=0;i<360;i++){G.clock+=dt;pm.update(dt);if(em)em.update(dt);if(i%30===0)G.Sol.mod.update(.5);let sp=Math.hypot(P.x-last[0],P.z-last[1])/dt;if(i>90)max=Math.max(max,sp);maxY=Math.max(maxY,Math.abs(P.y-G.standY(P.x,P.z,P.y)));if(!P.ground)air++;last=[P.x,P.z];}
 out.maxSpeed=max;out.speedBeforeStop=Math.hypot(P.vx,P.vz);out.airFrames=air;out.floorError=maxY;out.passoOn=S.on;out.clips=P.c.A?Object.keys(P.c.A):[];
 async function photo(name){if(!window.__testGL)return;G.camera.position.set(P.x+Math.cos(h)*3.8-Math.sin(h)*2,P.y+1.7,P.z-Math.sin(h)*3.8-Math.cos(h)*2);G.camera.lookAt(P.x,P.y+1,P.z);G.camera.updateMatrixWorld(true);G.focus.set(P.x,P.y,P.z);G.mods.find(m=>m.name==='districts').update(.3);G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos[name]=G.renderer.domElement.toDataURL("image/png");}
 await photo('corrida');
 G.inp.my=0;G.inp.run=false;const sx=P.x,sz=P.z;
 let frames=0,prev=out.speedBeforeStop,maxDrop=0;
 for(;frames<180;frames++){G.clock+=dt;pm.update(dt);if(em)em.update(dt);const v=Math.hypot(P.vx,P.vz);maxDrop=Math.max(maxDrop,prev-v);prev=v;if(v<.05)break;}
 out.stopSeconds=frames/60;out.stopTravel=Math.hypot(P.x-sx,P.z-sz);out.maxDropPerFrame=maxDrop;out.finalSpeed=Math.hypot(P.vx,P.vz);await photo('parada');G.Settings.open();const b=document.querySelector('#cfg nav [data-t="Créditos"]');if(b)b.click();out.credits=document.querySelector('#cfgL').textContent.includes('The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217');return out;
}
