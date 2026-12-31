// Run after seeding solmar_hist with m1 completed and convite.fase='pier',
// solmar_hero='moreno' and solmar_visual_moreno with the matching outfit.
async () => {
  const C=G.Convite, cp=G.Compras28, e=cp.equipadas(), m=G.Historia._.sv;
  if(C.fase!=='pier'||G.Ato.cena||C.disponivel()||!m.feito.m1||m.feito.m2)throw Error('Checkpoint incorreto');
  if(!G.GPS.route?.length||G.Nivel.fechada(G.Lojas.stores.find(s=>s.name==='FIO SOLTO')))throw Error('Rota ou loja não restaurada');
  if(e.camisa!=='camPreta'||e.calca!=='calPreta')throw Error('Roupa não restaurada');
  await G.setHero('branco');
  const outro=cp.equipadas();
  if(outro.camisa===e.camisa||outro.calca===e.calca) throw Error('Roupa do Ravi aplicada a Theo');
  await G.setHero('moreno');
  if(cp.equipadas().calca!==e.calca)throw Error('Roupa perdida ao trocar');
  return {fase:C.fase,rota:G.GPS.route.length,visual:e,theo:outro};
}
