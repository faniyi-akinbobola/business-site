const ITEMS = ["Hair", "Makeup", "Bridal", "Soft Glam", "Silk Press", "Knotless Braids"];
/** Copies of the item set in each half of the track. One set is narrower
 *  than wide viewports, which left a blank gap before the loop restarted;
 *  four copies keep each half wider than any viewport so translateX(-50%)
 *  loops seamlessly with no blank space. */
export const MARQUEE_COPIES = 4;
const TRACK_ITEMS = Array.from({ length: MARQUEE_COPIES }, () => ITEMS).flat();

/** Slow editorial marquee. Pure CSS transform animation, pauses on hover,
 *  static under prefers-reduced-motion. Duplicate track is aria-hidden. */
export default function Marquee() {
  const row = (hidden: boolean) => (
    <div className="marquee-track" aria-hidden={hidden || undefined}>
      {TRACK_ITEMS.map((item, i) => (
        <span key={`${item}-${i}`} className="marquee-item">{item}<span className="marquee-dot" aria-hidden="true">·</span></span>
      ))}
    </div>
  );
  return (
    <div className="marquee" role="presentation">
      <div className="marquee-inner">{row(false)}{row(true)}</div>
    </div>
  );
}
