/** Our Telegram chat. Nothing here throws the bot's token: its address has the token in it. */
import { londonTime, londonDay } from "./pick.mjs";

export function makeTelegram(token, chat, { fetch: get = fetch } = {}) {
  if (!token) return null;
  async function call(method, body) {
    let why;
    for (let i = 0; i < 3; i++) {
      try {
        const res = await get(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
        const j = await res.json();
        if (j.ok) return j.result;
        why = j.description;
        if (j.parameters?.retry_after) await new Promise((r) => setTimeout(r, Math.min(60, j.parameters.retry_after) * 1000));
        else if (res.status < 500) break;
      } catch { why = "no answer"; }
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
    throw new Error(`Telegram ${method}: ${why}`);
  }
  // Built at two in the morning, so silent until seven.
  const quiet = () => Date.now() < londonTime(londonDay(Date.now()), "07:00");
  const send = (method, body) => call(method, { chat_id: chat, disable_notification: quiet(), ...body });
  return { call, ready: !!chat, say: (text, reply_markup) => send("sendMessage", { text: text.slice(0, 4000), link_preview_options: { is_disabled: true }, ...(reply_markup && { reply_markup }) }), send };
}
