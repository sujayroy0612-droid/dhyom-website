-- The manager's chat records what each question cost, never the question itself.
ALTER TABLE marketing_runs DROP CONSTRAINT IF EXISTS marketing_runs_job_check;
ALTER TABLE marketing_runs ADD CONSTRAINT marketing_runs_job_check CHECK (job IN ('leads','plan','chat'));
