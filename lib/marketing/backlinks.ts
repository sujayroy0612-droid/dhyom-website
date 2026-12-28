import { adminClient } from "@/lib/agent/catalogue";
import { sendRequest } from "@/lib/marketing/requests";
import { must } from "@/lib/marketing/store";
import type { Backlink } from "@/lib/marketing/types";

/** Every place, newest change first. */
export async function backlinks(): Promise<Backlink[]> {
  return must(
    "Read backlinks",
    await adminClient().from("backlinks").select("id,name,url,kind,why,message,next_step,status,live_url,updated_at").order("updated_at", { ascending: false }).order("name")
  ) as Backlink[];
}

/** Saves the owner's yes or no, only if the place still says what the owner saw. A yes also goes to the agent as a request. */
export async function answerBacklink(id: string, updatedAt: string, yes: boolean): Promise<boolean> {
  const now = new Date().toISOString();
  const change = (from: string, seen: string, to: string) =>
    adminClient().from("backlinks").update({ status: to, updated_at: now }).eq("id", id).eq("status", from).eq("updated_at", seen).select("name");
  const [place] = must("Save the answer", await change("ready", updatedAt, yes ? "approved" : "skipped")) as { name: string }[];
  if (!place) return false;
  if (yes) {
    try {
      await sendRequest(crypto.randomUUID(), "backlinks", `Yes, go ahead with the backlink at ${place.name}, with the text I saw in the app.`);
    } catch (err) {
      // Without the request nobody would act on the yes, so let the owner tap again
      must("Undo the answer", await change("approved", now, "ready"));
      throw err;
    }
  }
  return true;
}
