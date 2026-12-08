// Public launch terms mirrored by the immutable versioned SQL seed.
export const GYM_PLAN_CODES = ['starter', 'growth', 'pro'] as const;

export const GYM_PLAN_CATALOG = {
  starter: { name: 'Starter', version: 1, monthlyPriceMinor: 99900, currency: 'INR', activeMemberLimit: 150, trainerLimit: 2 },
  growth: { name: 'Growth', version: 1, monthlyPriceMinor: 199900, currency: 'INR', activeMemberLimit: 500, trainerLimit: 8 },
  pro: { name: 'Pro', version: 1, monthlyPriceMinor: 349900, currency: 'INR', activeMemberLimit: 1500, trainerLimit: 20 },
} as const;
