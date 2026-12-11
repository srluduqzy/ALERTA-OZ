import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { createHandler } from './bot.js';
import { commands } from './commands/private.js';
import { openDatabase } from './storage/database.js';
import { createTelegramApi } from './telegram/api.js';

const token = process.env.BOT_TOKEN?.trim();
const ownerId = Number(process.env.OWNER_ID);
if (!token || !/^\d+:[\w-]+$/.test(token)) {
  console.error('Configure o BOT_TOKEN do @BotFather no arquivo .env.');
  process.exit(1);
}
if (!Number.isSafeInteger(ownerId) || ownerId <= 0) {
  console.error('Configure seu ID do Telegram em OWNER_ID no arquivo .env.');
  process.exit(1);
}

const officialGroupIds = new Set([
  '-1004412092954', // Playwand
  '-1003639686512', // Levelwand
  '-1003468503629', // Wicked Chat
  '-1003395622281', // Musiwand
  '-1003383465618', // Shiz University
  '-1003339096885', // Geekwand
  '-1003290902971', // Multiwand
  '-1003270170836', // Cinewand
]);

const api = createTelegramApi(token);

async function run() {
  const me = await api('getMe');
  await api('setMyCommands', { commands, scope: { type: 'all_private_chats' } });
  await api('setMyCommands', { commands, scope: { type: 'all_group_chats' } });
  await api('deleteWebhook', { drop_pending_updates: false });

  const dataDir = new URL('../data/', import.meta.url);
  mkdirSync(dataDir, { recursive: true });
  const db = openDatabase(new URL('vigia.sqlite', dataDir));
  const handle = createHandler({ db, api, username: me.username, ownerId, botId: me.id, officialGroupIds });
  const saveOffset = db.prepare('INSERT OR REPLACE INTO polling (id, next_offset) VALUES (1, ?)');
  let offset = db.prepare('SELECT next_offset FROM polling WHERE id = 1').get()?.next_offset ?? 0;

  console.log(`💚 Vigia Esmeralda online em @${me.username}.`);
  while (true) {
    let updates;
    try {
      updates = await api('getUpdates', {
        offset,
        timeout: 25,
        allowed_updates: ['message', 'my_chat_member', 'callback_query'],
      });
    } catch (error) {
      if (error.code === 409) throw new Error('Já existe outra instância usando este token. Encerre a outra antes de iniciar.');
      console.error(error.message);
      await sleep(3_000);
      continue;
    }

    if (!updates.length && offset) {
      // A successful poll has confirmed the previous offset.
      offset = 0;
      saveOffset.run(offset);
    }
    for (const update of updates) {
      try {
        await handle(update);
      } catch (error) {
        console.error(`Falha no evento ${update.update_id} — ${error.message}`);
      }
      offset = update.update_id + 1;
      saveOffset.run(offset);
    }
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
