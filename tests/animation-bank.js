async () => {
 G.paused=true;
 const P=G.Player,B=G.People,dt=1/30,out={photos:{},sets:{}};
 const man=B.makeChar('man',1),woman=B.makeChar('woman',2),hero=P.c;
 const chars=[hero,man,woman],keys=chars.map(c=>Object.keys(c.A).sort());
 out.sets={hero:keys[0],man:keys[1],woman:keys[2],equal:keys[0].join('|')===keys[1].join('|')&&keys[0].join('|')===keys[2].join('|')};
 out.invalid=[];
 const x=P.x,z=P.z,h=P.y;
 chars.forEach((c,i)=>{c.root.position.set(x+(i-1)*1.6,h,z);c.root.rotation.y=0;c.root.visible=true;});
 for(const n of keys[0])for(let i=0;i<chars.length;i++){const c=chars[i],a=c.A[n];if(!a){out.invalid.push({n,i,error:'missing'});continue;}for(const q of Object.values(c.A))q.setEffectiveWeight(q===a?1:0);a.reset().play();a.setEffectiveWeight(1);a.timeScale=1;c.mix.update(Math.max(.01,a.getClip().duration*.42));c.root.updateMatrixWorld(true);c.model.traverse(b=>{if(b.isBone&&(!Number.isFinite(b.quaternion.length())||Math.abs(b.quaternion.length()-1)>.02))out.invalid.push({n,i,b:b.name});});}
 out.npcSprintWeights=[]; for(const c of [man,woman]){for(let i=0;i<60;i++){B.locomote(c,8.2,1/60,false);c.mix.update(1/60);}out.npcSprintWeights.push(c.A.sprint.getEffectiveWeight());}
 if(window.__testGL){for(const [n,file] of [['sprint','humanoides-sprint'],['agacha','humanoides-agachados'],['punchJab','humanoides-soco'],['carry','humanoides-carregar'],['pistolReload','humanoides-recarregar']]){for(const c of chars){const a=c.A[n];for(const q of Object.values(c.A))q.setEffectiveWeight(q===a?1:0);a.reset().play();a.timeScale=1;c.mix.update(a.getClip().duration*.4);c.root.updateMatrixWorld(true);}G.camera.position.set(x,h+1.5,z+6);G.camera.lookAt(x,h+1,z);G.camera.updateMatrixWorld(true);G.focus.set(x,h+1,z);G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos[file]=G.renderer.domElement.toDataURL("image/png");}}
 return out;
}
