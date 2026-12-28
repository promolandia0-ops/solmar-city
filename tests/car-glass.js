async () => {
  G.paused = true;
  const T=G.T,P=G.Player,V=G.Veh,VM=G.mods.find(m=>m.name==='vehicles'),DM=G.mods.find(m=>m.name==='vdamage');
  const cars=V.list.filter(c=>c.kind==='car'&&c.k!=null&&!c.fake&&!c.cj&&!c.hidden&&!c.burnt&&!c.ext&&!c.cop&&!c.frota);
  if(cars.length<2)throw new Error('two ordinary cars required');
  const [v,o]=cars;
  const start=V.freeGround(P.x,P.z,8)||V.freeGround(90,923,8)||V.freeGround(-100,800,8);
  if(!start)throw new Error('no clear test area');
  const [x,z]=start,y=G.ground(x,z),M=new T.Matrix4(),out={position:{x,y,z},photos:{},stages:[]};
  G.Sol.foco(x,z,true);
  V.repair(v); V.repair(o);
  function observer(px,pz){
    Object.assign(P,{x:px,y:G.ground(px,pz),z:pz,vehicle:null,vx:0,vz:0,fall:null,swim:false,sentado:null,ground:true});
    Object.assign(G.player,{x:px,y:P.y,z:pz});P.c.root.position.set(px,P.y,pz);G.focus.set(px,P.y+1,pz);
    G.camera.position.set(px+4,P.y+2.5,pz+4);G.camera.lookAt(x,y+1,z-1);G.camera.updateMatrixWorld(true);
  }
  function arrange(speed) {
    Object.assign(v,{x,y,z:z-3.5,h:0,mode:'parked',hidden:false,air:0,spin:0,vx:0,vz:speed,vf:speed,vr:0,vy:0,pitch:0,roll:0,pg:G.smoothGround(x,z-3.5),stun:0});
    Object.assign(o,{x,y,z:z+3.5,h:Math.PI,mode:'parked',hidden:false,air:0,spin:0,vx:0,vz:0,vf:0,vr:0,vy:0,pitch:0,roll:0,pg:G.smoothGround(x,z+3.5),stun:0});
  }
  function draw() {
    VM._recycle=0;VM.update(.0001,G.clock);DM.update(0);
  }
  const visibleInstance=()=>{V.inst.IG.getMatrixAt(v.k,M);return M.elements[0]!==0||M.elements[1]!==0||M.elements[2]!==0;};
  const loose=()=>G.scene.children.find(m=>m.name==='vidroDanificado'&&Math.hypot(m.matrix.elements[12]-v.x,m.matrix.elements[14]-v.z)<.05);
  function snapshot(name) {
    const glass=v.det?.glass||loose(),u=glass?.geometry?.attributes?.uv;
    return {name,glassBroken:v.glassBroken||0,hp:v.hp,hpMax:v.hpMax,detached:!!v.det,loose:!!loose(),glassVisible:!!glass?.visible,glassInstanced:visibleInstance(),uvCount:u?.count||0,hasTexture:!!glass?.material?.map,roughness:glass?.material?.roughness??null};
  }
  async function photo(name){
    if(!window.__testGL)return;
    G.camera.position.set(v.x+3.8,v.y+2.3,v.z+4.5);G.camera.lookAt(v.x,v.y+1,v.z);G.camera.updateMatrixWorld(true);
    G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos[name]=G.renderer.domElement.toDataURL('image/png');
  }
  observer(x+5,z-3);
  arrange(0);draw();out.stages.push(snapshot('intacto'));await photo('vidro-intacto');
  const hits=[],orig=V.onImpact;
  V.onImpact=function(car,speed,hx,hz,other){if(car===v)hits.push({speed,other:other===o?'carro':'obstaculo'});return orig(car,speed,hx,hz,other);};
  try {
    // Real car collision integrator, not direct V.onImpact or visual damage injection.
    for(const [name,speed,expected] of [['trincado',23,1],['estilhacado',39,2]]){
      const prev=v.glassBroken||0;
      G.clock=(G.clock||0)+1;arrange(speed);
      for(let i=0;i<60&&(v.glassBroken||0)===prev;i++)V._physics(v,1/60,0,0,false,false);
      v.vx=v.vz=v.vf=v.vy=v.spin=o.vx=o.vz=o.vf=o.vy=o.spin=0;
      draw();const stage=snapshot(name);stage.expected=expected;stage.pass=stage.glassBroken===expected&&!stage.glassInstanced&&stage.glassVisible&&stage.hasTexture&&stage.uvCount>0;out.stages.push(stage);await photo('vidro-'+name);
    }
    // Lose the expensive dent mesh by moving the observer, not the car. Returning
    // must preserve the actual damage state and hide the normal instanced glass.
    observer(x+180,z+180);DM.update(0);out.detachedAfterDistance=!!v.det;
    observer(v.x+5,v.z+4);draw();const back=snapshot('retorno');back.pass=back.glassBroken===2&&!back.glassInstanced&&back.glassVisible&&back.loose;out.stages.push(back);await photo('vidro-retorno');
    V.repair(v);draw();const fixed=snapshot('reparado');fixed.pass=fixed.glassBroken===0&&fixed.glassInstanced&&!fixed.loose&&!fixed.detached;out.stages.push(fixed);
  } finally {V.onImpact=orig;}
  out.impacts=hits;out.hadPhysicalCarImpact=hits.some(h=>h.other==='carro');out.pass=out.hadPhysicalCarImpact&&out.stages.slice(1).every(s=>s.pass)&&!out.detachedAfterDistance;
  return out;
}
