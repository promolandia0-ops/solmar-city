async () => {
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));const H=G.Historia,S=H._;S.sv.feito.m1=Date.now();S.sv.convite={fase:'roupa'};G.Convite.fase='roupa';S.grava();await G.setHero('moreno');
 const shop=G.Lojas.stores.find(s=>s.name==='FIO SOLTO'),a=shop.items.find(i=>i.id==='camPreta'),b=shop.items.find(i=>i.id==='calPreta'); if(!a||!b)throw Error('Itens não encontrados na loja');G.Nivel.liberaLoja('FIO SOLTO');const P=G.Player; P.x=shop.till[0];P.z=shop.till[1];P.y=shop.y;P.vx=P.vz=0;G.focus.set(P.x,P.y,P.z);G.cam.init=0;G.Lojas.cart.S=shop;G.Lojas.cart.l=[a,b];G.addMoney(300);const before=G.money;await sleep(500);const label=G.actLabel;G.onAct();await sleep(4000);
 if (before-G.money !== 125 || G.Lojas.cart.l.length || !['camPreta','calPreta'].every(id=>(S.sv.convite.compras||[]).includes(id))) throw Error('Pagamento da Fio Solto não foi registrado');
 return {label,before,after:G.money,cart:G.Lojas.cart.l.length,compras:S.sv.convite.compras||[],phase:G.Convite.fase};
}
