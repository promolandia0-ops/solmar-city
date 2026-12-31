// Cassino Dourado. Coordinates are relative to the existing lot.
(function(){
  'use strict';
  const G=window.G,T=G.T;
  const suits=['♠','♥','♣','♦'];
  function baralho(){
    const cards=suits.flatMap(suit=>Array.from({length:13},(_,i)=>({suit,rank:i+2})));
    for(let i=cards.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [cards[i],cards[j]]=[cards[j],cards[i]];
    }
    return cards;
  }
  const comparar=(a,b)=>a.reduce((r,n,i)=>r||n-(b[i]||0),0);
  function poker5(cards){
    const counts=new Map();
    for(const {rank} of cards)counts.set(rank,(counts.get(rank)||0)+1);
    const groups=[...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0]);
    const ranks=[...counts.keys()].sort((a,b)=>b-a);
    const flush=cards.every(c=>c.suit===cards[0].suit);
    const straight=ranks.length===5&&(ranks[0]-ranks[4]===4?ranks[0]:ranks.join(',')==='14,5,4,3,2'?5:0);
    if(straight&&flush)return [8,straight];
    if(groups[0][1]===4)return [7,...groups.map(g=>g[0])];
    if(groups[0][1]===3&&groups[1][1]===2)return [6,...groups.map(g=>g[0])];
    if(flush)return [5,...ranks];
    if(straight)return [4,straight];
    const category=groups[0][1]===3?3:groups[1][1]===2?2:groups[0][1]===2?1:0;
    return [category,...groups.map(g=>g[0])];
  }
  function poker7(cards){
    let best=[-1];
    for(let a=0;a<cards.length-1;a++)for(let b=a+1;b<cards.length;b++){
      const score=poker5(cards.filter((_,i)=>i!==a&&i!==b));
      if(comparar(score,best)>0)best=score;
    }
    return best;
  }
  const nomes=['Carta alta','Um par','Dois pares','Trinca','Sequência','Flush','Full house','Quadra','Straight flush'];
  function pontos(cards){
    const total=cards.reduce((n,c)=>n+(c.rank===14?1:Math.min(c.rank,10)),0);
    const ases=cards.filter(c=>c.rank===14).length;
    return ases&&total+10<=21?total+10:total;
  }
  function placa(gr,texto,x,y,z,w,h,cor='#ffe2a2'){
    const canvas=G.cv(1024,256),ctx=canvas.getContext('2d');
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 115px Georgia';
    ctx.shadowColor=cor;ctx.shadowBlur=18;ctx.fillStyle=cor;ctx.fillText(texto,512,130,966);
    const tex=new T.CanvasTexture(canvas);tex.encoding=T.sRGBEncoding;
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
    mesh.position.set(x,y,z);gr.add(mesh);
  }
  function monta(lot){
    const {x,z,y,a}=lot,cos=Math.cos(a),sin=Math.sin(a);
    const mundo=(u,v)=>({x:x+u*cos+v*sin,z:z-u*sin+v*cos});
    const local=p=>({x:(p.x-x)*cos-(p.z-z)*sin,z:(p.x-x)*sin+(p.z-z)*cos});
    const entrada=G.Portas.correr({...mundo(0,-10.25),y,h:a,w:6,hh:3.35,R:2.8});
    const porta=G.Portas.add({...mundo(0,-43),y,h:a,w:1.61,hh:2.65,cor:'#5d3041',nome:'Sala reservada'});
    const acesso=mundo(28.4,-40.9), fundos=mundo(0,-41.3);
    // Keep this barrier active independently of the streamed decorative mesh.
    const paredeTraseira=mundo(0,-38.725);
    G.addBox(paredeTraseira.x,paredeTraseira.z,27,.275,a,y+7,true,y);
    G.Cassino={mundo,local,y,porta,entrada,acesso,fundos};
    const gr=new T.Group();gr.position.set(x,y,z);gr.rotation.y=a;G.scene.add(gr);
    placa(gr,'CASSINO',0,14.5,-12.55,14,3.4);
    placa(gr,'D O U R A D O',0,5.36,1.25,12,1.9,'#90eeff');
    // One repeat texture across the gaming floor.
    const tile=G.cv(128,128), ctx=tile.getContext('2d');
    ctx.fillStyle='#321d37';ctx.fillRect(0,0,128,128);
    ctx.strokeStyle='#704657';ctx.lineWidth=2;
    for(const [u,v] of [[32,32],[96,96]]){
      ctx.beginPath();ctx.ellipse(u,v,20,10,Math.PI/4,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.ellipse(u,v,20,10,-Math.PI/4,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle='#a17b55';ctx.fillRect(u-2,v-2,4,4);
    }
    const mapa=new T.CanvasTexture(tile);
    mapa.encoding=T.sRGBEncoding;mapa.wrapS=mapa.wrapT=T.RepeatWrapping;mapa.repeat.set(21,11);
    const tapete=new T.Mesh(new T.PlaneGeometry(52.45,27.8),
      new T.MeshStandardMaterial({map:mapa,roughness:1}));
    tapete.rotation.x=-Math.PI/2;tapete.position.set(0,.019,-24.48);tapete.receiveShadow=true;gr.add(tapete);
    placa(gr,'BAR DOURADO',0,3.44,-38,8,1.07);
    placa(gr,'SALA RESERVADA',0,2.98,-42.73,3.2,.68);
    placa(gr,'TEXAS HOLD’EM',-12,3.04,-19,5.8,1);
    placa(gr,'BLACKJACK',12,3.04,-19,5.8,1);
    placa(gr,'ACESSO AOS FUNDOS  ›',28.4,1.8,-11,5,.75);
    for(const [u,v,h,c] of [[0,-9,3.8,0xffba79],[-11,-21,3.7,0xffdfb1],[11,-21,3.7,0xffdfb1],[0,-34,5,0xc7b5ff],[-12,-36,4,0xffb08a],[12,-36,4,0xffb08a],[0,-48,3.6,0xffce98]]){
      const luz=new T.PointLight(c,2.1,25);
      luz.position.set(u,h,v);gr.add(luz);
    }
    for(const [u,nome] of [[-12,'Texas Hold’em'],[12,'Blackjack']]){
      G.Places.spots.push({...mundo(u,-16.7),y,r:1.55,label:'JOGAR '+nome.toUpperCase(),
        on:()=>!G.Ato?.cena,act:()=>mesa(nome)});
    }
  }
  const apostaBlackjack=10;
  function mesa(nome){
    if(document.querySelector('#mesaDourado[open]'))return;
    const dlg=document.createElement('dialog');
    dlg.id='mesaDourado';
    dlg.style.cssText='box-sizing:border-box;width:min(94vw,640px);color:#f9ead0;background:#162b2c;border:2px solid #c29553;border-radius:18px;padding:clamp(12px,3vw,30px);font:16px system-ui;max-height:92dvh;overflow:auto';
    document.body.append(dlg);
    const estavaPausado=G.paused;
    G.paused=true;
    dlg.addEventListener('close',()=>{
      G.paused=estavaPausado;dlg.remove();
    });
    dlg.showModal();
    const bloco=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;dlg.append(el);return el;};
    function botao(text,act){
      const b=bloco('button',text);
      b.style.cssText='padding:10px 14px;margin:4px;color:#23192a;background:#f4d49d;border:0;border-radius:8px;font:600 15px system-ui';
      b.onclick=act;
    }
    const carta=c=>(['J','Q','K','A'][c.rank-11]||c.rank)+c.suit;
    function cartas(label,cards,ocultas=0){
      const row=bloco('div',label+'  ');
      row.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:10px 0';
      for(const c of [...cards,...Array(ocultas).fill(null)]){
        const item=document.createElement('span');
        item.textContent=c?carta(c):'◆';
        item.style.cssText='padding:6px;border-radius:4px;background:#fcf4e2;color:'+ (c&&['♥','♦'].includes(c.suit)?'#a71d39':'#242148');
        row.append(item);
      }
    }
    let deck,jogador,banca,mural,rodada,resultado='',pote=0,apostado=0,igualar=0;
    let pagoBlackjack=0;
    const fichas={jogador:Math.floor(G.money||0),banca:100};
    function coloca(quem,valor){
      const pago=Math.min(valor,fichas[quem]);
      fichas[quem]-=pago;pote+=pago;
      if(pago&&quem==='jogador')G.addMoney(-pago);
      return pago;
    }
    function encerra(cmp,texto){
      const recebido=cmp>0?pote:cmp===0?Math.floor(pote/2):0;
      if(recebido)G.addMoney(recebido);
      if(cmp>0)fichas.jogador+=pote;
      else if(cmp<0)fichas.banca+=pote;
      else{fichas.jogador+=Math.floor(pote/2);fichas.banca+=Math.ceil(pote/2);}
      resultado=texto;pote=0;
    }
    const holdem=nome==='Texas Hold’em';
    function sacar(){return deck.pop();}
    function nova(){
      fichas.jogador=Math.floor(G.money||0);fichas.banca=100;
      if(fichas.jogador<(holdem?2:apostaBlackjack)){
        resultado='Saldo insuficiente para abrir uma mão.';desenha();return;
      }
      if(!holdem){G.addMoney(-apostaBlackjack);pagoBlackjack=apostaBlackjack;}
      deck=baralho();jogador=[sacar(),sacar()];banca=[sacar(),sacar()];
      mural=[];rodada=0;resultado='';pote=0;
      if(holdem){
        apostado=coloca('jogador',1);igualar=coloca('banca',2)-apostado;
      }
      if(!holdem&&(pontos(jogador)===21||pontos(banca)===21)){
        if(pontos(jogador)===pontos(banca))liquidaBlackjack('Empate. Ambos fizeram blackjack.',1);
        else if(pontos(jogador)===21)liquidaBlackjack('Blackjack! Pagamento de 3 para 2.',2.5);
        else liquidaBlackjack('A banca fez blackjack.',0);
      }
      desenha();
    }
    function avanca(){
      sacar();mural.push(sacar());
      if(rodada===0)mural.push(sacar(),sacar());
      rodada++;
    }
    function fechaPoker(){
        const p=poker7([...jogador,...mural]), b=poker7([...banca,...mural]), cmp=comparar(p,b);
        encerra(cmp,(cmp>0?'Você ganhou':cmp<0?'O adversário ganhou':'Empate')+' · '+nomes[p[0]]+' × '+nomes[b[0]]);
    }
    function jogaPoker(aumenta){
      if(igualar){coloca('jogador',igualar);igualar=0;}
      if(aumenta){
        const valor=Math.min(rodada<2?2:4,fichas.jogador,fichas.banca);
        coloca('jogador',valor);
        const temPar=[...banca,...mural].some((c,i,cartas)=>cartas.slice(i+1).some(other=>other.rank===c.rank));
        if(!temPar&&Math.random()<.24){encerra(1,'O adversário desistiu.');desenha();return;}
        coloca('banca',valor);
      }
      if(rodada<3)avanca();
      else fechaPoker();
      desenha();
    }
    function liquidaBlackjack(texto,multiplicador){
      const retorno=pagoBlackjack*multiplicador;
      pagoBlackjack=0;
      if(retorno)G.addMoney(retorno);
      resultado=texto;
    }
    function parar(){
      while(pontos(banca)<17)banca.push(sacar());
      const a=pontos(jogador),b=pontos(banca);
      if(b>21||a>b)liquidaBlackjack('Você ganhou.',2);
      else if(a===b)liquidaBlackjack('Empate.',1);
      else liquidaBlackjack('A banca ganhou.',0);
      desenha();
    }
    function desenha(){
      dlg.replaceChildren();
      bloco('h2',nome);
      bloco('p',holdem?'Blinds de $1 e $2. Um aumento por rodada. A melhor mão de cinco cartas vence.':'Aposta de $10. A banca compra até 16 e para em qualquer 17.');
      bloco('p','Saldo · $'+G.money+(holdem?'　 Pote · $'+pote:''));
      if(!jogador||G.money<(holdem?2:apostaBlackjack)&&resultado.startsWith('Saldo insuficiente')){
        bloco('p',resultado);botao('Sair da mesa',()=>dlg.close());return;
      }
      if(holdem)cartas('Mesa',mural,5-mural.length);
      cartas('Você'+(holdem?'':' · '+pontos(jogador)),jogador);
      cartas(holdem?'Adversário':'Banca',resultado?banca:holdem?[]:banca.slice(0,1),resultado?0:holdem?2:1);
      if(resultado){bloco('p',resultado);botao('Nova mão',nova);}
      else if(holdem){
        botao(igualar?'Pagar '+igualar:rodada===3?'Mesa e revelar':'Mesa',()=>jogaPoker(false));
        if(fichas.jogador>igualar&&fichas.banca)botao(igualar?'Pagar e aumentar': 'Apostar',()=>jogaPoker(true));
        botao('Desistir',()=>{encerra(-1,'Você desistiu da mão.');desenha();});
      }else{
        botao('Comprar',()=>{jogador.push(sacar());if(pontos(jogador)>21){liquidaBlackjack('Você estourou.',0);desenha();}else if(pontos(jogador)===21)parar();else desenha();});
        botao('Parar',parar);
      }
      botao('Sair da mesa',()=>dlg.close());
    }
    nova();
  }
  G.register({name:'cassino',init(){ const lot=G.Sites.casino?.[0]; if(lot)monta(lot); }});
})();
