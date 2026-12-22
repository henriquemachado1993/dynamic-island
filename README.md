# Ilha

Dynamic Island para Windows, feita com Tauri.

## Rodar

    npm install
    npm run dev                        # desenvolvimento
    npm run tauri build -- --no-bundle # gera src-tauri\target\release\ilha.exe
    npm run build                      # gera o instalador (NSIS)

Fechar: ícone na bandeja do Windows, "Sair da Ilha".

## Limites do Claude Code

A Ilha roda `claude -p "/usage"` a cada 15 minutos (e ao abrir a aba) e não lê nenhum token.
Precisa da CLI instalada e logada uma vez:

    irm https://claude.ai/install.ps1 | iex
    claude auth login

A leitura do texto do `/usage` (`src-tauri/src/claude.rs`) pega as linhas com "% used".
Esse formato não é documentado e pode mudar.

## O que não faz

Mensagens e reuniões de outros apps, brilho e gravação de tela.

## Outras funções

- **Equalizador:** as barras seguem o áudio que está saindo (WASAPI loopback). Só os níveis são calculados; nada é gravado.
- **Clima:** previsão do Open-Meteo para a cidade que você digitar. Nada é enviado antes disso.
- **Foco:** vários timers ao mesmo tempo, com nome e duração livre ("45 min bolo"), pomodoro de 4 rodadas (25 + 5 ou 50 + 10) e cronômetro. Um som toca no fim (dá para desligar na aba).
- **Gestos:** com a ilha fechada, deslize para os lados para trocar de atividade ou dispensar, puxe para abrir e segure para ir à central. Aberta, empurre para a borda para fechar e use dois dedos para os lados para trocar de aba.
- **Câmera e bateria:** ponto verde com o app que usa a câmera; aviso de bateria em 20% e 10%.
- **Música:** escolha do player, volume por app, cor da capa e letra sincronizada. A letra vem do LRCLIB, que recebe o título e o artista só depois que você ativar.
- **Copiados:** 50 textos e 12 imagens, com busca. Os fixados ficam salvos no computador; o resto some ao fechar.
- **Bandeja:** até 20 arquivos, com seleção, miniaturas, zip e o painel de compartilhar do Windows.
- **Ajustes:** ligar ou desligar cada aviso, horário de silêncio e ordem das abas.
- **Avisos:** os importantes esperam a vez em vez de se atropelar, e aparecem numa faixa quando a ilha está aberta. Clique no aviso para dispensar.
- **Monitor:** principal ou onde está o mouse, em Ajustes.
- **Notas:** salvas só neste computador.
- **Ações:** capturar tela, bloquear, manter ligado, microfone e calculadora.
- **Sistema:** rede e espaço em disco, além de CPU e memória.
