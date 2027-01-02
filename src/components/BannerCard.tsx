"use client";
import Link from "next/link";
import { useRef, type ReactNode, type MouseEvent } from "react";

/** Hair/Makeup banner: photo zooms on hover and shifts subtly with the
 *  mouse on fine-pointer devices only. Transform-only, rAF-throttled. */
export default function BannerCard({ href, label, children }: {
  href: string; label: string; children: ReactNode;
}) {
  const ref = useRef<HTMLAnchorElement>(null);
  const raf = useRef(0);
  const onMove = (e: MouseEvent) => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 10;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 8;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.setProperty("--banner-x", `${x.toFixed(1)}px`);
      el.style.setProperty("--banner-y", `${y.toFixed(1)}px`);
    });
  };
  const onLeave = () => {
    const el = ref.current; if (!el) return;
    el.style.setProperty("--banner-x", "0px");
    el.style.setProperty("--banner-y", "0px");
  };
  return (
    <Link ref={ref} href={href} className="banner-card" aria-label={label}
      onMouseMove={onMove} onMouseLeave={onLeave}>{children}</Link>
  );
}
