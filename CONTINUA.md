# CONTINUA — leia isto primeiro (para qualquer Claude ou pessoa que assumir o projeto)

Dono: Jaime. Fala português do Brasil, usa o celular (S24 Ultra). Respostas curtas, em português, sem enrolar e sempre honestas.

## O que ele já decidiu (vale sempre)
- Jogo de mundo aberto 3D no celular, realista. Nada de visual em blocos.
- Nada de nomes, marcas, personagens, músicas ou arquivos de outros jogos, nem marcas reais.
- Só material de licença livre, com crédito em `LICENCAS.txt`.
- Nada falso: botão, loja ou porta que aparece tem que funcionar.
- APK só quando estiver conferido. Dizer claramente o que foi testado e o que não foi. Nunca foi testado num celular de verdade por aqui.
- Terminou uma versão: subir para o GitHub.
- Empresa na vinheta: "J Games". Confirmar se o nome está livre antes de lançar.
- Antes de lançar: tirar o painel Admin escondido e assinar o app para a loja.

## História
- Ravi: irmão mais velho, sério, responsável, "casca grossa". Corpo `moreno`, camiseta clara. Tem carro próprio (sedã vinho, tipo 11, `#7a1a22`), o mesmo em todas as missões, na garagem de casa.
- Theo: irmão mais novo, impulsivo, engraçado. Corpo `branco`, camiseta azul-marinho. Não tem carro.
- Moram na casa da Rua das Palmeiras. Dênis (corpo `m08`) espera no posto.
- Capítulo 1 jogável até a entrega do malote no cassino. A próxima missão vem do texto do Jaime.
- Ele escreve o texto e as falas; quem programa não inventa a história.

## Vozes fixas (ElevenLabs, modelo eleven_v4): nunca trocar
- Ravi: "Ale - Calmo Natural", `NfqyRtOOBI0WU2eWOcPj` (aprovada em 29/12; a voz grave antiga foi reprovada, não usar)
- Theo: "Thiago – Charismatic and Upbeat", `Xe4F5v1n6BCIxcAlTJww`
- Música das cenas: samba-rap malandro, 88 BPM (cavaquinho, cuíca, pandeiro, baixo). Ele aprovou essa.

## Onde fica cada coisa
- `js/historia.js`: missões, companheiro que anda junto, objetivos, tela de tentar de novo, porta da casa.
- `js/carjack.js`: entrar e sair de carro, inclusive porta do passageiro (`G.carjack.api`).
- `video/`: abertura e cenas. Quem toca é o Android (`Filme.java`, `SolmarApp.cena`); no navegador, o próprio HTML.
- Branch `cenas`: tudo que gera a cena filmada (Blender por Python). Leia o `LEIA.md` de lá.
- Cada módulo do jogo se registra com `G.register({name, init, update})`. Frente = (sen h, cos h).

## Para dois trabalharem ao mesmo tempo
- Um faz cenas (branch `cenas` e `video/`), o outro faz missões (`js/historia.js` e módulos novos). Cada um na sua branch.
- Antes de começar: `git pull`. Não mexer no mesmo arquivo ao mesmo tempo.
- Quem fecha a versão atualiza este arquivo e o `README.md`.

## Cenas ao vivo e missões
- `js/ato.js` é o motor das cenas dentro do jogo: `Ator` (anda, olha, fala, gesto, pega com IK), `Cena` (roteiro com await, câmeras `close`, `ombro`, `linha`, pular com dois toques), porta-malas, malote.
- `js/malote.js` é a missão 1. Use como modelo para as próximas.
- Fala nova: gravar no ElevenLabs com texto falado ("cê", "né", "ó"), nunca texto certinho; ele reclamou de voz de robô. Cada fala fica num arquivo e em `js/falas1.js` (quem, legenda, segundos, boca, pedaços da legenda).
- Dênis: "Skyo", `V9QLLznpf4rtWyni7MKo`, corpo `m08` com camisa verde. Valter: "Gabriel Vianna", `uqmvbbpyQT8iFXucYYTT`, corpo `terno1`.
- No APK, `build.sh` precisa copiar `audio/voz` e `models/rostos.js`.

## Andamento (29/12, noite)
- No GitHub: versão 3.1.5 (casa dos irmãos, porta única; 3.1.4: salvamento, piscadas, acessos; ver README), com a missão "O Malote", GPS, sons novos e a voz nova do Ravi também no filme do capítulo 1.
- Ele relatou o jogo todo sem som uma vez na 3.1; voltou ao reabrir. Causa não encontrada aqui; a 3.1.1 tem uma guarda que religa o áudio.
- 30/12: ele reclamou de travar e esquentar no S24 Ultra. A 3.1.2 corta a carga, mas nunca foi medida num celular. Se ainda esquentar: pedir o print de Configurações > Teste de desempenho.
- Antes de pôr coisa nova no mapa: `InstancedMesh` com `frustumCulled = false` é desenhado inteiro sempre. Dar corte por distância.
- Próxima: refazer a imagem do filme do capítulo 1 (`video/cap1.mp4`). Ele reprovou: rosto deformando, braços duros, sem gesto. Vale considerar fazer com `js/ato.js`, que não custa render.
