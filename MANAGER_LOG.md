# Diário do Gerente de Obra — SOLMAR CITY

## Rodada 0 — 03:55
Chefe Jaime, assumi a obra. Os dois peões acabaram de começar: o Agente 1 (pedestres, andar, otimização) e o Agente 2 (pôr do sol, água, roda-gigante, praia). Por enquanto os arquivos deles tão vazios — normal, é o começo. Vou passar de 10 em 10 minutos olhando print por print, e quem fizer coisa feia vai refazer.
# DIÁRIO DE OBRA — SOLMAR CITY (Gerente: Agente 3)

## Rodada 0 — 04:04 — Vistoria inicial
Chefe, cheguei na obra. Situação real:
- **Agente 1 (Estrategista — people.js/perf.js):** acabou de começar. people.js ainda é o "quebra-galho" do líder (Soldado + 18 pedestres), perf.js vazio. É exatamente o código que fez o boneco correr de costas e atravessar carro.
- **Agente 2 (Diretor de Arte — visuals.js/props.js):** também começando. Só tem uma foto de referência: céu lavado, areia cinza, minimapa vazio, tudo chapado. Nível "jogo de 2005". Inaceitável pro padrão do Jaime.
- **Líder:** mexendo em core.js (04:02), city/vehicles atualizados.

**Ordens dadas:**
- Agente 1: boneco tem que andar PRA FRENTE na direção do analógico (modelo do Soldado olha pra -Z, precisa girar 180°), sem patinar o pé, sem T-pose, transição suave parado→andar→correr, colisão sólida com carro (G.Veh.pushOut) e prédio, pedestre variado (Michelle/Xbot/readyplayer), resolução dinâmica que nunca cai abaixo de 0.75.
- Agente 2: pôr do sol dourado de verdade (sol baixo, céu laranja→roxo, contraste), areia quente e não cinza, mar com reflexo, pós-processamento (bloom leve, tonemapping ACES, vinheta), píer + roda-gigante + farol caprichados, palmeiras que pareçam palmeiras. Tudo com draw calls < 600.

**Veredito:** obra no zero. Próxima vistoria em ~10 min.

## Rodada 1 — 06:05 — Voltamos (depois da pausa de crédito)
Chefe, vistoria feita com render próprio (pôr do sol, Ultra, câmera de jogo + vista do píer).

- **Agente 2 (Arte):** evoluiu bem. Agora tem píer de madeira com guarda-corpo e postes de luz, roda-gigante no fim do píer, palmeiras, guarda-sóis, barquinhos no horizonte e o calçadão de Copacabana. MAS: o desenho de onda do calçadão tá 10x grande demais e parece uma zebra preta e branca gigante; a areia é um plano laranja liso, sem grão, sem faixa molhada; o brilho do sol lava a tela toda de laranja; as palmeiras são silhuetas pretas tipo pente. **Ordem:** diminuir a onda do calçadão pro tamanho real, textura de areia de verdade com faixa molhada e espuma na beira, controlar o bloom, palmeira com cor e luz atravessando, e tudo instanciado/fora do reflexo da água pra parar de travar no S24.
- **Agente 1 (Pessoas/Desempenho):** **REPROVADO.** O people.js dele está dando erro na inicialização → no jogo NÃO aparece o personagem nem pedestre nenhum. A rua tá vazia. Resolução dinâmica (perf.js) está escrita e decente (nunca cai abaixo de 0.75). **Ordem:** consertar o erro AGORA, provar com foto do boneco de costas andando pra frente e um calçadão com 30+ pessoas (o senhor pediu "entupido de NPC"). Nada de recurso novo antes disso.
- **Medição de desempenho:** o contador de draw calls está mentindo (mostra "1") porque o pós-processamento zera o contador. Mandei os dois arrumarem pra gente medir de verdade.
- **Pro líder:** prédios ainda são caixas com faixas de janela (sem lojas/térreo detalhado), nenhum carro na rua, e o letreiro "Bem-vindo a Solmar City" fica na tela pra sempre — tem que sumir em 3 s.

**Veredito:** Arte 6/10 (subindo). Pessoas 0/10 (quebrado). Próxima vistoria em ~10 min.

