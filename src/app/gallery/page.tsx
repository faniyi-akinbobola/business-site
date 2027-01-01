import Link from "next/link";
import { PageShell, PhotoPanel } from "@/components/SiteChrome";
import Reveal from "@/components/Reveal";

export const metadata = {
  title: "Gallery | Tiffe Beauty Studio",
  description: "Portfolio gallery for Tiffe Beauty Studio hair and makeup work.",
};

const PLACEHOLDERS = [
  { variant: "hair", word: "Braids", label: "Hair", caption: "Knotless braids by Tiffe. Portfolio photo coming soon." },
  { variant: "makeup", word: "Soft Glam", label: "Makeup", caption: "Soft glam by Tiffe. Portfolio photo coming soon." },
  { variant: "makeup", word: "Bridal", label: "Makeup", caption: "Bridal glam by Tiffe. Portfolio photo coming soon." },
  { variant: "hair", word: "Silk Press", label: "Hair", caption: "Silk press by Tiffe. Portfolio photo coming soon." },
  { variant: "hair", word: "Wig Install", label: "Hair", caption: "Wig install by Tiffe. Portfolio photo coming soon." },
  { variant: "makeup", word: "Photoshoot", label: "Makeup", caption: "Photoshoot makeup by Tiffe. Portfolio photo coming soon." },
] as const;

export default function GalleryPage() {
  return (
    <PageShell>
      <section className="page-hero">
        <div className="wrap">
          <p className="eyebrow">Gallery</p>
          <h1>The work, up close.</h1>
          <p>
            Hair and makeup by Tiffe, finished looks from real appointments.
            Her portfolio photography is on its way.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <p className="sample-note">
            These panels are placeholders while Tiffe&apos;s portfolio photos are
            prepared. We do not use stock images or anyone else&apos;s work here,
            every photo in this gallery will be Tiffe&apos;s own.
          </p>
          <div className="gallery-grid">
            {PLACEHOLDERS.map((item, i) => (
              <Reveal key={item.word} delay={(i % 3) * 100}>
                <figure className="gallery-item">
                  <PhotoPanel variant={item.variant} word={item.word} caption={item.caption} />
                  <figcaption>
                    <span className="chip">{item.label}</span>
                    <span className="muted">Placeholder, photo to come</span>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>

          <Reveal>
            <div className="cta-band" style={{ marginTop: "2.5rem" }}>
              <p className="eyebrow">Like what you see coming?</p>
              <h2>Book Hair, Makeup, or both together.</h2>
              <div className="hero-actions" style={{ justifyContent: "center" }}>
                <Link href="/book" className="btn btn-primary">Book now</Link>
                <Link href="/services" className="btn btn-ghost" style={{ color: "var(--pearl)" }}>See all services</Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PageShell>
  );
}
