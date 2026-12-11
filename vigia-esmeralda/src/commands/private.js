import { escape, normalize } from '../text.js';

export const commands = [
  { command: 'start', description: '💚 Boas-vindas a Oz' },
  { command: 'adicionar', description: '🪶 Grave uma palavra no grimório' },
  { command: 'remover', description: '🥀 Apague uma palavra do grimório' },
  { command: 'ignorar', description: '🧹 Silencie uma palavra' },
  { command: 'palavras', description: '📖 Consulte seu grimório' },
];

export function wordPage(sql, id, tab = 'wanted', requestedPage = 0) {
  const ignored = tab === 'ignored';
  const words = ignored ? sql.ignored.all(id) : sql.list.all(id);
  const pageSize = 12;
  const total = Math.max(1, Math.ceil(words.length / pageSize));
  const page = Math.min(requestedPage, total - 1);
  const title = ignored ? '🥀 <i>Palavras ignoradas</i>' : '🌹 <i>Palavras desejadas</i>';
  const empty = ignored ? 'Nenhuma palavra ignorada.' : 'Seu grimório ainda está em branco.';
  const hint = ignored
    ? 'Utilize /remover para remover uma palavra.'
    : 'Utilize /adicionar para adicionar uma nova palavra.';
  const entries = words.slice(page * pageSize, (page + 1) * pageSize)
    .map(({ label }) => `✦ <code>${escape(label)}</code>`).join('\n');
  const button = (text, section, target) => ({
    text, callback_data: `words:${id}:${section}:${target}`,
  });
  const arrows = [];
  if (page > 0) arrows.push(button('⬅️', tab, page - 1));
  if (page + 1 < total) arrows.push(button('➡️', tab, page + 1));

  return {
    text: `📖 <b>Grimório de Oz</b>\n${title}\n\n${entries || empty}${total > 1 ? `\n\n<i>Página ${page + 1} de ${total}</i>` : ''}\n\n<i>${hint}</i>`,
    reply_markup: { inline_keyboard: [
      [button(ignored ? '🌹' : '🌹✔️', 'wanted', ignored ? 0 : page),
       button(ignored ? '🥀✔️' : '🥀', 'ignored', ignored ? page : 0)],
      ...(arrows.length ? [arrows] : []),
    ] },
  };
}

async function onCommand({ sql, send, confirmClear }, message, command, term) {
  const chatId = message.chat.id;
  const id = message.from?.id ?? chatId;
  const reply = (text, options = {}) => send(chatId, text, [], {
    ...options,
    ...(message.chat.type !== 'private' && {
      reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true },
    }),
  });
  if (command === 'start') {
    await reply(`💚 <b>Boas-vindas à Cidade das Esmeraldas</b>

Tem alguma carta na sua lista de desejos? Guarde o nome dela no seu grimório. Quando alguém mencionar uma palavra salva em um grupo de trocas monitorado do qual você faz parte, <b>eu te aviso no privado</b>.

✨ <code>/adicionar</code> — salvar uma palavra
🪄 <code>/remover</code> — remover uma palavra
🧹 <code>/ignorar</code> — silenciar uma palavra
📖 <code>/palavras</code> — ver seu grimório

Dá pra salvar nomes com espaços também. Experimente <code>/adicionar Cidade das Esmeraldas</code>.`);
    return;
  }
  if (command === 'palavras') {
    const { text, reply_markup } = wordPage(sql, id);
    await reply(text, { reply_markup });
    return;
  }

  if (command === 'remover' && term === '*') {
    await confirmClear(id, reply);
    return;
  }

  if (command === 'remover' && !term) {
    await reply('🪄 Use <code>/remover Elphaba</code>. Se usar asterisco (*) no lugar da palavra, removerá todas as palavras do grimório.');
    return;
  }

  const normalized = normalize(term);
  if (!/[\p{L}\p{N}]/u.test(normalized) || Math.max(term.length, normalized.length) > 80) {
    await reply(`🪄 Use <code>/${command} Elphaba</code>. O termo precisa ter alguma letra ou número e pode ter até 80 caracteres.`);
    return;
  }

  if (command === 'ignorar') {
    const { changes } = sql.ignore.run(id, normalized, term);
    await reply(changes
      ? `🥀 <b>Um sussurro a menos</b>

Se <b>${escape(term)}</b> aparecer na mesma mensagem que uma palavra do seu grimório, a bolha fica em Oz.`
      : `🥀 <b>${escape(term)}</b> já está na sua lista de palavras ignoradas.`);
    return;
  }

  if (command === 'remover') {
    const result = sql.remove.run(id, normalized);
    const removed = result.changes || sql.unignore.run(id, normalized).changes;
    await reply(removed
      ? `🪄 <b>${escape(term)}</b> saiu do seu grimório.`
      : '🩷 Essa palavra não está no seu grimório. Use /palavras para conferir.');
    return;
  }

  if (sql.find.get(id, normalized)) {
    await reply('💚 Essa palavra já está guardada no seu grimório.');
    return;
  }
  if (sql.list.all(id).length >= 100) {
    await reply('📖 Seu grimório comporta 100 termos. Use /palavras para ver quais você pode trocar.');
    return;
  }
  sql.add.run(id, normalized, term);
  await reply(`🪶 <b>À tinta de esmeralda</b>

Escrevi <b>${escape(term)}</b> nas páginas do seu grimório. Se essa palavra ecoar pelos salões de Oz, uma bolha cor-de-rosa leva o aviso até você. 🫧`);
}

export async function handleCommand(dependencies, message, username, inGroup = false) {
  const match = message.text?.match(/^[/.](start|adicionar|remover|palavras|ignorar)(?:@(\w+))?(?:\s+([\s\S]*))?$/i);
  if (!match) return false;
  if (match[2] && match[2].toLowerCase() !== username.toLowerCase()) return true;

  const command = match[1].toLowerCase();
  if (!inGroup || (message.from && !message.from.is_bot && !message.sender_chat)) {
    await onCommand(dependencies, message, command, (match[3] ?? '').trim());
  }
  return true;
}
