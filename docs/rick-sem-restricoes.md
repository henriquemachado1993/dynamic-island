# Rick: arquivos e o modo Sem restrições

**As quatro fases estão publicadas**, desde a versão 0.14.0. Como o Rick funciona hoje está em [rick.md](rick.md). Ao terminar cada fase, o que mudou vai para lá.

"Como é", nas tabelas, é como era antes da fase 1. Provado com testes e, no app, com uma IA de mentira em 21 passos. ❓ Falta o uso com IAs de verdade: editar, scripts e as 86 frases.

**Mudou em 28/12/2026:** um site que a pessoa pediu abre sem perguntar, mesmo depois de uma consulta, e fechar um programa virou ação simples ([rick-autonomia.md](rick-autonomia.md)).

Marcas: ❓ ainda por verificar ou decidir.

## 1. O que queremos resolver

1. O Rick só cria `.txt`, `.md` e `.csv`, em qualquer modo.
2. O texto de um arquivo para em 2.000 caracteres, e a IA não é avisada disso.
3. Ele não edita um arquivo que já existe.
4. O modo Sem perguntas só tira as perguntas: não permite nada a mais.

## 2. Permissões: como é e como fica

### O que ele pode fazer

| | Como é | Como fica |
|---|---|---|
| Criar texto (`txt`, `md`, `csv`) | Todos os modos | Igual |
| Criar página e dados (`html`, `htm`, `css`, `svg`, `json`, `xml`, `yaml`) | Não existe | **Todos os modos** |
| Editar esses arquivos | Não existe | **Todos os modos** |
| Criar e editar scripts (`js`, `py`, `ps1`, `bat`, `cmd`) | Não existe | **Só no Sem restrições** |
| Mover e renomear scripts | Recusado | **Só no Sem restrições** |
| Executar um script | Não existe | **Só no Sem restrições, sempre com clique** |
| Abrir `.exe`, instaladores, atalhos, `.reg`, `.vbs` | Recusado | Igual |
| Pastas do Windows, `AppData`, senhas e chaves | Recusado | Igual, em todos os modos |
| Apagar de vez, esvaziar a Lixeira | Não existe | Igual, em todos os modos |

O `.js` conta como script porque o Windows o executa com um duplo clique. Uma página pode ter o código dentro do próprio HTML.

### Quando ele pergunta

"Sem perguntas" passa a se chamar **Sem restrições**. Em negrito, o que muda ou é novo.

| Ação | Automático | Manual | Aceitar arquivos | Planejar | Sem perguntas (hoje) | Sem restrições (novo) |
|---|---|---|---|---|---|---|
| Ver | faz | faz | faz | faz | faz | faz |
| Fazer | faz | pergunta | faz | no plano | faz | faz |
| Criar, mover, copiar, renomear | pergunta | pergunta | faz | no plano | faz | faz |
| **Editar arquivo** | **pergunta** | **pergunta** | **faz** | **no plano** | não existe | **faz** |
| Ler um arquivo e enviar à IA | pergunta | pergunta | pergunta | pergunta | faz | faz |
| Outras sensíveis | pergunta | pergunta | pergunta | no plano | faz | faz |
| Reiniciar, desligar | clique | clique | clique | clique | após 10 s | após 10 s |
| Apagar | confirma | confirma | confirma | confirma | faz, para a Lixeira | **confirma** |
| **Criar ou editar script** | **recusa** | **recusa** | **recusa** | **recusa** | não existe | **faz** |
| **Executar script** | **recusa** | **recusa** | **recusa** | **recusa** | não existe | **clique, sempre** |

Depois de ler um texto de fora:

- Continua valendo a regra de hoje: nos outros modos, quase tudo passa a perguntar.
- **Novo:** abrir uma página do computador (`html`, `htm`, `svg`) pergunta em todos os modos, porque ela pode enviar o que foi lido para a internet. Hoje só abrir um site pergunta.

Continuam iguais: o **Faz direto** de uma conexão, que a pessoa liga por conta própria, e os prazos do modo (15 min até sem limite).

### Por que executar sempre pede clique

Um script em execução passa por fora das travas da ilha: pode apagar de vez, ler senhas e usar a internet. Sem o clique, "apagar sempre confirma" seria falso. A voz não vale, porque a TV também fala.

## 3. Limites: como é e como fica

Os números novos são ponto de partida, para ajustar depois de medir ❓.

| Limite | Como é | Como fica | Onde |
|---|---|---|---|
| O que ele fala (`say`) | 50 palavras | Igual, com o aviso de que **não vale para arquivos** | `request.rs` |
| O que aparece na tela (`show`) | 6.000 caracteres | Igual | `catalog.rs` |
| Notas, lembretes e outros textos | 2.000 caracteres | Igual | `catalog.rs` |
| **Texto de um arquivo** | 2.000 caracteres | **20.000** nas IAs da internet, **4.000** no Ollama | `catalog.rs` |
| **Ler um arquivo** | Só os 12.000 primeiros caracteres | 12.000 por vez, com **pedir a continuação** | `documents.rs` |
| **Resposta das IAs com chave** | 8.000 tokens | **16.000** | `minds/web.rs` |
| **Tempo de IA por pedido** | 120 s | **300 s** se houver arquivo; nos outros, igual | `minds/mod.rs` |
| Contexto do Ollama | 8.192 tokens, com as regras | Igual: aumentar ocupa mais memória da placa | `minds/ollama.rs` |

