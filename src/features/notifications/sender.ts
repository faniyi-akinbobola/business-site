/**
 * Notification sender abstraction.
 * - RESEND_API_KEY configured  -> real email via Resend.
 * - otherwise                  -> simulated sender (demo): records the send
 *   in the outbox/log only. Never silently drops.
 */
export interface OutgoingNotification {
  recipient: string;
  subject: string;
  body: string;
  /** Stable per-notification key. Resend keeps idempotency keys for 24h, so
   *  a retry after send-then-complete failure returns the original email id
   *  instead of sending a duplicate. */
  idempotencyKey?: string;
}

export async function sendNotification(n: OutgoingNotification): Promise<{ mode: "resend" | "simulated"; id?: string }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFICATIONS_FROM_EMAIL ?? "Tiffe Beauty Studio <bookings@example.com>";
  const to = n.recipient === "owner" ? process.env.OWNER_NOTIFICATION_EMAIL : n.recipient;
  if (!key || !to) {
    console.info(`[notification:simulated] to=${to ?? n.recipient} subject="${n.subject}"`);
    return { mode: "simulated" };
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  if (n.idempotencyKey) {
    headers["Idempotency-Key"] = n.idempotencyKey.slice(0, 256);
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers,
    body: JSON.stringify({ from, to, subject: n.subject, text: n.body }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`resend_failed_${res.status}`);
  const json = (await res.json()) as { id?: string };
  return { mode: "resend", id: json.id };
}
