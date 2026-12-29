-- Totals for every visit to dhyom.in, also when cookies are declined. There is no row per visitor and nothing that
-- could tell two visitors apart: a visit only adds 1 to that day's totals.
-- Row level security is on with no policies, so only the service role can read or change it.

CREATE TABLE IF NOT EXISTS visit_counts (
  day    DATE NOT NULL,
  -- visit, page, source, place, device, step or robot
  kind   TEXT NOT NULL,
  value  TEXT NOT NULL,
  n      INT  NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, value)
);

ALTER TABLE visit_counts ENABLE ROW LEVEL SECURITY;

-- Adds 1 to each total. `items` is a list of {"kind","value"}. After 300 different values of a kind in one day,
-- new ones count as "Other", so nobody can fill the table with invented pages.
CREATE OR REPLACE FUNCTION add_visit_counts(items JSONB) RETURNS VOID
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  today DATE := (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE;
  item  RECORD;
BEGIN
  FOR item IN SELECT x.kind, x.value FROM jsonb_to_recordset(items) AS x(kind TEXT, value TEXT) ORDER BY 1, 2 LOOP
    UPDATE visit_counts SET n = n + 1 WHERE day = today AND kind = item.kind AND value = item.value;
    IF NOT FOUND THEN
      INSERT INTO visit_counts AS v (day, kind, value, n)
      VALUES (today, item.kind,
        CASE WHEN (SELECT COUNT(*) FROM visit_counts WHERE day = today AND kind = item.kind) >= 300 THEN 'Other' ELSE item.value END, 1)
      ON CONFLICT (day, kind, value) DO UPDATE SET n = v.n + 1;
    END IF;
  END LOOP;
END $$;

-- The biggest totals of each kind between two days, both included.
CREATE OR REPLACE FUNCTION visit_totals(from_day DATE, to_day DATE) RETURNS TABLE (kind TEXT, value TEXT, n BIGINT)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT t.kind, t.value, t.total FROM (
    SELECT c.kind, c.value, SUM(c.n) AS total, ROW_NUMBER() OVER (PARTITION BY c.kind ORDER BY SUM(c.n) DESC, c.value) AS place
    FROM visit_counts c WHERE c.day BETWEEN from_day AND to_day GROUP BY c.kind, c.value
  ) t WHERE t.place <= 15 ORDER BY t.kind, t.place
$$;

-- One line per day that has any count.
CREATE OR REPLACE FUNCTION visit_days(from_day DATE, to_day DATE) RETURNS TABLE (day DATE, visits BIGINT, pages BIGINT, robots BIGINT)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT c.day,
    COALESCE(SUM(c.n) FILTER (WHERE c.kind = 'visit'), 0),
    COALESCE(SUM(c.n) FILTER (WHERE c.kind = 'page'), 0),
    COALESCE(SUM(c.n) FILTER (WHERE c.kind = 'robot'), 0)
  FROM visit_counts c WHERE c.day BETWEEN from_day AND to_day GROUP BY c.day ORDER BY c.day
$$;

REVOKE ALL ON visit_counts FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION add_visit_counts(JSONB), visit_totals(DATE, DATE), visit_days(DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION add_visit_counts(JSONB), visit_totals(DATE, DATE), visit_days(DATE, DATE) TO service_role;
