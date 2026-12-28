# Solmar City no Android

O projeto Android contém apenas a atividade nativa e a configuração do build.
O Gradle copia `index.html`, `js/`, `lib/`, `models/`, `img/`, `audio/`, `video/` e `LICENCAS.txt` da raiz do jogo para os assets gerados do APK. A WebView carrega o jogo integralmente pelo endereço local `https://appassets.androidplatform.net/index.html`, incluindo JavaScript, modelos, imagens e áudio. Não há permissão de internet, armazenamento ou localização. A única permissão é VIBRATE, para manter o controle de vibração já existente no jogo.

## Compilar depois da verificação do jogo

- JDK 17, Android SDK 34 e Build Tools 34.0.0.
- Gradle 8.9 (AGP 8.5.2).
- O caminho do SDK deve estar configurado por `ANDROID_HOME` ou `local.properties` (não versionado).
- Na raiz deste projeto Android, execute:

```sh
gradle wrapper --gradle-version 8.9
./gradlew :app:assembleDebug
```

Saída: `app/build/outputs/apk/debug/app-debug.apk`.

## Verificação antes da entrega

Num Android com WebView atualizado e OpenGL ES 3.0, confira:

1. Instalação, inicialização offline e menu jogável em ambas as orientações de paisagem.
2. WebGL 2 e carregamento de modelos, texturas, fontes e áudio sem rede.
3. Controles multitoque, menu de configurações, mapa, inventário e volta nativa.
4. Minimizar, reabrir e restaurar progresso; confirmar que não há movimento ou áudio em segundo plano.
5. Jogo testado e comprovado por capturas. Não distribuir APK antes dessa etapa.

Referências primárias: [conteúdo local na WebView](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content) e [WebResourceResponse](https://developer.android.com/reference/android/webkit/WebResourceResponse).
