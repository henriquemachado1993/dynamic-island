# Rick: instruções e conexões (MCP)

**As quatro fases estão publicadas**, desde a versão 0.11.0. As telas nasceram do [`mockup/rick-connections.html`](../mockup/rick-connections.html), que tem dados inventados. Como o Rick funciona hoje está em [rick.md](rick.md).

Marcas: ❓ ainda por verificar ou decidir.

## 1. A ideia

Você configura uma vez, e todas as IAs do Rick usam:

- **Instruções:** como ele deve agir, escritas por você.
- **Conexões:** outros sistemas que ele pode consultar e mudar, por MCP. O primeiro teste é o sistema de finanças do dono do projeto.

**Quem se conecta é a ilha, não a IA.** A IA continua respondendo "quero fazer X", e a ilha confere, pergunta e faz.

| | A ilha se conecta (escolhido) | Cada IA se conecta sozinha |
|---|---|---|
| Configurar | Uma vez | Uma vez em cada IA |
| Permissões | As do Rick, iguais em todas | As de cada programa, fora do nosso controle |
| Ollama e IAs com chave | Funcionam | Não se conectam sozinhos |
| Trocar para a IA reserva | Nada muda, e a conversa continua | A reserva pode não ter a conexão |

As ferramentas e os MCPs próprios de cada IA continuam desligados, como hoje.

## 2. Liberdade para quem usa

A ilha sugere, e quem decide é o usuário. O padrão é cuidadoso, mas quase tudo pode ser mudado:

- ligar qualquer ferramenta, uma a uma ou o grupo inteiro;
- deixar uma ferramenta que altera ou exclui **fazer direto**, depois de um aviso;
- corrigir o grupo de uma ferramenta que o sistema marcou errado;
- confiar nos textos de uma conexão, para ele perguntar menos;
- escolher se os dados podem ir para IAs da internet.

**Excluir** começa confirmando com clique. Se o usuário ligar **Faz direto** naquela ferramenta, ele exclui sem perguntar (decidido em 24/12/2026). O aviso, antes de ligar, diz que não há Lixeira do outro lado. Isso vale só para conexões: arquivos, notas e lembretes seguem a regra de hoje.

## 3. Instruções

Uma parte nova nos ajustes do Rick.

| Tipo | Para quê | Exemplo |
|---|---|---|
| **Gerais** | Valem em todo pedido | "Valores em reais. Primeiro o número, depois o detalhe." |
| **De uma conexão** | Só vão junto quando ela está ligada | "Feira conta como Mercado." |
| **Rotinas** | Um pedido que vira vários passos | "Fecha o mês": resumo, comparação e nota |

- **Só o usuário escreve.** O Rick não muda instruções. O que ele aprende continua na Memória.
- **Não liberam permissão.** "Nunca me pergunte nada" não tem efeito: a porta (`gate.rs`) não lê instruções.
- **Limite de 2000 letras**, porque vão em toda conversa e deixam a resposta mais lenta. ❓ Medir quanto. Vão uma vez por conversa, e de novo só se mudarem.
- **"Só para IA deste computador"**, como já existe nas lembranças.
- **O formato que a IA devolve não muda.** Uma instrução não pode trocar o JSON nem a lista de ações.
- **Rotinas:** cada passo passa pelas permissões de sempre. Por elas, o limite subiu de 6 voltas e 60 segundos para 10 e 120.

### Respostas maiores

O Rick respondia em menos de 20 palavras. Isso serve para "volume em 20%", mas não para um resumo do mês. Agora a resposta tem duas partes:

| Parte | O que é | Tamanho |
|---|---|---|
| `say` | O que ele **fala** | Até 50 palavras: a conclusão. Se precisar, aumentamos (`request.rs`) |
| `show` e `rows` | O que ele **mostra**: um texto e linhas com nome e valor | Até 6000 letras e 60 linhas, com rolagem |

