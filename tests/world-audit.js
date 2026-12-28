async () => {
  G.paused=true;
  const t0=performance.now(), deadline=t0+52000,W=G.World,S=G.Sol,P=G.Player,T=G.T;
  const out={photos:{},coverage:{},issues:{},exceptions:{},zones:{},modelSamples:[],maxErrors:{terrainTriangle:0,openGround:0,roadTriangle:0},notes:[
    'Every active lot placement and every used model/flip compact array inspected; physical collision probes sample one representative per active template.',
    'Terrain comparison independently evaluates the current rendered indexed triangle, including current LOD.',
    'Road comparison uses actual road/sidewalk mesh triangles and a sample from every traced road; pools, openings, bridges and overlapping decks are separately counted.',
    'This is a bounded audit, not exhaustive contact testing of all polygons, props, doors, vehicles, and arbitrary player trajectories.'
  ]};
  const issue=(k,v)=>{const q=out.issues[k]||(out.issues[k]={count:0,examples:[]});q.count++;if(q.examples.length<10)q.examples.push(v);};
  const except=(k)=>out.exceptions[k]=(out.exceptions[k]||0)+1;
  const finite=(...a)=>a.every(Number.isFinite), near=(a,b,e=.05)=>Math.abs(a-b)<=e, round=v=>Number.isFinite(v)?+v.toFixed(3):String(v);
  const Z=W.zones;for(const z of Z)out.zones[z.id]={name:z.name,kind:z.kind,lots:0,roadPoints:0,roadTriangles:0,openGround:0,raisedGround:0,exceptions:0};
  const zi=(x,z)=>W.zoneAt(x,z)?.id||'_outside';
  const zoneStats=id=>out.zones[id]||(out.zones[id]={name:'Outside named zone',kind:'outside',lots:0,roadPoints:0,roadTriangles:0,openGround:0,raisedGround:0,exceptions:0});
  const lotByModel=new Map(),packSeen=new Map(),activeKinds={};
  const local=(l,x,z)=>[(x-l.x)*Math.cos(l.a)-(z-l.z)*Math.sin(l.a),(x-l.x)*Math.sin(l.a)+(z-l.z)*Math.cos(l.a)];
  const at=(l,u,v)=>[l.x+u*Math.cos(l.a)+v*Math.sin(l.a),l.z-u*Math.sin(l.a)+v*Math.cos(l.a)];
  const lotCell=(x,z)=>S.tiles.get(Math.floor(x/40)*4096+Math.floor(z/40));
  let testedPlacement=0,roughMissing=0,activeFine=0,zeroPack=0,worldPackCount=0;
  // Linear inventory of the generated map, no O(n^2) searches. Track all deployed templates/variants.
  for(const l of G.Obra.lots){
    testedPlacement++;const id=zi(l.x,l.z);zoneStats(id).lots++;activeKinds[l.kind]=(activeKinds[l.kind]||0)+1;
    if(!finite(l.x,l.y,l.z,l.a,l.cx,l.cz,l.w,l.d,l.R)||l.w<=0||l.d<=0||![1,-1].includes(l.flip))issue('lotPlacementInvalid',{model:l.m?.id,x:l.x,z:l.z,flip:l.flip});
    const model=l.m?.id||'?',p=l.m?.['so'+l.flip],g=l.m?.['g'+l.flip];
    if(!p||!p.f||!p.w){issue('lotPackedMissing',{model,flip:l.flip});continue;}
    const variant=model+'/'+l.flip, rec=packSeen.get(variant);
    if(!rec)packSeen.set(variant,{model:l.m,flip:l.flip,p,g,n:1});else rec.n++;
    worldPackCount+=p.f.length/7;
    if(!p.f.length)zeroPack++;
    const ds=S.lotDetail(l);if(ds.refs>0){activeFine++;if(ds.count!==p.f.length/7)issue('streamedCountMismatch',{model,expected:p.f.length/7,actual:ds});}
    else if(!l.bxc?.length&&p.f.length)roughMissing++;
    let a=lotByModel.get(model);
    if(!a)lotByModel.set(model,a=[]);
    a.push(l);
  }
  out.coverage.lotPlacements=testedPlacement;out.coverage.lotsByKind=activeKinds;out.coverage.activeModelTemplates=lotByModel.size;
  out.coverage.activeModelVariants=packSeen.size;out.coverage.availableModelTemplates=Object.keys(G.Obra.models).length;
  out.coverage.worldPackedShapeInstances=worldPackCount;out.coverage.lotsWithFineActiveAtStart=activeFine;
  out.coverage.streamOnlyLotsWithoutRoughAtStart=roughMissing;out.coverage.emptyPackedLots=zeroPack;
  let packed=0,drawVerts=0,drawIndices=0,packedPools=0,exactThin=0;
  for(const [variant,v]of packSeen){
    const f=v.p.f,ws=v.p.w,g=v.g;
    if(f.length%7)issue('packedStride',{variant,length:f.length});
    for(let i=0;i+6<f.length;i+=7){
      packed++;
      const [x,z,hw,hd,y0,y1,a]=f.subarray(i,i+7);
      if(!finite(x,z,hw,hd,y0,y1,a)||hw<0||hd<0||y1<y0)issue('packedInvalid',{variant,i:i/7,data:Array.from(f.subarray(i,i+7))});
      else if(Math.min(hw,hd)<.004||y1-y0<.004)exactThin++;
    }
    for(const p of ws){packedPools++;if(!finite(p.x,p.z,p.hw,p.hd,p.top,p.ry,p.r||0)||p.hw<=0||p.hd<=0)issue('poolPackInvalid',{variant,p});}
    const pos=g?.attributes?.position;
    if(!pos){issue('modelGeometryMissing',{variant});continue;}
    drawVerts+=pos.count;
    const a=pos.array;
    for(let i=0;i<a.length;i++)if(!Number.isFinite(a[i])){issue('modelVertexNonFinite',{variant,i,value:String(a[i])});break;}
    const ix=g.index?.array;
    if(ix){drawIndices+=ix.length;for(let i=0;i<ix.length;i++)if(ix[i]>=pos.count||ix[i]<0){issue('modelIndexOutOfRange',{variant,i,index:ix[i],vertices:pos.count});break;}}
  }
  out.coverage.uniquePackedShapes=packed;out.coverage.uniquePackedPools=packedPools;out.coverage.thinCompactShapes=exactThin;
  out.coverage.inspectedModelVertices=drawVerts;out.coverage.inspectedModelIndices=drawIndices;
  // Independent terrain sampler: use the actual triangle's GPU index and world-space vertices, not S.malha.
  const tileMap=new Map(W.tiles.map(t=>[t.tx+','+t.tz,t])),B=W.bounds;
  const tri3=(a,b,c,x,z)=>{
    const D=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);if(Math.abs(D)<1e-8)return null;
    const u=((x-a.x)*(c.z-a.z)-(z-a.z)*(c.x-a.x))/D,v=((b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x))/D;
    return u<-.0001||v<-.0001||u+v>1.0001?null:a.y+u*(b.y-a.y)+v*(c.y-a.y);
  };
  const A=new T.Vector3(),C=new T.Vector3(),D=new T.Vector3();
  const vert=(o,attr,i,m)=>o.fromBufferAttribute(attr,i).applyMatrix4(m);
  function visibleGround(x,z){
    const tx=Math.floor((x-B.x0)/500),tz=Math.floor((z-B.z0)/500),tile=tileMap.get(tx+','+tz);
    const m=tile?.mesh,g=m?.geometry,pos=g?.attributes?.position,ix=g?.index?.array;if(!pos||!ix)return null;
    const N=Math.round(Math.sqrt(pos.count)),n=N-3;if(N*N!==pos.count||n<1)return null;
    const u=(x-B.x0-tx*500)*n/500,v=(z-B.z0-tz*500)*n/500;
    const i=Math.max(0,Math.min(n-1,Math.floor(u))),j=Math.max(0,Math.min(n-1,Math.floor(v))),off=((j+1)*(N-1)+i+1)*6;
    for(let k=off;k<=off+3;k+=3){
      if(k+2>=ix.length)continue;
      const a=vert(A,pos,ix[k],m.matrixWorld),b=vert(C,pos,ix[k+1],m.matrixWorld),c=vert(D,pos,ix[k+2],m.matrixWorld);
      const q=tri3(a,b,c,x,z);if(q!==null)return q;
    }
    return null;
  }
  const insideRect=(r,x,z,pad=0)=>x>r[0]-pad&&x<r[1]+pad&&z>r[2]-pad&&z<r[3]+pad;
  const exceptionAt=(x,z,y,road)=>{P.y=y;
    if((W.buracos||[]).some(r=>insideRect(r,x,z,5)))return 'intentionalOpening';
    if(S.pool(x,z))return 'pool';
    if(road?.wet)return 'bridgeOrWetRoad';
    if(G.waterY(x,z)>y+.05)return 'water';
    return null;
  };
  function inLot(x,z){const tt=lotCell(x,z);return !!tt?.lots?.some(l=>{const [u,v]=local(l,x,z);return Math.abs(u)<l.w/2+.5&&v>.0-l.d-.5&&v<.5;});}
  function checkStand(x,z,y,zid,tag){
    const s=G.standY(x,z,y,.38);
    if(!finite(y,s)||s<y-.03||s>y+.42){issue('standHeight',{zone:zid,tag,x:round(x),z:round(z),ground:round(y),stand:round(s)});return false;}return true;
  }
  // Distributed open terrain samples in every mapped polygon. Dry, off-road, outside lots;
  // raised pads are reported separately, not mistaken for floating terrain.
  let openChecks=0,terrainChecks=0;
  for(const z of Z){
    const st=zoneStats(z.id);
    for(let row=0;row<18&&st.openGround+st.raisedGround<16;row++)for(let col=0;col<18&&st.openGround+st.raisedGround<16;col++){
      const x=z.x0+(col+.5+((row*5+col*3)%5-2)*.07)*(z.x1-z.x0)/18,zz=z.z0+(row+.5+((row*3+col)%5-2)*.07)*(z.z1-z.z0)/18;
      if(zi(x,zz)!==z.id||W.landSD(x,zz)<6||inLot(x,zz))continue;
      const road=W.roadAt(x,zz);if(road&&road.d<road.o.w/2+(road.o.sw||0)+3)continue;
      if((W.semGrama||[]).some(r=>insideRect(r,x,zz,1)))continue;
      const mesh=visibleGround(x,zz);if(mesh===null){except('terrainTriangleUnavailable');continue;}
      const ex=exceptionAt(x,zz,mesh,road);if(ex){except(ex);st.exceptions++;continue;}
      const calc=S.malha(x,zz);terrainChecks++;
      const terrErr=calc===null?Infinity:Math.abs(calc-mesh);out.maxErrors.terrainTriangle=Math.max(out.maxErrors.terrainTriangle,terrErr);
      if(terrErr>.015)issue('terrainMeshMismatch',{zone:z.id,x:round(x),z:round(zz),mesh:round(mesh),sampler:round(calc)});
      const y=G.ground(x,zz),err=Math.abs(y-mesh);
      if(!Number.isFinite(y)){issue('groundNonFinite',{zone:z.id,x,z:zz});continue;}
      if(err>.08){
        // Existing height function (park deck, building pad, plaza) may be intentionally above ground.
        const heights=G.heightFns.map(f=>f(x,zz)).filter(Number.isFinite),pad=heights.some(v=>near(v,y,.08)&&v>mesh+.08);
        const paving=S.piso(x,zz,y,1),surface=paving!==null&&near(paving,y,.08);
        if(y>mesh&& (pad||surface)){st.raisedGround++;except('raisedPadOrPaving');checkStand(x,zz,y,z.id,'raised');continue;}
        issue('openGroundMismatch',{zone:z.id,x:round(x),z:round(zz),mesh:round(mesh),ground:round(y),err:round(err)});
      }
      st.openGround++;openChecks++;out.maxErrors.openGround=Math.max(out.maxErrors.openGround,err);checkStand(x,zz,y,z.id,'open-ground');
    }
    if(!st.openGround&&!st.raisedGround)except('zoneWithoutEligibleOpenGround');
  }
  out.coverage.openGroundPoints=openChecks;out.coverage.terrainMeshComparisons=terrainChecks;out.coverage.terrainTiles=W.tiles.length;
  // Every trace receives one deterministic centre-line probe. Metadata of every segment inspected.
  let segments=0,roadSamples=0;
  for(const r of W.roads){
    const p=r.P||[],g=r.g||[];segments+=Math.max(0,p.length-1);
    if(p.length<2||!Number.isFinite(r.w)||r.w<=0||p.some((a,i)=>!finite(a[0],a[1],g[i])))issue('roadTraceInvalid',{name:r.name,length:p.length,grade:g.length});
    if(p.length<2)continue;
    const i=Math.min(p.length-2,Math.floor((p.length-1)/2)),x=(p[i][0]+p[i+1][0])/2,z=(p[i][1]+p[i+1][1])/2,ref=(g[i]+g[i+1])/2+.125;
    if(!finite(x,z,ref))continue;
    const id=zi(x,z),st=zoneStats(id);st.roadPoints++;roadSamples++;
    const road=W.roadAt(x,z),ex=exceptionAt(x,z,ref,road);
    if(ex){except(ex);st.exceptions++;continue;}
    const actual=S.piso(x,z,ref,0),y=G.ground(x,z);
    if(!Number.isFinite(y)){issue('roadGroundNonFinite',{road:r.name,x,z});continue;}
    if(actual===null){except('roadTriangleNotIndexedAtTrace');continue;}
    const other=S.piso(x,z,y,1);
    if(Math.abs(y-actual)>.25&&!(other!==null&&near(other,y,.1)&&other>actual)){issue('roadTraceMismatch',{road:r.name,zone:id,x:round(x),z:round(z),ground:round(y),triangle:round(actual)});}
    checkStand(x,z,y,id,'road');
  }
  out.coverage.roadTraces=W.roads.length;out.coverage.roadSegments=segments;out.coverage.roadTracePoints=roadSamples;
  // Direct visual road triangle samples. Inspect a bounded sample of each merged mesh,
  // capped per zone, but verify its actual world-space triangle against ground physics.
  let roadMeshes=0,roadTris=0,visibleRoadChecks=0,visibleRoadCandidates=0,roadList=[];
  G.scene.traverse(m=>{if(m.isMesh&&!m.isInstancedMesh&&/^(rua_(rod|walk|hwy|local|road|beco)|calcadao|viela)/.test(m.name)){const n=(m.geometry.index?.count||m.geometry.attributes.position?.count||0)/3;roadTris+=n;roadList.push([m,n]);roadMeshes++;}});
  const stride=Math.max(1,Math.ceil(roadTris/24000));
  for(const [m,n]of roadList){
    const pos=m.geometry.attributes.position,ix=m.geometry.index?.array;if(!pos)continue;
    const step=Math.min(Math.max(1,Math.floor(n/12)),stride),walk=/walk|calcadao|viela/.test(m.name)?1:0;
    for(let i=Math.floor(step/2);i<n;i+=step){
      if(performance.now()>deadline){except('roadTriangleBudgetExceeded');break;}
      const j=i*3,a=vert(A,pos,ix?ix[j]:j,m.matrixWorld),b=vert(C,pos,ix?ix[j+1]:j+1,m.matrixWorld),c=vert(D,pos,ix?ix[j+2]:j+2,m.matrixWorld);
      const ar=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
      if(Math.abs(ar)<.05||Math.max(a.y,b.y,c.y)-Math.min(a.y,b.y,c.y)>.8&&Math.abs(ar)<.6)continue;
      const x=(a.x+b.x+c.x)/3,z=(a.z+b.z+c.z)/3,ref=(a.y+b.y+c.y)/3,id=zi(x,z),st=zoneStats(id);
      if(st.roadTriangles>=22)continue;
      visibleRoadCandidates++;
      const road=W.roadAt(x,z),ex=exceptionAt(x,z,ref,road);
      if(ex){except(ex);st.exceptions++;continue;}
      // Exclude faces physically buried under a crossing road or other surface at this point.
      const y=G.ground(x,z),actual=S.piso(x,z,ref,walk),over=S.piso(x,z,y,1);
      if(actual===null){except('roadVisualNotIndexed');continue;}
      if(actual>ref+.2||over!==null&&over>ref+.2&&near(y,over,.1)){except('overlappingRoadSurface');continue;}
      if(!finite(y)){issue('roadGroundNonFinite',{mesh:m.name,id,x,z});continue;}
      const err=Math.abs(y-ref);st.roadTriangles++;visibleRoadChecks++;
      out.maxErrors.roadTriangle=Math.max(out.maxErrors.roadTriangle,err);
      if(err>.25)issue('visibleRoadTriangleMismatch',{mesh:m.name,zone:id,x:round(x),z:round(z),surface:round(ref),ground:round(y)});
      checkStand(x,z,y,id,'visible-road');
    }
  }
  out.coverage.roadMeshes=roadMeshes;out.coverage.visibleRoadTriangleInventory=roadTris;
  out.coverage.visibleRoadCandidates=visibleRoadCandidates;out.coverage.visibleRoadTriangleChecks=visibleRoadChecks;
  // Select actual lots by model and reuse nearby focus cells to reduce collider streaming work.
  // A representative solid is chosen by largest structural footprint; check exact streamed identity
  // and pushOut at its centre, plus standY at its top when not a pool.
  function selectSolid(l){
    const f=l.m['so'+l.flip].f;let best=-1,score=-Infinity;
    for(let i=0;i+6<f.length;i+=7){const h=f[i+5]-f[i+4],area=f[i+2]*f[i+3];
      if(h<.75||Math.min(f[i+2],f[i+3])<.05)continue;
      const val=area*Math.min(10,h);if(val>score){score=val;best=i;}}
    if(best<0&&f.length>=7){for(let i=0;i+6<f.length;i+=7)if(f[i+5]>f[i+4]&&f[i+2]>0&&f[i+3]>0){best=i;break;}}
    if(best<0)return null;
    const [x,z]=at(l,f[best],f[best+1]);return{l,f,i:best,x,z,y0:l.y+f[best+4],top:l.y+f[best+5]};
  }
  // Read the actual model triangles at a world point. Lot's baked mirror variant
  // already has its mirror transform in the positions; only undo the placement yaw.
  // Up-facing nonvertical faces only (not an invented roof from collision bounds).
  function visibleModelTop(l,x,z){
    const [u,v]=local(l,x,z),geo=l.m['g'+l.flip],a=geo?.attributes.position?.array,ix=geo?.index?.array;
    if(!a)return null;let best=-Infinity,n=ix?ix.length:a.length/3;
    for(let k=0;k+2<n;k+=3){
      const i=(ix?ix[k]:k)*3,j=(ix?ix[k+1]:k+1)*3,h=(ix?ix[k+2]:k+2)*3;
      const x0=a[i],x1=a[j],x2=a[h],z0=a[i+2],z1=a[j+2],z2=a[h+2];
      if(u<Math.min(x0,x1,x2)-.002||u>Math.max(x0,x1,x2)+.002||v<Math.min(z0,z1,z2)-.002||v>Math.max(z0,z1,z2)+.002)continue;
      const D=(x1-x0)*(z2-z0)-(z1-z0)*(x2-x0);if(D>=-1e-8)continue;
      const U=((u-x0)*(z2-z0)-(v-z0)*(x2-x0))/D,V=((x1-x0)*(v-z0)-(z1-z0)*(u-x0))/D;
      if(U<-.0001||V<-.0001||U+V>1.0001)continue;
      best=Math.max(best,l.y+a[i+1]+U*(a[j+1]-a[i+1])+V*(a[h+1]-a[i+1]));
    }
    return Number.isFinite(best)?best:null;
  }
  function coveredTop(q,sh){
    const {l,x,z,top}=q,ground=G.ground(x,z);
    if(!(ground>top+.05&&near(sh,ground,.055)))return null;
    const mt=visibleGround(x,z);
    if(mt!==null&&mt>top+.05&&near(mt,ground,.08))return{kind:'buriedBelowRenderedTerrain',mesh:round(mt),ground:round(ground)};
    const visual=visibleModelTop(l,x,z);
    const cover=G.colsNear(x,z).find(c=>c.lote===l&&c.fino&&G.Fis.inside(c,x,z)&&c.y0<=top+.08&&c.h>top+.05&&c.h>=ground-.055);
    // E.g. dock pile reaching inside the deck. Claim coverage only when *both*
    // actual visual triangles and a matching physical volume cover the sampled top.
    if(visual!==null&&visual>top+.05&&cover)return{kind:'coveredBySolidModelSurface',mesh:round(visual),ground:round(ground),coverBottom:round(cover.y0),coverTop:round(cover.h)};
    return null;
  }
  function roofCandidate(l,tallOnly,byHeight){
    const f=l.m['so'+l.flip].f,indices=[];
    for(let i=0;i+6<f.length;i+=7){
      const hw=f[i+2],hd=f[i+3],high=f[i+5]-f[i+4];
      if(hw<.36||hd<.36||high<.03||tallOnly&&high<60)continue;
      // Broad faces only: don't pretend an antenna or roof rail is a walkable terrace.
      indices.push(i);
    }
    indices.sort((i,j)=>byHeight?f[j+5]-f[i+5]||f[j+2]*f[j+3]-f[i+2]*f[i+3]:f[j+2]*f[j+3]-f[i+2]*f[i+3]||f[j+5]-f[i+5]);
    for(const i of indices.slice(0,18)){
      const hw=f[i+2],hd=f[i+3],a=f[i+6],top=l.y+f[i+5],y0=l.y+f[i+4];
      const U=Math.max(0,Math.min(hw*.66,hw-.32)),V=Math.max(0,Math.min(hd*.66,hd-.32));
      for(const [u,v] of [[0,0],[-U,0],[U,0],[0,-V],[0,V],[-U,-V],[U,-V],[-U,V],[U,V]]){
        const lx=f[i]+u*Math.cos(a)+v*Math.sin(a),lz=f[i+1]-u*Math.sin(a)+v*Math.cos(a),[x,z]=at(l,lx,lz);
        const visual=visibleModelTop(l,x,z);
        if(visual===null||!near(visual,top,.075))continue;
        // Require a little flat exposed space around the test point, not a tiny feature.
        const tests=[visibleModelTop(l,x+.19,z),visibleModelTop(l,x-.19,z),visibleModelTop(l,x,z+.19),visibleModelTop(l,x,z-.19)];
        if(tests.some(y=>y===null||!near(y,visual,.1)))continue;
        P.y=top;
        if(S.pool(x,z)||G.ground(x,z)>top+.08)continue;
        return {l,f,i,x,z,y0,top,visual};
      }
    }
    return null;
  }
  function inspectRoof(q,kind){
    const {l,x,z,y0,top,visual}=q;
    P.x=x;P.z=z;P.y=top;
    if(!S.lotDetail(l).refs)S.foco(x,z,true);
    const c=G.colsNear(x,z).find(c=>c.lote===l&&c.fino&&G.Fis.inside(c,x,z)&&near(c.y0,y0,.03)&&near(c.h,top,.03));
    const support=G.standY(x,z,top,.02),ok=!!c&&Number.isFinite(support)&&near(support,visual,.08);
    return {model:l.m.id,kind,zone:zi(x,z),x:round(x),z:round(z),visibleTop:round(visual),packedTop:round(top),sourceHeight:round(top-y0),stand:round(support),exactCollider:!!c,supported:ok};
  }
  const samples=[];
  for(const [model,ls]of lotByModel){
    // Prefer a non-water placement with representative structure nearest map centre; no full lot scan teleports.
    let best=null,bestD=Infinity;
    for(const l of ls){
      const d=Math.hypot(l.cx,l.cz)+(l.flip===-1?0:15);if(d>=bestD)continue;
      const q=selectSolid(l);if(q){best=q;bestD=d;}
    }
    if(best)samples.push(best);else{except('modelWithoutProbeableSolid');out.modelSamples.push({model,skipped:'no positive-volume packed solid'});}
  }
  samples.sort((a,b)=>Math.floor(a.x/80)-Math.floor(b.x/80)||Math.floor(a.z/80)-Math.floor(b.z/80));
  let lastFocus=null,modelProbeCount=0,modelTopCount=0,modelTopTall=0,modelTopPool=0,modelTopCovered=0,tallModels=0,tallExposed=0,tallFallback=0;
  out.roofSamples=[];
  for(const q of samples){
    if(performance.now()>deadline){except('modelProbeBudgetExceeded');break;}
    const {l,f,i,x,z,y0,top}=q,model=l.m.id,y=(y0+top)/2;
    P.x=x;P.z=z;P.y=y;
    if(!lastFocus||Math.hypot(x-lastFocus[0],z-lastFocus[1])>25||S.lotDetail(l).refs===0){
      S.foco(x,z,true);lastFocus=[x,z];
    }
    const c=G.colsNear(x,z).find(c=>c.lote===l&&c.fino&&G.Fis.inside(c,x,z)&&near(c.y0,y0,.03)&&near(c.h,top,.03));
    const o={x,z},hit=!!G.pushOut(o,.18,y),info={model,flip:l.flip,zone:zi(x,z),x:round(x),z:round(z),exactCollider:!!c,pushed:hit,streamRefs:S.lotDetail(l).refs};
    modelProbeCount++;
    if(!c||!hit)issue('representativeModelCollision',{...info,y0:round(y0),top:round(top),shape:i/7});
    P.y=top;
    const pool=S.pool(x,z),sh=G.standY(x,z,top,.02);
    if(pool){modelTopPool++;info.topSkipped='pool';}
    else{
      info.topSupported=finite(sh)&&near(sh,top,.05);info.top=round(top);info.stand=round(sh);
      const covered=info.topSupported?null:coveredTop(q,sh);
      if(covered){
        modelTopCovered++;info.coveredTop=covered;info.topSkipped=covered.kind;info.topSupported=null;
        except(covered.kind);
        // A buried/covered pile does not pass the roof check by being hidden.
        // Probe a real broad, exposed deck/terrace instead.
        const replacement=roofCandidate(l,false,false);
        if(replacement){
          modelTopCount++;
          const r=inspectRoof(replacement,'coveredSurfaceReplacement');out.roofSamples.push(r);
          info.replacementRoofSupported=r.supported;
          if(!r.supported)issue('replacementModelTop',r);
        }else issue('replacementRoofCoverageMissing',{...info});
      }else{
        modelTopCount++;
        if(!info.topSupported)issue('representativeModelTop',{...info,sourceHeight:round(top-y0),terrain:round(G.ground(x,z))});
      }
    }
    // Test tall downtown models deliberately instead of selecting only their low,
    // larger lobby footprints. A genuinely exposed tall solid tests the 60m
    // support filter; if a real roof slab covers it, test that exposed slab.
    let hasTall=false;
    for(let j=0;j+6<f.length;j+=7)if(f[j+5]-f[j+4]>=60){hasTall=true;break;}
    if(hasTall){
      tallModels++;
      let rq=roofCandidate(l,true,true),kind='exposedTallSolid';
      if(rq)tallExposed++;else{rq=roofCandidate(l,false,true);kind='tallBuildingRoofSlab';if(rq)tallFallback++;}
      if(rq){
        modelTopTall++;modelTopCount++;
        const r=inspectRoof(rq,kind);out.roofSamples.push(r);
        info.tallRoofSupported=r.supported;
        if(!r.supported)issue('tallModelRoofSupport',r);
      }else issue('tallModelRoofCoverageMissing',{model,zone:info.zone});
    }
    out.modelSamples.push(info);
  }
  out.coverage.modelSolidProbes=modelProbeCount;out.coverage.modelProbeCandidates=samples.length;
  out.coverage.modelTopProbes=modelTopCount;out.coverage.modelTallTopProbes=modelTopTall;out.coverage.modelPoolTopExceptions=modelTopPool;out.coverage.modelCoveredTopExceptions=modelTopCovered;out.coverage.tallModelCandidates=tallModels;out.coverage.exposedTallSolidProbes=tallExposed;out.coverage.tallRoofSlabProbes=tallFallback;
  out.coverage.modelsWithoutSolidProbe=lotByModel.size-modelProbeCount;
  if(modelProbeCount<samples.length)issue('coverageBudget',{planned:samples.length,actual:modelProbeCount});
  out.coverage.namedZones=Z.length;out.coverage.zonesWithSamples=Z.filter(z=>{const q=out.zones[z.id];return q.openGround+q.raisedGround+q.roadPoints+q.roadTriangles>0;}).length;
  out.coverage.elapsedMs=Math.round(performance.now()-t0);
  for(const z of Z){const q=out.zones[z.id];if(!(q.openGround+q.raisedGround+q.roadPoints+q.roadTriangles))issue('zoneWithoutPhysicalProbe',{zone:z.id});}
  for(const k in out.maxErrors)out.maxErrors[k]=round(out.maxErrors[k]);
  out.pass=Object.keys(out.issues).length===0;
  return out;
}
