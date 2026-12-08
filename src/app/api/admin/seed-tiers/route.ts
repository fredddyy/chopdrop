import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/admin/seed-tiers — set unique group tiers per restaurant
export async function GET() {
  const stores = await prisma.restaurant.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const tierConfigs = [
    // Generous tiers, short window
    { tiers: [{ min: 3, discount: 15 }, { min: 7, discount: 25 }, { min: 12, discount: 35 }], discount: 15, window: 30 },
    // Moderate tiers, longer window
    { tiers: [{ min: 5, discount: 20 }, { min: 10, discount: 30 }], discount: 20, window: 45 },
    // Aggressive discounts, tight window
    { tiers: [{ min: 3, discount: 25 }, { min: 5, discount: 35 }, { min: 8, discount: 45 }], discount: 25, window: 20 },
    // Premium — only big groups
    { tiers: [{ min: 5, discount: 10 }, { min: 10, discount: 20 }], discount: 10, window: 60 },
    // Small discounts + free delivery focus
    { tiers: [{ min: 3, discount: 5 }, { min: 6, discount: 10 }, { min: 10, discount: 15 }], discount: 5, window: 35 },
    // Two-tier simple
    { tiers: [{ min: 4, discount: 15 }, { min: 8, discount: 30 }], discount: 15, window: 40 },
    // Single high-value tier
    { tiers: [{ min: 10, discount: 40 }], discount: 40, window: 50 },
  ];

  const results = [];

  for (let i = 0; i < stores.length; i++) {
    const config = tierConfigs[i % tierConfigs.length];
    const store = stores[i];

    await prisma.restaurant.update({
      where: { id: store.id },
      data: {
        groupTiers: config.tiers,
        groupDiscount: config.discount,
        groupWindowMins: config.window,
      },
    });

    results.push({
      name: store.name,
      tiers: config.tiers.map(t => `${t.min}+=${t.discount}%`).join(", "),
      window: `${config.window}min`,
    });
  }

  return NextResponse.json({ success: true, data: results });
}
