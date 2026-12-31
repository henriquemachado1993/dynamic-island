/* What changed in each version, for whoever uses the island: the newest first, in every language of the island. `news` are
   [what, where it is or how to use it], and `fixed` only what. What is not published yet goes in one called 'next', and
   the release gives it its number and its day (scripts/release-news.js). */

const VERSION_NEWS = [
  { version: '0.29.1', date: '2026-12-31',
    pt: {
      news: [],
      fixed: ['A ilha não some mais na área de trabalho quando outro programa tem uma janela invisível cobrindo a tela', 'Em telas pequenas, como a de um notebook Full HD em 150%, a ilha não se esconde mais sozinha']
    },
    en: {
      news: [],
      fixed: ['The island no longer disappears on the desktop when another program has an unseen window over the screen', 'On small screens, such as a Full HD notebook at 150%, the island no longer hides by itself']
    } },
  { version: '0.29.0', date: '2026-12-30',
    pt: {
      news: [['O Rick trabalha junto com os seus agentes', 'Com a ilha fechada, ele digita ligado à ilha, usa um notebook, mexe em hologramas ou toma um cafezinho. Também acena quando o agente pede permissão e comemora quando termina. Escolha em Ajustes › Rick › Início › Enquanto um agente trabalha'], ['O Rick ouve música com você', 'Com uma música tocando, ele põe um fone ligado à ilha e balança com a batida. Para desligar: Ajustes › Rick › Início › Fone de ouvido com música']],
      fixed: ['A ilha gasta bem menos quando está escondida, atrás de um jogo ou de um vídeo em tela cheia, ou com o computador bloqueado']
    },
    en: {
      news: [['Rick works along with your agents', 'With the island closed, he types wired to it, uses a laptop, handles holograms or has a coffee. He also waves when the agent asks for permission and celebrates when it ends. Choose it in Settings › Rick › Start › While an agent works'], ['Rick listens to music with you', 'With a song playing, he puts on headphones wired to the island and nods to the beat. To turn it off: Settings › Rick › Start › Headphones with music']],
      fixed: ['The island uses much less power while it is hidden, behind a full screen game or video, or with the computer locked']
    } },
  { version: '0.28.0', date: '2026-12-29',
    pt: {
      news: [['Esfera do Rick mais lisa', 'As bordas ficaram mais suaves, e você escolhe o nível de detalhe em Ajustes › Rick › Início › Detalhe da esfera']],
      fixed: []
    },
    en: {
      news: [['A smoother ball for Rick', 'Its edges are softer, and you choose the level of detail in Settings › Rick › Start › Detail of the ball']],
      fixed: []
    } },
  { version: '0.27.1', date: '2026-12-29',
    pt: {
      news: [],
      fixed: ['Depois de um /compact no Claude Code, a conversa não aparece mais como trabalhando sem nada estar rodando', 'Depois de reiniciar o computador, um agente que foi interrompido não aparece mais como trabalhando']
    },
    en: {
      news: [],
      fixed: ['After a /compact in Claude Code, the conversation no longer looks like it is working with nothing running', 'After the computer restarts, an agent that was interrupted no longer looks like it is working']
    } },
  { version: '0.27.0', date: '2026-12-29',
    pt: {
      news: [['Limites do Grok e do Antigravity', 'Em Agentes de IA › Limites, para quem os acompanha. Ainda experimental, e pede o programa atualizado: no Antigravity, a partir da versão 1.5.22']],
      fixed: ['Os limites do Codex voltaram a aparecer, e agora são os do momento, e não os da última conversa', 'Os limites do Copilot voltaram a aparecer, lidos na hora pela sua conta do GitHub, com o GitHub CLI']
    },
    en: {
      news: [['Limits of Grok and Antigravity', 'In AI agents › Limits, for who follows them. Still experimental, and it needs the program up to date: for Antigravity, version 1.5.22 or later']],
      fixed: ['The limits of Codex are back, and now they are the ones of the moment, and not of the last conversation', 'The limits of Copilot are back, read at the moment through your GitHub account, with the GitHub CLI']
    } },
  { version: '0.26.0', date: '2026-12-29',
    pt: {
      news: [['Três jeitos de começar', 'Na apresentação, escolha Dia a dia, Com assistente ou Para programar, e veja só os passos que servem para você. Quem já usa a ilha encontra em Ajustes › Geral › Rever a apresentação'], ['Deixe o Rick pronto sem sair da apresentação', 'Escolha a IA, instale, entre na conta e teste, tudo no mesmo passo. Também dá para usar uma chave de API, ou só os Pedidos rápidos, sem conta nenhuma'], ['Instale seus agentes de IA na apresentação', 'Em Para programar, instale ali mesmo os que você usa. A ilha já passa a acompanhar o que instalar, e no Claude Code você confirma antes'], ['O Rick e as ferramentas de programação se ligam separados', 'Em Ajustes › Abas, cada um tem a sua chave'], ['Veja quanto falta para instalar, e cancele se quiser', 'Ao instalar o Claude, o Codex, o Ollama e outros pela ilha, a linha mostra quanto já baixou. O Cancelar aparece enquanto baixa'], ['O Rick ganhou vida enquanto espera', 'Ele respira e, de vez em quando, quica, se espreguiça, olha para os lados, gira as cores ou se arrepia. Em Ajustes › Rick › Início, troque por Flutuar, Os dois ou Nenhum, e ligue ou desligue os gestos'], ['O Rick agora vem com olhos', 'Eles olham para o mouse quando ele chega perto, e piscam. Para tirar, desligue Olhos em Ajustes › Rick › Início'], ['A ilha entende séries, filmes e lives', 'Na Netflix, Prime Video, HBO Max, Disney+, Globoplay, Apple TV, Paramount+, Crunchyroll, Twitch e Vimeo, no Chrome, Edge, Brave, Opera e Firefox. Clique na ilha: há botões de voltar e avançar 10 segundos e a hora em que termina, quando o serviço permite, e na HBO Max o nome do episódio'], ['O que você perdeu enquanto assistia', 'Ao sair da tela cheia depois de uma série ou um filme, o resumo dos avisos diz que foi enquanto você assistia']],
      fixed: ['Na Verificação, em Ajustes › Geral, o Claude não aparece mais como obrigatório: cada agente só é cobrado de quem o acompanha, e todos podem ser instalados ali', 'A Verificação agora mostra também o Rick, e diz se falta uma IA ou entrar na conta', 'Codex e Copilot aparecem como encontrados logo depois de instalados, e o Grok só conta como pronto depois que você entra na conta', 'Pedir para instalar um segundo programa enquanto outro instala não se perde mais: ele espera na fila', 'Quem ainda não entrou no GitHub vê o botão Entrar, e não mais um erro de conexão', 'Na apresentação, a IA escolhida para o Rick é testada na hora. Se faltar entrar na conta, o botão está ali mesmo', 'Enquanto um download do Rick acontece, os outros avisam que é um por vez, em vez de culpar a internet', 'Antes de instalar o Codex ou o Grok, a ilha avisa que o Visual C++ vai junto', 'Quando falta entrar na conta do Codex, o Rick diz isso na hora e mostra o botão Entrar, em vez de esperar 15 segundos e falar em falta de internet', 'Uma chave de API recusada diz que foi recusada, e não mais para entrar na conta', 'Fechar a ilha durante uma instalação não faz mais ela esquecer: ao abrir de novo, continua mostrando a instalação, em vez de oferecer Instalar outra vez', 'Cancelar a preparação do Ollama funciona na hora, mesmo enquanto ele abre ou se o download travar', 'Antes de instalar o Copilot, a ilha avisa que o PowerShell 7 vai junto', 'Com vários sites tocando ao mesmo tempo, o logo de um não aparece mais na música ou no vídeo de outro', 'Com as letras ligadas, o nome de um filme ou de uma série não é mais enviado para procurar a letra']
    },
    en: {
      news: [['Three ways to start', 'In the introduction, pick Everyday, With an assistant or For coding, and see only the steps that suit you. If you already use the island, it is in Settings › General › See the introduction again'], ['Get Rick ready without leaving the introduction', 'Pick the AI, install it, sign in and test it, all in the same step. You can also use an API key, or only the Quick requests, without any account'], ['Install your AI agents in the introduction', 'In For coding, install the ones you use right there. The island starts following what you install, and for Claude Code you confirm first'], ['Rick and the coding tools are turned on separately', 'In Settings › Tabs, each one has its own switch'], ['See how much is left to install, and cancel if you want', 'When installing Claude, Codex, Ollama and others from the island, the row shows how much has been downloaded. Cancel is there while it downloads'], ['Rick comes to life while he waits', 'He breathes and, now and then, bounces, stretches, looks to the sides, turns his colors or shivers. In Settings › Rick › Start, change it to Float, Both or Nothing, and turn the gestures on or off'], ['Rick now comes with eyes', 'They look at the mouse when it comes close, and blink. To take them out, turn Eyes off in Settings › Rick › Start'], ['The island understands series, films and lives', 'On Netflix, Prime Video, HBO Max, Disney+, Globoplay, Apple TV, Paramount+, Crunchyroll, Twitch and Vimeo, in Chrome, Edge, Brave, Opera and Firefox. Click the island: there are buttons to go 10 seconds back and forward and the time it ends, when the service allows it, and on HBO Max the name of the episode'], ['What you missed while you watched', 'When you leave full screen after a series or a film, the summary of the notices says that it was while you watched']],
      fixed: ['In the Checkup, in Settings › General, Claude no longer looks required: each agent is only asked of who follows it, and all of them can be installed there', 'The Checkup now shows Rick too, and says whether an AI or signing in is missing', 'Codex and Copilot are found as soon as they are installed, and Grok only counts as ready after you sign in', 'Asking to install a second program while another installs is no longer lost: it waits in line', 'Who has not signed in to GitHub yet sees the Sign in button, and no longer a connection error', 'In the introduction, the AI picked for Rick is tried at once. If signing in is missing, the button is right there', 'While one download of Rick goes on, the others say that it is one at a time, instead of blaming the internet', 'Before installing Codex or Grok, the island says that Visual C++ comes along', 'When Codex is signed out, Rick says so at once and shows the Sign in button, instead of waiting 15 seconds and blaming the internet', 'An API key that was refused says so, and no longer asks you to sign in', 'Closing the island during an install no longer makes it forget: opened again, it still shows the install, instead of offering Install once more', 'Cancelling the preparation of Ollama works at once, also while it opens or if the download gets stuck', 'Before installing Copilot, the island says that PowerShell 7 comes along', 'With several sites playing at once, the logo of one no longer shows on the music or the video of another', 'With the lyrics on, the name of a film or a series is no longer sent to look for them']
    } },
  { version: '0.25.0', date: '2026-12-29',
    pt: {
      news: [['Volte ao que já conversou com o Rick', 'Na resposta dele, role para cima ou clique em Anteriores, por voz ou por texto. As falas de outros dias também aparecem, se ele guarda as conversas']],
      fixed: ['Na conversa com o Rick, o Sem restrições virou um cadeado aberto no pé da resposta, e não ocupa mais o lugar da sua pergunta. Pare o mouse nele para ver o que é e quanto tempo falta', 'Ao digitar para o Rick, o microfone vira uma seta de enviar, no lugar da linha “Perguntar ao Rick” que aparecia embaixo']
    },
    en: {
      news: [['Go back to what you already talked about with Rick', 'On his answer, scroll up or click Earlier, by voice or by typing. What was said on other days is there too, if he keeps the conversations']],
      fixed: ['In the conversation with Rick, Unrestricted is now an open lock at the foot of the answer, and no longer takes the room of your question. Stop the mouse on it to see what it is and how long is left', 'When you type to Rick, the microphone becomes an arrow that sends, in place of the “Ask Rick” line that used to appear below']
    } },
  { version: '0.24.0', date: '2026-12-29',
    pt: {
      news: [['Novos sons do Rick, à sua escolha', 'Em Ajustes › Rick › Voz do Rick. São seis conjuntos: Criatura (o novo padrão), Gotas, Madeira, Vidro, Seda e Cósmico. Ouça cada um antes de escolher, ou fique sem sons. Eles tocam quando você chama o Rick pelo atalho do teclado'], ['Calendário novo, com seus lembretes', 'Clique na data, na primeira aba. O mês fica de um lado e o dia escolhido do outro, e os pontos mostram os dias com algo a fazer'], ['Crie eventos', 'No calendário, escreva “dentista 15h às 16h” no dia escolhido ou use o +. O evento pode ter hora para acabar e avisar de 10 minutos a 1 dia antes, e aparece também nos Lembretes']],
      fixed: []
    },
    en: {
      news: [['New sounds for Rick, and you choose', 'In Settings › Rick › Rick\'s voice. There are six sets: Creature (the new default), Drops, Wood, Glass, Silk and Cosmic. Hear each one before choosing, or have no sounds. They play when you call Rick with the keyboard shortcut'], ['A new calendar, with your reminders', 'Click the date, on the first tab. The month is on one side and the chosen day on the other, and the dots show the days with something to do'], ['Create events', 'On the calendar, write “dentist 3pm to 4pm” on the chosen day or use the +. An event can have an end and tell you from 10 minutes to 1 day before, and it is also in Reminders']],
      fixed: []
    } },
  { version: '0.23.0', date: '2026-12-28',
    pt: {
      news: [['Escolha a aparência do Rick', 'Em Ajustes › Rick › Início: Luzes (a de sempre), Lisa, Metal líquido, Buraco negro ou Metabolhas. Nas formas novas, a cor de cada modo é mais viva, e quanto mais livre o modo, mais agitado ele fica'], ['O Rick pode ter olhos', 'No mesmo lugar, para qualquer forma. Eles olham para o mouse quando ele chega perto, e piscam']],
      fixed: ['As barras da música agora são 5, em forma de onda: a batida aparece no meio, e as pontas ficam redondas']
    },
    en: {
      news: [['Choose how Rick looks', 'In Settings › Rick › Start: Lights (the usual one), Smooth, Liquid metal, Black hole or Metaballs. In the new ones the color of each mode is more vivid, and the freer the mode, the livelier he is'], ['Rick can have eyes', 'In the same place, for any of the looks. They look at the mouse when it comes close, and blink']],
      fixed: ['The bars of the music are now 5, in the shape of a wave: the beat shows in the middle, and the ends stay round']
    } },
  { version: '0.22.1', date: '2026-12-28',
    pt: {
      news: [],
      fixed: ['No Sem restrições, depois de ler a tela ou um texto, o Rick diz o que vai fazer e espera 10 segundos: diga “cancela” se não quiser. Antes, uma página com uma ordem escondida podia mover arquivos sem você saber', 'Também no Sem restrições, depois de ler a tela ou um texto, o Rick pergunta antes de ler um arquivo ou de gravar em uma conexão', 'O Rick não aprende mais o nome errado quando abre outra coisa por não achar o programa', '“Próxima página”, “Replay” e “Comentários” são clicados direto, sem esperar você', '“Ver as notificações no GitHub” não abre mais uma busca no site', '“Vai para a aba do sistema” abre a aba da ilha, e não uma do navegador']
    },
    en: {
      news: [],
      fixed: ['In Unrestricted, after reading the screen or a text, Rick says what he is about to do and waits 10 seconds: say “cancel” if you do not want it. Before, a page with a hidden order could move files without you knowing', 'Also in Unrestricted, after reading the screen or a text, Rick asks before reading a file or writing in a connection', 'Rick no longer learns the wrong name when he opens something else because the program was not found', '“Next page”, “Replay” and “Comments” are clicked at once, without waiting for you', '“See the notifications on GitHub” no longer opens a search in the site', '“Go to the system tab” opens the tab of the island, and not one of the browser']
    } },
  { version: '0.22.0', date: '2026-12-28',
    pt: {
      news: [['O Rick abre programas, jogos e sites na hora, sem usar a sua IA', 'Diga ou digite “abre o Discord”, “abre o Counter-Strike” ou “abre o YouTube pra mim”. Vale para qualquer programa instalado e funciona até sem nenhuma IA'], ['O Rick procura dentro dos sites', 'Diga “toca Queen no Spotify” ou “procura bolo de cenoura no YouTube”. Ele abre a busca pronta, e com “toca Queen no YouTube” já começa o primeiro vídeo'], ['Escolha o navegador na hora', 'Diga “abre o YouTube no Edge”'], ['O Rick aprende como você chama cada coisa', 'Diga “quando eu disser CS, abre o Counter-Strike 2”. Ele também aprende sozinho. A lista fica em Ajustes › Rick › Memória'], ['O Rick vê e clica na janela da frente', 'Diga “abre o segundo vídeo”, “clica em Início” ou “volta”. Vem ligado: os nomes dos botões e links vão para a sua IA, só quando você pede. Bancos, pagamentos e telas com senha ficam de fora. Para desligar: Ajustes › Rick › Permissões'], ['Sempre permitir', 'Na pergunta do Rick, para mexer em arquivos de uma pasta ou ligar o Wi-Fi e o Bluetooth. Para voltar atrás, veja Ajustes › Rick › Permissões']],
      fixed: ['O Rick encontra os jogos da Steam e da Epic. Antes, pedir um jogo podia abrir só a loja', 'O Rick volta a abrir a IA enquanto você fala, e a resposta chega mais rápido', 'O Rick não pergunta mais antes de abrir um site que você pediu. Só pergunta se o endereço levar algo que você não disse', 'No Automático, o Rick fecha um programa sem perguntar. O programa ainda pede para salvar', '“Guarda isso para sempre que...” não vira mais um lembrete', 'Um programa que já está aberto vem para a frente, em vez de abrir de novo', 'Quando não acha um programa, o Rick tenta outro caminho antes de desistir', 'No Automático, o Rick muda um lembrete sem perguntar, e dá para desfazer']
    },
    en: {
      news: [['Rick opens programs, games and sites at once, without using your AI', 'Say or type “open Discord”, “open Counter-Strike” or “open YouTube for me”. It works for any installed program, even without any AI'], ['Rick looks for things inside sites', 'Say “play Queen on Spotify” or “search for carrot cake on YouTube”. He opens the search ready, and with “play Queen on YouTube” the first video starts'], ['Choose the browser as you ask', 'Say “open YouTube in Edge”'], ['Rick learns what you call each thing', 'Say “when I say CS, open Counter-Strike 2”. He also learns by himself. The list is in Settings › Rick › Memory'], ['Rick sees and clicks in the window in front', 'Say “open the second video”, “click Home” or “go back”. It comes turned on: the names of the buttons and links go to your AI, only when you ask. Banks, payments and screens with a password stay out. To turn it off: Settings › Rick › Permissions'], ['Always allow', 'In a question of Rick, for the files of a folder or for turning Wi-Fi and Bluetooth on and off. To take it back, see Settings › Rick › Permissions']],
      fixed: ['Rick finds the games of Steam and Epic. Before, asking for a game could open only the store', 'Rick opens the AI while you speak again, so the answer comes sooner', 'Rick no longer asks before opening a site you asked for. He asks only if the address carries something you did not say', 'In Automatic, Rick closes a program without asking. The program still asks about saving', '“Keep this for whenever I...” no longer becomes a reminder', 'A program that is already open comes to the front, instead of opening again', 'When he does not find a program, Rick tries another way before giving up', 'In Automatic, Rick changes a reminder without asking, and you can undo it']
    } },
  { version: '0.21.0', date: '2026-12-28',
    pt: {
      news: [['Ensine o Rick a falar um nome', 'Em Ajustes › Rick › Voz do Rick › Como ele fala os nomes. Escreva do jeito que se fala e ouça na hora']],
      fixed: ['O Rick fala direito horas, datas, dinheiro, porcentagens, temperaturas e todo tipo de medida, em português e em inglês. Antes, saíam palavras sem sentido', 'O Rick fala melhor os nomes em inglês no meio do português, como YouTube, GitHub e Wi-Fi']
    },
    en: {
      news: [['Teach Rick how to say a name', 'In Settings › Rick › Rick\'s voice › How he says names. Write it the way it sounds and listen at once']],
      fixed: ['Rick says times, dates, money, percentages, temperatures and every kind of measure as he should, in Portuguese and in English. Before, they came out as words without meaning', 'In Portuguese, Rick says English names better, such as YouTube, GitHub and Wi-Fi']
    } },
  { version: '0.20.0', date: '2026-12-26',
    pt: {
      news: [['O Rick resolve pedidos simples no próprio computador, sem gastar a sua IA', 'Baixe em Ajustes › Rick › IA › Pedidos rápidos. Funciona até sem nenhuma IA. Entende português e inglês: volume, timers, bateria, clima, mensagens e mais'], ['O Rick diz quem falou com você e lê as mensagens em voz alta', 'Peça “quem falou comigo?” ou “o que a Ana disse?”. O texto nunca vai para a IA: quem lê é a ilha'], ['O Rick vê os seus agentes', 'Pergunte quanto resta do Claude ou se algum terminou, ou peça para abrir a conversa do Codex'], ['O Rick vê o seu GitHub', 'Pergunte dos seus PRs e notificações, abra um PR, marque como lida ou rode os checks de novo'], ['O Rick sabe o clima de qualquer cidade e cuida da sua lista', '“Vai chover em Tóquio amanhã?”, “adiciona Recife”, “Lisboa como principal”'], ['O Rick vê a aba Sistema inteira', '“Quanto a ilha está consumindo?”, “quanto espaço tem no disco?”. Ele também troca a saída de som, muda o volume de um programa, ejeta uma unidade e mede a internet'], ['O Rick cuida do que você já criou', 'Pausa, continua, soma tempo e cancela timers. Adia e reabre lembretes. Edita e fixa notas'], ['O Rick muda os ajustes da ilha', 'O tema, o plano de energia, os avisos, o horário de silêncio e as pausas nos jogos, com Desfazer'], ['Acompanhe o clima de até 20 lugares', 'A primeira tela mostra 4, e o +N abre os outros'], ['Um pequeno ícone mostra de onde veio a resposta do Rick', 'No pé da resposta: um computador ou uma nuvem. Passe o mouse para saber mais']],
      fixed: ['“Apaga o lembrete” não cria mais outro lembrete', 'Volume, música, timers e tema não pedem mais confirmação depois que o Rick lê um texto', 'O Rick diz de qual cidade é o clima, e acerta as horas de chuva em outro fuso', 'O Rick sabe se o Wi-Fi e o Bluetooth estão ligados, e não diz mais um uso antigo do processador e da memória', 'Com um jogo aberto, um som avisa que o pedido por voz foi feito', 'A resposta do Rick aparece também quando a última linha de uma lista não é um número', 'Em Ajustes › Rick, cada IA em uso diz se roda neste computador ou na internet, e Voz dele agora se chama Voz do Rick']
    },
    en: {
      news: [['Rick takes care of simple requests on the computer itself, without spending your AI', 'Download it in Settings › Rick › AI › Quick requests. It works even without any AI. It understands Portuguese and English: volume, timers, battery, weather, messages and more'], ['Rick tells who wrote to you and reads the messages aloud', 'Ask “who wrote to me?” or “what did Ana say?”. The text never goes to the AI: the island reads it'], ['Rick sees your agents', 'Ask what is left of Claude or whether one has finished, or ask to open the conversation of Codex'], ['Rick sees your GitHub', 'Ask about your PRs and notifications, open a PR, mark one as read or run the checks again'], ['Rick knows the weather of any city and takes care of your list', '“Will it rain in Tokyo tomorrow?”, “add Recife”, “make Lisbon the main one”'], ['Rick sees the whole System tab', '“How much is the island taking?”, “how much disk space is left?”. He also changes the sound output, turns one program down, ejects a drive and measures the internet'], ['Rick takes care of what you already made', 'Pauses, goes on with, adds time to and cancels timers. Puts reminders off and reopens them. Edits and pins notes'], ['Rick changes the settings of the island', 'The theme, the power plan, the notices, the quiet hours and the breaks in games, with Undo'], ['Follow the weather of up to 20 places', 'The first screen shows 4, and +N opens the others'], ['A small icon shows where an answer of Rick came from', 'Under the answer: a computer or a cloud. Point at it to know more']],
      fixed: ['“Delete the reminder” no longer creates another one', 'Volume, music, timers and theme no longer ask for confirmation after Rick reads a text', 'Rick says which city the weather is of, and gets the hours of rain right in another time zone', 'Rick knows whether Wi-Fi and Bluetooth are on, and no longer tells an old use of the processor and the memory', 'With a game open, a sound tells that what you asked by voice was done', 'An answer of Rick is shown also when the last line of a list is not a number', 'In Settings › Rick, each AI in use says whether it runs on this computer or on the internet, and His voice is now called Rick\'s voice']
    } },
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