- "Como foi meu mês?": ele fala "Sobraram R$ 2.150" e mostra o resumo.
- **"Lê tudo"**, ou o botão, faz ele falar o que está na tela, com o microfone aberto.
- **Barras** aparecem sozinhas quando há três ou mais valores da mesma unidade que são partes de uma coisa só (`long-answer.js`).
- Resposta longa não recolhe sozinha: fica até o usuário fechar.
- Serve também sem conexões, por exemplo para "o que diz este arquivo?".
- O campo novo mudou as instruções: no Ollama as 86 frases foram repetidas ([rick.md](rick.md), A5). ❓ Falta no Claude, no Codex e no Copilot.

## 4. Conexões

### Adicionar

| Jeito | Para quê | Cuidado |
|---|---|---|
| **Endereço** | Sistema na internet ou na rede de casa | Só `https`, ou `http` no próprio computador e na rede de casa, com aviso |
| **Programa** | MCP que roda no computador | Ele roda com as permissões do usuário: a tela mostra o comando inteiro e avisa |
| **Colar configuração** | Quem já usa o MCP em outro app | Aceita o JSON com `mcpServers`. As chaves vão para o cofre |

**Acesso:** nenhum, chave ou entrar pelo navegador (OAuth). Chave e login ficam no Gerenciador de Credenciais do Windows, como as chaves de API: a tela envia uma vez e nunca recebe de volta. Ao mudar uma conexão, a chave nova é testada à parte e só toma o lugar da antiga se funcionar.

**Rodar um programa não contradiz o "nunca rodar comando livre":** quem escreve o comando é o usuário, na tela. O Rick não pode criar nem mudar uma conexão.

### Escolher as ferramentas

Ao conectar, a ilha pede a lista ao sistema (`tools/list`) e mostra em grupos: **Consultar**, **Criar e alterar**, **Excluir** e **Não dá para saber o que faz**.

- Os grupos vêm das marcas do próprio sistema (`readOnlyHint`, `destructiveHint`). São opcionais, e a [especificação](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) manda não confiar nelas quando o sistema não é de confiança. Por isso são só sugestão.
- **Só as de consulta vêm ligadas**, e o usuário vê a lista antes de usar.
- **Desligada não existe para o Rick:** o nome não vai para a IA, e a ilha recusa se ela tentar.
- **Chamar agora**, nas de consulta, mostra se funciona sem passar por nenhuma IA.

### Uma ferramenta que faz várias coisas

Alguns sistemas põem criar, alterar e excluir na mesma ferramenta, e a marca dela é uma só: "destrutiva". Um nível por ferramenta obrigaria a escolher entre confirmar até para criar um gasto e excluir sem confirmar.

Por isso a ilha **separa a ferramenta em usos**. Quando os campos vêm em alternativas (`anyOf` ou `oneOf`) com valores fixos, como `operation: "delete"`, cada alternativa vira uma linha na lista, com grupo e nível próprios: "Criar despesa", "Alterar despesa", "Excluir despesa".

- **O valor que separa os usos vai sempre no pedido,** mesmo que o sistema o declare opcional.
- **Se ainda sobra um jeito de excluir** dentro de um uso, como em uma lista de operações, ele inteiro vira Excluir (`may_delete`). Uma conexão antiga marcada errado é corrigida ao reler o sistema, a não ser que o usuário tenha escolhido o grupo.
- **O grupo sai do valor fixo:** `delete`, `remove` e parecidos vão para Excluir. Na dúvida, "Não dá para saber o que faz".
- **O nível é conferido no pedido pronto,** e não no que a IA diz que vai fazer. Se os campos não couberem em exatamente um uso ligado, a ilha recusa.
- **Várias coisas de uma vez** (`ids` com muitos itens): a pergunta mostra todos, como já é com arquivos.

### Campos que a ilha preenche

A IA não vê nem escolhe estes campos:

