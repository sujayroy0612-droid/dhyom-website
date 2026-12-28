-- Names for calendar posts: J1, J2 for January, F1, F2 for February, and so on, from January 2027.
-- The app turns code_month and code_no into the name. A post gets it with its first day and keeps it,
-- except that an idea moved to another month takes a name from that month.

ALTER TABLE content_calendar
  ADD COLUMN IF NOT EXISTS code_month DATE,
  ADD COLUMN IF NOT EXISTS code_no    INT;

CREATE UNIQUE INDEX IF NOT EXISTS content_calendar_code ON content_calendar (code_month, code_no);

CREATE OR REPLACE FUNCTION name_calendar_post() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  month DATE := date_trunc('month', NEW.post_date)::date;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.code_month := OLD.code_month;
    NEW.code_no := OLD.code_no;
    IF OLD.code_no IS NOT NULL AND (month IS NULL OR month = OLD.code_month OR NEW.state <> 'idea') THEN
      RETURN NEW;
    END IF;
  END IF;
  -- Reels made before this keep their own name, such as R20
  IF month IS NULL OR month < DATE '2027-01-01' OR NEW.title ~ '\mR[0-9]+\M' THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('content_calendar_code'));
  NEW.code_month := month;
  SELECT COALESCE(MAX(code_no), 0) + 1 INTO NEW.code_no FROM content_calendar WHERE code_month = month;
  RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER content_calendar_name BEFORE INSERT OR UPDATE ON content_calendar
  FOR EACH ROW EXECUTE FUNCTION name_calendar_post();
