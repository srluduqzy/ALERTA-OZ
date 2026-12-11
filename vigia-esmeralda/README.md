# 💚 Vigia Esmeralda 🩷

Um bot independente para acompanhar nomes de cartas e termos de troca nos grupos do gacha com tema de Wicked.

## Abrir no VS Code e configurar no Windows

1. No Telegram, abra o @BotFather, use `/newbot` e copie o token do novo bot.
2. Extraia o ZIP. No VS Code, selecione **Arquivo → Abrir Pasta** e escolha `vigia-esmeralda`, onde está o `package.json`. Abra o terminal integrado com **Terminal → Novo Terminal**. Com Node.js 24 ou superior, rode:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

3. Preencha `BOT_TOKEN` e `OWNER_ID`. O último é o seu ID numérico do Telegram. Se ainda não souber seu ID, use provisoriamente `OWNER_ID=1`, inicie o bot, envie `/start` no privado e copie o número exibido. Depois pare com Ctrl+C, coloque o ID correto e reinicie.
4. Pressione **F5** e selecione **Vigia Esmeralda** se o VS Code pedir uma configuração. Para iniciar pelo terminal integrado, rode `npm start`. Use um modo por vez. O bot usa recursos nativos do Node.js e dispensa `npm install`.
5. Envie `/start` no privado antes de adicionar o bot aos grupos. Adicione-o a cada grupo oficial como administrador, para que ele leia as mensagens e confira a participação dos usuários. Se adicioná-lo primeiro como membro, o grupo é cadastrado imediatamente e a vigilância começa assim que o bot for promovido.

Mantenha uma instância ligada para receber os avisos. As palavras e os grupos ficam em `data/vigia.sqlite`. Preserve esse arquivo ao mover ou atualizar o projeto.

Se você já rodava a versão anterior, encerre o bot e copie o seu `.env` e a pasta `data/` para a nova pasta `vigia-esmeralda` antes de iniciar. Use os arquivos existentes apenas para a mesma conta de bot.

## Estrutura do projeto

| Pasta ou arquivo | Conteúdo |
|---|---|
| `.vscode/launch.json` | Configuração de execução e depuração com F5 |
| `src/index.js` | Inicialização, configuração e leitura de atualizações |
| `src/bot.js` | Encaminhamento dos eventos do Telegram |
| `src/commands/private.js` | Comandos privados e textos do grimório |
| `src/groups/monitor.js` | Cadastro de grupos, busca de palavras e alertas |
| `src/storage/database.js` | Criação do banco SQLite e consultas |
| `src/telegram/` | Comunicação com a API e envio de mensagens |
| `.env.example` | Modelo para configurar token e ID do dono |
| `data/` | Banco local, criado automaticamente ao iniciar com token válido |

## Uso

- `/start` abre as instruções e inicia a conversa privada.
- `/adicionar Elphaba` guarda uma palavra. Também funciona com nomes compostos, como `/adicionar Cidade das Esmeraldas`.
- `/remover Elphaba` retira a palavra.
- `/palavras` mostra sua lista.

O dono configurado recebe um aviso privado quando o bot entra em um grupo. A entrada do bot define quais grupos entram na rede de trocas. Cada pessoa usa uma única lista, aplicada automaticamente em todos os grupos monitorados dos quais participa. Cada lista comporta até 100 termos de até 80 caracteres. A busca inclui mensagens novas e legendas recebidas pelo bot, ignora maiúsculas e acentos e respeita os limites das palavras. Por exemplo, `pó` corresponde a `PÓ!`, mas não a `porta`. Vários termos encontrados na mesma mensagem geram um único aviso por usuário.

## Links dos avisos

- **Grupo público:** o nome do grupo aponta para o endereço público.
- **Supergrupo privado:** o botão abre a mensagem para quem tem acesso. Para o nome do grupo também ser clicável, dê ao bot a permissão de convidar usuários. Ele cria um link com solicitação de entrada.
- **Grupo básico:** o Telegram não oferece link direto para a mensagem. Use um supergrupo para ter o botão de abrir a mensagem.

Teste com outra conta que faça parte do grupo, abra o privado e adicione `Glinda`. Depois envie uma mensagem com esse nome no grupo. Para monitorar também publicações automáticas do bot de gacha, ative o modo de comunicação entre bots no @BotFather para o Vigia Esmeralda.

[Documentação de links do Telegram](https://core.telegram.org/api/links) · [Comunicação entre bots](https://core.telegram.org/api/bots/bot-to-bot)