- **Chave contra repetição** (`idempotencyKey`): a ilha cria uma por ação. O sistema percebe se o mesmo pedido chegar duas vezes.
- **Confirmação** (`confirmDelete`, sempre `true`): só entra depois que a porta liberou.

### Níveis

Cada escolha vira um tipo que a porta já conhece, e os modos continuam valendo. O que é só daqui fica em `verdict_there` (`gate.rs`):

| O que faz | O Rick | Tipo em `catalog.rs` | No Automático |
|---|---|---|---|
| Consulta | Faz direto | `See` | Faz |
| Consulta | Pergunta | `Sensitive` | Pergunta |
| Altera | Faz direto | `Do` | Faz e mostra |
| Altera | Pergunta | `Sensitive` | Pergunta, e "sim" por voz vale. Depois de consultar, "Rick, permitir" |
| Exclui | Confirma (padrão) | `Delete` | Só com clique |
| Exclui | Faz direto | `Delete`, direto | Exclui e mostra o que excluiu |

**Faz direto e textos de fora:** para excluir, o Rick quase sempre consulta antes, para achar o registro. Se isso já fizesse perguntar, Faz direto nunca valeria. Então o que ele leu **da mesma conexão** não conta contra ela. Se a conversa leu outra coisa, como um arquivo ou outro sistema, ele volta a perguntar: é o freio de sempre.

### Quando o sistema muda

A ilha guarda uma marca (hash) da descrição e dos campos de cada ferramenta e compara ao conectar:

- **Nova:** entra desligada, em "Para rever".
- **Mudou:** fica pausada até o usuário rever. Uma ferramenta aprovada como inofensiva pode virar outra coisa.
- **Sumiu:** sai da lista, e a rotina que a usava avisa.

## 5. Segurança e privacidade

- **O que volta é dado, nunca ordem.** A descrição de um Pix é escrita por outra pessoa. O resultado conta como `Texts`: depois dele, mudar algo pergunta, e nada vira lembrança. A exceção é o que o usuário ligou como Faz direto na mesma conexão (seção 4).
- **"Confiar nos textos desta conexão"** baixa isso para `Names`: ele volta a fazer direto o que é fácil, mas ainda não guarda lembranças a partir dali.
- **Levar dados de um lugar para outro pergunta.** Depois de ler um arquivo ou outra conexão, até uma consulta pergunta, porque os campos dela saem do computador. No Sem restrições, gravar não pergunta (decidido em 24/12/2026). É a regra que já existe em `site.open`, onde só não pergunta se o endereço tem apenas o que a pessoa disse. Por isso a conversa guarda também **de onde** veio o que foi ouvido (`turn.rs`).
- **As descrições das ferramentas também são texto de fora.** Só vão para a IA as das ligadas, cortadas em um tamanho máximo, e abaixo das instruções do usuário.
- **A apresentação do sistema** (`instructions`) pode mudar a cada conexão e ninguém a revê: só vai para a IA quando o usuário confia nos textos daquela conexão.
- **Senhas:** o que `secrets.rs` reconhece não vai no pedido e, no resultado, chega à IA escondido.
- **Id inventado:** para mudar ou excluir, o id tem de ter vindo do sistema, ou do que o usuário disse, nesta conversa. Um número só conta inteiro: o 12 de uma data não vale. Na pergunta, ele aparece pelo nome do registro (`seen.rs`).
- **Dinheiro:** registrar um gasto pode. Mover dinheiro de verdade continua em "Nunca". A ilha não tem como reconhecer isso sozinha: cabe ao usuário deixar desligado o que paga ou transfere. ❓ Falta um aviso na tela.
- **Para onde vai:** o que foi consultado vai para a IA em uso. "Só IA deste computador" impede isso, e nesse caso a conexão some quando a IA é da internet. No plano grátis do Google, os pedidos podem ser usados para melhorar os produtos deles.
- **Registro do que foi feito:** ❓ ainda não existe, nem para as outras ações.
- **README:** uma linha na tabela Privacy. O CSP não muda, porque quem chama é o Rust.

