-- Places that link, or could link, to dhyom.in. The backlinks agent writes them, the owner says yes or no in the
-- Dhyom Manager app. Row level security is on with no policies, so only the service role can read or change it.

CREATE TABLE IF NOT EXISTS backlinks (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT        NOT NULL UNIQUE,
  -- The page where the link would go.
  url         TEXT        NOT NULL CHECK (url LIKE 'https://%'),
  kind        TEXT        NOT NULL DEFAULT 'other' CHECK (kind IN ('directory','article','creator','own_site','other')),
  why         TEXT        NOT NULL DEFAULT '',
  -- The exact listing text or message the owner says yes to.
  message     TEXT        NOT NULL DEFAULT '',
  next_step   TEXT        NOT NULL DEFAULT '',
  status      TEXT        NOT NULL DEFAULT 'found' CHECK (status IN ('found','ready','approved','sent','live','skipped')),
  -- The page that carries the link, once it is live.
  live_url    TEXT        CHECK (live_url LIKE 'https://%'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE backlinks ENABLE ROW LEVEL SECURITY;
