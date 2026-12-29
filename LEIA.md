# Cenas filmadas do Solmar City

Kit que gera `video/cap1.mp4`. Leia antes o `CONTINUA.md` da branch principal.

Precisa de: Python 3.11+, `pip install bpy opencv-python OpenEXR numpy scipy pillow`, ffmpeg. Os caminhos estão fixos em `/home/claude/cine` e `/home/claude/filme`; ajuste se mudar de lugar. As animações vêm da Universal Animation Library 1 e 2 (Quaternius, CC0), baixadas à parte: veja os caminhos em `ual.py`.

1. `roteiro.py`: falas, planos e tempos. `voz/falas/*.wav`: uma voz por fala.
2. `filme1.py`: movimento de cada plano. `gente.py`, `cena1.py`, `objetos.py`: pessoas, casa e objetos.
3. `bash tudo.sh`: desenha os quadros (umas 2h30 em 2 núcleos sem placa de vídeo; retoma de onde parou).
4. `filme/cap1_jogo.js` com `filma.js`: abertura filmada dentro do jogo.
5. `som1.py`: mistura o som. `refaz.sh`: suaviza, põe legendas e monta cada plano. `monta1.py`: junta tudo.
