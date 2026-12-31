import type { WhatsAppEvent } from "./whatsapp-templates.ts";

/** Server-only caller. The function reads the event and all message data from the database. */
export async function sendWhatsAppNotification(event: WhatsAppEvent, entityId: string) {
  const env = (globalThis as { Deno?: { env: { get(key: string): string | undefined } } }).Deno?.env;
  const baseUrl = env?.get("SUPABASE_URL");
  const serviceKey = env?.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!baseUrl || !serviceKey) throw new Error("WhatsApp sender is not configured");

  const response = await fetch(`${baseUrl}/functions/v1/whatsapp-notifications`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serviceKey}`,
    },
    body: JSON.stringify({ action: "notify", event, entityId }),
  });
  const result = await response.json();
  if (!response.ok || result?.success !== true) {
    throw new Error(result?.error || `WhatsApp notification failed (${response.status})`);
  }
  return result;
}
