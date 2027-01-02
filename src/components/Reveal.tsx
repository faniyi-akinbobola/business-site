"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Scroll reveal: fade + rise (or gentle scale), once only.
 *  Progressive enhancement: content is visible by default and only hidden
 *  after JS arms it, so no-JS / failed-JS never leaves a blank page.
 *  Disabled under prefers-reduced-motion. */
export default function Reveal({ children, delay = 0, variant = "rise" }: {
  children: ReactNode; delay?: number; variant?: "rise" | "scale" | "image";
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.classList.add("in"); return; }
    el.classList.add("armed");
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { el.classList.add("in"); io.disconnect(); } }),
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal${variant === "rise" ? "" : ` reveal-${variant}`}`}
      style={{ transitionDelay: `${delay}ms` }}>{children}</div>
  );
}
