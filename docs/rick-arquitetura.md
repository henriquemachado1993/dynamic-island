# Arquitetura do Rick, em desenhos

Um mapa para entender o Rick antes de abrir o código. As regras, as medidas e o que falta estão no documento oficial, [rick.md](rick.md): se os dois discordarem, vale aquele. Ao mudar uma parte desenhada aqui, mude o desenho também.

Os desenhos são em Mermaid: o GitHub os mostra sozinho, e no VS Code basta uma extensão de Mermaid.

## 1. As partes

A tela conversa com a pessoa. Os Pedidos rápidos, para quem baixou o modelo, resolvem o que é simples. O Rust decide o que a IA pode fazer. A IA só responde texto e nunca age sozinha.

```mermaid
flowchart TB
    pessoa([Pessoa])

    subgraph pc["Neste computador"]
        subgraph ilha["Programa da ilha"]
            tela["Tela<br/>src/rick"]
            nucleo["Núcleo em Rust<br/>src-tauri/src/rick"]
        end
        ouvido["Ouvido<br/>processo à parte<br/>--rick-ears"]
        voz["Voz escolhida<br/>Windows, Pocket TTS<br/>ou Supertonic"]
        windows["Windows<br/>arquivos, programas,<br/>janelas, sites, energia"]
        atalho["Pedidos rápidos, opcional<br/>processo à parte<br/>--rick-hunch"]
        local["IA local<br/>Ollama"]
    end

    sistemas["Sistemas conectados<br/>por MCP"]
    nuvem["IA da internet<br/>Claude, Codex, Copilot,<br/>Grok, Antigravity<br/>ou chave de API"]

    pessoa -- "digita ou clica" --> tela
    pessoa -- "fala" --> ouvido
    ouvido -- "texto" --> nucleo
    nucleo <-- "pedidos e bilhetes" --> tela
    nucleo <-- "o que a frase<br/>quer dizer?" --> atalho
    nucleo -- "ações permitidas" --> windows
    nucleo -- "resposta" --> voz
    voz -- "som" --> pessoa
    nucleo <-- "só texto" --> nuvem
    nucleo <-- "só texto" --> local
    nucleo <-- "usos permitidos,<br/>com a chave do cofre" --> sistemas
```

- **Quem se conecta aos outros sistemas é a ilha**, e não a IA: assim todas usam os mesmos, pela mesma porta, e nenhuma vê uma chave ([rick-conexoes.md](rick-conexoes.md)).
- **O áudio nunca sai do computador.** Para a IA vai só o texto.
- **O ouvido é um processo separado.** Se quebrar, a ilha continua, e a memória dele é devolvida quando o microfone fecha.
- **Pedidos rápidos** também rodam em um processo à parte. O modelo só escolhe uma intenção de uma lista fechada: não escreve, não age e não usa a internet. Não tem relação com o Ollama.
- **Pocket TTS e Supertonic** também rodam em processos à parte, e só enquanto o microfone está aberto.

## 2. Um pedido por voz, do começo ao fim

```mermaid
sequenceDiagram
    actor P as Pessoa
    participant T as Tela
    participant O as Ouvido
    participant R as Núcleo em Rust
    participant A as Pedidos rápidos
    participant IA
    participant V as Voz

    P->>T: clica na esfera ou usa o atalho do teclado
    T->>R: abre o ouvido, a voz, os Pedidos rápidos e a IA
    Note over R,IA: a IA abre sem receber nada
    P->>O: fala
    O->>T: texto do que foi dito
    alt comando que a tela lê, como "volume 30"
        T->>T: faz na hora
    else abrir pelo nome, ou procurar em um site
        T->>R: só o nome, ou as palavras e o lugar
        R->>R: acha na lista, confere a permissão e abre
    else o modelo pequeno tem certeza
        T->>A: a frase, passando pelo Rust
        A-->>T: a intenção e a certeza
        T->>T: a ilha faz ou responde
    else qualquer dúvida, ou sem o modelo pequeno
        T->>R: pedido
        loop até terminar, no máximo 10 vezes
            R->>IA: pedido ou resultado
            IA-->>R: resposta e ações desejadas
            R->>R: confere a lista e a permissão
            opt precisa perguntar
                R->>T: pergunta
                P-->>T: sim ou não
                T-->>R: resposta
            end
            R->>R: faz, ou manda a tela fazer
        end
        R-->>T: resposta e o que foi feito
    end
    T->>V: lê a resposta em voz alta
    V-->>P: som
```

