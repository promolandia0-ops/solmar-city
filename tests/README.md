# Testes do Solmar City

Cenários reproduzíveis em Chromium, usando o jogo e suas APIs reais. Os testes são separados do APK e não alteram o mundo salvo do jogador: cada execução usa um navegador temporário e um servidor HTTP local.

- Node.js 18+ para os testes unitários de colisão.
- Python 3 com Playwright e Chromium para os cenários integrados (`python3 -m pip install playwright` e `python3 -m playwright install chromium`). Se já houver Chromium, defina `CHROMIUM_PATH` com o caminho do executável.
- No diretório raiz: `node tests/pool-pack-unit.js`, `node tests/large-lot-stream-node.cjs`, `node tests/tall-roof-node.cjs`.
- Cenário de lógica: `NOGL=1 python3 tests/smoke.py tests/world-audit.js`.
- Cenário visual: `NOGL=0 python3 tests/smoke.py tests/home-arcade.js`. As capturas saem em `tests/output/`.
- Execute um cenário por vez. `NOGL=1` substitui apenas o renderizador para testar lógica/colisões; não prova a qualidade visual. `NOGL=0` usa WebGL real no Chromium via SwiftShader. Isso não mede o desempenho do Samsung S24 Ultra.
- `BOOT`, `STEPS` e `ERROR_COUNT` são impressos no terminal. Verifique também os campos de resultado dentro de `STEPS`: contagem zero de erros JavaScript não significa que todos os resultados lógicos passaram.
