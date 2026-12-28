// Uses the real packed-shape builder and real standY function, with the actual
// torreAzul main tower footprint/height from obra.js. Browser audit separately
// verifies a visible exposed rooftop face from the instantiated game's vertices.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
class Dummy {}
const solids=[];
const G={
 T:{Vector3:Dummy,Quaternion:Dummy,Euler:Dummy,Matrix4:Dummy},
 clamp:(v,a,b)=>Math.max(a,Math.min(v,b)),
 register(){}, ground:()=>0, colsNear:()=>solids,
 addBox(x,z,hw,hd,a,h,cam,y0){
   const c={x0:x-hw,x1:x+hw,z0:z-hd,z1:z+hd,h,y0,cam,rot:{cx:x,cz:z,c:Math.cos(a),s:Math.sin(a),hw,hd}};
   solids.push(c);return c;
 },
 delCols(L){for(const c of L){const i=solids.indexOf(c);if(i>=0)solids.splice(i,1);}},
 Obra:{grosso(l){l.bxc=[G.addBox(l.x,l.z-17,15,14,0,l.y+106,true,l.y-3)];}}
};
const ctx=vm.createContext({window:{G},console,Float32Array,WeakMap,WeakSet,Set,Map,Math,Infinity});
const root=path.join(__dirname,'../js');
vm.runInContext(fs.readFileSync(root+'/solido.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(root+'/fisica.js','utf8'),ctx);
const S=G.Sol,obra=fs.readFileSync(root+'/obra.js','utf8');
// Assert the fixture matches the source template, not a guessed tall building.
assert(obra.includes("T2(k, sq(26, 24, -5), 7, 98, '#ffffff'"));
const parts=[];S.prism(parts,[[-13,-5],[13,-5],[13,-29],[-13,-29]],7,98,5);
const pack=S.pack(parts,{lote:1}),l={x:0,z:0,y:0,a:0,cx:0,cz:-17,R:25,flip:1,m:{id:'torreAzul',so1:pack},bxc:null};
G.Obra.grosso(l);
// Coarse sentinel is not allowed to become a walkable roof.
assert.equal(G.standY(-9,-16,106,.02),0);
S.lote(l);S.foco(-9,-16,true);
const roof=G.standY(-9,-16,105,.02);
assert.equal(roof,105);
assert.equal(G.standY(-9,-16,20,.38),0); // won't teleport upward from street/inside
assert.equal(G.standY(-20,-16,105,.02),0); // outside the roof footprint
assert.equal(G.standY(-9,-16,104,.38),0); // cannot step up a full metre by magic
S.foco(500,500,true);
assert.equal(G.standY(-9,-16,106,.02),0); // coarse guard stays intact when streamed out
console.log(JSON.stringify({template:'torreAzul',sourceHeight:98,exposedRoofHeight:roof,coarseRoofExcluded:true,noSnapFromBelow:true,outsideExcluded:true,pass:true}));
