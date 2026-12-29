export interface Total {
  name: string;
  n: number;
}

export interface Visitors {
  visits: number;
  /** The same number of days just before. Null while counting had not started yet. */
  visits_before: number | null;
  pages_opened: number;
  /** Visits from data centres. They are not part of `visits`. */
  probably_robots: number;
  by_day: { day: string; visits: number }[];
  pages: Total[];
  sources: Total[];
  places: Total[];
  devices: Total[];
  steps: Record<string, number>;
  counting_since: string | null;
}
