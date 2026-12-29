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

## Para quem for ajudar no código

- Trabalhe em uma branch separada; não envie direto para a `main`.
- Não remova `video/abertura.mp4`, a pasta `audio/`, `Filme.java` nem a permissão de `video/` em `LocalGameClient.java`: sem isso a abertura some.
- Modo história: entregue primeiro o texto. Para cada missão: onde começa, quem aparece, falas em ordem, objetivos, como falha, recompensa, nível mínimo e o ângulo da câmera em palavras.
- Nada de nomes, marcas, músicas ou arquivos de outros jogos.
