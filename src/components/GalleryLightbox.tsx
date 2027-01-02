"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Reveal from "@/components/Reveal";
import { SAMPLE_IMAGES, SAMPLE_LABEL, isSampleImage } from "@/data/sample-images";

type Category = "Hair" | "Makeup" | "Studio";

type GalleryItem = {
  variant: "hair" | "makeup";
  word: string;
  label: Category;
  image: string;
  alt: string;
  caption: string;
  bookHref: string;
};

const GALLERY: GalleryItem[] = [
  { variant: "makeup", word: "Soft Glam", label: "Makeup", image: SAMPLE_IMAGES.heroGlam,
    alt: "Sample image of a soft glam makeup look", caption: "Soft glam.",
    bookHref: "/book?category=makeup" },
  { variant: "hair", word: "Braids", label: "Hair", image: SAMPLE_IMAGES.hairBraids,
    alt: "Sample image of long knotless braids", caption: "Knotless braids.",
    bookHref: "/book?category=hair" },
  { variant: "makeup", word: "Bridal", label: "Makeup", image: SAMPLE_IMAGES.makeupBridal,
    alt: "Sample image of a bridal makeup look", caption: "Bridal glam.",
    bookHref: "/book?category=makeup" },
  { variant: "hair", word: "Studio", label: "Studio", image: SAMPLE_IMAGES.studio,
    alt: "Sample image of a beauty studio interior", caption: "Inside the studio.",
    bookHref: "/book" },
];

const FILTERS = ["All", "Hair", "Makeup", "Studio"] as const;
type Filter = (typeof FILTERS)[number];

export default function GalleryLightbox() {
  const [filter, setFilter] = useState<Filter>("All");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const touchX = useRef<number | null>(null);

  const items = useMemo(
    () => (filter === "All" ? GALLERY : GALLERY.filter((i) => i.label === filter)),
    [filter],
  );
  const current = openIndex !== null ? items[openIndex] : null;

  const close = useCallback(() => {
    setOpenIndex(null);
    openerRef.current?.focus();
  }, []);

  const step = useCallback(
    (dir: 1 | -1) =>
      setOpenIndex((i) =>
        i === null ? i : (i + dir + items.length) % items.length,
      ),
    [items.length],
  );

  useEffect(() => {
    if (openIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "Tab" && dialogRef.current) {
        // Keep focus inside the dialog while it is open.
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [openIndex, close, step]);

  return (
    <>
      <div className="gallery-filters" role="tablist" aria-label="Filter gallery by category">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            className={`gallery-filter${filter === f ? " is-active" : ""}`}
            onClick={() => {
              setFilter(f);
              setOpenIndex(null);
            }}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="gallery-grid" key={filter}>
        {items.map((item, i) => (
          <Reveal key={item.word} delay={(i % 3) * 90} variant="image">
            <figure className="gallery-item">
              <button
                type="button"
                className="gallery-open"
                aria-label={`View larger: ${item.caption} ${item.label}. ${SAMPLE_LABEL}.`}
                onClick={(e) => {
                  openerRef.current = e.currentTarget;
                  setOpenIndex(i);
                }}
              >
                <span className={`photo-panel ${item.variant}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="photo-panel-img"
                    src={item.image}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                  />
                  <span className="big-word" aria-hidden="true">{item.word}</span>
                  {isSampleImage(item.image) ? (
                    <span className="sample-chip">{SAMPLE_LABEL}</span>
                  ) : null}
                  <span className="caption">{item.caption}</span>
                  <span className="gallery-view" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <circle cx="11" cy="11" r="7" />
                      <path d="m21 21-4.3-4.3M11 8v6M8 11h6" />
                    </svg>
                    View
                  </span>
                </span>
              </button>
              <figcaption>
                <span className="chip">{item.label}</span>
              </figcaption>
            </figure>
          </Reveal>
        ))}
      </div>

      {current && openIndex !== null ? (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${current.caption} ${current.label}. ${SAMPLE_LABEL}.`}
          ref={dialogRef}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
          onTouchStart={(e) => {
            touchX.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            touchX.current = null;
            if (Math.abs(dx) > 48) step(dx < 0 ? 1 : -1);
          }}
        >
          <button
            type="button"
            className="lightbox-close"
            aria-label="Close image viewer"
            ref={closeRef}
            onClick={close}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>

          {items.length > 1 ? (
            <>
              <button
                type="button"
                className="lightbox-nav lightbox-prev"
                aria-label="Previous image"
                onClick={() => step(-1)}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                className="lightbox-nav lightbox-next"
                aria-label="Next image"
                onClick={() => step(1)}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </>
          ) : null}

          <figure className="lightbox-figure" key={current.word}>
            <span className="lightbox-media">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.image} alt={current.alt} />
              {isSampleImage(current.image) ? (
                <span className="sample-chip">{SAMPLE_LABEL}</span>
              ) : null}
            </span>
            <figcaption className="lightbox-caption">
              <span className="lightbox-caption-text">
                <span className="chip">{current.label}</span>
                <strong>{current.caption}</strong>
                <span className="lightbox-count">
                  {openIndex + 1} of {items.length}
                </span>
              </span>
              <Link href={current.bookHref} className="btn btn-primary">
                Book this look
              </Link>
            </figcaption>
          </figure>
        </div>
      ) : null}
    </>
  );
}
