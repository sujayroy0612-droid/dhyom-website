-- telegram_chat_id is where the daily report goes. The bot's token stays in Vercel.
ALTER TABLE marketing_settings ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT;

-- The Instagram check now reports to the manager too.
ALTER TABLE agent_reports DROP CONSTRAINT IF EXISTS agent_reports_agent_check;
ALTER TABLE agent_reports ADD CONSTRAINT agent_reports_agent_check
  CHECK (agent IN ('reels','instagram','comment_dm','creators','whatsapp_offers','pinterest'));
