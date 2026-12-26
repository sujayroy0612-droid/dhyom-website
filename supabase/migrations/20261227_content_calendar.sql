-- The Instagram calendar in the Dhyom Manager app: every planned, made and posted reel, post and story.
-- Row level security is on with no policies, so only the service role can read or change it.

CREATE TABLE IF NOT EXISTS content_calendar (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Null while no day is fixed. The time is Indian time.
  post_date   DATE,
  post_time   TIME,
  kind        TEXT        NOT NULL DEFAULT 'reel' CHECK (kind IN ('reel','post','story')),
  title       TEXT        NOT NULL,
  details     TEXT        NOT NULL DEFAULT '',
  state       TEXT        NOT NULL DEFAULT 'idea' CHECK (state IN ('idea','making','approval','scheduled','posted','on_hold')),
  link        TEXT        CHECK (link LIKE 'https://%'),
  -- Posts from one confirmed plan, so a second tap on Confirm adds nothing.
  plan_id     UUID,
  plan_index  INT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, plan_index)
);

ALTER TABLE content_calendar ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS content_calendar_date ON content_calendar (post_date);

-- The calendar line is now read from this table
DELETE FROM agent_reports WHERE agent = 'calendar';
ALTER TABLE agent_reports DROP COLUMN IF EXISTS posts;
