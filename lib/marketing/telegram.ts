import { adminClient } from "@/lib/agent/catalogue";
import { must } from "@/lib/marketing/store";

/** Telegram refuses longer messages. */
const MAX_LENGTH = 4096;

/** Where the daily report goes, or null while the bot is not connected. */
export async function telegramChat(): Promise<{ token: string; chatId: string } | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  const row = must("Read the Telegram chat", await adminClient().from("marketing_settings").select("telegram_chat_id").maybeSingle());
  const chatId = (row as { telegram_chat_id: string | null } | null)?.telegram_chat_id;
  return chatId ? { token, chatId } : null;
}

/** Sends plain text, so nothing an agent reports can break the message. */
export async function sendTelegram(chat: { token: string; chatId: string }, text: string, button: { text: string; url: string }): Promise<void> {
  // The address holds the token, so a network error is reported without it
  const res = await fetch(`https://api.telegram.org/bot${chat.token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chat.chatId,
      text: text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text,
      link_preview_options: { is_disabled: true },
      reply_markup: { inline_keyboard: [[button]] },
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => {
    throw new Error("Telegram could not be reached");
  });
  if (!res.ok) {
    const reason = (await res.json().catch(() => null)) as { description?: string } | null;
    throw new Error(`Telegram refused the report: ${reason?.description ?? res.status}`);
  }
}
