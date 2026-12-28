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
