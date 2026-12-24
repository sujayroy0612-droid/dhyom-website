-- Traffic agent: buyer guides, written weekly as drafts and published after approval

CREATE TABLE IF NOT EXISTS journal_guides (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         TEXT        NOT NULL UNIQUE,
  title        TEXT        NOT NULL,
  content      JSONB       NOT NULL,
  status       TEXT        NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','skipped')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ
);

-- Visitors can read published guides only. Drafts are for the service role.
ALTER TABLE journal_guides ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Published guides are public" ON journal_guides;
CREATE POLICY "Published guides are public" ON journal_guides
  FOR SELECT USING (status = 'published');
