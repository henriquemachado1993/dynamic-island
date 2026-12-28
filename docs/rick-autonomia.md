# Rick com mais autonomia

Combinado em 28/12/2026. O usuário achava o Rick "muito preso": ele se enrolava para abrir o YouTube ou um programa. Como ele funciona hoje está em [rick.md](rick.md); aqui ficam as causas, as decisões e o que falta. Ao terminar uma fase, o que mudou vai para lá.

**Situação:** as fases 1 e 2 estão no código, ainda não publicadas. A fase 3 é plano.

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
  - Não aprende o que muda a cada vez ("o último jogo", "aquele"), nem com "Guarda sozinho" desligado. A lista fica em Ajustes › Rick › Memória.
- **Procurar dentro dos sites** (`search-words.js` e `site_searches.rs`): cerca de 20 sites. No Spotify, usa o programa, se estiver instalado. **Só abre a busca pronta:** escolher e tocar o resultado depende da fase 3.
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

## 4. Fase 3 · Ver e clicar

Ler os botões e links da janela da frente pela Automação de Interface do Windows, como faz um leitor de tela, e clicar no que a pessoa pediu: "abre o segundo vídeo", "pausa", "volta". A ilha já lê os nomes das abas assim (`browser_tabs.rs`). ❓ Falta provar dentro das páginas do Chrome: é o primeiro passo da fase.

| Regra | Como fica |
|---|---|
| Ligado por padrão | Sim, com um botão para desligar (decidido em 28/12/2026) |
| Quando lê | Só no pedido que precisa disso, nunca por conta própria |
| Para onde vai | Para a IA em uso. Com o Ollama, não sai do computador |
| O que leu | Conta como texto de fora, como um arquivo: pode ter ordem escondida |
| Link, vídeo, aba | Faz |
| Enviar, comprar, excluir, publicar | Sempre pede um clique da pessoa, em qualquer modo |
| Bancos, pagamentos, campos de senha, janelas de administrador e segurança do Windows | Nunca |

**Ligado por padrão é uma exceção** à regra do projeto de que nada sai do computador antes de a pessoa ligar. Quando a fase 3 for feita, a exceção entra no `CLAUDE.md`, na tabela de privacidade do README e nas novidades da versão, que avisam quem já usa a ilha.

## 5. O que continua proibido

Senhas, pagamentos, apagar de vez, enviar mensagens em nome da pessoa, comando livre, mexer na segurança do Windows e obedecer a ordens escondidas em textos. Apagar e executar um script sempre pedem um clique.
