# Rick com mais autonomia

Combinado em 28/12/2026. O usuário achava o Rick "muito preso": ele se enrolava para abrir o YouTube ou um programa. Como ele funciona hoje está em [rick.md](rick.md); aqui ficam as causas, as decisões e o que falta. Ao terminar uma fase, o que mudou vai para lá.

**Situação:** as três fases estão publicadas, desde a 0.22.0.

## 1. Por que ele parecia preso

O usuário já usava o Sem restrições, então as permissões não eram a causa principal. Eram defeitos e habilidades que faltavam:

| O que acontecia | Causa |
|---|---|
| "Abre o Counter-Strike 2" abria a Steam | Os atalhos de jogos no menu Iniciar são `steam://...`, e o filtro que tira as páginas da internet tirava os jogos junto |
| A IA nunca abria adiantada, desde 25/12/2026 | A tela chamava `rick_wake` com `may_leave`, e o Tauri espera `mayLeave`. O erro só aparecia no registro de problemas |
| Perguntava antes de abrir um site pedido, até no Sem restrições | Depois de consultar qualquer coisa, todo endereço contava como suspeito |
| "Guarda um lembrete para isso, sempre que precisar abrir algo..." virava um lembrete | Bastava a palavra lembrete, mesmo sem hora |
| "Abre X" sempre esperava a IA | Nada disso era entendido no computador |
| Não clica em um vídeo nem diz quais abas estão abertas | Não existe: ele não vê o que está na tela |

## 2. Fase 1 · Abrir na hora ✅ no código

- **Qualquer programa, e não só jogos:** Discord, Gamers Club, Claude, os da Steam e os da Epic, e os atalhos da Área de Trabalho.
- **"Abre o Discord" dispensa a IA** quando o nome não deixa dúvida. Funciona por voz, digitando e sem nenhuma IA configurada.
- **Sites conhecidos pelo nome**, no navegador padrão: cerca de 80, em `known_sites.rs`. Bancos ficam de fora de propósito: abrir o errado é perigoso.
- **Um site que a pessoa pediu não pergunta mais.** Pergunta se o endereço levar algo que ela não disse.
- **Fechar um programa** não pergunta mais no Automático: é o mesmo que clicar no X, e o programa ainda pede para salvar. Forçar o fechamento não existe.

❓ Falta provar no uso real: por voz, um jogo da Steam e um da Epic abrindo de verdade, e os programas de outras lojas.

## 3. Fase 2 · Iniciativa ✅ no código

- **Tentar outro caminho.** Sem achar o programa, a IA ouve os nomes parecidos (o ouvido erra: "discorde") e a ordem de tentar o site ou os arquivos antes de desistir. Isso vai no motivo da falha, e não nas instruções, então as 86 frases não mudam.
- **Aprender o jeito da pessoa** (`opening-names.js`), de dois modos:
  - **Ela diz:** "quando eu disser CS, abre o Counter-Strike 2". Depois, basta "CS", mesmo sem o "abre".
  - **Ele descobre:** se "abre o joguinho" precisou da IA, e ela abriu uma coisa só, da próxima vez abre na hora. Vale também quando ele perguntou "qual deles?". Aparece na resposta, com Desfazer.
  - O que ela disse ganha de tudo. O que ele aprendeu perde para um programa instalado com aquele nome exato, que pode ter chegado depois.
  - Não aprende quando abriu outra coisa por não achar o programa (`is_another_way`), nem o que muda a cada vez ("o último jogo", "aquele"), nem com "Guarda sozinho" desligado. A lista fica em Ajustes › Rick › Memória.
- **Procurar dentro dos sites** (`search-words.js` e `site_searches.rs`): cerca de 20 sites. No Spotify, usa o programa, se estiver instalado. Ela abre pronta. "Toca Queen no YouTube" também clica no primeiro vídeo (fase 3); no Spotify, ainda não.
- **Escolher o navegador** (`browsers.rs`): "abre o YouTube no Edge", entre os que o Windows conhece.
- **O que já está aberto vem para a frente**, quando o nome da janela é o do programa. Pela IA, "abrir" continua abrindo outro.
- **Sempre permitir** (`always.rs`): um botão na pergunta, para uma ação em um lugar, como "criar arquivos em Downloads".

| Sempre permitir | Regra |
|---|---|
| Vale para | Criar, editar, mover, copiar e renomear arquivos em uma pasta (as de dentro não entram), e ligar ou desligar o Wi-Fi e o Bluetooth |
| Nunca vale para | Apagar, ler um arquivo, executar, desligar, sites e conexões |
| Em que modos | Automático e Aceitar arquivos. Manual e Planejar perguntam sempre |
| Depois de ler um texto de fora | Volta a perguntar |
| Quem guarda | O Rust, em `rick-always.json`. A tela só mostra e tira |
| Como se escolhe | Só com um clique, com a mesma trava do Permitir. A voz não vale |

- **Mudar um lembrete** não pergunta mais no Automático, e tem Desfazer.

❓ Falta provar no uso real: a voz, a busca no Spotify e no navegador escolhido, e a IA tentando outro caminho.

## 4. Fase 3 · Ver e clicar ✅ no código

Ler os botões e links da janela da frente pela Automação de Interface do Windows, como faz um leitor de tela, e clicar no que a pessoa pediu: "abre o segundo vídeo", "pausa", "volta". A ilha já lê os nomes das abas assim (`browser_tabs.rs`). Funciona também dentro das páginas do Chrome, como mostra a prova abaixo.

