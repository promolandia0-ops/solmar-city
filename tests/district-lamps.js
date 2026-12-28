async () => {
  G.paused=true;
  const F=G.Fis, RU=G.Rua, DS=G.Dist, P=G.Player, V=G.Veh;
  const FM=G.mods.find(m=>m.name==='fisica'), RM=G.mods.find(m=>m.name==='rua'), DM=G.mods.find(m=>m.name==='districts');
  const out={counts:{district:DS.lamps.length,viela:RU.fixed.filter(l=>l.source==='viela').length},cases:[],photos:{}};
  const old=[P.x,P.z], near=list=>list.filter(l=>!l.off&&l.col).sort((a,b)=>Math.hypot(a.x-old[0],a.z-old[1])-Math.hypot(b.x-old[0],b.z-old[1]))[0];
  const v=V.list.find(v=>v.kind==='car'&&v.k!=null&&!v.hidden&&!v.fake&&!v.cj);
  if(!v)throw new Error('no real car');
  const cf=Math.max(...(v.circ||[-1.45,0,1.45])), radius=v.cr||1;
  const collision=it=>{const p={x:it.x,z:it.z};return {registered:G.colsNear(it.x,it.z).includes(it.col),blocked:!!G.pushOut(p,.35,it.y+.3),distance:Math.hypot(p.x-it.x,p.z-it.z),height:it.col.h-it.col.y0};};
  const emissive=it=>it.mesh?Array.from(it.mesh.geometry.attributes.aM.array.subarray(it.first*2,it.last*2)).filter((x,n)=>n%2===0&&x===G.Obra.M.neon).length:null;
  async function photo(name){
    if(!window.__testGL)return;
    G.pauseDraw=1; await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    out.photos[name]=G.renderer.domElement.toDataURL('image/png');
  }
  G.applyTime(2);
  function put(it){
    G.Sol.foco(it.x,it.z,true);
    P.x=it.x;P.z=it.z-4;P.y=it.y;P.vehicle=v;P.fall=null;P.swim=false;P.c.root.position.set(P.x,P.y,P.z);
    Object.assign(G.player,{x:P.x,y:P.y,z:P.z});
    G.focus.set(it.light.x,it.light.y,it.light.z);
    G.camera.position.set(it.x+9,it.y+5,it.z+9);G.camera.lookAt(it.x,it.y+3,it.z);G.camera.updateMatrixWorld(true);
    Object.assign(v,{x:it.x,y:it.y,z:it.z-cf-radius-it.r-.1,h:0,vx:0,vz:12,vf:12,vr:0,vy:0,air:0,mode:'drive',hidden:false});
    for(let i=0;i<9;i++)RM.update(1/30);DM.update(1/30);
  }
  let district=near(DS.lamps);
  // If this map's current procedural builders produce no district lamp, verify
  // its registration/render implementation on a separate labeled test fixture.
  // Do not confuse this with testing a pre-existing map object.
  if(!district) {const alley=near(RU.fixed.filter(l=>l.source==='viela'));const x=(alley?.x||P.x)+8,z=(alley?.z||P.z)+8;district=DS.registerLamp(x,G.ground(x,z),z,0);district.syntheticTest=true;}
  const items=[district,near(RU.fixed.filter(l=>l.source==='viela'))];
  for(const it of items) {
    if(!it){out.cases.push({source:'viela',missing:true});continue;}
    put(it);
    const info={source:it.source,synthetic:!!it.syntheticTest,x:it.x,z:it.z,before:collision(it),lightBefore:!!it.light.real,emissiveBefore:emissive(it),contact:F.fixedLampContact(v,it,.05),miss:F.fixedLampContact({...v,x:v.x+5},it,.05),airborne:F.fixedLampContact({...v,y:it.col.h+2},it,.05)};
    if(it.source==='district'&&DS.lampInstances)info.instancesBefore=[DS.lampInstances.a.count,DS.lampInstances.b.count,DS.lampInstances.off.count,DS.lampInstances.c.count];
    await photo(it.source+'-luz-acesa');
    // Gameplay detector then its real vehicle collision integrator.
    FM.update(.05);V._physics(v,.05,0,0,false,false);RM.update(.05);DM.update(.05);
    info.after=collision(it);info.off=it.off;info.lightAfter=!!it.light.real;info.lightFlag=!!it.light.off;info.emissiveAfter=emissive(it);info.speedAfter=Math.hypot(v.vx,v.vz);
    if(it.source==='district'&&DS.lampInstances)info.instancesAfter=[DS.lampInstances.a.count,DS.lampInstances.b.count,DS.lampInstances.off.count,DS.lampInstances.c.count];
    v.vx=v.vz=v.vf=0;
    out.cases.push(info);await photo(it.source+'-luz-apagada');
  }
  P.vehicle=null; return out;
}
