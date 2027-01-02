"use client";
import { useEffect, useRef, useState } from "react";
import { SAMPLE_IMAGES, SAMPLE_LABEL } from "@/data/sample-images";

const SLIDES = [
  {
    src: SAMPLE_IMAGES.heroGlam,
    alt: "Sample image of a soft glam makeup look",
    position: "84% 24%",
    mobilePosition: "62% 18%",
    origin: "80% 30%",
    pan: "-2.2%, -1.2%",
  },
  {
    src: SAMPLE_IMAGES.hairBraids,
    alt: "Sample image of long knotless braids",
    position: "82% 28%",
    mobilePosition: "58% 20%",
    origin: "78% 32%",
    pan: "2%, -1%",
  },
  {
    src: SAMPLE_IMAGES.makeupBridal,
    alt: "Sample image of a bridal makeup look",
    position: "84% 22%",
    mobilePosition: "60% 16%",
    origin: "80% 28%",
    pan: "-1.8%, -1.4%",
  },
];

/** Full-background cinematic hero slideshow. Images crossfade every six
 *  seconds with a noticeable Ken Burns zoom and pan. It does not pause on
 *  hover; it pauses only off-screen or when the tab is hidden, and is a
 *  static first image under prefers-reduced-motion. */
export default function HeroSlider() {
  const [index, setIndex] = useState(0);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.08 },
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

  const running = inView && tabVisible;
  useEffect(() => {
    if (!running) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 6000);
    return () => clearInterval(id);
  }, [running]);

  return (
    <div
      ref={rootRef}
      className={`hero-slider${running ? "" : " is-paused"}`}
      role="img"
      aria-label={`${SLIDES[index].alt}. ${SAMPLE_LABEL}.`}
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
            transformOrigin: slide.origin,
            ["--hero-position" as string]: slide.position,
            ["--hero-position-mobile" as string]: slide.mobilePosition,
            ["--ken-pan" as string]: slide.pan,
          }}
        />
      ))}
      <span className="sample-chip hero-sample-chip">{SAMPLE_LABEL}</span>
      <span className="hero-dots" role="group" aria-label="Choose hero image">
        {SLIDES.map((slide, i) => (
          <button
            key={slide.src}
            type="button"
            className={i === index ? "is-active" : undefined}
            aria-label={`Show hero image ${i + 1} of ${SLIDES.length}`}
            aria-current={i === index ? "true" : undefined}
            onClick={() => setIndex(i)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </span>
    </div>
  );
}
