// SubShield Pro billing links (Stripe Payment Links, live mode).
// Monthly: $19/mo — existing link, unchanged.
// Annual: $179/yr — created in Phase 1 (price_1UsHmeExAhyImJqskqgmcA7H on
// prod_VL1sA7q3oEoRZt, lookup_key=subshield_pro_annual, plink_1UsHmjExAhyImJqs4DWLRaL8).
export const STRIPE_PRO_MONTHLY_URL =
  "https://buy.stripe.com/28E14n6FPd3fgpK8K52VG00";
export const STRIPE_PRO_ANNUAL_URL =
  "https://buy.stripe.com/28EcN54xH2oBddy3pL2VG03";

// Back-compat alias used across existing pages.
export const STRIPE_PRO_URL = STRIPE_PRO_MONTHLY_URL;

export const PRO_MONTHLY_PRICE_ID = "price_1UKLogExAhyImJqsiov3pXFy";
export const PRO_ANNUAL_PRICE_ID = "price_1UsHmeExAhyImJqskqgmcA7H";
