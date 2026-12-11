import { escape, normalize } from '../text.js';

export const isGroup = (chat) => ['group', 'supergroup'].includes(chat.type);
const isMember = ({ status, is_member }) =>
  ['member', 'administrator', 'creator'].includes(status) || (status === 'restricted' && is_member);

function messageLink(message) {
  const { chat, message_id: id } = message;
  if (chat.username) return `https://t.me/${chat.username}/${id}`;
  if (chat.type === 'supergroup') return `https://t.me/c/${String(chat.id).slice(4)}/${id}`;
}

export function createGroupMonitor({ sql, api, send, sendPrivate, ownerId, botId, isOfficial }) {
  async function getGroupLink(chat, admin, current) {
    if (chat.username) return `https://t.me/${chat.username}`;
    if (current.invite_link) return current.invite_link;
    try {
      const details = await api('getChat', { chat_id: chat.id });
      if (details.invite_link) {
        sql.saveInvite.run(details.invite_link, chat.id);
        return details.invite_link;
      }
      if (!admin.can_invite_users) return;
      const invite = await api('createChatInviteLink', {
        chat_id: chat.id,
        name: 'Vigia Esmeralda',
        creates_join_request: true,
      });
      sql.saveInvite.run(invite.invite_link, chat.id);
      return invite.invite_link;
    } catch (error) {
      if (![400, 403].includes(error.code)) throw error;
    }
  }

  async function onMembership({ chat, old_chat_member: old, new_chat_member: member }) {
    if (!isGroup(chat)) return;
    if (!isMember(member)) {
      sql.deactivate.run(chat.id);
      return;
    }

    if (!isOfficial(chat.id)) {
      sql.deactivate.run(chat.id);
      try {
        if (!isMember(old)) {
          await send(chat.id, `💚 <b>Salão reservado</b>

O Alerta Oz é exclusivo do <b>Wicked Bot</b> e só funciona nos grupos oficiais.`);
        }
      } finally {
        await api('leaveChat', { chat_id: chat.id });
      }
      return;
    }

    const admin = member.status === 'administrator';
    const changed = sql.activate.run(chat.id).changes;
    if (!changed && old.status === member.status && old.can_invite_users === member.can_invite_users) return;

    const url = await getGroupLink(chat, member, sql.group.get(chat.id));
    const access = admin
      ? 'As palavras dos membros já valem aqui automaticamente.'
      : 'Para começar a vigiar, promova o bot a administrador do grupo.';
    const links = chat.type === 'group'
      ? '\nPara ter links diretos das mensagens, use um supergrupo.'
      : '';
    await sendPrivate(ownerId,
      `💚 <b>${admin ? 'Novo grupo no mapa de Oz' : 'Grupo registrado em Oz'}</b>

<b>${escape(chat.title)}</b>
${access}${links}`,
      url ? [['💚 Abrir grupo', url]] : []);
  }

  async function onGroupMessage(message) {
    const { chat } = message;
    const current = sql.group.get(chat.id);
    if (!current) return;
    const content = normalize(message.text ?? message.caption ?? '');
    if (!content) return;

    // Enumerate complete words and phrases up to the maximum stored term length.
    const candidates = new Set();
    const wordChar = /[\p{L}\p{M}\p{N}_-]/u;
    const chars = Array.from(content);
    for (let start = 0; start < chars.length; start++) {
      if (start > 0 && wordChar.test(chars[start - 1])) continue;
      if (chars[start] === ' ') continue;
      let term = '';
      for (let end = start; end < chars.length; end++) {
        term += chars[end];
        if (term.length > 80) break;
        if (chars[end] !== ' ' && !wordChar.test(chars[end + 1] ?? '')) {
          candidates.add(term);
        }
      }
    }
    const recipients = new Map();
    for (const term of candidates) {
      for (const { user_id: id, label } of sql.watchers.all(term)) {
        if (id === message.from?.id) continue;
        if (!recipients.has(id)) recipients.set(id, []);
        recipients.get(id).push(label);
      }
    }
    if (!recipients.size) return;
    for (const term of candidates) {
      for (const { user_id } of sql.ignoring.all(term)) recipients.delete(user_id);
      if (!recipients.size) return;
    }

    const botMember = await api('getChatMember', { chat_id: chat.id, user_id: botId });
    if (botMember.status !== 'administrator') return;
    const groupUrl = await getGroupLink(chat, botMember, current);
    const url = messageLink(message);
    const groupName = escape(chat.title.toLocaleUpperCase('pt-BR'));
    const title = groupUrl
      ? `<b><a href="${escape(groupUrl)}">${groupName}</a></b>`
      : `<b>${groupName}</b>`;
    for (const [id, labels] of recipients) {
      const member = await api('getChatMember', { chat_id: chat.id, user_id: id }).catch((error) => {
        if ([400, 403].includes(error.code)) return { status: 'left' };
        throw error;
      });
      if (!isMember(member)) continue;
      const extra = labels.length > 10 ? ` e mais ${labels.length - 10}` : '';
      const terms = labels.slice(0, 10).map((label) => `<b>${escape(label)}</b>`).join(', ') + extra;
      const name = [member.user?.first_name, member.user?.last_name].filter(Boolean).join(' ');
      const greeting = name ? `${escape(name)}, chegou` : 'Chegou';
      const mention = labels.length === 1 ? 'Alguém mencionou' : 'Uma mensagem mencionou';
      await sendPrivate(id,
        `🫧 <b>Correio da Cidade das Esmeraldas</b> 💚

${greeting} uma bolha com notícia pra você! ${mention} ${terms} em ${title}.${url ? '' : '\n\n🪄 Este grupo ainda não tem link direto para a mensagem.'}`,
        url ? [['🩷 Siga a bolha até a conversa', url]] : groupUrl ? [['💚 Abrir grupo', groupUrl]] : []);
    }
  }

  async function sendGroupList() {
    await sendPrivate(ownerId, `🪡 <b>Salões da Cidade das Esmeraldas</b>

✦ <a href="https://t.me/+4c0d9XmZ0m5iMzcx">Playwand</a>
✦ <a href="https://t.me/+c_oK88XDnXM0Mzcx">Levelwand.</a>
✦ <a href="https://t.me/+LuWflyr-bu5lZDFh">Wicked Chat</a>
✦ <a href="https://t.me/+eA0COpDg5Jc5MjIx">Musiwand</a>
✦ <a href="https://t.me/shizwicked">Shiz University</a>
✦ <a href="https://t.me/+0tqpp1NJnuA3MTQ5">Geekwand</a>
✦ <a href="https://t.me/+NF9bwkHRZHM3YTcx">Multiwand</a>
✦ <a href="https://t.me/+4Swr9WXOp205YTY5">Cinewand</a>`);
  }

  async function handleMessage(message) {
    if (message.migrate_to_chat_id) {
      if (sql.group.get(message.chat.id)) {
        if (isOfficial(message.migrate_to_chat_id)) sql.activate.run(message.migrate_to_chat_id);
        sql.deactivate.run(message.chat.id);
      }
      return;
    }
    if (message.migrate_from_chat_id && sql.group.get(message.migrate_from_chat_id)) {
      sql.activate.run(message.chat.id);
      sql.deactivate.run(message.migrate_from_chat_id);
      return;
    }
    if (message.entities?.some(({ type, offset }) => type === 'bot_command' && offset === 0)) return;
    if (/^\.(?:start|adicionar|remover|palavras|ignorar|saloes)(?:@\w+)?(?:\s|$)/i.test(message.text ?? '')) return;
    await onGroupMessage(message);
  }

  return { onMembership, handleMessage, sendGroupList };
}
