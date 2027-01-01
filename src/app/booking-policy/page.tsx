import Link from "next/link";
import { PageShell } from "@/components/SiteChrome";
import { BUSINESS } from "@/data/catalogue";

export const metadata = {
  title: "Booking Policy | Tiffe Beauty Studio",
  description: "Deposit, cancellation, rescheduling, late arrival and refund policy for Tiffe Beauty Studio.",
};

const SECTIONS: Array<[string, string[]]> = [
  [
    "Deposit and balance",
    [
      `A ${BUSINESS.depositPercent}% deposit, paid online through Paystack by card, bank transfer or USSD, secures your appointment. Your slot is held while you pay, and your booking is confirmed once the deposit is verified.`,
      "The remaining balance is due on the day of your appointment.",
    ],
  ],
  [
    "Cancellation and rescheduling",
    [
      "Free cancellation or one free reschedule up to 48 hours before your appointment. If you cancel in time, your deposit is refunded to your original payment method.",
      "If you cancel or reschedule within 48 hours of your appointment, the deposit is kept by the studio and is not refunded.",
    ],
  ],
  [
    "Late arrival",
    [
      "Please arrive on time so your full service can be completed. If you are running late, contact the studio as soon as possible.",
      "Arriving more than 20 minutes late may mean your service is shortened or rescheduled, and the deposit may be kept.",
    ],
  ],
  [
    "No-shows",
    [
      "If you do not attend your appointment and have not cancelled in advance, the deposit is kept by the studio and is not refunded.",
    ],
  ],
  [
    "If the studio cancels",
    [
      "If Tiffe has to cancel your appointment, you will be offered a new slot or a full refund of your deposit to your original payment method.",
    ],
  ],
  [
    "Refunds",
    [
      "Approved refunds are sent back to the original payment method through Paystack. How quickly the money appears depends on your bank.",
    ],
  ],
];

export default function BookingPolicyPage() {
  return (
    <PageShell>
      <section className="page-hero">
        <div className="wrap">
          <p className="eyebrow">Booking</p>
          <h1>Booking policy.</h1>
          <p>Clear terms from the start, so you know exactly where you stand before you book.</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap" style={{ maxWidth: "46rem" }}>
          <p className="sample-note">
            Sample policy, to be confirmed by Tiffe before launch. The deposit
            percentage, notice period and late arrival terms may change.
          </p>
          {SECTIONS.map(([title, paragraphs]) => (
              <div key={title} style={{ marginBottom: "2.2rem" }}>
                <h2 style={{ fontFamily: "var(--serif)", fontSize: "1.7rem", margin: "0 0 .7rem", color: "var(--noir)" }}>{title}</h2>
                {paragraphs.map((text) => (
                  <p key={text} className="muted" style={{ lineHeight: 1.7, margin: "0 0 .8rem" }}>{text}</p>
                ))}
              </div>
          ))}
            <div className="cta-band" style={{ marginTop: "1rem" }}>
              <p className="eyebrow">Ready when you are</p>
              <h2>Book your appointment.</h2>
              <p style={{ color: "var(--pearl-soft)" }}>No account needed to book. Confirmation comes by email and phone.</p>
              <div className="hero-actions" style={{ justifyContent: "center" }}>
                <Link href="/book" className="btn btn-primary">Book now</Link>
                <Link href="/services" className="btn btn-ghost" style={{ color: "var(--pearl)" }}>Explore services</Link>
              </div>
            </div>
        </div>
      </section>
    </PageShell>
  );
}
