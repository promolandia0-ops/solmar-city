// Chapter 1, mission 2: O Convite. Progress is kept in the story save.
(function () {
  'use strict';
  const G = window.G, T = G.T, H = G.Historia, A = G.Ato, S = H._;
  const C = G.Convite = { fase: null }, V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
  const dados = () => S.sv.convite || (S.sv.convite = {});
  C.aoPagar = (loja, ids) => { if (C.fase !== 'roupa' || loja.name.toUpperCase() !== 'FIO SOLTO') return; const d=dados(); d.compras=Array.from(new Set([...(d.compras||[]),...ids])); S.grava(); };
  const casa = () => S.casa(), jogador = () => G.Player;
  const coord = (u,v,y=0) => { const K=casa().K, p=K.P(u,v); return V(p[0],K.Y+G.Places.F0+y,p[1]); };
  const site = key => G.Sites.list.find(s => s.key === key);
  const point = p => p && [p.x,p.z];
  C.disponivel = () => !!(S.sv.feito.m1 && !S.sv.feito.m2 && (!dados().fase || (dados().fase==='ligacao' && C.fase==='aguardando')) && !S.est && !S.ocupado);
  const salva = fase => { dados().fase=fase; C.fase=fase; S.grava(); G.saveGame?.(); };
  function objetivo(texto, destino) {
    S.obj(texto); S.luz(null); if (G.GPS) { G.GPS.clear(); if (destino) G.GPS.set(destino[0],destino[1],true,{fica:true,semLuz:true}); }
  }
  function loja() { return G.Lojas.stores.find(s => s.name.toUpperCase()==='FIO SOLTO'); }
  function lojaDestino() { const p=site('roupaC'); if (p) return point(p); const s=loja(); return s && [(s.rect[0]+s.rect[2])/2,(s.rect[1]+s.rect[3])/2]; }
  function pier() { return G.Sites.pier && G.Sites.pier.slice(); }
  function acessoPier() { const p=point(site('pier')) || pier(); if(!p) return null; const rua=G.GPS?.naRua(p[0],p[1]); return rua ? [rua.x,rua.z] : p; }
  function destinoCasino() { const p=site('cassino'); return p ? point(p) : [H.M.CAS.x,H.M.CAS.z]; }
  function alvoFase() { if(C.fase==='roupa') return lojaDestino(); if(C.fase==='pier') return dados().pierCarro ? null : acessoPier(); if(C.fase==='endereco') return destinoCasino(); return null; }
  function defineObjetivo() {
    if(C.fase==='roupa') objetivo('Vá à Fio Solto e vista roupas discretas',alvoFase());
    if(C.fase==='pier') objetivo(dados().pierCarro ? 'Continue a pé até o encontro no píer' : 'Dirija até o acesso ao píer',alvoFase());
    if(C.fase==='endereco') objetivo('Vá ao Cassino Dourado e procure a sala nos fundos',alvoFase());
  }
  async function preparaElenco() {
    if (!H.theo) H.theo=await S.elenco('branco','Theo');
    const E=await H.M.elenco();
    for (const k of ['R','V']) { const a=E[k]; a.gest=[]; a.exp={}; a.base='idle'; a.incl=0; a.olha=null; a.on=false; for(const l of 'LR'){a.mao[l].p=null;a.mao[l].w=a.mao[l].wt=0;a.ded[l]=0.22;} if(a.key) await a.rosto(); }
    G.Compras28.aplica(E.R.c, G.Compras28.equipadas()); E.P.on=false; return E;
  }
  function fimElenco(E) { for(const k of ['R','V','P']) { E[k].on=false; E[k].c.root.visible=false; if(E[k].semRosto) E[k].semRosto(); } if(jogador().c) jogador().c.root.visible=true; }
  function prop(w,h,d,color) { const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:.65})); m.castShadow=true;G.scene.add(m);return m; }
  function ajustaCamera(alvo, olho) {
    const k=G.TransicaoHistoria.clearance(alvo,olho);
    if(k<1) olho.lerp(alvo,1-Math.max(.04,k-.16/Math.max(.2,olho.distanceTo(alvo))));
  }
  function sinal(fim=false) {
    const ac=G.AC;
    if(!ac||!G.sfxOut)return;
    const nodes=[];
    for(const [at,hz] of fim?[[0,480],[.16,380]]:[[0,784],[.15,988],[.32,1175],[1,784],[1.15,988],[1.32,1175]]){
      const osc=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+at;
      osc.frequency.value=hz;
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.085,t+.012);
      g.gain.exponentialRampToValueAtTime(.0001,t+.19);
      osc.connect(g);g.connect(G.sfxOut);osc.start(t);osc.stop(t+.2);nodes.push(osc);
    }
    return ()=>nodes.forEach(n=>n.disconnect());
  }
  async function volta(origem) {
    const tr=G.TransicaoHistoria;
    await tr.troca({origem,personagem:jogador(),destino:tr.gameplayView()});
  }
  function poseDeSono(ator, base, yaw) {
    const corpo=ator.c, ossos=ator.B;
    const rotacao=new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,yaw,0,'YXZ'));
    const lateral=V(1,0,0).applyQuaternion(rotacao);
    const frente=V(0,0,1).applyQuaternion(rotacao);
    const comprimento=V(0,1,0).applyQuaternion(rotacao);
    rotacao.multiply(new T.Quaternion().setFromAxisAngle(V(0,1,0),-1.02));
    function dobra(osso,eixo,angulo) {
      const b=ossos[osso];
      if(!b)return;
      const local=eixo.clone().applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert());
      b.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(local,angulo));
      b.updateMatrixWorld(true);
    }
    return dt=>{
      corpo.root.visible=true;
      G.People.playPose(corpo,'idle',.25);
      corpo.mix.update(dt*.16);
      corpo.root.position.copy(base);
      corpo.root.quaternion.copy(rotacao);
      corpo.root.updateMatrixWorld(true);

      const flexao=lateral.clone().applyAxisAngle(comprimento,-1.02);
      dobra('LeftUpLeg',flexao,-.56);
      dobra('LeftLeg',flexao,1.02);
      dobra('RightUpLeg',flexao,-.48);
      dobra('RightLeg',flexao,.94);
      dobra('Spine1',flexao,.12+Math.sin(G.clock*1.65)*.018);
      dobra('Head',comprimento,.18);
      ator.ik('R',coord(-5.77,7.67,.67),coord(-6.2,7.6).sub(coord(-5.7,7.6)),1);
      ator.ik('L',coord(-6.01,7.8,.31),V(0,-1,0),1,V(0,-1,0),lateral);
      ator.dedos('R',.2);ator.dedos('L',.18);

      ator.inf.fill(0);
      ator.inf[8]=1.48;
      ator.inf[10]=-.14;
      // Reapply after the mixer. Some imported eye meshes share the face weights.
      for(const [mesh] of ator.velho||[]) mesh.morphTargetInfluences=ator.inf;
    };
  }
  let sono;
  async function ligacao() {
    if(S.ocupado) return; S.ocupado=true; salva('ligacao'); objetivo('');
    let E,telefone,parar,poseSono=false; const P=jogador();
    try {
      await A.carrega([101,102,103,104,105,106]); E=await preparaElenco();
      const R=E.R, Th=H.theo, K=casa().K, c=new A.Cena();
      const couch=coord(-5.555,7.6), feet=coord(-5.41,6.8,.65), axis=feet.clone().sub(couch).setY(0).normalize();
      Th.larga(); Th.caminho=[]; Th.st='some'; poseSono=true; Th.t=1;
      Th.x=couch.x;Th.z=couch.z;Th.y=couch.y;H.solto=true; await E.T.rosto();
      const interior=G.Int.casas.l.find(q=>q.h.id===casa().id); if(interior) interior.tv=1;
      R.poe(P.x,P.z,P.h,P.y); R.on=true;c.ator(R);
      const phonePos=coord(-6.06,7.18,.009);
      telefone=prop(.074,.014,.145,'#20242a'); telefone.position.copy(phonePos);
      const tela=new T.Mesh(new T.BoxGeometry(.063,.001,.12),new T.MeshStandardMaterial({color:'#11171d',emissive:'#548fb0',emissiveIntensity:0}));
      tela.position.y=.0076;telefone.add(tela);
      const yaw=Math.atan2(axis.x,axis.z);
      const dormir=poseDeSono(E.T,feet,yaw);
      let pegou=null,tocando=false;
      const orientacao=new T.Quaternion().setFromEuler(new T.Euler(0,Math.PI/2,Math.PI/2)).multiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),Math.PI));
      c.depois=[dt=>{
        dormir(dt);
        if(pegou!==null){
          A.naMao(telefone,R,'R',{n:.026,f:.004});
          telefone.quaternion.multiply(orientacao);
          const k=A.seg(c.t-pegou,0,.17);
          telefone.position.lerp(phonePos,1-k);
          telefone.quaternion.slerp(new T.Quaternion(),1-k);
        }else telefone.position.x=phonePos.x+(tocando?Math.sin(c.t*45)*.005:0);
      }];
      const camera=coord(-6.9,5.12,1.62), vista=coord(-6.84,7.65,.83);
      await c.roda(async s=>{
        s.linha(camera,camera.clone().lerp(vista,.05),vista,null,3,62,{tremor:0}); await s.s(2.5);
        const baixo=coord(-6.68,6.68,.3);
        s.linha(baixo,baixo,phonePos.clone().add(V(0,.15,0)),null,2,54,{tremor:0});
        tocando=true;tela.material.emissiveIntensity=1.3;parar=sinal();await s.s(2);
        const lugar=K.P(-6.26,6.63);
        R.olha=()=>phonePos;
        R.anda([K.P(-5.95,5.86),lugar],yaw+Math.PI,1.15);
        s.linha(coord(-4.4,6.2,1.5),coord(-4.8,6.2,1.5),R,null,4,42,{tremor:0});
        await s.ate(()=>!R.andando,8);
        const baixoR=coord(-7.22,6.7,.73);
        s.linha(baixoR,baixoR,phonePos.clone().add(V(0,.42,0)),null,2.2,54,{tremor:0});
        const t0=s.t;
        s.cada.push(()=>{R.agacha=A.seg(s.t-t0,0,1.04)*(1-A.seg(s.t-t0,1.45,2.57));});
        const frente=R.dir2mundo([0,-.26,1],V());
        R.pega('R',{alvo:()=>phonePos.clone().add(V(0,.038,0)),dedos:frente,palma:V(0,-1,0),fecha:.1,k:4});
        await s.s(1.23);tocando=false;pegou=s.t;R.ded.R=.44;await s.s(.21);
        const lado=R.dir2mundo([1,0,.15],V());
        const cotovelo=R.dir2mundo([-.38,-1,.62],V());
        R.pega('R',{alvo:()=>R.frente(.38,-.22,1.1-.95*R.agacha),dedos:V(0,1,0),palma:lado,polo:cotovelo,fecha:.43,k:6,vel:7});
        s.close(R,{ang:-32,d:1.6,ly:-.19,fov:42});await s.s(1.18);
        R.olha=null;
        R.pega('R',{alvo:()=>R.frente(.13,-.205,R.cab(V()).y-R.y-.085),dedos:R.dir2mundo([.18,1,-.12],V()),palma:lado,polo:cotovelo,fecha:.37,vel:4.5});
        tela.material.emissiveIntensity=.04;s.close(R,{ang:-50,d:1.38,ly:-.12,fov:33});await s.s(.78);
        for(const id of [101,102,103,104,105]) { await s.diz(id,{telefone:id===102||id===104});if(id!==105)await s.s(.22); }
        tela.material.emissiveIntensity=.85;parar=sinal(true);await s.s(.35);
        R.pega('R',{alvo:()=>R.frente(.36,-.15,1.29),dedos:V(0,1,0),palma:R.dir2mundo([.25,.4,-1],V()),polo:cotovelo,fecha:.42,vel:5});
        R.olha=()=>telefone.position;R.exp={cenho:.65};s.close(R,{ang:-12,d:1.28,ly:-.14,fov:39});await s.s(.76);await s.diz(106);await s.s(1.4);
        const thCam=coord(-7.02,8.52,1.36),thLook=coord(-5.49,7.88,.74);
        s.linha(thCam,thCam,thLook,null,2.5,32,{tremor:0});await s.s(2.5);
      },async pulou=>{
        R.larga('R');R.agacha=0;Th.st='some';Th.caminho=[];
        S.poeP(R.x,R.z,R.h);fimElenco(E);telefone.visible=false;
        if(!pulou)await volta(Th);
        if(!c.error)sono={Th,dormir,ator:E.T};
      },{ajustaCamera});
      if(c.error) throw c.error;
      salva('roupa'); G.Nivel?.liberaLoja('FIO SOLTO');defineObjetivo();A.titulo('CAPÍTULO 1 · MISSÃO 2','O CONVITE','Vá à Fio Solto',4);
    } catch(e) { console.error('[convite ligação]',e);salva('ligacao');C.fase='aguardando';saiu=false;G.toast('Não foi possível iniciar O Convite. Tente novamente.',4); }
    finally { parar?.(); if(!sono&&poseSono&&H.theo){ E?.T?.semRosto();H.theo.c.root.rotation.set(0,0,0,'XYZ');H.theo.caminho=[];H.theo.st='tv';H.theo.t=1; } if(telefone){G.scene.remove(telefone);telefone.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});} if(E)fimElenco(E);S.ocupado=false; }
  }
  async function encontro() {
    if(S.ocupado) return; S.ocupado=true;salva('encontro');objetivo('');let E,papel;const P=jogador();
    try {
      await A.carrega([107,108,109,110,111,112,113,114,115,116]); E=await preparaElenco();
      const R=E.R, Va=E.V, Pol=E.P, loc=pier(), c=new A.Cena();
      const entrada=point(site('pier')), frente=V(loc[0]-entrada[0],0,loc[1]-entrada[1]).normalize();
      const h=Math.atan2(frente.x,frente.z), lado=V(frente.z,0,-frente.x);
      const marca=V(loc[0],P.y,loc[1]).addScaledVector(frente,-2.3);
      const pos=(d,l,y)=>marca.clone().addScaledVector(frente,d).addScaledVector(lado,l).add(V(0,y,0));
      const v=pos(1.48,0,0),pol=pos(2.18,1.14,0);
      R.poe(P.x,P.z,P.h,P.y);Va.poe(v.x,v.z,h+Math.PI);Pol.poe(pol.x,pol.z,h+Math.PI-.25);
      R.on=Va.on=Pol.on=true;R.olha=()=>Va.cab(V());Va.olha=()=>R.cab(V());Pol.olha=()=>R.cab(V());c.ator(R,Va,Pol);
      papel=prop(.105,.002,.156,'#ece4c9');papel.visible=false;papel.rotation.y=h;
      const tinta=new T.Mesh(new T.BoxGeometry(.072,.0005,.006),new T.MeshBasicMaterial({color:0x51545b}));
      for(let i=0;i<3;i++){const linha=tinta.clone();linha.position.set(0,.0013,i*.014-.024);linha.scale.x=i===2?.65:1;papel.add(linha);}
      const meio=pos(.54,0,1.16);
      let troca=null;
      c.depois=[()=>{
        if(!papel.visible)return;
        const a=Va.palma('R').addScaledVector(frente,-.064),b=R.palma('R').addScaledVector(frente,.064);
        papel.position.copy(a).lerp(b,troca===null?0:A.seg(c.t-troca,0,.26));papel.position.y+=.024;
      }];
      await c.roda(async s=>{
        R.anda([[marca.x,marca.z]],h,1.55);
        s.linha(pos(-4,-6,2.5),pos(-3,-5.5,2.5),pos(-.75,0,1.26),null,3,43,{tremor:0});
        await s.s(3);await s.ate(()=>!R.andando,6);
        for(let id=107;id<=115;id++){
          if(id===107||id===109)s.close(Va,{ang:26,d:1.75,ly:-.15,fov:37});
          if(id===108)s.linha(pos(1.94,-.43,1.58),pos(1.86,-.43,1.58),pos(0,0,1.39),null,3,35,{tremor:0});
          if(id===110){R.exp={cenho:.6};R.olha=()=>Pol.cab(V());s.close(R,{ang:-24,d:1.27,vai:-.13,fov:33});await s.s(.58);R.olha=()=>Va.cab(V());}
          if(id===111||id===114)s.linha(pos(.72,-2.24,1.47),pos(.72,-2.06,1.47),pos(.74,0,1.31),null,8,40,{tremor:0});
          if(id===112)s.close(R,{ang:-28,d:1.3,ly:-.12,fov:38});
          if(id===113)s.close(Va,{ang:24,d:1.45,ly:-.12,fov:36});
          await s.diz(id);await s.s(.3);
        }
        const passo=pos(1.08,0,0);
        Va.anda([[passo.x,passo.z]],h+Math.PI, .85);
        Va.pega('R',{alvo:()=>Va.frente(.12,-.22,.98),fecha:.4,k:6});
        await s.ate(()=>!Va.andando,2);await s.s(.25);
        papel.visible=true;
        const estende=(ator,sinal)=>ator.pega('R',{alvo:meio.clone().addScaledVector(frente,.065*sinal).add(V(0,-.024,0)),dedos:frente.clone().multiplyScalar(-sinal),palma:V(0,1,0),fecha:.26,k:5,vel:5});
        estende(Va,1);await s.s(.43);estende(R,-1);
        s.linha(pos(.54,-.64,1.48),pos(.54,-.51,1.43),meio,null,2,37,{tremor:0});await s.s(.72);
        const contato=()=>R.palma('R').addScaledVector(frente,.128).distanceTo(Va.palma('R'))<.038;
        await s.ate(contato,1.2);
        if(!contato()){
          R.pega('R',{alvo:()=>Va.palma('R').addScaledVector(frente,-.128),dedos:frente,palma:V(0,1,0),fecha:.26,vel:14});
          await s.ate(contato,.65);
        }
        await s.s(.32);
        troca=s.t;R.mao.R.o.alvo=R.palma('R');await s.s(.32);Va.larga('R');await s.s(.38);
        R.pega('R',{alvo:()=>R.frente(.32,-.14,1.28),dedos:frente,palma:V(0,1,0),fecha:.28,vel:4});
        R.olha=()=>papel.position;
        s.linha(pos(.28,-1.64,1.55),pos(.36,-1.52,1.55),pos(.57,0,1.45),null,4,39,{tremor:0});
        await s.diz(116);s.close(R,{ang:-37,d:1.03,ly:-.09,fov:34});await s.s(1.45);
        Pol.olha=()=>Va.cab(V());Va.olha=()=>Pol.cab(V());
        s.linha(pos(-.44,-.55,1.61),pos(-.31,-.55,1.61),pos(1.46,.48,1.54),null,2,34,{tremor:0});await s.s(2);
      },async pulou=>{
        if(!pulou)S.poeP(R.x,R.z,R.h);
        fimElenco(E);papel.visible=false;
        if(!pulou)await volta(Va);
      },{ajustaCamera,zona:[loc[0],loc[1],9]});
      if(c.error) throw c.error;
      salva('endereco');defineObjetivo();
    } catch(e) {console.error('[convite encontro]',e);salva('pier');defineObjetivo();G.toast('Não foi possível iniciar o encontro. Tente novamente.',4);}
    finally {if(papel){G.scene.remove(papel);papel.children[0]?.geometry.dispose();papel.children[0]?.material.dispose();papel.geometry.dispose();papel.material.dispose();}if(E)fimElenco(E);S.ocupado=false;}
  }
  const falasPlano=[
    [
      ['V','Sabe o que eu acho bonito nessa cidade? Todo mundo aqui tem um preço. A diferença é que alguns usam uniforme e outros usam gravata.'],
      ['R','Bonito é o dinheiro cair na minha conta. Que porra é essa toda?'],
      ['V','Conhece esse sujeito?'],
      ['R','Já vi a cara dele na televisão. Empresário, não é?'],
      ['V','Empresário exemplar. Patrocina evento beneficente, doa dinheiro pra hospital, aparece sorrindo com prefeito… E financia metade da droga que circula nas ruas de Solmar.'],
      ['R','Então por que o amigo de farda aí não prende ele?'],
      ['P','Você faz muita pergunta pra quem veio procurar serviço.'],
      ['R','E você fala pouca coisa pra quem recebe salário pra prender bandido.'],
      ['V','Gostei de você.']
    ],[
      ['V','Quinta-feira à noite chega um carregamento. A mercadoria entra por baixo do shopping. Junto dela, vem o dinheiro que movimenta essa operação.'],
      ['R','Quanto dinheiro?'],
      ['V','O suficiente pra você nunca mais reclamar daquele carro.'],
      ['R','Tá. E qual é a parte que você ainda não me contou?'],
      ['V','A parte em que o dono não pode chamar a polícia sem explicar de onde veio o dinheiro.'],
      ['R','Ah, então é por isso que tem um policial dentro dessa sala. Que cidade maravilhosa.'],
      ['P','Acabou a gracinha?'],
      ['R','Por enquanto.'],
      ['V','A mercadoria não me interessa. Quero o dinheiro e uma maleta de documentos. O resto fica onde está.']
    ],[
      ['V','Existem duas maneiras de chegar lá embaixo. Pelo próprio shopping ou pelas galerias antigas do esgoto que passam sob o prédio.'],
      ['R','Shopping ou esgoto? Nossa, que escolha do caralho.'],
      ['V','Pelo shopping vocês vão ter que lidar com gente. Pelo esgoto, com um caminho que nem eu conheço inteiro.'],
      ['R','E quando você diz vocês…'],
      ['V','Duas pessoas, Ravi. Como combinamos.'],
      ['R','Meu irmão tá fora.'],
      ['V','Então arruma alguém. Quinta-feira não muda de dia porque você tem problema de família.']
    ],[
      ['R','Por que você tem uma foto do meu irmão?'],
      ['V','Porque eu gosto de saber com quem estou trabalhando.'],
      ['R','Escuta bem. Se acontecer alguma coisa com ele, não vai existir dinheiro nessa cidade que resolva o teu problema.'],
      ['V','Quinta-feira, então.'],
      ['P','E se ele descobrir?'],
      ['V','Até lá, ele já vai estar envolvido demais.']
    ]
  ];

  async function imagemDoPlano(arquivo) {
    const imagem=new Image();
    imagem.src='img/convite/'+arquivo;
    try {await imagem.decode();return imagem;}
    catch {return null;}
  }

  function papeisPlano(gr,pos,angulo,dossie) {
    const cn=G.cv(1024,420),ctx=cn.getContext('2d');
    function foto(x,y,w,h,grupo){
      ctx.fillStyle='#e9dabc';ctx.fillRect(x,y,w,h);
      if(dossie){
        const metade=dossie.width/2;
        ctx.drawImage(dossie,grupo===1?0:metade,0,metade,dossie.height/2,x+6,y+6,w-12,h-24);
        return;
      }
      ctx.fillStyle='#645e68';ctx.fillRect(x+6,y+6,w-12,h-24);
      for(let i=0;i<grupo;i++){
        const px=x+w*(i+1)/(grupo+1);
        ctx.fillStyle=['#47313e','#233446','#4b4444'][i];
        ctx.fillRect(px-19,y+h*.46,38,h*.4);
        ctx.fillStyle=['#ad806a','#d3a38a','#78544d'][i];
        ctx.beginPath();ctx.ellipse(px,y+h*.4,11,16,0,0,Math.PI*2);ctx.fill();
      }
    }
    function planta(rotas){
      ctx.fillStyle='#242d34';ctx.fillRect(0,0,cn.width,cn.height);
      ctx.fillStyle='#e5d9b9';ctx.font='bold 36px system-ui';ctx.fillText('SHOPPING · SUBSOLO',64,68);
      const planta=G.Shopping.planta;
      const px=u=>85+(u+31)*8.1, py=v=>110+(v+6)*5.3;
      const ret=([u0,u1,v0,v1],fill)=>ctx[fill?'fillRect':'strokeRect'](px(u0),py(v0),px(u1)-px(u0),py(v1)-py(v0));
      ctx.strokeStyle='#91a6a8';ctx.lineWidth=3;
      for(const parte of [planta.garagem,planta.elevador,planta.rampa,planta.patamar,planta.deposito])ret(parte,false);
      ctx.fillStyle='#91a6a8';
      for(const [u,v] of planta.pilares)ctx.fillRect(px(u)-4,py(v)-4,8,8);
      ctx.fillStyle='#f5cd68';ret(planta.deposito,true);
      ctx.font='16px system-ui';ctx.fillStyle='#e5d9b9';
      ctx.fillText('RAMPA',px(31),py(0)-5);
      ctx.fillText('ELEVADOR',px(3),py(24));
      ctx.fillText('RECEBIMENTO',px(-30),py(48));
      foto(728,76,220,128,1);foto(715,223,245,135,3);
      ctx.fillStyle='#d7c8a4';ctx.font='19px system-ui';ctx.fillText('PROPRIETÁRIO',739,222);ctx.fillText('EVENTO BENEFICENTE',723,387);
      if(rotas)for(const [nome,cor,pontos,alturaLegenda] of [
        ['SHOPPING','#ecb85c',[[0,26],[0,34],[-16,34],[-24,37],[-24,42]],102],
        ['GALERIAS','#5ed8da',[[-33,42.2],G.Shopping.planta.galeria,[-27,42.2]],403]
      ].slice(0,rotas)){
        ctx.strokeStyle=cor;ctx.lineWidth=7;ctx.beginPath();
        pontos.forEach(([u,v],i)=>i?ctx.lineTo(px(u),py(v)):ctx.moveTo(px(u),py(v)));ctx.stroke();
        ctx.fillStyle=cor;ctx.fillText(nome,69,alturaLegenda);
      }
    }
    function folha(canvas,w,h){
      const mapa=new T.CanvasTexture(canvas);mapa.encoding=T.sRGBEncoding;
      const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:mapa,roughness:.9}));
      gr.add(mesh);return mesh;
    }
    planta(false);
    const lousa=folha(cn,6.35,1.86);
    lousa.position.copy(pos(0,2.34,-53.251));lousa.rotation.y=angulo;
    for(const [x,z,quantidade,tag] of [[-2,-49.18,3,'EVENTO'],[-1.5,-49.42,1,'PROPRIETÁRIO'],[.45,-49.35,0,'CARREGAMENTO']]){
      const cv=G.cv(256,160),c=cv.getContext('2d');
      c.fillStyle='#e5dcc5';c.fillRect(0,0,256,160);c.fillStyle='#65646a';c.fillRect(7,7,242,124);
      if(quantidade){
        for(let i=0;i<quantidade;i++){
          const px=256*(i+1)/(quantidade+1);
          c.fillStyle='#363c4d';c.fillRect(px-21,62,42,61);
          c.fillStyle='#bc9480';c.beginPath();c.ellipse(px,49,15,21,0,0,Math.PI*2);c.fill();
        }
      }else{
        c.fillStyle='#b5b5ae';c.fillRect(29,43,139,53);c.fillRect(167,65,61,31);
        c.fillStyle='#282a30';for(const bx of [55,144,206]){c.beginPath();c.arc(bx,101,12,0,Math.PI*2);c.fill();}
      }
      if(dossie){
        const origem=quantidade===3?[dossie.width/2,0]:quantidade===1?[0,0]:[0,dossie.height/2];
        c.drawImage(dossie,...origem,dossie.width/2,dossie.height/2,7,7,242,124);
      }
      c.font='14px system-ui';c.fillStyle='#25282c';c.fillText(tag,12,152);
      const m=folha(cv,.35,.22);m.position.copy(pos(x,.897,z));m.rotation.set(-Math.PI/2,angulo,0,'YXZ');
    }
    return {lousa,rotas(n){planta(n);lousa.material.map.needsUpdate=true;},folha};
  }

  async function planoCassino() {
    if(S.ocupado || C.fase!=='endereco')return;
    S.ocupado=true;
    const cassino=G.Cassino, P=jogador(), cena=new A.Cena();
    const angulo=cassino.porta.h;
    const pos=(x,y,z)=>{const p=cassino.mundo(x,z);return V(p.x,cassino.y+y,p.z);};
    const grupo=new T.Group();G.scene.add(grupo);
    let E,envelope,dono=null,imagemTheo;
    try{
      const entradas=falasPlano.flat();
      const ids=new Map(entradas.map((linha,index)=>[linha,201+index]));
      const prontas=entradas.map(linha=>ids.get(linha)).filter(id=>window.FALAS1[id]);
      const [dossie,theoFoto]=await Promise.all([
        imagemDoPlano('dossie.webp'),imagemDoPlano('theo.webp'),A.carrega(prontas)
      ]);
      E=await preparaElenco();
      const {R,V:Valter,P:Pol}=E;
      const poe=(a,x,z,h)=>{const p=pos(x,0,z);a.poe(p.x,p.z,h,p.y);};
      const rota=(...pontos)=>pontos.map(([x,z])=>{const p=pos(x,0,z);return [p.x,p.z];});
      const volta=(a,h)=>a.anda([[a.x,a.z]],h,1);
      const aponta=()=>pos(1.7,2.12,-53);
      const objetos=papeisPlano(grupo,pos,angulo,dossie);
      envelope=A.envelope();grupo.add(envelope);envelope.visible=false;
      const foto=G.cv(240,160),f=foto.getContext('2d');
      f.fillStyle='#d9ccab';f.fillRect(0,0,240,160);
      f.fillStyle='#363950';f.fillRect(7,7,226,127);
      f.fillStyle='#42b7ef';f.fillRect(19,34,201,6);
      f.fillStyle='#203e69';f.fillRect(94,66,47,59);
      f.fillStyle='#c49071';f.beginPath();f.ellipse(117,58,13,18,0,0,Math.PI*2);f.fill();
      f.fillStyle='#161922';f.fillRect(102,40,29,10);
      if(theoFoto)f.drawImage(theoFoto,7,7,226,127);
      f.font='13px system-ui';f.fillText('CASSINO DOURADO',10,151);
      imagemTheo=objetos.folha(foto,.143,.096);imagemTheo.visible=false;
      R.poe(P.x,P.z,angulo+Math.PI,P.y);
      poe(Valter,2.45,-51.8,angulo+Math.PI);
      poe(Pol,-1.3,-44.65,angulo);
      cena.ator(R,Valter,Pol);
      cena.depois=[()=>{
        if(!dono)return;
        A.naMao(envelope,dono,'R',{f:.006,n:.029,pende:true,rx:-.18});
        imagemTheo.position.copy(envelope.position).add(V(0,.038,.013));
        imagemTheo.quaternion.copy(envelope.quaternion);
      }];
      const enquadra=(s,eye,alvo,fov=36)=>s.linha(eye,eye.clone(),alvo,null,2.6,fov,{tremor:0});
      const fala=async(s,linha,close=true)=>{
        const [quem,texto]=linha, id=ids.get(linha);
        const a=E[quem], gravada=window.FALAS1[id];
        const dur=gravada?.[2]||Math.max(2.4,texto.split(/\s+/).length*.39+.72);
        if(close)s.close(a,{ang:quem==='R'?-26:23,d:1.35,ly:-.1,fov:35});
        a.gesto('aberta',Math.min(2.4,dur),quem==='V'?'L':'R');
        if(gravada)await s.diz(id,{sala:true});
        else{A.legenda(texto,quem);await s.s(dur);A.legenda('');}
        await s.s(.42);
      };
      await cena.roda(async s=>{
        R.anda(rota([-3.9,-47.25],[-3.85,-50.15]),angulo+1.8,1.48);
        Pol.olha=()=>pos(0,1.25,-43);
        s.linha(pos(-.3,1.68,-43.56),pos(-2.32,1.63,-46.05),pos(1.7,1.72,-51.4),null,4.5,49,{tremor:0});
        await s.s(1.05);G.Portas.fecha(cassino.porta);
        await s.ate(()=>!R.andando,7);
        Valter.olha=()=>R.cab(V());R.olha=()=>Valter.cab(V());Pol.olha=()=>R.cab(V());
        volta(Valter,angulo-1.26);
        await fala(s,falasPlano[0][0],false);
        await fala(s,falasPlano[0][1]);
        Valter.pega('R',{alvo:aponta,fecha:.12,k:5});
        enquadra(s,pos(2.3,2.15,-50.65),pos(1.7,2.23,-53.24),32);
        await fala(s,falasPlano[0][2],false);Valter.larga('R');
        for(const trecho of falasPlano[0].slice(3))await fala(s,trecho);
        enquadra(s,pos(.25,2.5,-48.38),pos(-.34,.9,-49.39),34);
        await s.s(1.15);
        await fala(s,falasPlano[1][0],false);
        for(const trecho of falasPlano[1].slice(1))await fala(s,trecho);
        Valter.anda(rota([.5,-52.44],[-.9,-52.55]),angulo+Math.PI,1.15);
        enquadra(s,pos(-3.45,2.33,-50.3),pos(-.35,2.11,-53.24),48);
        await s.ate(()=>!Valter.andando,5);
        const tRotas=s.t;
        let rotaNaLousa=1;
        objetos.rotas(rotaNaLousa);
        Valter.olha=()=>pos(-1.05,2.14,-53.24);
        Valter.pega('R',{alvo:()=>pos(-.94-Math.min(.46,(s.t-tRotas)*.073),1.98,-53.04),
          dedos:V(-.13,.04,-1).applyAxisAngle(V(0,1,0),angulo).normalize(),
          palma:V(0,-1,0),fecha:.14,k:5});
        const mostra=()=>{if(rotaNaLousa===1&&s.t-tRotas>3.2){
          rotaNaLousa=2;objetos.rotas(2);
          Valter.olha=()=>pos(-1.95,1.83,-53.24);
        }};
        s.cada.push(mostra);
        await fala(s,falasPlano[2][0],false);
        s.cada.splice(s.cada.indexOf(mostra),1);
        objetos.rotas(2);Valter.larga('R');
        Valter.olha=()=>R.cab(V());volta(Valter,angulo-1.08);
        for(const trecho of falasPlano[2].slice(1))await fala(s,trecho);

        R.anda(rota([-2.5,-51.62],[-.92,-51.68]),angulo+Math.PI/2,1.28);
        Valter.anda(rota([.26,-51.75]),angulo-Math.PI/2,1.16);
        await s.ate(()=>!R.andando&&!Valter.andando,6);
        dono=Valter;const meio=pos(-.33,1.13,-51.54);
        Valter.pega('R',{alvo:meio,k:5,fecha:.38});await s.s(.55);
        R.pega('R',{alvo:meio.clone().add(V(0,-.035,0)),k:5,fecha:.35});
        enquadra(s,pos(-.3,1.38,-50.67),meio,36);
        await s.s(.78);dono=R;Valter.larga('R');
        R.pega('R',{alvo:()=>R.frente(.27,-.14,1.23),fecha:.37});
        R.olha=()=>envelope.position;await s.s(.65);imagemTheo.visible=true;
        await fala(s,falasPlano[3][0],false);
        imagemTheo.visible=false;R.olha=()=>Valter.cab(V());
        await fala(s,falasPlano[3][1]);
        await fala(s,falasPlano[3][2]);await s.s(2);
        await fala(s,falasPlano[3][3]);
        envelope.visible=false;dono=null;R.larga('R');
        R.anda(rota([-3.8,-51.55],[-3.8,-46.4],[0,-44.6],[0,-41.5]),angulo,1.65);
        enquadra(s,pos(2.7,1.62,-50.9),pos(-.62,1.37,-45.4),42);
        await s.ate(()=>Math.hypot(R.x-cassino.porta.x,R.z-cassino.porta.z)<2.2,9);
        G.Portas.abre(cassino.porta,R.x,R.z);
        await s.ate(()=>!R.andando,6);R.on=false;G.Portas.fecha(cassino.porta);
        Pol.olha=()=>Valter.cab(V());Valter.olha=()=>Pol.cab(V());
        await fala(s,falasPlano[3][4]);await fala(s,falasPlano[3][5]);await s.s(1.4);
      },async()=>{
        A.legenda('');
        fimElenco(E);
        if(!cena.error){const p=pos(0,0,-41.2);S.poeP(p.x,p.z,angulo);}
      },{ajustaCamera,escurece:true});
      if(cena.error)throw cena.error;
      S.sv.feito.m2 ||= Date.now();
      delete dados().fase;C.fase=null;
      S.grava();G.saveGame?.();objetivo('');
      const resumo=G.TransicaoHistoria.resultado({
        title:'O CONVITE',
        objectives:['Roupas discretas compradas na Fio Solto','Encontro com Valter no píer',
          'Alvo e carregamento identificados','Dois caminhos para o subsolo revelados']
      });
      setTimeout(()=>resumo.remove(),8500);
    }catch(error){
      console.error('[convite plano]',error);
      G.toast('O briefing foi interrompido. Volte à sala para tentar de novo.',4);
      const p=pos(0,0,-41.2);S.poeP(p.x,p.z,angulo);
    }finally{
      if(E)fimElenco(E);
      G.scene.remove(grupo);
      grupo.traverse(m=>{if(m.isMesh){m.material.map?.dispose();m.material.dispose();m.geometry.dispose();}});
      S.ocupado=false;
    }
  }

  function verificaSala(P) {
    const cassino=G.Cassino;
    if (!cassino) return;
    if (P.vehicle) {
      if(!G.GPS.dest)G.GPS.set(...destinoCasino(),true,{fica:true,semLuz:true});
      S.luz(null);
      return;
    }
    const local=cassino.local(P);
    if (local.z < -43.6 && local.z > -53.2 && Math.abs(local.x)<7.65 &&
        Math.abs(P.y-cassino.y)<1.6) {
      if (G.GPS.dest) G.GPS.clear();
      S.obj('');
      planoCassino();
    } else if(Math.hypot(local.x,local.z+24)<72) {
      if(G.GPS.dest)G.GPS.clear();
      const marco=local.z< -39.7 ? cassino.fundos : cassino.acesso;
      S.luz(marco.x,marco.z);
      S.farol.scale.set(1.3,2.5,1.3);
      S.obj(local.z< -39.7?'Abra a porta da sala reservada':'Contorne o cassino por fora até os fundos');
    } else {
      S.luz(null);
      if(!G.GPS.dest)G.GPS.set(...destinoCasino(),true,{fica:true,semLuz:true});
      S.obj('Vá ao Cassino Dourado e procure a sala nos fundos');
    }
  }

  function estacionou(dest, raio) {
    const v=H.carro;
    return !!(dest&&v&&!v.burnt&&!v.hidden&&jogador().vehicle===v&&
      Math.hypot(v.x-dest[0],v.z-dest[1])<raio&&Math.abs(v.vf||0)<1.6);
  }
  function vestido() {
    const cp=G.Compras28, e=cp.equipadas(), p=cp.partes(), pagos=dados().compras||[];
    return p.camisa&&p.calca&&pagos.includes(e.camisa)&&pagos.includes(e.calca)&&
      ['camPreta','camBranca'].includes(e.camisa)&&['calPreta','calCinza','calJeans','calCaqui'].includes(e.calca);
  }
  function caminhada() {
    const p=pier(), a=site('pier'), P=jogador();
    if(!p||!a)return;
    const noDeck=Math.abs(P.x-a.x)<11 && P.z>=a.z-12;
    const alvo=noDeck?p:point(a);
    const d=Math.hypot(P.x-alvo[0],P.z-alvo[1]);
    S.obj((noDeck?'Encontre o desconhecido no píer':'Siga a pé até a entrada do píer')+' · '+Math.round(d)+' m');
    S.luz(...alvo);S.farol.scale.set(1.35,3,1.35);
    S.farol.position.y=G.standY(...alvo,4)-.04;
    if(!noDeck||P.vehicle||d>=8||P.swim||P.fall||iniciando)return;
    if(!vestido()){S.obj('Vista as roupas discretas da Fio Solto');return;}
    iniciando=true;encontro().finally(()=>{iniciando=false;});
  }
  function progresso(P){
    if(C.fase==='roupa'){
      if(!dados().lojaCarro&&estacionou(lojaDestino(),55)){
        registraParada('lojaCarro');
      }
      if(!dados().lojaCarro){S.obj('Dirija o carro de Ravi até a Fio Solto');return;}
      S.obj('Compre e vista uma camiseta preta ou branca e uma calça');
      if(vestido()){salva('pier');defineObjetivo();G.toast('Roupas discretas equipadas.',2);}
    }else if(C.fase==='pier'){
      if(!dados().pierCarro&&estacionou(acessoPier(),40)){
        registraParada('pierCarro');G.GPS.clear();
      }
      if(dados().pierCarro)caminhada();
    }else verificaSala(P);
  }

  function registraParada(chave) {
    const v=H.carro, d=dados();
    d[chave]=true;
    d.vaga=[v.x,v.z,v.h];
    S.grava();G.saveGame?.();
  }
  function retoma(){
    retomado=true;
    if(!S.sv.feito.m1||S.sv.feito.m2)return;
    C.fase=dados().fase||null;
    if(C.fase==='ligacao')C.fase='aguardando';
    if(C.fase==='encontro')salva('pier');
    if(C.fase==='sala')salva('endereco');
    if(!['roupa','pier','endereco'].includes(C.fase))return;
    G.Nivel?.liberaLoja('FIO SOLTO');
    const v=H.carro, vaga=dados().vaga;
    if(v&&!jogador().vehicle&&vaga?.length===3&&vaga.every(Number.isFinite)){
      const [x,z,h]=vaga;
      if(!G.Veh.list.some(q=>q!==v&&!q.hidden&&Math.hypot(q.x-x,q.z-z)<4)){
        v.x=x;v.z=z;v.h=v.lastH=h;v.pitch=v.roll=0;G.Veh.settle(v);
      }
    }
    defineObjetivo();
  }
  let segurancas=[], preparandoSegurancas=false;
  function vigiaEntrada(P,dt){
    const cassino=G.Cassino;
    if(!cassino)return;
    const local=cassino.local(P);
    const noTerreno=Math.abs(local.x)<36&&local.z>-58&&local.z<12;
    const deveVigiar=C.fase==='endereco'||(S.sv.feito.m2&&noTerreno&&segurancas.length>0);
    if(!deveVigiar){
      for(const guarda of segurancas) G.scene.remove(guarda.c.root);
      segurancas=[];
      return;
    }
    if(!segurancas.length&&!preparandoSegurancas&&Math.hypot(local.x,local.z+42)<100){
      preparandoSegurancas=true;
      const modelos=['terno2','civil1'];
      Promise.all(modelos.map(modelo=>G.Bodies.load(modelo).p)).then(()=>{
        if(C.fase!=='endereco')return;
        segurancas=modelos.map((modelo,i)=>{
          const corpo=G.People.makeChar('man',0,{body:modelo});
          const cadastrados=G.Bodies.chars, registro=cadastrados.indexOf(corpo);
          if(registro>=0)cadastrados.splice(registro,1);
          corpo.root.name='seguranca-cassino';
          const guarda=new A.Ator(corpo,'Segurança');
          const lado=i===0?-1:1, pos=cassino.mundo(lado*1.64,-42.09);
          guarda.poe(pos.x,pos.z,cassino.porta.h-lado*.25,cassino.y);
          guarda.olha=()=>Math.hypot(P.x-guarda.x,P.z-guarda.z)<6
            ? V(P.x,P.y+1.55,P.z):null;
          return guarda;
        });
      }).catch(error=>console.warn('Elenco da entrada do cassino indisponível',error))
        .finally(()=>{preparandoSegurancas=false;});
    }
    const visiveis=Math.hypot(local.x,local.z+42)<70;
    for(const guarda of segurancas){
      guarda.on=visiveis;guarda.passo(dt);
    }
  }

  let saiu=false, relogio=0, retomado=false, iniciando=false;
  G.register({name:'convite',update(dt){
    const P=jogador(), h=casa(); if(!P||!h?.K||!document.body.classList.contains('playing')) return;
    if(sono){
      if(S.est||Math.hypot(P.x-sono.Th.x,P.z-sono.Th.z)>65){
        sono.ator.semRosto();sono.Th.c.root.rotation.set(0,0,0,'XYZ');
        if(!S.est)sono.Th.some();sono=null;
      }else sono.dormir(dt);
    }
    if(!retomado)retoma();
    vigiaEntrada(P,dt);
    if(S.est||S.ocupado||S.sv.feito.m2)return;
    if(C.disponivel()||C.fase==='aguardando') {
      const marcador=coord(-3,.4);S.luz(marcador.x,marcador.z);if(S.farol) S.farol.scale.set(1.6,1,1.6);
      const frente=coord(-3,2.85), fora=coord(-3,-5).sub(frente);
      if((P.x-frente.x)*fora.x+(P.z-frente.z)*fora.z>0)saiu=true;
      const dentro=coord(-3,5.3);if(saiu&&!P.vehicle&&G.Bodies.hero==='moreno'&&Math.hypot(P.x-dentro.x,P.z-dentro.z)<1.5&&!iniciando){iniciando=true;ligacao().finally(()=>{iniciando=false;});}return;
    }
    if(C.fase==='roupa'||C.fase==='pier'||C.fase==='endereco') {
      if((relogio-=dt)>0)return;relogio=.35;
      if(G.Bodies.hero!=='moreno'){S.obj('Volte para Ravi para continuar O Convite');return;}
      progresso(P);
    }
  }});
})();
