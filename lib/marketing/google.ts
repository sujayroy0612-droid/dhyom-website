import { JWT } from "google-auth-library";

// Read-only numbers from Google Analytics and Google Search for dhyom.in.
// GOOGLE_REPORTS_KEY holds the JSON key of a service account that may view both.
const ANALYTICS_PROPERTY = "490463195";
const SEARCH_SITE = "https://www.dhyom.in/";
const SCOPES = [
  "https://www.googleapis.com/auth/analytics.readonly",
  "https://www.googleapis.com/auth/webmasters.readonly",
];
const TIMEOUT = 10_000;

export interface AnalyticsNumbers {
  visitors: { this_week: number; last_week: number };
  /** Visits in the last 7 full days, by where they came from. */
  visits_by_source: { source: string; visits: number }[];
  most_viewed_products: { page: string; views: number }[];
}

export interface SearchNumbers {
  /** Google's search data arrives about 3 days late, so this ends 3 days ago. */
  period: "28 days";
  clicks: number;
  times_shown: number;
  top_searches: { search: string; clicks: number; times_shown: number; position: number }[];
}

/** A part Google refused is an Error, so one missing permission does not hide the other part. */
export interface GoogleNumbers {
  analytics: AnalyticsNumbers | Error;
  search: SearchNumbers | Error;
}

interface ReportRow {
  dimensionValues?: { value: string }[];
  metricValues: { value: string }[];
}
interface SearchRow {
  keys?: string[];
  clicks: number;
  impressions: number;
  position: number;
}

/** The second name is how the first key was saved in Vercel. */
const reportsKey = () => process.env.GOOGLE_REPORTS_KEY || process.env.Google_key_report;
export const googleConnected = () => !!reportsKey();

function connect(): JWT {
  let key: { client_email?: string; private_key?: string };
  try {
    key = JSON.parse(reportsKey() ?? "");
  } catch {
    throw new Error("The Google key in Vercel is not the full JSON file");
  }
  return new JWT({ email: key.client_email, key: key.private_key, scopes: SCOPES });
}

async function post<T>(client: JWT, url: string, body: unknown): Promise<T> {
  const res = await client.request<T>({ url, method: "POST", data: body, timeout: TIMEOUT });
  return res.data;
}

async function readAnalytics(client: JWT): Promise<AnalyticsNumbers> {
  const thisWeek = { startDate: "7daysAgo", endDate: "yesterday", name: "this_week" };
  const lastWeek = { startDate: "14daysAgo", endDate: "8daysAgo", name: "last_week" };
  const top = (metric: string, limit: number) => ({
    metrics: [{ name: metric }],
    orderBys: [{ metric: { metricName: metric }, desc: true }],
    limit,
  });
  const { reports } = await post<{ reports: { rows?: ReportRow[] }[] }>(
    client,
    `https://analyticsdata.googleapis.com/v1beta/properties/${ANALYTICS_PROPERTY}:batchRunReports`,
    {
      requests: [
        { dateRanges: [thisWeek, lastWeek], dimensions: [{ name: "dateRange" }], metrics: [{ name: "activeUsers" }] },
        { dateRanges: [thisWeek], dimensions: [{ name: "sessionSourceMedium" }], ...top("sessions", 8) },
        {
          dateRanges: [thisWeek],
          dimensions: [{ name: "pagePath" }],
          // Product pages are /shop/category/collection/product
          dimensionFilter: { filter: { fieldName: "pagePath", stringFilter: { matchType: "FULL_REGEXP", value: "/shop/[^/]+/[^/]+/[^/]+" } } },
          ...top("screenPageViews", 5),
        },
      ],
    }
  );
  const pairs = (index: number) =>
    (reports[index]?.rows ?? []).map((r) => ({ name: r.dimensionValues?.[0]?.value ?? "", n: Number(r.metricValues[0].value) }));
  const visitors = (week: string) => pairs(0).find((p) => p.name === week)?.n ?? 0;
  return {
    visitors: { this_week: visitors("this_week"), last_week: visitors("last_week") },
    visits_by_source: pairs(1).map(({ name, n }) => ({ source: name, visits: n })),
    most_viewed_products: pairs(2).map(({ name, n }) => ({ page: name, views: n })),
  };
}

async function readSearch(client: JWT): Promise<SearchNumbers> {
  const date = (daysBack: number) => new Date(Date.now() - daysBack * 86_400_000).toISOString().slice(0, 10);
  const query = async (extra: object) =>
    (await post<{ rows?: SearchRow[] }>(
      client,
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SEARCH_SITE)}/searchAnalytics/query`,
      { startDate: date(30), endDate: date(3), ...extra }
    )).rows ?? [];
  const [[total], searches] = await Promise.all([query({}), query({ dimensions: ["query"], rowLimit: 10 })]);
  return {
    period: "28 days",
    clicks: total?.clicks ?? 0,
    times_shown: total?.impressions ?? 0,
    top_searches: searches.map((r) => ({
      search: r.keys?.[0] ?? "",
      clicks: r.clicks,
      times_shown: r.impressions,
      position: Math.round(r.position),
    })),
  };
}

/** Null until the owner has connected Google. */
export async function googleNumbers(): Promise<GoogleNumbers | null> {
  if (!googleConnected()) return null;
  const client = connect();
  const part = <T,>(name: string, work: Promise<T>) =>
    work.catch((err: unknown) => {
      const error = err instanceof Error ? err : new Error(String(err));
      // Only the message: the full error also holds the signed request
      console.error(`[google] ${name}: ${error.message}`);
      return error;
    });
  const [analytics, search] = await Promise.all([
    part("analytics", readAnalytics(client)),
    part("search", readSearch(client)),
  ]);
  return { analytics, search };
}
