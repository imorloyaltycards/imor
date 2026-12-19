/**
 * Ready-made looks and sensible defaults, so an owner can be live in about a minute.
 * perDay/gap: how often a customer can earn a stamp (perDay 0 = no daily cap, gap = minutes between scans).
 * Cafes: every purchase, 30 minutes apart, up to 3 a day. Appointment shops: once a day.
 * missDays: when a customer counts as "not been back" (We miss you screen).
 */

export const THEMES = [
  { id: "espresso", label: "Espresso", brand: "#2B1D14", accent: "#E8B04B" },
  { id: "sage", label: "Sage", brand: "#2F4A3A", accent: "#E9D8A6" },
  { id: "midnight", label: "Midnight", brand: "#111827", accent: "#F5C451" },
  { id: "blush", label: "Blush", brand: "#F4D9D0", accent: "#8E3B46" },
  { id: "ocean", label: "Ocean", brand: "#0F3D56", accent: "#7FD1C7" },
  { id: "bordeaux", label: "Bordeaux", brand: "#5A1A2B", accent: "#F2C6A0" },
] as const;

export const KINDS = {
  cafe: { label: "Café", hint: "Coffee, bakery, desserts", icon: "☕", reward: "Free coffee", stamps: 9, theme: "espresso", perDay: 3, gap: 30, missDays: 4 },
  restaurant: { label: "Restaurant", hint: "Including takeaways", icon: "🍽️", reward: "Free dessert", stamps: 5, theme: "bordeaux", perDay: 1, gap: 0, missDays: 21 },
  barber: { label: "Barber", hint: "Barbers and hair salons", icon: "💈", reward: "Free haircut", stamps: 8, theme: "midnight", perDay: 1, gap: 0, missDays: 30 },
  nails: { label: "Nail bar", icon: "💅", reward: "Free nail art", stamps: 6, theme: "blush", perDay: 1, gap: 0, missDays: 30 },
  beauty: { label: "Beauty salon", icon: "💆", reward: "£10 off your next visit", stamps: 6, theme: "bordeaux", perDay: 1, gap: 0, missDays: 30 },
  massage: { label: "Massage & spa", icon: "🪷", reward: "Free 15-minute upgrade", stamps: 6, theme: "sage", perDay: 1, gap: 0, missDays: 30 },
  drycleaner: { label: "Dry cleaner", icon: "👔", reward: "Free shirt clean", stamps: 9, theme: "ocean", perDay: 1, gap: 0, missDays: 21 },
  carwash: { label: "Car wash", icon: "🚗", reward: "Free wash", stamps: 8, theme: "ocean", perDay: 1, gap: 0, missDays: 30 },
  retail: { label: "Retail shop", icon: "🛍️", reward: "£5 off your next visit", stamps: 9, theme: "midnight", perDay: 1, gap: 0, missDays: 30 },
  fitness: { label: "Leisure & fitness", icon: "🏋️", reward: "Free class", stamps: 9, theme: "ocean", perDay: 1, gap: 0, missDays: 14 },
  other: { label: "Other business", icon: "✨", reward: "Free treat", stamps: 9, theme: "sage", perDay: 1, gap: 0, missDays: 30 },
} as const;

export type Kind = keyof typeof KINDS;

/** Slugs that clash with app pages. */
export const RESERVED_SLUGS = new Set(["portal", "staff", "admin", "api", "c", "recover", "brand", "login", "signup", "app", "www", "help", "pricing", "privacy", "terms"]);

/** Ready-made treats owners can send, by shop type (they can edit the list). */
export const REWARD_PRESETS = {
  cafe: ["Free coffee on us", "Free cookie", "Slice of cake", "Free size upgrade", "Extra shot"],
  restaurant: ["Free dessert", "Free drink", "Free starter"],
  barber: ["Free beard trim", "Free hot towel shave", "£5 off your next cut"],
  nails: ["Free nail art", "French tip upgrade", "Free hand massage", "£10 off your next treatment"],
  beauty: ["£10 off your next treatment", "Free brow tidy", "Free treatment upgrade"],
  massage: ["Free 15-minute upgrade", "Free aromatherapy oils", "£10 off your next visit"],
  drycleaner: ["Free shirt clean", "Free tie clean", "Free button repair", "Next suit clean on us"],
  carwash: ["Free tyre shine", "Free wax", "Free interior vacuum", "Free premium upgrade"],
  retail: ["£5 off your next visit", "10% off today", "Free gift wrap"],
  fitness: ["Free class", "Free guest pass", "Free drink from the bar"],
  other: ["Free treat", "£5 off your next visit"],
} as const;

/** Second-visit reward: given after the first visit, used on the next visit (owner can change it). */
export const SECOND_VISIT_PRESETS = {
  cafe: "Free cookie with your coffee",
  restaurant: "Free soft drink",
  barber: "Free hot towel finish",
  nails: "Free hand massage",
  beauty: "Free brow tidy",
  massage: "Free aromatherapy oils",
  drycleaner: "Free shirt clean",
  carwash: "Free tyre shine",
  retail: "£5 off your next visit",
  fitness: "Free guest pass",
  other: "Free treat",
} as const;

/** Birthday treat (owner can change it). */
export const BIRTHDAY_PRESETS = {
  cafe: "Free slice of cake",
  restaurant: "Free dessert",
  barber: "£5 off your cut",
  nails: "Free nail art",
  beauty: "£10 off a treatment",
  massage: "Free 15-minute upgrade",
  drycleaner: "Free shirt clean",
  carwash: "Free wax",
  retail: "Birthday gift",
  fitness: "Free birthday class",
  other: "Birthday treat",
} as const;

/** Refer a friend: what both people get (owner can change it). */
export const REFERRAL_PRESETS = {
  cafe: "Free coffee",
  restaurant: "Complimentary dessert",
  barber: "£5 off your next cut",
  nails: "£5 off your next treatment",
  beauty: "£5 off your next treatment",
  massage: "Free 15-minute upgrade",
  drycleaner: "Free shirt cleaning",
  carwash: "Free premium wash upgrade",
  retail: "£5 off your next visit",
  fitness: "Free class for you both",
  other: "Free treat",
} as const;

/** Stamp & Points Approval default (Asif 18 Dec): staff confirm each purchase for car washes and dry cleaners; automatic for everyone else. */
export const defaultApproval = (kind: string): "auto" | "staff" => (kind === "carwash" || kind === "drycleaner" ? "staff" : "auto");
