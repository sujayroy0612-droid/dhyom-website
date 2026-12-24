import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import { SIGNATURE } from "@/lib/marketing/types";

const USER = "dhyomecom@gmail.com";
const password = () => process.env.GMAIL_APP_PASSWORD;

export const gmailReady = () => !!password();

export interface Mail {
  to: string;
  subject: string;
  body: string;
  /** Message-ID of our first email, so a follow-up joins the same thread */
  replyTo: string | null;
}

/** Signs in to the shop's Gmail, or throws. Returns a function that sends one plain email and gives its Message-ID. */
export async function openMailer(): Promise<(mail: Mail) => Promise<string>> {
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: USER, pass: password() },
  });
  await transport.verify();
  return async (mail) => {
    const info = await transport.sendMail({
      from: { name: "Dhyom", address: USER },
      to: mail.to,
      subject: mail.subject,
      text: `${mail.body.trim()}\n\n${SIGNATURE}`,
      ...(mail.replyTo ? { inReplyTo: mail.replyTo, references: mail.replyTo } : {}),
    });
    return info.messageId;
  };
}

export type Answer = "replied" | "bounced" | null;

/** Looks for a reply or a delivery failure from each address since we wrote. */
export async function checkAnswers(leads: { email: string; sent_at: string | null }[]): Promise<Map<string, Answer>> {
  const answers = new Map<string, Answer>();
  if (leads.length === 0) return answers;

  const imap = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: USER, pass: password() },
    logger: false,
  });
  await imap.connect();
  try {
    // All Mail also holds replies the owner has already archived. Its name depends on the account's language.
    const all = (await imap.list()).find((box) => box.specialUse === "\\All");
    await imap.mailboxOpen(all?.path ?? "INBOX", { readOnly: true });
    const found = async (query: string) => {
      const ids = await imap.search({ gmraw: query });
      if (!ids) throw new Error("Gmail search failed");
      return ids.length > 0;
    };
    for (const { email, sent_at } of leads) {
      const after = `after:${Math.floor(new Date(sent_at!).getTime() / 1000)}`;
      const answer = (await found(`from:${email} ${after}`))
        ? "replied"
        : (await found(`from:mailer-daemon "${email}" ${after}`))
          ? "bounced"
          : null;
      answers.set(email, answer);
    }
  } finally {
    await imap.logout().catch(() => imap.close());
  }
  return answers;
}
