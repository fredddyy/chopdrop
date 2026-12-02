// Group order tier definitions — shared between API and frontend
export const GROUP_TIERS = [
  { min: 3, discount: 30, cashback: 10000 },   // ₦100 to creator
  { min: 5, discount: 40, cashback: 25000 },   // ₦250 to creator
  { min: 10, discount: 50, cashback: 50000 },  // ₦500 to creator
] as const;

export const GROUP_WINDOW_MINS = 45;
export const GROUP_MIN_SIZE = 3;
export const COMMITMENT_FEE = 100000; // ₦1,000 in kobo

export function getCurrentTier(paidCount: number): typeof GROUP_TIERS[number] | null {
  let best: typeof GROUP_TIERS[number] | null = null;
  for (const tier of GROUP_TIERS) {
    if (paidCount >= tier.min) best = tier;
  }
  return best;
}

export function getNextTier(paidCount: number): typeof GROUP_TIERS[number] | null {
  for (const tier of GROUP_TIERS) {
    if (paidCount < tier.min) return tier;
  }
  return null;
}

export function getCurrentDiscount(paidCount: number): number {
  const tier = getCurrentTier(paidCount);
  return tier?.discount || 0;
}

export function getRetroactiveCredit(memberSubtotal: number, oldDiscountPct: number, newDiscountPct: number): number {
  if (newDiscountPct <= oldDiscountPct) return 0;
  const oldPrice = Math.round(memberSubtotal * (1 - oldDiscountPct / 100));
  const newPrice = Math.round(memberSubtotal * (1 - newDiscountPct / 100));
  return oldPrice - newPrice;
}

export function getCreatorCashback(paidCount: number, alreadyCredited: number): number {
  const tier = getCurrentTier(paidCount);
  if (!tier) return 0;
  return Math.max(0, tier.cashback - alreadyCredited);
}
