import { formatNaira } from "@/features/booking/pricing";

export interface NotificationContext {
  reference: string;
  customerName: string;
  services: string[];
  startsAtLabel: string;
  depositKobo: number;
  balanceKobo: number;
}

export type NotificationTemplate =
  | "booking_confirmed_customer"
  | "payment_confirmed_customer"
  | "payment_failed_customer"
  | "hold_expired_customer"
  | "new_booking_owner"
  | "booking_cancelled_customer"
  | "booking_rescheduled_customer"
  // Phase 1 RPC template names (live outbox)
  | "booking_confirmed" | "owner_new_booking" | "payment_problem"
  | "duplicate_payment_refund" | "late_payment_alternatives" | "owner_late_payment";

export function renderNotification(template: NotificationTemplate, ctx: NotificationContext) {
  const services = ctx.services.join(" + ");
  const aliases: Partial<Record<NotificationTemplate, NotificationTemplate>> = {
    booking_confirmed: "booking_confirmed_customer",
    owner_new_booking: "new_booking_owner",
    payment_problem: "payment_failed_customer",
    duplicate_payment_refund: "payment_failed_customer",
    late_payment_alternatives: "hold_expired_customer",
    owner_late_payment: "new_booking_owner",
  };
  switch (aliases[template] ?? template) {
    case "booking_confirmed_customer":
      return {
        subject: `You're booked — ${services} (${ctx.reference})`,
        body: `Hi ${ctx.customerName}, your appointment is confirmed.\n\n${services}\n${ctx.startsAtLabel}\nBooking reference: ${ctx.reference}\nDeposit paid: ${formatNaira(ctx.depositKobo)}\nBalance on the day: ${formatNaira(ctx.balanceKobo)}\n\nNeed to change anything? Reply to this email or use My Booking on the website.`,
      };
    case "payment_confirmed_customer":
      return {
        subject: `Deposit received — ${ctx.reference}`,
        body: `Hi ${ctx.customerName}, we've received your deposit of ${formatNaira(ctx.depositKobo)} for ${services}. Balance of ${formatNaira(ctx.balanceKobo)} is due on the day.`,
      };
    case "payment_failed_customer":
      return {
        subject: `Payment didn't go through — ${ctx.reference}`,
        body: `Hi ${ctx.customerName}, your deposit payment for ${services} didn't complete. Your slot is held for a short time — please retry from the booking page to keep it.`,
      };
    case "hold_expired_customer":
      return {
        subject: `Your held slot has been released — ${ctx.reference}`,
        body: `Hi ${ctx.customerName}, the slot we were holding for ${services} has been released because payment wasn't completed in time. You're welcome to book again — we'd love to see you.`,
      };
    case "new_booking_owner":
      return {
        subject: `New booking: ${services} — ${ctx.startsAtLabel}`,
        body: `${ctx.customerName} booked ${services} for ${ctx.startsAtLabel}.\nReference: ${ctx.reference}\nDeposit paid: ${formatNaira(ctx.depositKobo)}\nBalance due: ${formatNaira(ctx.balanceKobo)}`,
      };
    case "booking_cancelled_customer":
      return {
        subject: `Booking cancelled — ${ctx.reference}`,
        body: `Hi ${ctx.customerName}, your booking for ${services} on ${ctx.startsAtLabel} has been cancelled. If a refund is due under the cancellation policy, it will be sent to your original payment method.`,
      };
    case "booking_rescheduled_customer":
      return {
        subject: `Booking rescheduled — ${ctx.reference}`,
        body: `Hi ${ctx.customerName}, your ${services} appointment has moved to ${ctx.startsAtLabel}. Your deposit carries over; balance on the day is ${formatNaira(ctx.balanceKobo)}.`,
      };
    default:
      return { subject: `Booking update — ${ctx.reference}`, body: `Hi ${ctx.customerName}, there is an update on your ${services} booking (${ctx.reference}).` };
  }
}
