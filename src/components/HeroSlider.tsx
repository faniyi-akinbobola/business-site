"use client";
import { useEffect, useRef, useState } from "react";
import { SAMPLE_IMAGES, SAMPLE_LABEL } from "@/data/sample-images";

const SLIDES = [
  { src: SAMPLE_IMAGES.heroGlam, alt: "Sample image of a soft glam makeup look", position: "center 20%", origin: "58% 28%", pan: "-1.2%, -0.8%" },
  { src: SAMPLE_IMAGES.hairBraids, alt: "Sample image of long knotless braids", position: "center 24%", origin: "46% 30%", pan: "1%, -0.7%" },
  { src: SAMPLE_IMAGES.makeupBridal, alt: "Sample image of a bridal makeup look", position: "center 18%", origin: "54% 26%", pan: "-0.8%, -1%" },
];

/** Slow hero crossfade with a restrained Ken Burns drift on the active
 *  portrait. Pauses on hover, touch, focus, when off-screen and when the
 *  tab is hidden; static first slide under prefers-reduced-motion. */
export default function HeroSlider() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.18 },
    );
    io.observe(el);
    const onVisibility = () => setTabVisible(document.visibilityState === "visible");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const running = !paused && inView && tabVisible;
  useEffect(() => {
    if (!running) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 6800);
    return () => clearInterval(id);
  }, [running]);

  return (
    <div
      ref={rootRef}
      className={`hero-slider${running ? "" : " is-paused"}`}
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
          style={{
            objectPosition: slide.position,
            transformOrigin: slide.origin,
            ["--ken-pan" as string]: slide.pan,
          }}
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