| Regra | Como fica |
|---|---|
| Ligado por padrão | Sim, com um botão para desligar (decidido em 28/12/2026) |
| Quando lê | Só no pedido que precisa disso, nunca por conta própria |
| Para onde vai | Para a IA em uso. Com o Ollama, não sai do computador |
| O que leu | Conta como texto de fora, como um arquivo: pode ter ordem escondida |
| Link, vídeo, aba | Faz |
| Enviar, comprar, excluir, publicar | Sempre pede um clique da pessoa, em qualquer modo |
| Bancos, pagamentos, campos de senha, janelas de administrador e segurança do Windows | Nunca |

### A prova no Chrome (28/12/2026)

Um programa à parte leu e clicou em um Chrome 159 próprio, com perfil vazio. O que aconteceu de verdade foi conferido por outro caminho (CDP).

| O que foi testado | Resultado |
|---|---|
| Ler só o que está à vista | YouTube: 48 itens em 40 ms. Google: 77 em 40 a 60 ms. Wikipédia: 140 em 0,3 s |
| Texto que iria para a IA | De 900 a 2.300 letras por tela, contando os botões do navegador |
| Clicar no segundo vídeo da busca | Abriu o certo e começou a tocar |
| Pausar pelo botão da página, e Voltar pelo do navegador | Funcionaram |
| Clicar | Sem mexer no mouse e sem precisar do foco |
| Campo de senha | Vem marcado como senha, e o valor só com bolinhas |

O que a prova ensinou, para construir:

- **"Comprar agora" foi clicado sem nenhuma barreira.** Só a nossa regra separa esse botão dos outros.
- **A primeira leitura vem sem a página:** o Chrome começa a montá-la quando alguém pergunta. É preciso ler de novo, cerca de meio segundo depois.
- **Janela totalmente coberta por outra não mostra a página.** Só vale a da frente.
- **Avisos do Chrome são janelas à parte**, como o de traduzir. Ler "a primeira janela do programa" pega a errada.
- **Item sem papel definido não aparece:** um `div` que só reage ao clique não é visto por leitor de tela nenhum.
- **Ler a página toda** traz demais: 4.838 itens e 138 mil letras na Wikipédia. Só vai o que está à vista.

❓ Não provado: outros navegadores, Discord e Spotify, vídeo em tela cheia e quanto a leitura pesa no Chrome.

### Como ficou

| Parte | O que faz |
|---|---|
| `sight/reader.rs` | Lê o que está à vista e clica. Nunca lê o que está escrito em um campo |
| `sight/closed.rs` | Onde ele não olha nem clica: programas, sites, partes do endereço (`checkout`, `login`), página com campo de senha ou de cartão, programa de administrador e navegador sem endereço conhecido |
| `sight/guarded.rs` | Os botões que esperam o clique da pessoa em todos os modos, até no Sem restrições |
| `sight/pick.rs` | Da frase para uma coisa só: "o segundo vídeo", "a aba do Gmail". Com dúvida, não escolhe |
| `screen-words.js` | Tira da frase o que clicar, sem IA |
| `rick-sight.js` | O botão de desligar, em Ajustes › Rick › Permissões |

- **Pela IA** são duas ações: `screen.look` (até 150 itens, numerados) e `screen.click`, com a linha inteira. O número e o nome têm de combinar, e a janela tem de ser a mesma.
- **O que foi mostrado é o que é clicado:** a janela é lida de novo na hora, e se a coisa mudou nada acontece.
- **"Voltar" e a aba** são do navegador; "vídeo" é um link com a duração no nome, como faz o YouTube. Em outros sites, escolhe a IA.
- **As abas da ilha ganham** das do navegador: "vai para a aba do sistema" abre a da ilha.
- **"Ver", "achar" e "meus" não são busca em site:** "ver as notificações no GitHub" continua com a ilha ou com a IA.
- **A trava dos botões erra para o lado de perguntar:** "Aceitar", "Baixar" e "Salvar" também esperam. "Próxima página", "Replay" e "Comentários" só dizem o que há ali, e não esperam (`ONLY_NAMES`). Um link com nome longo também não, porque costuma ser um título.
- **Ele não digita em campos.** Fica para depois, separado.

**Ligado por padrão é uma exceção** à regra do projeto de que nada sai do computador antes de a pessoa ligar. A exceção está no `CLAUDE.md`, na tabela de privacidade do README e nas novidades da versão, que avisam quem já usa a ilha.

### Depois de ler, no Sem restrições

Decidido em 28/12/2026, depois da revisão: uma página podia esconder uma ordem que esse modo cumpria sem perguntar. Em vez de perguntar tudo, ele **avisa e deixa cancelar** (`countOnceTold`):

1. Diz "Vou mover 3 itens, para Documentos. Diga cancela se não quiser", também com um jogo na frente.
2. Os 10 segundos só começam quando ele termina de falar. Se a pessoa está falando, ele espera ouvir.
3. "Cancela", o botão Cancelar ou o "Fazer agora". Sem resposta, ele segue.

| Depois de ler a tela ou outro texto | O que faz |
|---|---|
| O que não faz mal (`HARMLESS`) | Faz |
| Criar, editar, mover arquivos, abrir ou fechar programas, Wi-Fi | Avisa e conta |
| Ler um arquivo; gravar em uma conexão o que veio de outro lugar | Pergunta: o que saiu do computador não volta |
| Desligar, abrir páginas | Pergunta, como antes |

Se ele não puder falar e a ilha estiver escondida, ninguém ficaria sabendo: então vira pergunta e espera. Acaba depois de 5 minutos sem um pedido.

## 5. O que continua proibido

Senhas, pagamentos, apagar de vez, enviar mensagens em nome da pessoa, comando livre, mexer na segurança do Windows e obedecer a ordens escondidas em textos. Apagar e executar um script sempre pedem um clique.
