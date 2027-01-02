import type { ReactNode } from "react";

/** Route-change fade. Opacity/transform only, no layout shift,
 *  disabled under prefers-reduced-motion via CSS. */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="page-transition">{children}</div>;
}
