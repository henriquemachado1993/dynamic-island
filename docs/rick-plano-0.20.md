# Plano da 0.20.0: o Rick vê a ilha inteira

Combinado em 25/12/2026. **Construído em 26/12/2026, sem commit:** falta o teste com a voz e com um jogo aberto. A situação de cada uma está em [Onde paramos](#onde-paramos). O porquê de cada escolha sobre a IA está em [o que o Rick faz hoje](rick-analise.md).

**Regra geral:** se a aba está ligada, o Rick enxerga. Nenhuma ação nova pede confirmação no modo Automático. Nos modos Manual e Planejar ele continua perguntando, porque é o que esses modos fazem.

## 1. Até 20 cidades no clima

- A tela inicial mostra 4, sempre com a principal e a que está à vista, e um "+N" que abre o Ver tudo.
- No Ver tudo, a lista rola, e o Adicionar some ao chegar em 20.

## 2. Clima e tema

| Pedido | O que ele faz | Ação |
|---|---|---|
| "Vai chover em Tóquio amanhã?" | Responde sobre qualquer cidade, mesmo fora da lista: agora, horas, 10 dias, ar, UV, sol e lua | `weather.look` |
| "Adiciona Recife", "Recife como principal", "Tira Chicago" | Muda a lista, com Desfazer | `city.add`, `city.main`, `city.remove` |
| "Coloca o tema claro" | Troca o tema, com Desfazer | `theme.set` |

Junto, três correções:

- Ele não recebe o nome da cidade do clima, e pode responder sobre Tóquio com os dados da principal.
- As horas de chuva usam o fuso do computador, e saem erradas com a principal em outro fuso.
- Ele liga e desliga Wi-Fi e Bluetooth, mas não vê se estão ligados.

## 3. Mensagens

| Pedido | O que ele faz | Ação |
|---|---|---|
| "Quem falou comigo?" | Diz o primeiro nome, o app e quantas mensagens | `messages.look` |
| "O que ela disse?" | Lê em voz alta e mostra na tela | `messages.read` |

- **O texto não vai para a IA:** a própria ilha lê, com a voz do computador. Por isso não pede confirmação.
- Conversas silenciadas nos ajustes ficam de fora.
- No alto-falante, quem estiver perto ouve.

## 4. Agentes

| Pedido | O que ele faz | Ação |
|---|---|---|
| "Quanto resta do Claude?", "Quais agentes estão ligados?", "Algum terminou?" | Limites e quando renovam; quem trabalha, espera ou terminou; projeto e branch | `agents.look` |
| "Abre a conversa do Codex" | Mostra na ilha | `agent.open` |

## 5. GitHub

| Pedido | O que ele faz | Ação |
|---|---|---|
| "Como estão meus PRs?", "Tem notificação?" | PRs, checks, revisões e notificações | `github.look` |
| "Abre o PR 133" | Abre no navegador um PR que já existe | `github.open` |
| "Marca como lida" | Marca a notificação | `github.read` |
| "Roda os checks de novo" | Repete os que falharam | `github.rerun` |

## Fica de fora

- Criar, aprovar e fazer merge de PR.
- Responder mensagens.
- Responder às permissões dos agentes.
- Ler o que foi copiado.

## O que falta provar

- **Não perturbe do Windows:** se as mensagens chegam à ilha durante um jogo.
- **IA local:** com as 80 ações, o `qwen3:8b` acertou 70 de 86, contra 73 na versão publicada, no mesmo dia, e 37 das 44 frases novas (`phrases_sights.json`). Fica abaixo da meta de 90%, como já ficava. **As IAs da internet não foram medidas** com as ações novas, para não gastar a cota.
- **Mensagem longa:** a notificação do Windows pode vir cortada, e a ilha não tem como completar.
- **Microfone:** a conversa por voz precisa ser testada pelo usuário.

## Entrega

- Um commit por mudança, com teste, novidade em português e inglês e `docs/rick.md` em dia.
- Validação no executável e com uma IA de verdade.
- Versão **0.20.0**.

## Onde paramos

Situação em 26/12/2026. **Nada disto foi commitado.**

| Etapa | Situação | Como ficou |
|---|---|---|
| 0. Lembrete por engano, som, a ilha responder sozinha | ✅ | |
| 0. Volume pedir permissão depois de ler um texto | ✅ | `HARMLESS`, em `gate.rs`. O microfone continua perguntando, porque ligado ele ouve |
| 1. 20 cidades | ✅ | 4 na primeira tela, e "+N" abre o Ver tudo |
| 2. Clima, cidades e tema | ✅ | Qualquer cidade do mundo, com as três correções |
| 3. Mensagens | ✅ | A IA sabe o primeiro nome, o app e quantas. O texto, só a ilha lê |
| 4. Agentes | ✅ | Limites com a renovação, projeto, branch, e `agent.open` |
| 5. GitHub | ✅ | Ver, abrir, marcar como lida e rodar os checks |
| De onde veio a resposta | ✅ | Um computador ou uma nuvem no pé da resposta, pedido pelo usuário em 26/12 |

| 6. Sistema, timers, lembretes, notas, som e ajustes | ✅ | Pedido em 26/12: o Rick faz o que a ilha faz. Ver a seção abaixo |

São 80 ações no total, contra 50 da versão publicada. Os Pedidos rápidos e a IA usam as mesmas funções (`island-facts.js`, `rick-sights.js`, `weather-ask.js`, `system-ask.js`).

**Provado na ilha real**, com outra pasta de usuário e a IA trocada por um mock: as ações novas, os dois modelos baixados da internet e as telas em português e inglês. Os PRs, as mensagens e os agentes eram inventados.

**IA local:** o `qwen3:8b` acertou 73 de 86 na versão publicada e 69 com as 13 ações, na mesma tarde, com quedas do próprio Ollama nas duas. Das 24 frases das ações novas (`phrases_sights.json`), acertou 19. Nos dois casos fica abaixo da meta de 90%, como já ficava. **As IAs da internet não foram medidas** com as ações novas, para não gastar a cota.

## Etapa 6: o resto da ilha

| Parte | O Rick vê | O Rick faz |
|---|---|---|
| Sistema (`system.look`) | Processador, memória, placa de vídeo, discos, aparelhos, internet, portas e **quanto a ilha e ele consomem** | Troca a saída de som, ejeta, mede a internet, abre e encerra uma porta, libera o modelo do Ollama |
| Timers | Nome, tempo e id | Pausa, continua, soma tempo e cancela (`timer.change`) |
| Lembretes e notas | Pendentes e concluídos; as notas mais novas ou por palavra | Adia, reabre, edita um trecho e fixa |
| Som | Volume de cada programa | Muda o de um só (`app.volume`) |
| Energia e ajustes | Plano, silêncio, avisos, pausas nos jogos | Muda todos. Liberar o Desempenho Máximo continua nos ajustes, porque pede administrador |

**Fora, por decisão do usuário em 26/12:** letra da música, gravar a tela, brilho de um monitor só, e os arquivos guardados na ilha.

Os Pedidos rápidos ganharam 4 intenções: pausar, continuar e somar tempo no timer, e perguntas do Sistema. Com 999 exemplos e 225 pedidos simples entre 321 frases de prova, o Gemma acerta 165 e erra 2; o e5 acerta 109 e erra 4.

### O que o review de 26/12 corrigiu

- Pedir as mensagens de quem não escreveu lia as de outra pessoa.
- Uma medida do Sistema que falhasse deixava o Rick pensando para sempre.
- A página da ilha mostrava os Pedidos rápidos como um modelo do Ollama.
- Sem IA escolhida, um pedido digitado que os Pedidos rápidos não entendessem sumia.
- "Ejeta o KEY" procurava a unidade K.
- Uma lista cuja última linha não é número quebrava a resposta (já existia na 0.19.0).
- O Rick contava um uso antigo do processador e da memória (já existia na 0.19.0).

**Na apresentação da primeira vez**, os Pedidos rápidos aparecem como opção, com o tamanho e os termos antes de baixar.

## O modelo local

Um modelo pequeno, no processador, que reconhece pedidos simples antes de chamar a IA. Ele só escolhe entre 41 intenções e diz se tem certeza: não escreve nada e não faz nada.

### O caminho de um pedido

1. **Leitor de palavras** (`command-words.js`), como sempre: "volume 30".
2. **Modelo local**, se estiver baixado, ligado, e o modo for Automático, Aceitar arquivos ou Sem restrições.
3. **A IA**, para o resto: sem certeza, dois pedidos em um, valor que não foi dito, resposta a uma pergunta do Rick, criar lembrete ou nota com frase solta, ou modelo ainda abrindo.

Sem modelo, o passo 2 é pulado, e tudo segue como antes dele.

### Regras que não podem quebrar

- Só faz o que se desfaz fácil, ou só olha. Ele não passa pela permissão em Rust, então arquivos, programas, apagar e desligar **nunca** entram nele.
- Nos modos Manual e Planejar, não age.
- O que a ilha encontrou não vai para a IA. Ela só fica sabendo do que foi pedido (`tellOrder`).
- Na dúvida, a IA. Entender errado é pior do que esperar.
- Nada é baixado sem a pessoa pedir.

### Os dois modelos

| | Licença | Baixa | Fica no disco | Memória no app | Onde roda |
|---|---|---|---|---|---|
| **EmbeddingGemma** | Termos do Gemma | 300 MB | 135 MB | 165 MB | ONNX Runtime da Microsoft, baixado junto |
| **e5-base** | MIT | 295 MB | 111 MB | 363 MB | No próprio Windows |

- **Corte:** a ilha baixa o original de quem o publica, com versão e selo fixos, e deixa só as palavras de português e inglês (`cut.rs`, com uma receita por modelo). O resultado também tem selo. Não publicamos modelo nenhum. O corte não mudou nenhuma resposta.
- **Termos do Gemma:** permitem usar e distribuir, mas quem distribui precisa repassar os termos e as restrições de uso, com um aviso. A tela mostra os termos antes de baixar, e o `NOTICE.txt` fica junto do modelo. É a nossa leitura, não uma opinião jurídica.
- **Memória:** vive em um programa à parte (`--rick-hunch`), que abre com o microfone ou ao digitar e termina ao fechar o microfone, ou após 3 minutos sem pedido.

### Medidas

324 frases que nenhum modelo viu, em português, inglês e misturadas: 228 pedidos simples e 96 que devem ir para a IA. Com 836 exemplos e as regras contra dúvidas.

| | Resolve certo, de 228 | Faz errado | Tempo |
|---|---|---|---|
| Leitor de palavras, antes das correções | 27 | 8 | 0 |
| e5-base | 136 | 3 | 6 a 13 ms |
| EmbeddingGemma | 181 | 5 | 16 a 30 ms |

- **Dois dos erros eram do leitor de palavras** ("cancela o lembrete", "marca o lembrete como feito"), e foram corrigidos depois.
- **O erro típico é trocar aumentar por abaixar** em reclamações, como "tá baixinho demais". Uma regra manda essas para a IA.
- **Limite da prova:** as frases e os exemplos foram escritos pelo agente. Nas 73 inéditas, o e5 acertou 37 e o Gemma, 53. O uso real deve ficar mais perto disso.
- **Já descartados:** índice de frases sem modelo (fraco), MiniLM (erra mais), e5-small, mpnet, Bekko, Harrier e Qwen3 0.6B (resolvem menos), BGE-M3 (quase 1 GB de memória). Jina só permite uso não comercial, e não foi testado.

### Onde fica no código

| Parte | Arquivos |
|---|---|
| Modelo, corte, programa à parte e comandos | `src-tauri/src/rick/hunch/` |
| Intenção em ação, e quando há dúvida | `src/rick/hunch/hunch-reader.js` |
| Respostas prontas da ilha | `src/rick/hunch/hunch-answers.js` |
| O passo antes da IA (`askHereFirst`) | `src/rick/hunch/hunch.js` |
| Cartão em Ajustes › Rick › IA | `src/rick/hunch/hunch-settings.js` |
| Testes | `tests/rick/hunch.test.js`, `command-words.test.js` e os de cada arquivo em Rust |

Bibliotecas novas no `Cargo.toml`: `ort` e `tokenizers`. O executável cresceu uns 4 MB.

### Como ensinar frases novas

Tudo está em `scripts/hunch/`.

1. Acrescentar exemplos em `examples.js`. As frases de `proof.js` medem, e nunca viram exemplo.
2. Com o modelo baixado na ilha (Ajustes › Rick › IA): `node scripts/hunch/teach.js gemma --measure`. Leva uns 35 s e só mede. Sem `--measure`, grava o `.head`. O mesmo com `e5`, um de cada vez.
3. Compilar de novo: o que foi aprendido vai dentro do executável.

As receitas do corte (`.cut`) só mudam se mudarem as palavras que ficam ou o modelo original: `scripts/hunch/recipe/write-recipes.js`. Com `--compare`, ele diz se ainda saem iguais (conferido em 26/12).

**Para testar no app sem gastar a cota:** `scripts/try-island.js` abre o executável com outra pasta de usuário, troca a IA por um mock e não mexe no volume nem no resto do computador.

**Medida de 26/12**, só com as frases de `proof.js`, 199 pedidos simples entre 281, sem o leitor de palavras e com os exemplos novos de clima:

| | Certo antes | Certo agora | Errado antes | Errado agora |
|---|---|---|---|---|
| EmbeddingGemma | 146 | **151** | 6 | **2** |
| e5-base | 102 | 96 | 1 | **0** |

## Decidido em 26/12/2026

- **Principal:** o EmbeddingGemma, a pedido do usuário. Aparece primeiro, como recomendado. O e5-base fica para quem preferir a licença MIT.
- **Nome:** **Pedidos rápidos**. Antes era Atalho local, que o usuário trocou em 26/12/2026: atalho já é o do teclado, e local também é o Ollama. Para trocar, é o texto `hunch.title` em `src/lang/`, o README e as novidades.
- **Textos:** dizem o nome da IA em uso ("O resto vai para o Claude"), sem o nome do modelo nem a porcentagem na resposta.
- **Lugar:** no topo da página IA, com a ordem de quem responde.

### A licença do Gemma

Lida em gemma.ai/resources/terms. É a nossa leitura, não uma opinião jurídica.

- **Pode:** usar, inclusive para ganhar dinheiro, modificar e distribuir. O Google não fica com nada do que o modelo produz.
- **Quem distribui** o modelo ou uma versão modificada precisa repassar os termos e as proibições de uso, avisar o que mudou e incluir um aviso.
- **O que nós fazemos:** a ilha não distribui o modelo. O computador da pessoa baixa o original e corta ali mesmo. Mesmo assim, mostramos os termos antes e deixamos o `NOTICE.txt` junto.
- **O risco:** se alguém descumprir os termos, o Google pode restringir o uso e encerrar o acordo, e a pessoa tem de apagar o modelo. Não é uma licença aberta como a MIT. Por isso o e5-base fica como segunda opção.
- **Ponto em aberto:** o executável leva dois arquivos nossos feitos a partir dele, o que foi aprendido (`gemma.head`) e a receita do corte (`gemma.cut`). Entendemos que não são o modelo nem uma versão dele, mas os termos não falam desse caso. Se um dia a ilha for vendida, vale perguntar a um advogado.

## Próximos passos

1. **O usuário testar com a voz** e juntar as frases que erraram ou foram para a IA sem precisar.
2. Medir com um jogo aberto, e testar o Não perturbe do Windows com as mensagens.
3. Rodar as 86 frases e as 44 novas no Claude, se o usuário quiser gastar a cota.
4. Commits separados por mudança, só com o "pode commitar" do usuário. Depois, a versão 0.20.0.