Digitando, o caminho é o mesmo, sem o ouvido e sem a voz.

### Quem responde o quê

O pedido para no primeiro que resolve. Na dúvida, segue adiante: entender errado é pior do que esperar.

```mermaid
flowchart TD
    pedido["Pedido"] --> palavras{"A tela entende<br/>pelas palavras?<br/>command-words.js"}
    palavras -- sim --> ilha["A ilha faz<br/>ou responde"]
    palavras -- não --> abrir{"É para abrir um programa<br/>ou site, ou procurar nele,<br/>sem dúvida no nome?<br/>opening-words.js"}
    abrir -- sim --> porta
    abrir -- não --> temos{"Modelo pequeno baixado,<br/>e o modo não é<br/>Manual nem Planejar?"}
    temos -- não --> ia["A IA escolhida"]
    temos -- sim --> certeza{"Tem certeza?<br/>hunch-reader.js"}
    certeza -- "dúvida, dois pedidos,<br/>valor que faltou" --> ia
    certeza -- sim --> ilha
    ia -- "pede uma ação" --> porta["A porta da parte 3"]
    porta --> ilha
    ilha --> pc["🖥 computador<br/>no pé da resposta"]
    ia --> marca["☁ nuvem, se a IA<br/>é da internet"]
```

- **Abrir na hora passa pela porta**, como um pedido da IA, mas a tela só manda o nome: o programa ou o site sai de listas do Rust (`at_once.rs`). Funciona sem nenhuma IA.
- **Os Pedidos rápidos não passam pela porta.** Por isso só olham, ou fazem o que se desfaz fácil. Arquivos, programas, apagar e desligar nunca entram nele.
- **O que a ilha encontrou não vai para a IA.** Ela só fica sabendo do que foi pedido (`told-orders.js`).
- **O desenho no pé da resposta** (`answered-where.js`) só se explica com o mouse em cima.

### O que a ilha conta, e a quem

Os Pedidos rápidos e a IA leem a ilha pelas mesmas funções. A diferença é quem escreve a frase.

```mermaid
flowchart LR
    clima["Clima de<br/>qualquer cidade<br/>weather-ask.js"]
    sistema["Aba Sistema<br/>system-ask.js"]
    fatos["Mensagens, agentes<br/>e GitHub<br/>island-facts.js"]
    respostas["Respostas prontas<br/>da ilha<br/>hunch-answers.js<br/>hunch-system.js"]
    olhares["O que a IA recebe<br/>rick-sights.js<br/>rick-system.js"]
    texto["Texto das<br/>mensagens"]
    pessoa([Pessoa])
    ia["IA"]

    clima --> respostas
    sistema --> respostas
    fatos --> respostas
    clima --> olhares
    sistema --> olhares
    fatos -- "de mensagens, só<br/>o primeiro nome,<br/>o app e quantas" --> olhares
    respostas --> pessoa
    olhares --> ia
    ia --> pessoa
    texto -- "a ilha lê e mostra,<br/>e a IA nunca recebe" --> pessoa
```

- **A aba Sistema só mede quando alguém olha.** `system-ask.js` liga a medida pelo tempo de uma leitura e desliga em seguida.

### Quando a IA muda

