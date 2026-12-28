async () => {
 G.paused=true;
 const F=G.Frota,B=F.barcos,P=G.Player,mod=G.mods.find(m=>m.name==='frota'),out=[];
 function pos(s){Object.assign(P,{x:s.x,y:G.WL-1,z:s.z,vehicle:null,swim:true,fall:null});Object.assign(G.player,{x:s.x,y:P.y,z:s.z});G.camera.position.set(s.x+2,P.y+3,s.z+2);}
 // Each berth is approached as a player would. Mark a previously piloted boat touched,
 // keep it nearby parked, and attempt the next berth.
 const ss=B.spots.slice(0,8);
 for(const s of ss){
  pos(s);
  for(let i=0;i<4;i++)mod.update(.31);
  const v=s.v;
  out.push({x:s.x,z:s.z,exists:!!v,nearest:!!v&&G.Veh.nearest(s.x,s.z,5.5)===v,active:B.pool.filter(v=>!v.hidden).length});
  if(v)v.touched=true;
 }
 const photos={};
 if(window.__testGL){const s=ss[ss.length-1],v=s.v;if(v){G.camera.position.set(v.x+7,v.y+6,v.z+9);G.camera.lookAt(v.x,v.y+1,v.z);G.camera.updateMatrixWorld(true);G.focus.set(v.x,v.y,v.z);G.mods.find(m=>m.name==='districts').update(.3);G.mods.find(m=>m.name==='vehicles')?.update(.016);G.mods.find(m=>m.name==='frota').update(.31);G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));photos['marina-lanchas']=G.renderer.domElement.toDataURL("image/png");}}
 return {berths:B.spots.length,pool:B.pool.length,out,photos};
}
