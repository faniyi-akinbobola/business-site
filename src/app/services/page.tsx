import Link from "next/link";
import { PageShell, PhotoPanel } from "@/components/SiteChrome";
import Reveal from "@/components/Reveal";
import BannerCard from "@/components/BannerCard";
import { CATEGORIES, SAMPLE_CATALOGUE } from "@/data/catalogue";
import { isDemoMode } from "@/lib/mode";
import { demoServices } from "@/features/demo/store";

export const dynamic = "force-dynamic";
import { formatNaira } from "@/features/booking/pricing";
import { SAMPLE_IMAGES } from "@/data/sample-images";

export const metadata = { title: "Services | Tiffe Beauty Studio" };

export default function ServicesPage() {
  return (
    <PageShell>
      <section className="page-hero">
        <div className="wrap">
          <p className="eyebrow">Services</p>
          <h1>Hair or Makeup?</h1>
          <p>Start with one, you can always add the other in the same appointment. Every service shows its price, duration and deposit upfront.</p>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <div className="split-banners">
            {(["hair", "makeup"] as const).map((cat, i) => {
              const services = (isDemoMode() ? demoServices() : SAMPLE_CATALOGUE).filter((s) => s.category === cat);
              const from = Math.min(...services.map((s) => s.priceKobo));
              return (
                <Reveal key={cat} delay={i * 120}>
                  <BannerCard href={`/services/${cat}`} label={`Explore ${CATEGORIES[cat].name} services`}>
                    <PhotoPanel variant={cat} word={CATEGORIES[cat].name}
                      image={cat === "hair" ? SAMPLE_IMAGES.hairBraids : SAMPLE_IMAGES.makeupBridal}
                      imageAlt={cat === "hair" ? "Sample image of long knotless braids" : "Sample image of a bridal makeup look"}
                      caption={`${services.map((s) => s.name).join(" · ")}`} />
                    <div className="banner-body">
                      <h3>{CATEGORIES[cat].headline}</h3>
                      <p>{CATEGORIES[cat].intro}</p>
                      <div className="banner-foot">
                        <p><span className="chip">From {formatNaira(from)} · sample prices</span></p>
                        <span className="btn btn-primary">View {CATEGORIES[cat].name} menu</span>
                      </div>
                    </div>
                  </BannerCard>
                </Reveal>
              );
            })}
          </div>
          <Reveal>
            <div className="cta-band combined-cta">
              <div>
                <p className="eyebrow">One visit, both crafts</p>
                <h2>Hair and Makeup, one appointment.</h2>
                <p>Book both together in a single visit, with one combined duration and one deposit.</p>
              </div>
              <Link href="/book" className="btn btn-primary">Book Hair + Makeup</Link>
            </div>
          </Reveal>
        </div>
      </section>
    </PageShell>
  );
}
