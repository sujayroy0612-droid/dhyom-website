-- Marketing agent: its on/off switch, the people it writes to, and a log of each paid run.
-- Row level security is on with no policies, so only the service role can read or change these.

CREATE TABLE IF NOT EXISTS marketing_settings (
  id    BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  mode  TEXT    NOT NULL DEFAULT 'off' CHECK (mode IN ('off','prepare','send'))
);
INSERT INTO marketing_settings DEFAULT VALUES ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS outreach_leads (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  kind         TEXT        NOT NULL CHECK (kind IN ('creator','gifting','corporate')),
  name         TEXT        NOT NULL,
  email        TEXT        NOT NULL UNIQUE CHECK (email = lower(email)),
  source_url   TEXT        NOT NULL,
  why          TEXT        NOT NULL,
  subject      TEXT        NOT NULL,
  body         TEXT        NOT NULL,
  followup     TEXT        NOT NULL,
  -- 'sending' is claimed before the email leaves, so a crash can never send it twice
  status       TEXT        NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft','approved','sending','sent','followed_up','replied','bounced','failed','skipped')),
  message_id   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at      TIMESTAMPTZ,
  followup_at  TIMESTAMPTZ,
  replied_at   TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS marketing_runs (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  job         TEXT        NOT NULL CHECK (job IN ('leads','plan')),
  cost_usd    NUMERIC     NOT NULL DEFAULT 0,
  result      JSONB       NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE marketing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE outreach_leads     ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketing_runs     ENABLE ROW LEVEL SECURITY;
