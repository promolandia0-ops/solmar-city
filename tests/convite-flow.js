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
 G.addMoney(300);const antes=G.money;await wait(()=>document.getElementById('bAct').textContent.includes('PAGAR $125'));G.onAct();await wait(()=>!G.Lojas.cart.l.length,20000);
 if(antes-G.money!==125||G.Convite.fase!=='roupa')throw Error('Pagamento ou validação de roupa');
 G.Food.use('camPreta');await sleep(650);if(G.Convite.fase!=='roupa')throw Error('Faltou a calça');
 G.Food.use('calPreta');await wait(()=>G.Convite.fase==='pier',5000);
 const acesso=G.Sites.list.find(s=>s.key==='pier'), ruaPier=G.GPS.naRua(acesso.x,acesso.z);car.x=ruaPier.x;car.z=ruaPier.z;car.vf=0;P.enterVehicle(car);await wait(()=>S.sv.convite.pierCarro,5000);const pier=G.Sites.pier;P.exitVehicle({x:pier[0],z:pier[1],h:0});P.y=G.standY(P.x,P.z,G.ground(P.x,P.z)+1);await wait(()=>G.Ato.cena);G.Ato.cena.pula();await wait(()=>G.Convite.fase==='endereco');
 const etapaAntes=G.Convite.fase, casino=G.Cassino;
 const piso=(x,z,h)=>{const pt=casino.mundo(x,z);S.poeP(pt.x,pt.z,h);P.y=casino.y;};
 piso(0,-41.9,0); await sleep(650);
 if(S.sv.feito.m2||casino.porta.k!==0)throw Error('A sala deve começar fechada');
 G.onAct();await wait(()=>casino.porta.k>.8,6500);
 piso(0,-45,0);await wait(()=>G.Ato.cena,13000);
 if(S.sv.feito.m2)throw Error('Conclusão antes do briefing');
 G.Ato.cena.pula();await wait(()=>!!S.sv.feito.m2&&!G.Ato.cena,6500);
 if(!JSON.parse(localStorage.getItem('solmar_hist')).feito.m2||!available||!open||etapaAntes!=='endereco')throw Error('Falha no fluxo de O Convite');
 for(const [x,nome] of [[-12,'Texas Hold’em'],[12,'Blackjack']]){
   piso(x,-16.7,0);
   await wait(()=>document.getElementById('bAct').textContent.includes(nome.toUpperCase()),10000);
   G.onAct();
   await wait(()=>document.querySelector('#mesaDourado[open]'),3500);
   const mesa=document.querySelector('#mesaDourado[open]');
   if(!mesa?.textContent.includes(nome))throw Error('Mesa indisponível: '+nome);
   const click=text=>[...mesa.querySelectorAll('button')].find(b=>b.textContent===text)?.click();
   if(x<0){click('Pagar 1');click('Mesa');click('Mesa');click('Mesa e revelar');if(!mesa.textContent.includes('Nova mão'))throw Error('Showdown ausente');}
   else{click('Parar');if(!mesa.textContent.includes('Nova mão'))throw Error('Rodada de blackjack incompleta');}
   click('Sair da mesa');await sleep(150);
 }
 return {available,shop:shop.name,parts,pier,etapaAntes,salaAberta:casino.porta.k>.8,briefingConcluido:true,mesas:2};
}
