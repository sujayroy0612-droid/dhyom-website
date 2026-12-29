// Shared between the marketing agent's server code and its admin page.

/** "prepare" makes the weekly plan and daily report. Only "send" also writes outreach emails, and sends the approved ones. */
export type Mode = "off" | "prepare" | "send";
export const writesEmails = (mode: Mode) => mode === "send";
export type LeadKind = "creator" | "gifting" | "corporate";
export type LeadStatus =
  | "draft" | "approved" | "sending" | "sent" | "followed_up" | "replied" | "bounced" | "failed" | "skipped";

export interface Lead {
  id: string;
  kind: LeadKind;
  name: string;
  email: string;
  source_url: string;
  why: string;
  subject: string;
  body: string;
  followup: string;
  status: LeadStatus;
  message_id: string | null;
  created_at: string;
  sent_at: string | null;
  followup_at: string | null;
  replied_at: string | null;
}

export interface Task {
  title: string;
  steps: string;
  minutes: number;
  done: boolean;
}

export interface WhatsAppPack {
  status_posts: { day: string; show: string; text: string }[];
  messages: { when: string; text: string }[];
}

export interface WeekPlan {
  summary: string;
  tasks: Task[];
  whatsapp: WhatsAppPack;
}

/** One week's numbers next to the week before. */
export type Numbers = Record<string, { this_week: number; last_week: number }>;

export interface PlanRun {
  id: string;
  created_at: string;
  result: { plan: WeekPlan; numbers: Numbers };
}

export type AgentStatus = "working" | "waiting" | "off" | "problem";

/** Every agent, by the key of its line in the team report. */
export const AGENT_NAMES = {
  reels: "Reels",
  calendar: "Content Calendar",
  instagram: "Instagram Performance",
  comment_dm: "Comment Replies",
  creators: "Creator Partnerships",
  pinterest: "Pinterest",
  guides: "Website Guides",
  backlinks: "Backlinks",
  google: "Google Search and Visitors",
  whatsapp_offers: "WhatsApp Offers",
  customers: "Customer List",
  website: "Website Shopping Assistant",
  outreach: "Outreach Emails",
} as const;
export type AgentKey = keyof typeof AGENT_NAMES;
export const AGENT_KEYS = Object.keys(AGENT_NAMES) as [AgentKey, ...AgentKey[]];

/** The company under the marketing manager. Each head answers for the agents in it. */
export const DEPARTMENTS = [
  { key: "instagram_head", name: "Instagram Head", job: "Runs everything on your Instagram", agents: ["reels", "calendar", "instagram", "comment_dm", "creators"] },
  { key: "seo_manager", name: "SEO Manager", job: "Gets you found on Google and Pinterest", agents: ["guides", "backlinks", "pinterest", "google"] },
  { key: "whatsapp_manager", name: "WhatsApp Manager", job: "Runs WhatsApp offers to buyers who said yes", agents: ["whatsapp_offers"] },
  { key: "sales_head", name: "Sales and Customer Head", job: "Looks after your shop, buyers and new business", agents: ["website", "customers", "outreach"] },
] as const satisfies readonly { key: string; name: string; job: string; agents: readonly AgentKey[] }[];
export type HeadKey = (typeof DEPARTMENTS)[number]["key"];

/** Anyone the owner can chat with, besides the manager. */
export type TalkerKey = AgentKey | HeadKey;
export const TALKER_KEYS = [...DEPARTMENTS.map((d) => d.key), ...AGENT_KEYS] as [TalkerKey, ...TalkerKey[]];
export interface Talker {
  key: TalkerKey;
  name: string;
  job: string;
}

export const POST_KINDS = ["reel", "post", "story"] as const;
export const POST_STATES = ["idea", "making", "approval", "scheduled", "posted", "on_hold"] as const;

export const STATE_NAMES: Record<(typeof POST_STATES)[number], string> = {
  idea: "Idea",
  making: "Being made",
  approval: "Waiting for approval",
  scheduled: "Scheduled",
  posted: "Posted",
  on_hold: "On hold",
};

/** One reel, post or story in the Instagram calendar. */
export interface CalendarPost {
  id: string;
  /** Such as J1 for the first post of January. Null before 2027 and while no day is fixed. */
  name: string | null;
  /** YYYY-MM-DD, or null while no day is fixed. */
  post_date: string | null;
  /** HH:MM in Indian time. */
  post_time: string | null;
  kind: (typeof POST_KINDS)[number];
  title: string;
  /** Hook, script, caption or notes. */
  details: string;
  state: (typeof POST_STATES)[number];
  link: string | null;
  updated_at: string;
}

/** A place that links, or could link, to dhyom.in. */
export interface Backlink {
  id: string;
  name: string;
  url: string;
  kind: "directory" | "article" | "creator" | "own_site" | "other";
  why: string;
  /** The exact listing text or message the owner says yes to. */
  message: string;
  next_step: string;
  /** "ready" waits for the owner's yes, which makes it "approved". */
  status: "found" | "ready" | "approved" | "sent" | "live" | "skipped";
  live_url: string | null;
  updated_at: string;
}

/** Something the owner asked an agent to do, and its answer. */
export interface OwnerRequest {
  id: string;
  agent: AgentKey;
  request: string;
  /** "new" until the agent picks it up. */
  status: "new" | "working" | "answered";
  reply: string | null;
  link: string | null;
  created_at: string;
  updated_at: string;
}

/** What one agent reports to the marketing manager. */
export interface AgentLine {
  key: AgentKey;
  name: string;
  job: string;
  status: AgentStatus;
  summary: string;
  needsYou: string | null;
  /** The owner can tap Done, because the app cannot see by itself that it is done. */
  canTick?: boolean;
  link: string | null;
  /** Null when the line is read live. */
  updatedAt: string | null;
  stale: boolean;
}

export interface DashboardData {
  team: AgentLine[];
  requests: OwnerRequest[];
  mode: Mode;
  gmailReady: boolean;
  plan: PlanRun | null;
  guide: { title: string; url: string } | null;
  leads: Lead[];
  spentThisWeek: number;
  weeklyLimit: number;
  chatSpentThisWeek: number;
  weeklyChatLimit: number;
}

/** Added to every email by code, so the sender and the way out are never missing. */
export const SIGNATURE = `Team Dhyom
Dhyom, Patna, Bihar
https://www.dhyom.in
WhatsApp: +91 89869 95277

If this isn't useful, just reply "no" and I won't write again.`;
