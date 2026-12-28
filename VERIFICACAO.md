# Verificação técnica — Solmar City

**Escopo:** lapidar o jogo atual para Android, mantendo o mapa existente. Battle Royale e alterações do menu de créditos ficam para outra etapa, conforme decisão do proprietário.

## Alterações verificadas

| Área | Alterações | Evidência de execução |
|---|---|---|
| Metrô e escadas rolantes | Testes de embarque, percurso, saída e colisões do passageiro. | 60 segundos de metrô sem perda do jogador; quatro escadas percorridas inteiras, com erro de piso zero. |
| Frota | Corrigida falta de lanchas disponíveis após ocupar o conjunto de veículos da marina. | Carro do aeroporto, triciclo, bicicleta e lancha: entrar, dirigir, sair e rótulo correto do botão. |
| Aviação | Limites da zona militar/aeroporto conferidos e corrigidos no terminal e estacionamento. | Testes de decolagem de dez tipos de aeronave; paraquedas: queda, abertura, giro e pouso, sem erro de altura ao aterrissar. |
| Pessoas | Catálogo compartilhado retargetado; corrida, poses contextuais e detalhes visuais para corpos diferentes. | 53 ações no catálogo para os três esqueletos-base testados; corrida de 8,2 m/s e desaceleração sem erro de piso. |
| Casa e shopping | Colisores móveis nas portas, tranca restrita ao dono e recorde no fliperama ao sair. | 5 portas da casa; seis pontos de móveis/paredes, passagem aberta sem bloqueio, piso sem desnível; Cobra, Arremesso e Contramão pagos e recordes salvos. |
| Física urbana | Postes, hidrantes, lixeiras, iluminação de rua e luminárias fixas; colisão mantida nos postes que não tombam. | 3.271 objetos de rua com colisores revistos; cinco tipos testados; jato após impacto, iluminação apagada e 65 luminárias de viela registradas. |
| Carros | Textura de rachadura, vidro lateral estilhaçado persistente e reparação. | Duas batidas de carro pelo motor de física; dano após afastar e voltar, restauração no reparo. |
| Piscinas | Abertura circular, revestimento interior, superfície vista de baixo, pose submersa e câmera. | 386 volumes registrados (248 profundos), entrada, mergulho, superfície e saída na piscina amostrada. |
| Mapa | OBBs em construções rotacionadas, parapeitos, física de lotes grandes e apoio em telhados acima de 60m. | 3.690 lotes, 146 variantes de 100 modelos, 184.683 formas compactadas, 15 zonas, 352 triângulos de rua/calçada amostrados, cinco telhados altos; auditoria passou. |
| Segredos existentes | Corrigidos dois coletáveis inacessível/desnivelado, sem alterar o mapa. | Dez sóis alcançáveis, recompensa total de $54.500, persistência e sem recompensa duplicada; São Bola Perdida com 46 bolas funcionais. |
| Interface | Mapa da mochila, escolha de destino do táxi, pular corrida e oficina. | Quatro fluxos de botão testados; cobrança única do táxi e oficina com reparo real. |

## Testes reproduzíveis

Os cenários de teste e instruções estão em [tests/README.md](tests/README.md). Foram utilizados testes de lógica e renderizações reais em Chromium/Three.js r147. O mapa foi auditado por amostragem representativa e inspeção das formas registradas, não por contato com todos os polígonos possíveis. Não confundir ausência de erros no conjunto testado com ausência garantida de bugs.

## Limites da edição

- As animações gratuitas compartilhadas foram ampliadas e testadas. Posturas de rifle, troca de arma e paraquedas mantêm a animação procedural existente; clipes completos de rifle, paraquedas, caminhada em todas as direções e coleta do chão não foram adquiridos.
- Não foram reativados módulos de modos e coordenadas do mapa antigo.
- A qualidade gráfica/desempenho no Samsung S24 Ultra requer verificação no aparelho físico.
