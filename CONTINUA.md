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
- Capítulo 1 pronto até a chegada ao posto. A próxima missão começa na conversa com Dênis: o texto vem do Jaime.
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

## Andamento (29/12)
- No GitHub: versão 3.0. Saindo como 3.1, com o Claude que fez as cenas: rosto e voz do Ravi refeitos na cena do capítulo 1, chave e papel nas mãos, sons novos de armas, carros, drift, portas, queda e explosão. Mexe em `js/som.js`, `game.js`, `people.js`, `carjack.js`, `historia.js`, `flora.js`, `audio/` e `video/cap1.mp4`: não editar esses arquivos até a 3.1 subir.
- Próxima: Missão 1, "O Malote" (roteiro do Jaime, com falas no carro, cena no posto, cena no Cassino Dourado, recompensa de $600 e correção do GPS).
