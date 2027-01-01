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
}

export async function sendNotification(n: OutgoingNotification): Promise<{ mode: "resend" | "simulated"; id?: string }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFICATIONS_FROM_EMAIL ?? "Tiffe Beauty Studio <bookings@example.com>";
  const to = n.recipient === "owner" ? process.env.OWNER_NOTIFICATION_EMAIL : n.recipient;
  if (!key || !to) {
    console.info(`[notification:simulated] to=${to ?? n.recipient} subject="${n.subject}"`);
    return { mode: "simulated" };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject: n.subject, text: n.body }),
  });
  if (!res.ok) throw new Error(`resend_failed_${res.status}`);
  const json = (await res.json()) as { id?: string };
  return { mode: "resend", id: json.id };
}
