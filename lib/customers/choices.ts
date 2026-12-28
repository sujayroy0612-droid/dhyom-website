import { adminClient } from "@/lib/agent/catalogue";
import type { Choice } from "@/lib/customers/types";

export async function saveChoice(id: string, choice: Choice, source: "checkout" | "owner"): Promise<void> {
  const { error } = await adminClient()
    .from("whatsapp_choices")
    .upsert({ id, choice, source, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Save the WhatsApp choice: ${error.message}`);
}
