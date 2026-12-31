async () => {
 const sleep=ms=>new Promise(r=>setTimeout(r,ms)); const wait=async(f,n=50000)=>{let t=Date.now();while(!f() && Date.now()-t<n) await sleep(100);if(!f())throw Error('timeout');};
 const H=G.Historia, S=H._; delete S.sv.feito.m1;delete S.sv.feito.m2;delete S.sv.convite;S.grava(); await G.setHero('moreno');
 const K=S.casa().K,P=G.Player, at=(u,v)=>{let a=K.P(u,v);P.x=a[0];P.z=a[1];P.y=G.standY(P.x,P.z,G.ground(P.x,P.z)+1);};
 at(-3,5.3);S.sv.feito.m1=Date.now();S.grava();await sleep(700);if(G.Ato.cena||G.Convite.fase)throw Error("Início sem retorno voluntário");
 at(-3,-35);await sleep(1200); const available=G.Convite.disponivel();at(-3,5.3);await wait(()=>G.Ato.cena || G.Convite.fase==='roupa'); if(G.Ato.cena)G.Ato.cena.pula(); await wait(()=>G.Convite.fase==='roupa');
 const shop=G.Lojas.stores.find(s=>s.name.toUpperCase()==='FIO SOLTO');const open=!!shop&&!G.Nivel.fechada(shop); const parts=Object.keys(G.Compras28.partes());
 const car=H.carro, shopMark=G.Sites.list.find(s=>s.key==='roupaC');car.x=shopMark.x;car.z=shopMark.z;car.vf=0;P.enterVehicle(car);await wait(()=>S.sv.convite.lojaCarro,5000);P.exitVehicle({x:shopMark.x,z:shopMark.z,h:0});
 S.poeP(...shop.till,0);P.y=shop.y;
 G.Lojas.cart.S=shop;G.Lojas.cart.l=['camPreta','calPreta'].map(id=>shop.items.find(i=>i.id===id));
 G.addMoney(300);const antes=G.money;await sleep(850);G.onAct();await wait(()=>!G.Lojas.cart.l.length,13000);
 if(antes-G.money!==125||G.Convite.fase!=='roupa')throw Error('Pagamento ou validação de roupa');
 G.Food.use('camPreta');await sleep(650);if(G.Convite.fase!=='roupa')throw Error('Faltou a calça');
 G.Food.use('calPreta');await wait(()=>G.Convite.fase==='pier',5000);
 const acesso=G.Sites.list.find(s=>s.key==='pier'), ruaPier=G.GPS.naRua(acesso.x,acesso.z);car.x=ruaPier.x;car.z=ruaPier.z;car.vf=0;P.enterVehicle(car);await wait(()=>S.sv.convite.pierCarro,5000);const pier=G.Sites.pier;P.exitVehicle({x:pier[0],z:pier[1],h:0});P.y=G.standY(P.x,P.z,G.ground(P.x,P.z)+1);await wait(()=>G.Ato.cena);G.Ato.cena.pula();await wait(()=>G.Convite.fase==='endereco');
 const etapaAntes=G.Convite.fase; const dest=G.Sites.list.find(p=>p.key==='cassino');S.poeP(dest.x,dest.z,0);
 await sleep(1100);G.onAct();await wait(()=>G.Convite.dentroSala,6000);await sleep(750); const room={dentro:G.Convite.dentroSala,ground:G.ground(P.x,P.z),y:P.y,done:!!S.sv.feito.m2}; G.onAct();await wait(()=>!G.Convite.dentroSala,6000);
 if(!JSON.parse(localStorage.getItem('solmar_hist')).feito.m2)throw Error('Progresso perdido'); if (!available || !open || !parts.includes('camisa') || !parts.includes('calca') || etapaAntes !== 'endereco' || !room.dentro || !room.done || G.Convite.dentroSala || G.travelling) throw Error('Falha no fluxo de O Convite'); return {pierStreetDistance:ruaPier.d,available,shop:shop?.name,open,parts,pier,etapaAntes,room,saiu:!G.Convite.dentroSala,travel:G.travelling,save:S.sv.convite,voiceCount:Object.keys(FALAS1).filter(k=>+k>100).length};
}