```mermaid
flowchart LR
    conversa["A conversa, do Rick<br/>últimas 8 trocas, 24 horas<br/>conversation.rs"]
    vez{"De quem é a vez<br/>round.rs"}
    principal["IA principal"]
    reserva["IA reserva"]
    descanso["Descanso<br/>10 min no limite<br/>1 min sem resposta<br/>resting.rs"]

    conversa -- "o que ela não ouviu" --> vez
    vez --> principal
    principal -- "no limite ou fora do ar" --> descanso
    descanso -- "enquanto isso" --> reserva
    principal -- "resposta" --> conversa
    reserva -- "resposta" --> conversa
```

- **A conversa não é da IA.** Quem assume ouve as trocas que perdeu e o que já foi feito, para não repetir.
- **Se algo já foi feito no pedido**, ele para e avisa, em vez de passar para outra.
- **O que era "só neste computador"** não vai para uma IA da internet, nem dentro da conversa.

## 3. O que decide se uma ação é feita

Toda ação passa por esta porta. A IA não escolhe o nível de permissão, e o que não está na lista não existe.

```mermaid
flowchart TD
    ia["A IA pede uma ação"] --> lista{"Está na lista fechada?<br/>catalog.rs"}
    lista -- não --> recusa["Recusada<br/>a IA tenta de novo"]
    lista -- sim --> confere{"É possível e permitido?<br/>places.rs, secrets.rs, tela"}
    confere -- não --> recusa
    confere -- sim --> porta{"O que diz a porta?<br/>gate.rs"}
    porta -- "nunca" --> recusa
    porta -- "fazer" --> faz["Faz, e oferece Desfazer<br/>quando dá para voltar"]
    porta -- "perguntar" --> sempre{"Está no<br/>Sempre permitir?<br/>always.rs"}
    sempre -- sim --> faz
    sempre -- não --> pergunta["Pergunta<br/>por clique ou, em<br/>alguns casos, por voz"]
    porta -- "clique" --> clique["Apagar, executar script<br/>ou botão que compra,<br/>envia ou apaga<br/>só com clique"]
    porta -- "contagem" --> contagem["Desligar, ou agir depois<br/>de ler um texto<br/>10 s para dizer não"]
    pergunta -- sim --> faz
    clique -- sim --> faz
    contagem -- "ninguém disse não" --> faz
    pergunta -- não --> para["Nada é feito"]
    clique -- não --> para
    contagem -- não --> para
```

Apagar tem uma exceção, escolhida pela pessoa: o Faz direto de uma conexão.

Executar um script só existe no Sem restrições, sempre com clique. Nos outros modos, é recusado.

Nos sistemas conectados, o tipo é o que a pessoa escolheu para aquele uso (`connections/uses.rs`).

A porta olha três coisas:

| O que olha | Exemplos |
|---|---|
| **O tipo da ação** | ver, fazer, mexer em arquivo, sensível, apagar, executar, desligar |
| **O modo escolhido** | automático, manual, arquivos, plano ou sem restrições |
| **Se a conversa leu algo de fora** | depois de ler um texto alheio, quase tudo passa a perguntar, menos o que não faz mal, como volume, timers e tema (`HARMLESS`) |

Abrir uma página do computador (`html`, `svg`) depois de ler um texto pergunta em todos os modos. Abrir um site depois de uma consulta também, se o endereço levar algo que a pessoa não disse.

### Onde ele acha um programa

```mermaid
flowchart LR
    nome["O nome,<br/>como se fala"] --> acha["programs.rs<br/>o mais parecido"]
    dela["taught.rs<br/>os nomes que a<br/>pessoa ensinou"] --> acha
    apelidos["other_names.rs<br/>apelidos e o nome<br/>em outro idioma"] --> acha
    menu["Menu Iniciar"] --> lista["installed_programs.rs<br/>sem repetidos nem<br/>desinstaladores"]
    lojas["Steam e Epic<br/>store_games.rs"] --> lista
    mesa["Área de Trabalho<br/>desktop_links.rs"] --> lista
    lista --> acha
    acha -- "um só" --> abre["Abre"]
    acha -- "nenhum, ou dois iguais" --> ia["A IA explica<br/>ou pergunta qual"]
```

