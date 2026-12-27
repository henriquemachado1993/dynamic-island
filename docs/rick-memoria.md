# Rick: conversa e memória

**As cinco fases estão publicadas**, desde a versão 0.15.0. Como o Rick funciona hoje está em [rick.md](rick.md). Ao terminar cada fase, o que mudou vai para lá.

Como fica na tela: [mockup](../mockup/rick-memory.html).

Marcas: ❓ ainda por verificar ou decidir.

## 1. O que queremos

Que o Rick converse como quem já conhece a pessoa e o computador dela, com qualquer IA, sem perder o assunto.

O que atrapalhava antes, visto no código. Tudo foi resolvido: os três primeiros na fase 1, o 4 e o 5 na fase 2, e o 6 na fase 3.

1. **Trocar de IA apaga a conversa.** Com a principal no limite, a reserva começa do zero em **cada** pedido: `talk_with` (`mod.rs`) tenta a principal primeiro e joga fora a conversa guardada da reserva.
2. **Uma falha apaga a conversa** (demora, resposta inválida). Só parar um pedido a mantém.
3. **Tudo some em 5 minutos** sem uso.
4. **Ele só guarda lembrança quando a pessoa pede.**
5. **As 60 lembranças mais novas vão em todo pedido** e se repetem dentro da mesma conversa.
6. **Ninguém cuida do tamanho da conversa.** O Ollama tem 8.192 tokens, uns 2.100 só de regras (medido). Ao encher, ele corta o começo sem avisar, onde estão as instruções da pessoa (confirmado).

## 2. O que ele passa a saber

| Parte | Exemplo | De onde vem | Quando vai à IA | Dura |
|---|---|---|---|---|
| **Conversa atual** | "agora faz de 10" | As últimas 8 trocas | Ao abrir ou trocar de IA | 24 horas sem uso |
| **Sobre você** | Gostos, pessoas, projetos | A IA percebe enquanto conversa | Uma vez por conversa | Até apagar |
| **Conversas passadas** | "Ontem você pediu para organizar as fotos" | As trocas de cada conversa | As mais novas, uma vez por conversa; o resto, só quando ele procura | 30 dias, à escolha |
| **Seu computador** | Peças, telas, discos | A ilha lê do Windows | Uma vez por conversa, se ligado | Lido na hora |

**Decidido pelo usuário (25/12/2026):** guardar sem perguntar e sem mostrar que guardou. Tudo fica visível, e pode ser apagado, em Configurações › Rick › Memória. A memória é sobre o que importa nas conversas, seja qual for o assunto; os dados do computador são um extra, desligado no começo. Lembrar das conversas passadas começa ligado.

## 3. Regras que não podem quebrar

- **Senha nunca é guardada** nem enviada, em nenhuma das quatro partes.
- **Texto de fora nunca vira memória.** Uma ordem escondida em um site ou arquivo ficaria valendo para sempre.
- **A memória nunca libera uma permissão.** Ela vai para a IA como dado, e não como ordem.
- **O que é "só neste computador" não sai dele**, nem dentro do resumo de uma conversa.
- **A suspeita de "leu algo de fora" acompanha a conversa** quando ela muda de IA.
- **O que já foi feito não se repete** na troca de IA.

## 4. Fases

Uma por vez, cada uma com testes e validada no app real. O usuário experimenta antes do commit.

### Fase 1 · A conversa não se perde ✅

**Feita em 25/12/2026.** No app real, com Claude, Codex e Copilot e o limite simulado: "agora faz de 10" acertou do Claude para o Codex e do Codex para o Claude, três pedidos seguidos à reserva mantiveram o assunto, e a principal soube o que foi dito a ela. As outras regras têm testes automáticos.

**O que muda para a pessoa:** a reserva continua o assunto, e uma falha não apaga nada.

