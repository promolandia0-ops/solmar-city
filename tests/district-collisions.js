async () => {
  G.paused = true;
  const P = G.Player, S = G.Sol, DS = G.Dist, out = { photos: {}, rotated: {}, categories: {}, props: [], failures: [] };
  const near = (a,b,eps=.06) => Math.abs(a-b)<eps;
  const trans = (l,u,v) => [l.x+u*Math.cos(l.a)+v*Math.sin(l.a),l.z-u*Math.sin(l.a)+v*Math.cos(l.a)];
  function move(x,z,y) {
    P.x=x;P.z=z;P.y=y;P.vx=P.vy=P.vz=0;P.c.root.position.set(x,y,z);
    G.focus.set(x,y+1,z);S.foco(x,z,true);
  }
  function point(x,z,y,r=.35) {
    const p={x,z};const hit=G.pushOut(p,r,y);
    return {hit:!!hit, displacement:Math.hypot(p.x-x,p.z-z)};
  }
  // A synthetic exact rotated building deliberately outside the island to isolate the solver.
  let c;const ox=130,oz=170,localX=11700,localZ=-11700,a=.67,x=localX+ox,z=localZ+oz;
  DS.shifted(ox,oz,()=>{c=DS.col(localX,localZ,18,18,a,8,1,true);});
  try {
    const corners=[[-8.85,-8.85],[8.85,-8.85],[8.85,8.85],[-8.85,8.85]];
    const trans2=(u,v)=>[x+u*Math.cos(a)+v*Math.sin(a),z-u*Math.sin(a)+v*Math.cos(a)];
    out.rotated={center:point(x,z,4),corners:corners.map(p=>point(...trans2(...p),4)),outside:point(...trans2(12,0),4),
      shiftedCenter:!!c&&near(c.rot.cx,x)&&near(c.rot.cz,z),stand:G.standY(x,z,8,0.03),camera:G.rayCols(...[x-30,4,z,x+30,4,z])};
    if(!out.rotated.shiftedCenter||!out.rotated.center.hit||out.rotated.corners.some(p=>!p.hit)||out.rotated.outside.hit||!near(out.rotated.stand,8)||!(out.rotated.camera<1))out.failures.push('rotated explicit-volume collider');
  } finally {if(c)G.delCols([c]);}
  // Test actual closed house shells in the noble and favela sectors, one populated lot per
  // model and prefer genuinely rotated lots for coverage of the collision coordinate transform.
  out.worldZones=G.World.zones.map(z=>({id:z.id,kind:z.kind,name:z.name}));
  out.lotKinds={};for(const l of G.Obra.lots)out.lotKinds[l.kind]=(out.lotKinds[l.kind]||0)+1;
  // User clarified 'favela' referred to existing lower-income neighborhoods, not a new map zone.
  const favelaIDs=new Set(['barraco','laje2','laje3','birosca','puxada','sobradinho']);
  const favelaLots=G.Obra.lots.filter(l=>l.kind==='quebrada'||l.kind==='favela'||favelaIDs.has(l.m.id));
  out.favelaMissing=!favelaLots.length;
  if(out.favelaMissing)out.note='No named favela in this map; existing popular/residential lots are tested, without changing zones.';
  const categories=[['nobre','bairro-nobre'],[out.favelaMissing?'popular':'favela',out.favelaMissing?'bairro-popular':'bairro-favela']];
  for(const [kind,photo] of categories){
    const lots=(kind==='favela'?favelaLots:G.Obra.lots.filter(l=>l.kind===kind)).filter(l=>l.m._vols?.length).sort((a,b)=>Math.abs(Math.sin(2*b.a))-Math.abs(Math.sin(2*a.a)));
    const selected=[...new Map(lots.slice().reverse().map(l=>[l.m.id,l])).values()].sort((a,b)=>Math.abs(Math.sin(2*b.a))-Math.abs(Math.sin(2*a.a)));
    const report=out.categories[kind]={lotCount:lots.length,models:[],gateSamples:[]};
    for(const l of selected.slice(0,12)){
      const vol=l.m._vols.filter(v=>v[4]>=-.2&&v[5]>=2).sort((a,b)=>(b[1]-b[0])*(b[3]-b[2])-(a[1]-a[0])*(a[3]-a[2]))[0];
      if(!vol)continue;
      const [u0,u1,v0,v1,iy,hh]=vol,u=(u0+u1)/2*l.flip,v=(v0+v1)/2;
      const [x,z]=trans(l,u,v),y=l.y+iy,top=y+hh;
      move(x,z,y+1.1);
      const hits=[point(x,z,y+1.1),point(...trans(l,(u0+.08)*l.flip,v),y+1.1),point(...trans(l,(u1-.08)*l.flip,v),y+1.1)];
      const isLotBox=G.colsNear(x,z).some(c=>c.lote===l&&c.fino&&c.y0<=y+1.1&&c.h>=y+1.1&&G.Fis.inside(c,x,z));
      const ground=G.standY(x,z,top,.03);
      const info={model:l.m.id,angle:+l.a.toFixed(3),flip:l.flip,position:[x,z],hits:hits.map(h=>h.hit),fineLotCollider:isLotBox,topOk:ground>=top-.06&&ground<=top+.06};
      if(!hits.every(h=>h.hit)||!isLotBox||!info.topOk)out.failures.push(kind+'/'+l.m.id+' closed volume or roof support');
      report.models.push(info);
      if(l.m['vg'+l.flip]?.length){
        const gate=l.m['vg'+l.flip][0],[gx,gz]=trans(l,gate,0);
        const p=point(gx,gz,l.y+.35,.28);
        report.gateSamples.push({model:l.m.id,open:!p.hit,displacement:p.displacement});
      }
    }
    if(!report.models.length)out.failures.push('no sampled lots '+kind);
    if(window.__testGL&&selected[0]){
      const l=selected[0], [x,z]=trans(l,0,-5),[px,pz]=trans(l,0,3),[cx,cz]=trans(l,0,12.5);
      move(px,pz,Math.max(l.y,G.ground(px,pz)));G.focus.set(x,l.y+2,z);
      G.camera.position.set(cx,l.y+5.2,cz);G.camera.lookAt(x,l.y+2.2,z);G.camera.updateMatrixWorld(true);
      const m=G.mods.find(m=>m.name==='obra');m?.update(1);G.pauseDraw=1;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      out.photos[photo]=G.renderer.domElement.toDataURL('image/png');
    }
  }
  // Check structural high roof details are retained rather than discarded with all small props.
  const packed=S.pack([[0,0,.08,3,10,11,0,5]],{lote:1});
  out.highParapetRetained=packed.f.length===7;
  if(!out.highParapetRetained)out.failures.push('high-roof parapet filtering');
  // Real instanced rooftop props and roof ridges. Require actual registered collision height, rather than visual mesh presence.
  for(const d of DS.list){
    const P=d.g.position,F=(d.gf||d.g).position;
    for(const b of d.B.filter(b=>b.par)){
      const co=Math.cos(b.ry),si=Math.sin(b.ry),v=(b.d-b.d*.02)/2,x=b.x+P.x+v*si,z=b.z+P.z+v*co,y=b.y+P.y+b.h+(b.par===true?1:b.par)/2;
      move(x,z,y);out.props.push({id:d.id,type:'parapet',solid:point(x,z,y,.12).hit});
    }
    for(const t of d.roofs){const x=t.x+F.x,z=t.z+F.z,top=t.y+F.y+t.h;move(x,z,top);out.props.push({id:d.id,type:'roof',solid:near(G.standY(x,z,top,.03),top,.07)});}
  }
  // Failures are explicit in output so the harness never converts a partial pass into a full audit.
  out.pass=out.failures.length===0&&out.props.every(p=>p.solid);
  return out;
}
