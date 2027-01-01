import type { CSSProperties } from "react";

/**
 * Bible verse signature line. Styling is fully self-contained (inline)
 * so it renders identically regardless of global CSS load order or caching.
 */
export default function Verse({ align = "center" }: { align?: "center" | "left" }) {
  const figure: CSSProperties = {
    margin: align === "center" ? "0 auto 2.5rem" : "1.4rem 0 0",
    maxWidth: "34rem",
    textAlign: align,
  };
  const quote: CSSProperties = {
    margin: 0,
    fontFamily: "Georgia, 'Times New Roman', serif",
    fontStyle: "italic",
    fontSize: "1.18rem",
    lineHeight: 1.55,
    color: "#241b16",
    textAlign: align,
  };
  const reference: CSSProperties = {
    marginTop: ".55rem",
    fontSize: ".72rem",
    letterSpacing: ".28em",
    textTransform: "uppercase",
    fontWeight: 800,
    color: "#86592f",
    textAlign: align,
  };
  return (
    <figure style={figure}>
      <blockquote style={quote}>
        &ldquo;Whatever you do, work at it with all your heart, as working for the Lord.&rdquo;
      </blockquote>
      <figcaption style={reference}>Colossians 3:23</figcaption>
    </figure>
  );
}
