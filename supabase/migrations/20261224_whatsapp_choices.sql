-- Who may get offers on WhatsApp. id is a phone (919876543210) or, without one, an email.
-- Row level security is on with no policies, so only the service role can read or change it.

CREATE TABLE IF NOT EXISTS whatsapp_choices (
  id          TEXT        PRIMARY KEY,
  choice      TEXT        NOT NULL CHECK (choice IN ('yes','no','hidden')),
  source      TEXT        NOT NULL CHECK (source IN ('checkout','owner')),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE whatsapp_choices ENABLE ROW LEVEL SECURITY;
