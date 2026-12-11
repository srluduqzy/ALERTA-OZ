import { randomUUID } from 'node:crypto';
import { handleCommand, wordPage } from './commands/private.js';
import { createGroupMonitor, isGroup } from './groups/monitor.js';
import { prepareQueries } from './storage/database.js';
import { createSender } from './telegram/messages.js';

export function createHandler({ db, api, username, ownerId, botId, officialGroupIds }) {
  const sql = prepareQueries(db);
  const { send, sendPrivate } = createSender(api);
  const isOfficial = (chatId) => officialGroupIds.has(String(chatId));
  const groups = createGroupMonitor({ sql, api, send, sendPrivate, ownerId, botId, isOfficial });

  const pending = new Map();
  const lifetime = 5 * 60 * 1000;
  async function confirmClear(userId, reply) {
    const words = sql.list.all(userId).map(({ label }) => label);
    if (!words.length) {
      await reply(`📖 <b>Páginas à espera de magia</b>

Seu grimório já está em branco. Quando quiser escrever uma nova palavra, use /adicionar. 💚`);
      return;
    }
    const token = randomUUID();
    const count = words.length === 1 ? '1 palavra' : `${words.length} palavras`;
    const message = await reply(`🪄 <b>Virar a página?</b>

Isso vai remover <b>${count}</b> do seu grimório. Quer mesmo apagar tudo?`, {
      reply_markup: { inline_keyboard: [[
        { text: '🌹 Sim', callback_data: `clear:yes:${token}` },
        { text: '🥀 Não', callback_data: `clear:no:${token}` },
      ]] },
    });
    const request = { token, words, chatId: message.chat.id, messageId: message.message_id };
    pending.set(userId, request);
    setTimeout(() => {
      if (pending.get(userId) === request) pending.delete(userId);
    }, lifetime).unref();
  }

  async function handleClear(query) {
    const match = query.data?.match(/^clear:(yes|no):([a-f0-9-]+)$/);
    if (!match) return;
    const userId = query.from.id;
    const request = pending.get(userId);
    const answer = (text) => api('answerCallbackQuery', { callback_query_id: query.id, text });
    if (!request || request.token !== match[2] || request.chatId !== query.message?.chat.id ||
        request.messageId !== query.message.message_id) {
      await answer('Esta confirmação expirou ou pertence a outro grimório.');
      return;
    }

    pending.delete(userId);
    let text = '🥀 <b>Feitiço desfeito</b>\n\nAs palavras continuam guardadas no seu grimório.';
    if (match[1] === 'yes') {
      const current = sql.list.all(userId).map(({ label }) => label);
      if (JSON.stringify(current) === JSON.stringify(request.words)) {
        sql.removeAll.run(userId);
        text = '🪄 <b>Páginas em branco</b>\n\nA tinta de esmeralda se dissipou e seu grimório ficou em branco. Quando quiser preenchê-lo de novo, é só usar /adicionar. 💚';
      } else {
        text = '📖 Seu grimório mudou desde a pergunta. Use /remover * para conferir a lista antes de apagar.';
      }
    }

    await answer();
    await api('editMessageText', {
      chat_id: request.chatId,
      message_id: request.messageId,
      text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [] },
    });
  }

  async function handleWords(query, match) {
    const [, owner, tab, page] = match;
    const answer = (text) => api('answerCallbackQuery', { callback_query_id: query.id, text });
    if (owner !== String(query.from.id)) {
      await answer('Este grimório pertence a outra pessoa.');
      return;
    }
    await answer();
    try {
      await api('editMessageText', {
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        parse_mode: 'HTML',
        ...wordPage(sql, query.from.id, tab, Number(page)),
      });
    } catch (error) {
      if (!(error.code === 400 && /message is not modified/i.test(error.message))) throw error;
    }
  }

  const dependencies = { sql, send, confirmClear };
  return async (update) => {
    if (update.callback_query) {
      const chat = update.callback_query.message?.chat;
      if (!chat || (isGroup(chat) && !isOfficial(chat.id))) return;
      const words = update.callback_query.data?.match(/^words:(\d+):(wanted|ignored):(\d+)$/);
      if (words) await handleWords(update.callback_query, words);
      else await handleClear(update.callback_query);
      return;
    }
    if (update.my_chat_member) {
      await groups.onMembership(update.my_chat_member);
      return;
    }

    const message = update.message;
    if (!message) return;

    if (isGroup(message.chat)) {
      if (!isOfficial(message.chat.id)) return;
      if (await handleCommand(dependencies, message, username, true)) return;
      await groups.handleMessage(message);
    } else if (message.chat.type === 'private' && message.text) {
      const ownerCommand = message.text.match(/^[/.]saloes(?:@(\w+))?\s*$/i);
      if (ownerCommand) {
        if (message.from?.id === ownerId && message.chat.id === ownerId &&
            (!ownerCommand[1] || ownerCommand[1].toLowerCase() === username.toLowerCase())) {
          await groups.sendGroupList();
        }
        return;
      }
      await handleCommand(dependencies, message, username);
    }
  };
}
