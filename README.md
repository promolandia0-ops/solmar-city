# Solmar City

Jogo 3D de mundo aberto com Three.js r147, desenvolvido para Android em tela horizontal.

## Projeto

- `index.html`, `js/`, `lib/`: jogo e motor.
- `models/`, `audio/`, `img/`, `video/`: recursos locais do jogo.
- `android/`: aplicativo Android que inclui o jogo completo e funciona offline.
- `tests/`: cenários de verificação da física, interface e animações.
- [VERIFICACAO.md](VERIFICACAO.md): escopo e resultados dos testes.

## Compilar o APK de teste

Com JDK 17 e Android SDK 34 instalados:

```sh
cd android
./gradlew :app:assembleDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk` na raiz deste repositório.

Este é um build de testes. Para distribuição comercial, prepare posteriormente a assinatura de lançamento e a revisão dos avisos e créditos. Os recursos já fornecidos mantêm os avisos de [LICENCAS.txt](LICENCAS.txt).

## Versão 2.9

- HUD, configurações, GPS e mapa novos; controles personalizáveis; admin escondido (7 toques na palavra CONFIGURAÇÕES).
- Água refeita (`js/agua29.js`, `js/ocean.js`): mar, lagos e piscinas transparentes, luz no fundo, ondulações, chuva, corpo molhado e pegadas.
- Jet ski e lancha novos (`js/nautica29.js`): física de onda, piloto animado, espirro e rastro.
- Lago da Zona Sul e pesca (`js/lago29.js`, `js/pesca29.js`), níveis provisórios (`js/nivel29.js`), combustível, mangueira, galão e fogo (`js/gas29.js`).
- Aeronaves mais rápidas; blindagem por tipo de veículo (`ARM` em `js/vdamage.js`).
- Logo novo no ícone, no menu e no fim do filme de abertura.

### 2.9.1

- O filme de abertura (vinheta J Games + filme) agora é tocado pelo próprio Android, por cima do jogo (`Filme.java`), e não depende do carregamento da página. No navegador continua no `index.html` (`VIN`).
- Sons novos de batida e de derrapagem (`audio/*.ogg`, usados em `js/som.js`; licenças em `LICENCAS.txt`).

### 2.9.2

- Renascer no hospital não fica mais em tela preta (`travel(..., direto)` em `js/game.js`).
- Viagem rápida removida: o mapa só marca rota.
- Cheats (`js/cheats29.js`): botão C no mapa. Códigos: GRANA, VIDA, LIMPO, SUPER, MUSCLE, JIPE, TANQUE, HELI, GUERRA.

### 2.9.3

- Velocidade do relógio em Configurações > Jogo: Rápido (7 min das 6h às 18h), Médio (14) e Realista (25, padrão).

## Versão 3.0 — Modo História, capítulo 1

"A primeira oportunidade": cena filmada na casa da Rua das Palmeiras, com vozes, legendas e música, e depois a missão.

- Como começa: botão HISTÓRIA no menu ou a estrela no mapa, na porta de casa. Dois toques pulam a cena.
- Objetivos: entrar no carro com Theo e ir ao posto encontrar Dênis. Falha se o carro for destruído, se Ravi apagar ou se Theo ficar para trás; dá para tentar de novo sem ver a cena outra vez.
- O carro do Ravi (sedã vinho) é dele em todas as missões e fica sempre na garagem de casa.
- Theo segue a pé, abre a porta do passageiro, senta e fecha; na descida faz o caminho contrário.
- A porta da frente da casa abre e fecha sozinha quando alguém chega perto.
- Arquivos: `js/historia.js` (missão), `js/carjack.js` (porta do passageiro), `video/cap1.mp4` (cena), `Filme.java` (`SolmarApp.cena`).

## Para quem for ajudar no código

- Trabalhe em uma branch separada; não envie direto para a `main`.
- Não remova `video/abertura.mp4`, `video/cap1.mp4`, a pasta `audio/`, `Filme.java` nem a permissão de `video/` em `LocalGameClient.java`: sem isso a abertura some.
- Modo história: entregue primeiro o texto. Para cada missão: onde começa, quem aparece, falas em ordem, objetivos, como falha, recompensa, nível mínimo e o ângulo da câmera em palavras.
- Nada de nomes, marcas, músicas ou arquivos de outros jogos.

## Versão 3.1 — Missão 1, "O Malote"