**Sempre permitir** só vale no Automático e no Aceitar arquivos, para mexer em arquivos de uma pasta e para o Wi-Fi e o Bluetooth, e nunca depois de ler um texto.

### Ver e clicar na janela da frente

```mermaid
flowchart LR
    frase["'Abre o segundo vídeo'"] --> ligado{"Está ligado?"}
    ligado -- não --> nada["Não olha"]
    ligado -- sim --> fechado{"Banco, pagamento,<br/>senha, administrador?<br/>closed.rs"}
    fechado -- sim --> nada
    fechado -- não --> le["Lê o que está à vista<br/>reader.rs"]
    le --> acha{"É uma coisa só?<br/>pick.rs"}
    acha -- não --> ia["A IA olha e escolhe"]
    acha -- sim --> botao{"Compra, envia,<br/>publica ou apaga?<br/>guarded.rs"}
    ia --> botao
    botao -- sim --> espera["Espera o clique<br/>da pessoa"]
    botao -- não --> clica["Lê de novo,<br/>confere e clica"]
```

A contagem só existe no modo Sem restrições: para desligar, e para o que ele faria sozinho depois de ler um texto. Começa quando ele termina de avisar. Nos outros, desligar e reiniciar perguntam.

## 4. De quem é a vez de falar

```mermaid
stateDiagram-v2
    state "Microfone aberto" as aberto
    state "Ouvindo" as ouvindo
    state "Pausa: terminou?" as pausa
    state "Pensando" as pensando
    state "Falando" as falando
    state "Falando, em pausa" as segurando

    [*] --> aberto: esfera ou atalho do teclado
    aberto --> ouvindo: alguém fala
    ouvindo --> aberto: era só barulho
    ouvindo --> pausa: 0,35 s de silêncio
    pausa --> ouvindo: voltou a falar
    pausa --> pensando: o tom e a última palavra dizem que acabou
    pensando --> ouvindo: continuou logo depois, completa o pedido
    pensando --> falando: resposta pronta
    falando --> aberto: terminou
    falando --> segurando: alguém fala por cima
    segurando --> falando: barulho ou "aham"
    segurando --> aberto: "para" ou "chega"
    segurando --> pensando: novo pedido
    aberto --> [*]: silêncio de 1, 2 ou 5 min
```

- **Quanto esperar na pausa** depende do ritmo escolhido (`pace.rs`).
- **Falar por cima** só funciona com fone, ou se a pessoa escolher Sempre. Perguntas são lidas até o fim.

## 5. Por dentro do ouvido

Tudo em `src-tauri/src/rick/voice/`.

```mermaid
flowchart LR
    mic["Microfone"] --> silero["Silero<br/>voz ou barulho?"]
    silero --> fala["utterance.rs<br/>começo e fim<br/>da fala"]
    fala --> parakeet["Parakeet<br/>escreve"]
    fala --> turn["Smart Turn<br/>pelo tom,<br/>acabou?"]
    parakeet --> ritmo["pace.rs<br/>quanto<br/>esperar"]
    turn --> ritmo
    ritmo --> texto["Texto<br/>pronto"]
```

## 6. Por dentro dos Pedidos rápidos

Tudo em `src-tauri/src/rick/hunch/`. O modelo só vem se a pessoa pedir, nos ajustes ou na apresentação.

