/**
 * Prices shown on the public website. Change them here only.
 * (What each shop actually pays is set per shop in /admin.)
 */
export const PRICING = {
  trialDays: 30,
  currency: "£",
  monthly: 24,
  includes: [
    "Unlimited customers and stamps",
    "Apple Wallet and Google Wallet cards",
    "Your logo, colours and reward",
    "Staff PINs and one-tap stamping",
    "See your regulars and visits",
    "Printable QR poster for your counter",
  ],
};

/** The two plans on the public homepage (approved Stitch Batch 9 + Asif's prices, 19 Dec 2026). */
export const PLANS = [
  {
    id: "standard",
    name: "Standard",
    price: 24,
    tag: "30-day free trial",
    blurb: "Includes a 30-day free trial. Cancel any time before billing starts.",
    features: [
      "Stamps or points loyalty card",
      "Apple Wallet & Google Wallet support",
      "Staff & shared device scanning",
      "Staff activity & fraud alerts",
      "Second-visit reward & We miss you",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    price: 39,
    tag: "Everything in Standard",
    blurb: "Everything in Standard, plus automated treats and monthly reporting.",
    features: ["Personal & surprise rewards", "Voluntary birthday treats", "Double stamps or points days", "Monthly report & retention insights"],
  },
] as const;