## Rodada 2 — 06:15
- **Agente 1 (Pessoas):** consertou! Agora o calçadão tá LOTADO de gente andando, o personagem aparece e anda pra frente, e já aparece o botão "ENTRAR NO CARRO" perto do carro. Isso é o que o senhor pediu. Problemas: metade da multidão é a mesma moça de calça amarela (exército de clones), todo mundo andando em duas filas certinhas, e a cena tá pesada (3 milhões de triângulos). **Ordem:** variar roupa/cor/altura/modelo, gente parando, conversando em grupinho, correndo; no máximo ~30 bonecos "caros" perto e o resto em versão leve; provar com foto de lado que o boneco não atravessa o carro e que carro derruba pedestre.
- **Agente 2 (Arte):** píer no pôr do sol bonito, com praia cheia de gente em silhueta, e a roda-gigante à noite com LED colorido ficou show. Problemas: areia ainda é um tapete laranja liso; à noite a lua faz uma sombra forte demais da roda-gigante no chão (parece holofote) e o mar fica cinza; céu do pôr do sol ainda meio lavado; a roda-gigante fica de lado pra quem olha da praia. **Ordem:** areia de verdade (grão, faixa molhada, espuma), lua fraca e azulada, mar azul-marinho refletindo as luzes, céu mais saturado, e girar a roda-gigante pra ficar de frente pra praia.
- **Líder:** já consertou o medidor (220 draw calls, ok), colocou trânsito com 56 carros + 26 estacionados em 4 draw calls e semáforo, e tirou o 404. Falta melhorar a fachada dos prédios (de dia ficam brancos chapados com faixas).

**Veredito:** Pessoas 6/10 (saiu do zero), Arte 7/10. Trânsito finalmente existe.

## Rodada 3 — 06:32
- **Agente 2 (Arte):** a roda-gigante agora fica DE FRENTE pra praia — a foto-cartão do jogo, aprovada. Areia ganhou grão e ondinhas de vento (antes era tapete liso), faixa molhada mais escura perto do mar. Farol à noite com feixe girando e ~300 pedras no costão. Mar noturno agora azul-marinho com brilho da lua. Ele entregou o trabalho e encerrou. Medição dele: 170-210 draw calls, ~2 milhões de triângulos por vista (a parte dele é ~350 mil).
  Pendências que ficaram: riscos pretos esquisitos na beira d'água (vem da malha do chão do líder, core.js), grama do morro do farol sem textura, espuma da beira-mar pouco visível.
- **Agente 1 (Pessoas):** colisão com carro APROVADA (foto de lado: o boneco para no para-choque, não atravessa). Multidão com menos clones. A foto do "carro atropelando" não mostrou atropelamento nenhum — mandei refazer, mais natação e pedestre parado com pose de verdade (não estátua).
- **Pro líder:** riscos pretos na água da beira (malha 25 m do chão em core.js cruzando a água), 2 milhões de triângulos ainda é muito pro celular — o chão de 7 km com 280×280 segmentos é dele.

**Veredito:** Arte 7.5/10 (entregue). Pessoas 7/10 (em andamento).

## Rodada 4 + FECHAMENTO — ~07:00
- **Agente 1 (Pessoas):** voltou pra rodada 4 e entregou. Acabou o "exército de fraque colorido": os homens agora usam roupa em tom casual (branco, bege, cinza, azul-marinho, oliva, jeans/cáqui), só ~25% de chapéu, o resto com cabelo curto. Mistura 50/50 mulher/homem, ninguém com roupa igual num raio de 15 m, gente indo e vindo nos dois sentidos. 30 pessoas detalhadas perto + 420 na multidão leve. Pedestre atropelado não fica mais debaixo do carro. Perna "correndo no lugar" contra o carro: ele provou que não acontece (vai pra idle).
  Ressalvas minhas: ainda vi moça de calça amarela/verde-limão na foto (heads.png / crowdcheck4.png), e na vista crowdcheck4 a multidão perto ficou MENOS cheia que a rodada anterior — o senhor quer entupido. E todo homem tem o mesmo corte de terno (é o único modelo que temos).
- **Agente 2 (Arte):** já tinha entregue na rodada 3.
- **Desempenho:** ~170-220 draw calls (ótimo, meta era <600), mas 2.0-2.8 milhões de triângulos por vista — pesado demais pro celular, maior culpado é o chão de 7 km e os prédios (líder) + palmeiras.

**Veredito final:** Arte 7.5/10, Pessoas 7.5/10, Trânsito/carros 5/10 (carros ainda quadradões), Prédios 5/10, Desempenho 6/10. Bem melhor que o build 1 ("péssimo"), mas ainda não é GTA 6. Lista dos 10 problemas maiores foi pro líder.
