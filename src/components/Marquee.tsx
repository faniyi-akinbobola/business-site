const ITEMS = ["Hair", "Makeup", "Bridal", "Soft Glam", "Silk Press", "Knotless Braids"];

/** Slow editorial marquee. Pure CSS transform animation, pauses on hover,
 *  static under prefers-reduced-motion. Duplicate track is aria-hidden. */
export default function Marquee() {
  const row = (hidden: boolean) => (
    <div className="marquee-track" aria-hidden={hidden || undefined}>
      {ITEMS.map((item) => (
        <span key={item} className="marquee-item">{item}<span className="marquee-dot" aria-hidden="true">·</span></span>
      ))}
    </div>
  );
  return (
    <div className="marquee" role="presentation">
      <div className="marquee-inner">{row(false)}{row(true)}</div>
    </div>
  );
}