```mermaid
flowchart LR
    subgraph uma["Uma vez, ao baixar"]
        original["Modelo original<br/>de quem o publica"] --> corte["cut.rs<br/>deixa só português<br/>e inglês"]
        corte --> selo{"Selo<br/>confere?"}
        selo -- sim --> pronto["Modelo<br/>cortado"]
        selo -- não --> fora["Apagado,<br/>e a tela avisa"]
    end
    subgraph cada["A cada pedido"]
        frase["Frase"] --> numeros["runner.rs<br/>o sentido<br/>em números"]
        numeros --> cabeca["head.rs<br/>41 intenções"]
        cabeca --> resultado["Intenção<br/>e certeza"]
    end
    pronto --> numeros
```

- **Dois modelos à escolha:** o EmbeddingGemma, recomendado, baixa junto o que o faz rodar (ONNX Runtime, da Microsoft). O e5-base roda no próprio Windows. Nenhum precisa do Ollama nem de Python.
- **Abre com o microfone ou ao digitar.** Termina quando o microfone fecha, ou após 3 minutos sem pedido, e a memória volta.
- **Ensinar frases novas** é feito em `scripts/hunch/`, fora da ilha: só muda o `.head`, que vai dentro do programa.

## 7. Por dentro da voz

Tudo em `src-tauri/src/rick/voice/speech/`. As três vozes cumprem o mesmo contrato, então o resto não precisa saber qual está falando. A voz fala no idioma da resposta, que a IA informa junto com ela. Antes dela, `spoken/` passa para palavras o que está em números, medidas e nomes em inglês; a tela continua com o que foi escrito.

```mermaid
flowchart LR
    resposta["Resposta<br/>'São 14:35'"] --> falado["spoken/<br/>'quatorze horas e<br/>trinta e cinco'"]
    nomes["Nomes que a<br/>pessoa ensinou"] --> falado
    falado --> speaker["speaker.rs<br/>usa a voz<br/>escolhida"]
    speaker --> contrato{{"Contrato<br/>Mouth"}}
    contrato --> pocket["pocket_tts.rs"]
    contrato --> supertonic["supertonic.rs"]
    contrato --> win["windows_voice.rs<br/>é a reserva"]
    pocket --> velocidade["stretch.rs<br/>velocidade"]
    supertonic --> velocidade
    win --> velocidade
    velocidade --> player["player.rs<br/>toca, pausa<br/>e corta"]
```

## 8. Onde encaixar algo novo

Três partes seguem a mesma ideia: um contrato, uma lista e um arquivo para cada opção. Para acrescentar, não é preciso mexer nas que já existem.

| O que é novo | Contrato | Lista | O que criar |
|---|---|---|---|
| **IA** | `Mind` | `MAKERS`, em `minds/mod.rs` | Um arquivo em `minds/` |
| **Voz** | `Mouth` | `MAKERS`, em `voice/speech/mod.rs` | Um arquivo em `voice/speech/`, os textos e um exemplo por voz |
| **Ação do computador** | `Prepared` | `PREPARERS`, em `actions/mod.rs`, e `ACTIONS`, em `catalog.rs` | A função em `actions/` e o texto na tela |
| **Site ou apelido de programa** | Um nome e um lugar | `SITES`, em `known_sites.rs`, ou `ALSO_CALLED`, em `other_names.rs` | Uma linha |
| **Site para procurar dentro** | Os nomes e o endereço da busca | `SEARCHES`, em `site_searches.rs` | Uma linha |
| **Ação da ilha** | `level`, `says` e `run` | `ACTIONS`, em `catalog.rs`, e `ISLAND_ACTIONS` ou `RICK_LOOKS`, na tela | Uma entrada em `src/rick/actions/` |
| **Intenção dos Pedidos rápidos** | Uma ordem ou uma resposta | `HUNCH_ORDERS`, em `hunch-reader.js`, ou `HUNCH_ANSWERS`, em `hunch-answers.js` | Exemplos e provas em `scripts/hunch/`, e treinar de novo |

As duas últimas são da ilha, e não seguem um arquivo para cada opção.

O passo a passo de cada uma está em [rick.md](rick.md), nas partes A3 (IA e ação) e 8 (voz).