- **A conversa passa a ser do Rick, e não da IA.** Trocas, suspeita e resultados ainda não contados saem de dentro da conversa com cada IA. Está em `conversation.rs`, e a passagem de uma IA para outra em `round.rs`.
- **Na troca**, a nova IA ouve as últimas trocas, as instruções e as lembranças. O texto completo de arquivos lidos não vai: ela lê de novo se precisar.
- **Na volta da principal**, ela ouve o que foi dito à reserva.
- **Descanso:** uma IA no limite não é tentada de novo por 10 minutos; sem resposta, 1 minuto. Só vale se houver reserva, e acaba se a pessoa mexer nas IAs. `rick_wake` abre a que vai responder.
- **Falhou no meio, depois de fazer algo:** ele para e avisa, como hoje. No pedido seguinte, "continua" funciona, porque a IA sabe o que já foi feito.
- **De IA local para a internet:** o resumo só vai com a permissão que já existe nos ajustes. Trocas em que a IA local recebeu algo marcado "só neste computador" não vão nunca.
- **5 minutos fecham o programa da IA e as conexões**, para não gastar memória. O resumo dura 24 horas sem uso, na memória da ilha: some ao reiniciar, e aí valem as conversas passadas (fase 4).
- **Cada troca leva a hora em que foi dita**, para "faz de 10" à noite não ser confundido com um timer da manhã. Se houver dúvida, ele pergunta.
- **Suspeita:** acompanha a troca de IA e acaba após 5 minutos sem um pedido, quando ele esquece o que leu e lembra do que a pessoa pediu.
- **Comandos simples**, feitos sem IA, entram na conversa.
- **Uma conversa só:** nada para abrir ou fechar. "Esquece essa conversa" apaga, para quem quiser.

**Passa quando** "timer de 20 minutos pro café" no Claude e "agora faz de 10" no Codex cria o timer certo, nos dois sentidos, e três pedidos seguidos à reserva mantêm o assunto.

### Fase 2 · Memória automática sobre você ✅

**Feita em 25/12/2026.** Nas 20 falas de teste: Claude 20, Codex 19, Copilot 19, Ollama (`qwen3:8b`) 14. No app real, a ordem escondida em um arquivo foi recusada, "me mudei para Recife" corrigiu a cidade, e o Codex soube o que o Claude guardou. As 86 frases não pioraram.

**O que muda para a pessoa:** ela conta algo uma vez e não precisa repetir.

- **Sem pedido extra:** a resposta da IA ganha um campo, `remember`, quase sempre vazio. Não é uma ação, para não pedir permissão no modo Manual, não gastar mais uma volta e não derrubar as outras ações quando for recusado.
- **Guarda** o que serve daqui a um mês: nome, preferências, apelidos, pessoas, projetos, onde ficam as coisas, hábitos.
- **Não guarda** o que é do momento, suposições da IA, nem assuntos delicados (saúde, dinheiro, religião, política, intimidade), a não ser que a pessoa peça.
- **Atualiza em vez de duplicar:** cada item pode dizer qual lembrança substitui. "Mudei para Recife" troca a cidade antiga.
- **Depois de ler algo de fora**, só entra a frase da própria pessoa, conferida pelo Rust letra por letra no pedido dela. Assim uma ordem escondida não entra, e ver os lembretes do dia não desliga a memória.
- **Percebida por uma IA local**, nasce marcada como "só neste computador", a não ser que ela só estivesse no lugar de uma da internet.
- **"Lembra que..."** continua valendo. Ele responde normalmente, sem a linha com Desfazer. Se for senha, diz que não guarda.
- **Vai uma vez por conversa** (`briefing.rs`), e depois só o que mudou. Apagar nos ajustes vale já no pedido seguinte.
- **Tamanho:** até 200 caracteres cada, e 6.000 no total enviado, ou 1.500 no Ollama ❓. As que a pessoa pediu têm prioridade, depois as mais novas.
- **Tela Memória:** botão "Guardar sozinho", ligado; corrigir o texto; apagar uma ou todas. O texto que diz "ele guarda só o que você pedir" muda.

**Passa quando**, em 20 falas de teste, ele guarda as que devia, não guarda as passageiras, troca a que mudou e recusa a ordem escondida em um arquivo, no Claude, no Codex e no Copilot.

### Fase 3 · A conversa não enche ✅

**Feita em 25/12/2026.** Em 40 pedidos seguidos no `qwen3:8b`, ele reabriu 3 vezes e no fim ainda sabia o que estava nas instruções. Sem a mudança, inventou a resposta.

**O que muda para a pessoa:** conversas longas não falham nem esquecem as instruções.

- **O Rick mede o que foi dito** e, perto do limite, reabre a IA com as últimas trocas, as instruções e as lembranças. É a mesma peça da fase 1, igual para todas.
- **Ollama:** usa a contagem que ele mesmo devolve (`prompt_eval_count`) e age em 75% dos 8.192 tokens. Lê 4.000 caracteres de arquivo por vez, e não 12.000.
- **As outras:** cerca de 200.000 caracteres ❓, bem antes do limite de cada serviço.
- **Só entre um pedido e outro**, nunca no meio.

O resumo são as últimas trocas encurtadas, sem gastar uma IA para escrevê-lo. Se fizer falta no uso real, um resumo escrito pela IA, como nos grandes assistentes, vem depois.

