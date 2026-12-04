/** Money and mileage, written the way a British customer reads them. */

/** £120, £74.50 — pence only when there are some. */
export function gbp(n: number): string {
  return `£${n.toFixed(2).replace(/\.00$/, '')}`;
}

/** £120.00 — always to the penny, for quote lines and totals. */
export function gbpExact(n: number): string {
  return `£${n.toFixed(2)}`;
}

/** 48,210 miles */
export function fmtMiles(n: number): string {
  return `${Math.round(n).toLocaleString('en-GB')} miles`;
}

/** "Indicative" unless the Control Centre's price list says the price is confirmed. */
export function servicePrice(s: { pricingType: 'fixed' | 'from' | 'quote'; priceGbp: number | null; priceConfirmed: boolean }): string {
  if (s.pricingType === 'quote' || s.priceGbp === null) return 'Priced for your car';
  return `${s.pricingType === 'from' ? 'From ' : ''}${gbp(s.priceGbp)}${s.priceConfirmed ? '' : ' (indicative)'}`;
}
