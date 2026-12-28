async () => {
 G.paused=true;
 const P=G.Player,F=G.Forca,M=G.mods.find(m=>m.name==='forca'),pol=G.mods.find(m=>m.name==='police'),dt=1/60,out={photos:{},cases:[]};
 function pos(x,y,z){Object.assign(P,{x,y,z,vx:0,vz:0,vy:0,vehicle:null,fall:null,swim:false,sentado:null,ground:true});Object.assign(G.player,{x,y,z});P.c.root.position.set(x,y,z);G.focus.set(x,y,z);G.camera.position.set(x+3,y+2,z+3);G.camera.lookAt(x,y+1,z);G.camera.updateMatrixWorld(true);G.cam.pos.copy(G.camera.position);G.cam.tgt.set(x,y+1,z);G.sub=0;}
 // Test solid bodies separately from the chase state.
 F.livre=true;G.clearWanted();
 for(const S of F.sites){let r=S.L.find(r=>r.way&&r.tipo==='portao');pos(r.x+2,S.y+.1,r.z);G.Sol.mod.update(.5);
 for(let i=0;i<140;i++){G.clock+=dt;M.update(dt);}
 let a=r.a||S.vivos.find(r=>r.a)?.a;
 if(!a){out.cases.push({id:S.id,spawn:false});continue;}
 let before={x:a.x,y:a.y,z:a.z};pos(a.x+.12,a.y,a.z);let min0=Math.hypot(P.x-a.x,P.z-a.z);
 for(let i=0;i<20;i++){G.clock+=dt;M.update(dt);}
 let dist=Math.hypot(P.x-a.x,P.z-a.z);
 out.cases.push({id:S.id,spawn:true,model:a.c?.root?.type,bodyMeshes:a.c?.meshes?.length,initialOverlap:min0,finalDistance:dist,solid:dist>=.5});
 if(window.__testGL){G.camera.position.set(a.x+3,a.y+2,a.z+3);G.camera.lookAt(a.x,a.y+1,a.z);G.camera.updateMatrixWorld(true);G.focus.set(a.x,a.y,a.z);G.mods.find(m=>m.name==='districts').update(.3);G.mods.find(m=>m.name==='atores').update(dt);M.update(dt);G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos['guarda-'+S.id]=G.renderer.domElement.toDataURL("image/png");}
 }
 F.livre=false;const s=F.sites[0],q=s.F.W(0,15);pos(q[0],s.y+.1,q[1]);G.clearWanted();G.Sol.mod.update(.5);
 for(let i=0;i<60*6;i++){G.clock+=dt;M.update(dt);if(pol)pol.update(dt);}
 out.chase={stars:G.wantedLevel(),visibleGuards:s.vivos.filter(r=>r.a).length,police:G.Police.officers.filter(o=>o.active).length,vehicleTypes:[...new Set(G.Police.cruisers.filter(v=>!v.hidden).map(v=>v.force))]};
 return out;
}
