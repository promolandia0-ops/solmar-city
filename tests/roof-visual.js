async () => {
 G.paused=true; const P=G.Player,x=-29.756,z=-74.558,y=121.432;
 G.Sol.foco(x,z,true);
 Object.assign(P,{x,z,y,vx:0,vz:0,vy:0,ground:true,fall:null,swim:false,vehicle:null,sentado:null});
 Object.assign(G.player,{x,y,z});P.c.root.position.set(x,y,z);P.c.root.visible=true;P.c.root.rotation.set(0,0,0);G.focus.set(x,y+1,z);
 G.camera.position.set(x+8,y+4,z+6);G.camera.lookAt(x,y+1,z);G.camera.updateMatrixWorld(true);const out={photos:{},stand:G.standY(x,z,y+.1),height:y};
 G.mods.find(m=>m.name==='obra')?.update(.3);G.mods.find(m=>m.name==='districts')?.update(.3);
 if(window.__testGL){G.pauseDraw=1;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));out.photos['terraço-torre']=G.renderer.domElement.toDataURL('image/png');}
 return out;
}
