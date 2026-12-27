/** Tells our Telegram chat a job failed: node scripts/tell-social.mjs "What failed" */
import { makeTelegram } from "../tools/social/telegram.mjs";
const tg = makeTelegram(process.env.TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_CHAT_ID);
if (tg?.ready) await tg.say(`${process.argv[2]}\n${process.env.RUN_URL || ""}`); else console.log("Telegram isn't connected yet.");
