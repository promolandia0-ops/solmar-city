async () => {
  G.paused=true;
  const S=G.Sol,P=G.Player,T=G.T,out={photos:{},actual:null,synthetic:null,failures:[]};
  function focus(x,z,y=5){P.x=x;P.z=z;P.y=y;P.vx=P.vy=P.vz=0;P.c.root.position.set(x,y,z);S.foco(x,z,true);G.focus.set(x,y+1,z);}
  function colliders(l,x,z){return G.colsNear(x,z).filter(c=>c.lote===l&&c.fino);}
  function at(l,f,i){const co=Math.cos(l.a),si=Math.sin(l.a);return {x:l.x+f[i]*co+f[i+1]*si,z:l.z-f[i]*si+f[i+1]*co,y:l.y+(f[i+4]+f[i+5])/2,i};}
  const key=(l,x,z,y)=>colliders(l,x,z).find(c=>c.y0<=y&&c.h>=y&&G.Fis.inside(c,x,z));
  function hit(x,z,y){const o={x,z};return !!G.pushOut(o,.28,y);}
  // Find a solid on a REAL, populated lot more than one streaming radius from its centre.
  const candidates=[];
  for (const l of G.Obra.lots){
    const f=l.m['so'+l.flip]?.f;if(!f?.length)continue;
    let edge=null,far=0;
    for(let i=0;i<f.length;i+=7){
      if(f[i+5]-f[i+4]<.8||Math.min(f[i+2],f[i+3])<.12)continue;
      const p=at(l,f,i),d=Math.hypot(p.x-l.cx,p.z-l.cz);
      if(d>far){far=d;edge=p;}
    }
    if(edge&&far>86)candidates.push({l,f,edge,far});
  }
  candidates.sort((a,b)=>b.far-a.far);
  if(candidates.length){
    const {l,f,edge,far}=candidates[0], beforeCount=f.length/7;
    focus(8500,-8500,5);const before=S.lotDetail(l);
    const roughBefore=!!l.bxc;
    focus(edge.x,edge.z,edge.y);const a=S.lotDetail(l), old=key(l,edge.x,edge.z,edge.y);
    let other=null,dist=0;
    for(let i=0;i<f.length;i+=7){
      if(f[i+5]-f[i+4]<.8||Math.min(f[i+2],f[i+3])<.12)continue;
      const p=at(l,f,i),d=Math.hypot(p.x-edge.x,p.z-edge.z);
      if(d>dist){dist=d;other=p;}
    }
    let opposite=null,retained=false,b=null;
    const edgeHit=hit(edge.x,edge.z,edge.y);
    if(other){focus(other.x,other.z,other.y);b=S.lotDetail(l);opposite=!!key(l,other.x,other.z,other.y);retained=!!old&&colliders(l,edge.x,edge.z).includes(old);}
    if(window.__testGL){
      const p=other||edge,y=G.ground(p.x,p.z);G.camera.position.set(p.x+16,y+10,p.z+19);G.camera.lookAt(p.x,y+1,p.z);G.camera.updateMatrixWorld(true);G.focus.set(p.x,y+1,p.z);G.mods.find(m=>m.name==='obra')?.update(1);G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos['lote-grande-borda']=G.renderer.domElement.toDataURL('image/png');
    }
    focus(8500,-8500,5);const released=S.lotDetail(l);
    out.actual={model:l.m.id,edgeDistance:far,oppositeDistance:dist,before,roughBefore,edge:a,edgeCollider:!!old,edgeHit,opposite:b,oppositeCollider:opposite,sameFineReference:retained,released,roughRestored:!!l.bxc,remainingFine:colliders(l,edge.x,edge.z).length,expectedFineCount:beforeCount};
    if(before.refs!==0||!roughBefore||a.refs<1||a.count!==beforeCount||!old||!edgeHit||!opposite||!retained||b.count!==beforeCount||released.refs!==0||released.count!==0||!l.bxc||out.actual.remainingFine!==0)out.failures.push('actual large lot streaming');
  }else out.failures.push('no real large lot with remote solid');
  // Deterministic isolated fixture at two remote edges; exact count and same identity
  // through ref handoffs, hysteresis, release/re-entry. The two solids lie 280 m apart.
  const x=11220,z=11220,y=7;
  const f=new Float32Array([-140,0,5,6,-1,3,0, 140,0,5,6,-1,3,0]);
  const l={x,z,y,a:0,cx:x,cz:z,R:150,flip:1,m:{id:'stream-test-fixture',so1:{f,w:[]},bx1:[[-140,0,5,6,3,-1,0],[140,0,5,6,3,-1,0]]},bxc:null};
  G.Obra.grosso(l);S.lote(l);S.lote(l); // registration must be idempotent
  const L=x-140,R=x+140;
  focus(L,z,y+1);
  const a=S.lotDetail(l),first=key(l,L,z,y+1),roughRemoved=l.bxc===null;
  const nUnique=new Set(colliders(l,L,z)).size;
  focus(R,z,y+1);const b=S.lotDetail(l),second=key(l,R,z,y+1);
  const transferred=!!first&&colliders(l,L,z).includes(first);
  focus(R,z+90,y+1);const h=S.lotDetail(l),held=!!second&&colliders(l,R,z).includes(second);
  focus(R+500,z+500,y+1);const off=S.lotDetail(l),roughBack=!!l.bxc&&l.bxc.length===2,oldGone=!colliders(l,L,z).length&&!colliders(l,R,z).length;
  focus(L,z,y+1);const again=S.lotDetail(l),newC=key(l,L,z,y+1),recreated=!!newC&&newC!==first;
  focus(R+500,z+500,y+1);if(l.bxc){G.delCols(l.bxc);l.bxc=null;}
  out.synthetic={left:a,right:b,hysteresis:h,released:off,reentered:again,roughRemoved,roughBack,oldGone,transferred,held,recreated,nUnique};
  if(a.refs<2||b.refs<2||a.count!==2||b.count!==2||h.count!==2||!roughRemoved||!roughBack||!oldGone||!transferred||!held||!recreated||nUnique!==1||off.refs!==0||off.count!==0||again.count!==2)out.failures.push('synthetic reference counting / hysteresis');
  out.pass=!out.failures.length;
  return out;
}
