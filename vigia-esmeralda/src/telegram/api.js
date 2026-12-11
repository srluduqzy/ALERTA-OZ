import { setTimeout as sleep } from 'node:timers/promises';

export function createTelegramApi(token) {
  return async function api(method, params = {}) {
    while (true) {
      let response;
      try {
        response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
          signal: AbortSignal.timeout(45_000),
        });
      } catch {
        throw new Error(`Falha de conexão ao chamar ${method}.`);
      }
      const data = await response.json().catch(() => null);
      if (data?.ok) return data.result;
      if (response.status === 429) {
        await sleep((data?.parameters?.retry_after ?? 2) * 1_000);
        continue;
      }
      const reason = data?.description ?? 'Resposta inesperada do Telegram';
      throw Object.assign(new Error(`${method} — ${reason.replaceAll(token, '[oculto]')}`), {
        code: data?.error_code ?? response.status,
      });
    }
  };
}