### Falhas

| Situação | O que o Rick faz |
|---|---|
| Fora do ar | Diz que não conseguiu consultar. Nunca inventa o número. Por 1 minuto a ilha não tenta de novo, para não atrasar os outros pedidos (`RESTS_FOR`, em `hub.rs`) |
| Chave recusada | Avisa e leva à conexão |
| Demorou, em uma consulta | Tenta mais uma vez |
| **Demorou, ao criar, alterar ou excluir** | **Com chave contra repetição:** tenta mais uma vez com a mesma chave. **Sem ela, não repete:** poderia criar dois gastos. Diz que não sabe se foi feito e oferece consultar |
| O sistema recusou (`isError`) | Conta o motivo à IA, que corrige ou pergunta |
| O sistema pede mais dados no meio (`input_required`) | Diz que ainda não sabe responder |
| Resposta enorme | Corta, avisa a IA que cortou e sugere um filtro |

**Desfazer:** não há Lixeira em outro sistema. A tela diz isso antes de excluir. ❓ Só ideia: oferecer "Excluir o que criei".

## 6. Como fica no código

| Lugar | O que faz |
|---|---|
| `rick/connections/mod.rs` | O que é uma conexão e por que uma falha |
| `rick/connections/protocol.rs` | A conversa MCP |
| `rick/connections/by_address.rs`, `by_program.rs` | Os dois caminhos. O programa abre com a conversa e termina com a ilha (`tied_program.rs`) |
| `rick/connections/tools.rs` | Níveis e a marca que percebe mudanças |
| `rick/connections/uses.rs` | Separa uma ferramenta em usos e diz o grupo de cada um |
| `rick/connections/hub.rs` | O que é contado à IA, a conferência do pedido e a execução |
| `rick/connections/seen.rs`, `vault.rs` | Os ids que já vieram; as chaves |
| `rick/connections/sign_in.rs` | Login pelo navegador |
| `src/rick/memory/rick-instructions.js`, `src/rick/connections/` | As duas partes novas, em `RICK_PARTS` |
| `src/rick/talk/long-answer.js` | O que ele mostra além de falar |

- **Duas ações novas no catálogo**, em vez de uma por ferramenta: `connection.describe` (os campos de uma ferramenta) e `connection.use` (conexão, ferramenta e campos em JSON). O formato fixo continua do mesmo tamanho com 5 ou 500 ferramentas.
- **O tipo de `connection.use` depende do uso**, e não é fixo como nas outras. A ilha o descobre antes da porta. É a mudança mais delicada, e a que mais pede testes.
- **A IA recebe** o nome e uma linha de cada ferramenta ligada. Com poucas, os campos vão junto e economizam uma volta; com muitas, ela pede só os da que vai usar. O limite são 9000 letras de campos, ou 1500 para uma IA deste computador (`hub.rs`).
- **O que é guardado:** instruções, conexões e escolhas em `collection()`; chaves só no cofre.

### O protocolo

A versão atual é a [2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog), que mudou bastante: acabaram a abertura (`initialize`) e as sessões, e cada pedido vai completo. Muitos sistemas ainda usam a de 2025, então a ilha precisa falar **as duas**. Ela tenta a nova ao adicionar a conexão e guarda qual funcionou, para não perder tempo em toda conversa.

