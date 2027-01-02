"use client";
import { useEffect, useState } from "react";
import { SAMPLE_IMAGES, SAMPLE_LABEL } from "@/data/sample-images";

const SLIDES = [
  { src: SAMPLE_IMAGES.heroGlam, alt: "Sample image of a soft glam makeup look" },
  { src: SAMPLE_IMAGES.hairBraids, alt: "Sample image of long knotless braids" },
  { src: SAMPLE_IMAGES.makeupBridal, alt: "Sample image of a bridal makeup look" },
];

/** Slow hero crossfade of sample portraits. Pauses on hover, touch and
 *  focus; static first slide under prefers-reduced-motion. */
export default function HeroSlider() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 5500);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <div
      className="hero-slider"
      role="img"
      aria-label={`${SLIDES[index].alt}. ${SAMPLE_LABEL}.`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {SLIDES.map((slide, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={slide.src}
          className={`hero-slide${i === index ? " is-active" : ""}`}
          src={slide.src}
          alt=""
          aria-hidden="true"
          loading={i === 0 ? "eager" : "lazy"}
          fetchPriority={i === 0 ? "high" : undefined}
        />
      ))}
      <span className="sample-chip">{SAMPLE_LABEL}</span>
      <span className="hero-dots" aria-hidden="true">
        {SLIDES.map((slide, i) => (
          <span key={slide.src} className={i === index ? "is-active" : undefined} />
        ))}
      </span>
    </div>
  );
}
