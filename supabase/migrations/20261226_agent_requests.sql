-- What the owner asks an agent to do from the Dhyom Manager app, and the agent's answer.
-- Row level security is on with no policies, so only the service role can read or change it.

CREATE TABLE IF NOT EXISTS agent_requests (
  id          UUID        PRIMARY KEY,
  -- Part of the private link the agent answers on. It opens this one request only.
  reply_key   UUID        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  agent       TEXT        NOT NULL,
  request     TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'new' CHECK (status IN ('new','working','answered')),
  reply       TEXT,
  link        TEXT        CHECK (link LIKE 'https://%'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE agent_requests ENABLE ROW LEVEL SECURITY;

-- The content calendar reports like the other agents, with its planned posts as a list.
ALTER TABLE agent_reports DROP CONSTRAINT IF EXISTS agent_reports_agent_check;
ALTER TABLE agent_reports ADD CONSTRAINT agent_reports_agent_check
  CHECK (agent IN ('reels','calendar','instagram','comment_dm','creators','whatsapp_offers','pinterest'));
ALTER TABLE agent_reports ADD COLUMN IF NOT EXISTS posts JSONB;
