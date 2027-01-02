import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell, PhotoPanel } from "@/components/SiteChrome";
import Reveal from "@/components/Reveal";
import ServiceCard from "@/components/ServiceCard";
import Parallax from "@/components/Parallax";
import { CATEGORIES, SAMPLE_CATALOGUE, BUSINESS, type CategorySlug } from "@/data/catalogue";
import { isDemoMode } from "@/lib/mode";
import { demoServices } from "@/features/demo/store";
import { SAMPLE_IMAGES } from "@/data/sample-images";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const cat = CATEGORIES[category as CategorySlug];
  return { title: cat ? `${cat.name} | Tiffe Beauty Studio` : "Services" };
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (category !== "hair" && category !== "makeup") notFound();
  const cat = category as CategorySlug;
  const other: CategorySlug = cat === "hair" ? "makeup" : "hair";
  const services = (isDemoMode() ? demoServices() : SAMPLE_CATALOGUE).filter((s) => s.category === cat);
  return (
    <PageShell>
      <section className="page-hero">
        <div className="wrap">
          <p className="eyebrow">Services · {CATEGORIES[cat].name}</p>
          <h1>{CATEGORIES[cat].headline}</h1>
          <p>{CATEGORIES[cat].intro}</p>
          <div className="hero-actions">
            <Link href={`/book?category=${cat}`} className="btn btn-primary">Book {CATEGORIES[cat].name}</Link>
            <Link href={`/services/${other}`} className="btn btn-ghost" style={{ color: "var(--pearl)" }}>
              Also see {CATEGORIES[other].name}
            </Link>
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <div className="sample-note" role="note">
            <strong>Sample menu:</strong> services, prices and durations below are placeholders while Tiffe finalises her
            real menu and portfolio photos. Booking, deposits and availability work exactly as they will at launch.
          </div>
          <Reveal variant="image">
            <div style={{ marginBottom: "2.5rem" }}>
              <Parallax>
                <PhotoPanel variant={cat} word={CATEGORIES[cat].name}
                  image={cat === "hair" ? SAMPLE_IMAGES.hairBraids : SAMPLE_IMAGES.makeupBridal}
                  imageAlt={cat === "hair" ? "Sample image of long knotless braids" : "Sample image of a bridal makeup look"} />
              </Parallax>
            </div>
          </Reveal>
          <div className="service-grid">
            {services.map((s, i) => <Reveal key={s.slug} delay={i * 80}><ServiceCard service={s} /></Reveal>)}
          </div>

          <Reveal>
            <div className="section-head" style={{ marginTop: "4rem" }}>
              <p className="eyebrow">Good to know</p>
              <h2>Before you book</h2>
            </div>
          </Reveal>
          <div className="policy-grid">
            <div className="policy-card"><h3>Deposit</h3><p className="muted">{BUSINESS.depositPercent}% via Paystack (card, bank transfer or USSD) secures your slot. The balance is due on the day.</p></div>
            <div className="policy-card"><h3>Cancellation</h3><p className="muted">{BUSINESS.cancellation}</p></div>
            <div className="policy-card"><h3>Hours</h3><p className="muted">{BUSINESS.hours.label}. {BUSINESS.locationLabel}.</p></div>
          </div>

          <Reveal>
            <div className="cta-band combined-cta">
              <div>
                <p className="eyebrow">One visit, both crafts</p>
                <h2>Hair and Makeup, one appointment.</h2>
                <p>Add {CATEGORIES[other].name} to the same visit. Combined duration, combined price and one deposit, calculated for you.</p>
              </div>
              <Link href="/book" className="btn btn-primary">Book Hair + Makeup</Link>
            </div>
          </Reveal>
        </div>
      </section>
    </PageShell>
  );
}
