import Link from "next/link";
import { PageShell, PhotoPanel } from "@/components/SiteChrome";
import Reveal from "@/components/Reveal";
import { SAMPLE_IMAGES, SAMPLE_LABEL } from "@/data/sample-images";

export const metadata = {
  title: "Gallery | Tiffe Beauty Studio",
  description: "Portfolio gallery for Tiffe Beauty Studio hair and makeup work.",
};

const SAMPLE_GALLERY = [
  { variant: "makeup", word: "Soft Glam", label: "Makeup", image: SAMPLE_IMAGES.heroGlam,
    alt: "Sample image of a soft glam makeup look", caption: "Soft glam, sample imagery." },
  { variant: "hair", word: "Braids", label: "Hair", image: SAMPLE_IMAGES.hairBraids,
    alt: "Sample image of long knotless braids", caption: "Knotless braids, sample imagery." },
  { variant: "makeup", word: "Bridal", label: "Makeup", image: SAMPLE_IMAGES.makeupBridal,
    alt: "Sample image of a bridal makeup look", caption: "Bridal glam, sample imagery." },
  { variant: "hair", word: "Studio", label: "Studio", image: SAMPLE_IMAGES.studio,
    alt: "Sample image of a beauty studio interior", caption: "Inside the studio, sample imagery." },
] as const;

export default function GalleryPage() {
  return (
    <PageShell>
      <section className="page-hero">
        <div className="wrap">
          <p className="eyebrow">Gallery</p>
          <h1>The work, up close.</h1>
          <p>
            The looks Tiffe creates, in sample imagery for now.
            Her real portfolio photography is on its way.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <p className="sample-note">
            {SAMPLE_LABEL}. These are generated sample images showing the
            mood of the studio while Tiffe&apos;s portfolio photos are prepared,
            they are not Tiffe&apos;s work or her clients. Every photo here will
            be replaced with her own.
          </p>
          <div className="gallery-grid">
            {SAMPLE_GALLERY.map((item, i) => (
              <Reveal key={item.word} delay={(i % 3) * 100}>
                <figure className="gallery-item">
                  <PhotoPanel variant={item.variant} word={item.word} caption={item.caption} image={item.image} imageAlt={item.alt} />
                  <figcaption>
                    <span className="chip">{item.label}</span>
                    <span className="muted">Sample imagery, Tiffe portfolio coming soon</span>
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
