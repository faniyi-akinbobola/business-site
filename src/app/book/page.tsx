import { PageShell } from "@/components/SiteChrome";
import BookingFlow from "@/components/booking/BookingFlow";
export const metadata = { title: "Book — Tiff Beauty Studio" };
export default async function BookPage({ searchParams }: { searchParams: Promise<{ service?: string; category?: string }> }) {
  const { service, category } = await searchParams;
  return (
    <PageShell>
      <section className="page-hero">
        <div className="wrap">
          <p className="eyebrow">Booking</p>
          <h1>Book your appointment</h1>
          <p>Services, a real available slot, your details, then a secure Paystack deposit. Four steps, no DMs.</p>
        </div>
      </section>
      <div className="wrap booking-shell">
        <BookingFlow preselectService={service} preselectCategory={category} />
      </div>
    </PageShell>
  );
}
