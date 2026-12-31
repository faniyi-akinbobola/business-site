import Link from "next/link";
import { PageShell, PhotoPanel } from "@/components/SiteChrome";
import Reveal from "@/components/Reveal";
import ServiceCard from "@/components/ServiceCard";
import { SAMPLE_CATALOGUE, BUSINESS } from "@/data/catalogue";

export default function HomePage() {
  const signature = ["sample-knotless-braids", "sample-soft-glam", "sample-bridal-glam"]
    .map((slug) => SAMPLE_CATALOGUE.find((s) => s.slug === slug)!);
  return (
    <PageShell>
      <section className="hero">
        <div className="wrap">
          <div>
            <p className="eyebrow">Hair · Makeup · By Tiff</p>
            <h1>Beauty, <em>composed</em> — never rushed.</h1>
            <p className="lede">
              A studio for hair and makeup that looks like you on your best day.
              Clear prices, honest timings, and a booking that takes minutes —
              deposit secured online, balance on the day.
            </p>
            <div className="hero-actions">
              <Link href="/book" className="btn btn-primary">Book an appointment</Link>
              <Link href="/services" className="btn btn-ghost">Explore services</Link>
            </div>
            <div className="hero-stats">
              <div><strong>{BUSINESS.depositPercent}%</strong><span>deposit to secure your slot</span></div>
              <div><strong>48 hrs</strong><span>free cancellation window</span></div>
              <div><strong>Hair + Makeup</strong><span>booked together, one visit</span></div>
            </div>
          </div>
          <PhotoPanel variant="makeup" word="Tiff"
            caption="Portfolio photography of Tiff's work will live here — no stock images, only her real clients and craft." />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <Reveal>
            <div className="section-head">
              <p className="eyebrow">Start here</p>
              <h2>Two crafts, one chair.</h2>
              <p className="muted">Choose a path — or book Hair and Makeup together in a single appointment with one deposit.</p>
            </div>
          </Reveal>
          <div className="split-banners">
            <Reveal>
              <Link href="/services/hair" className="banner-card" aria-label="Explore Hair services">
                <PhotoPanel variant="hair" word="Hair" caption="Braids · Silk press · Wig installs · Natural styling" />
                <div className="banner-body">
                  <h3>Hair</h3>
                  <p>Knotless braids, silk presses and installs — timed and priced before you commit.</p>
                  <span className="btn btn-primary">Explore Hair</span>
                </div>
              </Link>
            </Reveal>
            <Reveal delay={120}>
              <Link href="/services/makeup" className="banner-card" aria-label="Explore Makeup services">
                <PhotoPanel variant="makeup" word="Makeup" caption="Soft glam · Bridal · Full glam · Photoshoot" />
                <div className="banner-body">
                  <h3>Makeup</h3>
                  <p>Skin-first glam for events, weddings and the camera — lashes included.</p>
                  <span className="btn btn-primary">Explore Makeup</span>
                </div>
              </Link>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <Reveal>
            <div className="section-head">
              <p className="eyebrow">Signature services</p>
              <h2>Most-loved, most-booked.</h2>
              <p className="muted">Sample menu shown while Tiff finalises her price list — structure, deposits and timings are exactly as they will run.</p>
            </div>
          </Reveal>
          <div className="service-grid">
            {signature.map((s, i) => <Reveal key={s.slug} delay={i * 100}><ServiceCard service={s} /></Reveal>)}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <Reveal>
            <div className="section-head">
              <p className="eyebrow">How booking works</p>
              <h2>No DMs. No guesswork.</h2>
            </div>
          </Reveal>
          <div className="steps-grid">
            {[
              ["01", "Choose your services", "Pick Hair, Makeup — or both together. Add-ons adjust price and time instantly."],
              ["02", "Pick a real slot", "Live availability only. Your slot is held while you pay, so nobody can take it mid-checkout."],
              ["03", "Secure with a deposit", `Pay ${BUSINESS.depositPercent}% via Paystack (card, transfer or USSD). Confirmation lands in your inbox immediately.`],
              ["04", "Arrive & glow", "Balance on the day. Need to move? One free reschedule up to 48 hours before."],
            ].map(([num, title, body]) => (
              <Reveal key={num}><div className="step-card"><span className="num">{num}</span><h3>{title}</h3><p className="muted">{body}</p></div></Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <Reveal>
            <div className="cta-band">
              <p className="eyebrow">Your chair is waiting</p>
              <h2>Book Hair, Makeup — or the full transformation.</h2>
              <p style={{ color: "var(--blush-soft)" }}>{BUSINESS.hours.label}. {BUSINESS.locationLabel}.</p>
              <div className="hero-actions" style={{ justifyContent: "center" }}>
                <Link href="/book" className="btn btn-primary">Book now</Link>
                <Link href="/services" className="btn btn-ghost" style={{ color: "var(--cream)" }}>See all services</Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PageShell>
  );
}
