-- The latest report from each Dhyom agent that runs outside this website (n8n, Instagram, Pinterest).
-- Row level security is on with no policies, so only the service role can read or change it.

CREATE TABLE IF NOT EXISTS agent_reports (
  agent       TEXT        PRIMARY KEY CHECK (agent IN ('reels','comment_dm','creators','whatsapp_offers','pinterest')),
  status      TEXT        NOT NULL CHECK (status IN ('working','waiting','off','problem')),
  summary     TEXT        NOT NULL,
  needs_you   TEXT,
  link        TEXT        CHECK (link LIKE 'https://%'),
  numbers     JSONB       NOT NULL DEFAULT '{}',
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE agent_reports ENABLE ROW LEVEL SECURITY;
