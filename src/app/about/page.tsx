import Link from "next/link";
import { PageShell, PhotoPanel } from "@/components/SiteChrome";
import Reveal from "@/components/Reveal";
import Verse from "@/components/Verse";
import Parallax from "@/components/Parallax";
import { BUSINESS } from "@/data/catalogue";
import { SAMPLE_IMAGES } from "@/data/sample-images";

export const metadata = {
  title: "About | Tiffe Beauty Studio",
  description: "Meet Tiffe, the hair and makeup artist behind Tiffe Beauty Studio.",
};

export default function AboutPage() {
  return (
    <PageShell>
      <section className="page-hero">
        <div className="wrap">
          <p className="eyebrow">About</p>
          <h1>Meet Tiffe.</h1>
          <p>
            The hands and eye behind Tiffe Beauty Studio, where hair and makeup
            are treated as one composed look, never an afterthought.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap about-grid">
          <Reveal variant="image">
            <PhotoPanel
              variant="makeup"
              word="Tiffe"
              image={SAMPLE_IMAGES.heroGlam}
              imageAlt="Sample image of a soft glam makeup look"
              caption="A portrait of Tiffe will live here soon."
            />
            <div style={{ marginTop: "1.4rem" }}>
              <Parallax strength={14}>
                <PhotoPanel
                  variant="hair"
                  word="Studio"
                  image={SAMPLE_IMAGES.studio}
                  imageAlt="Sample image of a beauty studio interior"
                  caption="Inside the studio."
                />
              </Parallax>
            </div>
            <Verse align="left" />
          </Reveal>
          <Reveal delay={120}>
            <div className="about-copy">
              <p className="eyebrow">The studio</p>
              <h2>Considered hair. Composed makeup.</h2>
              <p>
                Tiffe Beauty Studio brings hair styling and makeup together in a
                single appointment, so the full look is planned as one: braids,
                silk presses and installs on one side, soft glam to full bridal
                on the other, finished to photograph beautifully and still look
                like you in person.
              </p>
              <p>
                Every service is priced and timed upfront, booked against live
                availability, and secured with a deposit online. No back and
                forth, no surprises on the day.
              </p>
              <p className="sample-note" style={{ marginBottom: 0 }}>
                Draft introduction, to be confirmed by Tiffe in her own words,
                along with her story, training and studio details.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="steps-grid">
            {[
              ["01", "One chair, both crafts", "Book Hair, Makeup, or both together in a single visit with one deposit."],
              ["02", "Clear before you commit", `Prices, durations and add-ons are shown upfront. A ${BUSINESS.depositPercent}% deposit secures your slot, balance on the day.`],
              ["03", "Booked in minutes", "Pick a real slot, pay your deposit, and confirmation lands in your inbox instantly."],
            ].map(([num, title, body]) => (
              <Reveal key={num}>
                <div className="step-card">
                  <span className="num">{num}</span>
                  <h3>{title}</h3>
                  <p className="muted">{body}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal>
            <div className="cta-band" style={{ marginTop: "2.5rem" }}>
              <p className="eyebrow">Your chair is waiting</p>
              <h2>See the menus, then book your slot.</h2>
              <p style={{ color: "var(--pearl-soft)" }}>{BUSINESS.hours.label}. {BUSINESS.locationLabel}.</p>
              <div className="hero-actions" style={{ justifyContent: "center" }}>
                <Link href="/services" className="btn btn-primary">Explore services</Link>
                <Link href="/book" className="btn btn-ghost" style={{ color: "var(--pearl)" }}>Book now</Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PageShell>
  );
}
