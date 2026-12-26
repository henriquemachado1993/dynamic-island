/* What the quick requests learn from: how people ask for each intent, in Portuguese and English. `ai` is what has to go
   on to the AI. Nothing of proof.js may be here, or the measure would be worth nothing. */

module.exports = {
  'timer.create': [
    'cria um timer de 5 minutos', 'coloca um timer de 20 minutos', 'me avisa daqui a 15 minutos', 'conta 30 segundos', 'marca 40 minutos no relógio',
    'set a timer for 5 minutes', 'count down 30 seconds', 'timer 20 minutes for the oven', 'give me 10 minutes on the clock', 'timer de uma hora',
    'põe 8 minutos aí', 'começa uma contagem de 2 minutos', 'programa 45 minutos', 'quero um alarme daqui a 10 minutos', 'timer do arroz 12 minutos',
    'conta meia hora', 'me avisa quando passar 1 minuto', 'start a 15 minute timer', 'timer for one hour', 'alert me in 3 minutes', 'countdown of 2 minutes',
    'put 8 minutes on a timer', 'tell me when 45 minutes have passed', 'start counting down 90 seconds', 'bota um despertador para daqui 20 minutos'
  ],
  'timer.look': [
    'quanto tempo falta no timer', 'quanto falta para acabar o timer', 'o timer já está acabando', 'how much time is left on the timer',
    'how long until the timer ends', 'is the timer almost done', 'quantos minutos ainda faltam', 'o tempo já acabou', 'em quanto está a contagem',
    'vê o timer para mim', 'falta quanto pro bolo', 'quanto tempo resta', 'time remaining', 'how long is left', 'has the timer finished',
    'what does the timer say', 'how many seconds to go', 'is the time up'
  ],
  'timer.cancel': [
    'cancela o timer', 'para o timer', 'apaga esse timer', 'tira o timer', 'cancel the timer', 'stop the timer', 'get rid of the timer', 'desliga o timer',
    'não preciso mais do timer', 'encerra a contagem', 'deixa o timer pra lá', 'remove o timer do arroz', 'interrompe a contagem', 'turn off the timer',
    'i do not need the timer anymore', 'delete the timer', 'end the countdown', 'drop the timer', 'forget about the countdown'
  ],
  'pomodoro.start': [
    'inicia um pomodoro', 'começa um ciclo de foco', 'quero focar 25 minutos com pausa', 'start a pomodoro', 'start a focus session with breaks',
    'focus cycle 50 and 10', 'pomodoro de 25 por 5', 'modo concentração com descanso', 'quero trabalhar em blocos com pausas', 'liga o pomodoro',
    'sessão de estudo com intervalo', 'ciclos de 50 e 10', 'begin a pomodoro of 25 and 5', 'work and rest cycles', 'study session with breaks',
    'let us do a pomodoro', 'start focusing with pauses', 'concentration mode'
  ],
  'stopwatch.start': [
    'inicia o cronômetro', 'começa a cronometrar', 'liga o cronômetro', 'start the stopwatch', 'begin timing this', 'run a stopwatch', 'cronômetro',
    'marca o tempo a partir de agora', 'começa a contar o tempo', 'ativa o cronômetro', 'vê quanto tempo eu demoro', 'conta o tempo dessa corrida',
    'stopwatch please', 'measure how long i take', 'start timing my run', 'count the time from now', 'open a stopwatch', 'track how long this takes'
  ],
  'reminder.create': [
    'me lembra de comprar pão amanhã', 'cria um lembrete para sexta às 10h', 'não me deixa esquecer da consulta', 'lembrete de tomar remédio todo dia',
    'remind me to buy bread tomorrow', 'create a reminder for friday at 10', 'do not let me forget the appointment', 'every day remind me to take my pills',
    'me avisa amanhã às 8 para levar o carro', 'preciso lembrar da reunião de quinta', 'me lembra toda terça de colocar o lixo',
    'coloca um lembrete da prova dia 20', 'às 3 da tarde me fala para beber água', 'não posso esquecer do presente', 'lembrete urgente: pagar a internet',
    'me avisa domingo de ligar para o tio', 'remind me at 3 to drink water', 'i need to remember the exam on the 20th',
    'every tuesday remind me of the trash', 'let me know tomorrow at 8 to take the car', 'set a reminder for the meeting on thursday',
    'do not let me miss the flight on monday', 'reminder to call uncle on sunday', 'wake my memory about the gift tonight'
  ],
  'reminders.list': [
    'quais são meus lembretes', 'o que eu tenho para fazer hoje', 'mostra os lembretes pendentes', 'tenho algum lembrete', 'what are my reminders',
    'what do i have to do today', 'show my pending reminders', 'any reminders for me', 'lê meus lembretes', 'o que ficou pendente',
    'qual o próximo lembrete', 'tenho compromisso amanhã', 'me mostra o que falta fazer', 'lembretes da semana', 'read my reminders',
    'what is still pending', 'what is my next reminder', 'do i have anything tomorrow', 'reminders of this week', 'what am i supposed to do',
    'list everything i have to do', 'o que eu pedi para você me lembrar'
  ],
  'note.create': [
    'anota que o código do portão mudou', 'cria uma nota com a lista da feira', 'escreve uma nota: ideias para o site', 'note that the gate code changed',
    'make a note with the shopping list', 'write this down: ideas for the site', 'anota o telefone do encanador',
    'escreve aí que a chave ficou com o vizinho', 'nova nota com os nomes dos convidados', 'registra que o carro fez 40 mil',
    'salva essa informação numa nota', 'anotação: medida da janela 80 por 60', 'write that the key is with the neighbor', 'new note with the guests',
    'save this in a note', 'note: window is 80 by 60', 'record that the car made 40 thousand', 'put in my notes the name of the plumber', 'toma nota disso',
    'escreve nas notas o endereço da loja'
  ],
  'volume.set': [
    'coloca o volume em 40', 'volume em 60 por cento', 'deixa o som em 25', 'muda o volume para 80', 'set the volume to 40', 'volume at 60 percent',
    'put the sound at 25', 'volume 10', 'som em 90 por cento', 'quero o volume em 55', 'ajusta o som para 20', 'volume na metade', 'deixa no 65 o volume',
    'volume 10 percent', 'sound level 90', 'i want the volume at 55', 'adjust the sound to 20', 'half volume', 'make the volume 65', 'volume to thirty',
    'coloca no volume 75'
  ],
  'volume.up': [
    'aumenta o volume', 'sobe o som', 'deixa mais alto', 'não estou ouvindo direito', 'turn the volume up', 'make it louder', 'i can barely hear it',
    'mais volume', 'mais alto', 'aumenta um pouco', 'não dá para ouvir nada', 'o som está baixo', 'está muito baixo', 'sobe esse volume',
    'quero ouvir melhor', 'som fraco demais', 'dá para aumentar', 'more volume', 'louder', 'raise the sound', 'i cannot hear anything', 'the sound is low',
    'it is too quiet', 'volume up', 'pump up the sound', 'too soft i can not hear', 'increase the volume'
  ],
  'volume.down': [
    'abaixa o volume', 'diminui o som', 'deixa mais baixo', 'está muito alto', 'turn the volume down', 'make it quieter', 'it is too loud', 'menos volume',
    'mais baixo', 'diminui um pouco', 'o som está alto demais', 'está alto demais', 'que barulheira', 'vou ficar surdo com isso', 'meu ouvido está doendo',
    'baixa esse volume', 'dá para diminuir', 'less volume', 'quieter', 'lower the sound', 'the sound is too high', 'it is hurting my ears', 'too much noise',
    'volume down', 'soften the sound', 'that is way too loud', 'decrease the volume'
  ],
  'sound.mute': [
    'tira o som', 'silencia o computador', 'deixa mudo', 'mute the computer', 'silence the sound', 'no sound please', 'mudo', 'silêncio total no computador',
    'corta o som', 'desliga o som do pc', 'não quero ouvir nada', 'emudece', 'mute', 'mute everything', 'cut the audio', 'turn the sound off',
    'complete silence on the pc', 'i want no audio', 'shut the sound', 'sem som agora'
  ],
  'sound.unmute': [
    'volta o som', 'tira do mudo', 'liga o som de novo', 'unmute the computer', 'bring the sound back', 'turn the sound on again', 'desmuta',
    'quero ouvir de novo', 'reativa o áudio', 'devolve o som', 'liga o áudio', 'sai do mudo', 'unmute', 'restore the sound', 'i want to hear again',
    'enable the audio', 'sound on', 'remove the mute', 'som de volta', 'audio on again'
  ],
  'brightness.set': [
    'coloca o brilho em 50', 'brilho em 70 por cento', 'deixa a tela em 30 de brilho', 'set the brightness to 50', 'brightness at 70 percent',
    'screen brightness 30', 'brilho 90', 'brilho da tela em 35 por cento', 'quero o brilho em 60', 'ajusta a tela para 20 de brilho', 'brilho na metade',
    'brilho no 15', 'brightness 90', 'screen at 35 percent brightness', 'i want the brightness at 60', 'adjust the display brightness to 20',
    'half brightness', 'put the brightness on 15'
  ],
  'brightness.up': [
    'aumenta o brilho', 'deixa a tela mais clara', 'a tela está escura demais', 'turn the brightness up', 'make the screen brighter',
    'the screen is too dark', 'mais brilho', 'a tela está muito apagada', 'sobe o brilho', 'não consigo ver a tela direito', 'ilumina mais o monitor',
    'tela mais forte', 'more brightness', 'raise the brightness', 'i can barely see the display', 'light up the monitor', 'brighter',
    'the monitor is too dark', 'increase the screen light'
  ],
  'brightness.down': [
    'diminui o brilho', 'deixa a tela mais escura', 'a tela está clara demais', 'turn the brightness down', 'dim the screen', 'the screen is too bright',
    'menos brilho', 'a tela está forte demais', 'baixa o brilho', 'está ardendo meus olhos', 'reduz a luz da tela', 'tela mais fraca', 'less brightness',
    'lower the brightness', 'this screen is burning my eyes', 'reduce the light of the display', 'darker screen', 'the monitor is too bright',
    'decrease the screen light'
  ],
  'music.pause': [
    'pausa a música', 'para de tocar', 'interrompe a música', 'pause the music', 'stop playing', 'hold the song', 'pausa', 'pausa aí', 'para o som da banda',
    'para essa música', 'congela a música', 'música em pausa', 'pause', 'pause the song', 'stop the music', 'stop this song', 'halt the playback',
    'put the music on hold'
  ],
  'music.play': [
    'toca a música', 'continua a música', 'dá play', 'play the music', 'resume the song', 'hit play', 'continua', 'volta a tocar a música',
    'retoma a música', 'solta o som', 'reproduz a música', 'coloca para tocar de novo', 'continue the music', 'keep playing the song', 'resume',
    'start the music again', 'press play', 'let the music play'
  ],
  'music.next': [
    'próxima música', 'pula essa música', 'passa para a outra faixa', 'next song', 'skip this track', 'go to the next one', 'próxima', 'pula',
    'troca essa música', 'não quero ouvir essa', 'vai para a seguinte', 'muda de faixa', 'next', 'skip', 'change this song', 'i do not like this song',
    'go forward one song', 'another track please'
  ],
  'music.previous': [
    'música anterior', 'volta para a faixa de antes', 'toca a anterior de novo', 'previous song', 'go back one track', 'play the last song again',
    'anterior', 'volta uma música', 'a música de antes', 'toca de novo a que passou', 'volta a faixa', 'quero a anterior', 'previous', 'back one song',
    'the song before this', 'replay the last track', 'return to the previous track', 'last song again'
  ],
  'music.look': [
    'que música é essa', 'quem está cantando', 'qual o nome dessa música', 'what song is this', 'who is singing', 'what is playing now', 'que som é esse',
    'qual é essa canção', 'quem canta isso', 'nome do artista', 'de que banda é essa música', 'o que está tocando', 'what is this track', 'name of the song',
    'who sings this', 'which artist is playing', 'what am i listening to', 'tell me the song title'
  ],
  'microphone.off': [
    'desliga o microfone', 'me deixa mudo na chamada', 'silencia meu microfone', 'turn off the microphone', 'mute my mic', 'mute me in the call',
    'microfone mudo', 'corta meu microfone', 'desativa o mic', 'ninguém pode me ouvir agora', 'fecha o microfone', 'tira meu áudio da reunião', 'mic off',
    'disable my microphone', 'cut my mic', 'nobody should hear me', 'close the microphone', 'silence me in the meeting'
  ],
  'microphone.on': [
    'liga o microfone', 'ativa meu microfone', 'reabre o microfone', 'turn on the microphone', 'unmute my mic', 'enable the microphone', 'microfone ligado',
    'abre o microfone', 'ativa o mic', 'quero falar na reunião', 'devolve meu microfone', 'podem me ouvir de novo', 'open the microphone', 'activate my mic',
    'give me my mic back', 'i want to talk in the meeting', 'unmute me', 'turn my mic back on'
  ],
  'awake.on': [
    'não deixa o computador dormir', 'mantém o computador acordado', 'impede a suspensão', 'keep the computer awake', 'do not let the pc sleep',
    'stay awake', 'não dorme', 'evita que o pc durma', 'segura a tela ligada', 'sem suspender agora', 'fica acordado', 'não quero que o computador hiberne',
    'do not sleep', 'avoid sleep', 'hold the screen on', 'stop the computer from sleeping', 'keep it on', 'no sleeping while i download'
  ],
  'awake.off': [
    'pode deixar o computador dormir', 'desliga o modo acordado', 'let the computer sleep normally', 'turn off keep awake', 'pode dormir',
    'volta ao normal a suspensão', 'desativa o não dormir', 'não precisa mais ficar acordado', 'libera a suspensão', 'tira o não dormir',
    'you can sleep now', 'allow sleep again', 'no need to stay awake', 'disable stay awake', 'back to normal sleep', 'release the sleep lock'
  ],
  'screen.lock': [
    'bloqueia o computador', 'tranca a tela', 'bloqueia a tela', 'lock the computer', 'lock the screen', 'lock my pc', 'tranca',
    'vou dar uma saída bloqueia', 'bloqueio de tela', 'protege a tela com senha', 'deixa bloqueado', 'tranca meu computador', 'lock',
    'i am stepping out lock it', 'lock screen', 'secure the screen', 'leave it locked', 'lock this machine'
  ],
  'photo.take': [
    'tira um print', 'captura a tela', 'faz uma captura de tela', 'take a screenshot', 'capture the screen', 'grab a screenshot', 'print', 'print da tela',
    'faz um print', 'foto da tela', 'quero uma captura', 'registra essa tela em imagem', 'screenshot', 'print the screen as an image', 'photo of the screen',
    'i want a screenshot', 'take a picture of my screen', 'screen capture please'
  ],
  'tab.open': [
    'abre a aba de notas', 'mostra a aba do clima', 'abre as configurações da ilha', 'vai para a aba do sistema', 'open the notes tab',
    'show the weather tab', 'open the island settings', 'go to the system tab', 'aba de mensagens', 'abre os lembretes na ilha',
    'mostra a página dos agentes', 'vai para os ajustes', 'abre a aba de arquivos', 'quero a aba do foco', 'mostra as notas na ilha', 'messages tab',
    'open the agents page', 'go to the settings', 'open the files tab', 'i want the focus tab', 'show me the notes tab', 'open the clipboard tab',
    'switch to the calendar tab', 'abre a tela de clima'
  ],
  'battery.look': [
    'quanto tem de bateria', 'como está a bateria', 'a bateria está carregando', 'how much battery is left', 'what is my battery level', 'is it charging',
    'bateria', 'qual a porcentagem da bateria', 'preciso carregar agora', 'quanto de carga sobrou', 'a carga está completa', 'nível da bateria', 'battery',
    'battery percentage', 'should i plug it in', 'how much charge remains', 'is the battery full', 'battery level'
  ],
  'weather.look': [
    'como está o tempo', 'vai chover hoje', 'qual a temperatura agora', 'preciso levar guarda-chuva', 'vai fazer frio amanhã', 'how is the weather',
    'will it rain today', 'what is the temperature', 'do i need an umbrella', 'clima', 'previsão para amanhã', 'quantos graus está fazendo', 'vai chover',
    'está frio na rua', 'como vai estar o domingo', 'previsão do tempo em recife', 'weather', 'forecast for tomorrow', 'how many degrees is it',
    'is it hot today', 'will it be sunny on sunday', 'weather in lisbon', 'será que vai cair água hoje',
    'qual o índice uv', 'preciso de protetor solar hoje', 'como está a qualidade do ar', 'o ar está poluído', 'a que horas o sol se põe',
    'que horas amanhece amanhã', 'qual a fase da lua', 'que horas começa a chuva', 'quando vai parar de chover', 'vai chover em tóquio amanhã',
    'quantos graus faz em nova york', 'clima em paris', 'what is the uv index', 'do i need sunscreen', 'how is the air quality', 'what time is sunset',
    'when does the sun rise', 'what moon is it tonight', 'when will it start raining', 'temperature in tokyo', 'is it raining in london'
  ],
  'time.look': [
    'que horas são', 'me diz a hora', 'que dia é hoje', 'what time is it', 'tell me the time', 'what is the date today', 'horas', 'me fala que horas são',
    'qual a data de hoje', 'em que dia da semana estamos', 'já é meio dia', 'hora certa', 'time', 'what is the time now', 'which day of the week is it',
    'today date', 'is it noon already', 'what hour is it'
  ],
  'messages.look': [
    'quem falou comigo', 'tem mensagem nova', 'alguém me chamou', 'who messaged me', 'any new messages', 'did someone text me', 'mensagens novas',
    'alguém escreveu para mim', 'quem me chamou no whatsapp', 'recebi alguma coisa', 'tem recado para mim', 'quem está falando comigo', 'new messages',
    'who wrote to me', 'who pinged me on teams', 'did i get anything', 'any texts for me', 'who is trying to reach me'
  ],
  'messages.read': [
    'lê as mensagens', 'o que ela disse', 'lê a última mensagem para mim', 'read my messages', 'what did she say', 'read me the last message', 'lê para mim',
    'qual era a mensagem', 'lê o que ele mandou', 'me fala o conteúdo da mensagem', 'o que diz no whatsapp', 'lê o recado', 'read it to me',
    'what was the message', 'read what he sent', 'tell me the content of the message', 'what does the whatsapp say', 'read the new message'
  ],
  'agents.look': [
    'quanto resta do limite do claude', 'algum agente terminou', 'o codex ainda está trabalhando', 'how much of my claude limit is left',
    'did any agent finish', 'is codex still working', 'limites dos agentes', 'quanto tenho de claude ainda', 'quando renova o limite',
    'o agente está esperando alguma coisa', 'como está o trabalho do claude', 'qual agente está rodando', 'agent limits', 'how much claude do i still have',
    'when does the limit renew', 'is any agent waiting for me', 'how is claude doing', 'which agent is running'
  ],
  'github.look': [
    'como estão meus pull requests', 'tem notificação no github', 'os checks do pr passaram', 'how are my pull requests', 'any github notifications',
    'did the checks pass', 'meus prs', 'notificações do github', 'o ci passou', 'tem review pendente', 'quais pull requests estão abertos',
    'algum check falhou', 'my prs', 'github notifications', 'did the ci pass', 'pending reviews', 'which pull requests are open', 'any failed checks'
  ],
  'theme.set': [
    'coloca o tema escuro', 'muda para o tema claro', 'troca o tema da ilha', 'switch to the dark theme', 'use the light theme', 'change the island theme',
    'tema escuro', 'tema claro', 'deixa a ilha branca', 'muda a aparência para escuro', 'modo escuro na ilha', 'coloca o tema floresta', 'dark theme',
    'light theme', 'make the island white', 'change the look to dark', 'dark mode for the island', 'set the forest theme'
  ],
  'ai': [
    'acha o arquivo do contrato', 'abre o spotify', 'fecha o chrome', 'apaga o lembrete da consulta', 'apaga a nota do portão',
    'muda o lembrete do dentista para as 9', 'conclui o lembrete do pão', 'move as fotos para a pasta viagem', 'qual a capital da frança',
    'me explica o que é juros compostos', 'desliga o computador', 'reinicia o pc', 'desliga o wifi', 'liga o bluetooth', 'escreve um texto sobre gatos',
    'resume esse documento', 'o que você sabe sobre mim', 'lembra que eu moro em santos', 'cria um lembrete do pão e abaixa o volume', 'obrigado',
    'procura a nota do portão', 'abre o site da receita', 'find the contract file', 'open spotify', 'close chrome', 'delete the appointment reminder',
    'delete the gate note', 'move the dentist reminder to 9', 'mark the bread reminder as done', 'what is the capital of france',
    'explain compound interest', 'shut down the computer', 'restart the pc', 'turn off the wifi', 'turn on bluetooth', 'write a text about cats',
    'summarize this document', 'remember that i live in santos', 'set a timer and turn the volume down', 'find the note about the gate',
    'open the website of the bank', 'minimize all windows', 'pausa a música e tranca a tela', 'tira um print e abre o clima',
    'põe um timer e coloca o volume em 20', 'next song and louder', 'remove o lembrete do médico', 'exclui a nota da feira', 'já fiz o lembrete do lixo',
    'passa o lembrete para amanhã', 'delete the note of the plumber', 'i finished the trash reminder', 'toca uma música do legião urbana',
    'coloca rock para tocar', 'play some jazz', 'play a song by queen', 'quem inventou o relógio', 'como funciona um cronômetro',
    'qual a melhor bateria para carro', 'o que é brilho em fotografia', 'quantos decibéis tem um show', 'qual o clima do deserto', 'história do microfone',
    'o que é um timer em eletrônica', 'who invented the clock', 'how do batteries work', 'what is the loudest animal', 'history of the microphone',
    'what does brightness mean in photography', 'best laptop screens', 'what is the climate of the desert', 'manda um email para o joão',
    'responde a mensagem dele', 'envia oi para maria', 'reply to her message', 'send an email', 'aprova o pull request', 'faz o merge',
    'merge the pull request', 'explica o que é um commit', 'abre o word', 'abre o chrome no site da uol', 'fecha o jogo', 'open the browser',
    'close the game', 'acha os arquivos de ontem', 'cria uma pasta de fotos', 'cria um arquivo de texto', 'move os downloads para documentos',
    'find the files of yesterday', 'create a folder of photos', 'qual a distância até a lua', 'me ajuda com a lição de matemática', 'quanto é 7 vezes 8',
    'converte 10 dólares em reais', 'traduz essa frase', 'me dá uma receita de bolo', 'how far is the moon', 'help me with math', 'convert 10 dollars',
    'give me a cake recipe', 'translate this sentence', 'ok', 'beleza', 'tudo bem', 'esquece', 'nada não', 'oi rick', 'bom dia', 'haha', 'thanks', 'okay',
    'never mind', 'hello rick', 'hm deixa eu ver', 'desliga tudo', 'hiberna o pc', 'desligar bluetooth', 'ativa o wifi', 'turn everything off',
    'disable bluetooth', 'lembra que minha cor preferida é azul', 'meu nome é carlos', 'my favorite color is blue', 'quais programas estão abertos',
    'minimiza as janelas', 'which programs are running', 'o que eu anotei sobre a obra', 'resume minhas notas', 'summarize my notes', 'me lembra disso',
    'me lembra daquela coisa', 'remind me of that thing', 'vale a pena levar casaco na viagem', 'should i go for a run given the weather',
    'adiciona recife no clima', 'coloca lisboa como cidade principal', 'tira chicago do clima', 'add tokyo to the weather', 'make london my main city',
    'remove paris from the weather', 'abre a conversa do codex', 'abre o pr 133', 'marca a notificação como lida', 'roda os checks de novo',
    'open the claude conversation', 'open pull request 12', 'mark the notification as read', 'run the checks again', 'por que o céu é azul',
    'quantas luas tem júpiter', 'why does it rain', 'how many moons does saturn have', 'qual o melhor protetor solar', 'melhor época para visitar paris',
    'best time to visit tokyo',
    'troca a saída de som para o fone', 'ejeta o pendrive', 'mede a velocidade da internet', 'encerra a porta 3000', 'abre a porta 5173',
    'muda o plano de energia para alto desempenho', 'baixa o volume do spotify', 'coloca o discord em 30', 'liga o horário de silêncio',
    'silêncio das 22 às 7', 'desliga os avisos de mensagem', 'adia o lembrete para amanhã', 'reabre o lembrete da luz', 'fixa a nota da feira',
    'acrescenta leite na nota da feira', 'libera o modelo da memória', 'switch the sound to the headphones', 'eject the usb stick', 'run a speed test',
    'stop port 3000', 'use the high performance plan', 'turn spotify down', 'set discord to 30', 'quiet hours from 10 to 7', 'stop the message notices',
    'snooze the reminder until tomorrow', 'reopen the light reminder', 'pin the shopping note', 'add milk to the shopping note', 'tira 2 minutos do timer',
    'qual a melhor placa de vídeo', 'quanto custa um ssd', 'meu computador roda esse jogo', 'how much ram do i need for gaming', 'why is my computer slow',
    'what is a power plan'
  ],
  'timer.pause': [
    'pausa o timer', 'segura o timer', 'congela a contagem', 'para um pouco o timer', 'dá um tempo no timer', 'deixa o timer parado',
    'pausa a contagem do bolo', 'pausa o cronograma do timer', 'suspende o timer', 'pause the timer', 'hold the timer', 'freeze the countdown',
    'stop the timer for a moment', 'pause my countdown', 'put the timer on hold', 'timer on pause'
  ],
  'timer.resume': [
    'continua o timer', 'retoma o timer', 'despausa o timer', 'volta a contar o timer', 'segue a contagem', 'solta o timer', 'pode continuar a contagem',
    'faz o timer andar de novo', 'timer pode voltar', 'resume the timer', 'unpause the timer', 'continue the countdown', 'let the timer go on',
    'start the timer again from where it was', 'keep the timer going', 'carry on with the timer'
  ],
  'timer.more': [
    'mais 5 minutos no timer', 'soma 10 minutos no timer', 'aumenta o timer em 2 minutos', 'coloca mais 3 minutos nesse timer',
    'estica o timer por 1 minuto', 'preciso de mais 5 minutos no timer', 'acrescenta 15 minutos na contagem', 'dá mais 10 minutos para o bolo no timer',
    'add 5 minutes to the timer', 'give the timer 10 more minutes', 'extend the timer by 2 minutes', '5 more minutes on the timer',
    'put another 3 minutes on the countdown', 'make the timer 1 minute longer', 'i need 5 more minutes on the timer'
  ],
  'system.look': [
    'quanto a ilha está consumindo', 'quanta memória a ilha usa', 'a ilha está pesada', 'quanto você gasta do computador',
    'quanto de processador o rick usa', 'como está o processador', 'quanto de memória está em uso', 'a cpu está alta',
    'qual a temperatura da placa de vídeo', 'quanto espaço tem no disco', 'quanto sobra no hd', 'o pendrive tem espaço', 'o que está conectado no pc',
    'quanto tem de bateria no mouse', 'por onde está saindo o som', 'qual a saída de áudio', 'qual o plano de energia', 'em que rede eu estou',
    'como está a internet', 'quanto está baixando agora', 'how much memory does the island use', 'how heavy is the island',
    'what are you taking from my computer', 'how is the cpu', 'how much ram is in use', 'what is the gpu temperature', 'how much disk space is left',
    'how much is free on drive d', 'what is connected to my pc', 'battery of my mouse', 'where is the sound coming out', 'what is the audio output',
    'which power plan is on', 'which network am i on', 'how is the internet', 'what is the download traffic now'
  ]
};
