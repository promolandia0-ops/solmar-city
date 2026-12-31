// ============================================================================
// SOLMAR CITY — compras28.js
// Shops sell what the sign says: shirts and trousers that change on the body, pizza and ice cream menus,
// dog food (a stray follows you for a minute), tools, a little speaker that plays, a laundry that washes.
// Loaded after shopping.js (wearable things) and before lojas25.js (the shops that sell them).
// ============================================================================
(function () {
  'use strict';
  const G = window.G, T = G.T, IT = G.Food.ITEMS, LK = G.Lojas.LOOK, OB = G.Obras28, CP = (G.Compras28 = {});
  const novo = (id, name, ico, price, look, o) => { IT[id] = { name, ico, price, kind: 'usar', hp: 0, ...o }; LK[id] = look; };
  // Persist outfits per protagonist. The old shared outfit belongs to Ravi on migration.
  let eq = {}; const visualKey = () => 'solmar_visual_' + ((G.Bodies && G.Bodies.hero) || 'moreno');
  const le = () => { try { const hero = (G.Bodies && G.Bodies.hero) || 'moreno'; const old = hero === 'moreno' ? localStorage.getItem('solmar_visual') : null; eq = JSON.parse(localStorage.getItem(visualKey()) || old || '{}'); } catch (e) { eq = {}; } return eq; }; le();
  CP.equipadas = () => Object.assign({}, le());
  // ---------------------------------------------------------------- clothes: only the bodies with a separate shirt and trousers can change
  CP.partes = () => { const c = G.Player && G.Player.c, o = {}; if (c && c.model) c.model.traverse((m) => { if (m.isMesh && m.name === 'novo_camisa') o.camisa = m; if (m.isMesh && m.name === 'novo_calca') o.calca = m; }); return o; };
  const serve = () => { const p = CP.partes(); return !!(p.camisa && p.calca); };
  const CAM = CP.camisas = { camBranca: ['Camiseta branca', '#ecebe4'], camPreta: ['Camiseta preta', '#1b1d21'], camVermelha: ['Camiseta vermelha', '#a92018'], camAzul: ['Camiseta azul', '#1d4a8c'], camVerde: ['Camiseta verde', '#2b6a45'], camAmarela: ['Camiseta amarela', '#dca92c'], camRosa: ['Camiseta rosa', '#d4738f'], camVinho: ['Camiseta vinho', '#571c28'] }, CAL = CP.calcas = { calJeans: ['Calça jeans', '#ffffff', '#3d5a80'], calPreta: ['Calça preta', '#43454a', '#26282c'], calCaqui: ['Calça cáqui', '#e8c18e', '#b9966a'], calCinza: ['Calça cinza', '#a9adb4', '#7d8288'] };
  const troca = (slot, id) => () => { if (!serve()) { G.toast('Não tem o seu tamanho', 2); return; } le(); eq[slot] = eq[slot] === id ? null : id; try { localStorage.setItem(visualKey(), JSON.stringify(eq)); } catch (e) {} CP.vestir(); };
  for (const id in CAM) novo(id, CAM[id][0], '👕', 45, [0, 0.36, 0.07, 0.34, CAM[id][1], CAM[id][1]], { usar: troca('camisa', id), serve }); for (const id in CAL) novo(id, CAL[id][0], '👖', 80, [0, 0.34, 0.09, 0.36, CAL[id][2], CAL[id][2]], { usar: troca('calca', id), serve });
  let de = null, anterior = '';
  // A prévia acompanha a seleção e a cesta sem gravar peças ainda não pagas.
  function prova(Q) {
    if (G.Convite?.fase !== 'roupa' || G.Bodies.hero !== 'moreno') {
      if (anterior) { anterior=''; CP.vestir(); }
      return;
    }
    const loja=G.Lojas, visual={...eq};
    let chave='';
    for(const id of [...loja.cart.l.map(it=>it.id),loja.prova]){
      const slot=CAM[id]?'camisa':CAL[id]?'calca':null;
      if(slot){visual[slot]=id;chave+=id;}
    }
    if(chave!==anterior){ CP.aplica(Q.c,visual); anterior=chave; }
  }
  CP.aplica = (c, visual) => { if (!c?.model) return; c.model.traverse(m => { if (!m.isMesh) return; const slot = m.name === 'novo_camisa' ? 'camisa' : m.name === 'novo_calca' ? 'calca' : null; if (!slot) return; if (!m.userData.meu) { m.userData.meu = 1; m.userData.cor0 = m.material.color.clone(); m.material = m.material.clone(); } const d = (slot === 'camisa' ? CAM : CAL)[visual[slot]]; if (d) m.material.color.set(d[1]).convertSRGBToLinear(); else m.material.color.copy(m.userData.cor0); }); };
  CP.vestir = () => { CP.aplica(G.Player.c, eq); de = G.Player.c; };
  // ---------------------------------------------------------------- food by the slice, by the scoop
  const com = (id, name, ico, price, hp, look) => { IT[id] = { name, ico, price, kind: 'food', hp }; if (look) LK[id] = look; };
  com('fatiaM', 'Fatia de mussarela', '🍕', 8, 22); com('fatiaC', 'Fatia de calabresa', '🍕', 9, 25); com('pizza', 'Pizza inteira', '🍕', 45, 100); com('casquinha', 'Casquinha', '🍦', 6, 14); com('copinho', 'Copinho com 2 bolas', '🍨', 10, 24); com('picole', 'Picolé', '🍡', 4, 9); com('milk', 'Milk-shake', '🥤', 14, 30);
  G.Food.MENUS.pizza = { title: 'Pizzaria', items: ['fatiaM', 'fatiaC', 'pizza', 'turbo', 'refri', 'agua'] }; G.Food.MENUS.sorvete = { title: 'Sorveteria', items: ['casquinha', 'copinho', 'picole', 'milk', 'agua'] };
  for (const [id, n] of [['sucoL', 'Suco de laranja'], ['sucoM', 'Suco de maracujá'], ['sucoA', 'Suco de abacaxi']]) IT[id] = { name: n, ico: '🍹', price: 7, kind: 'drink', stam: 0.7, hp: 9 }; G.Food.MENUS.suco = { title: 'Suco da Praça', items: ['sucoL', 'sucoM', 'sucoA', 'coxinha', 'agua'] };
  // ---------------------------------------------------------------- things of the backpack sold on a shelf
  const inv = (id, look) => { const I = G.Inv && G.Inv.ITEMS[id]; IT['inv_' + id] = { name: I ? I.name : id, ico: I ? I.ico : '🧰', price: I ? I.price : 250, kind: 'usar', inv: id, usar() {} }; LK['inv_' + id] = look; };
  inv('ferramentas', [0, 0.42, 0.24, 0.24, '#c8281e', '#22262b']); inv('kit', [0, 0.34, 0.24, 0.2, '#f4f4f0', '#d62d20']);
  // ---------------------------------------------------------------- a stray dog follows whoever feeds it, for a minute
  let cao = null; const caes = () => (G.peopleDebug && G.peopleDebug.dogs) || []; const chama = (seg) => { const Q = G.Player, B = G.Bodies; if (!B || !B.dogUpdate) return; if (cao) { cao.t = seg; G.toast('Ele quer mais!', 1.6); return; } const d = caes().find((x) => !x.own); if (!d) return G.toast('Os cachorros daqui já têm dono', 1.8); d.own = Q; d.x = Q.x - Math.sin(Q.h) * 5; d.z = Q.z - Math.cos(Q.h) * 5; d.h = Q.h; d.y = null; cao = { d, t: seg }; G.toast('Um cachorro da rua sentiu o cheiro e veio atrás de você', 2.6); };
  novo('racao', 'Ração', '🦴', 30, [0, 0.3, 0.46, 0.18, '#d98a1f', '#fff3d6'], { usar: () => chama(60) }); novo('petisco', 'Petisco de cachorro', '🥓', 12, [0, 0.2, 0.26, 0.08, '#2f8a5a', '#ffd84f'], { usar: () => chama(25) }); IT.racao.gasta = IT.petisco.gasta = 1;
  CP.cao = () => cao;
  // ---------------------------------------------------------------- the little speaker of the record shop
  let som = null; novo('caixinha', 'Caixinha de som Chiado', '📻', 95, [0, 0.3, 0.2, 0.14, '#2a1050', '#ff7ab8'], { usar: () => { if (!som) { som = new Audio('audio/rock.mp3'); som.loop = true; som.volume = 0.5; } if (som.paused) { const p = som.play(); if (p && p.catch) p.catch(() => {}); G.toast('📻 Chiado no volume · use de novo para parar', 2.2); } else som.pause(); CP.tocando = !som.paused; } }); CP.som = () => som;
  // ---------------------------------------------------------------- laundry: 20 seconds in the drum
  let lav = null; CP.lavar = (x, y, z, h) => { if (lav) return G.toast('A máquina está girando…', 1.4); if ((G.money || 0) < 10) return G.toast('A ficha custa $10', 1.6); G.addMoney(-10); G.sfx.play('cash'); const g = new T.Group(); const m = new T.Mesh(new T.RingGeometry(0.05, 0.19, 20, 1), new T.MeshStandardMaterial({ color: '#8fc4e0', roughness: 0.3, side: T.DoubleSide })); g.add(m); for (let i = 0; i < 4; i++) { const b = new T.Mesh(new T.BoxGeometry(0.12, 0.07, 0.02), new T.MeshStandardMaterial({ color: ['#c8402e', '#f2f0ea', '#2f6fb0', '#e0b84a'][i] })); b.position.set(Math.cos(i * 1.57) * 0.1, Math.sin(i * 1.57) * 0.1, 0.01); g.add(b); } g.position.set(x, y, z); g.rotation.y = h; G.scene.add(g); lav = { g, t: 20 }; const A = G.AC; if (A && G.sfxOut) { const o = A.createOscillator(), v = A.createGain(), f = A.createOscillator(), k = A.createGain(); o.type = 'sawtooth'; o.frequency.value = 58; f.frequency.value = 2.2; k.gain.value = 0.02; v.gain.value = 0.03; f.connect(k); k.connect(v.gain); o.connect(v); v.connect(G.sfxOut); o.start(); f.start(); lav.fim = () => { o.stop(); f.stop(); v.disconnect(); }; } G.toast('Roupa no tambor: 20 segundos', 2); };
  CP.lavando = () => lav;
  G.register({ name: 'compras28', update(dt) { const Q = G.Player; if (!Q) return; if (Q.c && Q.c !== de && Q.c.model) { le(); CP.vestir(); anterior=''; } prova(Q);
    if (cao) { cao.t -= dt; const d = cao.d; if (d.own !== Q || cao.t <= 0 || Q.vehicle || G.sub) { if (d.own === Q) G.Bodies.dogOff(d); cao = null; } else { G.Bodies.dogUpdate(d, dt, true); d.leash.visible = false; } }
    if (lav) { lav.t -= dt; lav.g.children[0].parent.rotation.z -= dt * 7; if (lav.t <= 0) { if (lav.fim) lav.fim(); G.scene.remove(lav.g); lav = null; G.Health && G.Health.heal(10); const lim = (G.wanted || 0) === 1 && G.clearWanted; if (lim) G.clearWanted(); G.toast(lim ? 'Roupa limpa: ninguém mais reconhece você' : 'Roupa limpa e cheirosa · +10 de vida', 2.8); } } } });
})();
