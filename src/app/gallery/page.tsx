import Link from "next/link";
import { PageShell } from "@/components/SiteChrome";
import GalleryLightbox from "@/components/GalleryLightbox";
import Reveal from "@/components/Reveal";
import { SAMPLE_LABEL } from "@/data/sample-images";

export const metadata = {
  title: "Gallery | Tiffe Beauty Studio",
  description: "Portfolio gallery for Tiffe Beauty Studio hair and makeup work.",
};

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
          <GalleryLightbox />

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
