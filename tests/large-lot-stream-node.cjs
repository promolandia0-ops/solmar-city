// Standalone lifecycle test: evaluates the real game streamer with a small in-memory collider index.
// Run: node tests/large-lot-stream-node.cjs
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const alive=new Set(),transitions=[];
class Dummy {}
const G={
  T:{Vector3:Dummy,Quaternion:Dummy,Euler:Dummy},
  clamp:(v,a,b)=>Math.max(a,Math.min(v,b)),
  addBox(x,z,hw,hd,a,h,cam,y0){
    const c={x,z,hw,hd,a,h,cam,y0};alive.add(c);transitions.push('add');return c;
  },
  delCols(L){
    for(const c of L){assert(alive.has(c));alive.delete(c);c.dead=1;transitions.push('remove');}
  },
  Obra:{grosso(l){
    l.bxc=l.m['bx'+l.flip].map(([x,z,w,d,h,y0,a=0])=>G.addBox(l.x+x,l.z+z,w,d,a,l.y+h,true,l.y+y0));
  }}
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/solido.js'),'utf8'),{window:{G},console,Float32Array,WeakMap,WeakSet,Set,Map,Math,Infinity});
const S=G.Sol,x=11220,z=11220,f=new Float32Array([-140,0,5,6,-1,3,0,140,0,5,6,-1,3,0]);
const l={x,z,y:7,a:0,cx:x,cz:z,R:150,flip:1,m:{id:'test',so1:{f,w:[]},bx1:[[-140,0,5,6,3,-1,0],[140,0,5,6,3,-1,0]]}};
G.Obra.grosso(l);S.lote(l);S.lote(l);
const detail=()=>[...alive].filter(c=>c.lote===l);
S.foco(x-140,z,true);
const left=detail(),a=S.lotDetail(l);
assert(a.refs>1&&a.count===2&&left.length===2&&l.bxc===null);
S.foco(x+140,z,true);
const b=S.lotDetail(l);
assert(b.refs>1&&b.count===2&&detail().every(c=>left.includes(c)));
S.foco(x+140,z+90,true);
const h=S.lotDetail(l);
assert(h.count===2&&detail().every(c=>left.includes(c)));
transitions.length=0;
S.foco(x+700,z+500,true);
const o=S.lotDetail(l);
assert(o.refs===0&&o.count===0&&detail().length===0&&l.bxc.length===2);
assert.deepEqual(transitions,['add','add','remove','remove']);
S.foco(x-140,z,true);
const n=S.lotDetail(l);
assert(n.refs>1&&n.count===2&&detail().every(c=>!left.includes(c)));
console.log(JSON.stringify({left:a,right:b,hysteresis:h,off:o,reentry:n,roughRestoredBeforeRemoval:true,pass:true}));