- Missão jogável do capítulo 1 (`js/malote.js`): casa → Posto Leste → Cassino Dourado, com conversa no carro ao longo do caminho, ponto de volta no posto, recompensa de $600 e 80 XP uma única vez.
- Duas cenas ao vivo, dentro do jogo (`js/ato.js`): rosto que fala, olhar, gestos, mãos que alcançam, porta-malas que abre, malote com lacre, envelopes. Dois toques pulam a cena.
- Rostos: `models/rostos.js` (11 formas por personagem). Falas e legendas: `js/falas1.js` e `audio/voz/`.
- GPS refeito (`js/gps.js`): segue as ruas, recalcula ao errar, mostra a próxima curva.
- Sons novos de armas, carros, pneus, portas, queda e explosão (`js/som.js`).

### 3.1.1

- Cena do capítulo 1 com a voz nova do Ravi e a abertura sem as árvores piscando.
- Guarda do som (`G.somGuarda`, em `js/game.js`): se o celular cortar o áudio, o jogo religa sozinho.

### 3.1.2 — mais leve

- Trava de 60 quadros por segundo (tela em 60 Hz no Android e `loop` em `js/game.js`): antes, numa tela de 120 Hz, o jogo trabalhava o dobro.
- Calor: `SolmarApp.calor()` lê o sensor do Android e `js/perf.js` baixa a qualidade antes de o celular engasgar; muito quente, passa a 30 quadros.
- Lanchas com corte por distância (`arruma` em `js/frota.js`): eram 609 mil triângulos por quadro, mesmo longe do mar.
- Interiores das casas não são montados enquanto o jogador passa de carro; efeitos das cenas são preparados com a tela preta.
- Da versão enviada pelo Jaime em 30/12: carros e árvores não somem à vista, socorrista com as mãos no lugar certo, volta para casa com o Theo no fim da missão 1. O carro anda depois dessa volta.

### 3.1.5 — casa do Ravi e do Theo

- **Fachada e quintal** em arquivo próprio, `js/casairmaos.js`: pintura gasta e descascando, umidade, rachaduras pequenas, grades, muro inacabado, quintal de terra, lixeira tombada, pneus e varal. As paredes e o chão são pintados em canvas; o resto é um kit só de `obra.js`. Saíram as floreiras, as flores e a decoração.
- **Interior** (`pobre` em `js/lugares.js`, `I.casa` em `js/interiores.js`): reboco manchado, cimento queimado, sofá remendado, eletrodomésticos simples. Sofá, TV, cama, cofre e pontos das missões ficaram no mesmo lugar.
- **Uma porta só**: a segunda folha (`js/historia.js`) saiu. A folha de `G.Portas` abre para o lado de quem chega, fecha sozinha e bloqueia quando fechada; o Theo usa a maçaneta dela.
- **Letreiros**: na 3.1.4 a correção das piscadas empurrava o painel escuro para a frente do texto (lojas e postos). `G.desempata` agora respeita sempre a ordem original em profundidade (`p0`), e `G.desempataJuntos` dá a vez ao letreiro em caso de empate. Conferidos cerca de 10 mil pedaços de textura da cidade contra a 3.1.3.
- **Colisão do quintal**: os sólidos da casa ficavam na origem do mapa; agora acompanham a casa (muro, postes, cadeiras, tambor).
- **Câmera**: com arma na mão, o deslocamento lateral some enquanto a parede ficaria entre a câmera e o personagem (`applyAimCam` em `js/combat.js`).

### 3.1.4 — salvamento, piscadas e acessos de carro

- **Salvamento**: o menu sabe em que ponto da história o jogador parou (`parou`/`retoma` em `js/historia.js`). O progresso inteiro também é guardado pelo Android em arquivo (`guarda`/`guardado` em `Filme.java`, `G.espelha` em `js/save.js`) e volta na abertura (primeiro script de `index.html`).
- **Piscadas**, causas e correções:
  - faces coladas no mesmo plano dentro de um modelo: `G.desempata` (`js/core.js`), aplicado nos geradores de lojas, casas, postos, interiores, metrô, porto e quarteirões distantes; entre modelos do mesmo prédio, `G.desempataJuntos`;
  - linhas desenhadas pelo shader das fachadas (tijolo, caixilho, telha, janelas refletidas) sem filtro: funções `fx`, `cx`, `sm` em `js/obra.js`;
  - relevo do calçamento calculado por derivada de pixel (`js/visuals.js`);
  - grade da sombra que girava com o sol a cada quadro (`G.coreUpdate`);
  - corte de detalhes que mudava ao girar a câmera (`parte` e `corte` em `js/perf.js`);
  - plano próximo da câmera fixo em 40 cm (`G.ajustaPerto`); suavização de bordas desligada no nível 1 de desempenho.
- **Acessos**: meio-fio rebaixado na frente de todo portão de carro (`acessos`, `rebaixa` em `js/world.js`), rampas até o asfalto e laterais inclinadas nos postos e oficinas (`entradas`, `lateral` em `js/cidade.js`).
