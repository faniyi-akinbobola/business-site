export interface PricedItem {
  priceKobo: number;
  durationMinutes: number;
  depositType: "percentage" | "fixed";
  depositValue: number;
  addOns: { priceKobo: number; extraMinutes: number }[];
}

/** Mirror of the SQL pricing in create_booking_hold (database is authoritative). */
export function priceBooking(items: PricedItem[]) {
  let subtotalKobo = 0;
  let depositDueKobo = 0;
  let durationMinutes = 0;
  for (const item of items) {
    const itemPrice = item.priceKobo + item.addOns.reduce((s, a) => s + a.priceKobo, 0);
    const itemDeposit =
      item.depositType === "fixed"
        ? Math.min(item.depositValue, itemPrice)
        : Math.round((itemPrice * item.depositValue) / 100);
    subtotalKobo += itemPrice;
    depositDueKobo += itemDeposit;
    durationMinutes += item.durationMinutes + item.addOns.reduce((s, a) => s + a.extraMinutes, 0);
  }
  return { subtotalKobo, depositDueKobo, durationMinutes, balanceKobo: subtotalKobo - depositDueKobo };
}

export const formatNaira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: kobo % 100 ? 2 : 0 })}`;
