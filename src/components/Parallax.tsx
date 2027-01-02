"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Desktop-only, transform-only parallax for selected photographic panels.
 *  A single rAF-throttled scroll listener updates a CSS variable while the
 *  panel is near the viewport. Disabled on touch/small screens and under
 *  prefers-reduced-motion, where the image simply sits still. */
export default function Parallax({ children, strength = 18 }: {
  children: ReactNode; strength?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(min-width: 900px) and (hover: hover) and (pointer: fine)").matches) return;

    let raf = 0;
    let active = false;
    const update = () => {
      raf = 0;
      if (!active) return;
      const rect = el.getBoundingClientRect();
      const viewport = window.innerHeight || 1;
      const progress = Math.max(-1, Math.min(1,
        ((rect.top + rect.height / 2) - viewport / 2) / viewport));
      el.style.setProperty("--parallax-y", `${(-progress * strength).toFixed(1)}px`);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(update); };
    const io = new IntersectionObserver(([entry]) => {
      active = entry.isIntersecting;
      if (active) queue();
    }, { rootMargin: "18% 0px" });
    io.observe(el);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [strength]);

  return <div ref={ref} className="parallax-frame">{children}</div>;
}
