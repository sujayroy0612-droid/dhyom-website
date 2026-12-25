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

/** What one agent reports to the marketing manager. */
export interface AgentLine {
  key: string;
  name: string;
  job: string;
  status: AgentStatus;
  summary: string;
  needsYou: string | null;
  link: string | null;
  /** Null when the line is read live. */
  updatedAt: string | null;
  stale: boolean;
}

export interface DashboardData {
  team: AgentLine[];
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