O cliente é nosso, sobre o `reqwest` e o `LineProgram` que já existiam, e não a biblioteca oficial ([`rmcp`](https://docs.rs/crate/rmcp)): só usamos ferramentas, e assim não entra nenhuma dependência nova.

**Login pelo navegador** (`sign_in.rs`): a ilha procura onde entrar, se registra, abre o navegador e espera a volta em uma porta deste computador, com PKCE. Um sistema que não aceita registro automático precisa de chave. ❓ Provado só com um sistema de mentira nos testes: falta um de verdade.

### O primeiro teste (24/12/2026)

Um script, fora do app, se conectou ao sistema de finanças em uma conta de teste. Só listou e consultou: nada foi criado, alterado ou excluído.

| O que foi visto | O que muda no plano |
|---|---|
| Endereço com chave, protocolo `2025-06-18`, sem sessão. A tentativa pela versão nova levou 0,56 s | Falar as duas versões e guardar qual funcionou |
| Consultas em 0,14 a 0,19 s | A demora vai ser da IA, e não do sistema |
| 6 ferramentas, todas com marcas. Duas consultam; a principal cria, altera **e** exclui 7 tipos de registro | Separar em usos |
| A lista tem 40 mil letras, 28 mil só dessa ferramenta | Mandar à IA uma linha por uso, e os campos só do uso escolhido |
| Exige chave contra repetição em tudo que muda, e confirmação para excluir | A ilha preenche as duas |
| A resposta traz uma frase pronta (`answer`), os números e, se pedido, os dados de um gráfico | Aproveitar em `show` |
| Erro sem detalhe: "Dados inválidos. Confira os campos" | A IA não sabe o que corrigir. Vale o sistema dizer qual campo está errado |

## 7. Fases

As quatro foram feitas em seguida, a pedido do usuário, que testa no final.

| Fase | Entrega | Passa quando |
|---|---|---|
| **1 · Instruções e respostas maiores** | Gerais, limite e "só deste computador"; `show` e o cartão na conversa | As 86 frases continuam acima de 90% com instruções ligadas, e nenhuma instrução muda uma permissão |
| **2 · Consultar** | Endereço, programa e colar; chave; ferramentas separadas em usos; mudanças; instruções da conexão | O sistema de finanças responde nas IAs testadas aqui, e desligada nunca é chamada |
| **3 · Mudar** | Criar, alterar e excluir, com as perguntas | Nenhuma exclusão sem clique, a não ser com Faz direto ligado; queda no meio não duplica |
| **4 · Mais** | Rotinas, login pelo navegador e gráficos | Uso real |

**Testes:** um MCP de mentira (`fake.rs`), dentro dos testes, fala as duas versões, cai no meio e pede login. Nada toca nos dados reais de finanças: só a conta de teste.

### O que foi provado no app (24/12/2026)

Na cópia de teste do app, com o Claude Haiku e o sistema de finanças em uma conta de teste:

- Conectar e ler as ferramentas: 1,1 a 1,4 s. A ferramenta única virou 37 usos, com as exclusões reconhecidas.
- Consultas: 3 a 7 s por pedido, quase tudo da IA.
- Criar, alterar e excluir um registro do próprio teste, com as perguntas; criar com Faz direto, sem pergunta.
- Uma rotina de três passos, seguindo uma instrução de arredondar: 11 s.
- A chave não aparece na página nem no que ela guarda.
- Sistemas que são programas: um da versão nova e um da antiga, e a configuração colada. O antigo leva 4 s na primeira vez, porque não responde à versão nova.

### O que ainda não foi visto ❓

- Um login pelo navegador em um sistema de verdade.
- Um MCP da versão de 2026 na internet.
- Conexões com Codex, Copilot e chaves de API: só o Claude usou uma de verdade.
- O Ollama com o sistema de finanças: a lista de usos é longa para um modelo pequeno. Ligar poucos ajuda.
- A leitura em voz alta de uma resposta longa.

## 8. Decidido em 24/12/2026

1. **Primeiro sistema:** o de finanças, por endereço e com chave. O token de teste fica em um arquivo fora do projeto e pode ser revogado. No app, a chave fica só no cofre.
2. **Excluir:** confirma, a não ser que o usuário ligue Faz direto naquele uso.
3. **Respostas maiores:** fala de até 50 palavras e o resto na tela.
4. **Todas as fases de uma vez**, com o usuário testando no final.
