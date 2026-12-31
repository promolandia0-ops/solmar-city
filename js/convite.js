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
    if(C.fase==='endereco') objetivo('Vá ao endereço indicado por Valter',alvoFase());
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
  let sono;
  async function ligacao() {
    if(S.ocupado) return; S.ocupado=true; salva('ligacao'); objetivo('');
    let E,telefone,parar,poseSono=false; const P=jogador();
    try {
      await A.carrega([101,102,103,104,105,106]); E=await preparaElenco();
      const R=E.R, Th=H.theo, K=casa().K, c=new A.Cena();
      const couch=coord(-5.555,7.6), feet=coord(-5.555,6.77,.644), axis=feet.clone().sub(couch).setY(0).normalize();
      Th.larga(); Th.caminho=[]; Th.st='some'; poseSono=true; Th.t=1;
      Th.x=couch.x;Th.z=couch.z;Th.y=couch.y;H.solto=true; await E.T.rosto();
      const interior=G.Int.casas.l.find(q=>q.h.id===casa().id); if(interior) interior.tv=1;
      R.poe(P.x,P.z,P.h,P.y); R.on=true;c.ator(R);
      const phonePos=coord(-6.06,7.18,.009);
      telefone=prop(.074,.014,.145,'#20242a'); telefone.position.copy(phonePos);
      const tela=new T.Mesh(new T.BoxGeometry(.063,.001,.12),new T.MeshStandardMaterial({color:'#11171d',emissive:'#548fb0',emissiveIntensity:0}));
      tela.position.y=.0076;telefone.add(tela);
      const yaw=Math.atan2(axis.x,axis.z);
      const dormir=(dt)=>{
        const tc=Th.c;
        tc.root.visible=true; G.People.playPose(tc,'idle',dt*.18);tc.mix.update(dt*.18);
        tc.root.position.copy(feet); tc.root.position.y+=Math.sin(G.clock*1.45)*.004;
        tc.root.rotation.set(-Math.PI/2,yaw,0,'YXZ');
        tc.root.updateMatrixWorld(true);
        E.T.inf[8]=1;
      };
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
        const lado=R.dir2mundo([1,0,0],V());
        R.pega('R',{alvo:()=>R.frente(.38,-.22,1.1-.95*R.agacha),dedos:V(0,1,0),palma:lado,fecha:.43,k:6,vel:7});
        s.close(R,{ang:-32,d:1.6,ly:-.19,fov:42});await s.s(1.18);
        R.olha=null;
        R.pega('R',{alvo:()=>R.cab(V()).add(R.dir2mundo([-.138,-.049,-.05],V()).multiplyScalar(.155)),dedos:V(0,1,0),palma:lado,fecha:.45,vel:5});
        tela.material.emissiveIntensity=.04;s.close(R,{ang:-50,d:1.38,ly:-.12,fov:33});await s.s(.78);
        for(const id of [101,102,103,104,105]) { await s.diz(id,{telefone:id===102||id===104});if(id!==105)await s.s(.22); }
        tela.material.emissiveIntensity=.85;parar=sinal(true);await s.s(.35);
        R.pega('R',{alvo:()=>R.frente(.36,-.15,1.29),dedos:V(0,1,0),palma:R.dir2mundo([0,.4,-1],V()),fecha:.42,vel:5});
        R.olha=()=>telefone.position;R.exp={cenho:.65};s.close(R,{ang:-12,d:1.28,ly:-.14,fov:39});await s.s(.76);await s.diz(106);await s.s(1.4);
        const thCam=coord(-7.03,8.78,1.38),thLook=coord(-5.51,7.98,.72);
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
    finally { parar?.(); if(!sono&&poseSono&&H.theo){ E?.T?.semRosto();H.theo.c.root.rotation.x=0;H.theo.caminho=[];H.theo.st='tv';H.theo.t=1; } if(telefone){G.scene.remove(telefone);telefone.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});} if(E)fimElenco(E);S.ocupado=false; }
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
  // The casino model is a solid shell, so the reserved room is an isolated interior,
  // entered through its existing entrance. Only its own temporary floor and walls are added.
  const sala = {x:4000,z:4000,y:90, group:null, cols:[], dentro:false};
  const naSala=(x,z)=>Math.abs(x-sala.x)<4.4&&Math.abs(z-sala.z)<3.4;
  function montaSala() {
    if(sala.group)return;
    const gr=sala.group=new T.Group(), M=(color)=>new T.MeshStandardMaterial({color,roughness:.85});
    const wall=M('#71645b'),wood=M('#554236'),floor=M('#413c37'),board=M('#292e30'),cloth=M('#6c5544');
    function box(x,y,z,w,h,d,mat){const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(sala.x+x,sala.y+y,sala.z+z);m.castShadow=true;m.receiveShadow=true;gr.add(m);return m;}
    box(0,-.1,0,8,.2,6,floor);box(0,3.1,0,8,.2,6,wall);
    box(-4,1.5,0,.2,3,6,wall);box(4,1.5,0,.2,3,6,wall);box(0,1.5,-3,8,3,.2,wall);box(0,1.5,3,8,3,.2,wall);
    box(0,1.1,2.88,1.15,2.2,.08,wood);box(.42,1.05,2.81,.06,.06,.04,M('#bba165'));
    box(0,.78,-.35,3,.12,1.35,wood);for(const x of [-1.25,1.25])for(const z of [-.82,.12])box(x,.36,z,.09,.72,.09,wood);
    for(const x of [-1,0,1]) for(const z of [-1.55,.95]) {box(x,.45,z,.55,.1,.55,cloth);box(x,.86,z+(z<0?-.23:.23),.55,.8,.08,wood);for(const dx of [-.2,.2])for(const dz of [-.2,.2])box(x+dx,.22,z+dz,.05,.44,.05,wood);}
    box(0,1.7,-2.85,2.8,1.28,.08,board);box(0,1.0,-2.78,2.9,.08,.1,wood);
    const light=new T.PointLight(0xffd4a2,1.2,11);light.position.set(sala.x,sala.y+2.75,sala.z);gr.add(light);gr.visible=false;G.scene.add(gr);
  }
  function paredesSala(on) {
    if(!on){G.delCols(sala.cols);sala.cols=[];return;}
    const x=sala.x,z=sala.z,y=sala.y;
    sala.cols.push(G.addCol(x-1.51,x+1.51,z-1.85,z+1.24,y+.93,false,y-.1));
    for(const [x0,x1,z0,z1] of [[x-4.2,x-3.9,z-3.1,z+3.1],[x+3.9,x+4.2,z-3.1,z+3.1],[x-4.1,x+4.1,z-3.2,z-2.9],[x-4.1,x+4.1,z+2.9,z+3.2]])sala.cols.push(G.addCol(x0,x1,z0,z1,y+3,true,y-.2));
  }
  async function entraSala() {
    if(S.ocupado||sala.dentro||jogador().vehicle||(!S.sv.feito.m2&&(C.fase!=='endereco'||G.Bodies.hero!=='moreno')))return;S.ocupado=true;const P=jogador();
    try {
      G.saveGame?.();salva('sala');A.fade(1);await S.espera(400);montaSala();sala.dentro=true;C.dentroSala=true;sala.group.visible=true;paredesSala(true);
      const ground=G.ground,stand=G.standY;sala.restore=()=>{G.ground=ground;G.standY=stand;};
      G.ground=(x,z)=>sala.dentro&&naSala(x,z)?sala.y:ground(x,z);
      G.standY=(x,z,y,step)=>sala.dentro&&naSala(x,z)?sala.y:stand(x,z,y,step);
      G.travelling=true;S.poeP(sala.x,sala.z+1.8,Math.PI);G.GPS?.clear();S.obj('');
      S.sv.feito.m2 ||= Date.now();delete dados().fase;C.fase=null;S.grava();G.saveGame?.();
      A.fade(0);A.titulo('MISSÃO CONCLUÍDA','O CONVITE','',4);
    } catch(e) {console.error('[convite sala]',e); if(sala.dentro){sala.dentro=C.dentroSala=false;if(sala.group)sala.group.visible=false;paredesSala(false);sala.restore?.();G.travelling=false;const p=destinoCasino();S.poeP(p[0],p[1],site('cassino')?.h||0);} salva('endereco');G.toast('Não foi possível abrir a sala.',3);A.fade(0);}
    finally {S.ocupado=false;}
  }
  async function saiSala() {
    if(!sala.dentro||S.ocupado)return;S.ocupado=true;
    try {A.fade(1);await S.espera(400);sala.dentro=C.dentroSala=false;sala.group.visible=false;paredesSala(false);sala.restore?.();G.travelling=false;const p=destinoCasino();S.poeP(p[0],p[1],site('cassino')?.h||0);G.saveGame?.();A.fade(0);}
    finally {S.ocupado=false;}
  }
  C.entraSala=entraSala; C.saiSala=saiSala;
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
    }else{
      const p=destinoCasino();
      S.obj(p&&!P.vehicle&&Math.hypot(P.x-p[0],P.z-p[1])<5?'Entre na sala reservada no cassino':'Vá ao endereço indicado por Valter');
    }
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
  let saiu=false, relogio=0, retomado=false, iniciando=false;
  G.register({name:'convite',init(){
    const p=destinoCasino();
    if(p)G.Places.spots.push({
      x:p[0],z:p[1],r:3,label:'ENTRAR NA SALA RESERVADA',pri:2,
      on:()=>!sala.dentro&&!S.ocupado&&((C.fase==='endereco'&&G.Bodies.hero==='moreno')||!!S.sv.feito.m2),
      act:entraSala
    });
    G.Places.spots.push({x:sala.x,z:sala.z+2.45,y:sala.y,r:1.1,label:'SAIR DA SALA',
      pri:3,on:()=>sala.dentro&&!S.ocupado,act:saiSala});
  },update(dt){
    const P=jogador(), h=casa(); if(!P||!h?.K||!document.body.classList.contains('playing')) return;
    if(sono){
      if(S.est||Math.hypot(P.x-sono.Th.x,P.z-sono.Th.z)>65){
        sono.ator.semRosto();sono.Th.c.root.rotation.set(0,0,0,'XYZ');
        if(!S.est)sono.Th.some();sono=null;
      }else sono.dormir(dt);
    }
    if(!retomado)retoma();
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
