export function createSender(api) {
  function send(chatId, text, buttons = [], options = {}) {
    return api('sendMessage', {
      ...options,
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(buttons.length && {
        reply_markup: { inline_keyboard: [buttons.map(([text, url]) => ({ text, url }))] },
      }),
    });
  }

  async function sendPrivate(id, text, buttons) {
    try {
      await send(id, text, buttons);
    } catch (error) {
      if (error.code === 403 || (error.code === 400 && /chat not found/i.test(error.message))) {
        return false;
      }
      throw error;
    }
    return true;
  }

  return { send, sendPrivate };
}
