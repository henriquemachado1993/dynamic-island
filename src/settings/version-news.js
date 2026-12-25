/* What changed in each version, for whoever uses the island: the newest first, in every language of the island. `news` are
   [what, where it is or how to use it], and `fixed` only what. What is not published yet goes in one called 'next', and
   the release gives it its number and its day (scripts/release-news.js). */

const VERSION_NEWS = [
  { version: '0.19.0', date: '2026-12-25',
    pt: {
      news: [['A aba Clima tem o céu de verdade ao fundo', 'Muda aos poucos com a hora, a temperatura, as nuvens e a chuva, e só se move com a aba aberta'], ['Acompanhe o clima de até 8 lugares', 'Em Clima › Ver tudo › Adicionar. A estrela escolhe o principal, que aparece na ilha fechada'], ['Ver tudo mostra a previsão completa', 'Na aba Clima: 10 dias, qualidade do ar, UV, vento, sol, lua e, para quem quiser, os dados técnicos']],
      fixed: ['A bola do Rick fica solta ao lado da ilha, um pouco maior e sem a borda preta']
    },
    en: {
      news: [['The Weather tab has the real sky behind it', 'It changes little by little with the hour, the temperature, the clouds and the rain, and only moves while the tab is open'], ['Follow the weather of up to 8 places', 'In Weather › See all › Add. The star picks the main one, which the closed island shows'], ['See all shows the whole forecast', 'In the Weather tab: 10 days, air quality, UV, wind, sun, moon and, for who wants them, the technical data']],
      fixed: ['Rick\'s ball floats free beside the island, a little larger and without the black border']
    } },
  { version: '0.18.0', date: '2026-12-25',
    pt: {
      news: [['A ilha tem temas: claro, escuro, seis cores prontas ou o seu', 'Em Ajustes › Aparência. Ela também pode seguir o modo claro ou escuro do Windows'], ['A cor da ilha pode ser a do Windows', 'Em Ajustes › Aparência › Cor. Muda junto quando você trocar no Windows']],
      fixed: []
    },
    en: {
      news: [['The island has themes: light, dark, six ready colors or your own', 'In Settings › Appearance. It can also follow the light or dark mode of Windows'], ['The color of the island can be the one of Windows', 'In Settings › Appearance › Color. It changes along when you change it in Windows']],
      fixed: []
    } },
  { version: '0.17.0', date: '2026-12-25',
    pt: {
      news: [['Os ícones mostram o nome em uma dica com o visual da ilha', 'Passe o mouse e espere meio segundo. Um texto cortado também aparece inteiro'], ['A atualização acontece no próprio aviso', 'Mostra o quanto já baixou, e o botão O que muda leva às novidades'], ['Continue a conversa com o Rick digitando, logo abaixo da resposta', 'O campo aparece com o microfone fechado'], ['Quando uma IA falha, o Rick diz qual foi e o que fazer', 'Com os botões Tentar de novo e Escolher uma IA'], ['O Rick mostra que está pensando', 'Depois de 8 segundos, diz qual IA está demorando']],
      fixed: ['A aba Agora diz por que o clima não aparece, em vez de oferecer ligar o que já está ligado', 'O botão Acordado agora se chama Não dormir, que é o que ele faz', 'O botão de criar nota agora é um +', 'Sair e as configurações de localização parecem botões', 'Os Ajustes têm títulos e resumos iguais em todas as páginas, e a página Geral está em grupos', 'Os cartões dos lembretes seguem o visual do resto da ilha', 'Cada linha da aba Foco tem o seu ícone', 'Na lista de notas, a hora não se mistura mais com o texto', 'O Bluetooth do próprio computador não aparece mais como um aparelho de som conectado', 'A data, as posições da ilha e o círculo dos lembretes ficaram mais fáceis de clicar', 'O limite do Claude só aparece na aba Agora depois de algum uso', 'A resposta do Rick tem um botão de fechar', 'O botão de permissão do Rick diz o que vai fazer, e é vermelho para apagar, reiniciar e desligar', 'O aviso com a resposta do Rick mostra duas linhas', 'As letras pequenas do Rick ficaram mais fáceis de ler', 'Sem o microfone, o Rick aparece como pronto para usar por escrito, em vez de mostrar um alerta', 'Nos ajustes do Rick, Ouvir e Falar agora se chamam Microfone e Voz dele', 'Em Ajustes › Rick › Memória, cada botão de apagar diz o que apaga e o que fica', 'As lembranças, os dias e as conexões do Rick ficaram mais fáceis de clicar']
    },
    en: {
      news: [['Icons show their name in a tip that looks like the island', 'Point at one and wait half a second. A text cut short also shows itself whole'], ['Updating happens in the notice itself', 'It shows how much was downloaded, and What changes leads to the news'], ['Go on with Rick by typing, right under the answer', 'The field is there while the microphone is closed'], ['When an AI fails, Rick says which one and what to do', 'With the buttons Try again and Choose an AI'], ['Rick shows that he is thinking', 'After 8 seconds, he says which AI is taking long']],
      fixed: ['The Now tab says why there is no weather, instead of offering to turn on what is already on', 'In Portuguese, the button that keeps the computer awake has a clearer name', 'The button to create a note is now a +', 'Quit and the location settings look like buttons', 'The settings have the same titles and summaries on every page, and General is in groups', 'The cards of the reminders look like the rest of the island', 'Each line of the Focus tab has an icon of its own', 'In the list of notes, the time no longer blends into the text', 'The Bluetooth of the computer itself is no longer listed as a sound device', 'The date, the positions of the island and the circle of the reminders are easier to click', 'The limit of Claude is on the Now tab only after some use', 'The answer of Rick has a button to close it', 'The permission button of Rick says what it will do, and is red for deleting, restarting and shutting down', 'The notice with the answer of Rick shows two lines', 'The small print of Rick is easier to read', 'Without the microphone, Rick shows as ready to use by typing, instead of an alert', 'In the settings of Rick, Hearing and Speaking are now Microphone and His voice', 'In Settings › Rick › Memory, each delete button says what goes and what stays', 'The memories, the days and the connections of Rick are easier to click']
    } },
  { version: '0.16.0', date: '2026-12-25',
    pt: {
      news: [['Uma apresentação ajuda a configurar a ilha na primeira vez', 'Aparência, o que ligar, agentes de IA e o Rick. Para ver de novo: Ajustes › Geral › Rever a apresentação']],
      fixed: ['Escolher entre Uso geral e Também programo volta a funcionar, em Ajustes › Abas']
    },
    en: {
      news: [['An introduction helps set up the island the first time', 'Appearance, what to turn on, AI agents and Rick. To see it again: Settings › General › See the introduction again']],
      fixed: ['Choosing between Everyday and I also code works again, in Settings › Tabs']
    } },
  { version: '0.15.1', date: '2026-12-25',
    pt: {
      news: [],
      fixed: ['A ilha procura versões novas sempre que abre, e um ponto nos Ajustes lembra quem perdeu o aviso']
    },
    en: {
      news: [],
      fixed: ['The island looks for new versions each time it opens, and a dot on Settings reminds who missed the notice']
    } },
  { version: '0.15.0', date: '2026-12-25',
    pt: {
      news: [['O Rick pode conhecer o seu computador', 'Para “meu PC roda esse jogo?”. Começa desligado: ligue em Ajustes › Rick › Memória, onde você vê tudo o que vai'], ['O Rick lembra das conversas de outros dias', 'Peça “continua aquilo de ontem”. Escolha por quanto tempo guardar em Ajustes › Rick › Memória'], ['O Rick guarda sozinho o que importa sobre você', 'Conte uma vez e ele lembra. Veja, corrija ou desligue em Ajustes › Rick › Memória'], ['O Rick sabe do que você pediu com os comandos simples', 'Depois de “timer 20 min café”, diga “agora faz de 10”'], ['O Rick esquece a conversa quando você pedir', 'Diga ou digite “esquece essa conversa”']],
      fixed: ['Com o Ollama, o Rick não esquece mais as suas instruções em conversas longas', 'O Rick não guarda mais uma senha dita em uma frase, como “a senha do wifi é...”', 'O Rick não perde mais o assunto quando troca de IA, quando uma falha acontece ou depois de 5 minutos parado', 'Uma IA no limite não atrasa mais cada pedido ao Rick', 'O Rick não move nem copia mais pastas para onde o PowerShell as executa sozinho', 'O Rick recusa scripts que mostrariam uma coisa na tela e fariam outra', 'O Rick não copia mais a sua pasta pessoal inteira, que levava junto senhas e dados de programas', 'Parar um pedido ao Rick não apaga mais a conversa', 'Os programas conectados ao Rick fecham também quando um pedido falha', 'Uma gravação de tela interrompida não se perde mais quando o disco está cheio']
    },
    en: {
      news: [['Rick can know your computer', 'For “does my PC run this game?”. It starts off: turn it on in Settings › Rick › Memory, where you see all that goes'], ['Rick remembers the conversations of other days', 'Ask “go on with what we did yesterday”. Choose how long to keep them in Settings › Rick › Memory'], ['Rick keeps by himself what matters about you', 'Tell him once and he remembers. See, correct or turn it off in Settings › Rick › Memory'], ['Rick knows what you asked with the simple orders', 'After “timer 20 min tea”, say “now make it 10”'], ['Rick forgets the conversation when you ask', 'Say or type “forget this conversation”']],
      fixed: ['With Ollama, Rick no longer forgets your instructions in long conversations', 'Rick no longer keeps a password said in a sentence, such as “the wifi password is...”', 'Rick no longer loses the subject when he changes AI, when something fails or after 5 idle minutes', 'An AI at its limit no longer delays every request to Rick', 'Rick no longer moves or copies folders to where PowerShell runs them by itself', 'Rick refuses scripts that would show one thing on the screen and do another', 'Rick no longer copies your whole personal folder, which took passwords and data of programs along', 'Stopping a request to Rick no longer forgets the conversation', 'The programs connected to Rick also close when a request fails', 'A screen recording that was interrupted is no longer lost when the disk is full']
    } },
  { version: '0.14.0', date: '2026-12-24',
    pt: {
      news: [
        ['O Rick cria páginas HTML e arquivos maiores', 'Peça “cria uma página com a minha lista de compras”. Também CSS, SVG, JSON, XML e YAML'],
        ['O Rick edita arquivos de texto e páginas', 'Mostra o antes e o depois, com Desfazer. A versão antiga vai para a Lixeira'],
        ['O Sem perguntas virou Sem restrições', 'O Rick também cria scripts. Apagar agora sempre pede um clique. Libere de novo em Ajustes › Rick › Permissões'],
        ['O Rick executa scripts, com o seu clique', 'Só no Sem restrições, depois de mostrar o script inteiro'],
        ['Veja o que cada modo do Rick permite', 'Em Ajustes › Rick › Permissões, no fim da página']
      ],
      fixed: []
    },
    en: {
      news: [
        ['Rick makes HTML pages and bigger files', 'Ask “make a page with my shopping list”. CSS, SVG, JSON, XML and YAML too'],
        ['Rick edits text files and pages', 'He shows the before and after, with Undo. The old version goes to the Recycle Bin'],
        ['No questions is now Unrestricted', 'Rick also writes scripts. Deleting now always needs a click. Unlock it again in Settings › Rick › Permissions'],
        ['Rick runs scripts, with your click', 'Only in Unrestricted, after showing the whole script'],
        ['See what each mode of Rick allows', 'In Settings › Rick › Permissions, at the end of the page']
      ],
      fixed: []
    } },
  { version: '0.13.0', date: '2026-12-24',
    pt: {
      news: [['Veja aqui o que mudou em cada versão', 'E, quando chegar uma nova, o que muda antes de atualizar']],
      fixed: ['Cancelar um pedido ao Rick funciona mesmo com a IA ainda abrindo', 'Um sistema conectado que não responde não atrasa mais cada pedido ao Rick, nem o fechar da ilha', 'O Rick esconde da IA as senhas das suas notas e lembranças', 'Mudar uma conexão do Rick só troca a chave se a nova funcionar', 'Dizer “não” ao Rick vale mesmo com a pergunta guardada como aviso', 'O Rick reconhece mais ações que excluem nos sistemas conectados, e pede confirmação', 'O que um sistema conectado diz de si só vai para a IA se você confia nele', 'O Rick recusa mais códigos inventados ao mudar algo em um sistema conectado', 'O Rick não repete o que já fez quando a IA responde errado no meio']
    },
    en: {
      news: [['See here what changed in each version', 'And, when a new one arrives, what changes before updating']],
      fixed: ['Cancelling a request to Rick works even while the AI is opening', 'A connected system that does not answer no longer delays every request to Rick, nor closing the island', 'Rick hides from the AI the passwords in your notes and memories', 'Changing a connection of Rick only replaces the key if the new one works', 'Saying “no” to Rick counts even with the question put away as a notice', 'Rick recognises more actions that delete in connected systems, and asks you to confirm', 'What a connected system says of itself goes to the AI only if you trust it', 'Rick refuses more made-up ids when changing something in a connected system', 'Rick does not repeat what he already did when the AI gives a wrong answer in the middle']
    } },
  { version: '0.12.0', date: '2026-12-24',
    pt: {
      news: [
        ['Escolha por quanto tempo o Rick age sem perguntar', 'De 15 minutos até sem limite, em Ajustes › Rick › Permissões'],
        ['Responda ao Rick com “permitir”', 'Também valem “autorizo”, “confirmar” e parecidos'],
        ['A esfera do Rick tem uma cor para cada modo', 'Vermelho é só quando ele não pergunta nada']
      ],
      fixed: ['A ilha continua aberta enquanto você preenche uma conexão ou cola uma chave']
    },
    en: {
      news: [
        ['Choose for how long Rick acts without asking', 'From 15 minutes to no limit, in Settings › Rick › Permissions'],
        ['Answer Rick with “allow”', '“Approve”, “confirm” and the like work too'],
        ['Rick’s ball has a colour for each mode', 'Red is only for when he asks nothing']
      ],
      fixed: ['The island stays open while you fill in a connection or paste a key']
    } },
  { version: '0.11.0', date: '2026-12-24',
    pt: {
      news: [
        ['Conecte o Rick aos seus outros sistemas', 'Em Ajustes › Rick › Conexões, com os que oferecem MCP'],
        ['Escreva instruções e rotinas para o Rick', 'Um pedido curto pode virar vários passos'],
        ['O Rick dá respostas maiores', 'Os detalhes ficam na tela'],
        ['Veja quanto a ilha e o Rick usam do computador', 'Na aba Ilha, em Sistema']
      ],
      fixed: ['Pedir algo ao Rick com a última resposta na tela funciona', 'O Rick tenta de novo quando o Ollama para no meio', 'O Rick não diz mais que vai consultar algo e para ali']
    },
    en: {
      news: [
        ['Connect Rick to your other systems', 'In Settings › Rick › Connections, with those that offer MCP'],
        ['Write instructions and routines for Rick', 'One short request can stand for several steps'],
        ['Rick gives longer answers', 'The details stay on the screen'],
        ['See how much of the computer the island and Rick use', 'On the Island page, in System']
      ],
      fixed: ['Asking Rick something with his last answer on the screen works', 'Rick tries again when Ollama stops in the middle', 'Rick no longer says he will look something up and stops there']
    } },
  { version: '0.10.1', date: '2026-12-24',
    pt: {
      news: [],
      fixed: ['O microfone não fica mais aberto quando a ilha mostra que fechou', 'O Rick recusa mais seis tipos de arquivo que podem executar algo', 'Um download de voz travado pode ser cancelado', 'A voz Pocket TTS funciona em redes com proxy']
    },
    en: {
      news: [],
      fixed: ['The microphone no longer stays open when the island shows it closed', 'Rick refuses six more kinds of files that can run something', 'A voice download that stalls can be cancelled', 'The Pocket TTS voice works on networks with a proxy']
    } },
  { version: '0.10.0', date: '2026-12-24',
    pt: {
      news: [
        ['Escolha a voz do Rick', 'Com um exemplo de cada uma para ouvir antes'],
        ['Fale por cima do Rick para interromper', ''],
        ['O Rick percebe quando você terminou de falar', 'E o que você disser logo depois completa o pedido'],
        ['Os ajustes do Rick ficam em uma página só', ''],
        ['O Rick responde no idioma em que você fala', '']
      ],
      fixed: ['O Rick responde mais rápido por voz', 'O Rick não diz mais que está sem conexão enquanto a IA abre']
    },
    en: {
      news: [
        ['Choose the voice of Rick', 'With a sample of each one to hear first'],
        ['Talk over Rick to interrupt him', ''],
        ['Rick notices when you finished speaking', 'And what you say right after completes the request'],
        ['The settings of Rick are on one page', ''],
        ['Rick answers in the language you speak', '']
      ],
      fixed: ['Rick answers sooner by voice', 'Rick no longer says he is offline while the AI opens']
    } },
  { version: '0.9.1', date: '2026-12-24',
    pt: {
      news: [],
      fixed: ['Um passo longo de um agente não deixa mais a ilha da largura da tela', 'A ilha não mostra mais código solto enquanto um agente trabalha', 'A esfera do Rick se move com a mesma suavidade das outras animações']
    },
    en: {
      news: [],
      fixed: ['A long step of an agent no longer makes the island as wide as the screen', 'The island no longer shows raw code while an agent works', 'Rick’s ball moves as smoothly as the other animations']
    } },
  { version: '0.9.0', date: '2026-12-24',
    pt: {
      news: [['Fale com o Rick com um clique na esfera dele', 'Direto na ilha fechada']],
      fixed: ['Dois pedidos ditos juntos não viram mais o nome de um lembrete']
    },
    en: {
      news: [['Talk to Rick with a click on his ball', 'Right on the closed island']],
      fixed: ['Two requests said together no longer become the name of a reminder']
    } },
  { version: '0.8.0', date: '2026-12-23',
    pt: {
      news: [
        ['Conheça o Rick, o assistente da ilha', 'Funciona com Claude Code, Codex, Copilot, Ollama e chaves de API'],
        ['Fale com ele por voz ou por atalho', 'O que você diz vira texto no seu próprio computador'],
        ['O Rick cuida de arquivos, programas e sites', 'Apagar sempre pede a sua confirmação'],
        ['Escreva timers, lembretes e notas na primeira aba', ''],
        ['Responda às permissões do Codex pela ilha', ''],
        ['Cada agente tem a sua animação enquanto trabalha', '']
      ],
      fixed: ['Um clique duplo não permite mais o pedido seguinte', 'Um pedido longo só é permitido depois de lido até o fim', 'A ilha não balança mais enquanto um agente trabalha']
    },
    en: {
      news: [
        ['Meet Rick, the assistant of the island', 'He works with Claude Code, Codex, Copilot, Ollama and API keys'],
        ['Talk to him by voice or with a shortcut', 'What you say becomes text on your own computer'],
        ['Rick takes care of files, programs and sites', 'Deleting always asks you first'],
        ['Write timers, reminders and notes on the first tab', ''],
        ['Answer the permission requests of Codex from the island', ''],
        ['Each agent has its own animation while it works', '']
      ],
      fixed: ['A double click no longer allows the next request', 'A long request is allowed only after it is read to the end', 'The island no longer sways while an agent works']
    } }
];
