/**
 * Single source of truth for brand, contact, currency, prices and limits.
 * Everything here is safe to ship to the browser. Secrets live in lib/server/env.ts.
 */
const pub = (v: string | undefined, fallback: string) => (v && v.trim() ? v.trim() : fallback);

/** Without a configured address: the page's own in the browser, the host's on Render, otherwise this machine. */
const here = typeof window !== "undefined" ? window.location.origin : pub(process.env.RENDER_EXTERNAL_URL, "http://localhost:3000");
export const site = {
  name: pub(process.env.NEXT_PUBLIC_SITE_NAME, "86,400"),
  url: pub(process.env.NEXT_PUBLIC_SITE_URL, here).replace(/\/$/, ""),
  tagline: "Leave your mark on time.",
  headline: ["There are 86,400 seconds in a day.", "Which one belongs to you?"] as const,
  description:
    "Reserve one second of the day and give it a story. Every day, when the world clock reaches it, your moment appears.",
  /** Left empty on purpose: the owner must supply a real address before launch. */
  contactEmail: pub(process.env.NEXT_PUBLIC_CONTACT_EMAIL, ""),
  legalEntity: pub(process.env.NEXT_PUBLIC_LEGAL_ENTITY, ""),
  social: {
    instagram: pub(process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM, ""),
    x: pub(process.env.NEXT_PUBLIC_SOCIAL_X, ""),
  },
} as const;

/** Host shown on share cards and videos. */
export const displayHost = site.url.replace(/^https?:\/\//, "").replace(/^www\./, "");

export const commerce = {
  currency: "USD",
  locale: "en-US",
  /** Annual price per tier, in minor units (cents). */
  prices: { standard: 300, pattern: 900, repeating: 1900, premium: 4900, iconic: 9900 },
  /** Multiplier applied to the current tier price when renewing. 1 = same price. */
  renewalMultiplier: 1,
  termYears: 1,
  holdMinutes: 10,
  /** Hosted checkout lifetime. The payment provider's minimum is 15 minutes. */
  checkoutMinutes: 15,
  /** Extra time a paid-but-unconfirmed session is protected before reconciliation. */
  settleGraceMinutes: 5,
  maxActiveHoldsPerUser: 3,
  renewalWindowDays: 60,
  giftLinkDays: 90,
} as const;

export const limits = {
  displayName: 40, headline: 80, message: 280, location: 80, dedication: 80, altText: 160,
  giftMessage: 600, giftName: 40, uploadBytes: 8 * 1024 * 1024,
} as const;

export const categories = ["love", "family", "memory", "birthday", "achievement", "creator", "business", "other"] as const;
export type Category = (typeof categories)[number];
export const categoryLabels: Record<Category, string> = {
  love: "Love", family: "Family", memory: "Memories", birthday: "Birthdays",
  achievement: "Achievements", creator: "Creators", business: "Businesses", other: "Other",
};
