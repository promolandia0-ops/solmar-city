async () => {
 const errors=[]; document.querySelector('#mini').click();
 const list=G.MapaLugares.lista();
 const cats=[...document.querySelectorAll('.bmCat')];
 for (let i=0;i<cats.length;i++) { const b=document.querySelectorAll('.bmCat')[i]; b.click(); if (document.querySelectorAll('.bmCat')[i] !== document.querySelector('.bmCat.active')) errors.push('filter '+i); }
 const closed=G.Lojas.stores.filter(s=>G.Nivel.fechada(s));
 if(list.some(p=>closed.some(s=>s.name===p.name))) errors.push('closed store shown');
 const target=list.find(p=>p.cat==='posto'); G.GPS.set(target.x,target.z,true);
 const route=G.GPS.route; if(!route || route.length<2) errors.push('no route');
 const lines=(route||[]).slice(1).map((p,i)=>Math.hypot(p[0]-route[i][0],p[1]-route[i][1]));
 if (errors.length) throw new Error(errors.join('; '));
 return {errors,categoryCount:cats.length,categoryCounts:list.reduce((a,p)=>(a[p.cat]=(a[p.cat]||0)+1,a),{}),routePoints:route&&route.length,largestLeg:Math.max(0,...lines),mapOpen:document.querySelector('#bigmap').classList.contains('on')};
}