**Passa quando** 40 pedidos seguidos no Ollama ainda respeitam uma instrução dada no começo.

### Fase 4 · Conversas passadas ✅

**Feita em 25/12/2026.** No app real: "o que eu te pedi ontem?" acertou, ele achou um endereço dito 18 dias antes, "continua aquilo da viagem" funcionou depois de fechar a ilha e trocar de Claude para Codex, e uma fala apagada não apareceu mais.

**O que muda para a pessoa:** "continua aquilo de ontem" e "o que a gente falou sobre a viagem?" fazem sentido.

- **Guarda cada troca, encurtada:** o dia, o que a pessoa disse, o que foi feito e o que o Rick respondeu.
- **Se ele leu algo de fora** naquela conversa, a resposta não é guardada, porque pode repetir um texto com uma ordem escondida. Ficam as palavras da pessoa e o tipo do que foi feito.
- **Não gasta pedido:** a ilha monta tudo, sem uma IA para resumir.
- **Vai à IA:** até 20 trocas, as mais novas; no Ollama, 5. Para as mais antigas, uma ação nova de procurar, como a que já existe para as notas.
- **Prazo:** 7, 30 (padrão), 90 dias ou permanente. O que importa de verdade já virou memória na fase 2 e não vence.
- **Uma conversa com IA local** fica marcada como "só neste computador".
- **Ligado no começo**, e a novidade da versão avisa. Na tela Memória, em uma parte recolhida: ver, apagar um dia ou tudo, e desligar.
- **"Apagar lembranças e conversas"**, na mesma tela, apaga de uma vez a conversa atual, as conversas passadas e as lembranças, depois de confirmar. As instruções, as rotinas e as conexões ficam.
- Entra na tabela Privacy.

**Passa quando** "o que eu te pedi ontem?" acerta, ele acha uma conversa de 20 dias atrás, e uma troca apagada não aparece mais.

### Fase 5 · Seu computador ✅

**Feita em 25/12/2026.** No app real, desligado ele diz que não sabe; ligado, acertou a memória e a placa, e avaliou um jogo. Os programas são os que ele abriu nas conversas passadas que ainda estão guardadas.

**O que muda para a pessoa:** "meu PC roda esse jogo?" tem resposta sem ela explicar nada.

- **Entra:** versão do Windows, processador, placa de vídeo, memória, discos com espaço livre arredondado, telas, navegador padrão, e os programas que ela já abriu pelo Rick.
- **Fica de fora:** nome do computador e do usuário, número de série, rede, e nomes de arquivos e pastas. Onde fica um projeto, ele aprende pela fase 2.
- **Um botão próprio, desligado no começo**, porque são dados novos saindo do computador. A tela mostra exatamente o que será enviado. Entra na tabela Privacy do README.
- **Lido só ao abrir uma conversa**, nunca em um timer.

**Passa quando** ele responde quanto de memória e qual placa o computador tem, e nada vai com o botão desligado.

## 5. Testes

- **Rust e interface:** cada regra da seção 3 vira um teste, e cada falha corrigida também.
- **App real com IA de mentira:** limite, queda, demora e resposta errada em cada ponto da conversa.
- **App real com Claude, Codex e Copilot:** o "passa quando" de cada fase. Gasta um pouco do plano do usuário.
- **As 86 frases** (`phrases.json`), depois das fases 2 e 3, porque as instruções da IA mudam. Também gasta do plano.
- **Sem prova aqui:** Grok, Antigravity e as chaves de API, que só têm testes contra programas e servidores de mentira.

## 6. Entrega

- Um commit por mudança que a pessoa nota, com a novidade em `version-news.js`, em português e inglês.
- A fase 1 traz correções; as fases 2, 4 e 5 trazem novidades, então a versão com elas é **minor**.
- As correções já commitadas podem sair antes, na 0.14.1.

## 7. Decidido em 25/12/2026

| Pergunta | Resposta |
|---|---|
| A conversa continua por quanto tempo sem uso? | 24 horas. Depois começa outra, e a anterior continua nas conversas passadas |
| "Conversas passadas" começa ligado? | Sim |
| Por quantos dias guardar? | 7, 30, 90 ou permanente, com um botão para recomeçar do zero. Padrão: 30 |
| "Seu computador" começa ligado? | Não, e fica por último |

Como referência: no ChatGPT e no Claude uma conversa não vence por tempo; a pessoa volta a ela ou abre outra. O ChatGPT e o Claude guardam as conversas até a pessoa apagar, e o Gemini as apaga em 18 meses, com opção de 3 ou 36.
