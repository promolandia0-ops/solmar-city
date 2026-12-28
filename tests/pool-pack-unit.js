// Run with node from project root. Pure special-case collision geometry regression.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const G={T:{Vector3:class{},Quaternion:class{},Euler:class{}},clamp:(x,a,b)=>Math.min(Math.max(x,a),b)};
vm.runInNewContext(fs.readFileSync(require('path').join(__dirname,'../js/solido.js'),'utf8'),{window:{G}});
const S=G.Sol,L=[];
S.box(L,0,-1,0,20,2,20,0,5);S.cyl(L,0,1.04,0,5.6,5.6,.05,13);
const p=S.pack(L,{lote:1});const boxes=[];for(let i=0;i<p.f.length;i+=7)boxes.push(Array.from(p.f.slice(i,i+7)));
function solid(x,z){return boxes.some(([a,b,w,d,,,r])=>{const dx=x-a,dz=z-b,co=Math.cos(r),si=Math.sin(r);return Math.abs(dx*co-dz*si)<w&&Math.abs(dx*si+dz*co)<d;});}
assert(!solid(0,0));assert(!solid(5.2,0));assert(!solid(0,5.2));assert(solid(4.8,4.8));assert(solid(6,0));assert(solid(-6,0));
for(let i=0;i<360;i++){const a=i*Math.PI/180;assert(!solid(5.15*Math.cos(a),5.15*Math.sin(a)));assert(solid(5.85*Math.cos(a),5.85*Math.sin(a)));}
// High rooftop railing collision should survive packing.
const H=[];S.box(H,0,15,0,3,1,.2,0,5);assert.equal(S.pack(H,{lote:1}).f.length,7);
console.log('PASS: circular pool opening, solid patio corners, rooftop railing; packed strips:',boxes.length);
