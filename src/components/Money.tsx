import { formatNaira } from "@/features/booking/pricing";

/**
 * Naira amount with the ₦ sign set in the sans face.
 * Playfair Display has no ₦ glyph, so a serif price fell back to a
 * mismatched font for the sign alone. Digits inherit the surrounding
 * face (serif on service cards, sans in tables/summary); the sign is
 * always Manrope, slightly smaller, sharing the baseline.
 */
export default function Money({ kobo, className }: { kobo: number; className?: string }) {
  const text = formatNaira(kobo);
  return (
    <span className={className ? `money ${className}` : "money"}>
      <span className="money-sign" aria-hidden="true">₦</span>
      <span className="sr-only">NGN </span>
      {text.slice(1)}
    </span>
  );
}