Também muda o que acontece ao passar do limite:

- **Como é:** a IA ouve só "fora do que aceita". Na segunda falha, o pedido termina em "respondeu de um jeito que não entendi".
- **Como fica:** o limite vai escrito na lista de ações, e o erro diz quanto veio e quanto cabe. Se ainda assim não couber, o Rick diz que o arquivo é grande demais.

O tempo maior vale enquanto a IA ainda está escrevendo, nas que mostram isso. As IAs com chave não mostram, então têm os 300 s em todo pedido.

## 4. Fases

Uma por vez, com teste. O usuário experimenta antes do commit.

### Fase 1 · Páginas e arquivos maiores ✅ no código

- Tipos novos em `documents.rs`. O teste que hoje exige recusar `.html` passa a exigir recusar só o que executa.
- Um tipo de campo próprio para texto de arquivo em `catalog.rs`, com o limite dito à IA, e o erro que explica.
- Limites de resposta e de tempo da seção 3.
- Na pergunta: nome, tamanho e o texto inteiro, com rolagem. O botão de permitir só funciona com tudo lido.
- A pergunta antes de abrir uma página depois de ler um texto (`gate.rs`).

**Passa quando** "cria uma página HTML com a minha lista de compras" funciona no Claude e no Codex, e um texto grande demais recebe uma explicação clara.

Em 24/12/2026, um pedido real em cada um: a página veio inteira, em 12 s no Claude e 34 s no Codex. ❓ Falta ver o texto grande demais com uma IA de verdade, as IAs com chave e o Ollama, e repetir as 86 frases, porque as instruções mudaram.

Entrou junto, a pedido do usuário, a tabela **O que cada modo permite**, fechada no fim de Ajustes › Rick › Permissões.

### Fase 2 · Editar ✅ no código

- Ação nova, `file.change`: o caminho, o trecho atual e o trecho novo. O trecho tem de existir uma vez só; senão, nada muda e a IA ouve por quê.
- Não exige ter lido o arquivo naquela conversa: acertar o trecho exato já prova que a IA o conhece. Se o arquivo mudou depois da pergunta, nada acontece.
- A pergunta mostra o antes e o depois.
- A versão antiga vai para a Lixeira, então dá para voltar mesmo depois de fechar a ilha. O Desfazer também funciona. Onde não há Lixeira, não edita.
- `file.read` passa a aceitar de onde continuar.

**Passa quando** "muda o título dessa página para azul" altera só aquilo, e o Desfazer devolve o arquivo idêntico.

### Fase 3 · O modo Sem restrições ✅ no código

- Novo nome e textos em todos os idiomas. O nome interno (`Free`) fica.
- Apagar arquivo, nota, lembrete ou lembrança passa a confirmar sempre.
- Scripts podem ser criados, editados, movidos e renomeados. Quem prepara a ação precisa saber o modo, o que hoje não acontece (`actions/mod.rs`).
- **Quem já usa o Sem perguntas** vê o aviso novo e aceita de novo, mesmo com ele ligado sem limite: ninguém ganha um modo mais forte sem saber.

**Passa quando** os testes da porta cobrem a tabela da seção 2, linha por linha.

### Fase 4 · Executar scripts ✅ no código

- Ação nova, `script.run`, para `ps1`, `bat`, `cmd`, `py` e `js`. Só arquivos em lugares permitidos.
- A pergunta mostra o **script inteiro** e o aviso de que **não dá para desfazer**. O que foi mostrado é o que roda: sem argumentos, e com o arquivo travado durante a execução.
- Nunca como administrador. Tem no máximo 5 minutos e um botão de parar, que encerra também o que o script abriu.
- O que ele escreve volta para a IA como texto de fora, com senhas escondidas (`passwords.rs`).
- Se o Python ou o Node não estiver instalado, o Rick avisa. O Python roda separado dos arquivos ao lado do script, que a pessoa não leu.

**Passa quando** nenhuma forma de aprovar funciona sem o clique, nem por voz, nem com o aviso da pergunta guardada, e um script que mudou depois da pergunta não roda.

### Depois, só se precisar: quem conversa e quem escreve

O Rick decidiria "criar `site.html`, com isto", e uma segunda chamada à IA escreveria só o conteúdo, com limite próprio. Resolve arquivos bem maiores e ajuda modelos pequenos, mas dá mais trabalho e demora mais. Só vale se, com 20.000 caracteres, ainda faltar espaço no uso real.

## 5. Em todas as fases

- Mudar o catálogo ou as instruções pede repetir as 86 frases em cada IA, com frases novas para arquivos. **Gasta a cota do usuário**, então só com o sim dele.
- As regras e o formato das ações juntos têm de caber na linha de comando do Windows (menos de 30.000 caracteres). Já existe um teste para isso.
- Atualizar `rick.md` (A1, A4, limites, modos e "Nunca"), `rick-arquitetura.md`, o README, a tabela de `mode-table.js` e as novidades da versão.
- Programar de verdade, com projeto e testes, continua com o Claude Code e o Codex.

## 6. Decidido em 24/12/2026

1. Executar script sempre pede um clique.
2. O Sem restrições entra no lugar do Sem perguntas, sem um sexto modo.
3. Apagar sempre confirma, também nesse modo.
